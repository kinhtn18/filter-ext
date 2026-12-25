# Hướng dẫn cài đặt & sử dụng VIMDA Filter Plus (Dành cho mọi người)

Tiện ích **VIMDA Filter Plus** giúp bổ sung 4 ô lọc (**Hãng sản xuất, Hãng chủ sở hữu, Chủng loại, Mã sản phẩm**) ngay trên trang tra cứu Bộ Y tế (`vimda.moh.gov.vn/web/guest/van-ban-cong-bo`), hỗ trợ đọc cả **Phụ lục PDF của hồ sơ theo cụm**.

> Bạn **không cần cài phần mềm lập trình** hay chạy bất kỳ dòng lệnh nào — chỉ cần tải file `.zip` và làm theo 3 bước dưới đây (mất khoảng 1 phút).

---

## Bước 1: Tải và giải nén file cài đặt
1. Tải file **`vimda-filter-plus-v1.0.0.zip`** được gửi cho bạn.
2. Nhấp chuột phải vào file `.zip` → chọn **Giải nén (Extract All / Unzip)** vào một thư mục cố định trên máy (ví dụ: `Documents/vimda-filter-plus`).
   - *Lưu ý:* **Không xóa thư mục vừa giải nén** sau khi cài, vì Chrome sẽ đọc tiện ích trực tiếp từ thư mục này.

---

## Bước 2: Cài tiện ích vào trình duyệt Chrome
1. Mở **Google Chrome**, gõ dòng sau vào thanh địa chỉ rồi nhấn **Enter**:
   ```
   chrome://extensions
   ```
2. Ở góc trên bên phải màn hình, gạt bật công tắc **Chế độ dành cho nhà phát triển (Developer mode)** sang màu xanh.
3. Ở góc trên bên trái, bấm nút **Tải tiện ích đã giải nén (Load unpacked)**.
4. Chọn thư mục **`vimda-filter-plus`** bạn vừa giải nén ở Bước 1 → bấm **Select Folder (Chọn thư mục)**.
5. Thấy thẻ **VIMDA Filter Plus** xuất hiện với biểu tượng màu xanh dương là đã cài thành công!

---

## Bước 3: Sử dụng trên trang VIMDA
1. Truy cập trang tra cứu: `https://vimda.moh.gov.vn/web/guest/van-ban-cong-bo`
   *(Nếu đang mở sẵn trang thì bấm tải lại trang `F5` / `Cmd + R`).*
2. Bạn sẽ thấy khung **VIMDA Filter+** nằm ngay dưới khung tìm kiếm gốc của trang web.
3. **Cách dùng nhanh nhất:**
   - **(Khuyên dùng)** Dùng khung *Tìm kiếm nâng cao* gốc của trang web phía trên để thu hẹp sơ bộ (ví dụ theo Tên TBYT, Tên doanh nghiệp, Ngày công bố...) rồi bấm **Tìm kiếm**.
   - Nhập từ khóa vào 1 hoặc nhiều ô trong **VIMDA Filter+** (*Hãng sản xuất, Hãng chủ sở hữu, Chủng loại, Mã sản phẩm*).
     - Có thể gõ không dấu, không phân biệt chữ hoa/thường.
     - Muốn tìm nhiều từ khóa cùng lúc trong 1 ô, ngăn cách bằng dấu `;` (ví dụ: `Mindray; Roche`).
   - Chọn **Phạm vi** (*Trang hiện tại* hoặc *2 / 5 / 10 trang*) → bấm **Lọc nâng cao** (hoặc nhấn phím **Enter**).
   - Muốn tìm tức thì trong 1 giây trên toàn bộ kho dữ liệu nhiều năm của cổng → bấm **Tìm nhanh toàn cổng ↗** hoặc **Tìm Phụ lục PDF ↗**.

### Ý nghĩa màu sắc trạng thái:
- **Xanh dương (Đang quét):** Tiện ích đang kiểm tra từng hồ sơ, bạn có thể bấm **Dừng** bất cứ lúc nào.
- **Xanh lá (Hoàn tất):** Đã quét xong và tìm thấy hồ sơ khớp — thông tin chi tiết & bảng sản phẩm khớp trong Phụ lục PDF hiện ngay dưới mỗi dòng.
- **Vàng cam (Hoàn tất • 0 kết quả):** Không có hồ sơ khớp trong số trang đã chọn (thử tăng số trang, kiểm tra xem có quên xóa từ khóa ở ô khác không, hoặc bấm **Tìm nhanh toàn cổng ↗**).

---

## Cách cập nhật khi có phiên bản mới
1. Tải file `.zip` phiên bản mới về và **giải nén đè** vào đúng thư mục `vimda-filter-plus` cũ.
2. Mở lại `chrome://extensions` → bấm nút **Tải lại (↻)** trên thẻ **VIMDA Filter Plus**.
3. Tải lại trang VIMDA (`F5` / `Cmd + R`) là xong.
