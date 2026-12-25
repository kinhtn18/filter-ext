import type { DossierDetail } from '../types';
import { cleanWhitespace, normalizeText } from '../utils/text';

/**
 * Extract fileId query parameter from a Liferay document URL if present.
 */
function extractFileId(url: string | null): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url, 'https://vimda.moh.gov.vn');
    return parsed.searchParams.get('fileId') || parsed.pathname;
  } catch {
    return url;
  }
}

/**
 * Extract the text value from a `<p>` element in `#oep-hoso-content .maudon`.
 * Handles multiple `<span class="text_value">` nodes (e.g., street + country),
 * as well as fallback stripping of the label prefix if no `.text_value` exists.
 */
function extractFieldValue(p: Element): { value: string; appendixHref: string | null } {
  // Check for PHU_LUC PDF link (cluster / multi-product dossiers)
  const pdfLink =
    p.querySelector<HTMLAnchorElement>('a[href*="PHU_LUC"]') ??
    p.querySelector<HTMLAnchorElement>('a.pdf[href]');

  const appendixHref = pdfLink?.getAttribute('href')
    ? new URL(pdfLink.getAttribute('href')!, 'https://vimda.moh.gov.vn').href
    : null;

  const valueSpans = Array.from(p.querySelectorAll('.text_value'));
  if (valueSpans.length > 0) {
    const parts = valueSpans
      .map((span) => cleanWhitespace(span.textContent))
      .filter((text) => text.length > 0);
    return {
      value: parts.join(', '),
      appendixHref,
    };
  }

  // Fallback: strip everything before the first colon
  const fullText = cleanWhitespace(p.textContent);
  const colonIdx = fullText.indexOf(':');
  const afterColon = colonIdx >= 0 ? cleanWhitespace(fullText.slice(colonIdx + 1)) : '';
  return {
    value: afterColon,
    appendixHref,
  };
}

/**
 * Parse `xemhoso_tuybien.jsp` HTML string into structured `DossierDetail`.
 */
export function parseDetailHtml(html: string, id: string, detailUrl: string): DossierDetail {
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');
  const root = doc.querySelector('#oep-hoso-content .maudon') ?? doc.querySelector('#oep-hoso-content') ?? doc.body;

  const detail: DossierDetail = {
    id,
    detailUrl,
    tenTBYT: '',
    tenThuongMai: '',
    loaiTBYT: '',
    chungLoai: '',
    maSanPham: '',
    tenCoSoSanXuat: '',
    diaChiCoSoSanXuat: '',
    tenChuSoHuu: '',
    diaChiChuSoHuu: '',
    appendixUrl: null,
    appendixFileId: null,
    isCluster: false,
    appendixItems: [],
    appendixRawText: '',
    appendixScanned: false,
    fetchedAt: Date.now(),
  };

  if (!root) return detail;

  const paragraphs = Array.from(root.querySelectorAll('p'));
  for (const p of paragraphs) {
    const rawText = cleanWhitespace(p.textContent);
    if (!rawText) continue;

    // Strip optional leading hyphen/bullet and normalize label before first colon
    const colonIdx = rawText.indexOf(':');
    if (colonIdx < 0) continue;

    const rawLabel = rawText.slice(0, colonIdx).replace(/^[-•–—\d.)\s]+/, '');
    const label = normalizeText(rawLabel);

    const { value, appendixHref } = extractFieldValue(p);

    if (appendixHref && !detail.appendixUrl) {
      detail.appendixUrl = appendixHref;
      detail.appendixFileId = extractFileId(appendixHref);
      detail.isCluster = true;
    }

    if (label === 'ten trang thiet bi y te' || label === 'ten thiet bi y te') {
      if (!detail.tenTBYT) detail.tenTBYT = value;
    } else if (label.startsWith('ten thuong mai')) {
      if (!detail.tenThuongMai) detail.tenThuongMai = value;
    } else if (label.startsWith('loai trang thiet bi y te') || label.startsWith('loai thiet bi y te')) {
      if (!detail.loaiTBYT) detail.loaiTBYT = value;
    } else if (label === 'chung loai') {
      detail.chungLoai = value || (appendixHref ? 'Theo phụ lục' : '');
      if (appendixHref || normalizeText(value).includes('theo phu luc')) {
        detail.isCluster = true;
      }
    } else if (label.startsWith('ma san pham')) {
      detail.maSanPham = value || (appendixHref ? 'Theo phụ lục' : '');
      if (appendixHref || normalizeText(value).includes('theo phu luc')) {
        detail.isCluster = true;
      }
    } else if (label === 'ten co so san xuat' || label === 'co so san xuat' || label === 'hang san xuat') {
      detail.tenCoSoSanXuat = value || (appendixHref ? 'Theo phụ lục' : '');
      if (appendixHref || normalizeText(value).includes('theo phu luc')) {
        detail.isCluster = true;
      }
    } else if (label === 'dia chi co so san xuat') {
      detail.diaChiCoSoSanXuat = value || (appendixHref ? 'Theo phụ lục' : '');
    } else if (label === 'ten chu so huu' || label === 'chu so huu') {
      detail.tenChuSoHuu = value;
    } else if (label === 'dia chi chu so huu') {
      detail.diaChiChuSoHuu = value;
    }
  }

  // Fallback: check attachment list for PHU_LUC_*.pdf if cluster detected without direct link
  if (detail.isCluster && !detail.appendixUrl) {
    const attachLink = doc.querySelector<HTMLAnchorElement>('a[href*="PHU_LUC"]');
    if (attachLink?.getAttribute('href')) {
      detail.appendixUrl = new URL(attachLink.getAttribute('href')!, 'https://vimda.moh.gov.vn').href;
      detail.appendixFileId = extractFileId(detail.appendixUrl);
    }
  }

  return detail;
}
