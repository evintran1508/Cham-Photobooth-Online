# Kế hoạch cải thiện tải ảnh, chụp ngay và mời bạn bằng mã QR

## Mục tiêu

Nút **Tải Ảnh** tải đúng một ảnh photobooth hoàn chỉnh. Người dùng muốn lấy ảnh đơn sẽ vào **Kho ảnh**, mở tấm cần lấy rồi nhấn **Tải ảnh này**. Khi tắt đếm ngược, máy chụp ngay khi sẵn sàng và ghi nhớ lựa chọn cho lần sau. Với Live và Relay, người dùng có thể gửi liên kết hoặc đưa mã QR cho bạn quét tại chỗ.

## 1. Ưu tiên ảnh photobooth khi tải

Hiện tại nút “Tải Ảnh” đã tải riêng ảnh photobooth. Các lựa chọn “Tải cả bộ” và “Chia sẻ cả bộ” vẫn xuất hiện bên cạnh. Gỡ hai lựa chọn này cùng số lượng tệp, hướng dẫn giải nén và thông báo chuẩn bị cả bộ ở tất cả các màn hình.

### Người dùng nhận được gì khi bấm tải

| Vị trí và thao tác | Kết quả với khung 4 ô |
| --- | --- |
| Màn hình nhận ảnh → **Tải Ảnh** | Một ảnh PNG hoàn chỉnh, đúng khung, thứ tự 4 ô, bộ lọc và chữ trên bản xem trước. |
| Kho ảnh → thẻ hoặc chi tiết bộ ảnh → **Tải Ảnh** | Một ảnh photobooth đã lưu của bộ đó. |
| Kho ảnh → **Xem ảnh nhỏ** → chọn một tấm → **Tải ảnh này** | Một ảnh đơn đúng tấm đang xem. Muốn lấy thêm tấm nào, người dùng chọn và tải tấm đó. |

Áp dụng cho Solo, Live và Relay. Giữ nguyên nhãn **Tải Ảnh**. Tại màn hình nhận ảnh, **Sao chép** và **Chia sẻ ảnh ghép** chỉ dùng ảnh photobooth. Nếu người dùng hủy chia sẻ, dừng tại đó.

### Cách triển khai

1. Đơn giản hóa [PhotoDownloads](../src/components/PhotoDownloads.tsx) và hai nơi sử dụng là [màn hình nhận ảnh](../src/features/export-reveal/DispenserRevealModal.tsx) và [Kho ảnh](../src/pages/History.tsx). Nút chính chỉ cần dữ liệu ảnh photobooth (`stripBlob`) và tên tệp. Mỗi lần bấm gọi hàm tải đúng một lần, kể cả khi ảnh đơn đang được xử lý hoặc bị thiếu.
2. Giữ dữ liệu từng ô (`cellBlobs`) trong Kho ảnh trên thiết bị. Mở Kho ảnh, xem chi tiết hay chọn ảnh chỉ hiển thị bản xem trước. Chỉ nút tải trong trình xem mới tải tấm đang mở. Dùng lại dữ liệu đã lưu, kể cả bộ cũ chỉ có ảnh photobooth.
3. Giữ lựa chọn tự lưu và lưu thủ công. Khi tắt tự lưu, hiển thị lời nhắc ngắn cạnh **Lưu vào Kho ảnh** để người dùng biết cần lưu trước khi rời màn hình nếu muốn tải ảnh đơn sau này. Nếu lưu thất bại, báo lỗi và cho thử lại, vẫn cho tải ảnh photobooth.
4. Gỡ tiện ích tạo ZIP và phụ thuộc `fflate` sau khi rà soát nơi sử dụng. Cập nhật README và thay kiểm thử ZIP bằng kiểm thử tải đúng tệp. Giữ phần kiểm thử đếm ngược trong cùng tệp.

## 2. Tắt đếm ngược

Thêm **Tắt · 3 giây · 5 giây · 10 giây** tại mục “Đếm ngược mỗi tấm” ở màn hình thiết lập, phòng Solo/Relay và phòng Live. Hiển thị “Tắt” ở phần tóm tắt và giữ mặc định 3 giây cho người mới.

- Lưu “Tắt” bằng số `0`. Chỉ nhận `0, 3, 5, 10`. Sửa các chỗ dùng `|| 3` hoặc kiểm tra giá trị đúng/sai làm mất số 0 khi tải lại, mở liên kết Relay, tạo phòng và cập nhật Live. Khi cập nhật một phần, bỏ qua trường không được gửi.
- Các vòng đếm hiện chạy khi số giây lớn hơn 0. Khi tắt, bỏ số đếm và tiếng bíp, giữ hiệu ứng chụp và âm màn trập theo cài đặt. Áp dụng cho chụp từng tấm, chụp lại và chụp tự động.
- Chụp tự động vẫn giữ nhịp nghỉ ngắn giữa hai tấm. Live giữ khoảng đồng bộ hiện có khoảng 350 ms trước khi bắt đầu để hai máy cùng chụp. Người muốn chủ động đổi dáng có thể dùng chế độ từng tấm.

### 2.1. Chuyển giữa camera lớn và chụp theo khung trên điện thoại

Trong phòng chụp, đặt một thanh hai lựa chọn **Cam lớn | Theo khung** ngay phía trên vùng xem. Hiện cả biểu tượng và chữ ở cả hai chế độ, đánh dấu lựa chọn đang bật và dành ít nhất 44 px chiều cao để chạm. Giữ **Cam lớn** làm mặc định khi vào phòng. Mỗi máy tự chọn cách xem trong phiên, kể cả khi hai người trong phòng Live chọn khác nhau. Giữ giao diện máy tính như hiện tại.

**Vị trí các nút và trạng thái trên điện thoại**

- Trong Solo, Relay và Live, chuyển nút **Đổi cam** (trước/sau) từ hàng điều khiển dưới khung lên góc trên bên phải, ngay trên khung chụp. Giữ nút tại vị trí này trong cả hai cách xem, kể cả khi camera chuyển ô. Dành vùng chạm ít nhất 44 × 44 px, tránh che số đếm và nút chụp lại. Nút chỉ hiện trên màn hình xem trước, không xuất hiện trong ảnh lưu.
- Trên [hàng tiêu đề phòng Live](../src/pages/LiveBooth.tsx), đặt **1/2 · Chờ bạn** bên trái, **Live** ở giữa và các nút điều khiển phòng bên phải. Khi bạn vào phòng, cập nhật thành **2/2 · Đã vào phòng** ngay tại vị trí đó. Trên màn hình hẹp, cho phần chữ trạng thái xuống dòng trong cột trái để giữ tiêu đề ở giữa. Hàng bên dưới giữ mã phòng, nút sao chép mã và nút QR khi đang chờ.

| Thao tác | Kết quả mong đợi |
| --- | --- |
| Chọn **Cam lớn** | Camera chính và dãy ảnh thu nhỏ như hiện tại. Trong Live vẫn thấy người còn lại ở góc. |
| Chọn **Theo khung** | Bỏ ô camera 48 × 36 px ở đầu khung. Video lấp đầy ô đang chụp, có viền đỏ và cắt theo đúng tỉ lệ ô. Hiện số ô và lượt chụp phía trên khung để không che mặt. |
| Chụp xong ô 1 | Ảnh vừa chụp nằm lại ở ô 1. Camera chuyển sang ô trống hợp lệ tiếp theo. Các ô còn lại giữ ảnh hoặc số thứ tự. |
| Chọn ô trống được phép trong Solo/Relay hoặc chụp lại một ô của mình | Camera đến đúng ô đó, vẫn ở **Theo khung**. Các ảnh khác giữ nguyên. Khi đủ ảnh, hiện bước tiếp theo và không để video đè lên ảnh. |
| Chuyển cách xem giữa phiên | Giữ nguyên ô, ảnh, lượt, bộ đếm và âm thanh. Đổi cách xem không kích hoạt chụp hay đổi camera trước/sau. |

**Cách triển khai**

1. Dùng chung thanh chuyển chế độ cho [Solo/Relay](../src/features/wysiwyg-booth/BoothSession.tsx) và [Live](../src/features/live-webrtc/LiveCallStage.tsx). Thay hai nút xem khung và quay lại đang ở hai vị trí khác nhau. Giữ nút chuyển camera trước/sau riêng. Với dải dài, giữ thanh chuyển và nút chụp trong tầm tay, tự cuộn vùng khung vừa đủ để thấy ô đang chụp. Với lưới dày, có thể chuyển sang **Cam lớn** để căn mặt rồi trở về đúng ô.
2. Giữ phần tử video dùng để lấy ảnh ổn định. Di chuyển vùng hiển thị theo tọa độ của `layout.cells`, dùng cùng cách căn giữa, cắt và lật như ảnh chụp. Không mở thêm camera khi chuyển ô. Dùng ô đang chụp và dữ liệu ảnh hiện có để xác định vị trí, tránh tạo bộ đếm ô riêng. Số đếm và chớp sáng chỉ là lớp hiển thị, không đi vào ảnh lưu.
3. Solo và Relay dùng `activeCell` và danh sách ô được chụp. Bỏ thao tác tự trở về camera lớn khi chọn ô. Với Relay, giữ nguyên ảnh đã nhận và bỏ qua ô của người kia. Khi tắt hẹn giờ, giữ một nút chụp tròn đỏ ở giữa. Camera chuyển ô sau mỗi ảnh, chờ lần bấm kế tiếp. Khi bật hẹn giờ, giữ chụp thủ công và tự động.
4. Live dùng lượt và ô đang đồng bộ của phòng. Hiện camera của người đến lượt trên cả hai máy. Khi đổi lượt hoặc chụp lại, kiểm tra ô đã có ảnh trước khi chọn đích. Khi chờ video của bạn, dùng ảnh dự phòng hoặc báo đang kết nối, tránh hiện nhầm camera. Giữ nguồn video cục bộ và âm thanh hoạt động. Nếu phiên dùng kiểu ghép đôi, căn hai nửa theo thứ tự ảnh xuất.

Nghiệm thu theo [mục 7–9](todo.md#7-chuyển-cách-xem-trong-phòng-chụp-trên-điện-thoại), đặc biệt khi đổi chế độ giữa lúc đếm ngược và chụp liên tiếp.

## 3. Mời bạn bằng mã QR trong Live và Relay

Trong Live, nút **Sao chép mã phòng** ngay cạnh mã phòng chỉ sao chép đúng mã đang hiển thị (`live.roomId`) để bạn dán vào ô “Tham gia bằng mã phòng”. Khi thành công, nút hiện “Đã sao chép mã phòng”. Để gửi liên kết, nhấn **Hiện mã QR** rồi dùng biểu tượng **Sao chép link mời** trong hộp thoại **Mời bạn chụp cùng**.

Trong Relay, giữ nút **Sao chép link mời** trên trang gửi lời mời vì trang này không có mã phòng nhập tay. Cả Live và Relay đều hiển thị mã QR và liên kết cùng lúc trong hộp thoại.

| Chế độ | Vị trí nút | Kết quả khi quét |
| --- | --- | --- |
| [Live](../src/pages/LiveBooth.tsx) | Cạnh “Sao chép mã phòng” khi đang chờ bạn | Mở `/live/{roomId}` để tham gia đúng phòng. Vẫn có thể nhập mã phòng thủ công. |
| [Relay](../src/pages/Share.tsx) | Cạnh “Sao chép link mời” sau khi người đầu tiên chụp xong | Mở `/join/{id}` với ảnh đã chụp và các ô còn trống. Trang `/share/{id}` dành cho người gửi theo dõi tiến độ. |

### Hộp thoại dùng chung

- Đặt mã QR đen trên nền trắng ở giữa, chừa viền trắng và giữ mã vuông khi thu nhỏ. Dòng hướng dẫn ghi “Quét để vào phòng Live” hoặc “Quét để chụp tiếp cùng bạn”.
- Ngay dưới mã QR, hiển thị đầy đủ liên kết có thể chọn, xuống dòng nếu dài, kèm nút biểu tượng có nhãn “Sao chép link mời”. Khi sao chép thành công, hiện dấu tích và “Đã sao chép link mời” trong 2 giây. Mỗi nút có trạng thái phản hồi riêng. Nếu bị chặn, hướng dẫn chọn và sao chép thủ công đúng mã phòng hoặc liên kết.
- Nội dung QR, liên kết hiển thị và nội dung sao chép trong hộp thoại phải là cùng một URL đầy đủ. Tạo QR ngay trên thiết bị để giữ kín liên kết mời. Nếu tạo QR lỗi, vẫn cho xem và sao chép liên kết.
- Cho phép đóng bằng nút × hoặc phím Escape và trả tiêu điểm về nút mở. Giữ camera, kết nối Live và cập nhật trạng thái Relay hoạt động khi hộp thoại mở. Đóng hộp thoại khi phòng đã đủ người, phiên Relay hoàn tất hoặc lời mời hết hiệu lực. Không hiển thị mã cũ khi đổi phòng.

## Thứ tự nghiệm thu

1. Với khung 2, 4 và 9 ô, kiểm tra mỗi lần nhấn “Tải Ảnh” chỉ nhận một ảnh photobooth đúng bản xem trước ở màn hình nhận ảnh, thẻ và chi tiết trong Kho ảnh.
2. Kiểm tra tự lưu, lưu thủ công và bộ ảnh cũ. Chọn hai ảnh đơn khác nhau trong Kho ảnh và đối chiếu từng tệp với tấm đã chọn. Kiểm tra chia sẻ một ảnh photobooth và hủy chia sẻ.
3. Kiểm tra “Tắt” qua tải lại trang, liên kết Relay và hai máy Live. Chạy lại các mức cũ.
4. Trong Live, dán mã vừa sao chép vào ô tham gia để kiểm tra. Với cả Live và Relay, dùng điện thoại thứ hai quét QR, so sánh đích đến với liên kết sao chép trong hộp thoại và hoàn thành một lượt chụp ở mỗi chế độ.
5. Đối chiếu trên Safari iPhone, Chrome Android và trình duyệt máy tính theo [danh sách công việc](todo.md). Ghi riêng kết quả thực tế trên từng máy.
