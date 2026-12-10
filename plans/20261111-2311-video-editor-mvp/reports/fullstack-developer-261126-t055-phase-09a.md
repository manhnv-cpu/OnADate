## Summary
- Report: /Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/reports/fullstack-developer-261126-t055-phase-09a.md
- Phase: phase-09a-preview-still-frame-from-source (T-055) · Plan: plans/20261111-2311-video-editor-mvp · Status: completed (steps 0-10 and 12 done; step 11 not run, P09 steps 1-3 do not exist yet; M1 numbers out of scope)
- Tasks: step 0 done · 1 done · 2 done · 3 done · 4 done · 5 done · 6 done (SSIM 0.9889-0.9925, hypothesis A2 holds) · 7 done · 8 done · 9 done · 10 done (seek p95 32.1 ms, below the 64 ms flag) · 11 not run (no `tests/golden`) · 12 done
- Files changed: all within OWNED: yes (list under "Đã thay đổi"). No git run; `PROJECT_STATUS.md`, `docs/ARCHITECTURE_DECISIONS.md`, `plans/**` show recent mtimes from other agents, I did not touch them.
- Typecheck: `npm run typecheck` exit 0 · Tests: `npm run test:unit` exit 0, 1183 passed / 0 failed (140 files); integration media+export exit 0, 110 passed, 1 skipped (not mine); e2e preview + quit-kills-children exit 0, 17 passed; perf exit 0, 2 passed · Lint: `npm run lint` exit 0 · `npm run gate:release` exit 0 · `npm run test:scripts` exit 0
- Not run: golden (step 11): `tests/golden/**` absent. M1 8 GB latency/RSS/SSIM: out of scope. No visual check of the proxy-to-still colour shift.
- RED evidence: every step below shows a failing run before the code; step 6 is the exception (see there).
- Contract: `IPC_CONTRACT_VERSION` 2 -> 3, channel `media:stillFrame` in `src/shared/ipc-contract.ts`, request schema in `src/shared/ipc-schemas.ts`, `docs/API_CONTRACT.md` (version line, one channel row, one Changelog row). `clipSourceChain` is the single source of seek/fps/trim/scale/pad.
- Rulings: 5 (below)
- Needs outside OWNED: one line in `src/renderer/preview-engine/engine-debug.ts` (below)
- Unblocks: P09 steps 7-8, P10/P12 golden (capture is now original-quality)
- Deferred / known gaps: below

## Đã thay đổi
New (OWNED): `src/shared/export-compiler/clip-source-chain.ts` (41 lines), `src/shared/export-compiler/still-frame-pass.ts` (44), `src/main/media/still-frame-service.ts` (136), `src/renderer/preview-engine/still-frames.ts` (145), tests `tests/unit/shared/export-compiler/{clip-source-chain,still-frame-pass}.test.ts`, `tests/unit/main/media/still-frame-service.test.ts`, `tests/unit/renderer/preview/still-frames.test.ts`, `tests/integration/media/still-frame.test.ts`, `tests/e2e/preview/still-frame.spec.ts`.

Modified (OWNED): `video-clip-chain.ts` (calls `clipSourceChain`, graph byte-identical), `export-job-spec.ts` (`inputArgs` exported), `run-process.ts` (`collectStdoutBinaryBytes`, outcome `bytes?`), `ipc-contract.ts`, `ipc-schemas.ts`, `media-ipc.ts` (handler, hook `stillFrameCount`, `installCancelOnQuit`), `engine-types.ts`, `gl-compositor.ts` (203 lines, 3 over the 200 target), `layers.ts`, `frame-renderer.ts`, `preview-engine.ts`, `use-preview-engine.ts`, `docs/API_CONTRACT.md`, tests `fake-ffmpeg.mjs` (mode `stdout-bytes`), `run-process.test.ts`, `ipc-contract.test.ts`, `gl-compositor.test.ts`, `frame-renderer.test.ts`.

Behaviour:
- Main: `media:stillFrame` takes the path only from `resolveAllowed(asset.originalPath,'read')`, checks size (even, <= 1920x1080 pixels) and `sourceUs < durationUs`, runs ONE ffmpeg (a new request cancels and awaits the old one, `will-quit` cancels it), returns exactly `w*h*4` bytes. Errors map to typed codes; stderr only in the redacted main log; `-v error` set.
- Renderer: paused position shows the proxy at once, after `STILL_DEBOUNCE_MS` (250) replaces it with the still at project size; play cancels. `captureFrame` always uses stills at capture size, one layer after the other; failure throws `PREVIEW_STILL_FAILED`. Cache `STILL_CACHE_CAP` = 4 bitmaps (LRU, closed on eviction). No `fetchStill` option = old behaviour.
- Rollback switch: remove `fetchStill` in `use-preview-engine.ts` (done once on purpose, see step 9 RED).

### Rulings
- Ruling: `clipSourceChain` input has an extra optional `durationUs` (default `frameToUs(frames)`) · because export's `-t` is the difference of two rounded edges and can differ by 1 us from `frameToUs(frames)`, and NFR3 forbids any argv change · cost if wrong: one optional field to drop.
- Ruling: `STILL_DEBOUNCE_MS` = 250 · because the phase leaves the value open and the perf spec seeks every ~32 ms · cost if wrong: one constant (`still-frames.ts`).
- Ruling: `PreviewDebugInfo.stillErrors` is optional · because `engine-debug.ts` (builds the rest of the object, returns `PreviewDebugInfo`) is not in OWNED; `preview-engine.ts` adds it to the snapshot · cost if wrong: consumers must default to 0 (the e2e does).
- Ruling: replaced test `test_ipcContract_version_is_2_and_doc_states_the_same_version` by `test_ipcContract_version_3_lists_media_stillFrame` · because it pins the old number by design; the replacement keeps the doc-version check and adds the channel row · cost if wrong: none.
- Ruling: over-cap binary stdout ends as `cancelled` in `runProcess`, the service maps it to `FFMPEG_EXIT_NONZERO` `long-output` (it knows who stopped the run) · because the phase test is named `..._over_cap_cancels` · cost if wrong: small mapping change.

### Proposed diff outside OWNED (not applied)
`src/renderer/preview-engine/engine-debug.ts`: in `debugSnapshot` keep as is, and make `stillErrors` required in `engine-types.ts` once `engine-debug.ts` returns it: add `stillErrors: 0,` to the returned object and `stillErrors: number` (drop the `?`), then drop the spread in `preview-engine.ts:99`. Optional cleanup, not blocking.

## Đã kiểm chứng
RED then GREEN, each step (RED lines from `$SCRATCH/logs/s*-red.log`):
- Step 1: pin test `test_exportCompiler_two_track_segment_graph_unchanged_by_refactor` PASS before refactor (rc 0, 1 passed). New test: `Error: Cannot find package '@shared/export-compiler/clip-source-chain'` (rc 1). After: `npm run test:unit -- tests/unit/shared/export-compiler` rc 0, 86 passed.
- Step 2: `Cannot find package '@shared/export-compiler/still-frame-pass'` rc 1 -> rc 0, 92 passed.
- Step 3: `AssertionError: expected undefined to be 100000` and `expected { kind: 'ok', stdout: '' } to deeply equal { kind: 'cancelled' }` (rc 1, 2 failed) -> `npm run test:unit -- tests/unit/main/jobs` rc 0, 119 passed (old tests unchanged).
- Step 4: `AssertionError: expected 2 to be 3` and `Error: schema must be object or boolean` rc 1 -> rc 0, 9 passed; `npm run typecheck` rc 0.
- Step 5: `Cannot find module '.../still-frame-service'` rc 1 -> rc 0, 10 passed (incl. `it.each` over 4 bad sizes).
- Step 6: `npm run test:integration -- tests/integration/media/still-frame.test.ts` rc 0, 3 passed. RED note: the first two runs failed on my own test code (`select` filter missing from the vendored ffmpeg, `Error opening output file -`), fixed with `trim`; the feature code already existed (step 5), so there is no feature-missing RED. Instead a control test `test_stillFrame_one_frame_later_in_the_source_decodes_the_next_frame_code` proves the frame-code comparison sees a one-frame shift (codes 90, 91).
- Step 7: `Cannot find module '.../still-frames'` rc 1 -> rc 0, 7 passed.
- Step 8: RED 8 failed (`expected [] to deeply equal [...]`, `TypeError: Cannot read properties of undefined (reading 'videoWidth')`) -> `npm run test:unit -- tests/unit/renderer/preview` rc 0, 126 passed (all P07 tests still pass).
- Step 9: RED with `fetchStill` removed: `npm run e2e:locked -- tests/e2e/preview/still-frame.spec.ts` rc 1, 2 failed (`Expected: > 0, Received: 0` on `stillFrameCount`; the proxy code assertion passed). Restored: rc 0, 2 passed. Final: `npm run e2e:locked -- tests/e2e/preview tests/e2e/media/quit-kills-children.spec.ts` rc 0, 17 passed.

Step 6 numbers (this M2, 20 frames each, sequential, 1920x1080 RGBA, per-frame < 5 s asserted):

| Case | p50 ms | p95 ms | max ms | SSIM min | SSIM mean | Codes equal export |
|---|---|---|---|---|---|---|
| 1080p H.264 (quiet run) | 30.1 | 33.5 | 35.2 | 0.99147 | 0.99245 | 20/20 |
| 4K HEVC VFR (quiet run) | 97.5 | 117.7 | 120.7 | 0.988917 | 0.991803 | 20/20 |
| 1080p H.264 (loaded, full suite in parallel) | 36.3 | 54.1 | 64.5 | same | same | 20/20 |
| 4K HEVC VFR (loaded) | 130.7 | 159.9 | 162.2 | same | same | 20/20 |

SSIM is `All:` of ffmpeg `ssim` between the still and the exported frame (H.264 lossy export). Threshold 0.95 not touched. Latency is far under the 0.2-1 s estimate and the 2 s trigger for `-hwaccel`.

Step 10 (`npm run perf:locked -- tests/perf/preview-playback.spec.ts`, rc 0, 2 passed, run twice, M2, loadAvg ~3.3 from other work):

| Metric | P07 | 09a |
|---|---|---|
| AC-015 fps | 29.95 | 29.94 (presented 1796, dropped 3, ratio 0.0017) |
| AC-016 seek p95 | 32 ms | 31.9 ms then 32.1 ms (p50 17.3 / 16.6, max 86 / 79; flag threshold 64) |

Step 12: `npm run lint` rc 0 · `npm run typecheck` rc 0 · `npm run test:unit` rc 0 (1183 passed) · `npm run test:integration -- tests/integration/media tests/integration/export` rc 0 (110 passed, 1 skipped) · `npm run gate:release` rc 0 (`no test hooks in .../out`) · `npm run test:scripts` rc 0. Type-safety scan: 0 CRITICAL (two `as unknown as` in my tests fixed), 1 HIGH is the existing `Object.keys` in `ipc-schemas.ts:28`, not mine.
NFR2: renderer holds <= 4 bitmaps (test over-cap evicts and closes); main runs 1 ffmpeg (test new-request-cancels). NFR3: pin test unchanged after refactor.

## Chưa kiểm chứng
- Step 11 golden: `tests/golden/**`, `tests/unit/golden`, `tests/integration/golden` do not exist (P09 steps 1-3 not coded). NFR-004 1080p baseline case not measured.
- M1 8 GB: still latency, ffmpeg RSS, SSIM, AC-016 (owner: one M1 session later, T-025).
- Colour shift proxy -> still ("sharpen on pause"): not looked at; only SSIM to the export is measured. Sources without colour tags not tested.
- `quit-kills-children.spec.ts` passes but only covers the job-runner shim, not a still decode alive at quit. The `will-quit` hook for stills is wired (`media-ipc.ts`) and `cancelAll` is unit-tested only through the service; no e2e kills a live still decode.
- Behaviour with a project having more than 4 video layers at one frame (cache cap 4, the protect set keeps the current layers but the cap can be exceeded by design).
- security-auditor review of the new IPC channel (reads original media on renderer request) is still due (phase file asks for it).

## Còn lại
- P09 step 5 (`spawnCount` after minus before = 0 on reopen) will go red because a paused still spawns ffmpeg; P09 owner must subtract `stillFrameCount`.
- Pre-existing `PreviewDebug` type in `tests/e2e/preview/preview-helpers.ts` (not owned) lacks `stillErrors`; my spec reads it through a local type.
- `gl-compositor.ts` is 203 lines (3 over target); the vendored ffmpeg has no `select` filter (tests use `trim`).
- Tester + code-reviewer + security-auditor passes (T-055 AC), then project-manager status.

### Open questions
1. Make `PreviewDebugInfo.stillErrors` required by editing `engine-debug.ts` in a follow-up? Khuyến nghị: yes, one-line change in the next phase that owns that file. Hệ quả nếu chọn sai: an optional field can silently read `undefined` in a future spec. Độ tin cậy: cao.
2. Keep `STILL_DEBOUNCE_MS` at 250 ms? Khuyến nghị: keep until the M1 session shows the real latency, then tune. Hệ quả nếu chọn sai: too short wastes CPU during slow scrubs on M1, too long delays the sharp frame. Độ tin cậy: trung bình.
3. Should a paused clip without a ready proxy also get a still (current behaviour: yes, stills do not depend on `derived`)? Khuyến nghị: keep, it shows a picture while proxies are still being built. Hệ quả nếu chọn sai: extra ffmpeg load during import-time proxy jobs. Độ tin cậy: trung bình.
4. Add an e2e for a still decode killed at quit (shim ffmpeg like `quit-kills-children`)? Khuyến nghị: yes, small follow-up before release. Hệ quả nếu chọn sai: removing `installCancelOnQuit` for stills would pass all tests. Độ tin cậy: cao.

---

## Fix round 1 (2026-11-26, after code-reviewer Medium 1-6 / Low 1-8 and security-auditor S-01..S-03)

Scratch (all logs, mutant runs, scripts): `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/6c661fcb-553b-43b3-8a57-7474f4d37557/scratchpad/fx/` (`w/` = copy of the repo, `mut.py` + `muts.json` = the 26 unit mutants, `logs/`, `mut-run1.txt` = summary). No git, no `rm`, only my own processes killed (the 7 protected pids 90723 90737-90746 are still alive and untouched).

### Đã thay đổi
Code (4 behaviour changes, 1 split, 2 comments), all in OWNED:
- `src/main/media/still-frame-service.ts` (142 lines): `closed` latch set first in `cancelAll`, `render` returns `JOB_CANCELLED` when closed (S-02). Every log line now carries `{ assetId, sourceUs }` (numbers/ids only, no path) (Low 7).
- `src/renderer/preview-engine/frame-renderer.ts`: `capture` now awaits the overlay pass FIRST, then `stills.ensure`, then checks every wanted still with `stills.get` and throws `PREVIEW_STILL_FAILED` if one is missing; nothing yields between that check and `renderToDataUrl` (M4).
- `src/shared/ipc-schemas.ts`: `asset` = `allOf [MediaAsset, { type:'object', properties:{ originalPath: absPath } }]` (absolute, <= 4096, no NUL). IPC side only; `project-schema-defs.ts` untouched, saved `.beto` files open as before. Applies to every channel that uses `asset`/`assets`: `media:stillFrame`, `relinkCheck`, `relinkSearch`, `ensureDerived`.
- `src/renderer/features/preview/use-preview-engine.ts`: `fetchStill` is exported and refuses a reply whose width/height differ from the request (`PREVIEW_STILL_BAD_PAYLOAD`) (Low 5).
- `src/renderer/preview-engine/gl-compositor.ts` 203 -> 177 lines; new `gl-upload.ts` (34) holds `uploadTexture` (error via `onError` callback, same behaviour) and `drawQuad` (Low 1).
- `src/renderer/preview-engine/still-frames.ts`: comment at the `waiting` early return now states the real policy (no retry of a failed picture by a redraw; play or moving the playhead retries). No logic change (Low 2). `gl-textures.ts`: header comment on stills ownership (Low 8).

Tests (new unless noted): `tests/unit/main/media/still-frame-service-outcomes.test.ts` (143), `live-fake-processes.ts`, `still-frame-service.test.ts` (extended, 191, `it.each` titles `%s_x_%s`, `-v error` pinned); `tests/unit/renderer/preview/{capture-harness.ts, frame-renderer-capture.test.ts, frame-renderer-capture-overlap.test.ts, still-frames-cache.test.ts (214 lines, a test file), fetch-still.test.ts}`; `tests/unit/shared/export-compiler/clip-source-chain.test.ts` and `tests/unit/shared/ipc-contract.test.ts` (extended); `tests/e2e/media/still-quit-kills-decode.spec.ts`; `tests/e2e/preview/still-frame.spec.ts` (`stillErrors` must be a number, else throws).

### Đã kiểm chứng
Final runs, after the last edit (logs in `$SCRATCH/logs/final-*.log`):

| Command | rc | Counts |
|---|---|---|
| `npm run typecheck` | 0 | clean |
| `npm run lint` | 0 | clean |
| `npm run test:unit` | 0 | 145 files, 1227 passed, 0 failed (was 1183) |
| `npm run test:integration -- tests/integration/media tests/integration/export` | 0 | 18 files, 110 passed, 1 skipped (not mine) |
| `npm run e2e:locked -- tests/e2e/preview tests/e2e/media` | 0 | 24 passed |
| `npm run gate:release` | 0 | `no test hooks in .../out` |
| `npm run test:scripts` (extra) | 0 | |

Type-safety scan of the 20 changed ts files: 1 HIGH (pre-existing `Object.keys` at `ipc-schemas.ts:28`), 6 LOW (`as` casts on errno / fake elements). No `any`, no `as unknown as` added. Ownership: `find -newer` (excluding node_modules/out/test-results) lists only the 20 files above, all in OWNED (+ `gl-upload.ts` split, + `gl-textures.ts` comment as the PM asked).

Finding -> test -> RED -> GREEN. "RED" = test fails against the reviewer's mutant (or the old code) in the scratch copy; "old code RED" = failed before I wrote the fix in the repo. Mutant ids are the review's where they exist; the rest are mine (log `$SCRATCH/logs/mut-<id>.log`).

| Finding | Test (name) | RED evidence | GREEN |
|---|---|---|---|
| M1 `-t` pin | `test_exportCompiler_clip_on_frames_%s_to_%s_keeps_the_t_argv_from_the_two_rounded_edges` (4 pairs, e.g. 1-2: `-t 0.033334` vs frameToUs(1)=33333), `..._two_track_segment_inputs_preargs_unchanged_by_refactor`, guard `..._the_t_pairs_include_one_where_edges_and_frame_count_differ_by_one_us` | M1 (drop `durationUs` in `video-clip-chain.ts`): 2 failed | 8/8 |
| M2 no proxy in capture | `test_frameRenderer_capture_never_draws_the_proxy_of_a_clip_without_a_still` (clip at 50 000 us, t = 49 998 us: active by edge tolerance, no still, drawable proxy) + control `..._paused_draw_without_a_still_yet_shows_the_proxy_picture` | M2 (delete `!stills?.only`): 1 failed | pass |
| M3 supersede / cancelAll bump | `test_stillFrame_request_replaced_before_its_ffmpeg_starts_gives_up_without_spawning`, `..._cancel_all_while_a_request_waits_for_the_old_one_gives_up_without_spawning` | M3 (delete `:104`): 3 failed; M28 (delete `ticket += 1`): 1 failed | pass |
| M3 mappings | `...outcomes.test.ts`: timeout -> `JOB_STALLED`, signal -> `FFMPEG_CRASHED`, exit -> `FFMPEG_EXIT_NONZERO` (no stderr/path in reply or log), ENOENT and throwing `binPath` -> `FFMPEG_NOT_FOUND`, deleted -> `missing`, chmod 000 -> `unreadable`, audio -> `not-video` | M29 (timeout code), 3 mapping mutants: each 1-2 failed | 8/8 |
| S-01 | `test_stillFrame_concurrent_requests_spawn_at_most_one_ffmpeg` (5 renders in one tick, live pids sampled; max live 1, `runs()` 1) | M3/S01 (delete `:104`): 3 failed (any shim left alive is killed by `killLeftovers(tag)`; none remained after the run) | pass (3 repeated runs) |
| S-02 | `test_stillFrame_request_after_cancelAll_does_not_spawn` | old code RED: `expected { ok: true, ... } to match object { ok: false, ... }` (`logs/svc-red2.log`); mutant (delete latch): red | pass |
| M4 | `test_frameRenderer_capture_whose_picture_is_missing_after_ensure_throws_preview_still_failed` (stub cache loses 2 of 3), `test_frameRenderer_overlapping_captures_with_more_pictures_than_the_cache_hold_keep_every_layer` (cap 2, 3 layers, slow overlay pass) | old code RED both: `expected 'captured' to be 'PREVIEW_STILL_FAILED'`; `expected [ Array(2) ] to deeply equal [[1920,1920,1920],...]` (`logs/m24-red2.log`); mutants M4-throw and M4-order (old order): red | 130/130 renderer preview |
| M5 | `still-frames-cache.test.ts` (14 tests): size, fingerprint, protect, same-key re-store, dispose, redraw-in-debounce, redraw-in-flight, want-during-ensure, ensure-vs-want | M13 3 failed, M14, M15, M19 3, M20, M22, M26, M27: each red | 14/14 |
| Low 2 | `test_stillFrames_failed_decode_is_not_retried_by_a_redraw_of_the_same_position_but_is_after_play` | mutant (clear `waiting` on failure): red | pass |
| M6 | `test_stillFrame_real_quit_kills_a_still_decode_that_is_running` (shim ffmpeg, still told from jobs by `rawvideo`) | mutant (delete `installCancelOnQuit(app, stills, log)`): `Expected: [] Received: [13750]` (`logs/mut-M6-e2e.log`) | 1 passed, 1.7 s |
| S-03 | `test_ipcSchema_stillFrame_rejects_long_or_relative_originalPath` (1 MB, 4097, relative, NUL; 4096 passes), `test_ipcSchema_media:relinkCheck/ensureDerived/relinkSearch_rejects_a_relative_asset_path` | old code RED: 4 failed (`[true,true,true,true]`); mutant: 4 failed | 182/182 shared |
| Low 5 | `test_fetchStill_reply_of_another_size_than_asked_is_refused_even_when_its_bytes_add_up` (+3 siblings) | old code RED: `expected 'bitmap' to be 'PREVIEW_STILL_BAD_PAYLOAD'` | 4/4 |
| Low 3 | `it.each` titles `..._size_%s_x_%s_...` | n/a (naming) | 4 unique names |
| Low 4 (M10) | `-v error` asserted by index in the decode test | M10: 1 failed | pass |
| Low 6 | `still-frame.spec.ts` helper throws when `stillErrors` is not a number | mutant (engine stops setting it): both specs fail with "reports no stillErrors" (`logs/mut-vacuous-e2e.log`) | 2 passed |
| Low 7 | log meta `{assetId, sourceUs}` asserted for timeout, signal, exit, spawn-error, start failure | L7 mutants (2): red; old code RED: `expected { exitCode: 1 } to match { assetId..., sourceUs... }` | pass |
| Low 1 | gl-compositor 203 -> 177 lines | refactor, existing `gl-compositor.test.ts` unchanged and green (148 preview tests) | pass |

26 unit mutants + 2 e2e mutants: all 28 red (`mut-run1.txt`). The one reviewer mutant I cannot re-apply as "old code" is NFR3 itself (no old file), M1 only guards `-t`.

### Chưa kiểm chứng
- Whether an IPC invoke can really reach main after `will-quit` (S-02 precondition, auditor also unsure); the latch is cheap insurance, not a confirmed bug.
- M5 mutants on `:42-51` "evict" variants other than protect (closing on eviction was already red in round 0).
- Real-device items unchanged from the first report: colour shift proxy -> still, M1 8 GB numbers, golden (step 11).
- `npm run perf:locked` not re-run (no change on the playback path; `gl-upload` split touches the draw loop, covered by 148 unit tests and the preview e2e, not by the fps perf spec).

### Còn lại
- `docs/API_CONTRACT.md`: S-03 tightens what `media:stillFrame`, `relinkCheck`, `relinkSearch`, `ensureDerived` accept (asset `originalPath` absolute, <= 4096) but I did not add a Changelog row or bump `IPC_CONTRACT_VERSION` (a stricter validation, no shape change). The docs-manager should decide.
- `PreviewDebugInfo.stillErrors` still optional (`engine-debug.ts`, outside OWNED); the e2e no longer hides a missing field.
- `want([r, r])` with the same picture twice (two layers, same source frame, same size) decodes it twice; the second replaces the first (closed, pinned by a test). Harmless; a one-line dedupe would save a decode.
- Review item "Medium 5, bitmap close at `:141`" is covered by the dispose test.

### Open questions
1. Should the S-03 tightening get an `API_CONTRACT.md` Changelog row (no version bump)? Khuyến nghị: yes, one row, so a reader knows relative or over-long asset paths are now refused on the wire. Hệ quả nếu chọn sai: a later dev who sends a relative path in a test gets `VALIDATION_ERROR` with no doc to explain it. Độ tin cậy: cao.
2. Dedupe equal pictures inside one `want`/`ensure` (same asset, source time, size)? Khuyến nghị: yes in a later phase touching `still-frames.ts`; it needs one test (fetch called once). Hệ quả nếu chọn sai: one wasted 4K decode (up to 0.13 s) when two tracks show the same source frame. Độ tin cậy: trung bình.
3. Keep the `closed` latch even if `will-quit` can never be followed by an invoke? Khuyến nghị: keep (3 lines, tested). Hệ quả nếu chọn sai: none functional; removing it re-opens S-02 if the precondition is ever real. Độ tin cậy: trung bình.

## Fix round 2 (2026-11-26, owner decision B + reviewer Low 1/3/4)

Scratch: `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/6c661fcb-553b-43b3-8a57-7474f4d37557/scratchpad/r2/` (`w/` = copy of src, tests, docs and configs with node_modules symlinked; logs `n4.log`, `n10.log`, `n11.log`, `n11b.log`, `base.log`). No git state change, no `rm`, no process killed.

### Đã thay đổi
- `src/shared/ipc-schemas.ts` (113 lines): `asset` is the plain `projectDefRef('MediaAsset')` again; new `stillAsset` (`allOf` with `originalPath: absPath`) is used by `media:stillFrame` only. `media:relinkCheck`, `media:relinkSearch`, `media:ensureDerived` are back to the plain asset. Other `absPath` uses untouched. Comment above explains the scope.
- `tests/unit/shared/ipc-contract.test.ts` (170): stillFrame test renamed `test_ipcSchema_stillFrame_rejects_relative_or_overlong_originalPath` (body unchanged); the `it.each` over the 3 channels now asserts `{ ok: true }` for a relative `originalPath` (one good plus one bad asset on the array channels): `test_ipcSchema_%s_accepts_relative_originalPath_for_relink_and_derived`.
- `tests/unit/renderer/preview/frame-renderer-capture.test.ts` (74): new `test_frameRenderer_capture_draws_in_the_same_task_as_the_missing_still_check`.
- `tests/unit/renderer/preview/still-frames-cache.test.ts` (214 -> 96) split into `still-frames-cache.test.ts` (identity + eviction/release, 6 tests), `still-frames-scheduling.test.ts` (96; redraw, ensure, failed decode, 5 tests) and `still-frames-harness.ts` (33; shared `S`, `asset`, `req`, `setup`). Test bodies moved verbatim, titles unchanged, `beforeEach/afterEach` fake timers kept in both files.
- `tests/unit/renderer/preview/gl-compositor-upload.test.ts` (new, 68): 3 tests (throwing upload counted and layer skipped; control with a working upload; overlay premultiplied, video layer not).
- Production code of `frame-renderer.ts` and `gl-compositor.ts`: not changed (the new tests pin existing behaviour).

### Đã kiểm chứng
| Command | rc | Result |
|---|---|---|
| `npm run typecheck` | 0 | clean |
| `npm run lint` | 0 | clean |
| `npm run test:unit` | 0 | 147 files, 1231 passed, 0 failed (was 145 / 1227: +1 N4 test, +3 compositor tests, +2 files) |

Finding -> test -> RED -> GREEN (RED = failure on the mutant in the scratch copy, or on the repo before the schema edit):

| Finding | Test | RED | GREEN |
|---|---|---|---|
| Owner decision B | `test_ipcSchema_media:relinkCheck/ensureDerived/relinkSearch_accepts_relative_originalPath_for_relink_and_derived` | repo before the schema edit: 3 failed, `Tests 3 failed \| 10 passed (13)` | 13/13 |
| Owner decision B | `test_ipcSchema_stillFrame_rejects_relative_or_overlong_originalPath` | stays red-capable: it fails if `stillAsset` is dropped (was red in round 1 on old code); still passes after the narrowing, so stillFrame keeps the strict rule | pass |
| Low 1 (N4) | `test_frameRenderer_capture_draws_in_the_same_task_as_the_missing_still_check` | N4 (`await Promise.resolve();` before `gl.renderToDataUrl`): `expected [] to deeply equal [ 1920 ]` (`n4.log`) | 4/4 in the file |
| Low 3 (N11) | `test_glCompositor_upload_that_throws_is_counted_and_skips_the_layer` | N11 (comment out `onError()` in `gl-upload.ts`): failed; also with `countError` body replaced by `void 0` in `gl-compositor.ts` (n11b): failed | 3/3 |
| Low 3 (N10) | `test_glCompositor_overlay_bitmap_is_uploaded_premultiplied_and_a_video_layer_is_not` | N10 (`premultiply` replaced by `false`): failed | pass |
| Low 4 | still-frames split | wc -l: 96 / 96 / 33, all under 200; 21 tests across the 3 still-frames test files pass | pass |

Baseline in the scratch copy before the mutants: 19/19 green on the 3 files run; each mutant gave exactly 1 failed, 18 passed.
How the N4 test works: the stub cache's `ensure` returns a resolved promise and queues the eviction two microtask hops later, i.e. right after the capture's own continuation. Check and draw in one task see the picture; a yield between them draws without the layer.

Ownership: only files named above were written; `docs/**`, `src/main/**`, `project-schema-defs.ts`, `PROJECT_STATUS.md` untouched by me.

### Chưa kiểm chứng
- Not run (as instructed): integration, e2e, perf, `gate:release`; tester runs the full suite next. `media:ensureDerived`/relink behaviour with a bad stored path is verified at schema level only, not through the renderer flows.
- Mutant "premultiply always true" was not run (the `[false]` assertion after the layer render covers it by reading, not by a run).
- N4 test depends on microtask counts (native promise from `ensure`, V8 `await` = 1 tick). If the renderer awaits a non-native thenable the test may need its hop count adjusted.

### Còn lại
- `docs/API_CONTRACT.md`: docs-manager row must say that only `media:stillFrame` refuses relative or over-long `originalPath`; the three relink/derived channels accept what the project schema accepts. `IPC_CONTRACT_VERSION` unchanged.
- Low 2 (overlay bitmaps held across `ensure`) still belongs in P10's brief; no change now.
- Low 5 (`want([r, r])` decodes twice) unchanged.
- Cross-check for the security-auditor: the 3 cold channels again accept an unbounded `originalPath` string; main's path guard refuses it later.

### Open questions
1. Is the microtask-count coupling of the N4 test acceptable? Khuyến nghị: yes, it is one test with a comment, and it fails loudly (not silently) if the hop count shifts. Hệ quả nếu chọn sai: a future refactor of `ensure` (e.g. thenable) could make the test pass vacuously; the mutant check in P10 would reveal it. Độ tin cậy: trung bình.
2. Should the relink/derived channels get a length cap (not an absolute-path rule) as hardening? Khuyến nghị: no, owner decision B stands; main refuses the path anyway. Hệ quả nếu chọn sai: a very long string reaches the handler on a cold channel (Low in the audit). Độ tin cậy: trung bình.
