import type { AppendixItem, DossierDetail, DossierRow, FilterMatchResult } from '../types';
import type { ScannedRowResult } from '../core/scanner';
import { extractDossierId } from '../parsers/listParser';
import { escapeHtml } from '../utils/text';

export class TableEnhancer {
  private table: HTMLTableElement | null = null;
  private tbody: HTMLTableSectionElement | null = null;
  private originalTbodyHtml: string | null = null;
  private rowElementMap = new Map<string, HTMLTableRowElement>();
  private multiPageMode = false;

  constructor(private doc: Document) {
    this.initTable();
  }

  private initTable(): void {
    this.table = this.doc.querySelector<HTMLTableElement>('table.oep-table');
    if (!this.table) return;
    this.tbody = this.table.querySelector('tbody') ?? (this.table as unknown as HTMLTableSectionElement);
    if (this.originalTbodyHtml === null && this.tbody) {
      this.originalTbodyHtml = this.tbody.innerHTML;
    }
  }

  public hasTable(): boolean {
    if (!this.table) this.initTable();
    return Boolean(this.table && this.tbody);
  }

  /**
   * Prepare table for a new filter scan.
   */
  public prepareScan(isMultiPage: boolean): void {
    if (!this.hasTable() || !this.tbody) return;
    this.restoreOriginal();
    this.multiPageMode = isMultiPage;
    this.rowElementMap.clear();

    if (isMultiPage) {
      // In multi-page mode, keep header row if tbody == table, otherwise clear tbody
      const trs = Array.from(this.tbody.querySelectorAll('tr'));
      for (const tr of trs) {
        if (!tr.querySelector('th')) {
          tr.remove();
        }
      }
    } else {
      // Map existing DOM rows by dossier ID and hide them until verified
      const trs = Array.from(this.tbody.querySelectorAll('tr'));
      let idx = 0;
      for (const tr of trs) {
        if (tr.querySelector('th') || tr.classList.contains('vfp-detail-subrow')) continue;
        const cells = Array.from(tr.querySelectorAll('td'));
        if (cells.length < 7) continue;

        const maHoSo = cells[1]?.textContent?.trim() ?? '';
        const anchor = cells[3]?.querySelector<HTMLAnchorElement>('a[href]');
        const detailUrl = anchor?.getAttribute('href')
          ? new URL(anchor.getAttribute('href')!, 'https://vimda.moh.gov.vn').href
          : null;
        const id = extractDossierId(detailUrl, maHoSo, idx++);
        this.rowElementMap.set(id, tr);
        tr.classList.add('vfp-row-hidden');
      }
    }
  }

  /**
   * Render a scanned row result live as scanning progresses.
   */
  public applyRowResult(result: ScannedRowResult): void {
    if (!this.tbody) return;
    const { row, detail, match } = result;
    if (!match.matched) return;

    let tr: HTMLTableRowElement | undefined;
    if (this.multiPageMode) {
      tr = this.doc.createElement('tr');
      tr.innerHTML = row.rowHtml;
      this.tbody.appendChild(tr);
    } else {
      tr = this.rowElementMap.get(row.id);
      if (!tr) return;
      tr.classList.remove('vfp-row-hidden');
    }

    if (detail) {
      const subRow = this.buildDetailSubRow(row, detail, match);
      tr.insertAdjacentElement('afterend', subRow);
    }
  }

  /**
   * Show empty state if no rows matched after scan finishes.
   */
  public finalizeScan(matchedCount: number): void {
    if (!this.tbody) return;
    if (matchedCount === 0) {
      const emptyTr = this.doc.createElement('tr');
      emptyTr.className = 'vfp-detail-subrow vfp-empty-row';
      emptyTr.innerHTML = `<td colspan="8">Không tìm thấy hồ sơ nào khớp với bộ lọc mở rộng.</td>`;
      this.tbody.appendChild(emptyTr);
    }
  }

  /**
   * Restore the exact original table DOM.
   */
  public restoreOriginal(): void {
    if (!this.tbody || this.originalTbodyHtml === null) return;
    this.tbody.innerHTML = this.originalTbodyHtml;
    this.rowElementMap.clear();
    this.multiPageMode = false;
  }

  private buildDetailSubRow(
    row: DossierRow,
    detail: DossierDetail,
    match: FilterMatchResult
  ): HTMLTableRowElement {
    const tr = this.doc.createElement('tr');
    tr.className = 'vfp-detail-subrow';

    const badges: string[] = [];
    if (this.multiPageMode) {
      badges.push(`<span class="vfp-pill vfp-pill-page">Trang ${row.sourcePage}</span>`);
    }
    if (detail.isCluster) {
      const countText = detail.appendixScanned
        ? `Cụm (${detail.appendixItems.length} mục)`
        : 'Hồ sơ theo cụm';
      badges.push(`<span class="vfp-pill vfp-pill-cluster">${escapeHtml(countText)}</span>`);
    }
    if (match.matchedAppendixItems.length > 0) {
      badges.push(
        `<span class="vfp-pill vfp-pill-match">Khớp ${match.matchedAppendixItems.length} sản phẩm trong phụ lục</span>`
      );
    }

    const metaParts: string[] = [];
    if (detail.tenChuSoHuu) {
      metaParts.push(
        `<span class="vfp-meta-item"><span class="vfp-meta-label">Chủ sở hữu:</span> <span class="vfp-meta-val">${escapeHtml(detail.tenChuSoHuu)}</span></span>`
      );
    }
    if (!detail.isCluster) {
      if (detail.tenCoSoSanXuat) {
        metaParts.push(
          `<span class="vfp-meta-item"><span class="vfp-meta-label">Hãng SX:</span> <span class="vfp-meta-val">${escapeHtml(detail.tenCoSoSanXuat)}</span></span>`
        );
      }
      if (detail.chungLoai) {
        metaParts.push(
          `<span class="vfp-meta-item"><span class="vfp-meta-label">Chủng loại:</span> <span class="vfp-meta-val">${escapeHtml(detail.chungLoai)}</span></span>`
        );
      }
      if (detail.maSanPham) {
        metaParts.push(
          `<span class="vfp-meta-item"><span class="vfp-meta-label">Mã SP:</span> <span class="vfp-meta-val">${escapeHtml(detail.maSanPham)}</span></span>`
        );
      }
    } else if (detail.appendixUrl) {
      metaParts.push(
        `<a class="vfp-appendix-link" href="${escapeHtml(detail.appendixUrl)}" target="_blank" rel="noopener">Mở Phụ lục PDF ↗</a>`
      );
    }

    let appendixBlock = '';
    if (match.matchedAppendixItems.length > 0) {
      appendixBlock = this.renderAppendixMatches(match.matchedAppendixItems);
    } else if (match.matchedViaRawAppendix) {
      appendixBlock = `<div class="vfp-appendix-matches"><div class="vfp-appendix-matches-title">Khớp từ khóa trong nội dung Phụ lục PDF (bấm "Mở Phụ lục PDF" để xem chi tiết).</div></div>`;
    }

    tr.innerHTML = `
      <td colspan="8">
        <div class="vfp-meta-grid">
          ${badges.join(' ')}
          ${metaParts.join('')}
        </div>
        ${appendixBlock}
      </td>
    `;

    return tr;
  }

  private renderAppendixMatches(items: AppendixItem[]): string {
    const preview = items.slice(0, 5);
    const moreCount = items.length - preview.length;

    const rowsHtml = preview
      .map(
        (item) => `
        <tr>
          <td>${escapeHtml(item.stt)}</td>
          <td>${escapeHtml(item.chungLoai || item.tenTBYT || '—')}</td>
          <td>${escapeHtml(item.maSanPham || '—')}</td>
          <td>${escapeHtml(item.tenCoSoSanXuat || '—')}${item.nuocSanXuat ? ` (${escapeHtml(item.nuocSanXuat)})` : ''}</td>
        </tr>`
      )
      .join('');

    const moreNote =
      moreCount > 0
        ? `<div style="margin-top:4px;font-size:11px;color:#64748b;">... và ${moreCount} mục khớp khác trong Phụ lục PDF.</div>`
        : '';

    return `
      <div class="vfp-appendix-matches">
        <div class="vfp-appendix-matches-title">Sản phẩm khớp trong Phụ lục PDF:</div>
        <table class="vfp-appendix-table">
          <thead>
            <tr>
              <th style="width:40px;">STT</th>
              <th>Chủng loại / Tên TBYT</th>
              <th>Mã sản phẩm</th>
              <th>Hãng sản xuất</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
        ${moreNote}
      </div>
    `;
  }
}
