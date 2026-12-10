# planner-261209 — T-073 amend: P14 theo duyệt owner 2026-12-09 (token tối T-075, panel nổi 8 px, icon C)

## Kết quả
- Chỉ sửa file plan. Không đụng `src/`, `tests/`, `scripts/`, `docs/`, `build/`, `design/`, `PROJECT_STATUS.md`, `progress.md`.
- Nguồn: `PROJECT_STATUS.md:156` (owner "ok" 2026-12-09), `reports/ui-ux-designer-261209-t075-icon-ui-refresh-demo.md` §3/§4/§6, demo `design/refresh/editor-ui-refresh-demo.html:19-53` (token), `:205-211` (đảo nhóm, lưới, panel), `:463-467` (reduced motion).

| File | Dòng / byte | Đổi gì |
|---|---|---|
| plan.md | 79 / 25.261 | P14 `pending` → `ready` (owner 2026-12-09, Q0 1 tuần dự phòng, Q1–Q4); AC-038 → UI-01..UI-12; lịch ghi 13b/T-076 chạy song song, chỉ chung khoá `out/`; Hoãn: token sáng T-075 |
| phase-14-ui-redesign-index.md | 95 / 14.125 | Ghi duyệt + Q0–Q4; Status ready; UI-02 nguồn T-075; UI-06 thêm panel nổi 8 px/bo 12; UI-12 mới (bo góc/chuyển động/reduced-motion); ma trận +`ExportProgress.tsx:27` cho 14a; rủi ro khoá `out/`; Next Steps: `docs-manager` viết `docs/design-guidelines.md` sau 14d; backlog Q1/Q3/Q4 + logo |
| phase-14a | 79 / 13.174 | Viết lại theo token tối T-075, bo góc 5/7/12/16, chuyển động 120/180 ms + reduced motion, `--accent-*`, `--ok*`, `--deck-*`, `--gutter`; 8 test unit (thêm 3); nền body e2e `rgb(18, 17, 16)`; `backgroundColor` `#17181c` → `#121110` |
| phase-14b | 61 / 7.907 | Path icon lấy từ demo T-075 (cùng 35 tên); timecode kiểu giếng `--deck-bg`/`--deck-tx`; icon app C chỉ tham chiếu T-076; không logo trong app |
| phase-14c | 56 / 8.357 | Nhóm toolbar vẽ kiểu "đảo" T-075 (cao 36 px, UI-04 giữ ≤ 48) |
| phase-14d | 54 / 7.479 | Panel nổi: `gap`/`padding` `--gutter`, `.panel` bo `--r-lg` + `--shadow-panel`; ngân sách UI-06; +1 e2e |

## Quyết định (chỗ owner/brief để ngỏ)
1. Panel nổi: 14a khai token (`--gutter`, `--r-lg`, `--panel-edge`, `--shadow-panel`), 14d áp vào `.workspace`/`.panel`. Lý do: 14d sở hữu `app.css:12-19` và đo UI-06; làm ở 14a thì lưới bị sửa 2 lần. Khuyến nghị: giữ. Hệ quả nếu chọn sai: từ lúc xong 14a tới lúc xong 14d (~2–3 ngày) app có màu mới nhưng panel chưa nổi; chỉ là trạng thái trung gian. Độ tin cậy: cao.
2. Mọi token, kể cả `--deck-*` và `--video-black`, nằm dưới `[data-theme="dark"]` (D2, UI-01 kiểm vậy); demo đặt chúng ở `:root`. Khuyến nghị: giữ tới khi làm theme sáng. Hệ quả nếu chọn sai: khi thêm theme sáng phải chuyển 4 dòng lên `:root`. Độ tin cậy: cao.
3. Thang bố cục của demo (`--h-toolbar 52px`, `--h-panel-head 38px`, `--fs-*`, `--sp-*`, `--chip-*`, clamp cột) không chép: UI-04 ≤ 48 px và đầu panel 36 px đã được duyệt; demo lệch ≤ 8 px, không bắt buộc đổi. Khuyến nghị: giữ. Hệ quả nếu chọn sai: app lệch demo vài px. Độ tin cậy: trung bình.
4. Chỗ dùng token mới (YAGNI): `--accent-*` cho nút `aria-pressed` (14a); `--ok`/`--ok-bg` cho thông báo xuất xong (`ExportProgress.tsx:27` thêm class `export-done`); `--dur-mid` cho keyframe hiện hộp thoại 180 ms; `--deck-*` cho timecode (14b, cỡ 22/500 giữ). Khuyến nghị: giữ. Hệ quả nếu chọn sai: bỏ keyframe hộp thoại tiết kiệm ~15 phút và một nguồn chậm e2e ~0,2 s mỗi lần mở. Độ tin cậy: trung bình.
5. Icon UI: path chép từ demo T-075 (cùng 35 tên, `play/pause/back/fwd` bo góc). 6 icon mới không thêm (`sun/moon` thuộc công tắc theme đã hoãn; `check/info/clock/sliders` không có chỗ dùng). Độ tin cậy: cao.
6. Icon app C: không cần trong renderer. `rg -n -i "\blogo\b|<img" src/renderer` = 0 dòng; toolbar chỉ có chữ (`Toolbar.tsx:44`). Dock/Finder lấy từ `build/icon.icns` của T-076. Logo trong app vào backlog. Độ tin cậy: cao.

Giữ nguyên quyết định 261208: `--video-black #000` (demo cũng vẽ khung video `#000`, `:243`), `button:disabled` 0,45 (demo cũng 0,45, `:119`), `useModalFocus`, hoãn thanh kéo ô số.

## Ảnh hưởng UI-06 và hình học dòng thời gian
- UI-06 ở 1440×900: 1440 − 273,6 − 316,8 − 16 (gap) − 16 (padding) = 817,6 px ≥ 720. Ở 1100: cột giữa 564 px, không tràn.
- Đầu track 160 px = `--track-head` của demo, không đổi so với 14d. Toạ độ con trỏ tính theo `getBoundingClientRect()` của phần tử (`TrackRow.tsx:35`, `TimeRuler.tsx:29`, `use-timeline-drag.ts:30`), e2e kéo theo `boundingBox`. `HEADER_PX` chỉ được khai báo (`rg -n HEADER_PX tests src` = 1 dòng). Gap/padding 8 px không làm lệch phép tính.
- Kiểm chứng: `npm run e2e:locked -- tests/e2e/app/workspace-layout.spec.ts` (UI-06 + `test_workspace_panels_float_with_8px_gap_and_12px_radius`) rồi `npm run e2e:locked -- tests/e2e/timeline tests/e2e/integration`.

## Lệch so với đầu vào
- Brief ghi WS = `src/OnADate`, ở đó không có `.claude/` (giống 261208). Dùng `/Users/nguyenvanmanh/AI-Workspace/.claude/active-plan`, file này trỏ đúng thư mục plan.
- 14a ghi 68 mã màu (đo 2026-12-08). Hôm nay `rg -o` đếm 101 kết quả trên 73 dòng trong 9 file. Đã sửa số trong 14a và chỉ mục.
- `--line-strong`/`--s2` = 2,88:1 (< 3). Viền ô nhập vẫn đạt 3,16 với `--s1`. Đã ghi ở Risk của 14a.
- Không có `.claude/state/plan-attestations/`, nên không có gì để re-attest.
- `plan.md` 25,3 KB, vượt 15 KB của brief. Trước khi sửa đã là 24,9 KB; lượt này thêm ~0,4 KB, giữ 79 dòng (xem câu 1).

## Câu hỏi còn mở
1. `plan.md` (25,3 KB) vượt giới hạn 15 KB từ trước lượt này. Có rút gọn không?
   - Khuyến nghị: có, nhưng làm thành task riêng của planner. Chuyển cột "Owns" của các phase đã done sang file phase của chúng, giữ bảng AC.
   - Hệ quả nếu chọn sai: nếu không rút gọn, mỗi agent đọc `plan.md` tốn ~6 K token. Nếu rút gọn ngay trong lượt amend này, có thể làm mất dấu vết duyệt của các phase cũ.
   - Độ tin cậy: trung bình.
2. Brief xếp "panel nổi 8 px" vào 14a, còn plan đặt phần áp dụng lên lưới ở 14d (quyết định 1). Có chấp nhận không?
   - Khuyến nghị: chấp nhận.
   - Hệ quả nếu chọn sai: nếu dồn về 14a, 14a phải sở hữu thêm `app.css:12-19` và 14d phải sửa lại cùng các dòng đó. Ma trận sở hữu và thứ tự rebase đều phải đổi.
   - Độ tin cậy: cao.
