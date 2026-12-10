# Phase 14a — Token tối T-075 dưới `[data-theme="dark"]`, bo góc + chuyển động, font hệ thống cho UI, kiểu nút/ô nhập

## Context Links
- [Chỉ mục P14](phase-14-ui-redesign-index.md) (D1, D2, D3; UI-01, UI-02, UI-03, UI-11, UI-12) · owner 2026-12-09 `PROJECT_STATUS.md:156` (token tối T-075, chỉ theme tối, D2 giữ)
- Giá trị token: `reports/ui-ux-designer-261209-t075-icon-ui-refresh-demo.md` §3 (bảng màu, cột Tối), §4 (tương phản đã đo) · demo `design/refresh/editor-ui-refresh-demo.html:19-31` (`:root`: bo góc, chuyển động, `--gutter`, `--deck-*`, `--video-black`), `:33-53` (khối `[data-theme="dark"]`), `:101-119` (kiểu nút, `aria-pressed`, `disabled .45`), `:463-467` (reduced motion)
- Quy tắc thành phần: `reports/ui-ux-designer-261207-t067-editor-ui-demo.md` §2 H2, M1, M5, L4 · §4 · `src/renderer/text-rasterizer/font-registry.ts:19,24` (Be Vietnam Pro cho chữ trên video — không đổi)

## Overview
- Priority P0 · Status done (đối chiếu 2026-12-09, `progress.md` mục T-094; `reports/fullstack-developer-261209-t077-phase-14a.md` + tester run 8) · Effort M (1–1,5 ngày; độ bất định: 101 mã màu trong 9 file CSS phải map vai trò — `rg -o` đo 2026-12-09, hôm 2026-12-08 ghi 68).
- Gom mọi màu renderer vào `tokens.css` với giá trị tối T-075 (`--bg #121110`, `--s1 #1C1B19`, `--tx #F2EFE9`, `--primary #F2B544`), thêm thang bo góc 5/7/12/16 và chuyển động 120/180 ms, bỏ 'Be Vietnam Pro' khỏi font UI, thêm kiểu nút và ô nhập có đủ hover/focus/disabled/pressed.

## Key Insights
- D2 giữ: một theme, `data-theme="dark"` tĩnh, không công tắc. Khối `[data-theme="light"]` (demo `:55-75`) KHÔNG chép; token sáng nằm ở Hoãn (chỉ mục).
- Demo đặt `--deck-*`, `--video-black` ở `:root` để dùng chung 2 theme. Ở đây chỉ có 1 theme nên mọi token nằm dưới `[data-theme="dark"]` (UI-01 kiểm vậy); khi làm theme sáng mới chuyển chúng lên `:root`.
- Không đổi quyết định 261208: `--video-black: #000000` cho `.preview-stage`/`.preview-canvas` (demo cũng vẽ khung video `#000`, `:243`; nền quanh khung `--stage-surround` chỉ ở ngoài khung, ảnh `screenInk` của e2e đo trên stage nên giữ đen) · `button:disabled { opacity: 0.45 }` (demo cũng .45, `:119`).
- Thang kích thước bố cục của demo (`--fs-*`, `--sp-*`, `--h-toolbar: 52px`, `--h-panel-head: 38px`, `--chip-*`, `--font-mono`) KHÔNG chép: toolbar ≤ 48 px (UI-04, 14c) và đầu panel 36 px (14d) đã duyệt; nhóm nút cao 36 px của demo vẫn vừa 48 px.

## Requirements
- Functional (D1, D2, D3, owner 2026-12-09):
  - `src/renderer/app/tokens.css`: một khối `[data-theme="dark"]` = nguyên khối demo `:34-52` + từ `:root` demo `--r-sm 5px --r-md 7px --r-lg 12px --r-xl 16px`, `--dur-fast 120ms --dur-mid 180ms --ease-out cubic-bezier(.2, .8, .2, 1)`, `--gutter 8px`, `--deck-bg --deck-tx --deck-tx2`, `--video-black #000000`, cộng `--font-ui`. `index.html` gắn `data-theme="dark"`.
  - Mọi CSS renderer chỉ dùng `var(--…)` cho màu và thời lượng chuyển động. Font UI = `-apple-system, BlinkMacSystemFont, "SF Pro Text", "Helvetica Neue", "Noto Sans", sans-serif` (D3).
  - Nút: mặc định (phụ), `.btn-ghost`, `.btn-pri`, `.btn-ico`; `[aria-pressed="true"]` nền `--accent-soft`, viền `--accent-line`, chữ `--accent-tx` (demo `:118`); bo `--r-md`. Hover chỉ trong `@media (hover: hover) and (pointer: fine)`.
  - Hộp thoại (`.{export,about,project,relink}-dialog`): bo `--r-xl`, bóng `--shadow-pop`; lớp phủ `--scrim`; hiện bằng keyframe 180 ms (`--dur-mid`, opacity 0→1, scale .97→1).
  - Thông báo xuất xong dùng `--ok` trên `--ok-bg`.
  - `@media (prefers-reduced-motion: reduce)`: `transition: none; animation: none`.
- Non-functional: tương phản ≥ 4,5 chữ, ≥ 3 viền ô nhập/focus/đầu phát (UI-02, số đo T-075 §4); không đổi pixel preview/export (UI-11); `button:disabled` giữ `opacity: 0.45` (`toolbar-busy.spec.ts:44`, `Toolbar.tsx:14` không đổi).

## Interfaces
- Produces (14b–14h dùng; đúng chính tả):
  - Màu: `--bg --s1 --s2 --s3 --s-press --lane --lane-alt --line --line-strong --panel-edge --tx --tx2 --tx3 --primary --primary-hi --primary-hover --primary-press --on-primary --accent-tx --accent-soft --accent-line --select --playhead --focus --danger --danger-bg --danger-line --warn --warn-bg --warn-line --ok --ok-bg --stage-surround --video-black --deck-bg --deck-tx --deck-tx2 --v-body --v-edge --a-body --a-edge --t-body --t-edge --s-body --s-edge --item-tx --wave --gain-line --shadow-panel --shadow-pop --scrim --glow`
  - Thang: `--r-sm --r-md --r-lg --r-xl --dur-fast --dur-mid --ease-out --gutter --font-ui`
  - Class `.btn-ghost`, `.btn-pri`, `.btn-ico`; class `export-done` trên thông báo xuất xong.

## Related Code Files
- Create: `src/renderer/app/tokens.css`, `tests/unit/renderer/app/design-tokens.test.ts`, `tests/e2e/app/ui-theme-font.spec.ts`.
- Modify: `src/renderer/index.html:2` (`data-theme="dark"`), `src/renderer/main.tsx:5` (import `./app/tokens.css` trước `./app/app.css`), `src/renderer/app/app.css:1-3,9-11` + khối kiểu điều khiển/hộp thoại/reduced-motion mới cuối file, mã màu và thời lượng trong `src/renderer/features/{timeline/timeline.css,text/text.css,project/project.css,media-bin/media-bin.css,relink/relink.css,export/export.css,about/about.css,preview/preview.css}`, `src/renderer/features/export/ExportProgress.tsx:27` (thêm class `export-done`), `src/renderer/features/timeline/ClipWaveform.tsx:48` (màu sóng đọc `--wave`), `src/main/window/create-main-window.ts:24` (`backgroundColor: '#17181c'` → `'#121110'` = `--bg`), `tests/e2e/subtitles/cue-list-editing.spec.ts:70-71` (`rgb(255, 138, 128)` → `rgb(255, 162, 148)` = `--danger`).

## Implementation Steps
1. Test `tests/unit/renderer/app/design-tokens.test.ts` (đọc CSS bằng raw glob theo khuôn `tests/unit/renderer/lib/renderer-sources.ts:4`, đuôi `**/*.css`):
   - `test_designTokens_renderer_css_outside_tokens_file_has_no_colour_literal`: mọi file trừ `app/tokens.css` không khớp `/#[0-9a-fA-F]{3,8}\b|rgba?\(/`.
   - `test_designTokens_tokens_are_scoped_under_data_theme_dark`: `tokens.css` có khối `[data-theme="dark"]` chứa mọi tên ở Interfaces; không có `[data-theme="light"]`.
   - `test_designTokens_radius_motion_gutter_match_t075`: `--r-sm 5px`, `--r-md 7px`, `--r-lg 12px`, `--r-xl 16px`, `--dur-fast 120ms`, `--dur-mid 180ms`, `--gutter 8px`, `--bg #121110`, `--video-black #000000`.
   - `test_designTokens_dark_text_pairs_contrast_ge_4_5`: hàm WCAG trong test; `--tx`, `--tx2`, `--tx3` trên `--s1` và `--s2`; `--on-primary`/`--primary`; `--accent-tx`/`--s1`; `--danger`/`--danger-bg`; `--warn`/`--warn-bg`; `--ok`/`--ok-bg`; `--deck-tx`/`--deck-bg` ≥ 4,5 (thấp nhất `--tx3`/`--s2` = 5,61).
   - `test_designTokens_dark_control_border_and_focus_contrast_ge_3`: `--line-strong`/`--s1` (3,16), `--focus`/`--s1`, `--playhead`/`--bg` ≥ 3.
   - `test_designTokens_css_outside_tokens_has_no_duration_literal`: ngoài `tokens.css`, mọi khai báo `transition`/`animation` không khớp `/\b\d*\.?\d+m?s\b/`.
   - `test_appCss_reduced_motion_disables_transition_and_animation`: `app.css` có `@media (prefers-reduced-motion: reduce)` chứa `transition: none` và `animation: none`.
   - `test_appCss_ui_font_stack_has_no_be_vietnam_pro`: `app.css` không chứa `Be Vietnam Pro`; `--font-ui` bắt đầu bằng `-apple-system`.
   Chạy `npm run test:unit -- tests/unit/renderer/app/design-tokens.test.ts`. Expected: FAIL (chưa có `tokens.css`; 101 mã màu trong 9 file).
2. Tạo `tokens.css` theo Requirements (chép giá trị, không gõ lại tay); sửa `index.html`, `main.tsx`. Chạy lại lệnh bước 1. Expected: test token/thang/tương phản PASS; `..._no_colour_literal`, `..._no_duration_literal`, `..._reduced_motion_...`, `..._font_...` còn FAIL.
3. Thay mã màu trong 9 file CSS theo vai trò ở T-075 §3: nền panel/hộp thoại `--s1`, ô nhập `--s2`, viền `--line`, chữ phụ `--tx2`/`--tx3`, chọn `--select`, đầu phát `--playhead`, lỗi `--danger*`, cảnh báo `--warn*` (`project.css:21`, `export.css:10`), lớp phủ `rgba(0, 0, 0, 0.55)` → `--scrim`, clip `--v-*/--a-*/--t-*/--s-*`. Màu không có vai trò ⇒ thêm token vào `tokens.css` kèm 1 dòng chú thích. `.preview-stage`/`.preview-canvas` (`preview.css:2-3`) → `--video-black`. `media-bin.css:11` `transition: width 0.2s linear` → `width var(--dur-mid) var(--ease-out)`. Hộp thoại: `border-radius: var(--r-xl)`, `box-shadow: var(--shadow-pop)`. Chạy lệnh bước 1. Expected: chỉ còn `..._reduced_motion_...` và `..._font_...` FAIL.
4. `ClipWaveform.tsx:48`: `fillStyle` đọc `getComputedStyle(canvas).getPropertyValue('--wave')` mỗi lần vẽ. Chạy `npm run test:unit -- tests/unit/renderer/timeline`. Expected: PASS.
5. `app.css`: `:root` dùng `var(--font-ui)`, `line-height: 1.4`, nền `--bg`, chữ `--tx`; nút mặc định = kiểu phụ (`--s2`, viền `--line`, bo `--r-md`); `.btn-ghost` (trong suốt, chữ `--tx2`), `.btn-pri` (`--primary`/`--on-primary`, hover `--primary-hover`, nhấn `--primary-press`), `.btn-ico` (vuông 28, `aria-label` bắt buộc); `[aria-pressed="true"]` theo Requirements; `:focus-visible` viền 2 px `--focus` lệch 2 px (ô nhập lệch 1 px); `input[type=text|number], select, textarea` nền `--s2`, viền `--line-strong`, bo `--r-sm`; `[aria-invalid='true']` viền `--danger`; `input[type=range]` `accent-color: var(--primary)`; transition `var(--dur-fast) var(--ease-out)` chỉ cho `background-color, border-color, color, box-shadow`; keyframe `dialog-in` gắn vào `[role="dialog"][aria-modal="true"]` với `var(--dur-mid) var(--ease-out)`; khối reduced-motion. Chạy lệnh bước 1. Expected: PASS (8 test).
6. `ExportProgress.tsx:27` thêm class `export-done`; `export.css` `.export-done` nền `--ok-bg`, chữ `--ok`, bo `--r-md`. Chạy `npm run e2e:locked -- tests/e2e/export`. Expected: PASS (testid `export-done` không đổi).
7. Test e2e `tests/e2e/app/ui-theme-font.spec.ts` (khung `launchApp`/`dispose` như `tests/e2e/text/toolbar-layout.spec.ts:14-21`):
   - `test_theme_html_has_data_theme_dark_and_body_uses_bg_token`: `documentElement.dataset.theme === 'dark'`, nền body `rgb(18, 17, 16)`.
   - `test_uiFont_after_text_raster_loaded_stays_system_stack`: đọc `fontFamily` của nút toolbar đầu; mở project có chữ (`openTextProject(textProject(...))`, `tests/e2e/subtitles/subtitle-helpers.ts:24,34`) để bộ raster nạp font; đọc lại: bằng lần đầu, không chứa `Be Vietnam Pro`.
   Chạy `npm run e2e:locked -- tests/e2e/app/ui-theme-font.spec.ts`. Expected: PASS.
8. Sửa kỳ vọng màu `cue-list-editing.spec.ts:70-71`. Chạy `npm run e2e:locked -- tests/e2e/subtitles`. Expected: PASS.
9. `create-main-window.ts:24` đổi `backgroundColor`. Chạy `npm run test:e2e -- tests/e2e/security/web-preferences.spec.ts` (AC-039). Expected: PASS.
10. Không hồi quy pixel (UI-11): `node scripts/build-tools/with-out-lock.mjs -- npm run test:golden -- tests/golden/text-subtitles.spec.ts`. Expected: PASS, `DEFAULT_MIN_SSIM = 0.95` không sửa.
11. `npm run lint && npm run typecheck && npm run test:unit`. Expected: exit 0.

## Todo List
- [x] test token/thang/tương phản/motion/font đỏ · [x] `tokens.css` + `data-theme` · [x] thay 101 mã màu + 1 thời lượng
- [x] sóng âm đọc token · [x] kiểu nút/pressed/ô nhập/focus/hộp thoại/reduced-motion · [x] `export-done` dùng `--ok`
- [x] e2e theme + font · [x] sửa `cue-list-editing` · [x] AC-039 · [x] golden chữ

## Success Criteria
- UI-01, UI-02, UI-03, UI-12 PASS; `rg -n "Be Vietnam Pro" src/renderer/app/app.css` không in gì; `rg -n 'data-theme="light"' src/renderer` không in gì (D2); golden chữ/phụ đề PASS với ngưỡng 0,95.

## Risk Assessment
- Màu cũ map sai vai trò ở hộp thoại (Xuất, Liên kết lại, Màn hình bắt đầu, Giới thiệu): UI-02 chỉ kiểm cặp token; `ui-ux-designer` (mode review) so ảnh chụp 4 hộp thoại với `design/refresh/screenshots/{export,about,welcome}-dark.png` cuối 14a.
- `--line-strong` trên `--s2` chỉ 2,88:1 (đo 2026-12-09). Viền ô nhập vẫn đạt 3,16 với nền panel `--s1` bên ngoài (WCAG 1.4.11 cần một phía) — không đặt ô nhập trên nền `--s2`.
- Keyframe 180 ms của hộp thoại: Playwright chờ phần tử ổn định trước khi bấm, nên e2e chậm tối đa ~0,2 s mỗi lần mở; ảnh chụp hộp thoại (nếu có) dùng `animations: 'disabled'`.
- `--wave` đọc mỗi lần vẽ: nếu perf AC-040 tụt ở 14h thì đọc 1 lần khi mount.
- Font hệ thống thiếu ký tự Việt: không xảy ra trên macOS 13+ (T-067 §1, T-075 §4 ảnh chụp đủ dấu).

## Rollback
- Revert MR 14a (sau khi đã revert 14b–14f nếu có). `create-main-window.ts` về `#17181c`. Không dữ liệu nào ghi trong lúc chạy.
