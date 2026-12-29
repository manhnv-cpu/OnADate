## Summary
- Report: /Users/nguyenvanmanh/AI-Workspace/src/OnADate/.claude/worktrees/fr1-delivery/plans/20261215-0735-beto-studio-fr-batch-1/reports/fullstack-developer-261229-e2e-os-cursor-harness-fix.md
- Phase: e2e harness fix (OS cursor) · Plan: plans/20261215-0735-beto-studio-fr-batch-1 · Status: partial
- Tasks: 1 harness change: done · 2 verify against real OS events: partial (routing only) · 3 suites and checks: done
- Files changed: tests/e2e/support/launch-app.ts (+3/-0). Only file I changed in git, plus this report. Uncommitted.
- Typecheck: `npm run typecheck` exit 0 · Tests: e2e exit 0 (277 passed, 4 skipped), golden exit 0 (31 passed) · Lint: eslint on the changed file exit 0 · Not run: unit, integration, scripts, perf, repo-wide lint
- RED evidence: WindowServer hit-test showed `takesMouse=true` before the change, `takesMouse=false` after. The hover test itself did NOT go red here.
- Contract: none
- Unblocks: main e2e (not proven, see below)

## Đã thay đổi
- `launchApp` now calls `setIgnoreMouseEvents(true)` on every window right after `firstWindow()`, with a comment saying why.
- Ruling: loop over all windows, not `getAllWindows()[0]!` · because it needs no non-null assertion · cost if wrong: none seen.
- Ruling: no opt-out env variable · because nothing asks for it yet · cost if wrong: a developer cannot click in an e2e window by hand.

## Đã kiểm chứng
Importers of `launch-app`: the e2e specs and helpers, golden (`golden-harness.ts`, `cli-render-matches-app-export.spec.ts`) and perf specs. `electron.launch` appears only in `launch-app.ts`.
- `rg` over `tests/` found no CGEvent, osascript, cliclick or `sendInputEvent` use. Mouse input goes through Playwright.
- Extra windows in `renderer-origin.spec.ts` and `media-protocol-session.spec.ts` use `show: false`. They need no change.

OS-level probe (scratch Swift tool, not in the repo). It warps the real cursor over the window every 0.5 s. It asks `NSWindow.windowNumber(at:)` whether the window takes the mouse there. 3 runs each:

| State | Hit-test | Hover test |
|---|---|---|
| without the change | `takesMouse=true` | 3/3 pass |
| with the change | `takesMouse=false` | 3/3 pass |

| Check | Result |
|---|---|
| Toast spec `--repeat-each=5` | exit 0, 20 passed |
| Full e2e (`with-out-lock.mjs -- npm run test:e2e`) | exit 0, 277 passed, 4 skipped, 6.2 min |
| Golden (command from the brief) | exit 0, 31 passed, 3.2 min |
| `npm run typecheck` | exit 0 |
| `eslint tests/e2e/support/launch-app.ts` | exit 0 |
| Type-safety scan | 1 LOW, an existing `as` cast on line 24, not mine |

Playwright input still works with the flag: hover, drag and click specs pass.

## Chưa kiểm chứng
**The requested proof is missing: hover test fails without the fix, passes with it, under a real OS mouse move.**
- The screen was locked all session (`CGSSessionScreenIsLocked=Yes`, display asleep at the start).
- This process may not post events (`CGPreflightPostEventAccess()` = false). A posted `mouseMoved` did not move the cursor. I did not change any permission.
- Warping works, but the baseline still passed 3/3. So no real event reached the window in either state.
- The hit-test shows where the WindowServer would route the mouse. It does not show what Chromium does.
- Residual risk: the debugger saw a `pointerleave` with a still cursor. If Chromium builds that event itself from the cursor position, the flag may not stop it. Not tested either way.
- All green runs above were on a locked screen. They show nothing broke. They do not show the flake is gone.
- CI on the self-hosted runner: not run.
- Perf specs use `launchApp` too: not run.

## Còn lại
1. Manual check on an unlocked screen, before commit. Run the command below and move the physical mouse over the window, on and off the toast, during the whole run. With the change, expect 3 passed. Then comment out the new `app.evaluate` line, repeat, expect failures, and restore the line.
   `node scripts/build-tools/with-out-lock.mjs -- npm run test:e2e -- tests/e2e/app/toast-pause-and-focus.spec.ts -g pointer_over_it --repeat-each=3`
2. If it still fails with the change:
   - Warp the cursor off the window at launch. It needs a native helper, and it loses to a person moving the mouse.
   - Position the test window away from the cursor (`setPosition` from `screen.getCursorScreenPoint()`). No native code. Same weakness, and large windows may not fit.
   - In this spec only, use `dispatchEvent('pointerover'/'pointerout')`. The debugger saw 3/3 pass with an injected move. It no longer proves real hover, and a cursor crossing the toast can still release it.
3. Window-blur focus release (`ErrorToast.tsx:60-65`): untouched, ticket T-133.
4. No repo regression test guards the flag. I know of no Electron getter for it.
5. Left in the worktree, all git-ignored: a copy of `vendor/ffmpeg`, `tests/fixtures/media/generated/`, and `out/` built with test hooks.
6. Probe source: `/private/tmp/claude-501/s/268136240296/scratchpad/oscursor/os-cursor-mover.swift`, logs beside it. The cursor was moved during the probe runs and put back.

## Unresolved questions
1. Commit before the unlocked-screen check?
   - Khuyến nghị: no. Do the manual check first; it is short.
   - Hệ quả nếu chọn sai: if the flag does not stop the event, main stays flaky while the ticket looks closed.
   - Độ tin cậy: trung bình that the flag is enough (routing checked, Chromium behaviour not).
2. Add an env variable to turn the flag off for hand debugging?
   - Khuyến nghị: not now.
   - Hệ quả nếu chọn sai: a developer comments the line out locally while debugging.
   - Độ tin cậy: cao.
