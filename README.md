# VIMDA Filter Plus (Chrome Extension)

Chrome Extension (Manifest V3) tích hợp trực tiếp bảng lọc nâng cao vào trang tra cứu Văn bản công bố của Bộ Y tế:
`https://vimda.moh.gov.vn/web/guest/van-ban-cong-bo`

## Tính năng chính

1. **Bổ sung 4 trường lọc chuyên sâu** ngay trên giao diện trang web:
   - **Hãng sản xuất** (Cơ sở sản xuất / Địa chỉ / Nước sản xuất)
   - **Hãng chủ sở hữu** (Chủ sở hữu trang thiết bị y tế)
   - **Chủng loại**
   - **Mã sản phẩm**
2. **Hỗ trợ hồ sơ theo cụm (≥ 2 sản phẩm / Cụm IVD / nhiều model):**
   - Tự động phát hiện các hồ sơ có trường `"Theo phụ lục"` (`PHU_LUC_*.pdf`).
   - Dùng `pdfjs-dist` đóng gói cục bộ ngay trong extension để tải và trích xuất bảng chi tiết 8 cột trong file `PHU_LUC_*.pdf`, đối chiếu chính xác từng sản phẩm trong cụm và hiển thị ngay danh sách mục khớp kèm link mở Phụ lục PDF.
3. **Tối ưu tốc độ & Cache IndexedDB:**
   - Lưu tạm dữ liệu hồ sơ & Phụ lục PDF đã đọc trong trình duyệt (TTL 14 ngày) để các lần lọc tiếp theo chạy tức thì.
   - Bỏ qua bước tải PDF khi chỉ lọc theo *Hãng chủ sở hữu* hoặc khi chủ sở hữu không khớp.
   - Hỗ trợ quét nhiều trang (tối đa 75 hồ sơ/trang), có thanh tiến trình và nút **Dừng**.
   - Hỗ trợ lọc không phân biệt dấu tiếng Việt, không phân biệt hoa/thường và ngăn cách nhiều từ khóa (OR) bằng dấu `;`.

## Cài đặt & Build

```bash
npm install
npm run build
```

Sau khi build xong, thư mục `dist/` chứa bản extension hoàn chỉnh:
1. Mở Chrome và truy cập `chrome://extensions/`
2. Bật **Developer mode** (Chế độ dành cho nhà phát triển) ở góc trên bên phải.
3. Bấm **Load unpacked** (Tải tiện ích đã giải nén) và chọn thư mục `dist/`.
4. Mở `https://vimda.moh.gov.vn/web/guest/van-ban-cong-bo` — bảng **VIMDA Filter+** sẽ tự động xuất hiện ngay dưới khung tìm kiếm gốc.

## Phát triển & Kiểm thử

```bash
npm run typecheck   # Kiểm tra kiểu TypeScript
npm test            # Chạy unit tests (Vitest)
npm run watch       # Tự động rebuild khi sửa code
```
