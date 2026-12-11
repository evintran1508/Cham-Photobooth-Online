# Công việc cải thiện tải ảnh và chụp ngay

Các mục bên dưới dành cho giai đoạn triển khai [kế hoạch](plan.md). Sau mỗi nhóm, chạy `npm run lint`, `npm test` và `npm run build`.

## 1. Tải một tệp cho mỗi lần bấm

Không có phụ thuộc. Phạm vi vừa, gồm `DispenserRevealModal.tsx`, `History.tsx`, tiện ích xuất ảnh dùng chung và kiểm thử. Nếu thêm thư viện ZIP, kiểm tra dung lượng và cập nhật tệp khóa gói.

- [ ] Trước khi sửa, ghi lại trình duyệt, số hộp thoại và số tệp thực nhận khi bấm tải khung 4 ô từ màn hình xuất và Kho ảnh.
- [ ] Bỏ cả hai vòng tải cách nhau 200 ms. Kiểm thử mỗi thao tác tải chỉ gọi hàm tải xuống một lần, kể cả khi bấm lặp lúc đang xử lý.
- [ ] Mở PNG và giải nén ZIP cho khung 2, 4 và 9 ô. Kiểm tra lần lượt 3, 5 và 10 PNG trong ZIP, tên riêng biệt, đúng thứ tự sau đổi ô và đúng bộ lọc. Thử cả khi tắt tự lưu và khi mở ảnh cũ.

## 2. Chia sẻ cả bộ khi thiết bị hỗ trợ

Phụ thuộc mục 1. Phạm vi vừa, gồm hai màn hình xuất ảnh, tiện ích dùng chung và kiểm thử.

- [ ] Kiểm thử với trình duyệt hỗ trợ cả bộ, chỉ hỗ trợ một ảnh và thiếu API chia sẻ. Chỉ mở bảng chia sẻ một lần khi có thể gửi đủ bộ.
- [ ] Thử hủy, lỗi chuẩn bị ảnh và lỗi chia sẻ. Kiểm tra không tự tải tiếp, có thể thử lại và vẫn tải được ảnh ghép khi dữ liệu ảnh lẻ thiếu.
- [ ] Kiểm tra nhãn “Lưu vào Kho ảnh”, tự lưu, sao chép, chia sẻ ảnh ghép và tải riêng ảnh đang xem.

### Mốc kiểm tra tải ảnh

- [ ] Chạy ba lệnh kiểm tra. Trên Safari iPhone, Chrome Android và máy tính, ghi nhận số yêu cầu tải, số lần xác nhận và nội dung tệp thực nhận tại cả hai màn hình. Thử mở và đóng nhiều lần với khung 9 ô.

## 3. Giữ giá trị 0 trong cài đặt và phiên chụp

Độc lập với mục 1 và 2. Phạm vi vừa, gồm `src/store.ts`, `src/pages/Join.tsx`, `server/sessionStore.mjs`, `server/socketServer.mjs` và `src/features/live-webrtc/useLiveRoom.ts`.

- [ ] Kiểm thử lưu và khôi phục 0, 3, 5, 10. Dữ liệu khởi tạo thiếu hoặc không hợp lệ dùng 3 giây. Bản cập nhật chỉ đổi bộ lọc không làm đổi hẹn giờ.
- [ ] Bổ sung kiểm thử Relay tạo và đọc lại phiên có 0 giây. Xác nhận người mở liên kết nhận đúng 0.
- [ ] Kiểm thử tạo phòng Live, tham gia, chuyển 3 → 0 → 5 và vào lại phòng. Cả hai máy nhận cùng giá trị.

## 4. Hiển thị “Tắt” và chụp ngay

Phụ thuộc mục 3. Phạm vi vừa, gồm `Setup.tsx`, `BoothSession.tsx`, `LiveBooth.tsx`, phần chọn thời gian dùng chung và `README.md`.

- [ ] Ba màn hình hiển thị đủ bốn lựa chọn, không tràn ở chiều rộng 320 px. Phần tóm tắt hiện “Tắt” và vẫn đúng sau khi tải lại.
- [ ] Thử chụp từng tấm, chụp lại và chụp tự động trong các chế độ có hỗ trợ. Khi tắt, không xuất hiện số đếm hay tiếng bíp. Không chụp trùng hoặc bỏ ô. Live vẫn đồng bộ.
- [ ] Thử lại 3, 5, 10 giây với âm thanh bật và tắt. Kiểm tra phiên cũ và người dùng mới.

### Mốc nghiệm thu

- [ ] Chạy ba lệnh kiểm tra. Chụp một bộ khi tắt đếm ngược, đổi thứ tự ảnh, xuất ảnh và tải lại từ Kho ảnh trên điện thoại. Đối chiếu đủ ảnh ở cả hai lần.
