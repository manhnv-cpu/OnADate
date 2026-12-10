# Phase 11b — Tách audio khỏi clip video: lệnh → không phát đôi → nút inspector → AV sync (AC-024)

## Context Links
- Chỉ mục, quyết định D5-D6, bảng AC: `phase-11-audio-mix-gain-detach-fade.md` · phase trước: `phase-11a-gain-fade-shared-formula-export-preview-inspector.md` · bằng chứng: `reports/planner-261203-p11-refresh.md`
- FR-021, NFR-005 · AC-024 · `database/DATABASE_DESIGN.md:61-62`
- Mẫu code: `addTrackCommand` (`src/renderer/features/timeline/commands/timeline-commands.ts:129-147`), action + notice (`src/renderer/features/text/text-actions.ts:21-43`), đo lệch (`tests/support/av-sync.ts:12`, cách dùng `tests/integration/export/av-sync.test.ts`)

## Overview
- Priority P0 (FR-021 Must) · Status pending · Effort S-M (~2-3 ngày, 1 dev). Sau 11a (dùng lại `AudioInspector.tsx`, locale `audio.*`).
- Lát dọc: lệnh `detachAudioCommand` (một bước undo) → preview và export tự bỏ tiếng clip video nhờ `audioEnabled=false` (luật có sẵn) → nút "Tách audio" trong section `audio` → integration đo lệch tiếng/hình.

## Key Insights
- Không cần sửa preview hay export: `isAudible` (`frame-plan.ts:54-59`) và `buildTimelineIndex` (`timeline-index.ts:102-107`) đã bỏ clip video `audioEnabled=false`; clip trên track audio luôn nghe được trừ khi track mute. Phase này chỉ chứng minh bằng test.
- Clip audio mới trỏ cùng `assetId` (proxy video có audio, `src/main/media/derived-jobs.ts:63`); không tạo file, không IPC.
- Track audio đích: track audio đầu tiên theo `order`, không `locked`, mà khoảng [start, end) trống; không có ⇒ chạy `addTrackCommand('audio').run(d)` trong cùng `run` (một bước undo).

## Requirements
- Functional (FR-021, D6): clip audio mới cùng `timelineStartUs`, `sourceInUs`, `sourceOutUs`, chép `gainDb`, `fadeInUs`, `fadeOutUs`, `detachedFromClipId = <id clip video>`, `audioEnabled: true`, `effects: []`; clip video `audioEnabled = false`. Từ chối (ném lỗi, project không đổi): clip không trên track video, asset `probe.hasAudio = false`, clip đã `audioEnabled = false`. Track video bị khoá ⇒ action báo notice, không chạy lệnh. Sau khi tách, clip audio mới được chọn.
- Non-functional: lệch tiếng/hình export ≤ 1 khung (NFR-005); mỗi file < 200 dòng.

## Interfaces
Consumes: `addTrackCommand` (`timeline-commands.ts:130`); `clipEndUs` (`timeline-index.ts:6`); `EditCommand`, `projectStore`, `createProjectStore`; `applyAudioEdit`, `AudioInspector.tsx`, locale `audio.*` (11a); `wantedClips` (`frame-plan.ts:90`); `buildTimelineIndex`; `compileExport` (`compile-export.ts:20`); `measureAvOffsetFrames` (`tests/support/av-sync.ts:12`); `setupExportHarness`.
Produces:
```ts
// src/renderer/features/audio/detach-audio-command.ts
export function canDetachAudio(p: ProjectV1, clipId: string): boolean; // clip trên track video không khoá, hasAudio, audioEnabled
export function detachAudioCommand(videoClipId: string): EditCommand;
// src/renderer/features/audio/detach-audio-actions.ts
export function detachSelectedClipAudio(): boolean; // chọn clip audio mới; notice 'audio.notice.locked' | 'audio.notice.rejected'
```

## Related Code Files
Create:
- `src/renderer/features/audio/{detach-audio-command.ts,detach-audio-actions.ts}`
- `tests/unit/renderer/audio/{detach-audio-command,detach-audio-effects,detach-audio-actions}.test.ts`
- `tests/integration/audio/detach-av-sync.test.ts`
- `tests/e2e/audio/detach.spec.ts`

Modify (file của 11a):
- `src/renderer/features/audio/AudioInspector.tsx` (thêm nút testid `audio-detach`, hiện khi `canDetachAudio`)
- `src/renderer/features/audio/locales/{vi,en}.json` (khoá `audio.detach`, `audio.notice.locked`)

Không được sửa: mọi file ngoài danh sách trên, nhất là `features/timeline/**` (chỉ import `addTrackCommand`), `features/*/toolbar-actions.ts` (D5: không thêm nút toolbar), `frame-plan.ts`, `timeline-index.ts`, `src/shared/export-compiler/**`, `src/main/**`, `src/shared/project/**`, `docs/**`.

## Implementation Steps
1. **Lệnh.** Tạo `tests/unit/renderer/audio/detach-audio-command.test.ts` (store thật như `tests/unit/renderer/text/text-commands.test.ts:7-13`):
   - `test_detachAudio_creates_audio_clip_same_start_and_source_range_and_disables_video_audio` (phần trạng thái của AC-024)
   - `test_detachAudio_copies_gain_and_fades_sets_detachedFromClipId`
   - `test_detachAudio_picks_first_free_unlocked_audio_track_by_order`
   - `test_detachAudio_no_free_audio_track_creates_one_in_same_undo_step` (một lần undo xoá cả track lẫn clip)
   - `test_detachAudio_asset_without_audio_rejected_project_unchanged`
   - `test_detachAudio_already_detached_rejected_project_unchanged`
   - `test_canDetachAudio_false_for_audio_track_clip_and_locked_video_track`
   Chạy `npm run test:unit -- tests/unit/renderer/audio/detach-audio-command.test.ts`. Expected: FAIL (module chưa có). Viết `detach-audio-command.ts`. Expected: PASS.
2. **Không phát đôi.** Tạo `tests/unit/renderer/audio/detach-audio-effects.test.ts`: `test_wantedClips_after_detach_video_clip_silent_audio_clip_audible` (`wantedClips(idx, derived, 1_000_000)`, `derived` có `proxyUrl` `beto-media://local/...` hợp lệ), `test_compileExport_after_detach_audio_pass_has_one_input_from_audio_track` (`plan.audio.inputs` dài 1; `amix=inputs=1`). Chạy `npm run test:unit -- tests/unit/renderer/audio/detach-audio-effects.test.ts`. Expected: PASS ngay sau bước 1 (luật có sẵn). Kiểm âm tính: tạm bỏ dòng `audioEnabled = false` trong lệnh ⇒ cả 2 test FAIL; khôi phục.
3. **AC-024 export.** Tạo `tests/integration/audio/detach-av-sync.test.ts`: `test_export_detached_audio_beepflash_30s_av_offset_le_1_frame` — V1 = `beepflash-1080p30-30s.mp4` (30 s, `hasAudio: true`), A1 rỗng; `createProjectStore()`, `load`, `apply(detachAudioCommand(clipId))`, export project trong store; `measureAvOffsetFrames(out, 30)` ⇒ `events = 3`, `maxAbsOffsetFrames ≤ 1`; thêm `meanVolumeDb(out)` lệch ≤ 0,5 dB so với export cùng clip chưa tách (không phát đôi: phát đôi cho +6 dB). Chạy `npm run test:integration -- tests/integration/audio/detach-av-sync.test.ts`. Expected: PASS.
4. **Action.** Tạo `tests/unit/renderer/audio/detach-audio-actions.test.ts`: `test_detachSelectedClipAudio_selects_new_audio_clip`, `test_detachSelectedClipAudio_locked_video_track_sets_notice_project_unchanged`, `test_detachSelectedClipAudio_no_clip_selected_returns_false`. Chạy `npm run test:unit -- tests/unit/renderer/audio/detach-audio-actions.test.ts`. Expected: FAIL. Viết `detach-audio-actions.ts` theo mẫu `addTextAtPlayhead` (`text-actions.ts:22-43`). Expected: PASS.
5. **Nút + e2e.** Thêm nút "Tách audio" vào `AudioInspector.tsx` gọi `detachSelectedClipAudio`; khoá locale vi/en. Tạo `tests/e2e/audio/detach.spec.ts`: `test_inspector_detach_audio_creates_linked_audio_clip_and_undo_restores` (mở project kiểu `makeScene()` của `tests/e2e/timeline/timeline-helpers.ts:21`, click clip A, click `audio-detach`, `currentProject` có clip trên A1 cùng start/độ dài + `detachedFromClipId`, clip A `audioEnabled=false`; `Meta+z` ⇒ project như trước). Chạy `npm run e2e:locked -- tests/e2e/audio`. Expected: PASS.
6. Cổng: `npm run typecheck`, `npm run lint`, `npm run test:unit`, `npm run test:integration -- tests/integration/audio`, `npm run e2e:locked -- tests/e2e/audio tests/e2e/text/toolbar-layout.spec.ts`, `npm run gate:release`. Expected: rc 0.

## Todo List
- [ ] 1 lệnh detach · [ ] 2 không phát đôi (preview + plan) · [ ] 3 AV sync AC-024 · [ ] 4 action · [ ] 5 nút + e2e · [ ] 6 cổng

## Success Criteria
- Bước 6 rc 0; AC-024 PASS theo bảng của chỉ mục: trạng thái (bước 1, 5), không phát đôi (bước 2, 3), lệch ≤ 1 khung với 3 sự kiện (bước 3); kiểm âm tính bước 2 FAIL khi bỏ `audioEnabled = false`.

## Risk Assessment
- Clip audio dùng asset video: pool preview tạo thêm 1 `<video>` cho cùng proxy (trần `maxPoolElements` tính 1 mỗi track audio, `frame-plan.ts:118-122`), có thêm decode video ẩn. Chấp nhận cho MVP; perf AC-015 đo ở P14 với project có clip đã tách nếu PM yêu cầu.
- Timeline vẽ clip asset video trên track audio: `TimelineItemView.tsx` có thể hiện thumbnail thay vì waveform. Ghi giới hạn, sửa ở P14 nếu UX cần (file của P05).
- Không liên kết sau khi tách (D6): người dùng dời clip video thì tiếng lệch theo ý họ. Ghi trong câu hỏi Q3 của report.

## Rollback
- Revert commit 11b. Project đã tách vẫn hợp lệ (clip audio + clip video `audioEnabled=false`), vẫn phát đúng một lần.

## Bổ sung 2026-12-07 (owner duyệt D1, 2026-12-06)
- Lệnh/nút "Tách audio" từ chối khi track nguồn hoặc track đích bị khoá; project không đổi, có test unit + mutant (bỏ kiểm khoá ⇒ test đỏ).

## Vòng sửa 1 (owner duyệt 2026-12-07)
- Q2 đổi: track audio đích đang mute bị bỏ qua như track khoá; có test + mutant.
- M1: thêm ca AV-sync cho clip đã trim, đặt lệch vị trí trên timeline.
- Q1, Q3, Q4 giữ nguyên.
