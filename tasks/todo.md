# Công việc cải thiện tải ảnh, chụp ngay và mời bạn bằng mã QR

Các mục bên dưới dành cho giai đoạn triển khai [kế hoạch](plan.md). Sau mỗi nhóm, chạy `npm run lint`, `npm test` và `npm run build`.

## 1. Nút “Tải Ảnh” chỉ tải ảnh photobooth

Phạm vi gồm `PhotoDownloads.tsx`, `DispenserRevealModal.tsx` và `History.tsx`.

- [x] Gỡ nút tải ZIP, chia sẻ cả bộ, hướng dẫn giải nén và trạng thái chuẩn bị cả bộ khỏi màn hình nhận ảnh, thẻ và chi tiết trong Kho ảnh.
- [x] Chỉ truyền ảnh photobooth vào phần tải và chia sẻ. Giữ nhãn “Tải Ảnh”. Kiểm tra tải bộ chỉ có ảnh photobooth.
- [x] Mô phỏng sao chép và chia sẻ trong Chrome. Đối chiếu đúng một ảnh photobooth và xác nhận không phát sinh lượt tải khi hủy hoặc gặp lỗi chia sẻ.

## 2. Chỉ tải ảnh đơn từ Kho ảnh

Kiểm tra sau mục 1. Phạm vi gồm `DispenserRevealModal.tsx`, `History.tsx` và dữ liệu Kho ảnh hiện có.

- [x] Kiểm tra tự lưu và “Lưu vào Kho ảnh” đều lưu được ảnh photobooth cùng từng ảnh đơn. Khi tắt tự lưu, nhắc người dùng lưu nếu muốn lấy ảnh đơn về sau. Thử trường hợp lưu lỗi và thử lại.
- [x] Mở Kho ảnh → Xem ảnh nhỏ → chọn một tấm. Xác nhận chưa phát sinh yêu cầu tải. Đối chiếu tệp với ảnh đang xem sau khi nhấn “Tải ảnh này”. Đã kiểm tra hai tấm sau khi đổi thứ tự ô trong khung 4 ảnh.
- [x] Tải thành công từ bản ghi cũ chỉ có ảnh photobooth. Các bộ có ảnh đơn hiển thị đường tải từng tấm.

### Dọn mã và cập nhật kiểm thử sau mục 1–2

- [x] Gỡ `src/lib/photoArchive.ts`, rà lại `fflate` rồi cập nhật `package.json` và tệp khóa. Sửa mô tả xuất ảnh trong README.
- [x] Thay kiểm thử ZIP trong `tests/photo-export.test.mjs` bằng kiểm thử số lần tải và dữ liệu tệp được chọn. Giữ kiểm thử đếm ngược.

### Mốc kiểm tra tải ảnh

- [x] Lint, build và 9 bài kiểm thử đều đạt. Chrome ở chiều rộng 320 px và 1200 px tải đúng một tệp mỗi lần bấm cho các khung 2, 4 và 9 ô. Nội dung ảnh photobooth và ảnh đơn đều khớp bản xem trước.
- [ ] Nghiệm thu tải ảnh và chia sẻ trên Safari iPhone và Chrome Android bằng thiết bị thật.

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

## 7. Chuyển cách xem trong phòng chụp trên điện thoại

Mở rộng mục 4. Phạm vi vừa, gồm thanh chuyển dùng chung, `BoothSession.tsx`, `LiveCallStage.tsx` và `LiveBooth.tsx`.

- [ ] Thử ở chiều rộng 320, 390 và 430 px. Thấy rõ hai nhãn **Cam lớn** và **Theo khung**, trạng thái lựa chọn và vùng chạm cao ít nhất 44 px. Phân biệt được nút đổi camera trước/sau.
- [ ] Kiểm tra **Đổi cam** ở góc trên bên phải khung chụp trong cả hai cách xem của Solo, Relay và Live. Nút giữ nguyên vị trí khi chuyển ô, không còn lặp ở hàng dưới. Đổi camera trước/sau vẫn giữ ô và cách xem, không che nút chụp lại và không in biểu tượng lên ảnh.
- [ ] Trong Live, thử bạn vào rồi rời phòng. Cả **1/2 · Chờ bạn** và **2/2 · Đã vào phòng** đều nằm bên trái cùng hàng với tiêu đề **Live**. Kiểm tra tiêu đề vẫn ở giữa khi có nút bật loa, các nút bên phải không chồng lấn và hàng mã phòng bên dưới vẫn dùng được.
- [ ] Chụp một tấm, đổi qua lại hai lần rồi kiểm tra ô đang chọn, ảnh cũ, bộ đếm và camera. Thử khi đang đếm. Không xin lại quyền, chụp thêm ảnh hoặc khởi động lại luồng video.

## 8. Xem camera trong ô của Solo và Relay

Sau mục 7. Phạm vi nhỏ, gồm `BoothSession.tsx` và phần hiển thị video trong khung.

- [ ] Bỏ camera nhỏ phía trên. Chụp khung 4 ô, chọn một ô trống khác rồi chụp lại ô đầu. Camera luôn nằm trong ô đang chụp, giữ chế độ xem và không che ảnh đã lưu. Kiểm tra cả hai lượt Relay với các ô xen kẽ.
- [ ] Thử tắt hẹn giờ với nút đỏ, chụp thủ công và tự động khi có đếm ngược. Đối chiếu ảnh lưu với góc nhìn trong ô, kể cả camera sau và ô khác tỉ lệ. Kiểm tra dừng chuỗi, chụp lại từ đầu và hoàn tất lượt.

### Mốc kiểm tra sau mục 7–8

- [ ] Chạy lint, test và build. Thử dải dọc 1×4, khung 1 to 3 nhỏ và lưới 3×3. Ô hiện tại luôn nhìn thấy được, không tràn ngang và nút chụp vẫn dễ bấm. Xoay màn hình và kiểm tra lại giao diện máy tính.

## 9. Xem đúng người đến lượt trong phòng Live

Sau mục 7, dùng lại cách đặt video của mục 8. Phạm vi vừa, gồm `LiveCallStage.tsx`, `LiveBooth.tsx` và `useLiveRoom.ts` nếu cần đồng bộ ô sau khi đổi lượt.

- [ ] Dùng hai máy có hình camera khác nhau, một máy chọn **Cam lớn**, máy kia chọn **Theo khung**. Đổi cách xem độc lập, kiểm tra đúng nguồn video, số ô và ảnh của từng người qua nhiều lượt. Thử cả phiên ghép đôi nếu có.
- [ ] Đổi thứ tự ô trống và ô đã có ảnh, chụp lại rồi chụp tiếp. Hai máy thống nhất ô và ảnh, không ghi đè nhầm. Thử kết nối yếu, khôi phục video và kiểm tra mic, âm thanh, bộ đếm.

### Mốc nghiệm thu hiển thị camera

- [ ] Chạy `npm run lint`, `npm test`, `npm run build`. Kiểm tra trên Safari iPhone và Chrome Android, đối chiếu ảnh đã xuất với bố cục từng ô và ghi rõ phần nào chỉ được thử bằng mô phỏng.

## Kết quả kiểm thử của phiên bản trước khi đổi luồng tải ảnh

- [x] Lint và build đạt. Cả 9 bài kiểm thử tự động đạt, gồm ZIP cho khung 2, 4 và 9 ô, lưu giá trị 0 giây trong Relay và đồng bộ các mức đếm ngược qua Socket.IO của Live.
- [x] Chrome ở chiều rộng 320 px ghi nhớ “Tắt” sau khi tải lại và chụp tự động khung 2 ô với camera giả. Mỗi lần bấm nhận đúng một tệp. Đã mở PNG và ZIP tải từ màn hình nhận ảnh, thẻ Kho ảnh và màn hình chi tiết.
- [x] Mô phỏng API chia sẻ trên Chrome để kiểm tra gửi đủ tệp, hủy và báo lỗi. Hai trường hợp sau đều dừng mà không tự tải thêm tệp.
- [x] Đã đọc clipboard và giải mã QR để đối chiếu đường dẫn Live và Relay. Mở lời mời trong phiên Chrome thứ hai, xác nhận Live vào phòng và Relay hoàn tất lượt chụp. Đã kiểm tra đóng bằng Escape và trả tiêu điểm về nút QR.
- [ ] Nghiệm thu trên thiết bị thật với Safari iPhone và Chrome Android, gồm hộp thoại tải xuống, chia sẻ hệ thống và quét QR bằng camera.
