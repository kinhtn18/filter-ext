import { describe, expect, it } from 'vitest';
import { buildGoogleQuery, buildGoogleSearchUrl } from '../src/utils/googleSearch';
import type { FilterCriteria } from '../src/types';

const base: FilterCriteria = {
  manufacturer: '',
  owner: '',
  subtype: '',
  productCode: '',
  scanAppendixPdf: true,
  maxPages: 1,
};

describe('googleSearch', () => {
  it('builds full-portal query with quoted terms', () => {
    const q = buildGoogleQuery(
      { ...base, productCode: 'IHC-402', manufacturer: 'AllTest' },
      'all'
    );
    expect(q).toBe('site:vimda.moh.gov.vn "IHC-402" "AllTest"');
  });

  it('builds appendix-only PDF query with OR groups', () => {
    const q = buildGoogleQuery(
      { ...base, productCode: 'IHC-402', manufacturer: 'AllTest; Acro Biotech' },
      'appendix'
    );
    expect(q).toBe(
      'site:vimda.moh.gov.vn/documents "PHỤ LỤC" "IHC-402" ("AllTest" OR "Acro Biotech")'
    );
  });

  it('builds encoded Google search URL', () => {
    const url = buildGoogleSearchUrl({ ...base, productCode: 'IHC-402' }, 'all');
    expect(url).toBe(
      'https://www.google.com/search?q=site%3Avimda.moh.gov.vn%20%22IHC-402%22'
    );
  });
});
