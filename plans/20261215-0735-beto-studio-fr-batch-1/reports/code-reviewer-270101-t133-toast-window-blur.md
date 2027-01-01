## Verdict
- Critical issues: 0
- Risk: medium
- Secret scan: clean
- Typecheck: pass (`npm run typecheck`, exit 0)
- Lint: pass (`npx eslint src/renderer/features/notifications tests/e2e/app/toast-pause-and-focus.spec.ts`, exit 0)
- Build: not run (out/ is shared; caller forbade)
- Tests: not run (e2e forbidden by caller; unit project is node-only and does not cover this component)
- Handoffs: none
- Plan tasks: 1/1 (T-133 delivered per diff; plan.md has no T-133 row to tick, project-manager to record), missing: none

## Scope
- Files reviewed: src/renderer/features/notifications/ErrorToast.tsx, tests/e2e/app/toast-pause-and-focus.spec.ts, dev report; read notify-store.ts, timeline-helpers `dispose`, ci-verify.yml for context
- Base..Head: 0605508..0b84490 (branch worktree-agent-a6e93b54c24f0b9f2)
- Scanners: security 0 findings on 3 files; type-safety 2 low, both `(document.activeElement as HTMLElement | null)?.blur()` at spec lines 64/88, pre-existing lines not in this diff, dropped.

## Critical
none

## High
none

## Medium
1. tests/e2e/app/toast-pause-and-focus.spec.ts:109-118 (`switchWindowFocus` / `useRealWindowFocus`): the 3 new tests need the OS to really move window focus to a second BrowserWindow. Proven only locally (dev: 30/30 at x10). CI runs them on the self-hosted macOS runner (`ci-verify.yml:63`, `test:e2e:ci`, no `@local-only` tag). A locked screen, another app in front, or a runner session without window-server focus would make `document.hasFocus()` never flip. The failure mode is safe (poll times out after 10 s, red, not a false green), but it can turn the CI job red for environment reasons. Also `win.focus()` steals focus from whatever the operator is using. Fix/ask: run the 3 tests once on the CI runner before merge; if flaky, tag `@local-only` (the exclusion already exists as a no-op).
2. Behaviour not pinned for: toast removed while window is blurred (restoreFocus then runs while blurred; on return focus should land on `before`), and two toasts (A held across window blur, Tab to B). Reasoned correct below, but no test states it (T5). Not blocking.

## Low
1. ErrorToast.tsx:56 `const windowCameBack = focused.current === toast.id;` relies on onBlur's release path being the only place that clears `focused.current` (besides the layout effect). Today that is true. If a future path leaves `focused.current` stale, `before.current` stops updating silently. Coupling across two handlers via a ref; a one-line comment already exists, acceptable.
2. ErrorToast.tsx:56,64 long inline comments push lines to about 190 chars; project allows it (file is 80 lines), formatter does not object.
3. Test 2 (`..._hold_is_still_released_by_moving_focus_away`) is green before and after the fix by design (over-holding guard). Fine, but it is not a regression guard for the bug (T2): tests 1 and 3 are, and the dev shows them red on the old code (6 failed/3 passed, log not re-run by me).

## Correctness walk (ErrorToast.tsx)
- Window blur condition `currentTarget.contains(relatedTarget)` false AND `currentTarget.contains(document.activeElement)` true: in Chromium `activeElement` is `body` while an element-to-element or element-to-body blur is dispatched, and stays on the element on a window blur. So real focus moves still release; guard test 2 confirms it in the shipped Electron. `el.blur()` also sets activeElement to body first: releases, ok.
- Focus moved to body (click on empty space): activeElement body, released, as before.
- Toast removed while window blurred: holds are cleared by `forget` in dismissToast; layout effect sees `focused.current` in `gone`, nulls it, activeElement is body, `restoreFocus(before)` focuses `before` (or toolbar) while the window is blurred; on return the page's focus lands there. No stale hold. Correct.
- Multiple toasts: `focused` and hold are per id. A held across blur, then focus to B's button: A's blur has activeElement body, so A is released, `focused` null; B's onFocus sees `from` inside the stack so keeps `before`. Correct.
- Close button: the only focusable element in a toast (toast div has no tabindex), so the relatedTarget-inside check is effectively dead code there but harmless.
- restoreFocus after return: onFocus with `relatedTarget === null` now returns before overwriting `before.current`; test 3 covers it (clip refocused, not toolbar). `holdToast` is idempotent (Set, `wasRunning` false), so the re-hold on return does not shift the clock.
- WCAG 2.2.1 / 2.4.3 (T-089): hover path, timing constants, restoreFocus and "moving focus away releases" are unchanged; only a blur with focus still inside the toast is now ignored. The hold is intentionally unbounded while the window stays blurred (PM decision), as it was for a focused toast in the foreground.
- Residual: if the window is blurred and focus is then moved programmatically inside the page, a blur event still fires with activeElement elsewhere and releases. Good. If the OS ever moved activeElement while blurred without a blur event (dev noted macOS `BrowserWindow.blur()` does this) the hold would wait for close/re-entry; that is the unreal path, the real app switch keeps activeElement.

## Test helper walk
- `setWindowFocus`: finds main as "not about:blank", other as "about:blank"; creates the second window once and reuses it. Window order is not relied on (comment explains). Safe unless main itself is at about:blank (not after `openProject`).
- `switchWindowFocus`: repeats focus request every 200 ms for up to 10 s; retry is idempotent. `waitForTimeout` inside poll is acceptable here (requesting the OS again is the point).
- Cleanup: the extra BrowserWindow and the CDP session are not closed explicitly; `dispose` SIGKILLs the app process each test (`beforeEach` launches a fresh app), so both die with it. `setFocusEmulationEnabled false` is per-session and never needs undoing. Clean.
- AAA comments present; names follow `test_[system]_[situation]_[expected]`. The 2nd and 3rd names are long but readable. 8.5 s waits are real-time and match the 8 s TOAST_MS used by existing tests; `test.setTimeout(90_000)` covers them. File 170 lines (<200).
- Type safety: no `any`, no new casts; callback param typed structurally for `w.webContents.getURL()`. Pass.

## review-lessons
T1 (shape): fixtures are one toast, one close button; multi-toast and removed-while-blurred shapes absent (Medium 2). T2: see Low 3. T3: spec dir is in `test:e2e:ci` (ci-verify.yml:75), confirmed. T4/T5/T6: n/a or covered by Medium 2. S/G/C/V items: n/a (renderer TS, no hooks/scripts).

## Tech debt
none

## Declined to judge
- Whether an unbounded hold while the app sits in the background for hours is acceptable product behaviour: decided by PM, not judged.
- Real OS Cmd+Tab on a physical desktop: second-BrowserWindow simulation only; cannot verify read-only.
- The 49 `@media` failures the dev reports in a worktree without vendor/ffmpeg: not run by me (e2e forbidden); none are toast specs.

## Positive observations
- Minimal source change (2 guard lines); the onFocus bug in the return path was found by a test, not by eye.
- Helper explains why `BrowserWindow.blur()` and Playwright's focus emulation are not used.

## Recommended actions
1. Tester: run `toast-pause-and-focus.spec.ts` (x3 at least) on the main checkout / CI runner; confirm the 3 new tests are stable there.
2. Optional: one test for "toast dismissed while window blurred, then window returns" if the PM wants the policy pinned.
3. PM: re-run `@media` specs on a checkout with vendor/ffmpeg before merge (nothing shared changed).

## Questions for the user
1. Tag the 3 new window-focus tests `@local-only` now, or first see them pass on the self-hosted macOS runner?
   - Khuyến nghị: run them on the runner once untagged; tag only if they flake.
   - Hệ quả nếu chọn sai: tagging early loses CI coverage of T-133; not tagging a flaky test blocks the pipeline on environment noise.
   - Độ tin cậy: 70%
2. Should the hold guard also require `!document.hasFocus()`?
   - Khuyến nghị: no, keep the activeElement-only condition (precise, works when focus is emulated as in most other specs).
   - Hệ quả nếu chọn sai: extra condition gives no benefit and would break under Playwright's default focus emulation; omitting it has no known cost.
   - Độ tin cậy: 75%
