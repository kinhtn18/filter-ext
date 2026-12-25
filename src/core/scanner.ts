import type { DossierDetail, DossierRow, FilterCriteria, FilterMatchResult, ScanProgress } from '../types';
import { parseDetailHtml } from '../parsers/detailParser';
import { buildListPageUrl, parseListDocument, readNativeFormParams } from '../parsers/listParser';
import { parseAppendixPdf } from '../parsers/pdfParser';
import { getCachedDetail, setCachedDetail } from './cache';
import { evaluateDossier, hasPerProductCriteria, matchesOwner } from './filterEngine';

const CONCURRENCY = 4;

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

/**
 * Collect rows from current DOM (maxPages === 1) or fetch pages 1..maxPages at delta=75.
 */
async function collectRows(
  doc: Document,
  maxPages: number,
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
      pdfScanned: 0,
      pdfErrors: 0,
      cacheHits: 0,
      currentPage: page,
      totalPagesToScan: pagesToFetch,
      message: `Đang tải danh sách trang ${page}/${pagesToFetch} (75 hồ sơ/trang)...`,
    });

    try {
      const url = buildListPageUrl(window.location.href, nativeParams, page, delta);
      const resp = await fetch(url, { credentials: 'same-origin', signal });
      if (!resp.ok) continue;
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
    const resp = await fetch(row.detailUrl, { credentials: 'same-origin', signal });
    if (!resp.ok) {
      throw new Error(`HTTP ${resp.status}`);
    }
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
      const pdfResp = await fetch(detail.appendixUrl, { credentials: 'same-origin', signal });
      if (!pdfResp.ok) {
        throw new Error(`PDF HTTP ${pdfResp.status}`);
      }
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

/**
 * Run a cancellable, concurrency-limited scan and filter across collected dossier rows.
 */
export async function runFilterScan(
  doc: Document,
  criteria: FilterCriteria,
  signal: AbortSignal,
  callbacks: ScanCallbacks
): Promise<ScanProgress> {
  const rows = await collectRows(doc, criteria.maxPages, signal, callbacks.onProgress);
  callbacks.onRowsCollected?.(rows);

  const progress: ScanProgress = {
    phase: 'details',
    totalRows: rows.length,
    processedRows: 0,
    matchedRows: 0,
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

      try {
        const { detail, fromCache, scannedPdf, pdfFailed } = await fetchDossierDetail(row, criteria, signal);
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
        progress.message = `Đang quét ${progress.processedRows}/${progress.totalRows} hồ sơ • Khớp ${progress.matchedRows}${progress.pdfScanned > 0 ? ` • Đã đọc ${progress.pdfScanned} PDF phụ lục` : ''}${progress.pdfErrors > 0 ? ` • Lỗi ${progress.pdfErrors} PDF` : ''}`;

        callbacks.onRowResult({ row, detail, match });
        callbacks.onProgress({ ...progress });
      } catch (err) {
        if (signal.aborted) return;
        progress.processedRows++;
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
    ? `Đã dừng ở ${progress.processedRows}/${progress.totalRows} hồ sơ • Khớp ${progress.matchedRows}`
    : `Hoàn tất: Khớp ${progress.matchedRows}/${progress.totalRows} hồ sơ${progress.pdfScanned > 0 ? ` (đã đọc ${progress.pdfScanned} PDF phụ lục)` : ''}${progress.pdfErrors > 0 ? ` • Lỗi ${progress.pdfErrors} PDF` : ''}${progress.cacheHits > 0 ? ` • ${progress.cacheHits} từ cache` : ''}`;

  callbacks.onProgress({ ...progress });
  return progress;
}
