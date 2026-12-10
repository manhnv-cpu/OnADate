# Phase 08 (phần 2) — Export theo đoạn: chia đoạn video, audio 1 lần, nhiều tiến trình trong 1 job, nối `-c copy`

## Context Links
- Phase chính `phase-08-export-pipeline-core.md` (cùng MR, cùng dev); phụ lục `phase-08-security-requirements.md`.
- Quyết định: `PROJECT_STATUS.md` "Owner decisions (2026-11-24, later)" Q1 (OQ-010 = segment, `requirements/OPEN_QUESTIONS.md:21`).
- Bằng chứng: `reports/fullstack-developer-261112-spike-wave2-export.md:69-77` (E4: graph đơn 162,6 s; 15 đoạn + concat copy 75,5 s, 0,89 GB, 9000 khung CFR; audio +21 ms), `:82-94` (E6), `:102` (fd 110-200 input chưa kiểm ở mức 256).
- Code: `src/main/jobs/job-runner.ts`, `src/main/ffmpeg/run-process.ts`, `ffmpeg-spawn-policy.ts:27-31,74-96`; `scripts/ffmpeg/configure-flags.txt:22-24` (demuxer `concat` đã bật).

## Overview
- Priority P0 · Status pending · Effort M (~3-4 ngày; bất định: khung cuối mỗi đoạn, fd của audio pass > 200 input).
- Chỉ VIDEO chia đoạn. Audio render 1 lần toàn bộ. 1 job export chạy tuần tự `[audio, đoạn 0..N-1, mux]`, mỗi bước 1 tiến trình ffmpeg. Mux = concat demuxer `-c copy` (video) + `audio.m4a` → `.part.mp4`.
- Thứ tự với phase chính: 1-2 → S1-S4 → 3 + S5 → 4-5 + S6-S7 → 6 + S8 → 7-9 + S9 → 10 + S10 → 11-13 + S11.

## Key Insights
1. **Chia đoạn** (`planSegments`, thuần): đích 25 s, khoảng [20, 30] s; biên = chỉ số khung ⇒ mỗi đoạn là số khung nguyên.
   - Vùng cấm (mở): `TextOverlay` [start, start+dur]; `SubtitleCue` [start, end]; `Transition` [mốc − d, mốc + d], mốc = cuối `fromClip`/đầu `toClip` (±d bảo thủ: P12 chốt hình học, `project-types.ts:99-106`); fade đầu/cuối clip. `ColorAdjustEffect` không có trường thời gian (`:74-81`) ⇒ không cấm.
   - Từ đầu đoạn s: còn ≤ 30 s ⇒ đoạn cuối; ngược lại chọn khung ngoài vùng cấm (đúng mép được) trong [s+20, s+30] s gần s+25 s nhất (hoà ⇒ nhỏ); không có ⇒ khung hợp lệ đầu tiên sau s+30 s; không có ⇒ hết. Vùng cấm gộp/sắp 1 lần.
   - Clip bị cắt giữa: đoạn sau `-ss` = `inUs + frameToUs(cutF) − frameToUs(startF)`.
2. **Audio render 1 lần, toàn thời lượng** (quyết định). Spike: AAC theo đoạn dài thêm 21 ms (đệm mỗi đoạn) ⇒ không khớp mẫu ở mối nối. 1 lần ⇒ không có mối nối audio; chuỗi audio của phase chính giữ nguyên, ra `audio.m4a` (AAC 48 kHz). Bỏ PCM theo đoạn: `-ss` giữa luồng AAC nguồn có thể click.
3. **Runner: 1 job, nhiều tiến trình tuần tự** (chọn) vs chuỗi job do export-service điều phối (bỏ). Bằng chứng: jobId sinh ở `enqueue` (`job-runner.ts:157`), sự kiện gửi thẳng renderer (`:74-75,108`; `jobs-ipc.ts:16`) ⇒ chuỗi job = N+2 jobId, N+2 `job:done`; huỷ job đã xong trả `JOB_NOT_FOUND` (`:139`) ⇒ khe đua giữa hai job. 1 job: 1 jobId, `onSettled` 1 lần (`:76-80`) ⇒ blocker giữ suốt export; cờ `cancelled` (`:140-145`) chặn bước sau.
   - P04 chỉ thêm: `steps?` (`job-types.ts`), `enqueue` kiểm từng bước, `spawnJob` rẽ nhánh `runJobSteps` (`job-runner.ts:112`); job không `steps` y như cũ. `job-runner.ts` 184 dòng ⇒ ≤ 200 sau sửa.
4. **Giới hạn mỗi tiến trình**: mỗi bước 1 `runProcess` ⇒ wall clock `step.timeoutMs ?? defaultJobTimeoutMs(step.durationUs)` (đoạn 25 s ⇒ 120 s; audio/mux 5 phút ⇒ 1 200 s) + watchdog 60 s, qua `startLimitTimers` (ngủ máy, T-041). Không timer mới.
5. **Tiến độ gộp**: (Σ weight bước xong + weight × tỉ lệ bước hiện tại) / Σ weight, báo thành `outTimeUs = round(tỉ lệ × spec.durationUs)` ⇒ ratio/ETA của runner (`:105-108`) giữ nguyên. Weight: đoạn = độ dài đoạn; audio ⌈dur/10⌉; mux ⌈dur/50⌉ (tạm).
6. **Dọn dẹp**: `mkdtemp(<exportTmp>/export-)` (jobId chỉ có sau `enqueue`). `tempPaths` = mọi file trong đó ⇒ runner xoá trước `job:failed`/`job:done` (`:71`); `onSettled` `rmdir` thư mục rỗng (không đệ quy).
7. **Mux**: `ffconcat version 1.0` + `file seg-0000.mp4`… (tên tương đối) ⇒ `safe=1` mặc định, KHÔNG `-safe 0`; input `['-f','concat', ...buildInputArgs(list, 'concat,mov')]`. Đoạn: `-frames:v <n> -r <fps> -fps_mode cfr -an`; mux: `-map 0:v:0 -map 1:a:0 -c copy -movflags +faststart -n <part>`.

## Requirements
- Functional (Q1): mọi export dùng đoạn (≤ 30 s = 1 đoạn). Huỷ: tiến trình hiện tại dừng ≤ 2 s, không bước sau, xoá file đoạn + thư mục tạm + `.part`; tiến độ gộp, không lùi, ≥ 1 lần/s (AC-032). Kill ở bất kỳ bước ⇒ `FFMPEG_CRASHED`, dọn như trên (AC-033).
- Không clip nào có tiếng ⇒ `audio: null`, mux chỉ video (không có `anullsrc`; `aevalsrc` test-only C-1). Q-S1 trong report.
- Non-functional: mối nối ±0 khung (NFR-006); A/V ≤ 1 khung qua mọi mối nối (NFR-005); 5 phút ≤ 150 s (AC-030); 100 clip: RSS đỉnh mỗi ffmpeg ≤ 2 GB, thời gian ≤ 1× timeline (derived từ quy tắc E6 "> 4 GB hoặc > 1x"; segment đo 0,89 GB).

## Interfaces
Consumes: `runProcess`, `RunProcessOptions`, `RunningProcess`, `ProcessOutcome` (`run-process.ts:13-37`); `ProgressUpdate` (`progress-parser.ts`); `defaultJobTimeoutMs`, `STALL_WATCHDOG_MS`, `validateFfmpegArgs` (`ffmpeg-spawn-policy.ts`); `Fps`, `frameToUs`, `usToFrame` (`src/shared/time.ts`); `timelineDurationUs` (`timeline-index.ts:142`); `clipOnFrameGrid`, `compileExport`, `buildExportJobSpec`, `ExportPlan`, `ExportPass` (phase chính).
Produces:
```ts
// src/shared/export-compiler/segment-plan.ts
SegmentRule = { targetUs: number; minUs: number; maxUs: number }
DEFAULT_SEGMENT_RULE: SegmentRule // { targetUs: 25_000_000, minUs: 20_000_000, maxUs: 30_000_000 }
SegmentWindow = { index: number; startF: number; endF: number; startUs: number; endUs: number }
planSegments(p: ProjectV1, fps: Fps, rule?: SegmentRule): SegmentWindow[]
// src/main/jobs/job-types.ts (thêm)
interface JobStep { args: string[]; durationUs: number; weight: number; timeoutMs?: number }
// JobSpec: steps?: JobStep[]  — có steps ⇒ args phải là [], bin 'ffmpeg', steps không rỗng; sai ⇒ enqueue ném Error
// src/main/jobs/run-job-steps.ts
runJobSteps(o: { binPath: string; steps: JobStep[]; totalUs: number; watchdogMs: number; graceMs?: number;
  onUpdate(u: ProgressUpdate): void; run?: (p: RunProcessOptions) => RunningProcess }): RunningProcess
```

## Related Code Files
- Create: `src/shared/export-compiler/segment-plan.ts`, `src/main/jobs/run-job-steps.ts`; `tests/unit/shared/export-compiler/{segment-plan,compile-export-segments}.test.ts`, `tests/unit/main/jobs/{run-job-steps,job-runner-steps}.test.ts`, `tests/integration/export/{segment-seams,segment-cleanup}.test.ts`, `tests/perf/export-100-clips.spec.ts`.
- Modify (chỉ thêm): `src/main/jobs/job-types.ts:4-20` (`JobStep`, `steps?`), `src/main/jobs/job-runner.ts:112` (rẽ nhánh) và `:151-152` (kiểm từng bước). Các file phase chính: `compile-export.ts`, `export-compiler-types.ts`, `stages/overlay-stage.ts`, `export-job-spec.ts`, `export-service.ts`, `export-ipc.ts` (hook `exportTmpEntries`), `tests/unit/main/export/{export-job-spec,export-power-blocker}.test.ts`.

## Implementation Steps
Lệnh từ `package.json`: `test:unit`, `test:integration` (dưới `run-awake.mjs`), `e2e:locked`, `perf:locked`, `gate:release`. AAA.
- **S1.** `segment-plan.test.ts`: `test_planSegments_timeline_le_30s_returns_one_segment`, `test_planSegments_5min_empty_items_cuts_every_25s_on_frame_grid` (12 đoạn, biên = 750·k), `test_planSegments_segments_contiguous_cover_all_frames` (đoạn kề nhau, [0, tổng khung)), `test_planSegments_text_overlay_over_25s_moves_cut_outside_overlay`, `test_planSegments_subtitle_cue_never_contains_cut`, `test_planSegments_transition_zone_never_contains_cut`, `test_planSegments_clip_fade_window_never_contains_cut`, `test_planSegments_cut_at_overlay_end_allowed`, `test_planSegments_overlay_longer_than_30s_extends_segment_past_max`, `test_planSegments_60fps_cuts_on_60fps_grid`. `npm run test:unit -- tests/unit/shared/export-compiler/segment-plan.test.ts`. Expected: FAIL (chưa có module).
- **S2.** Viết `segment-plan.ts` theo Key Insights 1. Lệnh S1. Expected: PASS.
- **S3.** `run-job-steps.test.ts` (`run` giả ghi lại options, trả `done` do test điều khiển): `test_runJobSteps_runs_steps_in_order_one_at_a_time`, `test_runJobSteps_each_process_gets_own_timeout_and_watchdog` (bước 25 s ⇒ `timeoutMs` 120 000; `step.timeoutMs` thắng), `test_runJobSteps_first_failure_returned_later_steps_not_started` (`exit`, `signal`), `test_runJobSteps_cancel_during_step_cancels_it_no_next_step`, `test_runJobSteps_cancel_between_steps_returns_cancelled`, `test_runJobSteps_sync_throw_on_step2_returns_spawn_error`, `test_runJobSteps_progress_aggregated_monotonic_ends_at_totalUs`. `npm run test:unit -- tests/unit/main/jobs/run-job-steps.test.ts`. Expected: FAIL → viết `run-job-steps.ts` → PASS.
- **S4.** `job-runner-steps.test.ts` (`createRunnerHarness`, fake ffmpeg, `--mode` + `--log` từng bước): `test_jobRunner_steps_three_steps_one_jobId_one_done_event`, `test_jobRunner_steps_step2_fail_exit_FFMPEG_EXIT_NONZERO_step3_never_started`, `test_jobRunner_steps_step2_die_signal_FFMPEG_CRASHED_tempPaths_and_part_deleted`, `test_jobRunner_steps_cancel_in_step2_JOB_CANCELLED_le_2500ms_step3_never_started`, `test_jobRunner_steps_onSettled_called_once`, `test_jobRunner_steps_enqueue_throws_on_bad_step_args_or_nonempty_args_or_empty_steps`. `npm run test:unit -- tests/unit/main/jobs`. Expected: FAIL (ca mới) → sửa `job-types.ts`, `job-runner.ts` (Interfaces) → PASS; mọi test cũ trong thư mục PASS không sửa; `wc -l src/main/jobs/job-runner.ts` ≤ 200.
- **S5.** (sau bước 3 phase chính) `compile-export-segments.test.ts`: `test_compileExport_5min_project_12_segments_plus_audio_and_mux`, `test_compileExport_clip_spanning_cut_second_segment_ss_offset_on_frame_grid`, `test_compileExport_segment_inputs_only_clips_in_window`, `test_compileExport_segment_args_frames_v_equals_window_frames_and_an`, `test_compileExport_audio_pass_whole_timeline_no_video`, `test_compileExport_concat_list_relative_seg_names_only` (dòng khớp `^file seg-\d{4}\.mp4$`), `test_compileExport_mux_copy_maps_concat_video_and_audio_faststart`, `test_compileExport_no_audible_clip_audio_null_mux_video_only`, `test_compileExport_overlay_stage_called_once_per_window`. `npm run test:unit -- tests/unit/shared/export-compiler`. Expected: FAIL → `compileExport` dựng pass theo `planSegments(project, fps, i.segmentRule ?? DEFAULT_SEGMENT_RULE)` → PASS.
- **S6.** (sau bước 5) thêm vào `export-job-spec.test.ts`: `test_exportJobSpec_steps_order_audio_segments_mux`, `test_exportJobSpec_concat_input_uses_concat_mov_whitelist_no_safe_0`, `test_exportJobSpec_tempPaths_every_tmp_file_all_inside_tmpDir` (không đường dẫn media nào), `test_exportJobSpec_weights_segments_by_duration`. `npm run test:unit -- tests/unit/main/export`. Expected: FAIL → `buildExportJobSpec` đổi pass → `JobStep` → PASS.
- **S7.** `export-power-blocker.test.ts`: `test_exportPowerBlock_three_step_export_released_once_after_last_step` (blocker giả, `stop` = 0 khi bước 1, 2 xong; = 1 sau `job:done`). Lệnh S6. Expected: PASS (khoá hồi quy; FAIL ⇒ nhả theo tiến trình).
- **S8.** (sau bước 6) `segment-cleanup.test.ts` (ffmpeg thật, `coded-1080p30-h264-10s.mp4`, `segmentRule` {2 s, 1 s, 3 s}): `test_exportSegments_cancel_in_segment2_no_seg_files_no_tmp_dir_no_part`, `test_exportSegments_sigkill_in_segment2_FFMPEG_CRASHED_tmp_cleaned`, `test_exportSegments_success_tmp_dir_removed_output_published`. `npm run test:integration -- tests/integration/export/segment-cleanup.test.ts`. Expected: FAIL (thư mục còn) → `onSettled` của export-service `rmdir(tmpDir)` (lỗi ⇒ log warn); hook `exportTmpEntries` → PASS.
- **S9.** `segment-seams.test.ts` (`decodeFrameCode`, `measureAvOffsetFrames`):
  - `test_exportSegments_every_seam_frame_codes_consecutive_no_dup_no_drop` (3 clip coded, rule {3 s, 2 s, 4 s}, ≥ 6 mối nối cả giữa clip và mép clip: khung c−1 và c đúng mã mong đợi).
  - `test_exportSegments_default_rule_60s_two_seams_codes_exact_1800_frames_cfr` (`nb_frames` 1800, `avg_frame_rate` 30/1).
  - `test_exportSegments_sine_across_seams_no_click_no_gap` (sine 1 kHz, rule {2, 1, 3} s: ±20 ms quanh mối nối, max |x[n]−x[n−1]| ≤ 1,2 × mức ở [1,0; 1,5] s; không ≥ 48 mẫu liền |x| < 1e-4).
  - `test_exportSegments_beepflash_30s_av_offset_le_1_frame_after_6_seams` (`beepflash-1080p30-30s.mp4`, rule {3 s, 2 s, 4 s}).
  `npm run test:integration -- tests/integration/export/segment-seams.test.ts`. Expected: PASS (FAIL ⇒ Risk Assessment).
- **S10.** `tests/perf/export-100-clips.spec.ts`: `test_perf_export_100clips_peak_ffmpeg_rss_le_2GB_time_le_1x_timeline` (100 clip × 3 s từ `coded-1080p30-h264-10s.mp4`, `-ss` 0/3/6 s, 300 s; lấy mẫu RSS mỗi 250 ms bằng `ps -o rss= -p` trên pid của hook `jobPids`). `npm run perf:locked -- tests/perf/export-100-clips.spec.ts`. Expected: PASS. Bước 10 phase chính (AC-030) giờ dự kiến PASS (spike 75,5 s).
- **S11.** Cổng chung bước 13 phase chính + `rg -n -- "-safe" src/shared/export-compiler src/main/export` rỗng.

## Todo List
- [ ] S1-S2 planSegments · [ ] S3 runJobSteps · [ ] S4 runner (chỉ thêm) · [ ] S5 compile theo đoạn · [ ] S6-S7 job spec + blocker · [ ] S8 dọn dẹp · [ ] S9 mối nối · [ ] S10 perf · [ ] S11

## Success Criteria
- S1-S11 PASS; test cũ `tests/unit/main/jobs/**` PASS không sửa; AC-030 (máy chuẩn M2 16 GB; bản đủ chữ ở P14), AC-032, AC-033 PASS với nhiều đoạn; AC-036/037 PASS qua mọi mối nối.

## Risk Assessment
- Đoạn thiếu/thừa 1 khung (làm tròn `-t`/`fps`) ⇒ S9 bắt; giảm thiểu: cho input dư 1 khung nguồn ở cuối đoạn, `-frames:v` cắt đúng.
- `h264_videotoolbox` khác SPS/PPS giữa đoạn hoặc B-frame lệch mối nối ⇒ S9 bắt; giảm thiểu `-bf 0` ở args đoạn (spike 15 đoạn mặc định phát được, 9000 khung đều).
- Audio pass mở 1 input/clip có tiếng: > ~200 clip có thể chạm giới hạn fd 256 (spike `:102` chưa kiểm) ⇒ S10 đo 100; hoãn: 1 input/asset.
- Đĩa lúc mux ≈ 2× output; ENOSPC ⇒ `FFMPEG_EXIT_NONZERO`; `needsFreeBytes` cho export: hoãn.

## Conflict Prevention
- OWNED thêm: `run-job-steps.ts`, `job-types.ts`, `job-runner.ts` (chỉ thêm), các file Create ở trên.
- KHÔNG sửa: `run-process.ts`, `suspend-aware-timers.ts`, `ffmpeg-spawn-policy.ts`, test cũ `tests/unit/main/jobs/*`, `src/renderer/preview-engine/**` (T-045 đang sửa), `src/renderer/state/**`.

## Next Steps
- P10: `addTextOverlays` nhận `SegmentWindow`; input ffconcat phụ đề cần `-ss/-t` theo cửa sổ; thời gian `enable` theo giờ cục bộ đoạn. P12: `clipFadeFilters`/`joinTrackSegments` nhận clip đã cắt theo cửa sổ và chỉ transition nằm trong cửa sổ (chữ ký giữ nguyên).
