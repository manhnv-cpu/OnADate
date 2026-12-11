## Summary
- Symptom: GitHub CI job `e2e` (macos-15, PR #1, run 48603066076) shows 45 failing specs out of 207 run; job cancelled at the 30-min timeout, 64 of 271 never ran.
- Root cause: 44 of 45 fail because the job has no `vendor/ffmpeg/bin/{ffmpeg,ffprobe}` and no `tests/fixtures/media/generated/*` (both git-ignored). 1 of 45 (`permissions-denied.spec.ts:26`) is unrelated to media: leading hypothesis is "no camera/mic on the VM => `getUserMedia` rejects with `NotFoundError`, not `NotAllowedError`".
- Confidence: thấp (read-only task, no reproduction; the a/b split is not separable from the log; evidence is code + timing signature). Per group: 44 media-dependent = high likelihood; #115 = hypothesis.
- Reproduction: not reproduced (read-only, no run allowed). The CI log has NO assertion text: the `list` reporter prints error details only after the last test, and the cancel cut that off. Only `✘ name (duration)` lines exist.
- Introduced by: not a regression. The e2e job was enabled with the comment "need real Electron but NO FFmpeg" (`.github/workflows/ci-verify.yml` ~line 52) but ~35 specs import real media.
- Fix belongs in: spec tagging (`test(name, { tag: '@media' }, fn)`) + CI `--grep-invert @media`; owner: fullstack-developer. `permissions-denied.spec.ts:26`: caller after reading the real error text.
- Blast radius: counts below (45 failed = 1 a + 6 b/a + 37 a+b + 1 d). 0 passing specs found that secretly need media. Predicted unrun: 60 tests no media, 1 media (skipped by default).

## Timeline
- 17:25:09 `Running 271 tests using 1 worker`; Electron binary downloaded (`ci-e2e.log` e2e job line 199).
- 17:25:21 first ✘ (`about.spec.ts:24`, 12.1s).
- 17:28:36 to 17:49:21 long runs of ✘ at 30.x s and 59.7 s each (export, media, preview).
- 17:54:34 last test run (`raster-collection-time`, #207), 17:54:35 `##[error]The operation was canceled.` (job timeout 30 min).
- Time cost: the 45 failing tests used 1526 s (25.4 min) of the 30 min; the 162 passing used 225 s. Without the media specs the job would end in about 5 to 6 min.

## Evidence
Why no ffmpeg / fixtures on CI:
- `.gitignore:14-15` `vendor/ffmpeg/` and `tests/fixtures/media/generated/` ignored; workflow `e2e` job = checkout, `npm ci`, `npm run test:e2e` only.
- App finds ffmpeg at `<repo>/vendor/ffmpeg/bin` or `BETO_FFMPEG_DIR` (`src/main/ffmpeg/ffmpeg-paths.ts:27-41`), else `FFMPEG_NOT_FOUND`.
- Specs find fixtures through `fixturePath()` = `tests/fixtures/media/generated/<name>` (`tests/e2e/support/media-import.ts:10`), or a local copy of that function (`media/import.spec.ts:10`).
- Missing file is skipped, never imported: `security/dialog-skipped-paths.spec.ts:26,33` (`gone.mp4` lands in `skipped`). So every `toHaveCount(n, {timeout: 30_000})` after `importFixtures` waits the full 30 s.
- Proxy/derived jobs encode with `h264_videotoolbox` (`src/main/media/derived-jobs.ts:64`); fixtures are generated with `h264_videotoolbox`/`hevc_videotoolbox` (`tests/fixtures/media/generated/manifest.json` "encoders"). Workflow comment (integration job): "VideoToolbox on macos-15 is unverified".

Duration signatures (each matches a code timeout):
- 30.2 to 32.2 s = `toHaveCount(.., { timeout: 30_000 })` in `importFixtureAssets` (`export/export-helpers.ts:24`) or in the spec itself.
- 59.6 to 59.8 s = project `timeout: 60_000` (`playwright.config.ts`) cutting the 90 s proxy poll in `importWithProxies` (`preview/preview-helpers.ts:~43`).
- 1.5 m (still-frame) = the 90 s poll itself (spec raises test timeout to 240 s).
- 3.2 s / 6.2 s (media/import, quit-with-jobs) = 2 s / 5 s expect timeouts on `media-asset` / `progressbar`.
- 318 to 418 ms (6 relink tests) = `copyFileSync(fixturePath(n), ...)` throws ENOENT before the app does anything (`relink/relink-helpers.ts:39`, `shortcuts/modal-blocks-shortcuts.spec.ts:79`).
- GPU is not the blocker: `pool-and-context.spec.ts:65` PASSED on CI (#71): it creates a WebGL engine and asserts `{contextLost:false, glErrors:0}`.

## Classification of the 45 failures
Legend: a = FFmpeg binary, b = generated fixture, c = GPU/WebGL/real decode/VideoToolbox, d = other. "a+b" = the log cannot tell which one broke first; both are absent on CI. `(c?)` = also exposed to group c once a and b exist (not provable from this log).

| # | Spec:line (test) | Group | Evidence |
|---|---|---|---|
| 1 | about/about.spec.ts:24 about_dialog_shows_version_ffmpeg... | a only | no fixture; asserts `9.0.2` + configure line from `app:getInfo` which runs `ffmpeg -version/-buildconf` (`src/main/app/app-info-service.ts:28-35`); 12.1 s |
| 27 | app/ui-wave-token.spec.ts:17 | a+b | imports `sine-1khz-10s.wav`, waits waveform (ffmpeg job); 31.5 s |
| 35, 36 | app/workspace-layout.spec.ts:145,160 | a+b | `addAudioClipWithWaveform` imports wav (line 129); 30.3/30.5 s; other 7 tests in file pass |
| 49-52 | export/export.spec.ts:22,46,71,98 | a+b (c?) | `beforeEach openSixtySecondProject` imports `coded-1080p30-h264-10s.mp4`; 30.8-31.3 s; export = VideoToolbox |
| 54 | integration/import-place-export.spec.ts:32 | a+b (c?) | import + export + `vendor/ffmpeg/bin/ffprobe` in the spec (line 15) |
| 55 | integration/thumbnails-waveform.spec.ts:46 | a+b | imports video+wav, asserts thumbs/waveform from ffmpeg; 31.4 s |
| 56 | media/cache-limit-setting.spec.ts:20 | a+b | import + `waitForProxy` |
| 57-60 | media/import.spec.ts:39,68,85,101 | a+b | 4K HEVC / h264 / corrupt fixtures; 3.2, 6.2, 6.2, 6.3 s |
| 61 | media/quit-kills-children.spec.ts:57 | a+b | shim ffmpeg but real `vendor/ffmpeg/bin/ffprobe` (line 14) + fixture import |
| 62 | media/quit-with-jobs.spec.ts:17 | a+b | 4K fixture + proxy job; 6.3 s |
| 63 | media/still-quit-kills-decode.spec.ts:62 | a+b | same shim pattern (ffprobe real, line ~27) + fixture |
| 64-68 | preview/playback.spec.ts:21,35,53,71,88 | a+b c | `importWithProxies`; 59.6-59.7 s; WebGL + `<video>` decode of H.264 proxy |
| 69, 70 | preview/pool-and-context.spec.ts:23,43 | a+b c | same; file's 3rd test (#71) passes |
| 72, 73 | preview/still-frame.spec.ts:36,50 | a+b c | 4K HEVC import; 1.5 m each |
| 76-81 | preview/transport.spec.ts:37,58,70,84,95,121 | a+b c | all 6 go through `openClips` -> `importWithProxies`; also WebAudio |
| 100-103 | relink/relink.spec.ts:17,42,58,90 | b (a predicted) | 374-417 ms ENOENT on `copyFileSync(fixturePath())`; after that import needs ffprobe |
| 107 | security/media-protocol-session.spec.ts:19 | a+b | `waitForProxy`; 30.6 s; test #108 in same file passes |
| 115 | security/permissions-denied.spec.ts:26 permission_request | d | no media at all; 1.1 s; see hypothesis H1 |
| 168 | settings/settings.spec.ts:78 clear_cache | a+b | import + `waitForProxy`; 30.2 s |
| 171 | shortcuts/modal-blocks-shortcuts.spec.ts:118 (relink variant) | b (a predicted) | `reopenWithMissingMedia` copyFileSync (line 79); 338 ms; about/export variants pass |
| 174, 175 | shortcuts/modal-focus-trap-export.spec.ts:26,50 | a+b (c?) | `beforeEach openSixtySecondProject`; 32.2/31.9 s |
| 180 | shortcuts/modal-focus-trap.spec.ts:70 relink | b (a predicted) | `saveProjectAndMoveMedia` ENOENT; 318 ms |
| 206 | text/export-text-burn.spec.ts:23 | a+b (c?) | `importFixtureAssets` + real export; 31.2 s |

Counts: a only = 1; b evidenced (a predicted) = 6 (#100-103, 171, 180); a+b = 37; c only = 0; d = 1. Total 45.
Of the 37 a+b, 15 preview tests also touch WebGL/`<video>` decode/WebAudio (c exposure) and 8 touch the VideoToolbox export encoder (export.spec 4, import-place-export 1, modal-focus-trap-export 2, export-text-burn 1); proxy encode is VideoToolbox for every importing spec.
Group c is NOT confirmed for any spec: nothing reached the GPU stage; WebGL context creation itself passes on CI (#71).

## Never ran on CI (predicted from code, not from log)
Files after `text/raster-collection-time` alphabetically. Count by `test(` text is 53 (+ loop-generated tests; total of unrun is 64 by the log, difference is loops and not run locally).
- text/rasterizer.spec.ts (6), text/text-inspector.spec.ts (1), text/toolbar-layout.spec.ts (6): no fixture/ffmpeg refs; use hooks, bundled fonts, `tests/fixtures/srt` (committed) -> predicted PASS, no tag.
- timeline/* (7 files, ~36 tests): `makeScene`/`makeAsset` synthetic projects, 0 media refs; sibling tests with the same helpers pass (workspace-layout #28-34) -> predicted PASS, no tag.
- zz-ui-review-screens.spec.ts (4): `test.skip(!ENABLED)` unless `BETO_UI_SCREENS=1`; skipped locally too (the 4 skipped in T-105). Only `t087_clips_export_settings_toast_focus` (line 67) imports media (a+b); tag it anyway for safety.

## Hypotheses tested
| # | Hypothesis | Test | Result |
|---|---|---|---|
| H0 | The 44 media tests fail only because vendor ffmpeg and fixtures are absent | Read each test path; match duration to the timeout in code; check missing file => skipped | Supported. No contrary evidence. Cannot split a from b without assertion text. |
| H1 | #115 fails because the CI VM has no camera/mic, so Chromium rejects `getUserMedia` with `NotFoundError` before the permission handler answers; the test expects `NotAllowedError` | Read `permissions-denied.spec.ts:26-37`; the test's own comment says "getUserMedia would fail with NotFoundError instead of NotAllowedError" without a grant | Plausible, NOT confirmed (no error text in log; Chromium order of device check vs permission request not verified here). Local Mac has built-in devices, VM has none. |
| H2 | GPU/WebGL missing on CI VM breaks preview | `pool-and-context.spec.ts:65` passed on CI with `contextLost:false, glErrors:0` | Falsified for context creation. Decode/present of real video still untested on CI. |
| H3 | Some passing specs secretly need media | Read specs that mention `.mp4` and `ffmpeg` among the 162 passing | None found. They write their own temp files (`dialog-skipped-paths`, `path-guard-identity`, `save-dialog-grants`, `web-preferences`, `project-dialog-extension`) or stub IPC (`toolbar-busy.spec.ts` replaces `export:start`). |

## Proposed fix (not applied)
Tag target list (`@media` = needs vendor ffmpeg/ffprobe and/or generated fixtures and/or VideoToolbox/WebGL decode):

Whole file (every test in it):
- export/export.spec.ts (4); integration/import-place-export.spec.ts (1); integration/thumbnails-waveform.spec.ts (1)
- media/cache-limit-setting.spec.ts (1); media/import.spec.ts (4); media/quit-kills-children.spec.ts (1); media/quit-with-jobs.spec.ts (1); media/still-quit-kills-decode.spec.ts (1)
- preview/playback.spec.ts (5); preview/still-frame.spec.ts (2); preview/transport.spec.ts (6)
- relink/relink.spec.ts (4)
- shortcuts/modal-focus-trap-export.spec.ts (2)
- text/export-text-burn.spec.ts (1)
- app/ui-wave-token.spec.ts (1)

Individual tests only (rest of file passes without media):
- about/about.spec.ts: `test_about_dialog_shows_version_ffmpeg_lgpl_source_and_configure_line` (needs ffmpeg only, no fixture)
- app/workspace-layout.spec.ts: the two at lines 145 and 160
- preview/pool-and-context.spec.ts: lines 23 and 43 (not line 65)
- security/media-protocol-session.spec.ts: line 19 (not line 46)
- settings/settings.spec.ts: line 78
- shortcuts/modal-blocks-shortcuts.spec.ts: only the `relink` iteration of the `for (const modal of modals)` loop
- shortcuts/modal-focus-trap.spec.ts: line 70 (relink)
- zz-ui-review-screens.spec.ts: line 67 (optional, already skipped)

Totals: whole-file = 35 tests; individual = 9 tests (+1 optional zz). 35 + 9 = 44 = all media failures. The 45th (#115) is not tagged.

Not `@media`: `security/permissions-denied.spec.ts:26` (group d). Keep it on CI after the cause is known; until then it is the only red test.

How to tag: Playwright 1.65.0 is installed (`node_modules/@playwright/test/package.json`), so `test(title, { tag: '@media' }, fn)` and `--grep-invert @media` work. No spec uses `test.describe`; titles must keep the `test_[system]_[situation]_[result]` convention, so do not put the tag in the title. Per-test option is cleaner than `test.describe` wrapping (would re-indent whole files and the top-level `beforeEach`). For the loop in `modal-blocks-shortcuts`, add a `media: true` field to the `relink` entry and pass `{ tag: modal.media ? '@media' : [] }`. File-level alternative with zero spec edits: a second project or `testIgnore` list in `playwright.config.ts`; it hides the intent from the spec, so prefer tags.

CI: add a script such as `test:e2e:ci` = same as `test:e2e:run` plus `--grep-invert @media`, and call it in the e2e job. Local `npm run test:e2e` stays unchanged (still 271).

Regression guard to propose: a unit/script test (`scripts/**/*.test.mjs`) that fails if a spec referencing `fixturePath|importFixtures|importFixtureAssets|importWithProxies|saveProjectAndMoveMedia|openSixtySecondProject|vendor/ffmpeg` has a test without `@media`. This keeps the list from drifting.

Defense-in-depth: also make `fixturePath()` throw a clear message ("generated fixtures missing, run npm run fixtures:generate") when the file is absent, so a missing fixture fails in ms with a readable error instead of a 30 s `toHaveCount` timeout.

## Risks and side effects of the fix
- CI will no longer exercise import/proxy/export/preview; that coverage stays local until the disabled `integration` job (VideoToolbox on macos-15) is verified and an ffmpeg artifact is available.
- Tagged-out tests can rot silently; keep the `T-105` local full run as the release gate.
- If `#115` is an environment issue, a CI-only skip is wrong; fix the test (assert via a stubbed device list) or accept both errors only if the handler is proven to run.
- Predicted-pass specs (timeline/*, text/*) are untested on CI; first run may reveal group d items.

## Questions for the user
1. Should #115 (`permissions-denied.spec.ts:26`) be tagged out or fixed? Khuyến nghị: do not tag; read its real error from a CI run that finishes (non-media run takes ~6 min), then fix. Hệ quả nếu chọn sai: tagging hides a security test (permission request handler) on CI; fixing wrongly could weaken what the test proves. Độ tin cậy: trung bình (H1 not confirmed).
2. Tag at test level or add a second Playwright project/`testIgnore`? Khuyến nghị: per-test `{ tag: '@media' }` plus `--grep-invert @media` in CI. Hệ quả nếu chọn sai: with `testIgnore`, new media specs are not marked and fail CI again; with tags, ~45 one-line edits. Độ tin cậy: cao.
3. Do you want a/b separated (needs ffmpeg vs needs fixtures)? Khuyến nghị: no, a single `@media`; the CI job has neither and building ffmpeg or generating fixtures needs VideoToolbox (`derived-jobs.ts:64`). Hệ quả nếu chọn sai: two tags add work with no CI benefit until the VideoToolbox check passes. Độ tin cậy: cao.
4. Exact total of unrun tests (64) and loop-generated titles come from `playwright test --list`, which I did not run (rule: no npm). Khuyến nghị: caller runs `npx playwright test --project=e2e --list` once before tagging to confirm 271 and the loop titles. Hệ quả nếu chọn sai: a missed loop-generated test stays untagged and goes red on CI. Độ tin cậy: cao.
