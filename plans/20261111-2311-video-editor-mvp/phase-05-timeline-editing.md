# Phase 05 — Timeline: đặt/kéo/trim/split/xoá ripple/snap, undo/redo, track

## Context Links
- FR-004, FR-008..FR-012 · NFR-006, NFR-012 · AC-007, AC-011, AC-040 (kéo); phần state của AC-012, AC-013, AC-014
- `database/DATABASE_DESIGN.md` Clip, Track, Constraints · `database/INDEX_STRATEGY.md` (snap, mảng sắp) · `requirements/FRD.md` Edge cases
- phase-01 Interfaces (store, index, time, glob)

## Overview
- Priority P0 · Status pending · Effort L (1 dev, ~2 tuần). Song song P03, P04.
- Lát dọc: kéo asset từ bin (hoặc test hook) → clip trên track → kéo/trim/split/xoá ripple có snap → undo/redo. Mục text/cue cũng kéo/trim được ở đây (P10 chỉ tạo và sửa nội dung).

## Key Insights
- Mọi thao tác là `EditCommand` qua `projectStore.apply`; store tự từ chối vi phạm constraint ⇒ UI không tự kiểm chồng clip.
- Tính toán thuần (snap, hình học, lệnh) tách khỏi React để unit test không cần DOM.
- Ảo hoá theo viewport: chỉ render item giao với vùng nhìn thấy (AC-040, 200 clip).

## Requirements
- Functional: đặt clip tại vị trí đã snap `round(n·1e6/fps)` (AC-011); snap mép clip/playhead khi ≤ 8 px; trim giới hạn `0 ≤ in < out ≤ durationUs`, không tạo độ dài 0; split tại playhead → `sourceOutUs₁ = sourceInUs₂` (AC-013); xoá + ripple dồn item sau trên cùng track (AC-014); thêm/ẩn/khoá/mute track; undo/redo phím Cmd+Z / Cmd+Shift+Z (AC-007).
- Non-functional: phản hồi kéo ≤ 100 ms với 200 clip (AC-040, ngưỡng chốt ở P00).
- Thumbnail/waveform vẽ từ `useDerived(assetId)` khi có (hiển thị đầy đủ kiểm ở P09).

## Interfaces
Consumes (P01): `projectStore`, `useProjectStore`, `MediaAsset`, `playbackStore`, `usePlayback`, `EditCommand`, `Selection`, `ProjectV1`, `Clip`, `Track`, `buildTimelineIndex`, `frameToUs`, `usToFrame`, `snapToFrameUs`, `useDerived`, `ASSET_DRAG_MIME`, `ToolbarAction`, `registerTestHook`, `makeProject`.
Produces:
```ts
// src/renderer/features/timeline/commands/timeline-commands.ts
ItemRef = { kind: 'clip' | 'textOverlay' | 'subtitleCue'; id: string }
placeClipCommand(o: { assetId: string; trackId: string; startUs: number; asset: MediaAsset }): EditCommand
moveItemCommand(ref: ItemRef, o: { trackId?: string; startUs: number }): EditCommand
trimItemCommand(ref: ItemRef, edge: 'start' | 'end', newEdgeUs: number): EditCommand
splitClipCommand(clipId: string, atUs: number): EditCommand
deleteItemsCommand(refs: ItemRef[], ripple: boolean): EditCommand
addTrackCommand(kind: Track['kind']): EditCommand
setTrackFlagsCommand(trackId: string, f: { muted?: boolean; locked?: boolean; hidden?: boolean }): EditCommand
// src/renderer/features/timeline/snap.ts
snapPositionUs(candidateUs: number, ctx: { fps: 30 | 60; edgesUs: number[]; playheadUs: number; pxPerUs: number; thresholdPx: number; enabled: boolean }): number
// test hooks: 'timelineLoadProject'(p: ProjectV1)
```

## Related Code Files
- Modify (placeholder P01): `src/renderer/features/timeline/index.tsx`.
- Create: `src/renderer/features/timeline/{Timeline.tsx,TimeRuler.tsx,TrackHeader.tsx,TrackRow.tsx,TimelineItemView.tsx,ClipThumbnails.tsx,ClipWaveform.tsx,Playhead.tsx,timeline-geometry.ts,snap.ts,use-timeline-drag.ts,use-timeline-keys.ts,toolbar-actions.ts,commands/timeline-commands.ts,locales/vi.json,locales/en.json}`, `tests/unit/renderer/timeline/*.test.ts`, `tests/e2e/timeline/*.spec.ts`, `tests/perf/project-scale.spec.ts`.

## Implementation Steps
Lệnh là script npm do P01 định nghĩa.
1. Test `tests/unit/renderer/timeline/snap.test.ts`: `test_snap_30fps_drop_anywhere_start_is_round_n_1e6_over_fps` (AC-011, 1.000 vị trí ngẫu nhiên có seed), `test_snap_within_8px_of_clip_edge_sticks_to_edge`, `test_snap_9px_from_edge_uses_frame_grid`, `test_snap_disabled_still_frame_aligned`. Chạy `npm run test:unit -- tests/unit/renderer/timeline/snap.test.ts`. Expected: FAIL (chưa có module). Viết `snap.ts`. Expected: PASS.
2. Test `timeline-geometry.test.ts`: `test_geometry_us_to_px_roundtrip_at_zoom_levels`, `test_geometry_visible_items_only_in_viewport`. FAIL → viết → PASS.
3. Test `timeline-commands.test.ts`: `test_placeClip_sets_source_range_full_asset_and_snapped_start`, `test_moveItem_onto_occupied_range_rejected_VALIDATION_ERROR`, `test_trim_start_15_frames_end_10_frames_updates_source_in_out` (dữ liệu cho AC-012), `test_trim_beyond_source_duration_clamped`, `test_split_at_playhead_creates_two_clips_out1_equals_in2` (AC-013), `test_split_at_clip_edge_rejected_no_zero_length`, `test_delete_B_with_ripple_C_starts_at_A_end` (AC-014), `test_delete_without_ripple_leaves_gap`, `test_moveItem_textOverlay_and_cue_supported`. FAIL → viết `timeline-commands.ts` → PASS.
4. Test `undo-redo.test.ts`: `test_timeline_50_edits_undo50_equals_initial_redo50_equals_final` (AC-007; deep-equal state). FAIL nếu lệnh chưa đủ → PASS.
5. UI: `Timeline` (ruler, track rows, playhead, zoom, cuộn ngang ảo hoá), `TimelineItemView` (clip/text/cue; handle trim 2 đầu), `use-timeline-drag.ts` (pointer events, preview vị trí khi kéo, commit 1 lệnh khi thả), nhận drop `ASSET_DRAG_MIME`, `TrackHeader` (mute/khóa/ẩn), `ClipThumbnails`/`ClipWaveform` từ `useDerived`, `toolbar-actions.ts` (split, xoá, bật ripple, bật snap, thêm track, zoom), phím S/Delete/Cmd+Z/Cmd+Shift+Z (bỏ qua khi focus đang ở input).
6. E2E `tests/e2e/timeline/edit.spec.ts` (P03 chạy song song nên phase này tự đăng ký hook `timelineLoadProject(p)` gọi `projectStore.load`): `test_timeline_drag_clip_snaps_to_neighbor_edge`, `test_timeline_split_key_S_creates_two_clips`, `test_timeline_cmd_z_undoes_last_move`. Chạy `npm run test:e2e -- tests/e2e/timeline`. Expected: FAIL trước bước 5, PASS sau.
7. Perf `tests/perf/project-scale.spec.ts`: `test_perf_timeline_200clips_60min_drag_pointer_to_paint_le_100ms` (AC-040 phần kéo; đo `performance.now()` từ `pointermove` tới `requestAnimationFrame` kế tiếp sau commit hiển thị, p95 của 50 lần). Chạy `npm run test:perf -- tests/perf/project-scale.spec.ts`. Expected: in p95; PASS theo ngưỡng đã chốt.

## Todo List
- [ ] snap · [ ] geometry · [ ] commands (AC-011/013/014 state) · [ ] undo/redo AC-007
- [ ] UI timeline + drag + keys + toolbar · [ ] e2e · [ ] perf kéo 200 clip

## Success Criteria
- `npm run test:unit -- tests/unit/renderer/timeline` và `npm run test:e2e -- tests/e2e/timeline` PASS; AC-007, AC-011 PASS.
- p95 kéo 200 clip ≤ 100 ms trên máy chuẩn M2 16 GB (hoặc ngưỡng mới sau P00).

## Risk Assessment
- Re-render toàn timeline mỗi lần kéo → làm hỏng AC-040; chỉ state kéo tạm ở local, commit 1 lệnh khi thả; item memo theo `revision`.
- Ripple xoá trên track có crossfade (P12) → constraint store bắt; P12 bổ sung xử lý transition khi xoá.
- Phím tắt xung đột ô nhập chữ → kiểm `document.activeElement`.

## Conflict Prevention
- Chỉ ghi dưới `src/renderer/features/timeline/**`, `tests/**/timeline/**`, `tests/perf/project-scale.spec.ts`. Không sửa store (P01) hay media bin (P04); nhận asset qua `ASSET_DRAG_MIME`.

## Next Steps
- P09 kiểm thumbnail/waveform hiển thị thật (AC-010) khi P04 xong. P10, P11, P12 thêm lệnh riêng trong `features/<x>/` và dùng `ItemRef`.
