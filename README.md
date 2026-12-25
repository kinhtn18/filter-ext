# VIMDA Filter Plus — Chrome Extension

Tiện ích mở rộng cho Google Chrome giúp bổ sung bộ lọc nâng cao ngay trên trang tra cứu **Văn bản công bố Trang thiết bị y tế — Bộ Y tế** (`https://vimda.moh.gov.vn/web/guest/van-ban-cong-bo`).

---

## Tải về & Cài đặt nhanh (Dành cho người dùng cuối)

1. Vào trang **[Releases mới nhất](https://github.com/kinhtn18/filter-ext/releases/latest)** và tải file **`vimda-filter-plus-v1.0.0.zip`**.
2. Giải nén file `.zip` vào một thư mục cố định trên máy.
3. Mở Chrome → truy cập `chrome://extensions` → bật **Chế độ dành cho nhà phát triển (Developer mode)** → bấm **Tải tiện ích đã giải nén (Load unpacked)** → chọn thư mục vừa giải nén.

👉 Xem hướng dẫn chi tiết từng bước tại **[HUONG_DAN_CAI_DAT.md](./HUONG_DAN_CAI_DAT.md)**.

---

## Tính năng chính

- **Bổ sung 4 trường lọc chuyên sâu** nhúng trực tiếp vào giao diện VIMDA:
  - **Hãng sản xuất** (Cơ sở sản xuất / Địa chỉ / Nước sản xuất)
  - **Hãng chủ sở hữu** (Chủ sở hữu trang thiết bị y tế)
  - **Chủng loại**
  - **Mã sản phẩm**
- **Hỗ trợ hồ sơ theo cụm (≥ 2 sản phẩm / Cụm IVD / nhiều model):**
  - Tự động phát hiện các hồ sơ có `"Theo phụ lục"` (`PHU_LUC_*.pdf`).
  - Tích hợp sẵn `pdfjs-dist` cục bộ để đọc bảng chi tiết 8 cột trong `PHU_LUC_*.pdf` và hiển thị ngay danh sách sản phẩm khớp kèm link mở Phụ lục PDF.
- **2 chế độ tìm kiếm linh hoạt:**
  - **Lọc nâng cao (Real-time):** Quét trực tiếp trên danh sách đã lọc sơ bộ từ bộ lọc gốc của VIMDA, có bộ nhớ đệm **IndexedDB** (lọc lại tức thì), tự xử lý giới hạn tốc độ Nginx (HTTP 503), hiển thị tiến trình trực quan theo màu trạng thái.
  - **Tìm nhanh toàn cổng ↗ / Tìm Phụ lục PDF ↗:** Tìm tức thì trong < 1 giây trên toàn bộ kho dữ liệu nhiều năm của cổng VIMDA thông qua Google Index.
- **Tiện ích nhập liệu:** Không phân biệt dấu tiếng Việt, không phân biệt hoa/thường, hỗ trợ tìm nhiều từ khóa (OR) bằng dấu `;`.

---

## Dành cho nhà phát triển (Build & Đóng gói)

```bash
npm install
npm run typecheck   # Kiểm tra kiểu TypeScript
npm test            # Chạy unit tests (Vitest)
npm run build       # Build vào thư mục dist/
npm run pack        # Build & đóng gói release/vimda-filter-plus-v<version>.zip
```
