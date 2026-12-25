import type { DossierDetail, DossierRow, FilterCriteria, FilterMatchResult, ScanProgress } from '../types';
import { parseDetailHtml } from '../parsers/detailParser';
import { buildListPageUrl, parseListDocument, readNativeFormParams } from '../parsers/listParser';
import { parseAppendixPdf } from '../parsers/pdfParser';
import { getCachedDetail, setCachedDetail } from './cache';
import { evaluateDossier, hasPerProductCriteria, matchesOwner } from './filterEngine';

// vimda.moh.gov.vn nginx enforces strict limit_req (HTTP 503 on bursts).
// Use adaptive pacing (AIMD): start briskly, back off on 503, and recover speed on consecutive 200s.
const CONCURRENCY = 2;
const BASE_DELAY_MS = 160;
const MIN_DELAY_MS = 120;
const MAX_DELAY_MS = 850;
const MAX_RETRIES = 4;

export interface ScannedRowResult {
  row: DossierRow;
  detail: DossierDetail | null;
  match: FilterMatchResult;
  error?: string;
}

export interface ScanCallbacks {
  onRowsCollected?: (rows: DossierRow[]) => void;
  onRowResult: (result: ScannedRowResult) => void;
  onProgress: (progress: ScanProgress) => void;
}

interface RateLimiterState {
  delayMs: number;
  nextAllowedAt: number;
  cooldownUntil: number;
  consecutiveOk: number;
}

/**
 * Rows with an empty "Tên TBYT" column (e.g. "Công bố đủ điều kiện mua bán / sản xuất")
 * do not represent medical devices and never have Manufacturer/Owner/Subtype/ProductCode.
 */
export function isNonDeviceRow(row: DossierRow): boolean {
  return row.tenTBYT.trim().length === 0;
}

function sleep(ms: number, signal: AbortSignal): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    };
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

async function waitForSlot(limiter: RateLimiterState, signal: AbortSignal): Promise<void> {
  while (!signal.aborted) {
    const now = Date.now();
    const target = Math.max(limiter.nextAllowedAt, limiter.cooldownUntil);
    if (now >= target) {
      limiter.nextAllowedAt = now + limiter.delayMs;
      return;
    }
    await sleep(target - now, signal);
  }
  throw new DOMException('Aborted', 'AbortError');
}

/**
 * Fetch a URL with adaptive pacing and automatic retry + exponential backoff
 * when nginx returns HTTP 503/429 or transient network errors.
 */
export async function fetchWithRetry(
  url: string,
  limiter: RateLimiterState,
  signal: AbortSignal,
  validateText?: (text: string) => boolean
): Promise<Response> {
  let lastError: Error = new Error('Request failed');

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    await waitForSlot(limiter, signal);

    try {
      const resp = await fetch(url, { credentials: 'same-origin', signal });

      if (resp.status === 503 || resp.status === 429 || resp.status >= 500) {
        const backoffMs = Math.min(6000, 800 * Math.pow(2, attempt));
        limiter.consecutiveOk = 0;
        limiter.delayMs = Math.min(MAX_DELAY_MS, limiter.delayMs + 120);
        limiter.cooldownUntil = Math.max(limiter.cooldownUntil, Date.now() + backoffMs);
        lastError = new Error(`HTTP ${resp.status} (rate limited)`);
        if (attempt < MAX_RETRIES) {
          console.warn(
            `[VIMDA Filter Plus] HTTP ${resp.status} on attempt ${attempt + 1}/${MAX_RETRIES + 1}, backing off ${backoffMs}ms`
          );
          continue;
        }
        throw lastError;
      }

      if (!resp.ok) {
        throw new Error(`HTTP ${resp.status}`);
      }

      if (validateText) {
        const cloned = resp.clone();
        const text = await cloned.text();
        if (!validateText(text)) {
          const backoffMs = Math.min(5000, 800 * Math.pow(2, attempt));
          limiter.consecutiveOk = 0;
          limiter.cooldownUntil = Math.max(limiter.cooldownUntil, Date.now() + backoffMs);
          lastError = new Error('Incomplete or rate-limited HTML response');
          if (attempt < MAX_RETRIES) continue;
          throw lastError;
        }
      }

      // Gently recover speed after consecutive successful responses
      limiter.consecutiveOk++;
      if (limiter.consecutiveOk >= 4 && limiter.delayMs > MIN_DELAY_MS) {
        limiter.delayMs = Math.max(MIN_DELAY_MS, limiter.delayMs - 30);
        limiter.consecutiveOk = 0;
      }

      return resp;
    } catch (err) {
      if (signal.aborted) throw err;
      lastError = err instanceof Error ? err : new Error(String(err));
      if (attempt < MAX_RETRIES) {
        const backoffMs = Math.min(5000, 800 * Math.pow(2, attempt));
        limiter.consecutiveOk = 0;
        limiter.cooldownUntil = Math.max(limiter.cooldownUntil, Date.now() + backoffMs);
        continue;
      }
      throw lastError;
    }
  }

  throw lastError;
}

/**
 * Collect rows from current DOM (maxPages === 1) or fetch pages 1..maxPages at delta=75.
 */
async function collectRows(
  doc: Document,
  maxPages: number,
  limiter: RateLimiterState,
  signal: AbortSignal,
  onProgress: (progress: ScanProgress) => void
): Promise<DossierRow[]> {
  const currentInfo = parseListDocument(doc);
  if (maxPages <= 1) {
    return currentInfo.rows;
  }

  const nativeParams = readNativeFormParams(doc);
  const delta = 75;
  const maxAvailablePages = Math.max(1, Math.ceil(currentInfo.totalResults / delta));
  const pagesToFetch = Math.min(maxPages, maxAvailablePages);

  const collected: DossierRow[] = [];
  const seenIds = new Set<string>();

  for (let page = 1; page <= pagesToFetch; page++) {
    if (signal.aborted) break;

    onProgress({
      phase: 'pages',
      totalRows: collected.length,
      processedRows: 0,
      matchedRows: 0,
      failedRows: 0,
      pdfScanned: 0,
      pdfErrors: 0,
      cacheHits: 0,
      currentPage: page,
      totalPagesToScan: pagesToFetch,
      message: `Đang tải danh sách trang ${page}/${pagesToFetch} (75 hồ sơ/trang)...`,
    });

    try {
      const url = buildListPageUrl(window.location.href, nativeParams, page, delta);
      const resp = await fetchWithRetry(url, limiter, signal, (html) => html.includes('oep-table'));
      const html = await resp.text();
      const parsedDoc = new DOMParser().parseFromString(html, 'text/html');
      const pageInfo = parseListDocument(parsedDoc, page);
      if (pageInfo.rows.length === 0) break;

      for (const row of pageInfo.rows) {
        if (!seenIds.has(row.id)) {
          seenIds.add(row.id);
          collected.push(row);
        }
      }
    } catch (err) {
      if (signal.aborted) break;
      console.warn('[VIMDA Filter Plus] Failed fetching list page', page, err);
    }
  }

  return collected.length > 0 ? collected : currentInfo.rows;
}

/**
 * Fetch & parse a single dossier's detail HTML and (when needed) its PHU_LUC_*.pdf appendix.
 */
async function fetchDossierDetail(
  row: DossierRow,
  criteria: FilterCriteria,
  limiter: RateLimiterState,
  signal: AbortSignal
): Promise<{ detail: DossierDetail | null; fromCache: boolean; scannedPdf: boolean; pdfFailed: boolean }> {
  if (!row.detailUrl) {
    return { detail: null, fromCache: false, scannedPdf: false, pdfFailed: false };
  }

  let detail = await getCachedDetail(row.id);
  let fromCache = Boolean(detail);
  let scannedPdf = false;
  let pdfFailed = false;

  if (!detail) {
    const resp = await fetchWithRetry(
      row.detailUrl,
      limiter,
      signal,
      (html) => html.includes('oep-hoso-content') || html.includes('maudon')
    );
    const html = await resp.text();
    detail = parseDetailHtml(html, row.id, row.detailUrl);
    await setCachedDetail(detail);
  }

  // Smart PDF scan: only fetch PHU_LUC_*.pdf if:
  // 1) User enabled PDF scanning
  // 2) Dossier is a cluster with an appendix URL and hasn't been scanned yet
  // 3) Owner matches (no point downloading PDF if owner already failed)
  // 4) User actually entered at least one per-product filter (manufacturer / subtype / productCode)
  const shouldScanPdf =
    criteria.scanAppendixPdf &&
    detail.isCluster &&
    Boolean(detail.appendixUrl) &&
    !detail.appendixScanned &&
    matchesOwner(detail, criteria.owner) &&
    hasPerProductCriteria(criteria);

  if (shouldScanPdf && detail.appendixUrl) {
    try {
      const pdfResp = await fetchWithRetry(detail.appendixUrl, limiter, signal);
      const buffer = await pdfResp.arrayBuffer();
      const parsed = await parseAppendixPdf(buffer);
      detail = {
        ...detail,
        appendixItems: parsed.items,
        appendixRawText: parsed.rawText,
        appendixScanned: true,
        appendixError: undefined,
        fetchedAt: Date.now(),
      };
      scannedPdf = true;
      await setCachedDetail(detail);
    } catch (err) {
      if (signal.aborted) throw err;
      pdfFailed = true;
      console.warn('[VIMDA Filter Plus] PDF parse failed for', detail.appendixUrl, err);
      detail = {
        ...detail,
        appendixError: err instanceof Error ? err.message : String(err),
      };
    }
  }

  return { detail, fromCache, scannedPdf, pdfFailed };
}

function formatProgressMessage(progress: ScanProgress, prefix: string): string {
  const parts = [
    `${prefix} ${progress.processedRows}/${progress.totalRows} hồ sơ`,
    `Khớp ${progress.matchedRows}`,
  ];
  if (progress.pdfScanned > 0) parts.push(`Đã đọc ${progress.pdfScanned} PDF phụ lục`);
  if (progress.pdfErrors > 0) parts.push(`Lỗi ${progress.pdfErrors} PDF`);
  if (progress.failedRows > 0) parts.push(`Lỗi tải ${progress.failedRows} hồ sơ`);
  if (progress.phase === 'done' && progress.cacheHits > 0) {
    parts.push(`${progress.cacheHits} từ cache`);
  }
  return parts.join(' • ');
}

/**
 * Run a cancellable, rate-limited, retry-resilient scan and filter across collected dossier rows.
 */
export async function runFilterScan(
  doc: Document,
  criteria: FilterCriteria,
  signal: AbortSignal,
  callbacks: ScanCallbacks
): Promise<ScanProgress> {
  const limiter: RateLimiterState = {
    delayMs: BASE_DELAY_MS,
    nextAllowedAt: 0,
    cooldownUntil: 0,
    consecutiveOk: 0,
  };

  const rows = await collectRows(doc, criteria.maxPages, limiter, signal, callbacks.onProgress);
  callbacks.onRowsCollected?.(rows);

  const progress: ScanProgress = {
    phase: 'details',
    totalRows: rows.length,
    processedRows: 0,
    matchedRows: 0,
    failedRows: 0,
    pdfScanned: 0,
    pdfErrors: 0,
    cacheHits: 0,
    currentPage: criteria.maxPages,
    totalPagesToScan: criteria.maxPages,
    message: `Đang quét 0/${rows.length} hồ sơ...`,
  };
  callbacks.onProgress({ ...progress });

  let nextIndex = 0;

  async function worker() {
    while (nextIndex < rows.length && !signal.aborted) {
      const currentIdx = nextIndex++;
      const row = rows[currentIdx];

      // Skip non-device filings (e.g. business eligibility declarations with empty Tên TBYT)
      if (isNonDeviceRow(row)) {
        progress.processedRows++;
        progress.message = formatProgressMessage(progress, 'Đang quét');
        callbacks.onRowResult({
          row,
          detail: null,
          match: {
            matched: false,
            matchedAppendixItems: [],
            matchedViaRawAppendix: false,
            appendixUnverified: false,
          },
        });
        callbacks.onProgress({ ...progress });
        continue;
      }

      try {
        const { detail, fromCache, scannedPdf, pdfFailed } = await fetchDossierDetail(
          row,
          criteria,
          limiter,
          signal
        );
        if (signal.aborted) return;

        if (fromCache) progress.cacheHits++;
        if (scannedPdf) progress.pdfScanned++;
        if (pdfFailed) progress.pdfErrors++;

        const match: FilterMatchResult = detail
          ? evaluateDossier(detail, criteria)
          : {
              matched: false,
              matchedAppendixItems: [],
              matchedViaRawAppendix: false,
              appendixUnverified: false,
            };

        if (match.matched) progress.matchedRows++;
        progress.processedRows++;
        progress.message = formatProgressMessage(progress, 'Đang quét');

        callbacks.onRowResult({ row, detail, match });
        callbacks.onProgress({ ...progress });
      } catch (err) {
        if (signal.aborted) return;
        progress.failedRows++;
        progress.processedRows++;
        progress.message = formatProgressMessage(progress, 'Đang quét');
        console.warn('[VIMDA Filter Plus] Failed dossier', row.maHoSo, err);
        callbacks.onRowResult({
          row,
          detail: null,
          match: {
            matched: false,
            matchedAppendixItems: [],
            matchedViaRawAppendix: false,
            appendixUnverified: false,
          },
          error: err instanceof Error ? err.message : String(err),
        });
        callbacks.onProgress({ ...progress });
      }
    }
  }

  const workers = Array.from({ length: Math.min(CONCURRENCY, Math.max(1, rows.length)) }, () => worker());
  await Promise.all(workers);

  progress.phase = signal.aborted ? 'stopped' : 'done';
  progress.message = signal.aborted
    ? formatProgressMessage(progress, 'Đã dừng ở')
    : formatProgressMessage(progress, 'Hoàn tất:');

  callbacks.onProgress({ ...progress });
  return progress;
}
