# Công việc cải thiện tải ảnh, chụp ngay và mời bạn bằng mã QR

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

### Mốc kiểm tra chụp ngay

- [ ] Chạy ba lệnh kiểm tra. Chụp một bộ khi tắt đếm ngược, đổi thứ tự ảnh, xuất ảnh và tải lại từ Kho ảnh trên điện thoại. Đối chiếu đủ ảnh ở cả hai lần.

## 5. Hiện mã QR và liên kết mời trong Live

Độc lập với mục 1–4. Phạm vi vừa, gồm `src/pages/LiveBooth.tsx`, hộp thoại dùng chung `src/components/InviteDialog.tsx`, kiểm thử và hai tệp quản lý gói nếu cần thêm thư viện tạo QR.

- [ ] Đổi nhãn, tiêu đề và `aria-label` của nút cạnh mã phòng thành “Sao chép mã phòng”. Kiểm tra nội dung dán khớp chính xác `live.roomId`, không kèm tên miền, đường dẫn hay khoảng trắng. Dán vào ô “Tham gia bằng mã phòng” trên máy khác và xác nhận vào đúng phòng.
- [ ] Thêm “Hiện mã QR” cạnh nút sao chép mã phòng khi đang chờ bạn. Trong hộp thoại, kiểm tra “Sao chép link mời” sao chép URL đầy đủ của `/live/{roomId}`, trùng với liên kết hiển thị và nội dung QR. Thử lần lượt hai nút để kiểm tra phản hồi độc lập, kể cả khi bị từ chối quyền hoặc tạo QR lỗi.
- [ ] Thử đóng bằng × và Escape, kiểm tra tiêu điểm, camera và kết nối. Dùng máy thứ hai quét để vào phòng. Kiểm tra hộp thoại đóng khi đủ người, hai máy chụp được cùng nhau và cả mã lẫn liên kết đổi đúng khi tạo phòng mới.

## 6. Dùng cùng hộp thoại cho Relay

Phụ thuộc mục 5. Phạm vi nhỏ, gồm `src/pages/Share.tsx` và kiểm thử lời mời Relay.

- [ ] Sau lượt chụp đầu, mở “Hiện mã QR” bên cạnh “Sao chép link mời”. Kiểm tra liên kết hiện trên màn hình, nội dung sao chép và QR cùng trỏ đến URL đầy đủ của `/join/{id}`. Giữ thông tin thời hạn 7 ngày.
- [ ] Quét trên máy khác, xác nhận đúng ảnh và ô trống rồi chụp tiếp. Để hộp thoại phía người gửi mở trong lúc thử và kiểm tra nó tự đóng khi phiên hoàn tất.
- [ ] Thử phiên đã hoàn tất, hết hạn hoặc không tồn tại. Không hiện lời mời mới và giữ nguyên thông báo hoặc bước tiếp theo của phiên.

### Mốc nghiệm thu lời mời

- [ ] Chạy ba lệnh kiểm tra. Thử cả hai chế độ trên điện thoại và máy tính với địa chỉ truy cập được từ thiết bị thứ hai. Kiểm tra ở chiều rộng 320 px, liên kết dài và màn hình ngang. Dùng camera iPhone và Android quét mã thực tế, sau đó thử mở liên kết sao chép trong phiên tương đương.

## Kết quả kiểm thử khi triển khai

- [x] Lint và build đạt. Cả 9 bài kiểm thử tự động đạt, gồm ZIP cho khung 2, 4 và 9 ô, lưu giá trị 0 giây trong Relay và đồng bộ các mức đếm ngược qua Socket.IO của Live.
- [x] Chrome ở chiều rộng 320 px ghi nhớ “Tắt” sau khi tải lại và chụp tự động khung 2 ô với camera giả. Mỗi lần bấm nhận đúng một tệp. Đã mở PNG và ZIP tải từ màn hình nhận ảnh, thẻ Kho ảnh và màn hình chi tiết.
- [x] Mô phỏng API chia sẻ trên Chrome để kiểm tra gửi đủ tệp, hủy và báo lỗi. Hai trường hợp sau đều dừng mà không tự tải thêm tệp.
- [x] Đã đọc clipboard và giải mã QR để đối chiếu đường dẫn Live và Relay. Mở lời mời trong phiên Chrome thứ hai, xác nhận Live vào phòng và Relay hoàn tất lượt chụp. Đã kiểm tra đóng bằng Escape và trả tiêu điểm về nút QR.
- [ ] Nghiệm thu trên thiết bị thật với Safari iPhone và Chrome Android, gồm hộp thoại tải xuống, chia sẻ hệ thống và quét QR bằng camera.
