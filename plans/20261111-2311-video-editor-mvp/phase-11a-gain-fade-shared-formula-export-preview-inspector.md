# Phase 11a — Gain + fade: công thức dùng chung → export → preview → inspector (AC-022, 023, 025)

## Context Links
- Chỉ mục, quyết định D1-D6, bảng AC: `phase-11-audio-mix-gain-detach-fade.md` · bằng chứng: `reports/planner-261203-p11-refresh.md`
- FR-019, FR-020, FR-022 · AC-022, AC-023, AC-025 · `database/DATABASE_DESIGN.md:51,60,63,128`
- Mẫu code: lệnh `src/renderer/features/text/text-commands.ts`; action + notice `src/renderer/features/text/text-actions.ts`; section inspector `src/renderer/features/subtitles/inspector-section.tsx`, `SubtitleInspector.tsx`; test lệnh qua store thật `tests/unit/renderer/text/text-commands.test.ts:7-13`; test export `tests/integration/export/av-sync.test.ts`, `export-harness.ts`

## Overview
- Priority P0 · Status pending · Effort M (~4-5 ngày, 1 dev). Bất định: mức AAC ở 10 ms đầu/cuối (đo ở bước 7, xem Risk).
- Lát dọc: một công thức gain/fade → filter `volume`/`afade` trong pass audio export → cùng công thức cho `clipGainAt` preview → lệnh + section inspector `audio` → test integration đo PCM.

## Requirements
- Functional: gain clip và track −60…+12 dB, ra ngoài khoảng thì kẹp (FR-020); fade in/out µs, `fadeInUs + fadeOutUs ≤` độ dài clip (FR-022, store trả `VALIDATION_ERROR` `FADE_TOO_LONG`); gain track sửa từ section của clip (D5); mute track đã có (`TrackHeader.tsx:8`), chỉ kiểm.
- Non-functional: graph qua `validateFilterScript`; không đổi IPC/schema project; mỗi file < 200 dòng; đo audio bằng PCM + JS (`PROJECT_STATUS.md:65`).

## Interfaces
Consumes (có sẵn): `Clip`, `Track`, `ProjectV1`; `clipDurationUs` (`timeline-index.ts:5`); `GridClip.durUs` (`frame-grid.ts:10-14`); `usToFfmpegTime` (`time.ts:30`); `validateFilterScript`; `EditCommand`, `projectStore`, `createProjectStore`, `useProjectStore` (`state/project-store.ts`); `InspectorSection`; `timelineUi`; `setupExportHarness`, `probeFacts` (`tests/integration/export/export-harness.ts`); `ffprobeJson`, `VENDOR_BIN` (`tests/integration/media/media-harness.ts`).
Produces (11b dùng nguyên văn):
```ts
// src/shared/audio-gain.ts
export const GAIN_DB_MIN = -60; export const GAIN_DB_MAX = 12;
export function clampGainDb(db: number): number;
export function dbToLinear(db: number): number;
export function fadeEnvelope(fadeInUs: number, fadeOutUs: number, durUs: number, offsetUs: number): number; // 0..1, tuyến tính
export function clipLinearGain(clip: Clip, track: Track, offsetUs: number, durUs: number): number;
// src/shared/export-compiler/stages/audio-gain-stage.ts (đổi chữ ký stub, D2)
export function audioGainFilters(clip: Clip, track: Track, durUs: number): string[];
// src/renderer/features/audio/audio-commands.ts
export function setClipGainCommand(clipId: string, gainDb: number): EditCommand;
export function setTrackGainCommand(trackId: string, gainDb: number): EditCommand;
export function setClipFadesCommand(clipId: string, f: { fadeInUs?: number; fadeOutUs?: number }): EditCommand;
// src/renderer/features/audio/audio-actions.ts
export function applyAudioEdit(cmd: EditCommand): boolean; // false + notice 'audio.notice.rejected' khi store từ chối
// tests/integration/audio/audio-analysis.ts
export function decodePcmS16Stereo(file: string): Int16Array; // 48 kHz, xen kẽ L/R
export function rmsDbfs(pcm: Int16Array, fromS: number, toS: number): number; // kênh trái
export function parseMeanVolume(stderr: string): number;
export function meanVolumeDb(file: string): number; // volumedetect
export function streamDurationsS(file: string): { video: number; audio: number };
```
`clipGainAt(p, clip, tUs)` giữ chữ ký (`audio-gain-plan.ts:5`).

## Related Code Files
Create:
- `src/shared/audio-gain.ts`
- `src/renderer/features/audio/{audio-commands.ts,audio-actions.ts,AudioInspector.tsx,inspector-section.tsx}`, `src/renderer/features/audio/locales/{vi,en}.json`
- `tests/unit/shared/audio-gain.test.ts`, `tests/unit/shared/export-compiler/audio-gain-stage.test.ts`
- `tests/unit/renderer/audio/{audio-gain-plan,audio-commands,audio-actions}.test.ts`
- `tests/integration/audio/{audio-analysis.ts,audio-analysis.test.ts,audio-export.test.ts,music-bed.test.ts}`
- `tests/e2e/audio/audio-inspector.spec.ts`

Modify:
- `src/shared/export-compiler/stages/audio-gain-stage.ts:1-6` (thay cả file)
- `src/shared/export-compiler/audio-chain.ts:24` (truyền `at.durUs`)
- `src/shared/export-compiler/filter-option-schema.ts:22-29` (+2 khoá trong khối audio)
- `src/renderer/preview-engine/audio/audio-gain-plan.ts:1-7` (thân hàm + chú thích)
- `src/renderer/preview-engine/audio-engine.ts:62-67` (`setGain`, D4)
- `tests/unit/renderer/preview/audio-engine.test.ts:15` (fake gain có `setTargetAtTime`) + 1 test mới

Không được sửa: `stages/{overlay,transition,color-adjust}-stage.ts`, `video-clip-chain.ts`, `compile-export.ts`, `segment-plan.ts`, `preview-engine/passes/**`, `frame-renderer.ts`, `frame-plan.ts`, `src/shared/project/**`, `src/shared/ipc-*.ts`, `src/main/**`, `features/{timeline,text,subtitles,effects}/**`, `tests/e2e/text/**`, `tests/golden/**`, `scripts/ffmpeg/**`, `tsconfig*.json`, `package.json`, `docs/**`, `tests/unit/renderer/preview/passes-stub.test.ts` (vẫn đúng: clip mặc định cho gain 1).

## Implementation Steps
Điều kiện integration: `vendor/ffmpeg/bin/ffmpeg` và `tests/fixtures/media/generated/{sine-1khz-10s.wav,music-7min.m4a,beepflash-1080p30-vfr-5min.mp4}` có sẵn (thiếu thì `npm run ffmpeg:build`, `npm run fixtures:gen`).

1. **Công thức.** Tạo `tests/unit/shared/audio-gain.test.ts`: `test_audioGain_dbToLinear_minus6_returns_0_501187` (lệch ≤ 1e-6), `test_audioGain_clampGainDb_minus80_and_plus20_return_minus60_and_12`, `test_audioGain_fadeEnvelope_midpoint_of_fadein_returns_0_5`, `test_audioGain_fadeEnvelope_between_fades_returns_1`, `test_audioGain_fadeEnvelope_at_durUs_returns_0`, `test_audioGain_clipLinearGain_clip_minus6_track_plus6_returns_1`. Chạy `npm run test:unit -- tests/unit/shared/audio-gain.test.ts`. Expected: FAIL (module chưa có). Viết `src/shared/audio-gain.ts` (envelope = min(1, offset/fadeIn, (dur−offset)/fadeOut), kẹp [0,1]; fade 0 ⇒ hệ số 1). Chạy lại. Expected: PASS.
2. **Stage export.** Tạo `tests/unit/shared/export-compiler/audio-gain-stage.test.ts`: `test_audioGainStage_unity_no_fades_emits_nothing`, `test_audioGainStage_clip_minus6_emits_volume_0_501187`, `test_audioGainStage_fades_emit_afade_in_st0_and_out_ending_at_durUs`, `test_audioGainStage_fadeout_longer_than_durUs_clamped`, `test_audioGainStage_graph_passes_validateFilterScript` (dựng chuỗi `[0:a]<filters>[l0]`). Chạy `npm run test:unit -- tests/unit/shared/export-compiler/audio-gain-stage.test.ts`. Expected: FAIL (stub trả `[]`, chữ ký 2 tham số).
3. Thêm vào khối audio của `FILTER_OPTION_SCHEMA`:
   ```ts
   volume: { volume: 'number' },
   afade: { t: ['in', 'out'], st: 'number', d: 'number', curve: ['tri'] },
   ```
   Viết `audioGainFilters(clip, track, durUs)`: `volume=volume=<dbToLinear(sum).toFixed(6)>` khi tổng dB ≠ 0; `afade=t=in:st=0:d=<fadeIn>:curve=tri` khi `fadeInUs > 0`; `afade=t=out:st=<durUs−d>:d=<d>:curve=tri` với `d = min(fadeOutUs, durUs)`; thời gian qua `usToFfmpegTime`; giá trị không hữu hạn ⇒ `throw RangeError`. Sửa `audio-chain.ts:24` thành `audioGainFilters(clip, track, at.durUs)`. Chạy `npm run test:unit -- tests/unit/shared/export-compiler`. Expected: PASS, gồm `filter-policy.test.ts` (volume/afade đã bật, không thuộc khối test-only) và `compile-export.test.ts` (clip mặc định không sinh filter mới).
4. **Preview.** Tạo `tests/unit/renderer/audio/audio-gain-plan.test.ts`: `test_clipGainAt_clip_minus6_returns_0_501187`, `test_clipGainAt_half_of_fadein_returns_0_5`, `test_clipGainAt_track_plus6_clip_minus6_returns_1`, `test_clipGainAt_default_clip_returns_1`. Chạy `npm run test:unit -- tests/unit/renderer/audio/audio-gain-plan.test.ts`. Expected: FAIL (stub trả 1). Thân mới: tìm track trong `p.tracks`, gọi `clipLinearGain(clip, track, tUs − clip.timelineStartUs, clipDurationUs(clip))`; không thấy track ⇒ 0. Chạy `npm run test:unit -- tests/unit/renderer/audio tests/unit/renderer/preview`. Expected: PASS.
5. **Làm mượt (D4).** Trong `audio-engine.test.ts` thêm `test_audioEngine_setGain_ramps_with_10ms_time_constant` (fake ghi lại `setTargetAtTime(0.5, t, 0.01)`), sửa fake dòng 15 có `setTargetAtTime`. Chạy `npm run test:unit -- tests/unit/renderer/preview/audio-engine.test.ts`. Expected: FAIL. Đổi `setGain` sang `chain.gain.gain.setTargetAtTime(linear, ctx.currentTime, 0.01)`. Expected: PASS.
6. **Helper đo.** Tạo `tests/integration/audio/audio-analysis.test.ts`: `test_audioAnalysis_rmsDbfs_full_scale_sine_returns_minus_3_01` (PCM tổng hợp trong test, lệch ≤ 0,01), `test_audioAnalysis_parseMeanVolume_reads_volumedetect_line`, `test_audioAnalysis_decode_sine_fixture_rms_minus_23_pm_0_5`. Chạy `npm run test:integration -- tests/integration/audio/audio-analysis.test.ts`. Expected: FAIL (module chưa có). Viết `audio-analysis.ts`: `execFileSync(join(VENDOR_BIN,'ffmpeg'), ['-v','error','-nostdin','-i',f,'-vn','-ac','2','-ar','48000','-f','s16le','-'])`; `meanVolumeDb` chạy `-af volumedetect -f null -` qua `spawnSync`, đọc stderr; `streamDurationsS` dùng `ffprobeJson(file,'stream=codec_type,duration')`. Expected: PASS. File nằm ở `tests/integration/` vì dùng `node:child_process` (tsconfig.web gồm `tests/support/**`).
7. **AC-023, AC-025.** Tạo `tests/integration/audio/audio-export.test.ts` (asset `sine-1khz-10s.wav`, `kind: 'audio'`, `durationUs` 10 s, clip 0..10 s trên track audio):
   - `test_export_clip_gain_minus6_mean_volume_6_pm_0_5_db_below_0db` — 2 lần export (0 dB, −6 dB), `|Δ − 6| ≤ 0,5`.
   - `test_export_only_clip_on_muted_track_has_no_audio_stream` — `probeFacts(out).audio` là `undefined` (Q-S1: không có `anullsrc`).
   - `test_export_sine_fade_1s_first_last_10ms_below_minus50_first_second_rising` — fade 1 s/1 s; ngưỡng ở bảng AC của chỉ mục, cửa sổ cuối tính theo T = 10,0 s, không theo cuối file.
   Chạy `npm run test:integration -- tests/integration/audio/audio-export.test.ts`. Expected: PASS (bước 3 đã có). Kiểm âm tính: tạm đặt `audioGainFilters` trả `[]` cục bộ ⇒ 2 test gain/fade FAIL; khôi phục.
8. **AC-022.** Tạo `tests/integration/audio/music-bed.test.ts`: `test_export_music_7min_on_5min_video_audio_len_eq_video_pm_1_frame_and_mixed` (V1 = `beepflash-1080p30-vfr-5min.mp4` 300 s `hasAudio: true`, A1 = `music-7min.m4a` 420 s từ 0; timeout 600 000 ms như `av-sync.test.ts`). Hai cửa sổ so cùng pha tremolo 0,5 Hz (cách 2 s), cửa sổ thứ hai rơi vào lúc nguồn video im lặng. Chạy `npm run test:integration -- tests/integration/audio/music-bed.test.ts`. Expected: PASS (logic cắt có từ P08).
9. **Lệnh.** Tạo `tests/unit/renderer/audio/audio-commands.test.ts` (store thật): `test_setClipGain_minus6_sets_gainDb_one_undo_step`, `test_setClipGain_out_of_range_clamped_to_minus60_plus12`, `test_setTrackGain_plus3_sets_track_gainDb`, `test_setClipFades_sum_exceeds_duration_rejected_validation_error`, `test_setClipFades_negative_throws_project_unchanged`. Chạy `npm run test:unit -- tests/unit/renderer/audio/audio-commands.test.ts`. Expected: FAIL. Viết `audio-commands.ts` (kẹp bằng `clampGainDb`; fade âm hoặc không nguyên ⇒ `RangeError`; thiếu clip/track ⇒ `Error`). Expected: PASS.
10. **Action + inspector.** Tạo `tests/unit/renderer/audio/audio-actions.test.ts`: `test_applyAudioEdit_rejected_sets_notice_audio_notice_rejected`, `test_applyAudioEdit_ok_clears_notice`. FAIL → viết `audio-actions.ts` (cùng kiểu `patchTextOverlay`, `text-actions.ts:45-49`) → PASS. Viết `AudioInspector.tsx` + `inspector-section.tsx` (`id: 'audio', order: 10`, áp khi chọn clip trên track audio, hoặc clip video có `probe.hasAudio && audioEnabled`): ô số gain clip (dB, bước 0,5), gain track của clip, fade in/out (giây, bước 0,1 → µs nguyên); commit khi blur/Enter; testid `audio-inspector`, `audio-clip-gain`, `audio-track-gain`, `audio-fade-in`, `audio-fade-out`; dùng class `tx-section` (import `../text/text.css` như `SubtitleInspector.tsx:7`). Khoá locale `audio.*` có ở cả `vi.json` và `en.json`. Chạy `npm run test:unit -- tests/unit/renderer`. Expected: PASS (gồm `i18n.test.ts`, `registries.test.ts`).
11. **E2E.** Tạo `tests/e2e/audio/audio-inspector.spec.ts`: `test_audio_inspector_clip_gain_minus6_and_fade_1s_saved_and_undo_restores` (mở project bằng `openProject` của `tests/e2e/timeline/timeline-helpers.ts`, click clip, điền ô, đọc `currentProject`, `Meta+z` hoàn tác theo `timeline-keymap.ts:25`). Chạy `npm run e2e:locked -- tests/e2e/audio`. Expected: PASS. Chạy thêm `npm run e2e:locked -- tests/e2e/text/toolbar-layout.spec.ts`. Expected: PASS (không thêm nút toolbar).
12. Cổng: `npm run typecheck`, `npm run lint`, `npm run test:unit`, `npm run test:integration -- tests/integration/audio tests/integration/export`, `npm run gate:release`. Expected: rc 0.

## Todo List
- [ ] 1 công thức · [ ] 2-3 stage + schema + audio-chain · [ ] 4 preview · [ ] 5 làm mượt
- [ ] 6 helper đo · [ ] 7 AC-023/025 · [ ] 8 AC-022 · [ ] 9 lệnh · [ ] 10 inspector · [ ] 11 e2e · [ ] 12 cổng

## Success Criteria
- Bước 12 rc 0; AC-022, AC-023, AC-025 PASS theo ngưỡng ở bảng của `phase-11-audio-mix-gain-detach-fade.md`; kiểm âm tính bước 7 cho FAIL khi bỏ filter.
- `rg -n "volume=volume=-|dB'" src/shared/export-compiler` rỗng (chỉ hệ số tuyến tính).

## Risk Assessment
- AAC ở 10 ms đầu: pre-echo MDCT (khung 1024 mẫu ≈ 21 ms) kéo năng lượng về trước. Ước tính mức 10 ms đầu ≈ −65 dBFS (gain ≤ 0,01 trên sine −23 dBFS), dư ~15 dB so với −50. Nếu đo ra sát ngưỡng: báo PM, không hạ ngưỡng.
- Cuối file AAC dài hơn ~21 ms (`docs/TECHNICAL_DESIGN.md:100`): cửa sổ cuối tính theo T của timeline, nếu không test sẽ đo vào phần đệm im lặng và PASS giả.
- Fixture `music-7min.m4a` có tremolo 0,5 Hz (`scripts/fixtures/fixture-builders.mjs:11`): t·(0,6+0,4 sin πt) giảm gần t = 1 s ⇒ "tăng đơn điệu" sai ngay ở nguồn. AC-025 dùng sine ổn định; câu hỏi Q1 ở report.
- Tổng gain tới +24 dB và `amix normalize=0` có thể vỡ tiếng; không thêm limiter (ngoài phạm vi), ghi giới hạn đã biết.
- `filter-option-schema.ts` cũng do P12 sửa: chỉ chèn dòng trong khối audio (chỉ mục, Conflict Prevention).

## Security Considerations
- Giá trị `volume`, `st`, `d` chỉ sinh từ số đã qua schema project (−60…+12 dB, µs nguyên) và được `validateFilterScript` kiểm lại (S-01); `t`, `curve` là enum. Không có chuỗi người dùng nào vào graph; không ghi file mới.

## Rollback
- Revert commit 11a. Không migration; project có `gainDb`/fade vẫn hợp lệ, chỉ bị bỏ qua như trước.
