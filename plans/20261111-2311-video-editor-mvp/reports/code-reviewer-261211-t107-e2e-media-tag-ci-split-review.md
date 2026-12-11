## Verdict
- Critical issues: 0
- Risk: medium
- Secret scan: clean
- Typecheck: pass (`npm run typecheck`, exit 0)
- Lint: pass (`npm run lint`, exit 0)
- Build: not run (tester holds the out/ lock; no e2e/Electron/gate:release per brief)
- Tests: 282/282 (`npm run test:scripts`, includes the 3 new guard tests). e2e not run (tester). `playwright test --list` run, see below.
- Handoffs: none
- Plan tasks: 4/4 deliverables present (44 + zz:67 tags, `test:e2e:ci`, ci-verify.yml, guard + docs line), missing: none. T-107 AC "CI e2e green" cannot be shown from this diff (see M1).

## Scope
- Files reviewed: .github/workflows/ci-verify.yml, package.json, docs/DEVELOPMENT_GUIDELINES.md, 23 files under tests/e2e (tag-only), scripts/build-tools/e2e-media-tag-guard.test.mjs (untracked, 187 lines). PROJECT_STATUS.md and plans/** ignored as briefed.
- Base..Head: `git diff HEAD` (HEAD 0a25017) + untracked guard file.
- Scanners: security-scanner 27 files, 0 findings. type-safety-check 23 files, 6 low, all pre-existing lines outside the diff (e.g. ui-wave-token.spec.ts:40 `el as HTMLCanvasElement`); dropped.

## Evidence
- Tags: of 48 added lines in tests/, 44 are `{ tag: '@media' }` inserted before `async () =>`; the other 4 are the modal-blocks loop edit (3 `media:` fields + the tag expression). No title or body change.
- `playwright test --list --project=e2e`: total 271; `--grep-invert @media` 226; `--grep @media` 45 = 44 debugger targets + zz-ui-review-screens.spec.ts:67. Per-file counts match the debugger table (35 whole-file + 9 single).
- Untagged and still in the CI list: permissions-denied.spec.ts:13 and :26, pool-and-context.spec.ts:65, media-protocol-session.spec.ts:46. As briefed.
- Loop: modal-blocks-shortcuts.spec.ts:118:3 appears once in `@media` (relink) and twice in the CI list (about, export). So `tag: modal.media ? '@media' : []` is accepted by Playwright 1.65.0 and filters per iteration.
- Arg chain: `run-awake.mjs -- npm run test:e2e:run -- --grep-invert @media` -> run-awake takes argv after the first `--` (run-awake.mjs:35-36) -> npm appends the args after the `--` to the end of `BETO_TEST_HOOKS=1 electron-vite build && playwright test --project=e2e`, so only playwright gets `--grep-invert @media` (the electron-vite build does not). Same shape as `test:e2e` and `e2e:locked` (package.json:21,33). `e2e:locked` still runs the full 271.
- ci-verify.yml: only the e2e job comment (lines 52-54) and `run:` (line 66) changed. Parsed with the repo's YAML lib: jobs `verify, scripts, e2e, integration`; e2e steps checkout, setup-node, `npm ci`, `npm run test:e2e:ci`. Comment is accurate. The `scripts` job runs `npm run test:scripts` (line 50), so the guard is in CI (T3 ok). Node comes from .nvmrc / engines >=24, so `import.meta.dirname` and `findLast` are fine. No Python involved.
- Guard glob: `node --test 'scripts/**/*.test.mjs'` picked it up: 3 tests in scripts.log lines 9-11.
- Negative controls (scratch copies of tests/e2e under the scratchpad via `BETO_E2E_GUARD_ROOT`, repo untouched): removing the tag on settings.spec.ts:78 -> test 1 red, names the offender; removing the loop tag expression -> red, names modal-blocks:118; removing both pool-and-context tags -> red, names :23 and :43. Missing root -> ENOENT, 2 tests fail loudly (no silent pass).
- `BETO_E2E_GUARD_ROOT` is only used as a read root (`join(ROOT,'tests','e2e')` + `readdirSync`/`readFileSync`); no write, no spawn, test-only. No escape risk. It is C3-shaped (a leftover env var would point the guard elsewhere); `env | rg BETO_` is empty here. See L3.
- Docs line (DEVELOPMENT_GUIDELINES.md:26) matches the code: tag syntax, `test:e2e:ci`, `e2e:locked`, guard path.

## Critical
none

## High
none

## Medium
- M1. e2e job stays red or unproven. permissions-denied.spec.ts:26 is untagged by decision (debugger H1, unconfirmed) and still runs on CI, so `test:e2e:ci` can still fail on 1 test. The 64 tests that never ran on CI (timeline/*, text/*, ...) are only predicted to pass (debugger report, "Never ran on CI"). The diff makes no claim to fix either, but the plan goal "CI e2e green" is unverified until one real CI run. Fix: after merge, read one full CI e2e run; handle #115 in its own task.

## Low
- L1. Guard false negatives (probed with `scanMediaTags` on synthetic specs). A media test is not flagged when (a) its title is a variable: `test(T, async () => { await importFixtures(...) })` (TEST_CALL at guard:89 needs a string/template literal after `(`); (b) it reaches ffmpeg by a split path such as `join(root,'vendor','ffmpeg','bin','ffmpeg')` (LITERALS at :13 only match the joined text). All 271 current tests use literal titles, so nothing is missed today. Same T1 shape: the fixtures in test 3 are all well-formed.
- L2. Guard false positives (fail loud, so safe). A tagged test whose callback is `async function () {}` is flagged (no `=>`, so `head` is '' at :139-145). A tag set on `test.describe(..., { tag })` is flagged too. Docs line 26 says per-test tag, so it is consistent; only note it in the guard header if someone hits it.
- L3. Tag check `/tag\s*:[^}]*@media/` (:145) accepts the loop expression `modal.media ? '@media' : []` by text. Flipping `relink` to `media: false` would pass the guard and break CI. The existing loop-body check (media seed in `openRelink` path) cannot see the flag value. Low value to fix; list-diff `--list --grep @media` in the tester run covers it.
- L4. Guard file is 187 lines, near the 200 cap (review-lessons V2); the next edit will cross it. Suggest splitting the tokenizer (`stripNoise`, `skip*`) into a helper module when it next changes.

## Tech debt
- scripts/build-tools/e2e-media-tag-guard.test.mjs:16-74 hand-written JS tokenizer (strings, templates, regex heuristics). Works on the current corpus; fragile for new syntax. Consider the TypeScript compiler API (already a dependency) if it grows.

## Declined to judge
- Whether permissions-denied.spec.ts:26 should be tagged, fixed, or skipped on CI: the debugger left it open and the brief keeps it untagged.
- Whether VideoToolbox/GPU tests (@media) should get a separate CI job later: outside T-107 (plan B).
- Predicted-pass of the 64 never-run CI tests: not verifiable without a CI run.

## Positive observations
- Tag-only edits, titles untouched, loop handled with a per-iteration flag.
- Guard comes with a RED-first record, an in-file control (test 3), a seed-exists check that stops a renamed helper from blinding it (test 2), and the `Object.keys(files).length > 0` non-vacuous check (T4).
- Names follow `test_[system]_[situation]_[result]` with Arrange/Act/Assert comments.

## Recommended actions
1. Merge as is; Medium M1 needs one CI run after merge, with #115 tracked separately.
2. Optional: L1 (accept an identifier title as "unknown, require tag" instead of skipping it).
3. Optional: L4 split when the guard is next touched.

## Questions for the user
1. Should `permissions-denied.spec.ts:26` be fixed or tagged out before T-107 is called done? Khuyến nghị: keep it untagged, read the real error from the first CI e2e run, fix it in a separate task. Hệ quả nếu chọn sai: tagging hides a security test on CI; leaving it means the e2e job may stay red after T-107. Độ tin cậy: trung bình (cause is hypothesis H1, not confirmed).
2. Is a green CI e2e run required to close T-107, or is the tag split with local `e2e:locked` enough? Khuyến nghị: require one real CI run (6-ish min non-media) before DONE. Hệ quả nếu chọn sai: DONE is recorded while the 64 never-run tests turn out to fail on the runner. Độ tin cậy: trung bình.
