# Phase 14b — Bộ icon SVG, nút phát/bộ đếm timecode, cờ track dùng icon

## Context Links
- [Chỉ mục P14](phase-14-ui-redesign-index.md) (UI-05) · `reports/ui-ux-designer-261207-t067-editor-ui-demo.md` §2 H3, H4 · §4 "Icon", "Riêng A"
- Nguồn path icon: demo `design/refresh/editor-ui-refresh-demo.html` (`<symbol id="i-*">`; cùng 35 tên với `design/editor-ui-demo.html`, `play/pause/back/fwd` vẽ lại bo góc — `reports/ui-ux-designer-261209-t075-icon-ui-refresh-demo.md` §6) · owner 2026-12-09 `PROJECT_STATUS.md:156` (icon app = phương án C)
- Icon app C (`build/icon.icns`, bản 16/32 px vẽ lại): việc của T-076 phía 13b (`PROJECT_STATUS.md:237`), KHÔNG thuộc 14b
- Tiền đề: [14a](phase-14a-design-tokens-dark-theme-system-font-controls.md) (token, `.btn-ico`)

## Overview
- Priority P1 · Status done 2026-12-09 (bước 6 xong qua T-102: `reports/fullstack-developer-261209-t102-transport-shortcut-titles.md`, review `reports/code-reviewer-261209-t102-transport-shortcut-titles-review.md`; phần còn lại `reports/fullstack-developer-261209-t078-phase-14b.md`) · Effort S-M (1 ngày).
- Thay ký tự ASCII ở nút phát (`Transport.tsx:25,28,31`) và chữ cái T/K/Ẩ ở cờ track (`TrackHeader.tsx:33`) bằng icon SVG nét 1,5 trên lưới 16; icon đổi hình theo trạng thái. Tên truy cập (`aria-label`) giữ nguyên nên test hiện có tìm nút theo tên/testid không đổi.

## Key Insights
- Icon app C chỉ hiện ở Dock/Finder qua `build/icon.icns` do T-076 làm; 14b không tạo, không sửa file nào dưới `build/` hay `design/refresh/icon-c-final/`.
- Không cần logo trong app (YAGNI): renderer hiện không có logo nào (`rg -n -i "\blogo\b|<img" src/renderer` 0 dòng, đo 2026-12-09; toolbar chỉ có chữ `toolbar-title`, `Toolbar.tsx:44`); Giới thiệu và Màn hình bắt đầu không có chỗ cho logo trong plan. Wordmark có icon ở toolbar demo không chép; muốn thêm thì vào backlog.
- 6 icon mới của demo T-075 (`sun, moon, check, info, clock, sliders`) không thêm: `sun/moon` thuộc công tắc theme (hoãn, D2), 4 cái còn lại không có chỗ dùng trong 14b–14h.

## Requirements
- Functional: `src/renderer/app/icons.tsx` có `IconName` (đúng tên symbol demo bỏ tiền tố `i-`), `ICON_PATHS`, `<Icon>`; nút Lùi/Phát-Tạm dừng/Tiến dùng `back`/`play`↔`pause`/`fwd`, giữ `aria-pressed` ở nút phát (T-067 H3); cờ track: `spk`↔`spk-off`, `unlock`↔`lock`, `eye`↔`eye-off`, nút 24×24 (H4); bộ đếm timecode cỡ 22/500, `tabular-nums`, kiểu "giếng" của T-075: nền `--deck-bg`, chữ `--deck-tx`, bo `--r-md` (demo `:252-254`).
- Non-functional: icon là SVG nội tuyến (CSP `img-src`/`style-src 'self'` ở `src/renderer/index.html:6-9` không phải nới); không emoji; mỗi file < 200 dòng.

## Interfaces
- Consumes: token (`--deck-bg`, `--deck-tx`, `--r-md`, `--accent-*` cho `aria-pressed`) và `.btn-ico` (14a).
- Produces (14c, 14d, 14f, 14h dùng):
```ts
export type IconName = 'new' | 'open' | 'save' | 'saveas' | 'import' | 'undo' | 'redo' | 'split' | 'trash' | 'text' | 'srt-in' | 'srt-out' | 'export' | 'play' | 'pause' | 'back' | 'fwd' | 'spk' | 'spk-off' | 'lock' | 'unlock' | 'eye' | 'eye-off' | 'magnet' | 'ripple' | 'zin' | 'zout' | 'plus' | 'x' | 'warn' | 'reset' | 'detach' | 'film' | 'cc' | 'music';
export const ICON_PATHS: Record<IconName, string>; // nội dung bên trong <symbol>, chép từ demo refresh T-075
export function Icon(props: { name: IconName; size?: 16 | 20 }): JSX.Element; // <svg aria-hidden="true" data-icon={name}>
```

## Related Code Files
- Create: `src/renderer/app/icons.tsx`, `tests/unit/renderer/app/icons.test.ts`, `tests/e2e/app/ui-icons.spec.ts`.
- Modify: `src/renderer/features/preview/Transport.tsx:24-32,45-47`, `src/renderer/features/preview/preview.css:5-8`, `src/renderer/features/timeline/TrackHeader.tsx:7-11,33`, `src/renderer/features/timeline/timeline.css:10-11` (`.timeline-flag` 24×24), `src/renderer/features/timeline/locales/{vi,en}.json` (xoá 3 key `timeline.track.glyph.*`, `vi.json:36-38`), `tests/unit/renderer/timeline/timeline-locales.test.ts:24-32` (test glyph thay bằng test nhãn bật/tắt).

## Implementation Steps
1. Test `tests/unit/renderer/app/icons.test.ts`: `test_icons_every_IconName_has_non_empty_path` (mỗi khoá có chuỗi chứa `<path` hoặc `<line` hoặc `<rect` hoặc `<circle` hoặc `<polyline`), `test_icons_paths_have_no_fill_colour_literal` (không chứa `#` hay `rgb(`: màu do `currentColor`). Chạy `npm run test:unit -- tests/unit/renderer/app/icons.test.ts`. Expected: FAIL (chưa có `icons.tsx`).
2. Tạo `icons.tsx`: chép nội dung 35 `<symbol>` cùng tên từ `design/refresh/editor-ui-refresh-demo.html` vào `ICON_PATHS` (bỏ 6 symbol ở Key Insights); `<Icon>` vẽ `<svg viewBox="0 0 16 16" width height fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true" data-icon={name}>` với nội dung path. Chạy lại. Expected: PASS.
3. Test `tests/unit/renderer/timeline/timeline-locales.test.ts`: thay `test_trackHeader_glyphs_are_localised_short_labels_in_both_languages` bằng `test_trackHeader_flag_on_off_labels_exist_in_both_languages` (6 key `timeline.track.{mute,unmute,lock,unlock,hide,show}` có ở vi và en) và `test_trackHeader_glyph_keys_removed_from_catalog` (không còn key `timeline.track.glyph.*`). Chạy `npm run test:unit -- tests/unit/renderer/timeline/timeline-locales.test.ts`. Expected: FAIL (key glyph còn).
4. `TrackHeader.tsx`: bỏ `glyph` khỏi `FLAGS`, thêm `iconOn`/`iconOff`, nút dùng class `timeline-flag btn-ico` và `<Icon name={active ? iconOn : iconOff} />`; xoá 3 key glyph ở 2 locale; `.timeline-flag` 24×24. Chạy lại bước 3. Expected: PASS.
5. Test e2e `tests/e2e/app/ui-icons.spec.ts` (mở project bằng `openProject(page, makeScene().project)`, `tests/e2e/timeline/timeline-helpers.ts:21,32`):
   - `test_transport_buttons_show_svg_icon_and_no_text`: 3 nút `preview-step-back`, `preview-play`, `preview-step-forward` mỗi nút có 1 `svg[data-icon]`, `textContent.trim() === ''`, `aria-label` khác rỗng.
   - `test_transport_play_icon_switches_to_pause_when_pressed`: bấm `preview-play` ⇒ `aria-pressed="true"` và `svg[data-icon="pause"]`.
   - `test_trackHeader_flag_is_24px_and_icon_shape_follows_aria_pressed`: `track-muted` hộp 24×24 (±0,5), bấm ⇒ `data-icon` từ `spk` sang `spk-off`.
   - `test_transport_timecode_uses_deck_colours_and_tabular_nums`: `preview-timecode` màu `rgb(242, 181, 68)` (`--deck-tx`), nền `rgb(14, 13, 12)` (`--deck-bg`), `font-variant-numeric` chứa `tabular-nums`.
   Chạy `npm run e2e:locked -- tests/e2e/app/ui-icons.spec.ts`. Expected: FAIL (còn ký tự ASCII).
6. `Transport.tsx`: 3 nút thành `btn-ico` + `<Icon>`; `title` kèm phím tắt (Space, ←, →) qua key riêng `preview.playTitle`/`pauseTitle`/`stepBackTitle`/`stepForwardTitle`, `aria-label` giữ nguyên (owner chọn A 2026-12-09, T-102); `preview.css:8` timecode 22/500, nền `var(--deck-bg)`, chữ `var(--deck-tx)`, bo `var(--r-md)`, padding 5×10. Chạy lại bước 5. Expected: PASS.
7. Hồi quy: `npm run e2e:locked -- tests/e2e/preview tests/e2e/timeline`. Expected: PASS (testid và `aria-pressed` không đổi).
8. `npm run lint && npm run typecheck && npm run test:unit`. Expected: exit 0.

## Todo List
- [x] `icons.tsx` + test · [x] cờ track icon + locale + test · [x] nút phát icon + timecode · [x] e2e icon · [x] hồi quy preview/timeline
- [x] bước 6: `title` nút phát kèm phím tắt (owner chọn A 2026-12-09; T-102 xong, review 0 Critical/High)

## Success Criteria
- UI-05 PASS; `rg -n "icon-c|icns" src/renderer` không in gì (icon app ở T-076); `rg -n "&gt;\||\|&lt;|'\|\|'" src/renderer/features/preview/Transport.tsx` không in gì; `rg -n "glyph" src/renderer/features/timeline` không in gì.

## Risk Assessment
- Path SVG chép từ demo có thuộc tính `fill`/`stroke` riêng làm lệch màu: test bước 1 chặn mã màu; `currentColor` lấy màu chữ của nút.
- Đầu track rộng 148 px chưa đủ cho 3 nút 24 px + tên dài: tên cắt bằng ellipsis (`timeline.css:9`); 14d nới lên 160 px.

## Rollback
- Revert MR 14b (sau khi revert 14c nếu 14c đã dùng `Icon`). Chỉ giao diện; không dữ liệu.
