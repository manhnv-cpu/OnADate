# Phase 11 — Audio: nhạc nền, gain clip/track, mute, tách audio, fade in/out

## Context Links
- FR-019..FR-022 · NFR-005 · AC-022, 023, 024, 025 · `database/DATABASE_DESIGN.md` Clip (`gainDb`, `audioEnabled`, `detachedFromClipId`, `fadeInUs`, `fadeOutUs`), Track (`gainDb`, `muted`), Constraints
- `docs/TECHNICAL_DESIGN.md` "Export" (chuỗi audio) · phase-07 (`audio-gain-plan.ts` stub) · phase-08 (`audio-gain-stage.ts` stub, `measureAvOffsetFrames`) · phase-02 (fixture audio)

## Overview
- Priority P0 (FR-022 Should) · Status pending · Effort M (1 dev, ~1,5 tuần). Song song P09 rồi P10, P12.
- Lát dọc: đặt nhạc (asset audio, P04/P05 đã có) → chỉnh gain clip/track, mute → tách audio khỏi clip video → fade → preview nghe đúng → export đo được bằng `volumedetect` và giải mã PCM tính bằng JS.

## Key Insights
- Một công thức cho cả hai đường: gain tuyến tính = `10^((clip.gainDb + track.gainDb)/20)` × envelope fade (tuyến tính, khớp `afade curve=tri`) × 0 nếu `track.muted` hoặc `!clip.audioEnabled`.
- Nhạc dài hơn timeline đã bị cắt ở P08 (`atrim=end=<timelineDur>`, `timelineDurationUs` bỏ qua clip audio); phase này chỉ kiểm AC-022.
- Clip audio tách ra dùng lại asset + proxy của clip video (proxy có audio).

## Requirements
- Functional: gain -60…+12 dB (clip, track); mute track; `detachAudio`: tạo clip audio cùng `timelineStartUs`, `sourceInUs/OutUs`, `gainDb`, `detachedFromClipId`, trên track audio trống đầu tiên (tạo track nếu không có), đặt `audioEnabled=false` trên clip video (FR-021); fade in/out µs, `fadeInUs + fadeOutUs ≤` độ dài clip.
- Non-functional: −6 dB đo thấp hơn 6 ± 0,5 dB (AC-023); 10 ms đầu/cuối < −50 dBFS, tăng đơn điệu 1 s đầu (AC-025); lệch tiếng/hình sau detach ≤ 1 khung (AC-024).

## Interfaces
Consumes: `clipGainAt` stub (P07); `audioGainFilters` stub (P08); `measureAvOffsetFrames` (P08); `projectStore`, `EditCommand`, `InspectorSection`, `ToolbarAction`, `Selection`, `Clip`, `Track` (P01); `addTrackCommand` (P05).
Produces:
```ts
// src/renderer/features/audio/audio-commands.ts
setClipGainCommand(clipId: string, gainDb: number): EditCommand
setTrackGainCommand(trackId: string, gainDb: number): EditCommand
setClipFadesCommand(clipId: string, f: { fadeInUs?: number; fadeOutUs?: number }): EditCommand
detachAudioCommand(videoClipId: string): EditCommand
// src/shared/audio-gain.ts  (công thức dùng chung preview + export)
dbToLinear(db: number): number; fadeEnvelope(clip: Clip, offsetUs: number): number
```

## Related Code Files
- Modify (stub P07/P08): `src/renderer/preview-engine/audio/audio-gain-plan.ts`, `src/shared/export-compiler/stages/audio-gain-stage.ts`.
- Create: `src/shared/audio-gain.ts`, `src/renderer/features/audio/{audio-commands.ts,inspector-section.tsx,toolbar-actions.ts,locales/vi.json,locales/en.json}`, `tests/unit/shared/audio-gain.test.ts`, `tests/unit/renderer/audio/audio-commands.test.ts`, `tests/unit/shared/export-compiler/audio-gain-stage.test.ts`, `tests/integration/audio/*.test.ts`, `tests/support/audio-analysis.ts`, `tests/unit/support/audio-analysis-parse.test.ts`, `tests/e2e/audio/detach.spec.ts`.

## Implementation Steps
Lệnh là script npm do P01 định nghĩa; integration cần `npm run ffmpeg:build` + `npm run fixtures:gen`.
1. Test `tests/unit/shared/audio-gain.test.ts`: `test_dbToLinear_minus6_returns_0_501`, `test_fadeEnvelope_half_of_fadein_returns_0_5`, `test_fadeEnvelope_outside_fades_returns_1`. Chạy `npm run test:unit -- tests/unit/shared/audio-gain.test.ts`. Expected: FAIL. Viết `audio-gain.ts`. Expected: PASS.
2. Test `audio-gain-plan` trong cùng file: `test_clipGainAt_muted_track_returns_0`, `test_clipGainAt_audioDisabled_returns_0`, `test_clipGainAt_clip_minus6_track_plus6_returns_1`. FAIL → thay thân `clipGainAt` → PASS.
3. Test `audio-gain-stage.test.ts`: `test_audioGainStage_minus6db_emits_volume_minus6dB`, `test_audioGainStage_fades_emit_afade_in_out_tri`, `test_audioGainStage_muted_track_emits_volume_0`. FAIL → thay thân `audioGainFilters` → PASS.
4. Test `audio-commands.test.ts`: `test_detachAudio_creates_audio_clip_same_start_duration_disables_video_audio` (AC-024 phần state), `test_detachAudio_no_audio_track_creates_one`, `test_detachAudio_asset_without_audio_rejected`, `test_setClipFades_sum_exceeds_duration_rejected`, `test_setClipGain_clamped_to_minus60_plus12`. FAIL → viết → PASS.
5. `tests/support/audio-analysis.ts`: `meanVolumeDb(file)` (`volumedetect`), `rmsWindowsDb(file, windowMs)` (giải mã `-vn -ac 1 -ar 48000 -f s16le -` rồi tính RMS dBFS từng cửa sổ bằng JS, cùng kiểu `scripts/fixtures/fixture-verify.mjs`; build FFmpeg không có filter thống kê in ra log/file). Test `tests/unit/support/audio-analysis-parse.test.ts`: `test_parse_volumedetect_mean_volume`, `test_rmsWindowsDb_known_pcm_sine_minus_20dbfs_returns_minus_20`. FAIL → viết → PASS.
6. Integration `tests/integration/audio/audio-export.test.ts`: `test_export_music_7min_on_5min_timeline_audio_duration_equals_timeline_pm1frame` (AC-022: `ffprobe` duration stream audio vs video; có cả tiếng clip và nhạc — RMS > −40 dBFS ở đoạn có clip), `test_export_clip_gain_minus6db_is_6_pm_0_5_db_lower_than_0db` (AC-023, `sine-1khz-10s.wav`), `test_export_muted_track_is_silent` (max_volume ≤ −90 dB), `test_export_detached_audio_av_offset_le_1_frame` (AC-024, `beepflash-1080p30-30s.mp4` + `measureAvOffsetFrames`), `test_export_music_fade_1s_first_last_10ms_below_minus50_rms_monotonic` (AC-025; RMS cửa sổ 100 ms trong 1 s đầu tăng dần). Chạy `npm run test:integration -- tests/integration/audio`. Expected: FAIL trước bước 3, PASS sau.
7. UI: inspector clip (gain dB, fade in/out), inspector track (gain dB) khi `Selection.kind = 'track'`; toolbar "Tách audio" (bật khi clip video có audio được chọn).
8. E2E `tests/e2e/audio/detach.spec.ts`: `test_toolbar_detach_audio_creates_linked_audio_clip_and_undo_restores`. Chạy `npm run test:e2e -- tests/e2e/audio`. Expected: PASS.

## Todo List
- [ ] công thức gain/fade · [ ] preview `clipGainAt` · [ ] export stage · [ ] commands + detach
- [ ] audio-analysis helper · [ ] integration AC-022..025 · [ ] UI · [ ] e2e detach

## Success Criteria
- `npm run test:unit -- tests/unit/shared/audio-gain.test.ts tests/unit/renderer/audio`, `npm run test:integration -- tests/integration/audio`, `npm run test:e2e -- tests/e2e/audio` PASS; AC-022..AC-025 PASS.

## Risk Assessment
- `amix` cộng tín hiệu gây clip khi nhiều track to → `normalize=0` (P08) và gain mặc định 0 dB; ghi giới hạn đã biết, không thêm limiter (ngoài phạm vi).
- Web Audio gain đổi theo khung gây lách tách → `setTargetAtTime` hằng số 10 ms.

## Security Considerations
- audit `reports/security-auditor-261113-p01-trust-boundary.md`, owner duyệt 2026-11-13: file nhạc/âm thanh chỉ đọc qua `resolveAllowed(p,'read')` và đường dẫn nó trả về; spawn FFmpeg theo đúng cờ ở phase-04/08 (`-nostdin`, `-protocol_whitelist file,pipe`, `-format_whitelist`). Detach audio ghi file mới vào thư mục được cấp quyền ghi, `.part` rồi rename.
- File `.part` do main tự suy từ đích đã cấp quyền ghi, mở `O_EXCL|O_NOFOLLOW` (code review P01 M9).
- Detach audio (audit Re-audit 1, N-01): `ensureExtension` thêm đuôi SAU hộp thoại lưu ⇒ nếu `<tên>.<đuôi>` đã tồn tại thì macOS không hỏi "Replace?". Handler phải từ chối khi đường dẫn sau khi thêm đuôi đã tồn tại (trừ khi người dùng xác nhận ghi đè), và từ chối đích ghi trùng với một input đang có quyền đọc. Ghi luôn qua `.part` mở `O_EXCL|O_NOFOLLOW` rồi rename (S-06: không giữ chuỗi path cũ rồi ghi theo symlink).

## Conflict Prevention
- Song song P09/P10/P12: chỉ sửa `audio-gain-plan.ts`, `audio-gain-stage.ts`; tạo file trong `features/audio/**`, `src/shared/audio-gain.ts`, `tests/support/audio-analysis.ts`, test audio. Không đụng CI (P09) hay overlay/color/transition.
