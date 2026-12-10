# Phase 14g — T-071: giữ focus trong hộp thoại và trả focus về nút đã mở (7 hộp thoại)

## Context Links
- [Chỉ mục P14](phase-14-ui-redesign-index.md) (UI-10) · `PROJECT_STATUS.md:232` (T-071, BACKLOG "candidate for P14") · `reports/code-reviewer-261208-t068-phase-13a-review.md` L-6 · `reports/code-reviewer-261208-t070-review.md`
- Code: `src/renderer/lib/modal-open-guard.ts:6` (`MODAL_SELECTOR`) · `tests/unit/renderer/lib/modal-dialogs-declare-aria-modal.test.ts` (quét thẻ `role="dialog"`/`alertdialog` phải có `aria-modal="true"`) · `tests/unit/renderer/lib/renderer-sources.ts`
- 7 hộp thoại: `features/about/AboutDialog.tsx:41`, `features/relink/RelinkDialog.tsx:18`, `features/export/ExportDialog.tsx:25` (+ `export-overwrite` lồng bên trong), `features/project/{NewProjectDialog.tsx:33,RecoveryPrompt.tsx:14,StartScreen.tsx:19,CloseGuardDialog.tsx:11}` (đều dưới `src/renderer/`).

## Overview
- Priority P2 (T-071) · Status done (đối chiếu 2026-12-09; `reports/fullstack-developer-261209-t080-phase-14g.md`) · Effort S-M (1 ngày). Chạy song song 14b, 14e (không chung file).
- Hôm nay Tab đi ra khỏi hộp thoại và Enter/Space bấm nút phía sau; đóng hộp thoại thì focus rơi về `body`. Settings (14h) là hộp thoại thứ 8, dùng luôn cơ chế này.

## Key Insights
- Chọn hook, không bọc component: (1) hook `useModalFocus` gắn `ref` vào thẻ hộp thoại có sẵn — thẻ `role="dialog" aria-modal="true"` giữ nguyên chữ nên test quét `modal-dialogs-declare-aria-modal` vẫn đúng; (2) component `<Modal role={...}>` gom markup nhưng biến thẻ thành `role={expr}` — điểm mù đã ghi ở đầu test quét đó, phải viết lại test. Khuyến nghị (1). Hệ quả nếu chọn sai: (2) mất lưới an toàn của T-070 tới khi viết lại test quét. Độ tin cậy: cao.

## Requirements
- Functional: khi mở, ghi nhớ phần tử đang focus (nút mở); nếu focus chưa ở trong hộp thoại thì focus phần tử `autoFocus` hoặc phần tử focus được đầu tiên; Tab ở phần tử cuối quay về đầu, Shift+Tab ở đầu quay về cuối; khi hộp thoại unmount, focus về nút mở nếu nút còn trong DOM.
- Non-functional: không đổi `MODAL_SELECTOR` và hành vi chặn phím tắt của T-070; không thêm thư viện.

## Interfaces
- Produces (`src/renderer/lib/use-modal-focus.ts`; 14h `SettingsDialog.tsx` dùng):
```ts
export const FOCUSABLE_SELECTOR: string; // a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])
export function nextFocusIndex(count: number, current: number, backwards: boolean): number;
export function useModalFocus<T extends HTMLElement>(): RefObject<T>;
```

## Related Code Files
- Create: `src/renderer/lib/use-modal-focus.ts`, `tests/unit/renderer/lib/use-modal-focus.test.ts`, `tests/e2e/shortcuts/modal-focus-trap.spec.ts`.
- Modify (mỗi file: 1 import, `const ref = useModalFocus<…>()`, `ref={ref}` trên thẻ hộp thoại): 7 file hộp thoại ở Context Links.

## Implementation Steps
1. Test `tests/unit/renderer/lib/use-modal-focus.test.ts`:
   - `test_nextFocusIndex_tab_on_last_wraps_to_first` (count 3, current 2 → 0)
   - `test_nextFocusIndex_shift_tab_on_first_wraps_to_last` (0 → 2)
   - `test_nextFocusIndex_focus_outside_goes_to_first_or_last` (current -1: tới 0; lùi: 2)
   - `test_modalFocus_every_aria_modal_dialog_file_uses_useModalFocus`: với mỗi file trong `rendererSources` chứa `aria-modal="true"`, file đó chứa `useModalFocus(`.
   Chạy `npm run test:unit -- tests/unit/renderer/lib/use-modal-focus.test.ts`. Expected: FAIL (chưa có module).
2. Viết `use-modal-focus.ts`: `nextFocusIndex` thuần; hook dùng `useLayoutEffect` để ghi nhớ `document.activeElement` và đặt focus ban đầu, lắng `keydown` Tab trên phần tử của `ref`, cleanup trả focus nếu `opener.isConnected`. Chạy 3 test đầu. Expected: PASS; test quét còn FAIL.
3. Test e2e `tests/e2e/shortcuts/modal-focus-trap.spec.ts` (mở hộp thoại theo cách các spec hiện có làm: Màn hình bắt đầu `startDialog` và Dự án mới `createViaUi` ở `tests/e2e/project/project-helpers.ts:25,29`; About/Export/Relink như `tests/e2e/shortcuts/modal-blocks-shortcuts.spec.ts`; Close guard như `tests/e2e/project/close-guard.spec.ts`; Recovery như `tests/e2e/project/recovery.spec.ts`):
   - `test_modalFocus_tab_and_shift_tab_stay_inside_<dialog>` cho 7 hộp thoại: bấm Tab (số phần tử focus được + 2) lần rồi Shift+Tab bằng chừng ấy lần; sau mỗi lần `document.activeElement.closest('[aria-modal="true"]')` khác `null`.
   - `test_modalFocus_closing_about_returns_focus_to_its_open_button`, `test_modalFocus_closing_export_returns_focus_to_toolbar_export_button` (Escape đóng) ⇒ nút mở `toBeFocused()`.
   Chạy `npm run e2e:locked -- tests/e2e/shortcuts/modal-focus-trap.spec.ts`. Expected: FAIL (chưa gắn hook: Tab ra khỏi hộp thoại, focus về `body`).
4. Gắn hook vào 7 hộp thoại (thẻ `role`/`aria-modal` không đổi). Chạy lại bước 3, bước 1 và `npm run test:unit -- tests/unit/renderer/lib`. Expected: PASS (cả `modal-dialogs-declare-aria-modal.test.ts`, `modal-open-guard.test.ts`).
5. Hồi quy hộp thoại: `npm run e2e:locked -- tests/e2e/shortcuts tests/e2e/about tests/e2e/export tests/e2e/relink tests/e2e/project`. Expected: PASS.
6. `npm run lint && npm run typecheck && npm run test:unit`. Expected: exit 0.

## Todo List
- [x] `nextFocusIndex` + test quét · [x] hook · [x] gắn 7 hộp thoại · [x] e2e trap + restore · [x] hồi quy 5 thư mục e2e · [x] cập nhật T-071 trong `PROJECT_STATUS.md` (PM)

## Success Criteria
- UI-10 PASS; test quét T-070 vẫn PASS; T-071 đủ tiêu chí ở `PROJECT_STATUS.md:232` ("Tab stays inside each dialog, focus returns to the opener on close").

## Risk Assessment
- Hộp thoại có `autoFocus` (`AboutDialog.tsx:73`) và hook cùng đặt focus: hook chỉ đặt khi focus chưa ở trong hộp thoại.
- `ExportDialog` có hộp xác nhận ghi đè lồng bên trong: phần tử focus được tính lại mỗi lần Tab (không cache), nên nút của hộp lồng nằm trong vòng.
- Màn hình bắt đầu che toàn app: trap không làm mất ⌘N/⌘O (phím tắt cấp window, `modal-open-guard.ts:5` bỏ qua `.project-start`).

## Rollback
- Revert MR 14g (14h Settings dùng hook ⇒ revert 14h bước 1-3 trước). Không dữ liệu.
