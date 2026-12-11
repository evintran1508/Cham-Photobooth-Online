# Kế hoạch cải thiện tải ảnh và thêm tùy chọn chụp ngay

## Mục tiêu

Mỗi thao tác tải chỉ tạo một yêu cầu tải xuống. Người dùng có thể lấy riêng ảnh ghép hoặc lấy đủ bộ ảnh. Khi tắt đếm ngược, máy chụp ngay khi sẵn sàng và ghi nhớ lựa chọn cho lần sau.

## 1. Ưu tiên sửa tải ảnh trên điện thoại

Trong [màn hình xuất ảnh](../src/features/export-reveal/DispenserRevealModal.tsx) và [Kho ảnh](../src/pages/History.tsx), ứng dụng tải ảnh ghép trước, rồi lần lượt tải từng ảnh lẻ với khoảng chờ 200 ms. Khung 4 ô tạo 5 yêu cầu từ một lần bấm. Điều này giải thích số lần hỏi xác nhận. Cần tái hiện trên điện thoại để xác định vì sao chỉ một ảnh được lưu. Việc gọi [download](https://developer.mozilla.org/en-US/docs/Web/API/HTMLAnchorElement/download) không xác nhận tệp đã được lưu thành công.

### Trải nghiệm đề xuất

| Thao tác | Kết quả với khung 4 ô |
| --- | --- |
| **Tải ảnh ghép (PNG)**, nút chính | Một tệp PNG đúng như bản xem trước. |
| **Tải cả bộ (ZIP)** | Một tệp ZIP chứa ảnh ghép và 4 ảnh lẻ theo thứ tự đã chỉnh. Hiển thị số ảnh trước khi tải và ghi rõ cần giải nén. |
| **Chia sẻ cả bộ**, khi máy hỗ trợ | Mở bảng chia sẻ hệ thống một lần với đủ 5 PNG. Người dùng có thể chọn lưu ảnh nếu thiết bị có tùy chọn này. |
| **Tải ảnh này** trong Kho ảnh | Giữ cách tải một ảnh đang xem. |

Áp dụng cùng quy tắc cho ảnh vừa xuất, thẻ trong Kho ảnh và màn hình chi tiết. Đặt các lựa chọn phụ trong một menu nếu thiếu chỗ. Giữ chức năng chia sẻ ảnh ghép. Đổi nhãn “Lưu lại” thành “Lưu vào Kho ảnh” để phân biệt với thư viện ảnh điện thoại.

### Cách triển khai và giới hạn

- Dùng chung một danh sách gồm ảnh ghép và ảnh từng ô. Tận dụng dữ liệu PNG đã tạo để lưu vào Kho ảnh. Với ảnh cũ, đọc trực tiếp từ IndexedDB. Nếu thiếu ảnh, báo rõ và vẫn cho tải ảnh ghép.
- Đóng gói ZIP ngay trên thiết bị khi có yêu cầu, giữ nguyên PNG và tránh nén lại. Không gửi ảnh lên dịch vụ mới. Chặn bấm lặp khi đang chuẩn bị và giải phóng dữ liệu tạm khi đóng. Kiểm tra bộ nhớ với khung 9 ô.
- Chuẩn bị tệp trước khi bật nút chia sẻ. Kiểm tra [canShare](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/canShare) với cả danh sách rồi gọi [share](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/share) từ lần bấm. Nếu không hỗ trợ hoặc gặp lỗi, cho người dùng chọn ZIP. Nếu họ hủy, dừng tại đó.
- Ứng dụng kiểm soát số yêu cầu gửi đi. Trình duyệt và hệ điều hành quyết định hộp thoại, quyền và nơi lưu. Không báo “Đã lưu vào thư viện” khi chưa có bằng chứng.

## 2. Tắt đếm ngược

Thêm **Tắt · 3 giây · 5 giây · 10 giây** tại mục “Đếm ngược mỗi tấm” ở màn hình thiết lập, phòng Solo/Relay và phòng Live. Hiển thị “Tắt” ở phần tóm tắt và giữ mặc định 3 giây cho người mới.

- Lưu “Tắt” bằng số `0`. Chỉ nhận `0, 3, 5, 10`. Sửa các chỗ dùng `|| 3` hoặc kiểm tra giá trị đúng/sai làm mất số 0 khi tải lại, mở liên kết Relay, tạo phòng và cập nhật Live. Khi cập nhật một phần, bỏ qua trường không được gửi.
- Các vòng đếm hiện chạy khi số giây lớn hơn 0. Khi tắt, bỏ số đếm và tiếng bíp, giữ hiệu ứng chụp và âm màn trập theo cài đặt. Áp dụng cho chụp từng tấm, chụp lại và chụp tự động.
- Chụp tự động vẫn giữ nhịp nghỉ ngắn giữa hai tấm. Live giữ khoảng đồng bộ hiện có khoảng 350 ms trước khi bắt đầu để hai máy cùng chụp. Người muốn chủ động đổi dáng có thể dùng chế độ từng tấm.

## Thứ tự nghiệm thu

1. Tái hiện lỗi, triển khai tải một PNG và ZIP ở cả hai màn hình. Giải nén và đối chiếu đủ ảnh trước khi thêm chia sẻ nhiều ảnh.
2. Kiểm tra chia sẻ trên máy hỗ trợ, máy không hỗ trợ và trường hợp hủy. Không phát sinh tải tự động.
3. Kiểm tra “Tắt” qua tải lại trang, liên kết Relay và hai máy Live. Chạy lại các mức cũ.
4. Đối chiếu trên Safari iPhone, Chrome Android và trình duyệt máy tính theo [danh sách công việc](todo.md). Ghi riêng kết quả thực tế trên từng máy.
