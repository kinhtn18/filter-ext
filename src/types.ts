export interface DossierRow {
  /** Unique key (hoSoId from detail URL, or fallback to row index + maHoSo) */
  id: string;
  stt: string;
  maHoSo: string;
  soCongBo: string;
  thongTinHoSo: string;
  ngayCongBo: string;
  tenDoanhNghiep: string;
  tenTBYT: string;
  trangThai: string;
  detailUrl: string | null;
  pdfUrl: string | null;
  /** Original table row element if from current DOM, or cloned row HTML for extra pages */
  rowHtml: string;
  /** 1-based page number where this row came from */
  sourcePage: number;
}

export interface AppendixItem {
  stt: string;
  tenTBYT: string;
  chungLoai: string;
  maSanPham: string;
  quyCach: string;
  tenCoSoSanXuat: string;
  diaChiCoSoSanXuat: string;
  nuocSanXuat: string;
  /** Full concatenated line text for resilient fallback matching */
  rawLine: string;
}

export interface DossierDetail {
  id: string;
  detailUrl: string;
  tenTBYT: string;
  tenThuongMai: string;
  loaiTBYT: string;
  chungLoai: string;
  maSanPham: string;
  tenCoSoSanXuat: string;
  diaChiCoSoSanXuat: string;
  tenChuSoHuu: string;
  diaChiChuSoHuu: string;
  /** Non-null when any field points to PHU_LUC_*.pdf (cluster / multi-product dossier) */
  appendixUrl: string | null;
  appendixFileId: string | null;
  isCluster: boolean;
  /** Parsed items from PHU_LUC_*.pdf when scanned */
  appendixItems: AppendixItem[];
  /** Full extracted text of PHU_LUC_*.pdf for fallback search */
  appendixRawText: string;
  appendixScanned: boolean;
  appendixError?: string;
  fetchedAt: number;
}

export interface FilterCriteria {
  manufacturer: string;
  owner: string;
  subtype: string;
  productCode: string;
  scanAppendixPdf: boolean;
  /** Number of pages to scan: 1 = current page only, >1 = fetch additional pages at delta=75 */
  maxPages: number;
}

export interface FilterMatchResult {
  matched: boolean;
  /** Matched individual rows inside PHU_LUC_*.pdf (for cluster dossiers) */
  matchedAppendixItems: AppendixItem[];
  /** True if matched via appendix raw text fallback rather than structured columns */
  matchedViaRawAppendix: boolean;
  /** True if dossier is a cluster whose appendix wasn't scanned (e.g., user disabled PDF scan or PDF failed) */
  appendixUnverified: boolean;
}

export interface ScanProgress {
  phase: 'idle' | 'pages' | 'details' | 'done' | 'stopped';
  totalRows: number;
  processedRows: number;
  matchedRows: number;
  failedRows: number;
  pdfScanned: number;
  pdfErrors: number;
  cacheHits: number;
  currentPage: number;
  totalPagesToScan: number;
  message: string;
}
