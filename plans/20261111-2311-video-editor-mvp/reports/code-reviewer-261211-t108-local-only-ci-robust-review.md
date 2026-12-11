## Verdict
- Critical issues: 0
- Risk: medium
- Secret scan: clean
- Typecheck: pass (`npm run typecheck`, exit 0)
- Lint: pass (`npm run lint`, exit 0)
- Build: not run (e2e/gate:release/out/ lock belongs to tester; test-only diff)
- Tests: `npm run test:scripts` 282/282 pass. e2e not run (tester is running them; not Electron-safe for me). `playwright --list`: 271 total, 226 with `--grep-invert "@media|@local-only"`, 0 with `--grep @local-only`.
- Handoffs: none
- Plan tasks: 14/14 tags removed with assertions kept or stronger; missing: CI confirmation on macos-15 (first CI run, cannot be done locally)

## Scope
- Files reviewed (uncommitted, `git diff HEAD`, HEAD d74f367; PROJECT_STATUS.md and plans/** ignored): tests/e2e/text/toolbar-layout.spec.ts, tests/e2e/settings/settings-helpers.ts, tests/e2e/settings/settings-fields.spec.ts, tests/e2e/timeline/fade-markers.spec.ts, tests/e2e/timeline/timeline-helpers.ts, tests/e2e/security/permissions-denied.spec.ts, tests/e2e/support/launch-app.ts, docs/DEVELOPMENT_GUIDELINES.md:26, .github/workflows/ci-verify.yml:52-56 (comment only).
- No `src/**` or `playwright.config.ts` change. No untracked file outside plans/.
- Pack scanners: security 0 findings; type-safety 4 LOW, all `as` casts on lines this diff did not touch (permissions-denied.spec.ts:26, launch-app.ts:24, toolbar-layout.spec.ts:26, timeline-helpers.ts:38). Dropped.

## Critical
none

## High
none

## Medium
- M1 permissions request test not proven on the target environment (T2 flavour). `permissions-denied.spec.ts:38` `start(['--use-fake-device-for-media-stream'])`. The mutant (grant-all handler) goes red, but on a dev Mac with a real camera the mutant would also go red without the switch, so the local evidence cannot show that the switch is what makes the request reach the handler on a device-less runner. The assertion itself is unchanged and as strong as before (`{ notification: 'denied', media: 'NotAllowedError' }`, :50). Risk is a red CI job, not a weaker test. Fix: none needed now; first CI run decides, fallback = keep `@local-only` on this one test with the reason (dev report ruling).

## Low
- L1 `toolbar-layout.spec.ts` is 205 lines (V2, cap 200). PM accepted. Moving `resize()` to `tests/e2e/support/` fixes it when a second spec needs it.
- L2 `toolbar-layout.spec.ts:72-73`: lower bound `Math.min(height, floor)`. `floor` = `getMinimumSize()[1] - getSize()[1] + getContentSize()[1]` is the correct minimum content height (outer minimum 700 minus the outer-to-content delta = 672 here; title bar handled because both outer and content sizes are read). But Electron already clamps the window to its minimum, so this check cannot catch a realistic regression. It is harmless and not weaker than the old exact-height wait for what the tests assert (all width rules). The load-bearing guards are `innerWidth` poll (:70) and `windowWidth` asserts (:96, :130).
- L3 `toolbar-layout.spec.ts:104-105` duplicate `expect(size.buttons.filter((b) => b.lines > 1)).toEqual([]);` Pre-existing, not in this diff. Delete one when touched.
- L4 `package.json:23` and docs keep the `@local-only` exclusion with zero tests carrying it. Accepted as a no-op quarantine path; the docs and workflow comment now say so. No action.

## Per-test answers (focus list)
1. toolbar-layout `resize()` (spec:60-76). Width exact: `expect.poll(innerWidth).toBe(width)`. Height: `reached <= height` and `reached >= min(height, floor)`; floor computed from the window, not hard-coded (see L2). Order fixed: `isVisible` poll before `setContentSize` (ready-to-show shows the window, `create-main-window.ts:39`, `show: false` at :22), so a late `show()` no longer re-constrains the size. A too-small window cannot pass: width is exact and Electron's min (1100 x 700 outer) bounds height. The 1440 false pass is closed twice: the width poll in `resize()` and `windowWidth` asserts at :96 (1280 test) and :130 (loop, all 6 cases). `pageHeight <= windowHeight` (:136) now runs at a shorter window (672 vs 700), so it is stricter, not weaker. vi branch now opens the project (:112), same as en via `restartInEnglish()`; consistent with the "every button enabled" comment and strictly more measured than before.
2. `openSettings` wait (`settings-helpers.ts:18`). Locale: `'Ngôn ngữ'` is vi, but the helper was already vi-only (`createViaUi` name 'Cài đặt e2e', `settingsDialog` name 'Cài đặt', toolbar button 'Cài đặt'), so no new restriction. No openSettings caller runs in en: settings.spec.ts relaunches in en at :49-58 and only reads `lang`/`firstRenderLocale`; toolbar-layout (T-095) never calls openSettings. No test mocks a `settings:get` failure, so none can hit the new wait (`rg` of loadError/settings:get in tests/e2e/settings: nothing). Hiding a bug: no. The wait is a plain `expect(...).toBeVisible()`, it times out loudly if fields never load; `SettingsDialog.tsx` renders all fields together once `settings !== null` and the label is unique (other specs already use `getByLabel('Ngôn ngữ').selectOption`). The `> 4` assertion at settings-fields.spec.ts:87 and the Tab loops are unchanged. One thing the wait stops exercising: a focus trap that misses controls added after mount; that was never asserted and is not a plan item (see Declined to judge).
3. fade-markers (spec:103-116). Same meaning: C moved from 20 s to 12 s, drag +100 px (2 s), `not.toBe` then Cmd+Z back to the original. C (12-16 s, drag to 14-18 s) does not touch A (0-4 s) or B (3.5-7.5 s), so the drag is into free space as before; start x ~782 px < 1100 minimum width. The `stale_crossfade` test keeps 20 s (no drag). `dragBy` guard (`timeline-helpers.ts:65-69`): callers checked by arithmetic against the window. tests/e2e: edit.spec.ts (clipB at 10 s, centre ~760 px), crossfade-marker-edits.spec.ts:66,82 (clipB ~3-4 s), fade-markers:109: all inside 1100 wide. tests/perf: project-scale.spec.ts:80 and project-scale-fades.spec.ts:99 drag `clips[0]` (17 s) at zoom 50 (centre ~585 px) and zoom 2 (near the header) in a 1440x900 window (`create-main-window.ts:18-19`): inside. Not run (perf is out of scope here), so this is by arithmetic only. A start point in the track header region (x < 160) is not guarded, only the window edge; acceptable.
4. permissions-denied. Only `--use-fake-device-for-media-stream`; `rg fake-ui tests src` finds only the warning comment (:37). Args plumbing correct: `launch-app.ts:27` `args: [...(o.args ?? []), REPO_ROOT]`, so switches come before the app path. Per-test launch: `start()` assigns `launched` only after `launchApp` resolves; `launchApp` removes its temp dirs itself on a failed launch (:25-30); `afterEach` clears `launched` first, then `closeApp` (which `rmSync`s in `finally`). No leaked Electron process on an assertion failure. The check test uses `start()` with no args. See M1 for the one environment gap.
5. `launch-app.ts` `args` option. Optional, default `[]`, order unchanged for every other caller; only permissions-denied passes it (`rg 'launchApp\(\{[^}]*args'`). No effect on other specs.
6. Sizes and checks. Lint 0, typecheck 0, test:scripts 282/282. Only toolbar-layout (205) is over 200 (L1); permissions-denied 51, settings-helpers 19, timeline-helpers 95, fade-markers 186, launch-app 60.

## Tech debt
- `toolbar-layout.spec.ts:60-76` `resize()` could live in `tests/e2e/support/` for reuse by workspace-layout and timeline-controls-layout (they poll width only). Not now (YAGNI until a second user).

## Declined to judge
- Real-user behaviour of the focus trap when fields appear after the dialog opens (the CI failure "focusable 1, expected > 4"): app code, out of scope for a test-only task; the test no longer covers it. Caller may want a ticket if the owner cares.
- Whether `@media`-tagged tests behave on CI: not part of T-108.
- CI-runner behaviour itself (672 px cap, no devices): not reproducible here; relies on the dev's cap simulation (`T108_CAP`), which I did not re-run.

## Positive observations
- Mutants per fix on scratch copies with real specs green and mutants red (toolbar padding, grant-all handler, delayed `settings:get`, dragBy off-window): the right negative controls.
- Width assertions added where the old code could pass at 1100 wide while claiming 1440.
- `dragBy` fails loudly instead of passing silently on an off-window press.
- Comment forbids `--use-fake-ui-for-media-stream` where the next editor will see it.

## Recommended actions
1. Accept; no code change needed before the first CI run.
2. On the first CI run, watch `test_permissions_main_window_session_denies_every_permission_request`; if it gives `NotFoundError`, re-tag it `@local-only` with the reason (M1).
3. Later: drop the duplicate assert (L3), move `resize()` when a second spec needs it (L1).

## Questions for the user
1. Is a first CI run enough to accept the permissions test, given no device-less machine is available locally?
   - Khuyến nghị: yes; fall back to the tag on that one test if it fails.
   - Hệ quả nếu chọn sai: one red e2e CI job on the next PR; blast radius is a single test.
   - Độ tin cậy: trung bình (switch verified locally, runner behaviour unverified).
2. Keep the `@local-only` exclusion in `package.json:23` now that no test uses it?
   - Khuyến nghị: keep as a no-op quarantine path.
   - Hệ quả nếu chọn sai: removing it early means the next environment-only failure blocks CI until the mechanism is re-added.
   - Độ tin cậy: cao (`package.json:23`, `rg local-only` shows no tagged test).
