# Phase 14c — Toolbar có nhóm + một nút chính "Xuất video"; Cắt/Xoá/+Track xuống thanh dòng thời gian

## Context Links
- [Chỉ mục P14](phase-14-ui-redesign-index.md) (UI-04) · `reports/ui-ux-designer-261207-t067-editor-ui-demo.md` §2 H1, L5 · §4 "Nút" · demo `design/editor-ui-demo.html` (toolbar 1 hàng 48 px từ 1100 px) · kiểu nhóm "đảo" của demo T-075 `design/refresh/editor-ui-refresh-demo.html:205` (owner 2026-12-09)
- Tiền đề: [14a](phase-14a-design-tokens-dark-theme-system-font-controls.md) (`.btn-ghost`, `.btn-pri`, `.btn-ico`), [14b](phase-14b-icon-set-transport-and-track-header-icons.md) (`Icon`, `IconName`)
- Thay quyết định L8 = A (toolbar xuống nhiều hàng, `app.css:5`) bằng toolbar 1 hàng (D6 nhận thiết kế T-067).

## Overview
- Priority P1 · Status done (đối chiếu 2026-12-09; `reports/fullstack-developer-261209-t081-phase-14c.md`; EN thanh dòng thời gian 1 hàng ở 1100/1280/1440 px: `reports/fullstack-developer-261209-t093-en-timeline-controls-spec.md`) · Effort M (1–1,5 ngày; độ bất định: các e2e đang khoanh nút theo `getByRole('toolbar')`).
- 15 nút ngang hàng thành 5 nhóm (Dự án · Chỉnh sửa · Thêm · SRT · Xuất), "Xuất video" là `.btn-pri` duy nhất, nằm phải; Cắt, Xoá và 4 nút "+ Track" chuyển xuống thanh điều khiển dòng thời gian; Bắt dính/Ripple thành nút bật/tắt có `aria-pressed`; thu phóng hiện mức "N px/giây".

## Requirements
- Functional: `ToolbarAction` có `group`, `icon`, `variant`, `placement` (T-067 §5); Hoàn tác/Làm lại chỉ icon; dưới 1280 px nhóm Dự án và SRT chỉ icon (nhãn ẩn bằng CSS, `aria-label` + `title` có phím tắt ⌘N, ⌘O, ⌘S, ⇧⌘S, ⌘Z, ⇧⌘Z giữ tên truy cập); nút Cắt (S), Xoá (Delete), "+ Track …" ở `TimelineControls` với cùng `isEnabled`/`run`.
- Non-functional: 1 hàng, cao ≤ 48 px ở 1100, 1280, 1440 px, cả vi và en (UI-04); nhãn không xuống dòng; tên truy cập các nút giữ nguyên (test tìm theo tên không đổi).

## Interfaces
- Consumes: `Icon`, `IconName` (14b); `.btn-ghost`, `.btn-pri`, `.btn-ico`, kiểu `[aria-pressed="true"]`, token `--s1 --panel-edge --shadow-panel` (14a).
- Produces (14h `features/settings/toolbar-actions.ts` dùng):
```ts
export type ToolbarGroup = 'project' | 'edit' | 'insert' | 'srt' | 'export';
export interface ToolbarAction { id: string; order: number; labelKey: string; group: ToolbarGroup; icon: IconName; variant?: 'ghost' | 'primary'; placement?: 'toolbar' | 'timeline'; iconOnly?: 'always' | 'narrow'; isEnabled(s: ProjectState): boolean; useBusy?: () => boolean; run(): void | Promise<void>; }
export function groupToolbarActions(actions: ToolbarAction[], placement: 'toolbar' | 'timeline'): { group: ToolbarGroup; actions: ToolbarAction[] }[]; // app/toolbar-registry.ts
export function ToolbarActionButtons(props: { placement: 'toolbar' | 'timeline' }): JSX.Element; // app/Toolbar.tsx
```

## Related Code Files
- Create: `tests/unit/renderer/app/toolbar-groups.test.ts`.
- Modify: `src/renderer/app/toolbar-action-types.ts:4-12`, `src/renderer/app/toolbar-registry.ts` (+ `groupToolbarActions`), `src/renderer/app/Toolbar.tsx:20-49`, `src/renderer/app/builtin-toolbar-actions.ts:5-6`, `src/renderer/app/locales/{vi,en}.json` (+ `toolbar.group.*`), `src/renderer/app/app.css:5-8`, `src/renderer/features/{project,media-bin,export,text,subtitles,timeline}/toolbar-actions.ts`, `src/renderer/features/timeline/TimelineControls.tsx:15-27`, `src/renderer/features/timeline/timeline.css:2-3`, `src/renderer/features/timeline/locales/{vi,en}.json` (+ `timeline.zoomLevel`, `timeline.actions`), `tests/unit/renderer/registries.test.ts:7` (helper thêm `group`, `icon`), `tests/e2e/text/toolbar-layout.spec.ts`, `tests/e2e/timeline/edit.spec.ts:99,148`.

## Implementation Steps
1. Test `tests/unit/renderer/app/toolbar-groups.test.ts` (dữ liệu tự dựng như `registries.test.ts:7`):
   - `test_groupToolbarActions_orders_groups_project_edit_insert_srt_export`
   - `test_groupToolbarActions_timeline_placement_excluded_from_toolbar` (action `placement: 'timeline'` chỉ ra ở `groupToolbarActions(_, 'timeline')`)
   - `test_groupToolbarActions_drops_empty_groups`
   Chạy `npm run test:unit -- tests/unit/renderer/app/toolbar-groups.test.ts`. Expected: FAIL (chưa có `groupToolbarActions`).
2. Thêm trường vào `ToolbarAction`, viết `groupToolbarActions`; sửa helper `registries.test.ts:7`. Chạy bước 1 + `npm run test:unit -- tests/unit/renderer/registries.test.ts`. Expected: PASS.
3. Gán `group`/`icon` cho mọi action: project.new/open/save/saveAs → `project` (`new`, `open`, `save`, `saveas`, `iconOnly: 'narrow'`); app.undo/redo → `edit` (`undo`, `redo`, `iconOnly: 'always'`); media.import, text.add → `insert` (`import`, `text`); subtitles.import/export → `srt` (`srt-in`, `srt-out`, `iconOnly: 'narrow'`); export.open → `export` (`export`, `variant: 'primary'`); timeline.split/delete/addTrack.* → `placement: 'timeline'` (`split`, `trash`, `plus`). Chạy `npm run typecheck`. Expected: exit 0 (trường bắt buộc thiếu ⇒ lỗi biên dịch).
4. Sửa `tests/e2e/text/toolbar-layout.spec.ts`: giữ `test_toolbar_at_window_width_1280_has_no_overflow`; đổi vòng locale thành `test_toolbar_at_window_${w}_in_${locale}_is_one_row_le_48px` với `w` ∈ {1100, 1280, 1440}: `rows === 1`, `toolbarHeight <= 48`, mọi `.btn-label` 1 dòng; ca en thay chữ trong `.btn-label` (không thay `textContent` của nút để giữ `svg`). Thêm `test_toolbar_has_exactly_one_primary_button_export` (`.btn-pri` đếm 1, tên "Xuất video") và `test_timeline_bar_holds_split_delete_and_add_track_buttons` (6 nút trong `getByRole('group', { name: <timeline.actions> })`, 0 nút đó trong toolbar). Chạy `npm run e2e:locked -- tests/e2e/text/toolbar-layout.spec.ts`. Expected: FAIL (toolbar 2 hàng, 15 nút).
5. `Toolbar.tsx`: `ToolbarActionButtons` vẽ từng nhóm trong `<div role="group" aria-label={t('toolbar.group.<g>')} data-group>`, nút `btn-ghost`/`btn-pri`/`btn-ico`, nhãn trong `<span className="btn-label">`, `aria-label` = nhãn; nhóm `export` đẩy phải (`margin-left: auto`); mỗi `[data-group]` vẽ kiểu đảo T-075: nền `--s1`, viền 1 px `--panel-edge`, `--shadow-panel`, padding 3 px, khoảng 2 px giữa nút, bo 10 px như demo `:205` (cao 36 px, vừa trong 48 px — chiều cao 52 px của demo không áp dụng, UI-04 giữ ≤ 48). `app.css:5-8`: toolbar cao 48, `flex-wrap: nowrap`; `@media (max-width: 1279px)` ẩn `.btn-label` trong `[data-group=project]`, `[data-group=srt]`.
6. `TimelineControls.tsx`: thêm `<ToolbarActionButtons placement="timeline" />` trong `role="group"` tên `timeline.actions`; snap/ripple thành `<button aria-pressed>` với icon `magnet`/`ripple` (giữ `data-testid` `timeline-snap`, `timeline-ripple`); hiện `t('timeline.zoomLevel', { n })` ("{n} px/giây"). Chạy lại bước 4. Expected: PASS.
7. Sửa `edit.spec.ts:99` (`.check()` → `.click()` + `toHaveAttribute('aria-pressed', 'true')`) và `:148` (tìm "+ Track video" trong group dòng thời gian thay vì toolbar). Chạy `npm run e2e:locked -- tests/e2e/timeline tests/e2e/subtitles tests/e2e/project tests/e2e/export`. Expected: PASS (`toolbar-busy.spec.ts:33`, `project-helpers.ts:26` tìm theo tên truy cập, nút vẫn trong toolbar).
8. `npm run lint && npm run typecheck && npm run test:unit`. Expected: exit 0.

## Todo List
- [x] `groupToolbarActions` + test · [x] gán nhóm/icon 7 file action · [x] toolbar 1 hàng + nút chính · [x] thanh dòng thời gian (Cắt/Xoá/+Track, bật/tắt, mức zoom) · [x] sửa e2e layout/edit

## Success Criteria
- UI-04 PASS; `rg -n "flex-wrap: wrap" src/renderer/app/app.css` không in dòng `.toolbar`; e2e timeline/subtitles/project/export PASS.

## Risk Assessment
- en dài hơn vi: 1100 px có thể không đủ 1 hàng ⇒ hạ nhóm Thêm xuống `iconOnly: 'narrow'` (đã có cơ chế), không đổi lại sang nhiều hàng.
- Phím tắt S/Delete vẫn chạy qua `use-timeline-keys.ts` (không đổi), chỉ nút đổi chỗ.
- Nút bật/tắt thay checkbox: test khác dùng `.check()` trên `timeline-snap` ⇒ `rg -n "timeline-(snap|ripple)" tests` trước khi merge (2026-12-08: chỉ `edit.spec.ts:99`).

## Rollback
- Revert MR 14c (14d, 14f revert trước nếu đã merge). Không dữ liệu; thứ tự nút cũ trở lại theo `order`.
