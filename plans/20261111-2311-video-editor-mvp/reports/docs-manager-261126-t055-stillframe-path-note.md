# docs-manager T-055: ghi chú ràng buộc đường dẫn `media:stillFrame`

Mode: update · Repo: /Users/nguyenvanmanh/AI-Workspace/src/OnADate

## Đã thay đổi (file:line)
Chỉ sửa `docs/API_CONTRACT.md`:
- :59 (hàng `media:stillFrame`), cột Request: thêm `asset.originalPath` phải tuyệt đối (bắt đầu bằng `/`), tối đa 4096 ký tự, không chứa NUL.
- :59, cột Lỗi: `VALIDATION_ERROR` thêm trường hợp `asset.originalPath` không tuyệt đối / quá 4096 ký tự / chứa NUL.
- :167 (Changelog v3, hàng `media:stillFrame` do developer thêm): hàng chưa có ràng buộc, đã thêm một câu cùng nội dung. Không đổi version, không thêm hàng mới.

## Đã kiểm chứng
- `src/shared/ipc-schemas.ts:17`: `absPath = { type: 'string', minLength: 1, maxLength: 4096, pattern: '^/[^\u0000]*$' }`.
- `src/shared/ipc-schemas.ts:37`: `asset` ghép `MediaAsset` với `originalPath: absPath`.
- `src/shared/ipc-schemas.ts:70`: `media:stillFrame` dùng `asset`.
- Không ghi ràng buộc cho `media:relinkCheck`, `media:relinkSearch`, `media:ensureDerived` (đúng chỉ thị chủ sở hữu 2026-11-26). Đã đọc lại các hàng :57, :60, :61: không đổi.
- `VALIDATION_ERROR` khi sai schema: theo mô tả ở `ipc-schemas.ts:1` ("main validates each payload"). Chưa đọc code main xử lý.

## Chưa kiểm chứng
- Developer đang thu hẹp strict asset về riêng `media:stillFrame` (đang sửa dở). Doc theo chỉ thị, không theo code hiện tại: ở code lúc đọc, `asset` (:37) còn dùng chung cho `relinkCheck`, `relinkSearch`, `ensureDerived`, nên các kênh đó vẫn bị chặn cho đến khi developer sửa xong.
- Chưa chạy test hay ajv để thử `VALIDATION_ERROR` thực tế.
- Chưa đối chiếu chi tiết mã lỗi `VALIDATION_ERROR` với `src/shared/ipc-contract` hay handler main.

## Còn lại
- Sau khi developer xong, rà lại `ipc-schemas.ts`: `asset` chỉ còn ở `media:stillFrame`, các kênh kia dùng schema MediaAsset gốc. Nếu không đúng, :59 và :167 vẫn đúng với stillFrame nhưng doc không được nói gì thêm về kênh khác.
- Changelog (project-manager) không động tới.

## Câu hỏi mở
1. Nếu thu hẹp bị hoãn hoặc đảo ngược, hai kênh `relink*` và `ensureDerived` vẫn bị chặn đường dẫn tương đối trong code nhưng doc không nói. Có cần ghi ghi chú hành vi chung?
   - Khuyến nghị: chờ developer merge, rồi docs-manager đọc lại `ipc-schemas.ts` và chỉ ghi khi hành vi chốt.
   - Hệ quả nếu chọn sai: người dùng kênh khác gặp `VALIDATION_ERROR` mà doc không nhắc; hoặc doc nhắc ràng buộc mà code đã bỏ.
   - Độ tin cậy: cao.
