import { describe, expect, it } from 'vitest';
import { parseDetailHtml } from '../src/parsers/detailParser';

describe('parseDetailHtml', () => {
  it('parses single-product Loai A/B dossier with leading hyphens', () => {
    const html = `
      <div id="oep-hoso-content">
        <div class="maudon">
          <div style="margin:15px 0;">
            <p>3. Trang thiết bị y tế công bố tiêu chuẩn áp dụng:</p>
            <div style="padding-left:15px;">
              <p>- Tên trang thiết bị y tế: <span class="text_value">Nhiệt kế điện tử</span></p>
              <p>- Chủng loại: <span class="text_value">Electronic Thermometer</span></p>
              <p>- Mã sản phẩm: <span class="text_value">MT-811</span></p>
              <p>- Loại trang thiết bị y tế: <span class="text_value">TBYT Loại B</span></p>
              <p>- Tên cơ sở sản xuất: <span class="text_value">Ningbo Hi-life Medical Technology Co., Ltd.</span></p>
              <p>- Địa chỉ cơ sở sản xuất: <span class="text_value">No.371 Zhenshi Road</span></p>
            </div>
            <p>5. Thông tin về chủ sở hữu trang thiết bị y tế:</p>
            <div style="padding-left:15px;">
              <p>- Tên chủ sở hữu: <span class="text_value">Oxoid Limited</span></p>
              <p>- Địa chỉ chủ sở hữu: <span class="text_value">Wade Road, Basingstoke</span>, <span class="text_value">UNITED KINGDOM</span></p>
            </div>
          </div>
        </div>
      </div>
    `;

    const detail = parseDetailHtml(html, 'hoso_1', 'https://vimda.moh.gov.vn/detail/1');
    expect(detail.isCluster).toBe(false);
    expect(detail.appendixUrl).toBeNull();
    expect(detail.tenTBYT).toBe('Nhiệt kế điện tử');
    expect(detail.chungLoai).toBe('Electronic Thermometer');
    expect(detail.maSanPham).toBe('MT-811');
    expect(detail.tenCoSoSanXuat).toBe('Ningbo Hi-life Medical Technology Co., Ltd.');
    expect(detail.tenChuSoHuu).toBe('Oxoid Limited');
    expect(detail.diaChiChuSoHuu).toBe('Wade Road, Basingstoke, UNITED KINGDOM');
  });

  it('parses Loai C/D dossier where owner fields have no leading hyphen', () => {
    const html = `
      <div id="oep-hoso-content">
        <div class="maudon">
          <p>4. Thông tin về chủ sở hữu trang thiết bị y tế:</p>
          <div style="padding-left:15px;">
            <p>Tên chủ sở hữu: <span class="text_value">Shenzhen Mindray Bio-Medical Electronics Co., Ltd</span></p>
            <p>Địa chỉ chủ sở hữu: <span class="text_value">Mindray Building, Shenzhen</span></p>
          </div>
        </div>
      </div>
    `;

    const detail = parseDetailHtml(html, 'hoso_2', 'https://vimda.moh.gov.vn/detail/2');
    expect(detail.tenChuSoHuu).toBe('Shenzhen Mindray Bio-Medical Electronics Co., Ltd');
    expect(detail.diaChiChuSoHuu).toBe('Mindray Building, Shenzhen');
  });

  it('detects cluster dossier with PHU_LUC PDF link even when text_value is empty', () => {
    const html = `
      <div id="oep-hoso-content">
        <div class="maudon">
          <p>- Chủng loại:
            <a href="/documents/10182/93838755/PHU_LUC_2087409_1797834996187.pdf?version=1.0&amp;fileId=93868823" class="pdf">
              <span class="text_value">Theo phụ lục</span>
            </a>
          </p>
          <p>- Mã sản phẩm:
            <a href="/documents/10182/93838755/PHU_LUC_2087409_1797834996187.pdf?version=1.0&amp;fileId=93868823" class="pdf">
              <span class="text_value"></span>
            </a>
          </p>
          <p>- Tên cơ sở sản xuất:
            <a href="/documents/10182/93838755/PHU_LUC_2087409_1797834996187.pdf?version=1.0&amp;fileId=93868823" class="pdf">
              <span class="text_value">Theo phụ lục</span>
            </a>
          </p>
          <p>- Tên chủ sở hữu: <span class="text_value">Roche Diagnostics GmbH</span></p>
        </div>
      </div>
    `;

    const detail = parseDetailHtml(html, 'hoso_3', 'https://vimda.moh.gov.vn/detail/3');
    expect(detail.isCluster).toBe(true);
    expect(detail.appendixUrl).toBe(
      'https://vimda.moh.gov.vn/documents/10182/93838755/PHU_LUC_2087409_1797834996187.pdf?version=1.0&fileId=93868823'
    );
    expect(detail.appendixFileId).toBe('93868823');
    expect(detail.maSanPham).toBe('Theo phụ lục');
    expect(detail.tenChuSoHuu).toBe('Roche Diagnostics GmbH');
  });

  it('does NOT misclassify single-product dossier (SALIFENAC GEL) as cluster when IFU/label a.pdf links exist', () => {
    const html = `
      <div id="oep-hoso-content">
        <div class="maudon">
          <p>- Tên trang thiết bị y tế: <span class="text_value">Gel giảm đau</span></p>
          <p>- Chủng loại: <span class="text_value">SALIFENAC GEL</span></p>
          <p>- Mã sản phẩm: <span class="text_value"></span></p>
          <p>- Tên cơ sở sản xuất: <span class="text_value">OM BIOMEDIC PRIVATE LIMITED</span></p>
          <p>- Tên chủ sở hữu: <span class="text_value">OM BIOMEDIC PRIVATE LIMITED</span></p>
          <p>Tài liệu hướng dẫn sử dụng của trang thiết bị y tế (Tiếng việt):
            <a href="/documents/10182/93923107/upload_00020751_1797942923816.pdf?version=1.0&amp;fileId=94006783" class="pdf">
              <span class="text_value">Tài liệu hướng dẫn sử dụng</span>
            </a>
          </p>
          <p>Mẫu nhãn sẽ sử dụng khi lưu hành tại Việt Nam:
            <a href="/documents/10182/93923000/upload_00020755_1797942923753.pdf?version=1.0&amp;fileId=94006779" class="pdf">
              <span class="text_value">Mẫu nhãn lưu hành</span>
            </a>
          </p>
        </div>
      </div>
    `;

    const detail = parseDetailHtml(html, 'hoso_830055', 'https://vimda.moh.gov.vn/detail/830055');
    expect(detail.isCluster).toBe(false);
    expect(detail.appendixUrl).toBeNull();
    expect(detail.chungLoai).toBe('SALIFENAC GEL');
    expect(detail.tenCoSoSanXuat).toBe('OM BIOMEDIC PRIVATE LIMITED');
    expect(detail.tenChuSoHuu).toBe('OM BIOMEDIC PRIVATE LIMITED');
  });
});
