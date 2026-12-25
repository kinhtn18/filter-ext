import type { AppendixItem, DossierDetail, FilterCriteria, FilterMatchResult } from '../types';
import { matchesQuery, parseQueryTerms } from '../utils/text';

export function hasActiveCriteria(criteria: FilterCriteria): boolean {
  return (
    parseQueryTerms(criteria.manufacturer).length > 0 ||
    parseQueryTerms(criteria.owner).length > 0 ||
    parseQueryTerms(criteria.subtype).length > 0 ||
    parseQueryTerms(criteria.productCode).length > 0
  );
}

/**
 * Returns true if any per-product field (manufacturer, subtype, productCode) is active.
 * Used to avoid downloading PHU_LUC_*.pdf when the user is only filtering by Owner (which is always in HTML).
 */
export function hasPerProductCriteria(criteria: FilterCriteria): boolean {
  return (
    parseQueryTerms(criteria.manufacturer).length > 0 ||
    parseQueryTerms(criteria.subtype).length > 0 ||
    parseQueryTerms(criteria.productCode).length > 0
  );
}

export function matchesOwner(detail: DossierDetail, ownerQuery: string): boolean {
  const ownerHaystack = `${detail.tenChuSoHuu} ${detail.diaChiChuSoHuu}`;
  return matchesQuery(ownerHaystack, ownerQuery);
}

function matchAppendixItemStructured(item: AppendixItem, criteria: FilterCriteria): boolean {
  const mfgHaystack = `${item.tenCoSoSanXuat} ${item.diaChiCoSoSanXuat} ${item.nuocSanXuat}`;
  const subtypeHaystack = `${item.chungLoai} ${item.tenTBYT}`;
  const codeHaystack = item.maSanPham;

  return (
    matchesQuery(mfgHaystack, criteria.manufacturer) &&
    matchesQuery(subtypeHaystack, criteria.subtype) &&
    matchesQuery(codeHaystack, criteria.productCode)
  );
}

function matchAppendixItemFallbackLine(item: AppendixItem, criteria: FilterCriteria): boolean {
  return (
    matchesQuery(item.rawLine, criteria.manufacturer) &&
    matchesQuery(item.rawLine, criteria.subtype) &&
    matchesQuery(item.rawLine, criteria.productCode)
  );
}

/**
 * Match a DossierDetail against FilterCriteria.
 * Handles both single-product dossiers and cluster dossiers ("Theo phụ lục" / PHU_LUC_*.pdf).
 */
export function evaluateDossier(detail: DossierDetail, criteria: FilterCriteria): FilterMatchResult {
  if (!hasActiveCriteria(criteria)) {
    return {
      matched: true,
      matchedAppendixItems: [],
      matchedViaRawAppendix: false,
      appendixUnverified: false,
    };
  }

  // 1. Owner is always present directly in HTML for both single and cluster dossiers
  if (!matchesOwner(detail, criteria.owner)) {
    return {
      matched: false,
      matchedAppendixItems: [],
      matchedViaRawAppendix: false,
      appendixUnverified: false,
    };
  }

  // If only owner was specified and it matched, we're done!
  if (!hasPerProductCriteria(criteria)) {
    return {
      matched: true,
      matchedAppendixItems: [],
      matchedViaRawAppendix: false,
      appendixUnverified: false,
    };
  }

  // 2. Single-product dossier: match directly against HTML fields
  if (!detail.isCluster) {
    const mfgHaystack = `${detail.tenCoSoSanXuat} ${detail.diaChiCoSoSanXuat}`;
    const subtypeHaystack = `${detail.chungLoai} ${detail.tenThuongMai}`;
    const codeHaystack = detail.maSanPham;

    const matched =
      matchesQuery(mfgHaystack, criteria.manufacturer) &&
      matchesQuery(subtypeHaystack, criteria.subtype) &&
      matchesQuery(codeHaystack, criteria.productCode);

    return {
      matched,
      matchedAppendixItems: [],
      matchedViaRawAppendix: false,
      appendixUnverified: false,
    };
  }

  // 3. Cluster dossier ("Theo phụ lục")
  if (!detail.appendixScanned) {
    // Check if HTML fields themselves happen to match (rare, e.g., partial cluster)
    const mfgHaystack = `${detail.tenCoSoSanXuat} ${detail.diaChiCoSoSanXuat}`;
    const htmlMatched =
      matchesQuery(mfgHaystack, criteria.manufacturer) &&
      matchesQuery(detail.chungLoai, criteria.subtype) &&
      matchesQuery(detail.maSanPham, criteria.productCode);

    return {
      matched: htmlMatched,
      matchedAppendixItems: [],
      matchedViaRawAppendix: false,
      appendixUnverified: !htmlMatched,
    };
  }

  // 3a. Match structured rows extracted from PHU_LUC_*.pdf
  const structuredMatches = detail.appendixItems.filter((item) =>
    matchAppendixItemStructured(item, criteria)
  );
  if (structuredMatches.length > 0) {
    return {
      matched: true,
      matchedAppendixItems: structuredMatches,
      matchedViaRawAppendix: false,
      appendixUnverified: false,
    };
  }

  // 3b. Resilient per-row rawLine fallback (handles columns that shifted slightly in unusual PDFs)
  const rawLineMatches = detail.appendixItems.filter((item) =>
    matchAppendixItemFallbackLine(item, criteria)
  );
  if (rawLineMatches.length > 0) {
    return {
      matched: true,
      matchedAppendixItems: rawLineMatches,
      matchedViaRawAppendix: false,
      appendixUnverified: false,
    };
  }

  // 3c. Full-document raw text fallback (in case PDF table lacked STT integers)
  const fullRawMatched =
    detail.appendixRawText.length > 0 &&
    matchesQuery(detail.appendixRawText, criteria.manufacturer) &&
    matchesQuery(detail.appendixRawText, criteria.subtype) &&
    matchesQuery(detail.appendixRawText, criteria.productCode);

  return {
    matched: fullRawMatched,
    matchedAppendixItems: [],
    matchedViaRawAppendix: fullRawMatched,
    appendixUnverified: false,
  };
}
