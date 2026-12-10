## Summary
- Report: /Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/reports/fullstack-developer-261209-t080-phase-14g.md
- Phase: phase-14g-modal-focus-trap-and-restore-t071 · Plan: plans/20261111-2311-video-editor-mvp · Status: completed
- Tasks: nextFocusIndex + scan test: done · hook: done · 7 dialogs wired: done · e2e trap + restore: done · regression e2e: done for shortcuts, about, relink, export, 3 project specs (not the whole project dir) · T-071 row in PROJECT_STATUS (PM): not started (PM)
- Files changed (no git here; new/edited by me), all within OWNED: yes
  - new: src/renderer/lib/use-modal-focus.ts (124 lines), tests/unit/renderer/lib/use-modal-focus.test.ts (65), tests/e2e/shortcuts/modal-focus-trap.spec.ts (136)
  - edited (import + `const ref = useModalFocus<…>()` + `ref={ref}`): features/about/AboutDialog.tsx, features/relink/RelinkDialog.tsx, features/export/ExportDialog.tsx, features/project/{NewProjectDialog,RecoveryPrompt,CloseGuardDialog,StartScreen}.tsx
- Typecheck: `npm run typecheck` exit 0 · Tests: `npm run test:unit` exit 0, 223 files / 1858 passed, 0 failed · Lint: `npm run lint` exit 0 · Not run: full e2e, gate:release (tester after 14d, per instruction); remaining tests/e2e/project specs (recent, project-trust) not run
- E2E (via `npm run e2e:locked`, all exit 0): modal-focus-trap 9/9; shortcuts + project/close-guard + recovery + new-save-open 25 passed; about + relink 6 passed; export 5 passed
- RED evidence: unit `use-modal-focus.test.ts`: first "Cannot find module use-modal-focus"; after the pure functions existed, 6 passed and the scan test failed listing the 7 dialog files (scratchpad/t080-unit-step2.txt). E2E before wiring: 9 failed, e.g. "focus left the dialog after Tab #1" (7 trap tests) and `toBeFocused()` failed for About and Export (scratchpad/t080-e2e-red.txt) → all 9 pass after wiring.
- Contract: `src/renderer/lib/use-modal-focus.ts` exports `FOCUSABLE_SELECTOR`, `nextFocusIndex(count, current, backwards)`, `useModalFocus<T extends HTMLElement>(): RefObject<T | null>`. `role`/`aria-modal="true"` text on every dialog tag unchanged; `MODAL_SELECTOR` untouched.
- Lint fix (PM note): the ref write during render is gone. The opener is now captured by a module-level `focusin` tracker (`focusedNow`/`focusedBefore`) read inside a layout effect; no ref is written in render. Lint rc 0, typecheck rc 0, full unit rc 0 (7 dialogs now on the hook, so the scan test passes).
- Rulings:
  - Return type `RefObject<T | null>`, not `RefObject<T>` · because React 19 `useRef<T>(null)` is `RefObject<T|null>` and a cast would be a weak-type finding · cost if wrong: none, 14h passes it to `ref=` the same way.
  - Hook tracks the element in `ref` across renders (a session starts when it appears, ends when it disappears) instead of a mount-only effect · because 4 dialogs return null while closed (NewProject, Recovery, CloseGuard, StartScreen) and the component itself stays mounted · cost if wrong: none; unmount also ends the session.
  - Opener comes from a `focusin` tracker, not `document.activeElement` in the effect · because autoFocus steals focus at commit before the layout effect (About, Relink, CloseGuard, NewProject have autoFocus) · cost if wrong: opener = autoFocus child, restore would do nothing useful.
  - One document `keydown` listener serves the topmost open dialog (highest z-index of its overlay; later wins ties) and a dialog opening under another does not steal focus · because the recovery prompt (z 60) and start screen (z 50) are mounted together, the start screen stole focus and Tab #1 left the prompt (found by the recovery e2e) · cost if wrong: stacked dialogs mis-ordered if a future overlay has no numeric z-index.
  - Tab is intercepted only at the edges (first/last) or when focus is outside the ring; inside, the browser order is kept · because always-controlled Tab would turn every radio into a tab stop · cost if wrong: a dialog whose last DOM element is an unchecked radio would not wrap.
  - Phase's scan text `useModalFocus(` became a regex `useModalFocus(<…>)?(` and files under `lib/` are skipped · because the call carries a generic and lib/ files only mention aria-modal in comments · cost if wrong: a dialog calling the hook only in a comment passes the scan.
  - Not covered: the nested export-overwrite alertdialog has no own trap test (phase lists 7 dialogs); the ring is recomputed per Tab so its buttons are included.
- Needs outside OWNED: none
- Unblocks: 14h SettingsDialog (uses `useModalFocus`); T-071 closable by PM.
- Deferred / known gaps: dev StrictMode double-invokes effects, so in `npm run dev` an autoFocus element can lose focus to the first focusable one once (production build, used by e2e, is unaffected; not tested in dev).

## Open questions
- Should the StartScreen be hidden while the recovery prompt shows (its comment says "never flashes under a recovery prompt", but both are mounted)? Khuyến nghị: leave as is for 14g; the hook handles the stacking. Hệ quả nếu chọn sai: if hidden later, the z-index stacking logic in the hook becomes unused but harmless. Độ tin cậy: trung bình.

## Fix round 1 (review H1, M1, M2, typecheck note)
- Status: completed. Typecheck `npm run typecheck` exit 0 (TS2551 at modal-focus-trap.spec.ts:163 fixed: `locator.dispatchEvent('click')`). Lint `npm run lint` exit 0.
- Unit `npm run test:unit`: exit 1, 223 files passed, 1865 passed, 1 failed: `tests/unit/renderer/timeline/timeline-view-model.test.ts > test_timelineViewModel_header_width_is_160px` ("expected 148 to be 160"). Not mine (a timeline/layout change by a parallel phase, outside 14g OWNED); the 14g unit file passes.
- E2E (`npm run e2e:locked -- tests/e2e/shortcuts tests/e2e/export`): exit 0, 23 passed. Earlier in the round the two shortcuts specs alone: 13 passed.
- RED first (scratchpad/t080-fix1-red.txt): H1 test failed `expect(export-cancel).toBeFocused()` after Tab on the last stop (a disabled-fieldset radio was ring[0], focus() was a no-op); M2 test failed "prompt contains activeElement" (Tab left the overwrite prompt). The two M1 tests passed straight away: they pin existing behaviour (no negative control; the `lost`/`isConnected` guards in `endSession` are the code under test).
- Changes:
  - `use-modal-focus.ts`: `focusables()` now filters `canTakeFocus` = `!el.matches(':disabled')` (fieldset-disabled included) and `getClientRects().length > 0` (hidden / display:none). New `ringRoot()`: while a nested `[role="alertdialog"]` exists inside the dialog (export overwrite), the ring is that prompt's controls (Escape still reaches the dialog's onKeyDown, "Giữ file cũ" is in the ring). Initial focus uses the same ring. 14h gets both through the same hook.
  - ExportDialog.tsx not changed (hook-side fix only).
  - New `tests/e2e/shortcuts/modal-focus-trap-export.spec.ts` (2 tests; running export: Tab on Close wraps to Cancel, Shift+Tab back, 6 laps each way stay inside; overwrite prompt: Tab/Shift+Tab alternate between its 2 buttons, "Giữ file cũ" via keyboard closes only the prompt). afterEach cancels a running export so a failed test cannot hang 4 min.
  - `modal-focus-trap.spec.ts`: +2 tests (M1).
- M1 rulings: opener removed from DOM → no fallback target added; focus lands on `<body>`, no page error (asserted). Lower dialog closing while upper stays open (Export z56 closed under About z60) → focus stays in About and Tab stays inside; the `lost` check in `endSession` is what prevents focus going to the toolbar button.
- Needs outside OWNED: none. Accepted per PM: L1, L2, L3, L4, L5.
