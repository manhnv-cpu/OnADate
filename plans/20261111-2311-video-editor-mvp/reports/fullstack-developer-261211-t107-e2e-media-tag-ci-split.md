## Summary
- Report: /Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/reports/fullstack-developer-261211-t107-e2e-media-tag-ci-split.md
- Phase: T-107 step 2 (e2e `@media` tag + CI split + guard) · Plan: plans/20261111-2311-video-editor-mvp · Status: completed
- Tasks: tag 44 listed tests: done · tag zz-ui-review-screens.spec.ts:67: done · `test:e2e:ci` script: done · CI e2e job + comment: done · guard test: done · doc line: done
- Files changed (all within OWNED: yes):
  - 22 spec files under tests/e2e (only `{ tag: '@media' }` added; modal-blocks-shortcuts also got `media: boolean` on the 3 loop entries and `{ tag: modal.media ? '@media' : [] }`)
  - package.json (+1 line, script `test:e2e:ci`)
  - .github/workflows/ci-verify.yml (e2e job comment replaced, `npm run test:e2e` -> `npm run test:e2e:ci`)
  - docs/DEVELOPMENT_GUIDELINES.md (+1 line, Testing section)
  - scripts/build-tools/e2e-media-tag-guard.test.mjs (new, 187 lines)
  - PROJECT_STATUS.md and the debugger report also show as modified; not mine (PM / earlier agent).
- Typecheck: `npm run typecheck` exit 0 · Tests: `npm run test:scripts` exit 0, 282 tests, 282 pass, 0 fail (3 new) · Lint: `npm run lint` exit 0 · Not run: e2e, e2e:locked, gate:release, Electron (instructed)
- RED evidence: guard run on the untagged repo exit 1, 45 offenders (the 44 + zz:67), output in scratchpad/guard-red.txt. After tagging: 3/3 pass. Negative control on scratch copy: exit 1, names the 2 removed tags (below).
- Contract: tag `@media` as per-test option; CI selector `--grep-invert @media`.
- Rulings:
  - Ruling: tagged zz-ui-review-screens.spec.ts:67 `@media` · because it calls importFixtureAssets and the guard flags it (skipped by default anyway) · cost if wrong: none, test is skipped without BETO_UI_SCREENS=1
  - Ruling: guard also treats a test as media when its title contains `ffmpeg` (case-insensitive) · because about.spec.ts:24 needs ffmpeg only through `app:getInfo`, no helper token to see · cost if wrong: a future non-media test with "ffmpeg" in its title is flagged and must be tagged or renamed
  - Ruling: a test generated inside a top-level `for` loop is judged with the whole loop statement, hooks `beforeEach/beforeAll` that use media make every test of the file require the tag · because the modal-blocks loop body only names `modal.prepare()` · cost if wrong: false positive in a file with a media-using hook and non-media tests
  - Ruling: seed list = fixturePath, importFixtures, importFixtureAssets, importWithProxies, waitForProxy, saveProjectAndMoveMedia, openSixtySecondProject (all exist, verified with rg; waitForProxy added) + literals `vendor/ffmpeg`, `fixtures/media/generated`; guard also follows helpers/consts that use these (fixpoint, e.g. `openClips`, `modals`) · because direct names alone miss wrapper helpers · cost if wrong: a same-named unrelated function elsewhere in tests/e2e can cause a false positive
  - Ruling: `test:e2e:ci` keeps the run-awake wrapper (`node scripts/build-tools/run-awake.mjs -- npm run test:e2e:run -- --grep-invert @media`) · because `test:e2e` does the same; caffeinate is absent-safe off darwin · cost if wrong: none
- Needs outside OWNED: none
- Unblocks: tester CI-equivalent e2e run (`npm run test:e2e:ci`, expect 226 tests listed)
- Deferred / known gaps: guard is textual (a media dependency reached only through app behaviour, not a helper/literal/title, is invisible to it); `fixturePath()` not changed (PM ruling); permissions-denied.spec.ts:26 untouched (group d).

## Listing evidence (`npx playwright test --list --project=e2e`, no Electron)
- Full: exit 0, `Total: 271 tests in 64 files` (same as before the change).
- `--grep-invert @media`: exit 0, `Total: 226 tests in 49 files`.
- `--grep @media`: `Total: 45 tests in 23 files`. 271 - 226 = 45 = 35 whole-file + 9 individual + zz:67.
- Per file in the @media list matches the debugger list: whole-file 35 (export 4, import-place-export 1, thumbnails-waveform 1, cache-limit 1, media/import 4, quit-kills-children 1, quit-with-jobs 1, still-quit-kills-decode 1, playback 5, still-frame 2, transport 6, relink 4, modal-focus-trap-export 2, export-text-burn 1, ui-wave-token 1); individual 9 (about 1, workspace-layout 2, pool-and-context 2, media-protocol-session 1, settings 1, modal-blocks relink 1, modal-focus-trap 1).
- modal-blocks-shortcuts: the `relink` iteration is in the @media list; `about` and `export` stay in the CI list.
- `security/permissions-denied.spec.ts:26` is in the CI list (1 hit), not in the @media list.
- `pool-and-context.spec.ts:65` and `media-protocol-session.spec.ts:46` are in the CI list (2 hits).
- Files: scratchpad/list-all.txt, list-ci.txt, list-media.txt.

## RED then GREEN
- RED: guard written first, run on the untagged repo: `node --test scripts/build-tools/e2e-media-tag-guard.test.mjs` exit 1, 45 unique `file:line` offenders (list in scratchpad/red-offenders.txt). First draft missed the loop test and about:24; fixed in the guard (rulings above) and re-run: 45.
- Tagging was done by script on exactly those 45 lines, then the loop line edited by hand.
- GREEN: same command, exit 0, 3 pass. Full `npm run test:scripts` exit 0, 282 pass.
- Lint caught one `no-unused-expressions` in the first guard draft; fixed, lint exit 0.

## Negative control (guard fails when a tag is missing)
- Scratch copy: /private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/a35a284b-90fc-4f6b-9017-f8601f1bc72c/scratchpad/t107-guard/root/tests/e2e (cp -R of tests/e2e).
- In the copy only: removed the tag from `media/import.spec.ts:85` and the conditional tag from the modal-blocks loop test.
- `BETO_E2E_GUARD_ROOT=<scratch>/root node --test scripts/build-tools/e2e-media-tag-guard.test.mjs`: exit 1, `fail 1`, reported `tests/e2e/media/import.spec.ts:85 ...` and `tests/e2e/shortcuts/modal-blocks-shortcuts.spec.ts:118 ...` (scratchpad/t107-guard/negative.txt).
- sha256 of the two real files before and after the control identical (`SHA-IDENTICAL`):
  - tests/e2e/media/import.spec.ts acd2661cbdf89a21556dd6f7374361e497829ad1e5ca49fa26411038783b6f02
  - tests/e2e/shortcuts/modal-blocks-shortcuts.spec.ts 9c45fb8a6174613dbe2e4616ef90914596f5c877c99691d261412b014de11f3b
- Test 3 of the guard file is an in-file control: a synthetic spec with one untagged, one tagged, one comment-only mention; asserts exactly one offender.

## Unresolved questions
1. After CI e2e drops the @media tests, should the guard also run in the CI `verify` job (it runs `test:scripts` only in a separate job today)? Khuyến nghị: no change, the guard is already part of `npm run test:scripts`, which CI runs (ci-verify.yml line ~51). Hệ quả nếu chọn sai: if that job is ever removed, untagged media tests would silently fail CI e2e again. Độ tin cậy: cao.
2. Should `fixturePath()` fail fast with a readable message when the fixture is missing (debugger's defense-in-depth)? PM said do not change it here. Khuyến nghị: open a separate small task after T-107. Hệ quả nếu chọn sai: a missing-fixture run on a dev machine keeps burning 30 s per test with a vague timeout. Độ tin cậy: trung bình.
3. The 226 CI-listed tests were never run on CI; timeline/* and text/* are predicted to pass. Khuyến nghị: tester runs `npm run test:e2e:ci` locally first, then one CI run. Hệ quả nếu chọn sai: new group-d failures may appear only after the PR run. Độ tin cậy: trung bình.
