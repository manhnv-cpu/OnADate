## Summary
- Report: /Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/reports/fullstack-developer-261211-t107-round2-local-only-tag.md
- Phase: T-107 round 2 (@local-only tag) · Plan: plans/20261111-2311-video-editor-mvp · Status: completed
- Tasks: tag 4 spec files: done · package.json test:e2e:ci grep: done · ci-verify.yml comment: done · DEVELOPMENT_GUIDELINES.md line: done
- Files changed, all within OWNED: yes
  - tests/e2e/security/permissions-denied.spec.ts (+2/-1)
  - tests/e2e/text/toolbar-layout.spec.ts (+12/-6): 5 plain tests + the loop
  - tests/e2e/settings/settings-fields.spec.ts (+2/-1)
  - tests/e2e/timeline/fade-markers.spec.ts (+2/-1)
  - package.json (+1/-1)
  - .github/workflows/ci-verify.yml (comment only, +4/-3)
  - docs/DEVELOPMENT_GUIDELINES.md (line 26 extended)
  - No git run (WS is not a git repo here, per the task no git writes); no files outside OWNED + this report touched. Scratch only in the scratchpad dir.
- Typecheck: `npm run typecheck` exit 0 · Tests: `npm run test:scripts` exit 0, 282 pass / 0 fail (media tag guard green) · Lint: `npm run lint` exit 0 · Not run: e2e, Electron, e2e:locked, gate:release (forbidden by task); the 13 tests were not re-run on a runner, so CI effect is unproven until the next CI run.
- RED evidence: before edits `npx playwright test --list --project=e2e --grep @local-only` printed "Error: No tests found", Total 0. After: Total 14 (list below).
- Contract: new Playwright tag `@local-only` (`test(name, { tag: '@local-only' }, fn)`); CI script `--grep-invert "@media|@local-only"`.
- Rulings:
  - Tagged all 6 iterations of the toolbar loop, not 5 · because the loop body calls `resize(width, 700)` for every iteration and 1440 vi has the same body (it only passed on CI by chance or was not reached) · cost if wrong: one extra test (1440 vi) skipped in CI.
  - Whole toolbar-layout file is tagged (all 11 tests in it) · because every test uses `openAtWidth` (800) or `resize(.., 700)`, and `beforeEach` launches the app per test · cost if wrong: none beyond coverage in CI.
  - Comment says "~672 px height" for the toolbar tests as given in the task; the loop actually asks for 700, same cause (window clamped to the screen).
- Counts (`npx playwright test --list --project=e2e`):
  - Total 271 / 64 files (unchanged).
  - `--grep-invert "@media|@local-only"`: 212 / 48 files. Expected 226-13=213; actual 212 because tagged = 14 (13 from the task + 1440 vi).
  - `--grep @media`: 45 / 23 files (unchanged; 226 = 271-45).
  - `--grep @local-only`: 14 / 4 files:
    - permissions-denied.spec.ts:27 `..._denies_every_permission_request`
    - settings-fields.spec.ts:83 `test_modalFocus_tab_and_shift_tab_stay_inside_settings_dialog`
    - toolbar-layout.spec.ts: :85 (1280 no_overflow), :101 x6 (1100/1280/1440 x vi/en), :132, :146, :163, :179
    - fade-markers.spec.ts:104 `..._cmd_z_still_undoes_the_last_edit`
  - Check on the CI list: the only permissions-denied test left is `..._denies_every_permission_check`; no toolbar-layout, settings-fields:83 or fade-markers:104 left.
- Quoting through the wrappers (npm → run-awake → npm → sh):
  - package.json: `... -- --grep-invert \"@media|@local-only\"` (escaped quotes needed: the `|` would otherwise be a shell pipe).
  - Did not run the build. Used a scratch `npm_config_script_shell` stub that captured the script npm hands to sh for `test:e2e:run`. Captured: `BETO_TEST_HOOKS=1 electron-vite build && playwright test --project=e2e --grep-invert '@media|@local-only'` (npm single-quotes the arg).
  - Ran that playwright part with `--list` via /bin/sh (PATH with node_modules/.bin): exit 0, Total 212 tests in 48 files. Same as direct `--grep-invert`.
- Needs outside OWNED: none
- Unblocks: T-107 CI green for the 13 failing tests; T-108 (remove the tag when CI-robust; grep `@local-only` finds all 14 + reason comments).
- Deferred / known gaps:
  - settings-fields:83 and fade-markers:104 root causes (short screen) are unconfirmed; the comments say so.
  - 1440 vi was not in the CI failure list; tagged with the rest of the loop.
  - ci-verify.yml comment was changed only; the `run:` line is unchanged.

## Unresolved questions
1. Should 1440 vi (passed on CI, not in the failure list) stay tagged?
   - Khuyến nghị: keep it tagged (consistent loop, same `resize(.., 700)` precondition).
   - Hệ quả nếu chọn sai: one test of coverage lost in CI; no false failure either way.
   - Độ tin cậy: medium.
2. Does the next CI run turn green with these 14 excluded?
   - Khuyến nghị: PM pushes and watches the e2e job; if settings-fields:83 or fade-markers:104 still fail on the runner for another reason, the tag does not help (only excluded, so it would be green, but the cause stays hidden).
   - Hệ quả nếu chọn sai: a real bug on small screens stays hidden behind the tag until T-108.
   - Độ tin cậy: medium (cause of those two unconfirmed).
