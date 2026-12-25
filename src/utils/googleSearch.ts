import type { FilterCriteria } from '../types';

export type GoogleSearchScope = 'all' | 'appendix' | 'detail';

/**
 * Format a single field value into a Google search expression.
 * - Trims whitespace and wraps phrases in double quotes for exact matching (e.g. "IHC-402").
 * - Supports `;` or `|` as OR separator -> `("Term A" OR "Term B")`.
 */
function formatFieldQuery(raw: string): string | null {
  const parts = raw
    .split(/[;|]+/)
    .map((p) => p.replace(/"/g, '').trim())
    .filter((p) => p.length > 0);

  if (parts.length === 0) return null;
  if (parts.length === 1) return `"${parts[0]}"`;
  return `(${parts.map((p) => `"${p}"`).join(' OR ')})`;
}

/**
 * Build a Google Search query string targeting `vimda.moh.gov.vn`.
 */
export function buildGoogleQuery(criteria: FilterCriteria, scope: GoogleSearchScope = 'all'): string {
  const prefix =
    scope === 'appendix'
      ? 'site:vimda.moh.gov.vn/documents "PHỤ LỤC"'
      : scope === 'detail'
        ? 'site:vimda.moh.gov.vn inurl:xemhoso_tuybien'
        : 'site:vimda.moh.gov.vn';

  const fieldQueries = [
    formatFieldQuery(criteria.productCode),
    formatFieldQuery(criteria.subtype),
    formatFieldQuery(criteria.manufacturer),
    formatFieldQuery(criteria.owner),
  ].filter((q): q is string => q !== null);

  return [prefix, ...fieldQueries].join(' ');
}

/**
 * Build the full Google Search URL ready to open in a new tab.
 */
export function buildGoogleSearchUrl(criteria: FilterCriteria, scope: GoogleSearchScope = 'all'): string {
  const q = buildGoogleQuery(criteria, scope);
  return `https://www.google.com/search?q=${encodeURIComponent(q)}`;
}
