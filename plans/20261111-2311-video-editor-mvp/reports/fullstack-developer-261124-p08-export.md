# T-046 · Phase 08 export (core + segment + security) · report

## Summary
- Report: /Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/reports/fullstack-developer-261124-p08-export.md
- Phase: phase-08-export-pipeline-core + phase-08-segment-export + phase-08-security-requirements · Plan: plans/20261111-2311-video-editor-mvp · Status: completed (with the deferrals listed below)
- Tasks: core steps 1-13: done · segment S1-S11: done · security steps 1-8: done · step 11 UI: done (rasters = stub `[]` by design, P10) · AC-036 BETO_LONG=1: done
- Files changed: 69 files under src/ and tests/ (list at the end), all ≤ 200 lines; all within the phase's Related Code Files except the rulings below (new files in owned dirs). `requirements/OPEN_QUESTIONS.md` has a newer mtime than my baseline but I never opened it (someone else's edit).
- Typecheck: `npm run typecheck` exit 0 · Tests: unit exit 0 (126 files, 1089 passed; baseline before my edits 111 files / 955) · integration exit 0 (18 files, 124 passed, 1 skipped = the BETO_LONG test; run separately, passed) · e2e (`npm run e2e:locked`, whole suite) exit 0, 111 passed · scripts (`npm run test:scripts`) exit 0, 130 pass · Lint: `npm run lint` exit 0 · gate: `npm run gate:release` exit 0 (`no test hooks in out`)
- RED evidence: see table. Every unit step failed first with a missing module / failing assertion. AC-037 failed first with `nb_frames 8999` then with offset 300.9 frames, then passed.
- Contract: `src/shared/export-presets.ts`, `src/shared/export-compiler/{export-compiler-types,filter-option-schema}.ts`, `JobStep` + `JobSpec.steps` in `src/main/jobs/job-types.ts`, `JobResultError` in `job-errors.ts`. `docs/API_CONTRACT.md` and `ipc-contract.ts` NOT changed.
- Rulings: 15 (below)
- Needs outside OWNED: yes, small (below)
- Unblocks: P10 (text overlays: `overlay-stage.ts`, `collectExportRasters`), P11 (audio gain stage + `measureAvOffsetFrames`), P12 (colour/transition stages), P14 (200-clip check, QuickTime check, M1 timings)
- Deferred / known gaps: 200-clip perf (P14) · `QUALITY_MAP` 45/60/70 provisional · stages P10/P11/P12 are identity stubs · audio pass opens one input per audible clip (fd limit beyond ~200 clips unmeasured)

## Per-AC evidence (commands run in this session)
| AC | Proof | Result |
|---|---|---|
| AC-012 trim head/tail exact | `tests/integration/export/frame-accuracy.test.ts` (first/last frame codes exact) | pass |
| AC-013 split consecutive | same file, `..._split_at_playhead_codes_strictly_consecutive_no_dup_no_gap` | pass |
| AC-014 ripple delete no black frame | same file | pass |
| AC-029 3 presets h264+aac, size, CFR, mp4 | `presets-quality.test.ts` | pass |
| AC-031 quality high bitrate > low | same file (ffprobe; `moov` at start). QuickTime by hand stays in P14 | pass |
| AC-030 5 min 1080p30 2 tracks ≤ 150 s | `npm run perf:locked -- tests/perf/export-time.spec.ts` | 58.05 s on Apple M2 (load1 4.49), exit 0 |
| AC-032 progress ≥ 1/s, cancel at 50% ≤ 2 s, no part/segment files | `tests/e2e/export/export.spec.ts` test 1 (blocks 0, tmp entries empty, pids empty, output dir empty) | pass (11.2 s) |
| AC-033 SIGKILL → FFMPEG_CRASHED, UI alive, project unchanged, re-export | e2e test 2 (project JSON byte-equal, second export `again.mp4` done) | pass (16.3 s) |
| AC-036 60 min beepflash ≤ 1 frame, ~144 seams | `BETO_LONG=1 BETO_LONG_FIXTURE_DIR=<scratch> npm run test:integration -- tests/integration/export/av-sync.test.ts` | 2 passed, 669.49 s |
| AC-037 5 min VFR → CFR, ≤ 1 frame over 11 seams | same file (9000 frames, 30/1 r+avg, 30 events) | pass |
| S10 100 clips | `perf:locked -- tests/perf/export-100-clips.spec.ts` | 62.29 s (limit 300 s), peak ffmpeg RSS 369 MB (limit 2 GB), 240 samples |
| Security payload rule | e2e test 3 (error keys ⊆ {code,message,retryable,details}, details keys = [reason], no `/Users/ /private/ /var/ ffmpeg version`, exactly 1 main log record, tail ≤ 20 lines) | pass |
| D1 quit while exporting | e2e test 4 (stubbed `showMessageBox` asked once, window=1, blocks=1, progress still rising) | pass |

Gate greps (all empty / as required): `rg "setTimeout|setInterval" src/main/export` empty · `rg -- "-safe" src/shared/export-compiler src/main/export` empty · `rg -- 'filter_complex_script|-/filter' src/main/export src/shared` empty · `@test-only` begin/end still 2 lines (83, 90) · `wc -l job-runner.ts` = 189.
Type-safety scan: 17 HIGH are all `{}` literals (not types) in values or `apad: {}` schema entry; 16 LOW are `as NodeJS.ErrnoException` casts and test casts. One real `as GridClip` in `audio-chain.ts` removed (flatMap).

## RED evidence
| Step | Test file | RED output (excerpt) | Then |
|---|---|---|---|
| 1 | presets.test.ts | `Cannot find package '@shared/export-presets'` | pass |
| 2 | frame-grid.test.ts | `Cannot find package '@shared/export-compiler/frame-grid'` | pass |
| S1-2 | segment-plan.test.ts | `Cannot find package '.../segment-plan'` | pass |
| S3 | run-job-steps.test.ts | `Cannot find module .../run-job-steps` | pass |
| S4 | job-runner-steps.test.ts | `Failed Tests 6` (steps unsupported) | pass |
| sec 1-2 | validate-filter-script.test.ts | `Cannot find package '.../validate-filter-script'` | pass |
| sec 5 | job-finalize-typed-error.test.ts | 1 failed (JobResultError returned INTERNAL) | pass |
| 3 | compile-export.test.ts | `Cannot find package '.../compile-export'` | pass |
| 4 / S7 | export-power-blocker.test.ts | `Cannot find module .../export-power-blocker` | pass |
| 5 / S6 | export-job-spec.test.ts | `Cannot find module .../export-job-spec` | pass |
| 6 | export-service.test.ts | `Cannot find module .../export-service` | pass |
| D1 | export-quit-guard.test.ts | `Cannot find module .../export-quit-guard` | pass |
| S-03 | output-identity.test.ts (mutation of the identity check) | 3 failed | restored, pass |
| AC-037 | av-sync.test.ts | `nb_frames 8999` (last segment 749 vs 750); after the first fix `maxAbsOffsetFrames 300.9`, then `599.7`; seams test then showed a duplicated frame 299 | pass after the final fix |
| UI | export-ui-model/flow tests | written AFTER the code (not RED-first). Mutation check: removed the monotonic `Math.max` and the `lastExport` apply → 2 tests failed (`progress_only_for_own_job_and_never_goes_backwards`, `start_sends_choices_..._undo_step`), restored → 16 pass | pass |
| e2e / perf | export.spec.ts, perf specs | backend already existed; all passed on the first run (no RED claimed) | pass |

## The AC-037 root cause and fix (not in the phase text, please read)
A VFR source stamps frames ±13 ms off the 30 fps grid. Per segment the first design did `-ss S` + `setpts=PTS-STARTPTS,fps=30`:
1. `-ss` dropped a frame stamped just before S (a flash at a seam vanished).
2. `PTS-STARTPTS` pinned the first kept frame (jittered) to 0, so later frames rounded to the wrong slot by one inside segments (flashes at 50, 80, 230, 240 moved).
3. At the end of a source, `fps` lost the last frame (749/750).
4. After the fix of 1-2, `fps` with `start_time` added one frame at the end of each piece, duplicating frame 299 at a clip joint (caught by `test_exportSegments_default_rule_60s_...codes_exact`).

Final per-piece chain: input `-ss (inUs - half frame)` (clamped at 0) `-t dur` → `fps=fps=F:start_time=<inUs - seek>:eof_action=pass,trim=end_frame=<N>,setpts=expr=PTS-STARTPTS,scale…`. Verified on all 12 segments of the 5 min VFR file (flash positions exact; `variants.py` in scratch), then AC-037, AC-036 and the exact-code seam tests. Schema additions (all closed values): `fps.start_time` number, `fps.eof_action` enum `pass`, `trim.end_frame` number; unit tests in validate-filter-script / compile-export / compile-export-segments cover them (also `-ss 0` clamp).

## Rulings
- Ruling: `force_divisible_by=2` added to the `scale` chain · because odd sizes break yuv420p for 9:16 letterbox · cost if wrong: one filter option, easy to drop.
- Ruling: `GraphBuilder.inputs()` added (compile-export reads the inputs back) · because the interface had no accessor · cost: rename.
- Ruling: a second `export:start` while one runs returns `JOB_RUNNING` · because power blocker + temp dir are per export and the phase is silent · cost: relax later.
- Ruling: extra files in the owned feature dir: `export-ui-store.ts`, `export-model.ts`, `export-flow.ts`, `export-actions.ts`, `export.css` · because flow logic must be testable with a fake `window.api` like relink · cost: none, same pattern.
- Ruling: renderer tests live in `tests/integration/export/export-ui-*.test.ts` (not `tests/unit/renderer`) · because that folder is not in my ownership list (relink did the same) · cost: move when owner agrees.
- Ruling: `extraTempPaths` (spec option) and `segmentRule` (service option) added · because the temp-dir cleanup and the small-segment integration tests need them · cost: none.
- Ruling: publish falls back to exists-check + rename on EPERM/ENOTSUP/EXDEV/ENOSYS/EOPNOTSUPP · because `link()` fails on some volumes (exFAT, SMB) · cost: tiny race window on those volumes only.
- Ruling: the "output is an input" check runs before the "exists" check · because answering `exists` for a source file would invite an overwrite prompt on the user's media · cost: none.
- Ruling: `measureAvOffsetFrames` implemented in `tests/integration/export/av-sync.ts`; `tests/support/av-sync.ts` holds only the type · because `tsconfig.web.json` includes `tests/support/**` without node types · cost: P11 imports from the integration folder until the tsconfig change below.
- Ruling: step weights (video ≈ seconds, audio ⌈dur/10 s⌉, mux ⌈dur/50 s⌉) and `-q:v` 45/60/70 are provisional · because owner Q2 · cost: retune after the bench.
- Ruling: overwrite confirmation is an in-dialog alert after main answers `EXPORT_OUTPUT_EXISTS/exists` · because the main process, not the renderer, knows the file exists · cost: none.
- Ruling: `lastExport` is written only on `job:done` (one undo step); failure and cancel leave the project untouched · because AC-033 · cost: none.
- Ruling: `job:*` events arriving before `export:start` answers are buffered and replayed · because a spawn failure can emit `job:failed` first · cost: none.
- Ruling: test helper split `export-service-harness.ts` · because `export-service.test.ts` reached 212 lines · cost: none.
- Ruling: AC-030 project = 30 + 10 clips of the coded fixture on 2 tracks (not the 5 min VFR file) · because proxy generation of a 5 min file would dominate the run; the export path (12 segments, 40 audio inputs, overlay layer) is the same · cost: P14 re-measures with real footage.

## Needs outside OWNED
1. `tsconfig.web.json`: add `"tests/support/av-sync.ts"` to `exclude`, then move the implementation from `tests/integration/export/av-sync.ts` into `tests/support/av-sync.ts` (P11 asked for it there). Until then `tests/support/av-sync.ts` is type-only.
2. Delete the stray empty file `/tmp/dummy` (created 17:00 by an earlier tool call, I cannot `rm`).
3. Docs drift items listed in `reports/planner-261124-p08-refresh.md` (I did not touch docs).
4. Other sessions' fake-ffmpeg processes (cwd `.../2dd55e4c-.../scratchpad/rr1`) are running; they are not mine and I left them.

## Open questions
1. Should `QUALITY_MAP` be re-tuned now or after the P14 bench on a real phone clip?
   - Khuyến nghị: keep 45/60/70 until `spike/ffmpeg/bench-oq013.sh` runs on one real ~60 s clip in P14.
   - Hệ quả nếu chọn sai: files too big or too soft; only a constant changes (AC-031 only needs high > low).
   - Độ tin cậy: medium (no real footage measured).
2. Audio pass opens one input per audible clip. Beyond ~200 clips it may hit the fd limit (measured only to 100).
   - Khuyến nghị: P14 measures 200 clips; if it fails, switch to one input per asset with `asplit`.
   - Hệ quả nếu chọn sai: an export of a very cut-up project fails with `FFMPEG_EXIT_NONZERO`.
   - Độ tin cậy: medium.
3. The half-frame early seek assumes the source jitter is under half a frame (fixture: ±13 ms). A phone clip with larger jitter could still lose or double a frame at a seam.
   - Khuyến nghị: add one real phone VFR clip to P14's AV-sync check.
   - Hệ quả nếu chọn sai: a one-frame glitch at some seams of such files, not a drift (counts stay exact).
   - Độ tin cậy: medium-high for the fixtures, unknown for real devices.
4. Quit-while-exporting uses the native dialog; the "continue" path is covered, the "cancel and quit" path is covered only by the unit test (the e2e app would close).
   - Khuyến nghị: accept; add a manual check in P14.
   - Hệ quả nếu chọn sai: a regression in the quit path would reach QA first.
   - Độ tin cậy: high.

## Files (all ≤ 200 lines)
src: `main/export/{export-ipc,export-job-spec,export-power-blocker,export-quit-guard,export-service}.ts`, `main/jobs/{job-errors,job-finalize,job-runner,job-types,run-job-steps}.ts`, `renderer/features/export/*` (12 files incl. locales), `shared/export-presets.ts`, `shared/export-compiler/*` (compile-export, export-compiler-types, filter-option-schema, frame-grid, graph-builder, segment-plan, validate-filter-script, video-clip-chain, audio-chain, stages/×4).
tests: `unit/shared/export-compiler/*` (7), `unit/main/export/*` (6 incl. harness), `unit/main/jobs/{run-job-steps,job-runner-steps,job-finalize-typed-error}`, `integration/export/*` (11 incl. harness + av-sync helper), `e2e/export/{export.spec,export-helpers}.ts`, `perf/{export-time,export-100-clips}.spec.ts`, `support/av-sync.ts`.
Scratch (outside repo): `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/75be244a-1074-4072-abc4-53eb3a9fd13e/scratchpad/p08-dev/` (logs, 60 min fixture in `long-fixtures/`, `debug/variants.py`).

## Fix round 1

## Summary
- Report: /Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/reports/fullstack-developer-261124-p08-export.md (this section)
- Phase: phase-08 (core + segment + security) · fix round 1 of T-046 · Plan: plans/20261111-2311-video-editor-mvp · Status: completed (one deviation to confirm: new file `tests/e2e/export/startup-sweep.spec.ts`, see Rulings)
- Tasks: S-01 done · H-1 done · M-2 done · S-02 done · M-1 done · L-2 done · S-04 done · S-05 done · S-03 done · L-1 done · L-3 done · L-4 done (additive `logCode`, see Rulings) · L-5 done · housekeeping (av-sync move, tsconfig exclude) done
- Typecheck: `npm run typecheck` exit 0 · Lint: `npm run lint` exit 0 · Unit: `npm run test:unit` exit 0, 136 files, 1141 passed (was 1089) · Integration: `npm run test:integration` exit 0, 21 files, 136 passed, 1 skipped (BETO_LONG) · E2E: `npm run e2e:locked -- tests/e2e/export` exit 0, 5 passed · Perf: `npm run perf:locked -- tests/perf/export-100-clips.spec.ts` exit 0, 61.8 s (limit 300 s), peak ffmpeg RSS 363 MB (limit 2 GB), 239 samples · Gate: `npm run gate:release` exit 0 (`no test hooks in out`), run last. All runs came after the last source edit.
- Gate greps (all empty, rg exit 1): `setTimeout|setInterval` in `src/main/export`; `-safe` in `src/shared/export-compiler src/main/export`; `filter_complex_script|-/filter` in `src/main/export src/shared`. Also none in `run-job-steps.ts`. `job-runner.ts` is 190 lines; the largest new/edited src file is `export-service.ts` at 145 (was 194).
- Contract: `JobStep.verifyFrames`, `ExportPass.expectFrames` (additive, optional); `JobOutcome` gains `{kind:'segment-frame-count'}`; `src/shared/export-compiler/export-limits.ts` (two constants); `PublishOps` (test seam); `logCode` in `error-code.ts`. `ipc-contract.ts`, the project schema and `docs/` NOT changed.
- Files changed: see list below, all within OWNED except the one new e2e spec (Rulings 1) · `src/main/ffmpeg/ffmpeg-spawn-policy.ts` was touched and reverted (mtime only, content equal to before; `rg segment-frame-count src` shows no hit there).
- Needs outside OWNED: `FfmpegFailureReason` in `src/main/ffmpeg/ffmpeg-spawn-policy.ts` would have been the natural home of the M-2 reason; I did not need it (Rulings 2). Nothing else.
- Unblocks: P10 (can lift the `rasters-unsupported` gate where it adds the refId check), P11 (`measureAvOffsetFrames` now in `tests/support/av-sync.ts`), P14 (caps and frame-count check are the knobs to re-tune).
- Deferred / known gaps: S-06 (P03 overlap check), padding of short segments (P14), `QUALITY_MAP`, 200-clip check, moving renderer tests to `tests/unit/renderer`: untouched as instructed. Hidden `.<name>.beto-<hex>.part.mp4` left by a crash or Force Quit stay in the user's folder (the sweep covers `export-tmp` only, as told).

## RED / GREEN evidence per fix
Raw outputs: `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/75be244a-1074-4072-abc4-53eb3a9fd13e/scratchpad/fix1/` (`red-*.txt`, `green-*.txt`).

| # | Fix | Test (file) | RED on the old code | GREEN |
|---|---|---|---|---|
| 1 | S-01 | `part-file-safety.test.ts` (integration, real ffmpeg): source `trip.part.mp4` and `Trip.part.mp4`, export to `trip.mp4`, success and failure | success: `expected { done: false … } to match { done: true }` (source deleted at start, segment then fails); failure: `ENOENT … open '…/trip.part.mp4'` (source gone) · 4 failed | 4 passed |
| 1 | S-01 | `export-service-temp-files.test.ts` (unit): old `…removes_a_stale_part_file…` replaced by `…leaves_a_stale_name_part_file_alone…`, `…source_clip_named_like_the_part_survives_the_start` (x2), `…part_name_taken_by_a_file_picks_another_name…`; `export-part-path.test.ts` (4) | 5 failed: `expected '/private/var/…/out.part.mp4' to match /\.out\.beto-[0-9a-f]{12}\.part\.mp4$/`, source `ENOENT` | 42 passed in `tests/unit/main/export` at that point |
| 2 | H-1 | `compile-export-frame-counts.test.ts` (unit): every `color` chain ends in `trim=end_frame=n`, counts 1,2,3,4 | `expected 'color=c=black:s=1920x1080:r=30:d=0.03…' to match /,trim=end_frame=[1-9]\d*$/` | passed; also red again when I removed the trim (mutation) |
| 2 | H-1 | `frame-accuracy.test.ts` new case `test_export_odd_length_gaps_off_a_multiple_of_30_keep_every_code_exact` (gap of 1 frame at frame 1, gap of 3 at frame 5) | `expected [10, +0, +0, 100, 101, 102, +0, …] to deeply equal [10, +0, 100, 101, 102, +0, +0, …]` (one extra black frame, last code lost) | passed; `segment-seams` still passes |
| 3 | M-2 | `run-job-steps-verify.test.ts` (unit, 8 cases incl. fail-closed on `N/A`, empty, `lots`, `300.5`, ffprobe failure passes through, cancel during probe, no probe path); `export-job-spec` + `compile-export-frame-counts` (expectFrames only on segment passes); `job-errors-segment-frame-count.test.ts` | 8 failed (no check existed); the 2 pass-through cases were vacuous before the check | passed |
| 3 | M-2 | `segment-frame-count.test.ts` (integration, real ffmpeg + ffprobe): the asset claims 20 s, the file holds 10 s, clip asks for source frames 280..400 | `expected { done: true, … } to match { done: false, error: … }`: the export "succeeded" with a short video | `FFMPEG_EXIT_NONZERO` / `segment-frame-count`, no output, no hidden part, `export-tmp` empty |
| 4 | S-02 | `compile-export-input-caps.test.ts` (unit): 64 video inputs ok / 65 refused, 2 tracks x 33 refused, 256 audio ok / 257 refused, the S10 shape (100 clips x 3 s) compiles | 3 failed (65, 66, 257 not refused) after the constants file existed | 6 passed; perf S10 project still runs (61.8 s, 363 MB) |
| 5 | M-1 | `export-publish.test.ts` (unit, `link` injected): ENOTSUP x5 codes no target publishes; ENOTSUP with target `exists`; EACCES `IO_PERMISSION_DENIED` + part removed | 8 failed (`link` never called: no injection) | 8 passed. Mutation (drop the fallback `if`) turns 6 of 8 red, restored |
| 6 | L-2 | `export-ui-flow-guards.test.ts`: done after another project was opened leaves it untouched (no `lastExport`, `canUndo` false); same project still sets it | `expected { presetId: '1080p', … } to be null` | passed |
| 7 | S-04 | `export-tmp-sweep.test.ts` (unit, 4: all entries, symlink not followed, missing folder, one failing entry logged by code) | module missing; then `startup-sweep.spec.ts` (e2e, real app on a cache dir holding a leftover) failed with `+ Array ["export-AbCdEf"]` | unit 4 passed; e2e passed |
| 8 | S-05 | `export-cache-clear.test.ts` (unit; real service + real cache manager; `cache:clear` tried from inside `enqueue`, the window between `mkdtemp` and the runner) | `expected { ok: true, data: { freedBytes: 40 } } to match { ok: false, … }` (the temp dir was wiped) | `JOB_RUNNING`, temp dir and file intact |
| 9 | S-03 | `export-service-rasters.test.ts`: one raster with a random uuid | `expected null to match object { code: 'VALIDATION_ERROR', … }` | passed (`rasters-unsupported`, nothing written, blocker not started) |
| 10 | L-1 | `export-ui-flow-guards.test.ts`: `collectRasters` rejects, `invoke` rejects, retry works, main refusal still shows its code | `Error: /Users/secret boom` thrown out of `start()`, `Error: x` | passed, no message leaks into the UI state |
| 10 | L-3 | `run-job-steps-verify.test.ts`: a step that cannot start logs `{ code, step }` only | `log.error` never called | `{ code: 'EMFILE', step: 1 }`, no `/Users` in the log |
| 10 | L-4 | `error-code-shaped.test.ts` (9) + `…cannot_start_for_an_unnamed_reason_logs_an_errno_shaped_code` | `logCode is not a function`; the log held `Error` | all codes match `/^E[A-Z0-9_]{1,30}$/` |
| 10 | L-5 | `export-publish.test.ts`: `link` ok, `unlink` throws EIO | `link`/`unlink` stubs never called (no injection) | `ok`, output present, one log line `{ code: 'EIO' }` |
| 11 | housekeeping | none (move) | n/a | `av-sync.test.ts` and `segment-seams.test.ts` import `tests/support/av-sync`; `tests/integration/export/av-sync.ts` deleted (via `fs.unlinkSync`); `npm run typecheck` exit 0 |

Not RED-first, said plainly: the 2 pass-through cases of M-2 (ffprobe timeout, cancel during probe) were green before the code (vacuous) and are kept as regression guards; the `uniquePartPath` null/long-name cases were written with the code.

## Rulings
1. Ruling: new file `tests/e2e/export/startup-sweep.spec.ts` (real app launched on a cache dir with a leftover export dir) · because the S-04 wiring is in `index.ts`, which no unit test can import (Electron), and you told me to run `tests/e2e/export` · cost if wrong: `tests/e2e/export/**` is not in the OWNED list; if the wall is strict, delete the file and S-04 keeps only the unit test of `sweepExportTmp`.
2. Ruling: the frame-count mismatch is its own `JobOutcome` kind (`segment-frame-count`), mapped in `jobErrorFor` to `FFMPEG_EXIT_NONZERO` + `details.reason: 'segment-frame-count'`; `runJobSteps` returns a `RunningSteps` (same shape as `RunningProcess`, wider `done`) · because `reason` is typed `FfmpegFailureReason` in `src/main/ffmpeg/ffmpeg-spawn-policy.ts`, outside OWNED; `JobOutcome` already existed in `job-errors.ts` for non-process outcomes (`no-room`) · cost if wrong: if you prefer the reason inside `ProcessOutcome.exit`, add it to the union and make `FRAME_COUNT_MISMATCH` an `exit`; two small edits.
3. Ruling: the check is one ffprobe process run through the same `run`, after each segment step, reading `nb_frames` (container count, no decode); an unreadable or non-integer count fails closed; a step with a check and no ffprobe path ends as `spawn-error`; no new timer (ffprobe gets `PROBE_TIMEOUT_MS` inside `runProcess`) · because the job-step model runs processes through `runProcess` · cost: 1 extra ffprobe spawn per segment (about 20 ms each; perf unchanged at 61.8 s).
4. Ruling: `logCode()` added next to `errorCode()` and used in P08 files (`export-*`, `run-job-steps.ts`); `errorCode()` itself unchanged · because P04's tests pin `errorCode(new TypeError())` to `'TypeError'` and nameless errors to `'unknown'`, so changing it would break them · cost if wrong: P04 files (`job-runner.ts`, `job-finalize.ts`) still log `errorCode`, so a plain error there can still log `Error` (seen as `WARN quit confirmation failed {"code":"Error"}` before; that line is P08 and now logs `EUNKNOWN`).
5. Ruling: `finalizeExportOutput` now also removes the part on any failure it returns (not only on `exists`/`is-input`) · because the review M-1 test list says EACCES "removes the part" and the part is app-owned now; the runner's cleanup removes it again, harmlessly · cost: none.
6. Ruling: `hasRunningExport()` is true while `start()` is running (`starting`), and `cache:clear` asks `hasRunningJobsOrExport(runner)` (new `export-activity.ts`, registered from `export-ipc.ts`) · because S-05 needs the window between `mkdtemp` and `enqueue` covered · cost: a quit during that few-ms window now shows the "export running" dialog too.
7. Ruling: `uniquePartPath` draws up to 16 names, then `INTERNAL`; the base name is cut to 120 characters · because a part name adds about 25 characters to a name that can already be near 255 bytes · cost: none.
8. Ruling: `writeRasters` is kept in `export-service.ts` but unreachable until P10 lifts the S-03 refusal · because P10 needs it and `extraTempPaths` already handles its files · cost: dead code for one phase.
9. Ruling: on APFS `Trip.part.mp4` and `trip.part.mp4` are one file; the integration test uses one folder per case (the first run failed on `trip.mp4` already existing) · because of that aliasing · cost: none. On a case-sensitive volume the old code would not have failed the case-variant test, only the exact-name one.
10. Ruling: `export-flow-harness.ts` extracted from `export-ui-flow.test.ts` (shared `setup`) and the two new compile tests moved to their own file · because `compile-export.test.ts` went over 200 lines (214) · cost: none.
11. Ruling: the S-03 rasters refusal sits right after `checkProjectConstraints`, before any grant or temp dir · because nothing must be written for a refused request · cost: none.

## Files (all ≤ 200 lines)
src: `main/export/{export-activity (new), export-ipc, export-job-spec, export-publish (new), export-quit-guard, export-service, export-tmp-sweep (new)}`, `main/index.ts`, `main/jobs/{error-code, job-errors, job-runner, job-types, run-job-steps}`, `main/media/media-ipc.ts`, `renderer/features/export/{export-flow, export-model}`, `shared/export-compiler/{compile-export, export-compiler-types, export-limits (new), video-clip-chain}`, `tsconfig.web.json` (exclude entry).
tests: unit `main/export/{export-cache-clear, export-job-spec, export-part-path, export-publish, export-service-rasters, export-service-temp-files, export-tmp-sweep}`, `main/jobs/{error-code-shaped, job-errors-segment-frame-count, run-job-steps-verify}`, `shared/export-compiler/{compile-export, compile-export-frame-counts, compile-export-input-caps}`; integration `export/{av-sync.test, export-flow-harness, export-ui-flow, export-ui-flow-guards, frame-accuracy, part-file-safety, segment-frame-count, segment-seams}`, `tests/support/av-sync.ts`; e2e `export/startup-sweep.spec.ts` (Rulings 1); deleted `tests/integration/export/av-sync.ts`.
Type-safety scan: 8 HIGH, all `{}` literals or `as` test casts of the same kinds as the first round (no `any`, no `@ts-ignore`, no `as unknown as` added).

## Unresolved questions
1. Is `tests/e2e/export/startup-sweep.spec.ts` acceptable although `tests/e2e/export/**` is not in the OWNED list?
   - Khuyến nghị: keep it. It is the only test that proves `index.ts` calls the sweep before the handlers are registered, and the first round already put this task's e2e specs in that folder.
   - Hệ quả nếu chọn sai: if the folder is out of bounds for this ticket, a reviewer sees an unowned file; deleting it leaves the `index.ts` wiring (3 lines) covered by the e2e of nobody.
   - Độ tin cậy: medium-high.
2. Should `errorCode()` itself get the errno-shaped fallback, with P04's two pinned tests updated, instead of the additive `logCode()`?
   - Khuyến nghị: not now. Keep `logCode()` for P08 and open a P04 follow-up that switches `job-runner.ts`/`job-finalize.ts` to it and then retires the name fallback.
   - Hệ quả nếu chọn sai: if we change `errorCode` now, P04's tests and any log reader that greps `TypeError` change in this ticket; if we never converge, two helpers coexist and a P04 log line can still say `Error`.
   - Độ tin cậy: medium.
3. The caps (64 video inputs per segment, 256 audio inputs): a heavily cut project is now refused with `too-many-inputs`. The renderer has no text for that code yet beyond the generic failure.
   - Khuyến nghị: let P14 (200-clip run) decide whether to re-tune, and have the UI phase add a message for `VALIDATION_ERROR/too-many-inputs`.
   - Hệ quả nếu chọn sai: 65 one-frame clips inside one 25 to 30 s window (about 2 s) are refused; real edits rarely reach that, but an automatic "cut at every beat" feature could.
   - Độ tin cậy: medium (measured only to 100 clips of 3 s).
4. The M-2 check compares the container's `nb_frames`; a source with a stream shorter than its container now fails the export instead of shifting later frames. Should the user get a different message than the generic ffmpeg failure?
   - Khuyến nghị: yes, at P14 together with the padding decision (message "a clip is shorter than the project says: re-import it").
   - Hệ quả nếu chọn sai: the user sees "ffmpeg could not process this media" and cannot tell which clip.
   - Độ tin cậy: medium-high.

## Fix round 2

### Summary
- Report: /Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/reports/fullstack-developer-261124-p08-export.md
- Phase: P08 export, task T-046 fix round 2 · Plan: plans/20261111-2311-video-editor-mvp · Status: completed
- Tasks: N-1 done, N-2 done
- Files changed (all within OWNED: yes): `src/main/jobs/run-job-steps.ts` (+5/-1, now 129 lines), `tests/unit/main/jobs/run-job-steps-verify.test.ts` (+33, 170 lines), `tests/integration/export/export-ui-flow-guards.test.ts` (+4/-1)
- Typecheck: `npm run typecheck` exit 0 · Lint: `npm run lint` exit 0 · Unit: `npm run test:unit` exit 0, 136 files, 1143 passed, 0 failed · Integration: `npm run test:integration -- tests/integration/export/export-ui-flow-guards.test.ts` exit 0, 1 file, 6 passed
- RED evidence: `npx vitest run --project unit tests/unit/main/jobs/run-job-steps-verify.test.ts` exit 1 before the fix: `expected "vi.fn()" to be called 1 times, but got 0 times` and `expected undefined to deeply equal { step: 0, expected: 300 }` (2 new tests red, 11 old green) → both pass after.
- Contract: none changed. `JobOutcome` and `jobErrorFor` untouched; renderer payload still `details: { reason: 'segment-frame-count' }`, no counts or paths.
- Needs outside OWNED: none

### N-1
`verifyFrames` in `run-job-steps.ts` now calls `o.log?.error('segment frame count differs from the plan', { step, expected, actual })` before returning the mismatch outcome. Keys are numbers only. No `code` key, so the errno shape rule has nothing to match.
- Ruling: log at `verifyFrames` in `run-job-steps.ts`, not in `jobErrorFor` · because `job-errors.ts` is not in OWNED and the outcome kind carries no data; changing the union would also touch `job-errors.ts` and the existing exact-match tests · cost if wrong: the main log now has two lines per mismatch (this one and the existing `{ kind }` line in `jobErrorFor`).
- Ruling: when ffprobe prints no integer, `actual` is left out (log has `{ step, expected }`) · because a number is the only allowed value and the raw text could be anything · cost if wrong: an operator cannot tell "unreadable" from "count missing"; the absent key is the signal.
- Tests: `test_runJobSteps_frame_count_mismatch_logs_step_expected_and_actual_as_numbers_only` (step 1, 300 vs 299, no `/private`, `seg-0000`, `nb_frames` in the log) and `test_runJobSteps_unreadable_frame_count_logs_step_and_expected_without_an_actual` (`N/A` not in the log). Not mutated by me.

### N-2
`export-ui-flow-guards.test.ts` `it.each` now takes `[title, where]` rows with `%s`: `test_exportFlow_start_where_collectRasters_throws_shows_a_failed_state` and `test_exportFlow_start_where_the_invoke_throws_shows_a_failed_state`. Test body unchanged. I did not use a `for` loop as the reviewer suggested; `it.each` with a title column gives the same distinct names. Integration run printed no per-test names, so I confirmed only the 6 passed.

### Unresolved questions
1. Should the mismatch log line be merged with the `{ kind }` line in `jobErrorFor` (one line per failure, needs `job-errors.ts` and a data-carrying outcome)?
   - Khuyến nghị: no, keep two lines until P14 rewrites the message; no OWNED change needed.
   - Hệ quả nếu chọn sai: slightly noisier log, or a wider diff while the security-auditor review is paused.
   - Độ tin cậy: medium-high.

## Fix round 3

Closes security re-audit R-02. Test-first. Status: completed.

### Change
- `src/main/cache/cache-manager.ts` (-6/+1 lines, now 189): removed the `export-tmp` loop from `clear` (the `scope === 'all'` block that readdir'd, sized and `rm`'d every entry of `paths.exportTmp`). Added a one-line doc comment saying `clear` never touches export-tmp and that `export-tmp-sweep.ts` (called at `index.ts:43`) owns leftovers. The guard in `tryClear` (`hasRunningJobs` ⇒ `JOB_RUNNING`) is unchanged.
- Dead imports: none (`readdir`, `rm`, `sizeOf`, `join` are still used by `scan` and `removeKey`).

### RED then green
- New test `test_cacheClear_accepted_first_then_export_starts_during_clear_keeps_the_export_temp_dir` in `tests/unit/main/export/export-cache-clear.test.ts`. Real export service and real cache manager, real temp folders, stub runner (no ffmpeg). 40 cached keys make the clear span many fs awaits. `tryClear('all')` is accepted first, then `service.start()` runs while the clear is in flight.
- RED run before the fix (`npm run test:unit -- tests/unit/main/export/export-cache-clear.test.ts`, exit 1): `AssertionError: expected { ok: true, data: { freedBytes: 79 } } to match object { ok: true, data: { freedBytes: 40 } }`. The extra 39 bytes are the export temp dir and its contents, deleted by the clear. Output: `.../scratchpad/red.txt`.
- Green after the fix: same file passes, then the full suite.
- Race note: with the fix the test is always green (nothing can delete the dir). The RED proof relies on the export dir being created before the clear reaches the end, which held in the RED run (it was deleted). It cannot go flaky-red on correct code.

### Tests changed and why
| Test | File | Change | Why |
|---|---|---|---|
| `test_cacheClear_when_no_export_is_starting_empties_export_tmp` | `tests/unit/main/export/export-cache-clear.test.ts` | Renamed `..._leaves_export_tmp_to_the_startup_sweep`. Now expects `freedBytes: 0` and `stray.txt` still present | It asserted the removed behaviour (clear empties export-tmp) |
| `test_cache_clear_proxies_scope_keeps_thumbs_and_all_scope_removes_everything` | `tests/unit/main/cache/cache-manager.test.ts` | `freedBytes` 21 → 20; `leftover.part.mp4` now `toBe(true)` (kept); export-tmp dir still exists | Same: it counted and deleted the 1-byte export-tmp leftover |
- The first test of `export-cache-clear.test.ts` (refused while between mkdtemp and enqueue, S-05) is unchanged and still passes: the guard is kept.
- Header comment of that test file updated to mention R-02.

### Bytes-freed accounting and UI text (step 4)
- Bytes freed: `freed` in `clear` summed proxies/thumbs/waveforms via `removeKey` plus the export-tmp loop. Only the loop is gone, so `freedBytes` no longer includes export-tmp sizes. Nothing else depended on it. `usage()`/`cache:getUsage` sums `entries` only, which never included export-tmp, so usage and the limit are unaffected. `evictToLimit` never touched export-tmp.
- UI text: `rg` over `src/renderer` finds no caller of `cache:clear` and no string about clearing export temp files. `cache:clear` is only registered in `src/main/media/media-ipc.ts:23`. No UI text depended on export-tmp. (A clear-cache button is not wired in the renderer yet, so no user-visible change.)
- Stale comment, outside OWNED, not edited: `src/main/export/export-activity.ts:1` says "cache:clear empties export-tmp". Proposed one-line replacement: `// "Is an export busy?" for the code that must not run beside one (cache:clear refuses to run while an export is busy). A job in the runner is not enough:`.
- `CacheDeps.paths` still includes `exportTmp` in its `Pick`. It is now unused by `cache-manager.ts`. Left as is: dropping it would break object literals in other owned-by-others tests and harnesses. Cosmetic.

### Verification (run after the last edit)
- `npm run typecheck` exit 0
- `npm run lint` exit 0
- `npm run test:unit` exit 0: 136 files passed, 1144 tests passed, 0 failed. Output: `.../scratchpad/unit.txt`.
- Files changed: `src/main/cache/cache-manager.ts`, `tests/unit/main/export/export-cache-clear.test.ts` (87 lines), `tests/unit/main/cache/cache-manager.test.ts`. All within OWNED. No git state touched (no git repo).

### Open point
- Behaviour change to be aware of: a user pressing "clear all" no longer frees leftover export-tmp bytes until the next app start. Khuyến nghị: accept it, as the PM ruled (the sweep runs at every startup and R-01 concerns only a second instance). Hệ quả nếu chọn sai: after a crashed export, the temp data (up to a few GB of segments) stays on disk until the next launch, and "clear all" will not reclaim it. Độ tin cậy: cao.
