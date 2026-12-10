# planner-261208 — T-073: refresh Phase 14 kèm giao diện mới (owner D1–D6, 2026-12-08)

## Kết quả
- P14 tách 8 sub-phase + 1 file chỉ mục. Chỉ ghi file plan; không đụng code/test/docs/.claude.
- Chỉ mục: `phase-14-ui-redesign-index.md` (bảng sub-phase, UI-01..UI-11 `derived`, ma trận sở hữu file, chiến lược chạy, rollback, hoãn).
- `plan.md`: dòng 14 (link chỉ mục + 8 sub-phase), dòng phụ thuộc + lịch (T10-11), AC-038/039/040, mục Hoãn. Vẫn 80 dòng (trước refresh đã 80).
- File cũ `phase-14-i18n-ux-polish-usability-perf.md` = 14h; bước 8 (guard switch khởi động) giữ nguyên văn; thêm phụ thuộc 14a–14g, Settings không có công tắc theme (D2), UI-11 (golden 0,95 + IPC v4) chốt ở bước 5.

| Sub | File | Dòng / byte | Effort | Vấn đề T-067 |
|---|---|---|---|---|
| index | phase-14-ui-redesign-index.md | 89 / ~11,6 KB | — | — |
| 14a | phase-14a-design-tokens-dark-theme-system-font-controls.md | 56 / ~8,4 KB | M (1–1,5 ngày) | M5, M1, H2, L4 |
| 14b | phase-14b-icon-set-transport-and-track-header-icons.md | 54 / ~6,4 KB | S-M (1) | H3, H4 |
| 14c | phase-14c-grouped-toolbar-primary-export-timeline-bar.md | 56 / ~7,9 KB | M (1–1,5) | H1, L5 |
| 14d | phase-14d-workspace-grid-statusbar-clip-states.md | 50 / ~5,7 KB | S-M (1) | M2, L1, L2, L3 |
| 14e | phase-14e-inspector-vi-decimals-fade-groups-effects-first.md | 58 / ~6,7 KB | M (1) | M6 (dấu thập phân), M7 |
| 14f | phase-14f-timeline-fade-crossfade-markers.md | 62 / ~7,6 KB | M (1–1,5) | M3 (đề xuất ①) |
| 14g | phase-14g-modal-focus-trap-and-restore-t071.md | 59 / ~6,6 KB | S-M (1) | T-071 |
| 14h | phase-14-i18n-ux-polish-usability-perf.md | 51 / ~9,5 KB | M (3 dev × 4 ngày, như cũ) | AC-038, perf đủ, guard |

Tổng thêm ~8 ngày-dev (≈ 3–4 ngày lịch với 3 dev) ⇒ P14 sang T10-11, còn ~1 tuần dự phòng.

## Chiến lược chạy
14a (mọi phần dùng token) → {14b ‖ 14e ‖ 14g} không chung file → 14b → 14c → 14d → 14f (chuỗi sửa `app.css`, `timeline.css`, `timeline/locales`) · 14d + 14g → 14h bước 1-3 · 14h bước 8 bất cứ lúc nào · 14h bước 4-7 (perf, golden, usability) cuối.

## AC mapping
- AC-038 → 14h bước 7, chạy trên giao diện mới. AC-039 → chạy lại ở 14a (đổi `backgroundColor`). AC-040 → 14f bước 7 + 14h. AC-036/037 không bị đụng (14h bước 5 vẫn chạy).
- UI-01..UI-11 (`derived` từ D1–D6): token/scoping, tương phản, font hệ thống, toolbar 1 hàng ≤ 48 px + 1 nút chính, icon, lưới/thanh trạng thái/chọn-focus, số `vi`, Hiệu ứng trước + nhóm fade, ① trên clip, focus trap/restore, không hồi quy (golden `DEFAULT_MIN_SSIM = 0.95` không sửa, `IPC_CONTRACT_VERSION = 4` không đổi). Mỗi dòng có lệnh kiểm chứng ở chỉ mục.

## Quyết định planner (chỗ owner để ngỏ)
- T-071 làm bằng hook `useModalFocus` thay vì component `<Modal>`: giữ nguyên thẻ `role="dialog" aria-modal="true"` mà test quét của T-070 đọc. Độ tin cậy: cao.
- `--video-black: #000` cho nền preview (không đổi giá trị) để ảnh chụp `screenInk` của e2e không đổi.
- Giữ `button:disabled { opacity: 0.45 }` (demo dùng .55) để không sửa `toolbar-busy.spec.ts:44` và `Toolbar.tsx:14`.
- Thanh kéo cho ô số (M6) hoãn: D4 chỉ chốt dấu thập phân.

## Lệch so với đầu vào
- Brief ghi `WS = src/OnADate`, nhưng ở đó không có `.claude/`. Tôi dùng gốc workspace `/Users/nguyenvanmanh/AI-Workspace`, vì `.claude/active-plan` ở đó trỏ đúng thư mục plan này.
- T-067 §2 M5 đếm 63 mã màu trong 8 file. Đo lại hôm nay được 68 mã trong 9 file: `about.css` (do 13a thêm) có 5 mã.
- T-067 §5 nhắc `toolbar-layout.spec`. File đó nằm ở `tests/e2e/text/toolbar-layout.spec.ts`, và hiện vẫn chốt L8 = A (toolbar nhiều hàng). 14c thay bằng yêu cầu toolbar 1 hàng.

## Rủi ro chính
- e2e vỡ vì đổi chữ nút, toolbar hoặc màu: đã liệt kê theo từng sub (`toolbar-layout`, `edit.spec.ts:99,148`, `cue-list-editing.spec.ts:70-71`, `timeline-helpers.ts:9`, `effects-inspector.spec.ts:53`). `tester` chạy đủ `e2e:locked` sau 14d và sau 14f.
- Lịch: P14 dùng mất ~1 trong 2 tuần dự phòng.
- ① focus ô chồng mờ qua `data-testid` (giòn): đã khoá bằng e2e UI-09.

## Câu hỏi
1. Thanh trạng thái: 14d chỉ ẩn tiêu đề h2 rỗng. Thêm "định dạng 1080p30" và cảnh báo media thiếu (T-067 L1) thì để sau?
   - Khuyến nghị: để sau. Chỉ thêm nếu buổi usability AC-038 vướng ở chỗ này.
   - Hệ quả nếu chọn sai: thiếu một thông tin phụ trên thanh trạng thái. Nếu làm thêm thì tốn ~0,5 ngày và phải sửa `features/{project,relink}/index.tsx`.
   - Độ tin cậy: trung bình.
2. Tạo `docs/design-guidelines.md` (T-067 §5) bằng `docs-manager` sau 14d?
   - Khuyến nghị: có, sau 14d. Nội dung lấy từ `tokens.css` và §3, §4.
   - Hệ quả nếu chọn sai: phase sau tự đặt màu và kích cỡ riêng, token bị trôi (UI-01 chỉ chặn mã màu, không chặn cỡ chữ hay khoảng cách).
   - Độ tin cậy: trung bình.
3. Bỏ `type=number` thì mất phím ↑/↓ để tăng giảm số. Có cần làm lại phím này trong `NumberField` không?
   - Khuyến nghị: không làm ở 14e (YAGNI). Làm khi usability cho thấy người dùng cần.
   - Hệ quả nếu chọn sai: ai quen dùng ↑/↓ phải gõ số. Thêm sau tốn ~1 giờ kèm 1 e2e.
   - Độ tin cậy: trung bình.
4. ① không vẽ fade tiếng trên clip video, vì clip video không có dạng sóng. Chấp nhận ở MVP?
   - Khuyến nghị: chấp nhận. Bài dựng chuẩn đặt fade tiếng ở clip nhạc nền, nằm trên track audio.
   - Hệ quả nếu chọn sai: fade tiếng của clip video không thấy trên dòng thời gian. Thêm sau tốn ~0,5 ngày.
   - Độ tin cậy: trung bình.
