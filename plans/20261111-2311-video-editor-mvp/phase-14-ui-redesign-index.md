# Phase 14 — chỉ mục: giao diện mới (hướng A) + i18n/UX + usability + perf cuối

## Context Links
- Quyết định chủ sản phẩm 2026-12-08 (T-073): D1 hướng A tối, `--primary #F2B544` · D2 một theme, token gom dưới `[data-theme]` · D3 font hệ thống cho UI, Be Vietnam Pro chỉ cho chữ/phụ đề trên video · D4 `vi` hiện "0,1", nhận cả "0,1" và "0.1"; tách nhóm "Chuyển cảnh" (hình) / "Âm thanh" (tiếng); Hiệu ứng đứng đầu với clip video · D5 nhận đề xuất ①, hoãn ② · D6 làm đẹp giao diện thuộc P14.
- Chủ sản phẩm duyệt P14 ngày 2026-12-09 (`PROJECT_STATUS.md:156`): Q0 dùng 1 tuần dự phòng, Q1–Q4 theo khuyến nghị (thanh trạng thái không thêm thông tin; `docs/design-guidelines.md` sau 14d; không phím ↑/↓ trong ô số; không vẽ fade tiếng trên clip video). Thay đổi kèm theo: token tối T-075 (`--bg #121110`, `--s1 #1C1B19`, `--tx #F2EFE9`, `--primary #F2B544`), panel nổi cách 8 px, chỉ theme tối (D2 giữ); icon app = C, làm ở T-076 phía 13b. Sửa plan: `reports/planner-261209-p14-amend-t075-tokens-icon-c.md`.
- Thiết kế làm mới: `reports/ui-ux-designer-261209-t075-icon-ui-refresh-demo.md` (§3 token, §4 tương phản, §6 bàn giao) · demo `design/refresh/editor-ui-refresh-demo.html` (token `:19-53`). Thay giá trị màu của T-067 §3; quy tắc thành phần T-067 §4 vẫn dùng.
- Thiết kế gốc: `reports/ui-ux-designer-261207-t067-editor-ui-demo.md` (§2 vấn đề H1..L5, §3 bảng màu cột A, §4 quy tắc thành phần, §5 ánh xạ file, §6 đề xuất ①) · demo `design/editor-ui-demo.html` (token hướng A ở khối `.app[data-dir="a"]` dòng 31-50; icon `<symbol id="i-*">`; CSS fade/xfade dòng 270-280).
- T-071 (`PROJECT_STATUS.md:232`): focus trap + trả focus cho 7 hộp thoại → xếp vào 14g.
- plan.md bảng AC (AC-038, AC-039, AC-040) · báo cáo refresh `reports/planner-261208-p14-ui-redesign-refresh.md`.

## Overview
- Priority P0 · Status partial (đối chiếu 2026-12-09, `progress.md` mục T-094: 14a–14g done (14b bước 6 xong 2026-12-09, T-102); 14h partial). Cột Status của bảng dưới và dòng `Status` trong từng file sub-phase theo cùng mục đó. P14 tách thành 8 sub-phase để mỗi file < 200 dòng, ≤ 15 KB và mỗi phần ~1 ngày-dev.
- 14a–14g chỉ đổi renderer (CSS, component, locale) + 1 dòng `backgroundColor` ở main. Không đổi dữ liệu project, settings, IPC (contract v4 giữ nguyên), không đổi preview/export pixel.

| Sub | File | Nội dung (vấn đề T-067) | Depends | Effort | Status |
|---|---|---|---|---|---|
| 14a | [token + theme + font + điều khiển](phase-14a-design-tokens-dark-theme-system-font-controls.md) | M5, M1, H2, L4 | P10c, P11b, P12b, P13b | M (1–1,5 ngày; độ bất định: 101 mã màu trong 9 file phải map vai trò) | done |
| 14b | [bộ icon + nút phát + đầu track](phase-14b-icon-set-transport-and-track-header-icons.md) | H3, H4 | 14a | S-M (1 ngày) | done (bước 6 xong 2026-12-09, T-102) |
| 14c | [toolbar có nhóm + nút chính + thanh dòng thời gian](phase-14c-grouped-toolbar-primary-export-timeline-bar.md) | H1, L5 | 14b | M (1–1,5 ngày; độ bất định: e2e đang khoanh vùng theo toolbar) | done |
| 14d | [lưới workspace + thanh trạng thái + trạng thái clip](phase-14d-workspace-grid-statusbar-clip-states.md) | M2, L1, L2, L3 | 14c | S-M (1 ngày) | done |
| 14e | [Thuộc tính: số kiểu `vi`, nhóm fade, Hiệu ứng trước](phase-14e-inspector-vi-decimals-fade-groups-effects-first.md) | M6, M7 | 14a | M (1 ngày) | done |
| 14f | [fade + chồng mờ hiện trên clip (①)](phase-14f-timeline-fade-crossfade-markers.md) | M3 | 14d, 14e | M (1–1,5 ngày) | done |
| 14g | [focus trap + trả focus hộp thoại (T-071)](phase-14g-modal-focus-trap-and-restore-t071.md) | T-071 | 14a | S-M (1 ngày) | done |
| 14h | [Settings, i18n, lỗi, perf, usability, guard switch](phase-14-i18n-ux-polish-usability-perf.md) | AC-038, AC-040, bản đủ perf | 14a–14g (bước 8 không phụ thuộc) | M (3 dev × ~4 ngày, như cũ) | partial (bước 6, 7 chưa làm; bước 8 xong mã, S-02 chưa đóng) |

## Requirements
Tiêu chí `derived` từ D1–D6 (không có AC gốc trong `requirements/`); mỗi dòng có kiểm chứng ở sub-phase:

| ID | Tiêu chí đo được | Sub | Kiểm chứng |
|---|---|---|---|
| UI-01 | 0 mã màu `#hex`/`rgb(`/`rgba(` trong `src/renderer/**/*.css` ngoài `app/tokens.css`; token nằm dưới `[data-theme="dark"]`; `<html data-theme="dark">` | 14a | `npm run test:unit -- tests/unit/renderer/app/design-tokens.test.ts` |
| UI-02 | Cặp chữ/nền của theme ≥ 4,5:1, viền ô nhập + focus ≥ 3:1 (giá trị T-075 §3 cột Tối, số đo §4) | 14a | cùng lệnh UI-01 |
| UI-03 | Font UI = stack hệ thống, không đổi sau khi bộ raster chữ nạp Be Vietnam Pro; chữ trên video vẫn Be Vietnam Pro | 14a | `npm run e2e:locked -- tests/e2e/app/ui-theme-font.spec.ts` + golden chữ PASS |
| UI-04 | Toolbar 1 hàng, cao ≤ 48 px ở 1100/1280/1440 px (vi, en); đúng 1 nút `.btn-pri` = "Xuất video"; Cắt/Xoá/+Track nằm ở thanh dòng thời gian | 14c | `npm run e2e:locked -- tests/e2e/text/toolbar-layout.spec.ts` |
| UI-05 | Nút phát và cờ track hiện SVG, không còn ký tự; tên truy cập giữ nguyên; cờ track 24×24; hình icon đổi theo `aria-pressed` | 14b | `npm run e2e:locked -- tests/e2e/app/ui-icons.spec.ts` |
| UI-06 | Ở 1440×900 khung xem trước rộng ≥ 50% cửa sổ; panel nổi cách nhau 8 px, bo 12 px; thanh trạng thái không hiện tiêu đề h2; clip vừa chọn vừa focus thấy cả hai | 14d | `npm run e2e:locked -- tests/e2e/app/workspace-layout.spec.ts` |
| UI-07 | Locale `vi`: 1.5 hiện "1,5"; gõ "0,5" hoặc "0.5" đều lưu 0.5; `en` hiện "1.5" | 14e | `npm run test:unit -- tests/unit/renderer/number-format.test.ts` + `npm run e2e:locked -- tests/e2e/effects` |
| UI-08 | Clip video: mục Hiệu ứng đứng trước Âm thanh; tiêu đề hiện "Chuyển cảnh" chứa fade hình, mục "Âm thanh" chứa fade tiếng | 14e | `npm run e2e:locked -- tests/e2e/effects/effects-inspector.spec.ts` |
| UI-09 | Fade hình/tiếng và chồng mờ hiện trên clip, rộng = thời lượng × px/µs (±1 px); bấm dấu X chọn clip trước và focus ô "Chồng mờ với clip sau" | 14f | `npm run test:unit -- tests/unit/renderer/timeline/timeline-view-model.test.ts` + `npm run e2e:locked -- tests/e2e/timeline/fade-markers.spec.ts` |
| UI-10 | Tab/Shift+Tab không ra khỏi 7 hộp thoại; đóng hộp thoại thì focus về nút đã mở nó | 14g | `npm run e2e:locked -- tests/e2e/shortcuts/modal-focus-trap.spec.ts` |
| UI-11 | Không hồi quy: `DEFAULT_MIN_SSIM = 0.95` (`tests/golden/golden-harness.ts:20`) không đổi và toàn bộ golden PASS; `IPC_CONTRACT_VERSION = 4` (`src/shared/ipc-contract.ts:10`) không đổi; AC-039, AC-040 PASS | mọi sub, chốt ở 14h | `node scripts/build-tools/with-out-lock.mjs -- npm run test:golden` + `npm run test:unit -- tests/unit/shared/ipc-contract.test.ts` + lệnh AC-039/AC-040 trong plan.md |
| UI-12 | Bo góc 5/7/12/16 px và chuyển động 120/180 ms chỉ lấy từ token; ngoài `app/tokens.css` không có thời lượng literal trong `transition`/`animation`; `prefers-reduced-motion: reduce` tắt transition và animation | 14a | `npm run test:unit -- tests/unit/renderer/app/design-tokens.test.ts` |

## Architecture
- Token: `src/renderer/app/tokens.css` (`[data-theme="dark"] { --bg: #121110; … }`, giá trị tối T-075, cộng bo góc/chuyển động/`--gutter`), nạp trước `app.css` ở `main.tsx`; `index.html` gắn `data-theme="dark"` tĩnh (không JS, không công tắc theme — D2).
- Icon UI: `src/renderer/app/icons.tsx` (`IconName`, `ICON_PATHS`, `<Icon>`), path lấy từ `<symbol id="i-*">` của demo T-075 (cùng 35 tên). Icon app C (`build/icon.icns`) thuộc T-076, P14 không đụng `build/`.
- Panel nổi: 14a khai token (`--gutter`, `--r-lg`, `--panel-edge`, `--shadow-panel`); 14d áp vào `.workspace`/`.panel` vì 14d sở hữu `app.css:12-19` và đo UI-06.
- Toolbar: `ToolbarAction` thêm `group`, `icon`, `variant`, `placement`; `Toolbar.tsx` vẽ theo nhóm, `TimelineControls.tsx` vẽ action có `placement: 'timeline'`.
- ①: `ItemView` thêm số đo fade/chồng mờ (tính bằng `fadeDurationUs`, `activeCrossfadesByTo` có sẵn ở `src/shared/transition-geometry.ts:24,36`), `FadeMarkers.tsx` chỉ vẽ.
- Focus hộp thoại: hook `useModalFocus` (không bọc component) để giữ nguyên thẻ `role="dialog" aria-modal="true"` mà `tests/unit/renderer/lib/modal-dialogs-declare-aria-modal.test.ts` quét.

## Related Code Files
Quyền sở hữu (độc quyền khi chạy cùng nhóm; chi tiết dòng trong từng file sub-phase):

| File / glob | 14a | 14b | 14c | 14d | 14e | 14f | 14g | 14h |
|---|---|---|---|---|---|---|---|---|
| `app/tokens.css` (mới), `index.html`, `main.tsx`, `src/main/window/create-main-window.ts:24`, mã màu trong 8 file `features/*/*.css`, `timeline/ClipWaveform.tsx:48`, `export/ExportProgress.tsx:27`, `tests/e2e/subtitles/cue-list-editing.spec.ts:70-71` | x | | | | | | | |
| `app/app.css` | x (1-3, 9-11, khối điều khiển) | | x (5-8 toolbar) | x (12-19 lưới/panel/status) | | | | |
| `timeline/timeline.css` | x (mã màu) | x (`.timeline-flag`) | x (`.timeline-controls`) | x (header, clip, trim) | | x (khối `.timeline-fade*` mới) | | |
| `timeline/locales/*.json` | | x (bỏ `glyph.*`) | x (`zoomLevel`, `actions`) | | | x (`crossfade.marker`) | | |
| `app/icons.tsx` | | x (tạo) | | | | | | x (+ `settings`) |
| `preview/{Transport.tsx,preview.css}`, `timeline/TrackHeader.tsx`, `tests/unit/renderer/timeline/timeline-locales.test.ts` | | x | | | | | | |
| `app/{toolbar-action-types.ts,toolbar-registry.ts,Toolbar.tsx,builtin-toolbar-actions.ts,locales/*.json}`, `features/{project,media-bin,export,text,subtitles,timeline}/toolbar-actions.ts`, `timeline/TimelineControls.tsx`, `tests/unit/renderer/registries.test.ts:7`, `tests/e2e/text/toolbar-layout.spec.ts`, `tests/e2e/timeline/edit.spec.ts` | | | x | | | | | |
| `timeline/timeline-view-model.ts` | | | | x (`:8`) | | x (`ItemView`) | | |
| `tests/e2e/timeline/timeline-helpers.ts:9` | | | | x | | | | |
| `text/{fields.tsx,text.css}`, `i18n/number-format.ts` (mới), `effects/{EffectsInspector,inspector-section}.tsx`, `audio/AudioInspector.tsx`, `tests/e2e/effects/effects-inspector.spec.ts` | | | | | x (`text.css` sau 14a) | | | |
| `timeline/{TimelineItemView,FadeMarkers}.tsx`, `timeline/fade-marker-actions.ts` | | | | | | x | | |
| `lib/use-modal-focus.ts` (mới), 7 file hộp thoại | | | | | | | x | |
| `app/AppShell.tsx`, `features/{settings,notifications}/**`, `testing/usability/**`, `src/main/{index.ts,security/startup-switch-guard.ts}`, `tests/perf/*` | | | | | | | | x |

Đường dẫn gọn: `app/`, `features/`, `timeline/`… đều dưới `src/renderer/` (timeline = `src/renderer/features/timeline/`).

## Implementation Steps
1. Chiến lược chạy (3 dev): ngày 1 dev A làm 14a (mọi phần sau dùng token). Sau 14a: dev A 14b → 14c → 14d → 14f · dev B 14e, rồi 14h bước 8 (main, không chung file) · dev C 14g, rồi 14h bước 1-3 sau khi 14d xong (AppShell). 14h bước 4-7 (perf, golden, usability) chạy cuối, trên bản có đủ 14a–14g.
2. Nhóm chạy song song {14b ‖ 14e ‖ 14g} không chung file (bảng trên) và không phụ thuộc runtime. `app.css`, `timeline.css`, `timeline/locales/*.json` sửa tuần tự theo chuỗi 14a → 14b → 14c → 14d → 14f; mỗi sub chỉ sửa đúng khối dòng của mình rồi rebase.
3. Cuối mỗi sub-phase: `npm run lint && npm run typecheck && npm run test:unit` exit 0, cộng lệnh e2e của sub đó. Expected: PASS.

## Todo List
- [x] 14a · [x] 14b · [x] 14c · [x] 14d · [x] 14e · [x] 14f · [x] 14g · [ ] 14h (bước 1-5, 9 xong; bước 6, 7 chưa làm; bước 8 xong mã)

## Success Criteria
- UI-01..UI-12 PASS, ghi vào `testing/TEST_REPORT.md` (tester); AC-038 chạy trên giao diện mới.

## Risk Assessment
- Đổi giao diện làm vỡ e2e đang dựa vào chữ nút, toolbar hay màu (`toolbar-layout.spec`, `edit.spec.ts:99` `.check()`, `cue-list-editing.spec.ts:70-71`, `timeline-helpers.ts:9` `HEADER_PX = 148`): mỗi sub-phase liệt kê test phải sửa cùng lúc; `tester` chạy `npm run e2e:locked` đầy đủ cuối 14d và 14f.
- Lịch: 14a–14g thêm ~8 ngày-dev (≈ 3–4 ngày lịch với 3 dev) ⇒ P14 sang tuần 10-11, dùng 1 tuần dự phòng (owner Q0 2026-12-09). Token T-075 không thêm ngày-dev đáng kể (14a/14d đã có bước thay màu và lưới).
- 13b dựng lại với icon C (T-076) chạy song song P14: không chung file, chỉ chung khoá `out/` ⇒ `e2e:locked`, `perf:locked`, golden qua `with-out-lock.mjs` chạy lần lượt, chờ khoá chứ không lỗi.
- ① đọc DOM để focus ô "Chồng mờ" (14f) — giòn khi đổi `data-testid`; khoá bằng e2e UI-09.

## Rollback
- Mỗi sub-phase revert riêng theo thứ tự ngược (14f → 14d → 14c → 14b; 14e, 14g độc lập; 14a cuối cùng vì mọi CSS dùng token). Không migration, không ghi dữ liệu mới: project và `settings.json` mở bình thường trước/sau revert.

## Next Steps
- Việc tiếp sau 14d (owner Q2 2026-12-09 đồng ý): PM giao `docs-manager` viết `docs/design-guidelines.md` từ `src/renderer/app/tokens.css` (giá trị thật sau 14a), T-075 §3/§4 và T-067 §4 (nút, ô nhập, focus, panel nổi, chuyển động, icon). Chỉ ghi `docs/`; không chặn 14e–14h.
- Hoãn (backlog): ② ảnh thu nhỏ trong thư viện (D5); thanh kéo cho ô số (T-067 M6); theme sáng và công tắc theme (D2 giữ 2026-12-09; token sáng đã qua kiểm tương phản ở T-075 §3/§4, dùng lại khi làm); kéo tay nắm fade (T-067 §6 ①); logo trong app (14b Key Insights); thêm "định dạng 1080p30"/cảnh báo media thiếu ở thanh trạng thái (Q1); phím ↑/↓ trong ô số (Q3); vẽ fade tiếng trên clip video (Q4).
