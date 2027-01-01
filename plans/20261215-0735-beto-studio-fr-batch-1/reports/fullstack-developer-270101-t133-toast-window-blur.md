# T-133 - app/window switch must not release the error-toast focus hold

Branch: worktree-agent-a6e93b54c24f0b9f2 · base 0605508 · Status: completed (one environment caveat below)

## Đã thay đổi
- `src/renderer/features/notifications/ErrorToast.tsx`
  - `onBlur`: if `relatedTarget` is outside the toast but `document.activeElement` is still inside it, the blur is a window blur (user switched apps): return without `releaseToast(..,'focus')`. A focus move to another element or to `<body>` (click on empty space) still releases as before. Hover and the timing constants are untouched.
  - `onFocus`: when the same toast gets its focus back (`focused.current === toast.id`, i.e. the window returned) it no longer overwrites `before.current`. The return event has `relatedTarget === null`, so without this the "give focus back to the previous element" target was lost and focus fell to the toolbar. Found by the third test (RED before the fix).
  - `holdToast` is idempotent (`Set.add`, `wasRunning` false on the second call), so the re-hold on window return is safe; no change to notify-store.
- `tests/e2e/app/toast-pause-and-focus.spec.ts`: 3 new tests + helpers.
  - `test_toast_window_loses_focus_while_focus_is_inside_it_keeps_it_longer_than_8_seconds`
  - `test_toast_window_focus_comes_back_after_a_window_blur_then_the_hold_is_still_released_by_moving_focus_away` (guard: no over-holding; green before and after)
  - `test_toast_window_blur_and_return_then_closing_it_gives_focus_back_to_the_element_that_had_it_before`
  - Real window blur: Playwright fakes `document.hasFocus() === true`, so the helper turns that off (`Emulation.setFocusEmulationEnabled false`) and moves focus to a second real BrowserWindow (`BrowserWindow.blur()` on macOS also moves `activeElement` to the first toolbar button, which is not what an app switch does), repeated until the page reports `hasFocus()`.
- No unit test: unit project is `environment: 'node'`, no jsdom/RTL in the repo; this behaviour needs real window focus, so it is e2e.

## Đã kiểm chứng
- RED (fix not applied, out/ = baseline build): `playwright test ... -g window --repeat-each=3` exit 1, 6 failed / 3 passed. Test 1 `toHaveCount(1)` got 0 (toast timed out after 8 s), 3/3. Test 3 `toBeFocused` on the clip got inactive, 3/3. Test 2 (guard) passed. Log: scratchpad `red-final.log`.
- GREEN: toast spec after fix (rebuild via `test:e2e:run`) exit 0, 7 passed.
- `npm run typecheck` exit 0 · `npx eslint src/renderer/features/notifications tests/e2e/app/toast-pause-and-focus.spec.ts` exit 0 · `npm run test:unit` exit 0, 269 files / 2153 tests passed.
- Toast spec `--repeat-each=10`: new window tests 30/30 passed (exit 0); the 4 existing tests 40/40 passed (exit 0). Run in two halves because the whole spec x10 exceeds the 10-minute tool limit.
- Full e2e via `with-out-lock.mjs -- npm run test:e2e`: 231 passed, 4 skipped, 49 failed. All 49 failures are tagged `@media` (about, export, preview, relink, modal focus trap on relink/export, ...); none is a toast or notification spec.
- `git status --porcelain`: only the two owned files (plus this report).

## Chưa kiểm chứng
- The 49 `@media` failures are not proven pre-existing by a run on baseline. Evidence for "environment": this worktree has no `vendor/ffmpeg`; `about.spec` shows `FFMPEG_NOT_FOUND` in the dialog. I retried about + relink with `BETO_FFMPEG_DIR` pointing at the main checkout's `vendor/ffmpeg`: still failing (exit 1), so the override did not take effect for the launched app (cause not investigated). CI excludes `@media` (`test:e2e:ci`). Non-`@media` suite is fully green.
- Real user app switch (Cmd+Tab) on a real desktop: simulated with a second BrowserWindow, not with OS-level switching.
- If Chromium ever moved `activeElement` out of the toast while the window is blurred, the hold would stay until the toast is closed or focus re-enters and leaves; not observed with a second window (activeElement preserved).

## Còn lại
- Setup notes for whoever continues in a fresh worktree: `npm ci` failed on `~/.npm` cache permissions, I used `--cache <scratchpad>`; the electron binary needed `node node_modules/electron/install.js`; `fixtures:gen` needs `BETO_FFMPEG_DIR=<main checkout>/vendor/ffmpeg` (no vendor/ffmpeg in a worktree).

## Câu hỏi chưa giải quyết
1. Should `@media` e2e failures in a worktree without vendor/ffmpeg be re-run by the PM on the main checkout before merge?
   - Khuyến nghị: yes, run `@media` specs on the main checkout (or CI-equivalent) once; the diff touches only notification code.
   - Hệ quả nếu chọn sai: a genuine regression in a media spec would go unseen; unlikely since nothing shared changed.
   - Độ tin cậy: 85%
2. Keep the window-blur hold guard based only on `document.activeElement` inside the toast (chosen) or also require `!document.hasFocus()`?
   - Khuyến nghị: keep as is; activeElement-inside-toast is the precise condition and also works when hasFocus is emulated.
   - Hệ quả nếu chọn sai: none found; adding hasFocus would only make the check stricter.
   - Độ tin cậy: 80%
