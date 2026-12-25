import type { DossierRow } from '../types';
import { cleanWhitespace } from '../utils/text';

export const PORTLET_NS = '_vanbancongbo_WAR_trangthietbiyteportlet_';
export const PORTLET_ID = 'vanbancongbo_WAR_trangthietbiyteportlet';

export interface ListPageInfo {
  rows: DossierRow[];
  totalResults: number;
  currentPage: number;
  totalPages: number;
  pageSize: number;
}

/**
 * Extract hoSoId from a detail URL, or fall back to maHoSo + index.
 */
export function extractDossierId(detailUrl: string | null, maHoSo: string, fallbackIndex: number): string {
  if (detailUrl) {
    try {
      const parsed = new URL(detailUrl, 'https://vimda.moh.gov.vn');
      const hoSoId = parsed.searchParams.get(`${PORTLET_NS}hoSoId`);
      if (hoSoId) return `hoso_${hoSoId}`;
      const vanBanId = parsed.searchParams.get(`${PORTLET_NS}vanBanId`);
      if (vanBanId) return `vanban_${vanBanId}`;
    } catch {
      // Fallback below
    }
  }
  const cleanCode = cleanWhitespace(maHoSo);
  return cleanCode ? `code_${cleanCode}` : `row_${fallbackIndex}`;
}

/**
 * Parse results table (`table.oep-table`) and pagination metadata from a Document.
 */
export function parseListDocument(doc: Document, sourcePage = 1): ListPageInfo {
  const table = doc.querySelector('table.oep-table');
  const rows: DossierRow[] = [];

  if (table) {
    const trList = Array.from(table.querySelectorAll('tbody tr, tr'));
    let idx = 0;
    for (const tr of trList) {
      // Skip header rows
      if (tr.querySelector('th')) continue;
      // Skip extension-injected rows
      if (tr.classList.contains('vfp-detail-subrow')) continue;

      const cells = Array.from(tr.querySelectorAll('td'));
      if (cells.length < 7) continue;

      const stt = cleanWhitespace(cells[0]?.textContent);
      const maHoSo = cleanWhitespace(cells[1]?.textContent);
      const soCongBo = cleanWhitespace(cells[2]?.textContent);

      const infoCell = cells[3];
      const detailAnchor = infoCell?.querySelector<HTMLAnchorElement>('a[href]');
      const detailUrl = detailAnchor?.getAttribute('href')
        ? new URL(detailAnchor.getAttribute('href')!, 'https://vimda.moh.gov.vn').href
        : null;
      const thongTinHoSo = cleanWhitespace(detailAnchor?.textContent || infoCell?.textContent);
      const infoFullText = cleanWhitespace(infoCell?.textContent);
      const dateMatch = infoFullText.match(/Ngày công bố:\s*([^\n]+)/i);
      const ngayCongBo = dateMatch ? cleanWhitespace(dateMatch[1]) : '';

      const tenDoanhNghiep = cleanWhitespace(cells[4]?.textContent);
      const tenTBYT = cleanWhitespace(cells[5]?.textContent);
      const trangThai = cleanWhitespace(cells[6]?.textContent);

      const actionCell = cells[7];
      const pdfAnchor = actionCell?.querySelector<HTMLAnchorElement>('a.oep-icon-download[href], a[href*=".pdf"]');
      const pdfUrl = pdfAnchor?.getAttribute('href')
        ? new URL(pdfAnchor.getAttribute('href')!, 'https://vimda.moh.gov.vn').href
        : null;

      const id = extractDossierId(detailUrl, maHoSo, idx);
      idx++;

      rows.push({
        id,
        stt,
        maHoSo,
        soCongBo,
        thongTinHoSo,
        ngayCongBo,
        tenDoanhNghiep,
        tenTBYT,
        trangThai,
        detailUrl,
        pdfUrl,
        rowHtml: tr.innerHTML,
        sourcePage,
      });
    }
  }

  // Parse pagination metadata from `.lfr-pagination`
  let totalResults = rows.length;
  let currentPage = sourcePage;
  let totalPages = 1;
  let pageSize = rows.length || 10;

  const searchResultsText = cleanWhitespace(
    doc.querySelector('.search-results, .lfr-pagination .search-results')?.textContent
  );
  // Example: "Hiển thị 1 - 10 of 125.529 kết quả." or "Hiển thị 1 - 10 of 692 kết quả."
  const totalMatch = searchResultsText.match(/of\s+([\d.,]+)/i);
  if (totalMatch) {
    const parsedTotal = parseInt(totalMatch[1].replace(/[.,]/g, ''), 10);
    if (!Number.isNaN(parsedTotal)) totalResults = parsedTotal;
  }

  const paginationText = cleanWhitespace(doc.querySelector('.lfr-pagination')?.textContent);
  // Example: "Các trang trên cổng 1 của 12.553"
  const pageMatch = paginationText.match(/(\d+)\s+của\s+([\d.,]+)/i);
  if (pageMatch) {
    const cur = parseInt(pageMatch[1], 10);
    const tot = parseInt(pageMatch[2].replace(/[.,]/g, ''), 10);
    if (!Number.isNaN(cur)) currentPage = cur;
    if (!Number.isNaN(tot)) totalPages = tot;
  }

  const deltaMatch = paginationText.match(/(\d+)\s+Số bài trên trang/i);
  if (deltaMatch) {
    const d = parseInt(deltaMatch[1], 10);
    if (!Number.isNaN(d) && d > 0) pageSize = d;
  }

  return { rows, totalResults, currentPage, totalPages, pageSize };
}

/**
 * Read current native Liferay search form values from the page DOM.
 */
export function readNativeFormParams(doc: Document): Record<string, string> {
  const form = doc.querySelector<HTMLFormElement>(`form#${PORTLET_NS}fm`);
  const fields = [
    'keyword',
    'showHide',
    'coQuanQuanLyId',
    'tenTTBYT',
    'ngayGuiTu',
    'ngayGuiDen',
    'ngayCongBoTu',
    'ngayCongBoDen',
    'tthcId',
    'tenDoanhNghiep',
  ];

  const params: Record<string, string> = {};
  for (const field of fields) {
    const el =
      form?.querySelector<HTMLInputElement | HTMLSelectElement>(`[name="${PORTLET_NS}${field}"]`) ??
      doc.getElementById(`${PORTLET_NS}${field}`) as HTMLInputElement | HTMLSelectElement | null;
    if (el) {
      params[field] = el.value ?? '';
    }
  }
  return params;
}

/**
 * Build a Liferay GET URL to fetch a specific page of the current search results
 * at high page size (delta = 75, the maximum supported by the portal).
 */
export function buildListPageUrl(
  baseHref: string,
  nativeParams: Record<string, string>,
  page: number,
  delta = 75
): string {
  const url = new URL('/web/guest/van-ban-cong-bo', baseHref);
  url.searchParams.set('p_p_id', PORTLET_ID);
  url.searchParams.set('p_p_lifecycle', '0');
  url.searchParams.set('p_p_state', 'normal');
  url.searchParams.set('p_p_mode', 'view');
  url.searchParams.set('p_p_col_id', 'column-1');
  url.searchParams.set('p_p_col_count', '1');
  url.searchParams.set(`${PORTLET_NS}jspPage`, '/html/ttbyte/portlet/vanbancongbo/view.jsp');

  for (const [key, value] of Object.entries(nativeParams)) {
    if (value !== undefined && value !== null) {
      url.searchParams.set(`${PORTLET_NS}${key}`, value);
    }
  }

  url.searchParams.set(`${PORTLET_NS}delta`, String(delta));
  url.searchParams.set(`${PORTLET_NS}cur`, String(page));
  url.searchParams.set(`${PORTLET_NS}resetCur`, 'false');
  url.searchParams.set(`${PORTLET_NS}advancedSearch`, 'false');
  url.searchParams.set(`${PORTLET_NS}andOperator`, 'true');

  return url.href;
}
