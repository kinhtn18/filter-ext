import { describe, expect, it } from 'vitest';
import { buildListPageUrl, parseListDocument } from '../src/parsers/listParser';

describe('listParser', () => {
  it('parses table.oep-table rows and pagination info', () => {
    document.body.innerHTML = `
      <table class="oep-table">
        <tbody>
          <tr>
            <th>STT</th><th>Mã hồ sơ</th><th>Số công bố</th><th>Thông tin hồ sơ</th>
            <th>Tên doanh nghiệp</th><th>Tên TBYT</th><th>Trạng thái</th><th>Văn bản</th>
          </tr>
          <tr>
            <td>1</td>
            <td>H19.12-261224-180060</td>
            <td>260000029/PCBA-ĐN</td>
            <td>
              <a href="/web/guest/van-ban-cong-bo?p_p_id=vanbancongbo_WAR_trangthietbiyteportlet&_vanbancongbo_WAR_trangthietbiyteportlet_hoSoId=123456">
                Công bố tiêu chuẩn áp dụng đối với thiết bị y tế loại A
              </a>
              <br/>Ngày công bố: 25/12/2026
            </td>
            <td>CÔNG TY TNHH ABC</td>
            <td>GĂNG TAY KHÁM BỆNH</td>
            <td>Còn hiệu lực</td>
            <td><a class="oep-icon-download" href="/documents/10182/1/PTN_HOSO_123456.pdf">PDF</a></td>
          </tr>
        </tbody>
      </table>
      <div class="lfr-pagination">
        <div class="search-results">Hiển thị 1 - 10 of 692 kết quả.</div>
        <div>Các trang trên cổng 1 của 70</div>
        <div>10 Số bài trên trang</div>
      </div>
    `;

    const info = parseListDocument(document, 1);
    expect(info.rows).toHaveLength(1);
    expect(info.rows[0].id).toBe('hoso_123456');
    expect(info.rows[0].maHoSo).toBe('H19.12-261224-180060');
    expect(info.rows[0].ngayCongBo).toBe('25/12/2026');
    expect(info.totalResults).toBe(692);
    expect(info.totalPages).toBe(70);
    expect(info.pageSize).toBe(10);
  });

  it('builds Liferay GET URL with delta=75 and portlet parameters', () => {
    const url = buildListPageUrl(
      'https://vimda.moh.gov.vn/web/guest/van-ban-cong-bo',
      { tenTTBYT: 'GĂNG TAY', coQuanQuanLyId: '13509' },
      2,
      75
    );
    const parsed = new URL(url);
    expect(parsed.searchParams.get('_vanbancongbo_WAR_trangthietbiyteportlet_tenTTBYT')).toBe('GĂNG TAY');
    expect(parsed.searchParams.get('_vanbancongbo_WAR_trangthietbiyteportlet_cur')).toBe('2');
    expect(parsed.searchParams.get('_vanbancongbo_WAR_trangthietbiyteportlet_delta')).toBe('75');
  });
});
