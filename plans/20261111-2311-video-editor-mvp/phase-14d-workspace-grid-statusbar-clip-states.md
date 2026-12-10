# Phase 14d — Lưới workspace mới, thanh trạng thái chỉ dữ liệu, trạng thái chọn/focus/tay cắt của clip

## Context Links
- [Chỉ mục P14](phase-14-ui-redesign-index.md) (UI-06) · `reports/ui-ux-designer-261207-t067-editor-ui-demo.md` §2 M2, L1, L2, L3 · §4 (đầu panel 36, đầu track 160, focus/chọn) · demo `design/editor-ui-demo.html`
- Panel nổi cách 8 px (owner 2026-12-09, `PROJECT_STATUS.md:156`): demo T-075 `design/refresh/editor-ui-refresh-demo.html:207-211` (`.workspace` gap/padding `--gutter`, `.panel` bo `--r-lg` + `--shadow-panel`), `reports/ui-ux-designer-261209-t075-icon-ui-refresh-demo.md` §1 dòng 4
- Tiền đề: [14c](phase-14c-grouped-toolbar-primary-export-timeline-bar.md) (cùng sửa `app.css`, `timeline.css` theo chuỗi)

## Overview
- Priority P1 · Status done (đối chiếu 2026-12-09; `reports/fullstack-developer-261209-t082-phase-14d.md`) · Effort S-M (1 ngày).
- Khung xem trước được ưu tiên diện tích (lưới cũ `1fr 2fr 1fr` × `1fr 1fr` cho dòng thời gian 50% chiều cao); thanh trạng thái bỏ tiêu đề h2 rỗng; clip vừa chọn vừa focus thấy cả hai; tay cắt chỉ hiện khi hover hoặc khi clip được chọn; đầu track 160 px cho 3 cờ icon của 14b (= `--track-head: 160px` của demo T-075); các panel nổi trên nền khung, cách nhau và cách mép 8 px.

## Requirements
- Functional: `.workspace` cột `clamp(224px, 19vw, 288px) 1fr clamp(280px, 22vw, 336px)`, hàng `1fr clamp(236px, 38vh, 344px)` (M2; clamp giữ theo plan đã duyệt, demo T-075 lệch ≤ 8 px không bắt buộc đổi); `gap: var(--gutter)`, `padding: 0 var(--gutter) var(--gutter)`, nền khung `--bg`; `.panel` nền `--s1`, viền 1 px `--panel-edge`, bo `--r-lg`, bóng `--shadow-panel`, giữ `overflow: auto`; `.statusbar .panel` không nền/viền/bóng/bo; đầu panel cao 36; `.statusbar` ẩn `h2` của panel (tên vùng vẫn có qua `aria-label` ở `Panel.tsx:8`), cao 28 (L1); clip chọn = `border` + `box-shadow` màu `--select`, focus = `outline` 2 px `--focus` lệch 2 px (L2); `.timeline-trim` trong suốt, hiện khi `.timeline-item:hover` (trong `@media (hover: hover) and (pointer: fine)`) hoặc `.selected` (L3); `HEADER_WIDTH_PX = 160`.
- Non-functional: không đổi hành vi kéo-thả: `Timeline.tsx:12` đọc `HEADER_WIDTH_PX`, toạ độ con trỏ tính theo `getBoundingClientRect()` của chính phần tử (`TrackRow.tsx:35`, `TimeRuler.tsx:29`, `use-timeline-drag.ts:30`) nên gap/padding 8 px của panel nổi không làm lệch; e2e kéo theo `boundingBox` (`timeline-helpers.ts:10-35`), `HEADER_PX` chỉ được khai báo (`rg -n HEADER_PX tests src` = 1 dòng); `TRACK_HEIGHT_PX` giữ 64/48/36/36.
- Ngân sách UI-06 ở 1440×900: 1440 − 273,6 (19vw) − 316,8 (22vw) − 2×8 gap − 2×8 padding = 817,6 px ≥ 720. Ở 1100: cột giữa còn 1100 − 224 − 280 − 32 = 564 px, không tràn.

## Interfaces
- Consumes: token `--select --focus --playhead --line --s1 --lane --bg --gutter --r-lg --panel-edge --shadow-panel` (14a).
- Produces: `HEADER_WIDTH_PX = 160` (`timeline-view-model.ts:8`, 14f và e2e dùng).

## Related Code Files
- Create: `tests/e2e/app/workspace-layout.spec.ts`.
- Modify: `src/renderer/app/app.css:12-19`, `src/renderer/features/timeline/timeline.css:8,14,16-31` (đầu track, thước, clip, chọn, focus, tay cắt, đầu phát), `src/renderer/features/timeline/timeline-view-model.ts:8`, `tests/unit/renderer/timeline/timeline-view-model.test.ts` (+1 test), `tests/e2e/timeline/timeline-helpers.ts:9` (`HEADER_PX = 160`).

## Implementation Steps
1. Test `tests/unit/renderer/timeline/timeline-view-model.test.ts`: `test_timelineViewModel_header_width_is_160px` (`HEADER_WIDTH_PX === 160`). Chạy `npm run test:unit -- tests/unit/renderer/timeline/timeline-view-model.test.ts`. Expected: FAIL (148).
2. Đổi hằng số; `timeline.css:8` dùng `160px`; `timeline-helpers.ts:9` = 160. Chạy lại. Expected: PASS.
3. Test e2e `tests/e2e/app/workspace-layout.spec.ts` (mở project `makeScene()`/`openProject`, `tests/e2e/timeline/timeline-helpers.ts:21,32`; đổi cỡ cửa sổ như `resize` trong `tests/e2e/text/toolbar-layout.spec.ts`):
   - `test_workspace_at_1440x900_preview_panel_width_ge_half_window`: bề rộng `.panel.preview` ≥ 720.
   - `test_workspace_panels_float_with_8px_gap_and_12px_radius`: `.workspace` có `column-gap` và `row-gap` = `8px`, `padding-left` = `8px`; mọi `.workspace > .panel` có `border-top-left-radius` = `12px`.
   - `test_workspace_at_1100x700_has_no_horizontal_overflow`: `documentElement.scrollWidth <= innerWidth`.
   - `test_statusbar_shows_no_panel_heading`: mọi `.statusbar h2` không hiển thị; `.statusbar` cao ≤ 28.
   - `test_timeline_clip_selected_and_focused_shows_select_border_and_focus_outline`: focus + Enter trên `itemLocator(page, clipA.id)` ⇒ `border-top-color` `rgb(242, 181, 68)` và `outline-color` `rgb(138, 180, 255)` cùng lúc.
   - `test_timeline_trim_handles_hidden_until_selected`: `trim-start` opacity 0 khi chưa chọn, 1 sau khi chọn.
   Chạy `npm run e2e:locked -- tests/e2e/app/workspace-layout.spec.ts`. Expected: FAIL (lưới cũ, outline dùng chung).
4. `app.css:12-19`: lưới mới + panel nổi (Requirements), đầu panel 36 (`.panel h2` cao 36, chữ 15/600 theo §4), `.statusbar .panel h2 { display: none }`, thanh trạng thái 28. Chạy lại 4 test đầu. Expected: PASS.
5. `timeline.css`: `.selected` bỏ `outline`, dùng `border-color: var(--select); box-shadow: 0 0 0 1px var(--select)`; `:focus-visible` `outline: 2px solid var(--focus); outline-offset: 2px`; `[data-invalid]` giữ viền `--danger`; `.timeline-trim` `opacity: 0`, hiện khi hover (trong media query) hoặc `.selected`; transition theo quy tắc 14a. Chạy lại bước 3. Expected: PASS (6 test).
6. Hồi quy kéo/cắt theo toạ độ: `npm run e2e:locked -- tests/e2e/timeline tests/e2e/integration`. Expected: PASS (tay cắt vẫn nhận `pointerdown` khi trong suốt).
7. `npm run lint && npm run typecheck && npm run test:unit`. Expected: exit 0. `tester` chạy `npm run e2e:locked` đầy đủ (chỉ mục bước 3): Expected: PASS.

## Todo List
- [x] header 160 + helper · [x] e2e layout đỏ · [x] lưới + panel nổi 8 px + đầu panel + thanh trạng thái · [x] chọn/focus/tay cắt · [x] hồi quy timeline + integration + e2e đầy đủ

## Success Criteria
- UI-06 PASS (gồm panel nổi 8 px/bo 12 px); e2e timeline/integration PASS với `HEADER_PX = 160`.

## Risk Assessment
- Tay cắt trong suốt khó tìm với người mới (AC-038): hiện ngay khi clip được chọn; nếu buổi usability vướng ở bước cắt, 14h bước 7 ghi lại và nâng opacity mặc định lên 0,35.
- Thanh trạng thái 28 px cắt nội dung của panel Dự án/Xuất/Liên kết lại (nút, cảnh báo): test `test_statusbar_shows_no_panel_heading` đo chiều cao; nội dung tràn ⇒ `ui-ux-designer` (review) chọn bỏ chữ nào.
- Gap + padding 8 px lấy 32 px bề ngang và 16 px bề cao so với lưới cũ (gap 1 px): UI-06 còn dư ~97 px ở 1440; dòng thời gian thấp hơn ~16 px — test kéo/cắt ở bước 6 bắt nếu clip bị khuất.
- Lưới hẹp hơn ở cột trái làm tên file trong thư viện bị cắt: chấp nhận (ellipsis có `title`).

## Rollback
- Revert MR 14d (14f revert trước nếu đã merge); `HEADER_PX` về 148. Không dữ liệu.
