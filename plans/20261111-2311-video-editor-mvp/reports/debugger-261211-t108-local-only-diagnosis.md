# T-108 step 1: diagnosis of the 14 `@local-only` e2e tests

## Summary
- Symptom: 14 e2e tests pass on a local Mac but fail on GitHub macos-15 (run 48808493921). 13 of them failed in that run. The 14th (toolbar 1440-vi) passed there, but it measured the wrong window width.
- Root cause: four separate causes. Only one is about screen height.
  1. **Toolbar (11 tests).** The runner caps window content height at 672 px. That is minHeight 700 (create-main-window.ts:21) minus the title bar. `resize()` requires the exact height (toolbar-layout.spec.ts:63). None of the assertions needs 700 or 800 px.
  2. **settings-fields:83.** A race in the test, not screen size. While `settings:get` is pending, the dialog holds only the Close button (SettingsDialog.tsx:124-125, 175-179). The test counts focusables as soon as the dialog is visible.
  3. **fade-markers:104.** Window **width**, not height. On the runner the window stays at 1100 px wide. Clip C at 20 s has its centre at x≈1282, outside the window, so the drag does nothing.
  4. **permissions-denied:27.** The runner has no capture device. Chromium resolves devices before it calls the permission handler, so the request ends in NotFoundError before the handler runs.
- Confidence: high for 1, 2, 3 and 4 (each reproduced in scratch, and each fix variant passes). Medium for the "show() re-constrains" part of 1b.
- Reproduction: `npm run e2e:locked -- --config <SCRATCH>/pw.config.ts` with T108_CAP=1, exit 1: 19 passed, 4 failed, every result as predicted. Details below.
- Introduced by: not a regression. These are environment differences, exposed when CI started running e2e (commits a60b17f and 7ded93d tagged the tests).
- Fix belongs in: test files only. No app code change is needed for any of the 14. Owner: fullstack-developer (or tester).
- Blast radius: any other `dragBy` on a clip whose centre is past ~1058 px at 1100 width. Any spec that counts dialog contents before async data loads. `resize()` helpers that poll the exact height (only toolbar-layout does; workspace-layout and timeline-controls-layout already poll width only).
- Side effect of this run: **out/ now holds a BETO_TEST_HOOKS=1 build** (each `e2e:locked` rebuilt it). PM must run `gate:release` before any release step.

## Timeline / evidence

### CI log (scratchpad/ci-t107.log)
- Error blocks were extracted to `.../scratchpad/t108/ci-error-blocks.txt` (383 lines).
- Toolbar: 10 failures say `- 800/700 + 672` and **no width line**, so the width was always reached and only the height fell short.
- `LAYOUT toolbar-vi-1440x700 {"scrollWidth":1100,"clientWidth":1100,"pageHeight":672,"windowWidth":1100,"windowHeight":672}`, then `✓ 176 … 1440_in_vi (578ms)`. The resize poll accepted [1440,700], but `measure()` then saw 1100×672.
  - This test is the only one that resizes right after launch, without opening a project first.
  - Leading explanation: `setContentSize` ran while the window was still hidden (`show:false`, shown on `ready-to-show`, create-main-window.ts:23,39). The later `show()` let macOS constrain the window to its minimum, 1100×700 outer.
  - Not reproducible here because the local screen is large. **This is a false pass that exists today.**
- `LAYOUT timeline-controls-*-x760` passed on CI. That spec polls width only (timeline-controls-layout.spec.ts:22).
- settings: `Expected: > 4  Received: 1` at settings-fields.spec.ts:87.
- fade: `expect(received).not.toBe(expected) Expected: not 20000000 … Timeout 5000ms` at fade-markers.spec.ts:109.
- permissions: `- "media": "NotAllowedError", + "media": "NotFoundError"`; `notification: "denied"` was already correct on CI.

### Local environment
- `system_profiler`: 2560×1664 Retina.
- Electron in the run: `workArea={"width":1470,"height":833}`. The default window content is 1440×805.
- Electron 45.3.0, @playwright/test 1.65.0.

### Scratch runs (all under `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/a35a284b-90fc-4f6b-9017-f8601f1bc72c/scratchpad/t108/`)
- **run1-cap.log** (`T108_CAP=1 npm run e2e:locked -- --config …/pw.config.ts`, exit 1, 19 passed / 4 failed). Every failure was the one the hypothesis predicted:

| Spec | Case | Window | Result |
|---|---|---|---|
| fade A | original, C at 20 s | 1100×672 (CI) | ✘ `not 20000000 … Timeout 5000ms` (same as CI); `clipBox x=1182 w=200` |
| fade B | original | 1440×672 (short only) | ✓ |
| fade C | original | 1100×800 (narrow only) | ✘ same error |
| fade D | original | default 1440×805 | ✓ |
| fade E | **C at 12 s** | 1100×672 | ✓ `clipBox x=782` |
| settings A | original body | 1100×672 | ✓ `count-at-visible=6` |
| settings B | original body, `settings:get` delayed 1500 ms | default | ✘ `Expected: > 4 Received: 1` (same as CI) |
| settings C | **waits for fields** (poll count > 4), same delay | default | ✓ (`count-at-visible=1`, then trap holds) |
| perm A | no switch, local real devices | – | ✓ NotAllowedError; `ghost` (exact unknown deviceId) = OverconstrainedError |
| perm B | `--use-fake-device-for-media-stream`, app handler | – | ✓ `{"notification":"denied","media":"NotAllowedError"}`; argv shows the switch, app started |
| perm C | fake device + **mutant** grant-all handler (set from test) | – | ✓ `media: "granted"`, so the test tells deny from grant |
| perm D | fake device **+ `--use-fake-ui-for-media-stream`**, app deny handler | – | ✘ `media: "granted"`: **fake-ui bypasses the deny handler; never use it** |
| toolbar-fixed ×11 | fixed `resize()`, cap max outer height 700 (simulates runner) | asked 800/700, **got 672** | ✓ 11/11 |

- **run2-nocap.log** (`-g "test_toolbar|test_timeline_bar"`, no cap, exit 0): 11 passed, got = asked (800/700). The fixed helper is unchanged on tall screens.
- **run3-mutant.log** (cap on, toolbar label padding +120 px via CSSOM, exit 1): `Expected: <= 1280 Received: 2190` at the scrollWidth assertion. Under 672 px the fixed test still catches a toolbar overflow.
  - The first mutant attempt used `addStyleTag` and was blocked by CSP `style-src 'self'`. It was retried through `el.style`.
- `ghost` = OverconstrainedError even with the deny handler (perm A/B). Constraints and devices are resolved before the permission handler, which matches NotFoundError on a runner with no devices.
- Startup-switch guard: `blockedStartupSwitches` returns `[]` when `!isPackaged` (startup-switch-guard.ts:9). e2e launches unpackaged (`args: [REPO_ROOT]`, launch-app.ts:25), so the switch is not blocked in the test build. perm B confirms the app started with it.

## Hypotheses tested
| # | Hypothesis | Test | Result |
|---|---|---|---|
| H1 | Toolbar assertions need ≥ 700/800 px height | Ran all 11 at 672 px (cap) | Rejected: 11/11 pass, and the mutant still fails |
| H2 | settings:83 fails because of a short window | Original at 1100×672 | Rejected: pass, count 6 |
| H3 | settings:83 is a load race | Delay `settings:get` 1500 ms | Confirmed: count 1, same error as CI |
| H4 | fade:104 fails on short height | 1440×672 vs 1100×800 | Rejected: height-only passes, width-only fails |
| H5 | fade:104 drag starts outside the window | clipBox x=1182 w=200 at width 1100; C at 12 s passes | Confirmed |
| H6 | Fake device makes the request reach the deny handler | perm B / perm C (mutant) | Confirmed locally (a no-device machine is not available here) |
| H7 | fake-ui keeps the test meaningful | perm D | Rejected: grants despite the deny handler |
| H8 | 1440-vi passed on CI because it resized before show() | Not reproducible locally (large screen) | Leading hypothesis only (CI LAYOUT line is the evidence) |

## Per-test verdict and proposed test-only change (not applied)

### 1-11. tests/e2e/text/toolbar-layout.spec.ts (all 11): environment
- **Change `resize()` (lines 60-64):**
  1. Wait for `BrowserWindow.getAllWindows()[0].isVisible()` before `setContentSize`. This closes the 1440-vi false pass.
  2. Poll `innerWidth` toBe(width).
  3. Then assert `innerHeight` ≤ the requested height and ≥ `min(requested, 672)`. 672 is minHeight 700 minus the title bar. Better: compute it from `win.getMinimumSize()[1] - (win.getSize()[1] - win.getContentSize()[1])` rather than hard-coding it.
  - This is exactly the variant verified in scratch: `specs/toolbar-fixed.spec.ts`, 11/11 at 672 and 11/11 at full height.
- **Add `expect(size.windowWidth).toBe(width)`** after `record(...)` (line 113). Add it in the other `measure` users too (line 88). This makes a measurement at the wrong width fail instead of passing.
- **Remove the `@local-only` tags and reason comments** at lines 84/85, 100/101, 131/132, 145/146, 162/163, 178/179.
- Why this is not weaker:
  - Every assertion is a width rule: rows, ≤ 48 px height, scrollWidth, labels, primary button, timeline-bar contents.
  - The one height rule, `pageHeight ≤ windowHeight` (line 124), is checked at a smaller height (672), which is stricter.
  - The mutant run shows an overflow is still caught under the cap.
- App code: none.
- Side note, not a CI cause: in the vi branch (lines 101-104) no project is opened, although the comment says "a project open". Only `en` reaches `openTextProject` through `restartInEnglish`. Worth a look by the test owner; not verified further.

### 12. tests/e2e/settings/settings-fields.spec.ts:83: test race (not screen)
- Change: between line 85 and line 86, wait until the fields are there.
  - Either `await expect.poll(() => dialog.evaluate((el, s) => el.querySelectorAll(s).length, FOCUSABLE_SELECTOR)).toBeGreaterThan(4);`
  - or, more readable, `await expect(dialog.getByLabel(<default-quality label>)).toBeVisible()`.
  - Then keep lines 86-95 unchanged.
- Why this is not weaker: the trap is still tested over all loaded controls, count + 2 presses in both directions. The count is measured after load, which is what the test intends. This was verified under a 1500 ms delay (settings C).
- Real bug? No. During loading the dialog has one focusable element, and the trap holds on it. Remove the tag and comment at lines 82-83.
- Optional hardening: `openSettings` (settings-helpers.ts:10-16) could wait for the loaded state, so every settings spec avoids the same race.

### 13. tests/e2e/timeline/fade-markers.spec.ts:104: environment (width 1100) plus a silent no-op drag
- Change:
  - Line 106: place C at `12 * US` instead of `20 * US`. Update the two `20 * US` checks (lines 109 and 115).
  - The 12 s position was verified at 1100×672 (fade E). C is still far from the crossfade, which runs 3.5-7.5 s.
  - Alternative (not run): `await itemLocator(page, c.id).scrollIntoViewIfNeeded()` before `dragBy`.
- Defense in depth: `dragBy` (timeline-helpers.ts:61-70) should throw when the start point is outside `innerWidth`/`innerHeight`. A drag that misses then fails loudly instead of timing out on a poll.
- Why this is not weaker: the edit, the marker focus and the Cmd+Z undo are all unchanged. Only the coordinate is now inside the window on any screen ≥ 1100 px wide.
- Real bug? No. The timeline scrolls; a user drags what is visible. Remove the tag and comment at lines 103-104.

### 14. tests/e2e/security/permissions-denied.spec.ts:27: environment (no capture device)
- Change:
  - tests/e2e/support/launch-app.ts:17-25: add `args?: string[]` to `launchApp` and pass `args: [...(o.args ?? []), REPO_ROOT]`.
  - The spec's beforeEach (line 9): give this test its own `launchApp({ args: ['--use-fake-device-for-media-stream'] })`.
  - Do **not** add `--use-fake-ui-for-media-stream`. perm D showed it grants despite the deny handler.
- Update the comment at lines 28-30: the fake device makes Chromium reach the request handler on a machine without camera or mic.
- Why this is not weaker:
  - With the app's deny handler the result is NotAllowedError (perm B).
  - With a grant-all mutant it is `granted` (perm C), so the test still fails if the handler is removed or turned into a grant.
  - The assertion at line 39 is unchanged.
- App code: none. The switch is test-only, and the packaged build still refuses every `-` switch (startup-switch-guard.ts:9).
- Gap: not run on a no-device machine. The first CI run after the change confirms it.

## Risks and side effects of the fix
- The toolbar height floor 672 depends on minHeight 700 and a 28 px title bar. Derive it in main (see above) so a minHeight change does not break the test silently.
- Fake device flags change the media stack for that one test only. Keep them out of the shared default `launchApp`.
- Moving clip C to 12 s puts it closer to clip B (ends 7.5 s). Snap is on; the 2 s drag lands at 14 s and was verified passing.
- After the changes, `test:e2e:ci` (package.json:23) still excludes `@local-only`. Once no test carries the tag, the exclusion is a no-op and can stay or go.

## Files and commands
- Scratch specs: `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/a35a284b-90fc-4f6b-9017-f8601f1bc72c/scratchpad/t108/specs/{settings-focus,fade-drag,permissions-fake-device,toolbar-fixed,toolbar-mutant}.spec.ts`
- Scratch config: `…/t108/pw.config.ts`
- Logs: `…/t108/run1-cap.log`, `run2-nocap.log`, `run3-mutant.log`, `ci-error-blocks.txt`
- sha256 of the 4 real specs and playwright.config.ts: before = after (`…/t108/sha256-before.txt`, `sha256-after.txt`; `diff` empty).
- `git status --short`: only ` M PROJECT_STATUS.md` (not touched by this task).

## Questions for the user
1. Should the fixed toolbar helper hard-code 672 or derive the floor from the window in main?
   - Khuyến nghị: derive it in main from `getMinimumSize()` and the frame/content difference.
   - Hệ quả nếu chọn sai: if minHeight changes, a hard-coded 672 makes the test fail falsely, or accept a window below the minimum without noticing.
   - Độ tin cậy: cao.
2. Should `openSettings` wait for the loaded dialog for every settings spec, or only spec :83?
   - Khuyến nghị: in `openSettings`. It is one place, and the same race can hit any spec that reads fields without auto-waiting.
   - Hệ quả nếu chọn sai: fixing only :83 leaves later specs that use `evaluate` counts open to the same flake.
   - Độ tin cậy: cao.
3. Should the vi branch of the toolbar one-row tests open a project, as its comment says?
   - Khuyến nghị: yes. Call `openTextProject` in vi too, so vi and en measure the same toolbar state.
   - Hệ quả nếu chọn sai: the vi case may measure a toolbar without project buttons enabled, and miss a vi-only wrap.
   - Độ tin cậy: thấp (not verified whether the start-screen toolbar differs).
