## Summary
- Mode: run · Repo: /Users/nguyenvanmanh/AI-Workspace/src/OnADate · Scope: all (+ runner-cap simulation, perf dragBy specs) · Range: working tree vs HEAD d74f367 (9 modified files + docs, no commits)
- Verdict: green (0 failed, 0 flaky, 0 unclassified; skips are the same pre-existing `zz-ui-review-screens` ones, not new)
- Output files: all under /private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/a35a284b-90fc-4f6b-9017-f8601f1bc72c/scratchpad/t108-tester/ (typecheck.txt, lint.txt, scripts.txt, e2e-full.txt sha256 01431e29cc8b4c28, e2e-ci.txt, cap-a.txt, cap-b.txt, perf.txt, gate.txt)

| # | Command | rc | Result |
|---|---|---|---|
| 1a | `npm run typecheck` | 0 | clean |
| 1b | `npm run lint` | 0 | clean |
| 1c | `npm run test:scripts` | 0 | 282 pass, 0 fail, 0 skipped (matches baseline 282) |
| 2 | `npm run e2e:locked` | 0 | 267 passed, 4 skipped, 0 failed, 0 flaky (6.0m; baseline 267+4) |
| 3 | `node scripts/build-tools/with-out-lock.mjs -- npm run test:e2e:ci` | 0 | 223 passed, 3 skipped, 0 failed (3.4m; baseline 223/3/0) |
| 4a | `T108_CAP=1 npm run e2e:locked -- --config <scratch>/t108/pw-cap.config.ts text/toolbar-layout settings/settings-fields security/permissions-denied` | 0 | 19 passed (toolbar 11, settings-fields 6, permissions 2) |
| 4b | `T108_CAP=1 T108_CAPW=1 ... timeline/fade-markers timeline/zz-dragby-guard` | 0 | 11 passed (fade-markers 10 + guard 1) |
| 5 | `npm run perf:locked -- tests/perf/project-scale.spec.ts tests/perf/project-scale-fades.spec.ts` | 0 | 5 passed (1.2m) |
| 6 | `npm run gate:release` | 0 | build OK, `check:test-hooks`: "no test hooks in .../out" |

## Details
- Step 2: the 4 skips are `zz-ui-review-screens.spec.ts` (t087_start_empty_about, t087_clips_export_settings_toast_focus @media, t087_statusbar_long_name_and_project_error, t087_measure_computed_styles). No `flaky`/`failed` lines in the output.
- Step 3: CI list = 226 (223 + 3 skipped). The task text expected a number above 223; it is not: 212 + the 14 untagged tests = 226, which equals the T-107 baseline sum 223+3. Full 271 minus CI 226 = 45 tests still excluded by `@media`. No `@local-only` test remains.
- Step 4: the 14 formerly local-only tests are toolbar-layout x11, settings-fields modalFocus, fade-markers cmd_z, permissions request; all included and passing under the cap. Scratch copy `.../t108/cap/tests` was diffed against the real `tests/`: identical except the `launch-app.ts` cap patch (+ absolute REPO_ROOT) and the `zz-*` mutant/guard files, so the real current specs were exercised.
- Measured window sizes: toolbar `LAYOUT` lines under cap: `windowHeight` 672 in 7 of 7 lines, `windowWidth` 1100 (x2), 1280 (x3), 1440 (x2), each equal to the requested width. Fade run at 1100x672: the guard test matched `/outside the 1100x672 window/`. The cap helper waits for `innerHeight <= 672`, so every cap run launched at 672 or less (settings/permissions print no size; the wait is the evidence).
- Step 5: `dragBy` in both perf specs targets the first clip of the first video track at the default window (1440x900, no cap). The start is at timeline x near 0 plus half clip width, top track row: inside the window by construction, and the 5 specs pass with the new throw in place. PERF p95 (ms, threshold 100): pointerup+commit->after-frame 14.8 / 20.2 (fades 50 / 2 px/s), 14.9 / 18.8 (plain); open 5 samples max 44.6 ms (threshold 3000). Not run: perf under the 672 cap (not asked). Other perf specs (`export-*`, `media-derived`, `preview-playback`) do not use `dragBy`.
- Step 6: `out/` has only `main preload renderer` and the hook scan passes: ended as a clean release build.

## Failures
- None. Pre-existing/new classification: n/a.

## Not run
- Real CI runner (no-device permissions case, true small screen): not available. Full e2e suite under the cap (only the 14 tests' files were run capped). golden project, integration and unit (vitest) suites: not asked.
- Coverage: not requested.
- No source/test edits; git status shows only the expected T-108 files plus untracked reports (a code-reviewer T-108 report appeared meanwhile, not mine).

## Unresolved questions
1. The CI subset count (226 = 223+3) equals the T-107 baseline, yet the developer report says it grew from 212 to 226. Which is right?
   - Khuyến nghị: PM checks the T-107 report's list count; I did not check out the base to prove it (no git write allowed).
   - Hệ quả nếu chọn sai: if the baseline really was 212 listed, the "223 passed" baseline figure was mis-recorded and the delta (14 added tests) is not visible in this run's totals.
   - Độ tin cậy: trung bình.
2. Should the first real CI run be the acceptance for the permissions test (no-device machine) and the 672-px/1100-px cases?
   - Khuyến nghị: yes; keep the reason-tag fallback ready for that one test.
   - Hệ quả nếu chọn sai: a red e2e job on the next PR if the runner behaves differently from the simulation.
   - Độ tin cậy: trung bình (simulation shows height/width only, not the runner itself).
