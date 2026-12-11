## Summary
- Report: /Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/reports/fullstack-developer-261211-t108-local-only-ci-robust.md
- Phase: T-108 step 3 (test-only fixes for the 14 `@local-only` e2e tests) · Plan: plans/20261111-2311-video-editor-mvp · Status: completed (CI confirmation of the runner-only paths pending, see gaps)
- Tasks: toolbar-layout x11: done · settings-fields modalFocus: done · fade-markers cmd_z: done · permissions request: done. All 14 `@local-only` tags and reason comments removed.
- Files changed (all within OWNED: yes; no `src/**`, `playwright.config.ts` unchanged by sha256):
  - tests/e2e/text/toolbar-layout.spec.ts (198 -> 205 lines, see Rulings)
  - tests/e2e/settings/settings-fields.spec.ts, tests/e2e/settings/settings-helpers.ts
  - tests/e2e/timeline/fade-markers.spec.ts, tests/e2e/timeline/timeline-helpers.ts
  - tests/e2e/security/permissions-denied.spec.ts, tests/e2e/support/launch-app.ts
  - docs/DEVELOPMENT_GUIDELINES.md (line 26), .github/workflows/ci-verify.yml (comment only, lines 52-56)
- Typecheck: `npm run typecheck` exit 0 · Lint: `npm run lint` exit 0 · Scripts: `npm run test:scripts` exit 0, 282 pass / 0 fail
- Tests (real specs, local, large screen): `npm run e2e:locked -- tests/e2e/text tests/e2e/settings tests/e2e/security tests/e2e/timeline` exit 0, 127 passed / 0 failed (run twice, after the last edit too)
- Tests (real specs under the runner simulation, see below): toolbar-layout 11/11, settings-fields + drafts + settings 28/28 (with toolbar, permissions), fade-markers 10/10 at 1100x672: all exit 0
- Tag counts: `npx playwright test --list --project=e2e --grep @local-only` -> "No tests found", 0 tests. `--grep-invert "@media|@local-only"` -> 226 tests in 49 files = 212 + 14.
- RED evidence (mutants on scratch copies only): see table. Real specs pass; mutants fail.
- Contract: `launchApp({ env?, args? })` gains `args?: string[]` (placed before the app path, none by default). `dragBy` now throws on an off-window start point. `openSettings` now returns only after the first field is visible.
- Rulings: see below
- Needs outside OWNED: none
- Unblocks: T-108 step 4 (tester: gate:release + full e2e:locked; first CI run to confirm)
- Deferred / known gaps: see below

## Changes by PM ruling
1. **toolbar `resize()`** (toolbar-layout.spec.ts:60-76): polls `BrowserWindow.isVisible()` first, then `setContentSize`; polls `innerWidth == width`; asserts `innerHeight <= height` and `>= min(height, floor)`, where `floor = getMinimumSize()[1] - getSize()[1] + getContentSize()[1]` computed in main (672 on this Mac). Added `expect(size.windowWidth).toBe(1280)` in the :88 test and `expect(size.windowWidth).toBe(width)` in the one-row loop.
2. **`openSettings`** waits for `dialog.getByLabel('Ngôn ngữ')` (first field) after the dialog is visible; spec :83 keeps its own `> 4` assertion and loop unchanged.
3. **vi branch** of the one-row loop now calls `openTextProject(...)`, like en. It PASSED locally (full width), also under the 672 cap. No vi-only wrap found.
4. **fade-markers**: clip C at `12 * US` (3 places in the cmd_z test; the unrelated `stale_crossfade` test keeps its 20 s, it does not drag). `dragBy` throws `dragBy: start point (x, y) is outside the WxH window; ...` when the start point is outside `innerWidth/innerHeight`.
5. **permissions-denied**: each test launches its own app via `start(args?)` (no shared `beforeEach`; `afterEach` closes only a successfully launched app). The request test uses `['--use-fake-device-for-media-stream']` only; a comment forbids `--use-fake-ui-for-media-stream`. Assertion unchanged: `{ notification: 'denied', media: 'NotAllowedError' }`.
6. Tags and reason comments removed from all 14 (`rg local-only tests` = 0 hits). Docs line and workflow comment now say the tag is reserved and unused; `package.json:23` exclusion left as a no-op (not owned).

## Runner simulation (scratch, no change to real files)
- Scratch dir: /private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/a35a284b-90fc-4f6b-9017-f8601f1bc72c/scratchpad/t108/ (`cap/` = copy of `tests/` with `launch-app.ts` patched; `pw-cap.config.ts`).
- `T108_CAP=1`: after launch, `setMaximumSize(10000, 700)` and `setSize(w, 700)`; waits for `innerHeight <= 672`. `T108_CAPW=1` also caps width at 1100 (the CI fade case).
- Confirmed by the toolbar `LAYOUT` lines: under the cap `windowHeight` = 672 for 1100/1280/1440 (uncapped: 700/800). `windowWidth` equals the request in every case.
- Note: my first cap attempt only set the max size and left the window at 1440 wide; the fade guard test then did not throw. Fixed by `setSize`; the numbers below are from the fixed cap.

## Commands (all from WS)
| Command | Exit | Result |
|---|---|---|
| `npm run e2e:locked -- tests/e2e/text/toolbar-layout.spec.ts tests/e2e/settings tests/e2e/security/permissions-denied.spec.ts tests/e2e/timeline/fade-markers.spec.ts` | 0 | 38 passed |
| `T108_CAP=1 npm run e2e:locked -- --config .../pw-cap.config.ts text/toolbar-layout settings/settings-fields settings/settings-drafts security/permissions-denied` | 0 | 23 passed (672 px confirmed) |
| `T108_CAP=1 T108_CAPW=1 ... timeline/fade-markers timeline/zz-dragby` (real fade + guard test) | 0 | 11 passed at 1100x672 |
| `T108_CAP=1 ... text/toolbar-layout settings/settings-fields security/permissions-denied settings/settings-drafts settings/settings.spec` | 0 | 28 passed |
| `npm run e2e:locked -- tests/e2e/text tests/e2e/settings tests/e2e/security tests/e2e/timeline` (final, after last edit) | 0 | 127 passed |
| `T108_CAP=1 ... text/toolbar-layout` (final file) | 0 | 11 passed |
| `npm run typecheck` / `npm run lint` | 0 / 0 | clean (typecheck first failed once on `noUncheckedIndexedAccess` in `resize`, fixed) |
| `npm run test:scripts` | 0 | 282/282 |
| `npx playwright test --list --project=e2e --grep @local-only` | 1 | "No tests found" = 0 |
| `npx playwright test --list --project=e2e --grep-invert "@media\|@local-only"` | 0 | 226 tests, 49 files |

## Mutant evidence (scratch copies only)
| Fix | Mutant | Result on mutant | Real spec |
|---|---|---|---|
| toolbar | `.btn-label` padding-right 120 px set from the test, at the 672 cap | `Expected: <= 1280 Received: ...` and same at 1440 (1280/1440 x vi/en = 4 loop cases fail) | pass |
| permissions | grant-all `setPermissionRequestHandler` on default + `persist:beto` sessions set from the test, fake device on | `media: "granted"`, `notification: "granted"` vs expected `NotAllowedError`/`denied` | pass |
| settings `openSettings` wait | helper copy without the wait, `settings:get` delayed 1500 ms | `Expected: > 4 Received: 1` (the CI error) | pass with real helper, same delay |
| `dragBy` guard | clip C at 20 s at 1100x672 | real helper throws `/dragBy: start point .* is outside the 1100x672 window/` (test passes by catching it) | fade-markers 10/10 |
| fade C at 12 s | n/a | verified at 1100x672 passes (debugger fade E, and here) | pass |
- The 1100 toolbar cases pass under the padding mutant because labels are hidden below 1280 by design (nothing to overflow); they still pin `windowWidth == 1100`.
- sha256 of the real files: before = /private/tmp/.../t108/sha256-before-dev.txt, after = sha256-after-dev.txt. 9 files differ (the 9 listed in Files changed); `playwright.config.ts` identical (`d42808c6...`). Mutants and the cap live only under `.../t108/cap/`.

## Rulings
- Ruling: settings wait targets the label `Ngôn ngữ` (first field) · because the dialog renders all fields together once `settings !== null` (SettingsDialog.tsx:124-130), so any field proves load · cost if wrong: if that label is renamed, `openSettings` times out loudly in every settings spec.
- Ruling: `permissions-denied` launches per test (no `beforeEach`) · because the switch is per launch and PM ruling 5 says only this test gets it · cost if wrong: one more launch line in the other test.
- Ruling: toolbar-layout.spec.ts is 205 lines (was 198) · because the helper needs ~10 lines and splitting needs a new file outside OWNED · cost if wrong: Low review finding; moving `resize` to a shared helper later fixes it.
- Ruling: left the `--grep-invert "@media|@local-only"` exclusion in package.json · because it is not owned and is now a no-op · cost if wrong: none (a future `@local-only` test is still excluded).

## Gaps and risks
- Not run: gate:release (tester's step; `out/` holds a `BETO_TEST_HOOKS=1` build from every `e2e:locked`).
- Not run: the runner itself. The cap simulates the height (672) and, for fade, the width (1100). The no-camera/no-mic case (permissions) is covered only by the fake device switch here; a machine without devices is not available. The first CI run confirms it (debugger gap 119).
- Not run: `tests/perf/project-scale*.spec.ts`, which import `dragBy` and now get the off-window throw; they use the default 1440x900 window and heavy fixtures. If their drag start were off-window it would now fail loudly instead of silently.
- Stray file: `npm run typecheck >/tmp/x` wrote a one-line log to `/tmp/x` before I switched to the scratch dir (I cannot rm outside scratch; harmless, PM may delete it).
- `1440` false pass: closed by `isVisible` wait plus `windowWidth == width`; the original mechanism (show() re-constraining) stays "leading explanation" as in the debugger report; the vi case could not be reproduced on a large screen.

## Unresolved questions
1. Keep `@local-only` in `test:e2e:ci` (package.json:23) and the guard docs as a reserved tag, or remove the exclusion now that nothing uses it?
   - Khuyến nghị: keep it for now (no-op, costs nothing, keeps a quarantine path); remove in a later cleanup.
   - Hệ quả nếu chọn sai: removing it early means the next environment-only failure blocks CI until a new tag mechanism is re-added.
   - Độ tin cậy: trung bình.
2. Should `toolbar-layout.spec.ts` get its `resize()` moved to a shared helper (e.g. `tests/e2e/support/`) to get back under 200 lines?
   - Khuyến nghị: yes, in a small follow-up when a second spec needs the same helper (workspace-layout and timeline-controls-layout poll width only today).
   - Hệ quả nếu chọn sai: the file stays 5 lines over the 200-line guideline.
   - Độ tin cậy: trung bình.
3. Is a first CI run enough to accept the permissions fix, given no no-device machine was available here?
   - Khuyến nghị: yes; if it fails on CI with `NotFoundError`, keep the tag on that one test with the recorded reason (PM ruling 6).
   - Hệ quả nếu chọn sai: a red CI e2e job on the next PR; low blast radius (one test).
   - Độ tin cậy: trung bình (fake device switch verified locally; the runner's behaviour with it is not).
