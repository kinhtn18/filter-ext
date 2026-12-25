/**
 * Normalize Vietnamese text for accent-insensitive, case-insensitive substring matching.
 * Handles both precomposed and decomposed Unicode, plus Đ/đ -> d.
 */
export function normalizeText(input: string | null | undefined): string {
  if (!input) return '';
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Parse a user filter query into OR-groups of keywords.
 * Supports `;` or `|` as OR separator (e.g. "mindray; roche" matches either).
 * Empty query returns an empty array (meaning no restriction).
 */
export function parseQueryTerms(query: string): string[] {
  return query
    .split(/[;|]+/)
    .map((part) => normalizeText(part))
    .filter((part) => part.length > 0);
}

/**
 * Returns true if `haystack` matches the user's filter query.
 * If query is empty, returns true.
 * If query contains `;` or `|`, matches if ANY term is found in `haystack`.
 */
export function matchesQuery(haystack: string, query: string): boolean {
  const terms = parseQueryTerms(query);
  if (terms.length === 0) return true;
  const normalizedHaystack = normalizeText(haystack);
  if (!normalizedHaystack) return false;
  return terms.some((term) => normalizedHaystack.includes(term));
}

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function cleanWhitespace(text: string | null | undefined): string {
  if (!text) return '';
  return text.replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
}
