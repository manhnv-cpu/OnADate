# Planner — P08 refresh against code (2026-11-24)

- Scope: refresh `phase-08-export-pipeline-core.md` + `phase-08-security-requirements.md` against `src/` as of 2026-11-24; add 4 committed items. Planning only, no code.
- Files written: the two phase files (15 356 B / 106 lines, 14 169 B / 101 lines; both < 15 360 B and < 200 lines) and this report.
- Not touched: `plan.md`, `progress.md`, `PROJECT_STATUS.md`, `docs/**`, `src/**`, `tests/**`, other phases.

## 1. Interface check (every name phase-08 consumes)

| Name in old phase-08 | Today | Evidence |
|---|---|---|
| `getJobRunner` | exists | `src/main/jobs/job-runner.ts:181` |
| `JobSpec`, `JobRunner` | exists; has `partPath`, `outputPath`, `tempPaths`, `timeoutMs?`, `onSuccess`, `onSettled` | `src/main/jobs/job-types.ts:4-27` |
| `resolveFfmpegPaths` | exists, used only by `jobs-ipc.ts`; P08 does not need it | `src/main/ffmpeg/ffmpeg-paths.ts:32` |
| `registerHandler` | exists | `src/main/ipc/ipc-router.ts:17` |
| `isAllowedPath` | **does not exist** → `resolveAllowed(p, 'read'\|'write')` | `src/main/security/path-guard.ts:171` |
| `appPaths().exportTmp` | exists | `src/main/paths/app-paths.ts:10`, `app-paths-resolve.ts:40` |
| `sendToRenderer` | exists | `src/main/window/send-to-renderer.ts:5` |
| `registerMainTestHook`, hooks `jobPids`, `spawnCount` | exist | `src/main/test-hooks/main-test-hooks.ts:5`, `src/main/jobs/jobs-ipc.ts:19-20` |
| `usToFfmpegTime`, `usToFrame`, `frameToUs`, `snapToFrameUs`, `Fps` | exist | `src/shared/time.ts:5-37` |
| `timelineDurationUs`, `clipEndUs` | exist | `src/shared/project/timeline-index.ts:142,6` |
| `decodeFrameCode` | exists in a script, not in `src/` | `scripts/fixtures/frame-code.mjs:49`; TS import pattern `tests/e2e/preview/preview-helpers.ts:71-73` |
| `projectStore` | exists; edits only via `apply(cmd: EditCommand)` | `src/renderer/state/project-store.ts:14,186` |
| `ExportRequest`, `export:start` | match the phase | `src/shared/ipc-contract.ts:24-32,60`; `src/shared/ipc-schemas.ts:71-83`; `docs/API_CONTRACT.md:71,78-88` |
| `FfmpegFailureReason`, `classifyFfmpegStderr`, `redactFfmpegStderrTail`, `defaultJobTimeoutMs` | exist | `src/main/ffmpeg/ffmpeg-spawn-policy.ts:6,34,49,58` |
| `isInputIdentity` (T-021) | exists | `src/main/security/file-identity.ts:29` |
| `writeFileAtomic(..., {exclusive})` | exists but takes data in memory | `src/main/project/atomic-write.ts:50,65,70,77` |
| Export stubs | `registerExportIpc` empty; `ExportPanel` placeholder | `src/main/export/export-ipc.ts:1-4`, `src/renderer/features/export/index.tsx` |

## 2. Drift fixed in the phase files

1. **Filter graph cannot come from a file.** Old plan: `-/filter_complex <file>` in a 0600 `mkdtemp`. The spawn policy (P04) refuses `-/…` and `*_script` (`ffmpeg-spawn-policy.ts:85-86`, test `tests/unit/main/jobs/ffmpeg-spawn-policy.test.ts:153-160`); `enqueue` throws (`job-runner.ts:151-152`). Now: inline `-filter_complex <string>`. `getconf ARG_MAX` = 1 048 576 B; the graph is ~0.4 KB per clip. `ExportPlan` changed to `{ inputs, filterGraph, outputArgs, extraFiles, durationUs }` (matches `docs/TECHNICAL_DESIGN.md:80`), `filterScriptPath` removed.
2. **Input flags belong to main.** `compileExport` is in `src/shared` and cannot import `buildInputArgs` (`ffmpeg-spawn-policy.ts:74-77`, imports `node:path`). The compiler returns `preArgs` (`-ss`, `-t`); main adds the whitelists (`buildExportJobSpec`).
3. **Rename order.** `finalizeSuccess` renames `partPath → outputPath` BEFORE `onSuccess` (`job-finalize.ts:17-18`). So the S-03 check "before rename" cannot run if the export sets `outputPath`. Now: the export sets only `partPath`; `finalizeExportOutput` publishes inside `onSuccess`.
4. **Typed error lost.** `finalizeSuccess` turns any `onSuccess` error into `INTERNAL`/`DISK_FULL` (`job-finalize.ts:20-23`). The renderer would never see `EXPORT_OUTPUT_EXISTS is-input`. Added a small change: `JobResultError` in `job-errors.ts` and a pass-through branch in `job-finalize.ts`, with a regression test. These two P04 files are now owned by P08 (additive only).
5. **`writeFileAtomic` cannot publish a video.** It writes a buffer from memory. Kept the owner-approved mechanism (link(2) = never replace, then unlink; `atomic-write.ts:70,77`) applied to the existing `.part`.
6. **C-1 tags already exist** (`scripts/ffmpeg/configure-flags.txt:83,90`, T-014). Removed the step that edits `configure-flags.txt`; the test reads `parsePolicy(...).testOnlyFilters` (`scripts/ffmpeg/buildconf-rules.mjs:43`).
7. **AV-sync helper already exists** (`tests/integration/media/av-sync-measure.ts:13,25`). Kept `measureAvOffsetFrames` in `tests/support/av-sync.ts` because P11 consumes it (`phase-11-audio-mix-gain-detach-fade.md:21`), now built on the P04 helpers. Removed the separate pairing unit test.
8. **N-01 at the dialog is done** (`src/main/dialog/save-target.ts:26-34`, `dialog-ipc.ts:40-44`). `export:start` keeps only the grant check and S-03.
9. **npm scripts.** Old: `npm run test:e2e`, `npm run test:perf`. Now: `npm run e2e:locked -- <args>`, `npm run perf:locked -- <args>`, `gate:release`. `test:integration`/`e2e`/`perf` run under `scripts/build-tools/run-awake.mjs` (`package.json` scripts).
10. **`lastExport`.** Saved with `projectStore.apply(setLastExportCommand(...))`; the command lives in `features/export/`, the store is not edited.
11. **Quit guard.** No renderer channel can quit the app (`src/main/app/app-ipc.ts` is an empty stub; the close guard is `beforeunload`, `use-close-guard.ts`). The `will-quit` cancel already exists (`cancel-on-quit.ts`). Decision D1: native dialog in main on `before-quit` (Q3).

## 3. The 4 committed items

1. **powerSaveBlocker** (owner decision T-041 option 1, `PROJECT_STATUS.md:170`): `enqueueExportJob(runner, blocker, spec)` starts `'prevent-app-suspension'` and stops it once from `onSettled` (runs once for any outcome, `job-runner.ts:76-80`). A throwing `enqueue` releases at once. The blocker is injected (pattern of `cancel-on-quit.ts`, which takes `app` as a parameter). Tests: 6 unit cases on the real runner with the fake ffmpeg (`ok`, `hang-ignore-term`, `fail-exit`, `die-signal`, enqueue throws) plus e2e `exportPowerBlocks` = 0 after cancel. App crash: the OS frees the blocker with the process; not testable. Gap: a hung `onSuccess` never reaches `onSettled` (T-042).
2. **Frame grid** (PM ruling P05, `PROJECT_STATUS.md:96,102`; `docs/TECHNICAL_DESIGN.md:117-118,122`): `clipOnFrameGrid` rounds the start and end to frame indexes and takes the difference, so 1 µs-off neighbours never gap or overlap. `sourceInUs` → `snapToFrameUs`. 4 unit tests, 2 compiler tests, 1 integration test with frame codes (AC-012/013/014).
3. **Time limits for an export job** (read `job-runner.ts:100-112`, `run-process.ts:42-70`, `suspend-aware-timers.ts:50-97`, `ffmpeg-spawn-policy.ts:16-37`):
   - Wall clock: export sets no `timeoutMs` ⇒ `defaultJobTimeoutMs(durationUs)` = min(6 h, max(120 s, 4 × duration)). 5 min ⇒ **1 200 s**. AC-030 target ≤ 150 s; the slowest measured case (single graph, M2) is 162.6 s, ~228 s with the ×1.4 M1 factor ⇒ margin ≥ 5×. 60 min ⇒ 14 400 s vs 15-33 min expected (spike 0.24-0.54× duration).
   - Watchdog: 60 s without a `-progress` block (`STALL_WATCHDOG_MS`). ffmpeg prints a block every 0.5 s, including `N/A` blocks before the first frame (`run-process.ts:43`, `progress-parser.ts:14`) ⇒ a healthy export is never killed.
   - Host sleep: the 1 s heartbeat sees a gap > 5 s, moves the wall-clock deadline by the gap and re-arms the watchdog (T-041). P08 adds no timer (`rg -n "setTimeout|setInterval" src/main/export` must stay empty).
   - Tests: `test_exportJobSpec_5min_timeline_uses_default_wallclock_1200s`, `test_exportJobSpec_60min_timeline_wallclock_14400s_below_cap`. Sleep behaviour is already covered by `tests/unit/main/jobs/run-process-host-sleep.test.ts` and `suspend-aware-timers.test.ts`.
4. **Spike E6 / OQ-010.** The spike recommends segment export: E4 single graph 162.6 s FAIL vs segment (15 × 20 s + concat copy) 75.5 s PASS; E6 50 clips 3.4 GB OK, 100 clips 7.2 GB swapping, 200 clips stalled (`reports/fullstack-developer-261112-spike-wave2-export.md:3,69-77,82-94`; `reports/fullstack-developer-261113-spike-adr001-results.md:19,21`). The owner already set it as a condition: "P08 uses segment export" (`PROJECT_STATUS.md:43`; `plan.md:58`). `requirements/OPEN_QUESTIONS.md:21` still shows OQ-010 OPEN, and `plan.md:74` still lists segment export as out of MVP. Per the brief, the segment design is **not planned**: it is Q1. Steps 1-9 and 11-13 do not depend on it; step 10 (AC-030) is expected to FAIL with one graph.

## 4. Drift outside my files (for PM / docs-manager)

- `docs/ARCHITECTURE_DECISIONS.md:57` (ADR-002) and `PROJECT_STATUS.md:47` say `-/filter_complex <file>`; the code forbids it (item 2.1).
- `docs/TECHNICAL_DESIGN.md:81` "ghi filterGraph … vào export-tmp/": now inline. `:122` says the 1 µs todo is not in phase-08: it is now.
- `plan.md` row 19 owned list: add `src/main/jobs/job-errors.ts`, `src/main/jobs/job-finalize.ts` (additive), `tests/integration/export/**`, `tests/unit/main/export/**`, `tests/unit/main/jobs/job-finalize-typed-error.test.ts`. `plan.md:74` contradicts `:58` on segment export. `plan.md:37,44,45` use `test:perf`/`test:e2e`; current runners are `perf:locked`/`e2e:locked`.
- `docs/API_CONTRACT.md:104` `app:beforeQuit` "renderer hỏi xác nhận": unused under D1 (Q3).
- Main phase file has no Security Considerations section (size limit); its Context Links make the appendix mandatory reading.

## 5. Follow-ups carried (not P08 scope)

- T-044 (P2): proxy `avg_frame_rate` 899/30 after a 65 s freeze (`PROJECT_STATUS.md:171`).
- T-042 (P2): child holding pipes after SIGKILL (`run-process.ts:96-104` finishes only on `'close'`), unbounded `onSuccess` (`job-finalize.ts:18`). For P08 it means a stuck blocker if `onSuccess` hangs.
- Merge `assertTypedFilterGraph` (`src/main/ffmpeg/typed-filter-graph.ts:13`) into `validateFilterScript`: deferred.

## Unresolved questions

1. Q1: Do we re-plan P08 with segment export now (the owner's T-008 condition), or ship one graph first?
   - Khuyến nghị: confirm segment export and brief the planner for a segment step before step 10. Segments ~20-30 s, cut where no transition or text crosses, joined with the concat demuxer `-c copy` (`concat,mov` whitelist is already allowed, `ffmpeg-spawn-policy.ts:30`). One job must then run several ffmpeg processes, or several chained jobs: this touches the P04 runner. Extra effort M.
   - Hệ quả nếu chọn sai: with one graph, AC-030 fails (162.6 s > 150 s on M2, worse on M1 8 GB); 100+ clips swap (7.2 GB) and 200 clips stall, then `JOB_STALLED` after 60 s. With segments cut badly, seams show (dropped/duplicated frame, audio click, text cut in half).
   - Độ tin cậy: cao for the failure (measured in the spike); trung bình for the segment cost (no runner design yet).
2. Q2: `QUALITY_MAP` re-tune (owner condition `PROJECT_STATUS.md:43`): which footage?
   - Khuyến nghị: start with `-q:v` 45/60/70. The owner provides one 60 s real phone clip; the dev runs `bash spike/ffmpeg/bench-oq013.sh <clip>` and picks values that give Vừa ≈ 6-10 Mbps (the spike suggests q50-55 / q60-65, wave2 report §133). AC-031 only needs Cao > Thấp, so this does not block P08.
   - Hệ quả nếu chọn sai: Vừa files ~3× larger than expected (12-16 Mbps on real footage at q60), or visible quality loss at Thấp.
   - Độ tin cậy: trung bình.
3. Q3: The quit guard is a native dialog in main (D1) instead of the renderer modal that `app:beforeQuit` implies.
   - Khuyến nghị: accept D1; docs-manager marks `app:beforeQuit` as unused in `docs/API_CONTRACT.md:104` (contract shape unchanged).
   - Hệ quả nếu chọn sai: a renderer modal needs a new "quit now" channel (contract v3, schema and tests), about +1 day; leaving the doc as is misleads P13/P14.
   - Độ tin cậy: trung bình.
4. Q4: S-03 publish uses `link(part, output)` + `unlink(part)` instead of `writeFileAtomic(..., { exclusive: true })` as approved by the owner on 2026-11-14.
   - Khuyến nghị: PM accepts this as the same mechanism (no-replace link, then unlink); `writeFileAtomic` needs the bytes in memory (`atomic-write.ts:65`), which is impossible for a multi-GB video.
   - Hệ quả nếu chọn sai: forcing `writeFileAtomic` means reading the whole export into RAM (OOM on 8 GB machines); a plain `rename` without `link` reopens the check-then-write window S-03 closed.
   - Độ tin cậy: cao.

## Round 2 (2026-11-24): segment export + owner decisions Q1-Q4

- Files: `phase-08-export-pipeline-core.md` (15 341 B / 109 lines), `phase-08-segment-export.md` (new, 15 322 B / 89 lines), `phase-08-security-requirements.md` (14 750 B / 103 lines). All < 15 360 B and < 200 lines. Nothing else touched.
- Applied: Q1 segment export planned (steps S1-S11 in the new file, interleaved with main steps 1-13, order in main Overview). Q2 `-q:v` 45/60/70 provisional, re-tune in Next Steps. Q3 D1 stated as decided. Q4 link+unlink cited as PM ruling C in the security appendix.

### Design decisions (evidence)
1. **Runner: one job, several ffmpeg processes in sequence** (`JobSpec.steps?: JobStep[]`, new `src/main/jobs/run-job-steps.ts`). Chained jobs rejected: jobId is created in `enqueue` (`job-runner.ts:157`) and every event goes straight to the renderer (`:74-75,108`, `jobs-ipc.ts:16`), so a chain means N+2 jobIds and N+2 `job:done`; cancelling an already-finished job returns `JOB_NOT_FOUND` (`:139`), so there is a race between two jobs. With one job: one jobId, `onSettled` once (`:76-80`) so the powerSaveBlocker is held for the whole export, and the `cancelled` flag (`:140-145`) blocks the next step. P04 changes are additive: `job-types.ts` (+`JobStep`, `steps?`), `job-runner.ts:112` (branch) and `:151-152` (validate each step). `job-runner.ts` is 184 lines and must stay ≤ 200. Regression: the existing `tests/unit/main/jobs/*` must pass unchanged.
2. **Audio rendered once, full length; only video is cut into segments.** Spike E4: per-segment AAC made the joined file 21 ms longer (`fullstack-developer-261112-spike-wave2-export.md:75`), so it is not sample-exact at the seams. With one audio pass there is no audio seam. PCM per segment was rejected: `-ss` into the middle of an AAC source can click on the first decoded frame.
3. **Cut rule** (`planSegments`): target 25 s within [20, 30] s, cut points on the frame grid. Forbidden zones: text overlays, subtitle cues, transition ±d (deliberately conservative until P12 fixes the geometry), clip fades. `ColorAdjustEffect` has no time range (`project-types.ts:74-81`), so it does not block a cut. Segments use `-frames:v`. The mux step uses the concat demuxer (`-f concat`, whitelist `concat,mov`), relative `seg-NNNN.mp4` names and never `-safe 0`.
4. **Limits per process**: each step calls `runProcess` with its own `defaultJobTimeoutMs(step.durationUs)` (25 s segment ⇒ 120 s; audio/mux for 5 min ⇒ 1 200 s) and its own 60 s watchdog. Both run on the suspend-aware timers, so no new timer is added.
5. **Cleanup**: `mkdtemp(exportTmp/export-)` (the jobId only exists after `enqueue`). `tempPaths` lists every temp file, so the runner deletes them before it sends the job event. `onSettled` then runs `rmdir` on the empty directory.

### AC coverage (P08 ACs)
AC-012/013/014 → step 7 + S9 seam frame codes · AC-029/031 → step 8 · AC-030 → step 10 + S10 (now expected PASS on M2; M1 at T-025/P14) · AC-032 → step 12 + S8 (cancel, no segment files, tmp dir gone) · AC-033 → step 12 + S8 · AC-036/037 → step 9 (default rule: 12 / ~144 seams) + S9 beep/flash across seams. 10/10 mapped.

### Drift outside my files (for PM / docs-manager)
- `plan.md:74` still lists segment export as out of MVP (contradicts `:58` and OQ-010 DECIDED). The `plan.md` P08 owned list should add `src/main/jobs/{job-types,job-runner,run-job-steps}.ts` (additive), `tests/integration/export/**`, `tests/perf/export-100-clips.spec.ts`, and the new phase file.
- `phase-10-text-subtitles-shared-rasterizer.md`: `addTextOverlays` now takes a 4th parameter `w: SegmentWindow`. The subtitle ffconcat input needs `-ss/-t` per window, and `enable` times are local to the segment. `phase-12-...md`: signatures are unchanged, but the stages receive window-trimmed clips and only the transitions inside the window.
- `docs/TECHNICAL_DESIGN.md:79-86` (export sequence: one ffmpeg, rename) and `:90` ("Hiệu năng 50-200 clip chưa đo (OQ-010)") are out of date.

## Unresolved questions (round 2)
1. Q-S1: A project where no clip has audio gives a file **without an audio track** (the build has no `anullsrc`; `aevalsrc` is test-only, C-1).
   - Khuyến nghị: accept for MVP. Adding `anullsrc` means changing the P02 build and the license/filter gate.
   - Hệ quả nếu chọn sai: a fully silent project produces a video-only MP4, which some platforms or players may treat differently; AC-029 is unaffected (its fixtures have audio).
   - Độ tin cậy: trung bình.
2. Q-S2: Thresholds for the 100-clip perf test: peak RSS of each ffmpeg ≤ 2 GB, time ≤ 1× timeline (derived from the E6 rule "> 4 GB or > 1x" and the 0.89 GB measured for segments).
   - Khuyến nghị: accept; re-measure on M1 8 GB at T-025/P14.
   - Hệ quả nếu chọn sai: too loose misses swapping on 8 GB machines; too tight makes the perf run fail on machine load.
   - Độ tin cậy: trung bình.
3. Q-S3: The temp directory is `export-tmp/export-XXXXXX` (mkdtemp), not `export-tmp/<jobId>/`.
   - Khuyến nghị: accept. The jobId is created in `enqueue` (`job-runner.ts:157`), after the segment paths must already be fixed. Making the runner take a caller-supplied id would change P04 more.
   - Hệ quả nếu chọn sai: none functional (cleanup is tested by `readdir(exportTmp)` being empty); only the log/debug name differs.
   - Độ tin cậy: cao.
4. Q-S4: The audio pass opens one input per clip that has audio. More than ~200 clips may hit the macOS default fd limit of 256 (spike `:102`, not tested).
   - Khuyến nghị: defer. S10 measures 100 clips; add a 200-clip run at P14 and fall back to one input per asset if it fails.
   - Hệ quả nếu chọn sai: large projects fail the export with `FFMPEG_EXIT_NONZERO` late in the run.
   - Độ tin cậy: thấp-trung bình (Electron's fd limit was not measured).

## Round 3 (plan.md sync)

- Files edited: `plan.md` (74 lines, < 80), `phase-10-text-subtitles-shared-rasterizer.md` (10 493 B), `phase-12-color-adjust-and-transitions.md` (10 360 B). Not touched: phase-08 files, `progress.md`, `PROJECT_STATUS.md`, `docs/**`, `src/**`, `tests/**`. No status line changed.
- Attestation: no `.claude/state/plan-attestations/` in the repo or the workspace ⇒ nothing to re-attest.

### plan.md
1. `:74` rewritten: segment export is in MVP inside P08 (OQ-010 decided 2026-11-24). Deferred items inside it: 200+ clip fd check → P14 (Q-S4); silent audio track for no-audio projects (Q-S1). Old wording removed, not struck through.
2. `:58` D6: added the decided design (video ~25 s in [20, 30] s, audio once, concat `-c copy`).
3. `:19` P08 row: link to `phase-08-segment-export.md`; owned list adds `src/main/jobs/run-job-steps.ts`, additive `src/main/jobs/{job-errors,job-finalize,job-types,job-runner}.ts`, `tests/integration/export/**`, `tests/unit/main/export/**`, `tests/unit/main/jobs/{job-finalize-typed-error,run-job-steps,job-runner-steps}.test.ts`, `tests/e2e/export/**`, `tests/perf/{export-time,export-100-clips}.spec.ts` (source: `phase-08-segment-export.md:50-51,85`; `phase-08-export-pipeline-core.md:73-74,103`). Effort `L` → `L + M (đoạn)` (`phase-08-segment-export.md:10`).
4. `:6-7` commands: heading no longer says the repo has no scripts (stale flag). Added `e2e:locked`/`perf:locked` (= `test:e2e`/`test:perf` + `out/` lock, `package.json:32-33`), `gate:release` as final gate (`:30-31`), and `run-awake.mjs` = `caffeinate -i` for `test:integration`/`test:e2e`/`test:perf` (`:19,21,24`).
5. AC rows: `:37` AC-012..014 adds `segment-seams.test.ts` (S9); `:44` AC-030 → `perf:locked`; `:45` AC-032/033 → `e2e:locked` + `segment-cleanup.test.ts` (S8); `:48` AC-036/037 notes seams and the `gate:release` final gate. `:37` keeps `test:integration` (still valid; no `*:locked` variant exists for it).

### phase-10
- Key Insights: `addTextOverlays(..., w: SegmentWindow)` called once per window; overlays/cues never split (`phase-08-segment-export.md:16,39,59,88`; `phase-08-export-pipeline-core.md:54`); `enable` local to the window; subtitle ffconcat input per window with `-ss/-t`.
- Interfaces Consumes: full new signature + `SegmentWindow`, `ExportInput`.
- Step 3: +2 tests (`test_overlayStage_enable_times_local_to_window`, `test_overlayStage_subtitle_input_ss_t_match_window`).
- Risk: PNG ffconcat vs `concat,mov` whitelist (Q-R3-1).

### phase-12
- Key Insights: signatures unchanged (`phase-08-export-pipeline-core.md:50-53`); inputs are window-trimmed clips + transitions inside the window (`phase-08-segment-export.md:88`); cuts never inside transition ±d or fade (`:16`); P12 does not edit `segment-plan.ts`.
- Interfaces Consumes: note "chữ ký không đổi, đầu vào theo cửa sổ đoạn". Step 6: +1 test `test_joinTrack_first_clip_cut_at_window_start_xfade_offset_window_local`.

### Residual drift (not in this brief's scope)
- P10 `:24,74` still name `isAllowedPath` (does not exist; `resolveAllowed`, `src/main/security/path-guard.ts:171`).
- P10 `:54,57,65`, P12 `:44,57`: `npm run test:e2e` is still valid; switch to `e2e:locked` when those phases run in parallel.
- P12 Risk `:61` quotes `format=yuv420p,setsar=1`; P08 now uses named options (`phase-08-export-pipeline-core.md:15`).
- `plan.md` status column (P03-P08 `pending`) lags `progress.md`; left as instructed.

## Unresolved questions (round 3)
1. Q-R3-1: The P10 subtitle ffconcat lists PNG files. `buildExportJobSpec` gives `kind: 'concat'` the whitelist `concat,mov` (`phase-08-export-pipeline-core.md:82`). FFmpeg's concat demuxer passes the whitelist to each listed file, so PNG entries may be rejected (`format-not-whitelisted`). `ALLOWED_FORMAT_WHITELISTS` (`src/main/ffmpeg/ffmpeg-spawn-policy.ts:30`) has no `concat,image2`.
   - Khuyến nghị: decide at P10 start with one real-ffmpeg test. If rejected, P10 adds kind `'image-concat'` ⇒ `concat,image2` (or `concat,png_pipe`, whichever the build probes) to the allow-list, with security-auditor sign-off. Do not change P08 now.
   - Hệ quả nếu chọn sai: burn-in subtitles fail at export (AC-021 red) late in P10; or the allow-list is widened more than needed.
   - Độ tin cậy: trung bình (whitelist propagation in concat demuxer not measured on this build).
2. Q-R3-2: Transition forbidden zone ±d stays conservative after P12 (P12 does not narrow it).
   - Khuyến nghị: keep ±d. It only limits where cuts may fall; correctness is unaffected. Revisit only if S10/P14 perf shows segments forced past 30 s.
   - Hệ quả nếu chọn sai: many crossfades close together can push segments longer than 30 s (higher RSS per ffmpeg); narrowing it wrong would split a transition (visible seam).
   - Độ tin cậy: cao.
