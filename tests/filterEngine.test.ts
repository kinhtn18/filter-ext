import { describe, expect, it } from 'vitest';
import { evaluateDossier } from '../src/core/filterEngine';
import type { DossierDetail, FilterCriteria } from '../src/types';

const baseCriteria: FilterCriteria = {
  manufacturer: '',
  owner: '',
  subtype: '',
  productCode: '',
  scanAppendixPdf: true,
  maxPages: 1,
};

const singleDetail: DossierDetail = {
  id: 'hoso_1',
  detailUrl: 'https://vimda.moh.gov.vn/1',
  tenTBYT: 'Nhiệt kế điện tử',
  tenThuongMai: 'Microlife',
  loaiTBYT: 'TBYT Loại B',
  chungLoai: 'Electronic Thermometer',
  maSanPham: 'MT-811',
  tenCoSoSanXuat: 'Ningbo Hi-life Medical Technology Co., Ltd.',
  diaChiCoSoSanXuat: 'China',
  tenChuSoHuu: 'Oxoid Limited',
  diaChiChuSoHuu: 'UNITED KINGDOM',
  appendixUrl: null,
  appendixFileId: null,
  isCluster: false,
  appendixItems: [],
  appendixRawText: '',
  appendixScanned: false,
  fetchedAt: Date.now(),
};

const clusterDetail: DossierDetail = {
  id: 'hoso_2',
  detailUrl: 'https://vimda.moh.gov.vn/2',
  tenTBYT: 'Cụm IVD Dấu ấn chức năng tuyến giáp',
  tenThuongMai: '',
  loaiTBYT: 'TBYT Loại B',
  chungLoai: 'Theo phụ lục',
  maSanPham: 'Theo phụ lục',
  tenCoSoSanXuat: 'Theo phụ lục',
  diaChiCoSoSanXuat: 'Theo phụ lục',
  tenChuSoHuu: 'Roche Diagnostics GmbH',
  diaChiChuSoHuu: 'GERMANY',
  appendixUrl: 'https://vimda.moh.gov.vn/documents/10182/PHU_LUC_1.pdf',
  appendixFileId: '93868823',
  isCluster: true,
  appendixScanned: true,
  appendixRawText: '1 Elecsys TSH 08429324190 Roche Diagnostics GmbH GERMANY\n2 Elecsys FT4 07976836190 Roche Diagnostics GmbH GERMANY',
  appendixItems: [
    {
      stt: '1',
      tenTBYT: 'Thuốc thử định lượng TSH',
      chungLoai: 'Elecsys TSH',
      maSanPham: '08429324190',
      quyCach: '300 tests',
      tenCoSoSanXuat: 'Roche Diagnostics GmbH',
      diaChiCoSoSanXuat: 'Sandhofer Strasse 116',
      nuocSanXuat: 'GERMANY',
      rawLine: '1 Thuốc thử định lượng TSH Elecsys TSH 08429324190 300 tests Roche Diagnostics GmbH GERMANY',
    },
    {
      stt: '2',
      tenTBYT: 'Thuốc thử định lượng FT4',
      chungLoai: 'Elecsys FT4',
      maSanPham: '07976836190',
      quyCach: '300 tests',
      tenCoSoSanXuat: 'Hitachi High-Tech',
      diaChiCoSoSanXuat: 'Tokyo',
      nuocSanXuat: 'JAPAN',
      rawLine: '2 Thuốc thử định lượng FT4 Elecsys FT4 07976836190 300 tests Hitachi High-Tech JAPAN',
    },
  ],
  fetchedAt: Date.now(),
};

describe('evaluateDossier', () => {
  it('matches single-product dossier across all 4 fields with OR syntax', () => {
    const res = evaluateDossier(singleDetail, {
      ...baseCriteria,
      manufacturer: 'mindray; ningbo',
      owner: 'oxoid',
      subtype: 'thermometer',
      productCode: 'mt-811',
    });
    expect(res.matched).toBe(true);
  });

  it('rejects single-product dossier when one required field fails', () => {
    const res = evaluateDossier(singleDetail, {
      ...baseCriteria,
      manufacturer: 'ningbo',
      productCode: 'MT-999',
    });
    expect(res.matched).toBe(false);
  });

  it('matches specific item inside cluster PHU_LUC appendix', () => {
    const res = evaluateDossier(clusterDetail, {
      ...baseCriteria,
      owner: 'roche',
      manufacturer: 'hitachi',
      productCode: '07976836190',
    });
    expect(res.matched).toBe(true);
    expect(res.matchedAppendixItems).toHaveLength(1);
    expect(res.matchedAppendixItems[0].chungLoai).toBe('Elecsys FT4');
  });

  it('rejects cluster dossier when manufacturer and productCode belong to different items', () => {
    const res = evaluateDossier(clusterDetail, {
      ...baseCriteria,
      manufacturer: 'hitachi',
      productCode: '08429324190',
    });
    // Structured match fails (item 1 is Roche, item 2 is Hitachi), raw text does not have Hitachi
    expect(res.matched).toBe(false);
  });
});
