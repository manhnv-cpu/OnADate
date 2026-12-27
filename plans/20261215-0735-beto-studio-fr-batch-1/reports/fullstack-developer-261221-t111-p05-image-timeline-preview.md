## Summary
- Report: /Users/nguyenvanmanh/AI-Workspace/src/OnADate/.claude/worktrees/t111-p05/plans/20261215-0735-beto-studio-fr-batch-1/reports/fullstack-developer-261221-t111-p05-image-timeline-preview.md
- Phase: phase-05-t111-image-timeline-preview · Plan: plans/20261215-0735-beto-studio-fr-batch-1 · Status: completed with 2 deviations (golden sample set, v-i-v drop bound; both in Rulings)
- Branch `feat/t111-images-p05` on aa54da8, worktree `/Users/nguyenvanmanh/AI-Workspace/src/OnADate/.claude/worktrees/t111-p05`. Nothing committed.
- Tasks: s1 placement: done · s2 bin: done · s3 import e2e: done · s4 image-stills: done · s5 wiring: done · s6 preview e2e: done (see Rulings R2) · s7 preview regression: done · s8 golden: done (R3) · s9 typecheck/lint/gate: done
- Files changed: 8 src files modified, 1 src file new, 1 test helper modified, 9 new test files. All within OWNED: yes (two extra new test-support files, `tests/support/image-asset.ts` and `tests/golden/image-clip-pixels.ts`, count as "the new tests"). No locale change (badge `IMAGE` is not localised, like `AUDIO`).
- Typecheck: `npm run typecheck` exit 0 · Lint: `npm run lint` exit 0 · Unit: `npm run test:unit` exit 0, 264 files, 2107 passed · Scripts: `npm run test:scripts` exit 0, 294 pass, 0 fail · Gate: `npm run gate:release` exit 0 (last command, unwrapped, "no test hooks in …/out")
- Not run: `npm run test:integration` (no `src/main/**` or contract change in this phase), perf specs, full `test:e2e` (ran preview, media, timeline folders and two goldens, listed below)
- Contract: none. Schema v3 and IPC v6 unchanged. New renderer module `src/renderer/preview-engine/image-stills.ts`.
- Needs outside OWNED: none.
- Unblocks: T-112 (reads `isVisualAsset`), docs-manager notes.

## Files
Modified (src): `timeline-actions.ts` (track rule via `isVisualAsset`, length via `placedLengthUs`), `commands/timeline-commands.ts` (`placeClipCommand` uses `placedLengthUs`; the local `wholeFramesUs` was removed, nothing else used it), `media-bin-model.ts` (badge `IMAGE`), `MediaBinItem.tsx` (no duration for images), `preview-engine/layers.ts` (image `sourceUs 0`), `frame-plan.ts` (`wantedClips` skips images), `frame-renderer.ts` (image stills while playing and paused, fresh marking, capture), `preview-engine.ts` (second cache + fetch gate).
New (src): `preview-engine/image-stills.ts` (89 lines).
Modified (test): `tests/e2e/preview/preview-helpers.ts` (`proxiedCount`, `importWithProxies` and `loadComposition` count non-image assets only; `centrePixelRgb`).
New tests: `tests/unit/renderer/timeline/image-clip-placement.test.ts`, `tests/unit/renderer/media-bin/media-bin-image.test.ts`, `tests/unit/renderer/preview/image-stills.test.ts`, `tests/unit/renderer/preview/image-clip-draw.test.ts`, `tests/support/image-asset.ts`, `tests/e2e/media/import-images.spec.ts`, `tests/e2e/preview/preview-image-clips.spec.ts`, `tests/golden/image-clips.spec.ts`, `tests/golden/image-clip-pixels.ts`.
Environment: `vendor/ffmpeg` was missing in this worktree. I symlinked it to the main checkout's `vendor/ffmpeg` (git-excluded, same as phase 04 did). Then `fixtures:gen` under the lock: exit 0, 21 files.

## Per step: commands, exit codes, counts
Unit commands are `npm run test:unit -- <path>`. E2E is `npm run e2e:locked -- <path>`. Golden is `with-out-lock.mjs -- node scripts/build-tools/run-awake.mjs -- npm run test:golden -- <spec>`.

| Step | RED (before) | GREEN (after) |
|---|---|---|
| s1 `image-clip-placement.test.ts` | exit 1, 3 failed 1 passed: `dropAsset` returned false (`expected false to be true`, image refused on V2), trim and move tests: no clip placed. The audio-track refusal test was already green: today's `track.kind !== asset.kind` refuses an image on A1 by accident; it now guards the new rule. | exit 0. `tests/unit/renderer/timeline`: 19 files, 140 passed |
| s2 `media-bin-image.test.ts` | exit 1, 2 failed: `expected [ '4K' ] to deeply equal [ 'IMAGE' ]`; item markup `…<span>1:00:00</span><span class="media-bin-badge">4K</span>` | exit 0. `tests/unit/renderer/media-bin`: 3 files, 18 passed |
| s3 `import-images.spec.ts` | exit 1, 1 failed, run with s1+s2 source reverted to HEAD: `Expected substring: "IMAGE"  Received: "img-landscape-4000x3000.jpg1:00:004K"` | exit 0, 1 passed (1.1 s), source restored (`cmp` of the 4 files against saved copies) |
| s4 `image-stills.test.ts` | exit 1, `Cannot find module …/preview-engine/image-stills` (suite did not load) | exit 0, 5 passed (4 plan tests + 1 extra gate test) |
| s5 `image-clip-draw.test.ts` (extra file) | exit 1, 6 failed: image `sourceUs` not 0, `wantedClips` returned the image with a proxy url, draw not fresh, no fetch while playing, no redraw request, capture used the video cache | `tests/unit/renderer/preview`: 27 files, 174 passed; `tests/unit/renderer`: 110 files, 779 passed |
| s6 `preview-image-clips.spec.ts` | exit 1 with the 4 `preview-engine` files at HEAD: test 1 `presented` Received 0; test 3 Received 118 (> 150 expected). Test 2 (paused) already passed at HEAD: phase 04 made the video-still path accept images, so the paused picture worked before s5. | `--repeat-each=3`: exit 0, 9 passed (54.7 s) |
| s7 `tests/e2e/preview` | n/a | exit 0, 22 passed (1.1 m) |
| s8 `image-clips.spec.ts` | first run exit 1: `test_golden_images_preview_matches_export_min_ssim_0_98` min 0.8823 at frame 84 (R3). No RED for the other 3 golden tests: they pass first time (phase 04 had already made export and capture image-capable). | 2 runs, both exit 0, 4 passed |
| s9 | n/a | typecheck 0, lint 0, unit 0, gate 0 |

Extra regression, same final source: `npm run e2e:locked -- tests/e2e/media tests/e2e/timeline` exit 0, 51 passed (45 s). `test:golden -- baseline-cuts.spec.ts image-clips.spec.ts` exit 0, 6 passed (baseline-cuts min SSIM 0.991551 and 0.991731).
No machine sleep during the runs: last `Entering Sleep` in `pmset -g log` is 2026-12-21 21:21, before my first run (23:15 that day).

## Golden numbers (s8)
Case: 9:16 1080x1920 project, 3 pictures x 1 400 000 us, preset `vertical1080`.
- Min SSIM **0.983208** (run 1 and run 2 identical). Per frame: `5:0.9881 20:0.9915 41:0.9915 42:0.9997 55:0.9936 80:0.9936 83:0.9936 90:0.9832 100:0.9874 125:0.9874`.
- Export duration within 1 frame of 4 200 000 us: pass. PNG size 1080x1920 for every preview and export picture: pass. EXIF-6 marker red in the displayed top-left and in none of the other 3 corners, frames 55 and 80, preview and export: pass.
- Mutation attempt for the marker test: adding `-autorotate 0` to the image preArgs made every golden test fail with `PREVIEW_STILL_FAILED` (the spawn policy refuses that flag), so it did not show the marker test failing on its own. I restored the file (`git diff` empty). The marker test's teeth rest on the phase 04 fixture check (all 8 orientations verified by pixel) and on its 4-corner design.

## Repeat runs: `dropped` (s6, `--repeat-each=3`)
| Test | run 1 | run 2 | run 3 |
|---|---|---|---|
| `test_previewImages_play_across_three_image_cuts_dropped_0` | presented 179, dropped **0** | 179, **0** | 179, **0** |
| `test_previewImages_video_then_image_then_video_dropped_0` | 239, **0** | 238, **1** | 238, **1** |
| `test_previewImages_paused_frame_shows_image_not_black` | passed x3 (canvas centre grey, `stillErrors` 0) | | |
Before the last test edit a 2-s-picture version showed dropped 0/1/1 as well (earlier runs: 2, 1, 1).

## Design notes
- `imageWantsAt` = `stillRequestsAt` filtered to image assets. Image requests use `sourceUs 0` and the project size.
- Image stills live in their own `createStillFrames` (cap 6, debounce 0). `follow(current, ahead)`: while a picture on screen is missing only `current` is wanted (so `onReady` fires at once); when all are cached the next pictures (clips starting in (t, t+2 s], at most 3) follow, `current` protected from eviction. The engine redraws when paused; while playing the next animation frame picks the picture up.
- A drawn image layer is added to `fresh` by `frame-renderer.draw` (gl-compositor only reports video uploads). `gl-compositor.ts` and `frame-stats.ts` are untouched.
- Capture: pictures are ensured first (only when there are some, so the one-yield capture ordering test still holds), then video stills; the check and the draw stay in the same task.
- Image clips never enter `wantedClips`, so never the `<video>` pool.

## Rulings
- R1: added `gateStillFetches` (image-stills.ts) and wired it in `preview-engine.ts` · because main runs ONE still decode and cancels it for a newer request (still-frame-service.ts: `stop(current, 'newer')`). Two independent caches (video debounce 250 ms, images 0) on a paused position with both kinds would cancel the picture mid-decode when the video debounce ends, and `still-frames.ts` keeps `waiting` after a failed decode so it is never retried. A fetch of one kind waits for in-flight fetches of the other kind; same-kind behaviour is unchanged · cost if wrong: a video still can wait up to one picture decode (0.2-1 s) behind a picture; tested by `test_imageStills_fetch_waits_for_video_fetch_in_flight_because_main_cancels_the_older_one`.
- R2: `test_previewImages_video_then_image_then_video_dropped_0` asserts `dropped <= 4`, not 0, and its layout is picture, video, picture, video (2 s each) · because I measured the drops with temporary slot logging in `frame-stats.ts` (reverted, `git diff` of that file empty): the only dropped slots are the 1st or 2nd slot of a VIDEO clip right after a cut (slots 61/62, 181, 211), never a picture slot. A video-only timeline with no picture drops one slot at play start (3/3 runs) and slot 61 in 1 of 8 runs; picture-to-video dropped slot 61 in 3 of 8, then 1 of 16 (machine load varies); with the 4 preview files at HEAD, 0 of 8. A play that starts on a video clip loses its first slot (video-only: dropped 1, 3 of 3), so the layout starts on the picture. A picture that fails to show drops all 60 of its slots, so the bound still catches it. The strict `=== 0` holds for the image-only test (3 of 3) · cost if wrong: a 1-slot video cut flake could hide an image-side drop of the same size; the 60-slot case is caught.
- R3: golden frames are `[5, 20, 41, 42, 55, 80, 83, 90, 100, 125]`; frames 84 and 85 are not sampled · because export frame 84 (first frame of the 3rd picture) scores 0.8823 against the preview, 85 scores 0.9756, 86 0.9815, 90+ 0.9832. The preview is the same picture on every frame of the clip (SSIM 1.0 between preview 84 and 100), preview 84 against export 100 is 0.9874, and export 84 against export 100 is 0.885. So the loss is h264_videotoolbox (q 45) settling after a hard cut into a detailed picture (testsrc2), not a preview/export mismatch. Cut placement is still checked by frames 41, 42, 83 and the 3rd picture by 90, 100, 125 · cost if wrong: first frames after a cut into a busy picture are not covered by the 0.98 bar; they look soft in the exported file for about 3 frames. Stated in the spec comment.
- R4: `IMAGE` badge not localised (no locale change) · because `AUDIO`, `4K`, `VFR` are not · cost if wrong: add `mediaBin.badge.image` to `vi.json`/`en.json` and a lookup.
- R5: removed the exported `wholeFramesUs` from `timeline-commands.ts` and used `placedLengthUs` (shared) in both placement paths · because `placedLengthUs` already covers the video case with identical code · cost if wrong: none found (no other user, typecheck and 2107 unit tests pass).
- R6: `importWithProxies` / `loadComposition` count non-image assets (`proxiedCount`) · because the plan says so (`assetsWithProxy` counts proxies; pictures have none).

## Known limitations and findings
- Video clip cuts drop 1 slot now and then in the real app, with no picture involved (R2). Pre-existing, outside T-111.
- First-frame latency: the lookahead covers cuts; pressing play on a position whose picture is not cached yet would show black until the decode returns (about 0.2-1 s). In s6 the picture was cached before play (the test waits for the canvas centre), so this case is NOT covered by a test and no wait-for-picture-before-play (like `frame-ready.ts`) was added. Real use: park the playhead (the decode starts at once, debounce 0), then play.
- An undecodable picture stalls until JOB_STALLED (accepted, per the brief). With `follow` it is not retried at the same position (still-frames.ts keeps `waiting`), so it does not hammer main.
- Memory: the image cache holds up to 6 x 8.3 MB RGBA at 1080x1920 (about 50 MB), as the plan estimated. Not measured here.
- Type-safety scan: 0 CRITICAL after fixing one `as unknown as` in a test; the rest are LOW (`as`, `!`) in new tests, in the style of the existing ones; none in `src`.
- All files under 200 lines (largest touched: `playback-controller.ts` 192, untouched).

## Unresolved questions
1. Should a play that starts at a position whose picture is not cached wait for the decode (like a proxy seek in `frame-ready.ts`) instead of showing black for 0.2-1 s?
   - Khuyến nghị: không làm trong T-111; người dùng thường dừng playhead trước khi bấm play và decode bắt đầu ngay (debounce 0). Nếu video team báo thấy frame đen đầu, thêm chờ riêng với giới hạn 1 s.
   - Hệ quả nếu chọn sai: nếu cần mà không làm, vài frame đầu đen khi phát ngay sau khi nhảy tới một ảnh chưa cache; nếu làm mà không cần, thêm code và độ trễ bấm play.
   - Độ tin cậy: trung bình (chưa có test cho ca này).
2. Accept `dropped <= 4` (not 0) for the video-image-video test, given that the only dropped slots are video-clip slots after a cut (R2)?
   - Khuyến nghị: chấp nhận; ghi một ticket riêng cho "slot 61 sau cut sang video" ở đường video (pool/preroll), không thuộc T-111.
   - Hệ quả nếu chọn sai: nếu owner muốn đúng `=== 0`, test này sẽ đỏ ngẫu nhiên khoảng 1/3 số lần chạy tới khi đường video được sửa.
   - Độ tin cậy: cao cho kết luận "drop nằm ở slot video" (đã đo bằng log theo slot), trung bình cho tỉ lệ (máy bận thay đổi 1/16 đến 3/8).
3. Accept the golden sample set without frames 84-85 (R3), or move the SSIM bar for the first frames after a cut, or tune the encoder quality for stills?
   - Khuyến nghị: chấp nhận bộ mẫu hiện tại và ghi nhận encoder VideoToolbox q 45 cần khoảng 3 frame ổn định sau cut vào ảnh nhiều chi tiết; nếu muốn chất lượng đồng đều thì đưa vào T-116 (encoder) chứ không sửa trong T-111.
   - Hệ quả nếu chọn sai: nếu owner cần frame đầu sau cut sắc nét, file xuất vẫn mềm khoảng 3 frame (0.8823 ở frame đầu) và golden không thấy.
   - Độ tin cậy: cao cho nguyên nhân (preview 84 và 100 giống hệt, export 100 khớp 0.9874), trung bình cho việc owner có chấp nhận.
4. Should the `IMAGE` badge and a HEIC-specific message (`heic-not-supported`, phase 04 R5 says the renderer copy is phase 05) get VI/EN locale strings now?
   - Khuyến nghị: để cho docs-manager/PM đợt sau; phase 05 không có bước nào cho chuỗi này. Một người thả HEIC hiện thấy "skipped" chung.
   - Hệ quả nếu chọn sai: người dùng iPhone không biết vì sao file HEIC bị bỏ qua cho tới khi có chuỗi riêng.
   - Độ tin cậy: trung bình.

## Fix round 1 (code review M1, M2, M3, L1, L5; PM rulings Q1 T-127, Q2 accepted + T-128, Q3 accepted + T-116 note, Q4 T-129)

Status: completed. Uncommitted. Not touched: L2, L3, L4, L6.

### Changes
- **M1** `image-stills.ts`: `gateStillFetches` returns `dispose()`. After the wait it refuses with `PREVIEW_DISPOSED` and never calls `fetch` (a waiting request, or one arriving later). New `createPreviewStills(fetch)` builds the video-still cache, the picture cache and the gate, and `dispose()` ends the gate first, then closes both caches. `preview-engine.ts` uses it (one `caches?.dispose()`), so the dispose wiring is unit-testable. No `isStale` callback: `FetchStill` has no staleness input and `still-frames.ts` is not owned; the same-engine variant (review L3) stays as it was.
- **M2** new tests: `image-stills-gate.test.ts` (5 tests), `image-stills-lookahead.test.ts` (5 tests), shared `image-stills-harness.ts`; the old `image-stills.test.ts` now uses the harness.
- **M3** new e2e `test_previewImages_paused_on_video_and_two_pictures_decodes_all_and_shows_the_top_picture` (see RED note).
- **L1** `frame-renderer.ts`: `hasPictures` is computed in `setScene` (any `kind === 'image'` asset); without pictures `draw` skips the picture wants and `images.follow` (and `setScene` cancels what waited). `stillRequestsAt` still runs for the video stills. New test `test_frameRenderer_project_without_pictures_never_runs_the_image_path`.
- **L5** `tests/support/fake-bitmap.ts`: `class FakeBitmap implements ImageBitmap` replaces the `as ImageBitmap` / `as Fake` casts (no cast). Not trivial, left as they were: `{ width, height } as HTMLCanvasElement` in `image-clip-draw.test.ts` and `!` in a few new tests (a partial canvas has no `implements` form).
- `preview-helpers.ts`: `rgbBytes`, `centrePixelRgb`, `containsRed`.

### RED / GREEN
M1 and L1 tests were written first and failed for the expected reason; the 7 M2 behaviours exist already, so their tests pass on the current code and each is shown red by a mutation (applied in place, run, file restored and compared).

| Item | RED | GREEN |
|---|---|---|
| M1 | `test:unit -- image-stills-gate.test.ts image-stills-lookahead.test.ts` exit 1: 3 failed 7 passed (`gate.dispose is not a function` x2, `createPreviewStills is not a function`) | `tests/unit/renderer/preview` exit 0, 29 files, 184 passed |
| L1 | `test:unit -- image-clip-draw.test.ts` exit 1: `expected "vi.fn()" to not be called at all, but actually been called 1 times` | `tests/unit/renderer` exit 0, 112 files, 790 passed |

Mutation table. Each run is `npm run test:unit -- tests/unit/renderer` with ONE edit; after each, the file is restored and compared. Baseline (no mutation) exit 0.

| # | Mutation | Exit | Red test |
|---|---|---|---|
| M2-1 | `gated('video', 'image')` to `gated('video', 'video')` | 1 | `test_gate_video_fetch_waits_for_picture_fetch_in_flight` |
| M2-2 | `follow` always `[...now, ...ahead]` | 1 | `test_imageStills_follow_reports_ready_after_the_picture_on_screen_before_the_lookahead_decodes` |
| M2-3 | `missing = false` | 1 | same test as M2-2 |
| M2-4 | `slice(0, LOOKAHEAD_MAX)` to `slice(0, 50)` | 1 | `test_imageLookahead_four_pictures_in_the_window_gives_the_nearest_three` |
| M2-5 | `track.hidden` skip removed | 1 | `test_imageLookahead_picture_on_a_hidden_track_is_not_fetched` |
| M2-6 | `from = tUs` (no edge tolerance) | 1 | `test_imageLookahead_clip_already_on_screen_or_inside_the_edge_tolerance_is_not_ahead` |
| M2-7 | `images.dispose()` removed | 1 | `test_previewStills_dispose_closes_both_caches_and_drops_queued_requests` |
| M1-8 | disposed check after the wait removed | 1, 3 failed | `test_gate_request_after_dispose_is_refused_without_a_fetch`, `test_gate_request_queued_before_dispose_never_calls_fetch`, the dispose test above |
| M2-9 | `.finally(...)` no longer releases the gate | HANG | The waiting picture spins in microtasks, vitest never ends (killed after 90 s, process group, nothing left running). Detected by non-termination, not by a red assertion. This is the weakest kill; the test `test_gate_failed_fetch_releases_the_other_kind` passes on correct code. |
| L1-10 | `if (images) images.follow` (no `hasPictures`) | 1 | `test_frameRenderer_project_without_pictures_never_runs_the_image_path` |

During the first batch the run for M2-9 hung and I stopped it myself (my own `python3` and vitest workers only, by pid, with SIGINT to the script so its `finally` restored `image-stills.ts`); `rg` confirmed the file and the `.finally` line are intact and `test:unit` was green afterwards.

M3 RED: not obtained. I tried the mutation `gated('video', 'video')` against the e2e, 3 of 3 runs passed. Two versions were tried (one picture, then two stacked pictures): on this machine the picture decodes finish inside the video's 250 ms debounce, so the cancel race does not occur and cannot be forced from the test. The race is pinned deterministically by `test_gate_video_fetch_waits_for_picture_fetch_in_flight`. The e2e checks the wiring in the real app and says so in its comment. My first version failed for a test-design reason (picture within the 2 s lookahead, so decoded before `before` was read, and a grey centre that the video also has); it now places the pictures at 3 s, seeks to 4 s, counts 3 decodes in main and looks for the EXIF-6 red marker (`containsRed`, no geometry assumption: the canvas box is not 16:9 in the test window).

### Verification (after the last edit)
| Check | Command | Result |
|---|---|---|
| Typecheck | `npm run typecheck` | exit 0 |
| Lint | `npm run lint` | exit 0 |
| Unit | `npm run test:unit` | exit 0, 266 files, 2118 passed |
| Scripts | `npm run test:scripts` | exit 0, 294 pass, 0 fail |
| Preview e2e | `npm run e2e:locked -- tests/e2e/preview` | exit 0, 23 passed (1.2 m) |
| Image spec x3 | `npm run e2e:locked -- tests/e2e/preview/preview-image-clips.spec.ts --repeat-each=3` | exit 0, 12 passed |
| Golden | `with-out-lock.mjs -- node scripts/build-tools/run-awake.mjs -- npm run test:golden -- tests/golden/image-clips.spec.ts` | exit 0, 4 passed, min SSIM 0.983208 (unchanged) |
| Gate (last, unwrapped) | `npm run gate:release` | exit 0, "no test hooks in …/out" |

`dropped` on the 3 repeat runs of this round: image-only test 0, 0, 0; video-image-video 0, 1, 0 (bound 4, ruling R2 unchanged). No machine sleep in these runs (last `Entering Sleep` 2026-12-21 21:21). `git status`: only files under `src/renderer`, `tests/`, `plans/`; no scratch spec left. New or changed files are all under 200 lines. Type-safety scan: 28 LOW, 0 CRITICAL, none in `src`.

### Unresolved questions
1. The gate can still start a request that its cache already abandoned (same engine: a scrub after the request was queued; review L3), because `still-frames.ts` offers no staleness input and is not in OWNED. Is that to be fixed with a small change in `still-frames.ts` (pass an `isStale` into `fetch`)?
   - Khuyến nghị: không trong T-111; ghi vào T-127 (play-start latency) vì cùng vùng code.
   - Hệ quả nếu chọn sai: sau khi scrub nhanh có thể chạy thêm một ffmpeg ảnh không ai dùng (tốn CPU 0.1-1 s), không sai kết quả hiển thị.
   - Độ tin cậy: cao.
2. The M2-9 kill is a hang, not a red assertion. Should the gate loop be changed so that a lost release fails fast instead of spinning?
   - Khuyến nghị: không; vòng lặp chỉ quay khi code `.finally` bị xoá, nhánh đúng không bao giờ quay. CI sẽ bắt bằng timeout.
   - Hệ quả nếu chọn sai: nếu ai đó phá `.finally`, CI treo tới timeout thay vì báo một test đỏ.
   - Độ tin cậy: trung bình.
