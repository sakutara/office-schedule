# Plan: Nút chia sẻ ảnh lịch (Calendar tab)

## Mục tiêu
Trong CalendarTab thêm nút "Chia sẻ" -> tạo ảnh PNG (screenshot dạng vẽ canvas) gồm lịch tháng đang xem + thông tin VP (số ngày đã đi / yêu cầu / còn lại, ngày làm việc) rồi gửi qua share sheet của điện thoại (Web Share API, `navigator.share({files})`). Không thêm dependency.

## Bước
1. `src/domains/office/shareImage.ts` (mới, thuần logic, dễ test):
   - `buildShareSummary(year, month, cells, metrics)` -> object `{ title, lines: string[] }` (không phụ thuộc DOM).
   - `renderCalendarImage(opts): Promise<Blob>` vẽ bằng `<canvas>`: nền tối, tiêu đề tháng/năm, lưới 7 cột theo `WEEKDAY_ORDER` (ô xám = cell.color 'gray', vàng 'yellow', xanh 'green', ô hôm nay viền đỏ), dưới là các dòng thông tin VP (attendedOfficeDays/requiredOfficeDays, remainingRequiredDays, workingDaysInMonth). Kích thước 1080x~1350.
   - `shareCalendarImage(blob, filename, text)`: nếu `navigator.canShare?.({files:[file]})` -> `navigator.share({files, title, text})`; nếu người dùng huỷ (AbortError) thì bỏ qua; nếu không hỗ trợ -> fallback tải file (`<a download>`).
2. i18n (`src/domains/i18n/index.ts`): thêm khoá `shareBtn`, `shareTitle` (vi + en) vào interface và cả 2 dictionary.
3. `CalendarTab.tsx`: thêm nút (icon `Share2` của lucide-react, `data-testid="btn-share-calendar"`) cạnh nút remeasure; onClick gọi render + share, có state `sharing` để disable khi đang chạy.
4. Test `tests/shareImage.test.ts`: test `buildShareSummary`, và `shareCalendarImage` với mock `navigator.share/canShare` (có hỗ trợ -> gọi share; không hỗ trợ -> fallback download; AbortError không throw). Test render nút trong appIntegration (nút tồn tại ở tab lịch).
5. Chạy `npx tsc --noEmit` và `npx vitest run` đến khi xanh. Không commit.

## Ràng buộc
Giữ phong cách code hiện tại, không sửa logic officeEngine. jsdom không có canvas: mock `renderCalendarImage` trong test nếu cần.
