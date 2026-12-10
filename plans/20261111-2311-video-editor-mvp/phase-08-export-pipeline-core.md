# Phase 08 — Export core: `compileExport()`, preset, job theo đoạn, tiến độ/huỷ, AV sync

## Context Links
- FR-026..028 · NFR-003, 005, 006, 007 · AC-012, 013, 014, 029-033, 036, 037 · BR-002, 009, 011
- `docs/TECHNICAL_DESIGN.md` "Export" (70-93), "Snap…" (116-123) · `docs/API_CONTRACT.md` 71, 78-88, 99-106 · ADR-004
- BẮT BUỘC đọc cùng: `phase-08-segment-export.md` (bước S1-S11), `phase-08-security-requirements.md`. Path:line: `reports/planner-261124-p08-refresh.md`. Owner Q1-Q4: `PROJECT_STATUS.md` "Owner decisions (2026-11-24, later)".

## Overview
- Priority P0 · Status pending · Effort L (~2 tuần) + M đoạn (bất định: mối nối, fd). P03-P07, T-021, T-041 DONE.
- Lát dọc: hộp thoại → `export:start` → `compileExport()` thuần → job [audio, đoạn 0..N-1, mux] đọc media gốc → `.part.mp4` → publish; 3 preset × 3 mức, tiến độ, huỷ, crash, máy thức.
- Thứ tự: 1-2 → S1-S4 → 3 + S5 → 4-5 + S6-S7 → 6 + S8 → 7-9 + S9 → 10 + S10 → 11-13 + S11.

## Key Insights
- 1 clip = 1 input: compiler trả `preArgs ['-ss', usToFfmpegTime(inUs), '-t', usToFfmpegTime(durUs)]`; main ghép `buildInputArgs(path)` ngay sau.
- Chuỗi clip, option có tên (S-01): `setpts=expr=PTS-STARTPTS,fps=fps=<fps>,scale=w=W:h=H:force_original_aspect_ratio=decrease,pad=w=W:h=H:x=(ow-iw)/2:y=(oh-ih)/2,format=pix_fmts=yuv420p,setsar=sar=1`; W, H chẵn.
- Track trong 1 cửa sổ đoạn: `concat` [khoảng trống, clip, …]; trống ở V thấp nhất `color=black`, track trên trong suốt (`yuva420p`) + `overlay`. Audio (pass riêng, toàn timeline): `atrim/asetpts → aresample=48000 → [gain stage] → adelay=<ms>:all=1 → amix=normalize=0 → apad → atrim=end=<timelineDur>`.
- **Graph inline `-filter_complex <chuỗi>`** (policy từ chối `-/…`, `*_script`, `ffmpeg-spawn-policy.ts:85-86`); ARG_MAX 1 MiB ≫ ~0,4 KB/clip.
- **Lưới khung (PM P05, `PROJECT_STATUS.md:96,102`):** cạnh lệch 1 µs. `clipOnFrameGrid`: `startF = usToFrame(timelineStartUs)`, `endF = usToFrame(clipEndUs(c))`, `inUs = snapToFrameUs(sourceInUs)`, `durUs = frameToUs(endF) - frameToUs(startF)`; kề nhau không hở/chồng. `endF ≤ startF` ⇒ `VALIDATION_ERROR`. `ExportPlan.durationUs` = timeline làm tròn khung.
- **Giữ máy thức (T-041):** `powerSaveBlocker.start('prevent-app-suspension')` khi enqueue, `stop(id)` trong `onSettled` (1 lần, `job-runner.ts:76-80`; 1 job cả export ⇒ giữ suốt mọi đoạn); enqueue ném ⇒ nhả ngay; app crash ⇒ OS nhả. Gập máy vẫn ngủ.
- `finalizeSuccess` rename `partPath → outputPath` TRƯỚC `onSuccess` (`job-finalize.ts:17-18`) ⇒ export chỉ đặt `partPath`; publish trong `onSuccess` (phụ lục S-03).

## Requirements
- Functional: `presetId` sai aspect / đích không quyền ghi → `VALIDATION_ERROR`; đích có sẵn + `overwrite=false` → `EXPORT_OUTPUT_EXISTS`; asset thiếu/không quyền đọc → `MEDIA_NOT_FOUND`; burn-in mặc định bật (BR-009); `job:done` ⇒ `projectStore.apply(setLastExportCommand(...))`; huỷ dừng ≤ 2 s, xoá `.part.mp4` + file đoạn + thư mục tạm (AC-032); kill FFmpeg → `FFMPEG_CRASHED`, UI chạy, project không đổi (AC-033).
- Non-functional: ±0 khung kể cả lệch 1 µs, mối nối (AC-012/013/014); A/V ≤ 1 khung (AC-036/037); H.264+AAC CFR MP4 (AC-029); 5 phút ≤ 150 s trên M2 16 GB (AC-030).
- D1 (Q3 chốt): `before-quit` + đang export ⇒ `dialog.showMessageBox` (Tiếp tục / Huỷ export và thoát); "Tiếp tục" ⇒ `event.preventDefault()`; "Thoát" ⇒ `will-quit` gọi `cancelAll()` (`cancel-on-quit.ts`). Không dùng `app:beforeQuit`.
- `QUALITY_MAP` (Q2): `-q:v` 45/60/70 tạm; chỉnh sau (không chặn; AC-031 chỉ cần Cao > Thấp).

## Interfaces
Consumes: `getJobRunner`, `JobSpec`, `JobRunner`, `buildInputArgs`, `defaultJobTimeoutMs`, `FFMPEG_DEMUX_WHITELIST`, `validateFfmpegArgs` (P04); `registerHandler`, `resolveAllowed(p, 'read'|'write')`, `appPaths`, `registerMainTestHook`, `ProjectV1`, `ExportRequest`, `timelineDurationUs`, `clipEndUs`, `usToFfmpegTime`, `usToFrame`, `frameToUs`, `snapToFrameUs`, `projectStore.apply`, `EditCommand` (P01/P05); `powerSaveBlocker`; `planSegments`, `SegmentWindow`, `SegmentRule`, `DEFAULT_SEGMENT_RULE`, `JobStep` (`phase-08-segment-export.md`).
Produces:
```ts
// src/shared/export-presets.ts
ExportPreset = { id: ExportPresetId; width: number; height: number; aspect: '16:9' | '9:16' }
EXPORT_PRESETS: Record<ExportPresetId, ExportPreset>
QUALITY_MAP: Record<ExportPresetId, [string[], string[], string[]]>
presetMatchesAspect(id: ExportPresetId, aspect: '16:9' | '9:16'): boolean
// src/shared/export-compiler/export-compiler-types.ts
RasterRef = { refId: string; path: string; width: number; height: number }
ExportInput = { path: string; preArgs: string[]; kind: 'media' | 'image' | 'concat' }
ExportCompileInput = { project: ProjectV1; presetId: ExportPresetId; quality: ExportQuality; burnSubtitles: boolean;
  rasters: RasterRef[]; assetPaths: Record<string, string>; outputPartPath: string; tmpDir: string; segmentRule?: SegmentRule }
ExportPass = { inputs: ExportInput[]; filterGraph: string | null; outputArgs: string[]; outputPath: string; durationUs: number; weight: number }
//   outputArgs kết thúc bằng '-n', outputPath
ExportPlan = { audio: ExportPass | null; segments: ExportPass[]; mux: ExportPass; extraFiles: { path: string; contents: string }[]; durationUs: number }
GraphBuilder = { input(i: ExportInput): number; chain(inLabels: string[], filters: string[]): string; toGraph(): string }
// src/shared/export-compiler/frame-grid.ts
clipOnFrameGrid(c: Clip, fps: Fps): Result<{ startUs: number; inUs: number; durUs: number }>
// src/shared/export-compiler/compile-export.ts
compileExport(i: ExportCompileInput): Result<ExportPlan>
// Stub stages/ (phase sau thay thân): color-adjust-stage.ts (P12) colorAdjustFilters(effects: Effect[]): string[]
// transition-stage.ts (P12) clipFadeFilters(clip: Clip, transitions: Transition[], fps: number): string[]
//   joinTrackSegments(g: GraphBuilder, segs: TrackSegment[], transitions: Transition[]): string   // = concat
//   TrackSegment = { label: string; durationUs: number; clipId: string | null }
// overlay-stage.ts (P10) addTextOverlays(g: GraphBuilder, baseLabel: string, i: ExportCompileInput, w: SegmentWindow): string
// audio-gain-stage.ts (P11) audioGainFilters(clip: Clip, track: Track): string[]
// src/main/export/export-power-blocker.ts
PowerSaveBlockerLike = { start(type: 'prevent-app-suspension'): number; stop(id: number): unknown }
enqueueExportJob(runner: JobRunner, blocker: PowerSaveBlockerLike, spec: JobSpec): JobId
// src/main/export/export-job-spec.ts
buildExportJobSpec(plan: ExportPlan, o: { partPath: string; tmpDir: string; onSuccess: () => Promise<{ outputPath?: string }>; onSettled: () => void }): JobSpec
// src/main/export/export-service.ts
createExportService(d: { runner: JobRunner; blocker: PowerSaveBlockerLike; exportTmp: string }):
  { start(r: ExportRequest): Promise<Result<{ jobId: JobId }>>; hasRunningExport(): boolean }
// src/renderer/features/export/export-commands.ts
setLastExportCommand(l: LastExport): EditCommand
// src/renderer/features/export/collect-export-rasters.ts (stub [], P10)
collectExportRasters(p: ProjectV1, presetId: ExportPresetId, burnSubtitles: boolean): Promise<ExportRequest['rasters']>
// tests/support/av-sync.ts (P11 dùng)
measureAvOffsetFrames(file: string, fps: 30 | 60): Promise<{ maxAbsOffsetFrames: number; events: number }>
```

## Related Code Files
- Modify: `src/main/export/export-ipc.ts` (+ hook test `exportPowerBlocks`, `exportTmpEntries`), `src/renderer/features/export/index.tsx` (stub P01); phụ lục: `src/main/jobs/job-errors.ts`, `src/main/jobs/job-finalize.ts:20-23`; phần đoạn: `src/main/jobs/{job-types,job-runner}.ts` (chỉ thêm).
- Create: `src/shared/export-presets.ts`; `src/shared/export-compiler/{compile-export,export-compiler-types,graph-builder,frame-grid,video-clip-chain,audio-chain}.ts`; `src/shared/export-compiler/stages/{color-adjust-stage,transition-stage,overlay-stage,audio-gain-stage}.ts`; `src/main/export/{export-service,export-job-spec,export-power-blocker,export-quit-guard}.ts`; `src/renderer/features/export/{ExportDialog.tsx,ExportProgress.tsx,collect-export-rasters.ts,export-commands.ts,toolbar-actions.ts,locales/vi.json,locales/en.json}`; `tests/unit/shared/export-compiler/*.test.ts`, `tests/unit/main/export/*.test.ts`, `tests/integration/export/{export-harness.ts,frame-accuracy.test.ts,presets-quality.test.ts,av-sync.test.ts}`, `tests/e2e/export/export.spec.ts`, `tests/perf/export-time.spec.ts`, `tests/support/av-sync.ts`; file của `phase-08-segment-export.md`.

## Implementation Steps
Tiền đề: `npm run ffmpeg:build`, `npm run fixtures:gen` (AC-036: `-- --long`). AAA.
1. `tests/unit/shared/export-compiler/presets.test.ts`: `test_presets_vertical1080_on_16x9_not_allowed`, `test_qualityMap_high_args_differ_from_low`. `npm run test:unit -- tests/unit/shared/export-compiler`. Expected: FAIL (chưa có module). Viết `export-presets.ts` (`-c:v h264_videotoolbox -q:v` 45/60/70). Expected: PASS.
2. `frame-grid.test.ts`: `test_clipOnFrameGrid_start_1us_after_frame_rounds_to_that_frame`, `test_clipOnFrameGrid_adjacent_clips_1us_off_grid_no_gap_no_overlap`, `test_clipOnFrameGrid_sourceIn_1us_off_grid_snaps_to_frame`, `test_clipOnFrameGrid_sub_half_frame_clip_returns_VALIDATION_ERROR`. Lệnh bước 1. Expected: FAIL → viết `frame-grid.ts` → PASS.
3. `compile-export.test.ts` (không FFmpeg; timeline ≤ 30 s ⇒ 1 đoạn): `test_compileExport_single_clip_trim_uses_ss_t_and_fps_cfr`, `test_compileExport_gap_between_clips_inserts_black_segment`, `test_compileExport_two_tracks_upper_overlays_lower`, `test_compileExport_vertical_preset_on_16x9_returns_VALIDATION_ERROR`, `test_compileExport_audio_padded_trimmed_to_timeline_duration`, `test_compileExport_clip_audioEnabled_false_excluded`, `test_compileExport_clip_1us_off_grid_ss_t_on_frame_boundaries`, `test_compileExport_durationUs_is_frame_rounded_timeline_end`. FAIL → graph builder, chuỗi video theo cửa sổ, audio pass, stub, `compileExport` → PASS.
4. `tests/unit/main/export/export-power-blocker.test.ts` (blocker giả, `createRunnerHarness`): `test_exportPowerBlock_enqueue_starts_prevent_app_suspension_once`, `test_exportPowerBlock_job_done_released_once` (`ok`), `test_exportPowerBlock_job_cancelled_released_once` (`hang-ignore-term`), `test_exportPowerBlock_ffmpeg_exit_nonzero_released_once` (`fail-exit`), `test_exportPowerBlock_ffmpeg_killed_by_signal_released_once` (`die-signal`), `test_exportPowerBlock_enqueue_throws_released_no_job` (args `-/x`). `npm run test:unit -- tests/unit/main/export`. Expected: FAIL → `enqueueExportJob` (start; `onSettled` bọc: stop 1 lần rồi bản gốc; catch ⇒ stop, ném lại) → PASS.
5. `export-job-spec.test.ts`: `test_exportJobSpec_steps_have_no_timeoutMs_default_per_process`, `test_exportJobSpec_sets_partPath_not_outputPath` (mux ghi `partPath`), `test_exportJobSpec_every_step_args_pass_spawn_policy` (`validateFfmpegArgs` ok, đoạn/audio có `-filter_complex`). Lệnh bước 4. FAIL → `buildExportJobSpec` (`args: []`; mỗi pass ⇒ 1 `JobStep`, input `[...preArgs, ...buildInputArgs(path, image ⇒ 'image2', concat ⇒ 'concat,mov', còn lại FFMPEG_DEMUX_WHITELIST)]`) → PASS.
6. `export-service.ts`, `export-ipc.ts`, `export-quit-guard.ts` (D1): validate → `resolveAllowed` đích/asset → PNG + `extraFiles` vào `mkdtemp(exportTmp/export-)` → `compileExport` → `enqueueExportJob(getJobRunner(), powerSaveBlocker, spec)`. `npm run typecheck`. Expected: exit 0.
7. `frame-accuracy.test.ts` (`export-harness.ts` = `setupMediaHarness` + blocker giả; `coded-1080p30-h264-10s.mp4`; `decodeFrameCode` như `tests/e2e/preview/preview-helpers.ts:71-73`): `test_export_trim_head15_tail10_first_last_frame_codes_exact` (AC-012), `test_export_split_at_playhead_codes_strictly_consecutive_no_dup_no_gap` (AC-013), `test_export_ripple_delete_B_no_black_frame_between_A_and_C` (AC-014), `test_export_clip_edges_1us_off_grid_codes_exact`. `npm run test:integration -- tests/integration/export/frame-accuracy.test.ts`. Expected: PASS.
8. `presets-quality.test.ts`: `test_export_three_presets_ffprobe_h264_aac_size_fps_cfr_mp4` (AC-029), `test_export_quality_high_avg_bitrate_gt_low` (AC-031; `ffprobe` sạch, `moov` ở đầu; QuickTime tay ở P14). Expected: PASS.
9. Viết `measureAvOffsetFrames`. `av-sync.test.ts` (rule đoạn mặc định ⇒ 12 / ~144 mối nối): `test_export_vfr_5min_av_offset_le_1_frame_output_cfr` (AC-037, timeout 600 s), `test_export_60min_beepflash_av_offset_le_1_frame` (AC-036, `it.runIf(process.env.BETO_LONG === '1')`, timeout 3 600 s). `BETO_LONG=1 npm run test:integration -- tests/integration/export/av-sync.test.ts`. Expected: PASS.
10. Perf `export-time.spec.ts`: `test_perf_export_5min_1080p30_2tracks_le_150s` (AC-030 chưa chữ/cue; bản đủ ở P14). `npm run perf:locked -- tests/perf/export-time.spec.ts`. Expected: PASS (spike đoạn 75,5 s M2).
11. UI: `ExportDialog` (preset lọc aspect, 3 mức, burn-in, `dialog:saveExport`, hỏi ghi đè), `ExportProgress` (%, ETA, Huỷ), lỗi theo mã; `collectExportRasters` trước `export:start`; `job:done` ⇒ `setLastExportCommand`.
12. E2E `tests/e2e/export/export.spec.ts` (project 60 s ⇒ 3 đoạn): `test_export_progress_ge_1_per_s_cancel_at_50pct_stops_le_2s_no_part_no_segment_files` (AC-032; `exportPowerBlocks` = 0, `exportTmpEntries` rỗng), `test_export_ffmpeg_sigkill_shows_FFMPEG_CRASHED_ui_responsive_project_unchanged_can_reexport` (AC-033; hook `jobPids` → SIGKILL; `exportTmpEntries` rỗng), `test_export_quit_during_export_continue_keeps_app_and_job` (D1; stub `dialog.showMessageBox` qua `app.evaluate`). `npm run e2e:locked -- tests/e2e/export`. Expected: PASS.
13. Cổng: `npm run lint`, `npm run typecheck`, `npm run test:unit`, `npm run gate:release` ⇒ exit 0; `rg -n "setTimeout|setInterval" src/main/export` rỗng.

## Todo List
- [ ] 1-6 · [ ] S1-S8 · [ ] phụ lục · [ ] 7-10 · [ ] S9-S10 · [ ] 11-12 · [ ] 13 + S11

## Success Criteria
- Bước 1-13 và S1-S11 PASS; AC-012, 013, 014, 029, 030 (M2 16 GB), 031, 032, 033, 037 PASS; AC-036 khi `BETO_LONG=1`; phụ lục đạt.

## Risk Assessment
- `-ss` trước `-i` lệch 1 khung với nguồn VFR → bước 7/9 bắt; phương án `trim=start=` sau decode.
- Mối nối/fd/đĩa: file segment; `onSuccess` treo ⇒ blocker không nhả (T-042).

## Conflict Prevention
- OWNED P08: mọi file ở Related Code Files của 3 file phase-08; `job-errors.ts`, `job-finalize.ts`, `job-types.ts`, `job-runner.ts` chỉ thêm.
- KHÔNG sửa: `src/renderer/state/**` và store (P01), `src/renderer/preview-engine/**` (T-045 đang sửa), `run-process.ts`, `suspend-aware-timers.ts`, `ffmpeg-spawn-policy.ts`, `tests/integration/media/**`, `tests/e2e/support/**`, `scripts/**`.

## Next Steps
- P09 dùng `export:start`; P10-P12 thay thân stub (cửa sổ đoạn: Next Steps file segment).
- Q2: clip owner ~60 s ⇒ `bash spike/ffmpeg/bench-oq013.sh <clip>`, chỉnh `QUALITY_MAP`.
- Ngoài P08: T-044, T-042.
