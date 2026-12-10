# Phase 12b — Crossfade + fade đen: hình học → export → preview → lệnh (AC-027, AC-028)

## Context Links
- Chỉ mục, D3-D8, bảng AC, quy trình mutant: `phase-12-color-adjust-and-transitions.md` · phase trước: `phase-12a-color-adjust-formula-validator-shader-inspector.md` · số đo: `reports/planner-261204-p12-refresh.md`
- FR-024, FR-025 · AC-027, AC-028 · `database/DATABASE_DESIGN.md:77-86,126-127`
- Mẫu: `deleteItemsCommand` (`src/renderer/features/timeline/commands/timeline-commands.ts:108-131`); `piecesOf` (`src/shared/export-compiler/video-clip-chain.ts:21-40`); `makeTransition` (`tests/unit/shared/export-compiler/segment-plan.test.ts:79-90`)

## Overview
- Priority P1 (FR-024 Must, FR-025 Should) · Status pending · Effort M (~4-5 ngày, 1 dev). Sau 12a (dùng lại file của 12a).
- Lát dọc: hình học → export `xfade`/`fade` → integration tuyệt đối → preview → lệnh → inspector → golden.

## Key Insights
- Đo (2026-12-04): chuỗi `clipSourceChain` của 2 fixture AC-027 (3 s mỗi bên) + `xfade=transition=fade:duration=1.000000:offset=2.000000` ⇒ rc 0, 150 khung, 5,0 s; không cần `settb` (cả hai đã qua `fps=30`).
- `xfade` khung k tính từ `offset`: trọng số B = k/N (k = 0 thuần A, k = N thuần B) ⇒ preview `opacity(to) = (t − to.start)/d`, `from` opacity 1 vẽ dưới (thứ tự start trong lane, `layers.ts:63-73`).
- `planSegments` cấm cắt trong (M−2d, M+d) của crossfade và (M−d, M+d) của fade (`segment-plan.ts:33-39`) ⇒ vùng chồng nằm trọn một đoạn; mảnh chứa fade-out có ≥ N khung, mảnh chứa fade-in bắt đầu đúng đầu clip.

## Requirements
- Functional: crossfade giữa clip và clip kề sau trên cùng track video (`to.start === clipEnd(from)` trước khi đặt), d ≤ min(A, B)/2 (store `TRANSITION_TOO_LONG`); fade từ đen ở đầu, về đen ở cuối, d ≤ clip; d ≥ 2 khung, làm tròn lưới khung; 0 = bỏ; xoá clip ⇒ xoá transition tham chiếu nó (D5, D7).
- Non-functional: SSIM ≥ 0,95 vùng chuyển cảnh (NFR-004); clip khác fps/res/codec export được (AC-027); file < 200 dòng.

## Interfaces
Consumes: từ 12a `applyEffectEdit`, `EffectsInspector.tsx`, `decodeYuvFrames`, `patchYuv`, `meanLuma`, `patchRgb`; `clipEndUs`, `clipDurationUs` (`timeline-index.ts:5-6`); `clipOnFrameGrid` (`frame-grid.ts:17`); `usToFrame`, `frameToUs`, `usToFfmpegTime` (`time.ts:17-36`); `GraphBuilder`; `TimelineIndex`; `EditCommand`, `projectStore`; `framesInRange`, `framesToUs` (`tests/golden/text-subtitle-cases.ts:23-28`).
Produces:
```ts
// src/shared/transition-geometry.ts
export interface ActiveCrossfade { id: string; fromClipId: string; toClipId: string; durationUs: number }
export function activeCrossfadesByTo(p: Pick<ProjectV1, 'clips' | 'transitions'>): Map<string, ActiveCrossfade>; // D5
export function fadeDurationUs(transitions: Transition[], clipId: string, kind: 'fadeFromBlack' | 'fadeToBlack'): number; // 0 = không có
export function fadeFrames(durationUs: number, fps: Fps): number; // usToFrame(d); < 2 ⇒ 0
export function blackFactorAtFrame(f: number, frames: number, inN: number, outN: number): number; // D4, 0..1
export function crossfadeWeightAt(tUs: number, toStartUs: number, durationUs: number): number; // kẹp [0,1]
// src/shared/export-compiler/stages/transition-stage.ts
export interface TrackSegment { label: string; durationUs: number; clipId: string | null; crossfadeInUs?: number } // phần chồng mảnh trước
export interface PieceSpan { frames: number; atClipStart: boolean; atClipEnd: boolean }
export function clipFadeFilters(clip: Clip, transitions: Transition[], fps: Fps, span: PieceSpan): string[];
export function joinTrackSegments(g: GraphBuilder, segs: TrackSegment[], _transitions: Transition[]): string; // chữ ký giữ
// src/renderer/features/effects/transition-commands.ts
export function nextAdjacentClip(p: ProjectV1, clipId: string): Clip | undefined;
export function setClipTransitionCommand(clipId: string, kind: TransitionKind, durationUs: number): EditCommand; // crossfade: clipId = from
```
`transitionStateAt` giữ chữ ký (`passes/transition-pass.ts:6`).

## Related Code Files
Create:
- `src/shared/transition-geometry.ts`, `src/renderer/features/effects/transition-commands.ts`
- `tests/unit/shared/transition-geometry.test.ts`, `tests/unit/shared/export-compiler/{transition-stage,compile-export-transitions}.test.ts`
- `tests/unit/renderer/effects/{transition-pass,transition-commands}.test.ts`, `tests/unit/renderer/timeline/delete-clip-drops-transitions.test.ts`
- `tests/integration/transitions/{crossfade-export,fade-black-export}.test.ts`

Modify:
- `src/shared/export-compiler/stages/transition-stage.ts:1-20` (cả file), `src/renderer/preview-engine/passes/transition-pass.ts:1-8` (cả file)
- `src/shared/export-compiler/video-clip-chain.ts:19-40` (`Piece` thêm `atStart/atEnd`; `piecesOf` nhận `Map` crossfade), `:52-70` (truyền `PieceSpan`, `crossfadeInUs`)
- `src/shared/export-compiler/filter-option-schema.ts` khối P12 của 12a: `xfade: { transition: ['fade'], duration: 'number', offset: 'number' }`, `fade: { t: ['in', 'out'], start_frame: 'number', nb_frames: 'number', color: ['black'] }`
- `src/renderer/features/timeline/commands/timeline-commands.ts:118` (+1 dòng trong `deleteItemsCommand`)
- File 12a: `EffectsInspector.tsx`, `locales/{vi,en}.json`, `tests/e2e/effects/effects-inspector.spec.ts`, `tests/golden/effects-transitions.spec.ts`

Không được sửa: danh sách "Không sửa" ở chỉ mục, lệnh khác trong `timeline-commands.ts`, mọi `toolbar-actions.ts`.

## Implementation Steps
1. **Hình học.** Tạo `tests/unit/shared/transition-geometry.test.ts`: `test_activeCrossfades_overlap_equals_duration_is_active`, `test_activeCrossfades_clips_moved_apart_inactive`, `test_blackFactor_fadein_n30_frame0_0_frame29_1`, `test_blackFactor_fadeout_n30_last_frame_0_frame_F_minus_30_is_1`, `test_blackFactor_both_fades_multiply`, `test_crossfadeWeight_frame15_of_30_is_0_5`, `test_fadeFrames_one_frame_returns_0`. Chạy `npm run test:unit -- tests/unit/shared/transition-geometry.test.ts`. Expected: FAIL (module chưa có). Viết `transition-geometry.ts` (công thức D4). Expected: PASS.
2. **Stage.** Tạo `tests/unit/shared/export-compiler/transition-stage.test.ts`: `test_clipFadeFilters_from_black_n30_emits_start_frame_0_nb_frames_29_color_black`, `test_clipFadeFilters_to_black_piece90_emits_start_frame_60_nb_frames_29`, `test_clipFadeFilters_piece_not_at_clip_start_emits_no_fade_in`, `test_joinTrack_crossfade_pair_emits_xfade_fade_duration_1_offset_2` (mảnh 3 s + 3 s, `crossfadeInUs` 1 s), `test_joinTrack_concat_xfade_concat_folds_xfade_then_one_concat` (offset tính từ đầu khối, không từ đầu đoạn), `test_joinTrack_graph_passes_validateFilterScript`. Chạy `npm run test:unit -- tests/unit/shared/export-compiler/transition-stage.test.ts`. Expected: FAIL. Thêm `xfade`, `fade` vào schema; viết `fade` theo D4 (bỏ khi N < 2 hoặc N > `span.frames`); join gộp cặp có `crossfadeInUs` bằng `xfade` (`offset` = độ dài khối − d), rồi một `concat` cho các khối. Expected: PASS.
3. **Mảnh export.** Tạo `tests/unit/shared/export-compiler/compile-export-transitions.test.ts`: `test_compileExport_crossfade_to_input_seeks_from_source_in_not_shifted_by_overlap` (`-ss` của input clip B = `sourceIn − nửa khung`), `test_compileExport_crossfade_segment_expectFrames_equals_window_frames`, `test_compileExport_stale_crossfade_emits_concat_without_xfade`, `test_compileExport_fade_clip_split_across_segments_fades_only_first_and_last_piece` (`segmentRule` nhỏ). Chạy `npm run test:unit -- tests/unit/shared/export-compiler`. Expected: FAIL. Sửa `video-clip-chain.ts`: `buildSegmentPass` lấy `activeCrossfadesByTo(i.project)`; trong `piecesOf`, clip có crossfade với mảnh trước và `cursor − startF === usToFrame(d)` ⇒ `f0 = startF`, không chèn gap, mảnh mang `crossfadeInUs = d`; `Piece` ghi `atStart = f0 === startF`, `atEnd = f1 === endF`; gọi `clipFadeFilters(p.clip, i.project.transitions, fps, { frames: p.f1 − p.f0, atClipStart: p.atStart, atClipEnd: p.atEnd })`. Expected: PASS (cả test compile cũ).
4. **Preview.** Tạo `tests/unit/renderer/effects/transition-pass.test.ts`: `test_transitionStateAt_crossfade_to_clip_frame15_opacity_0_5`, `test_transitionStateAt_crossfade_from_clip_opacity_1`, `test_transitionStateAt_fadeFromBlack_frame0_blackMix_1`, `test_transitionStateAt_fadeToBlack_last_frame_blackMix_1`, `test_transitionStateAt_stale_crossfade_opacity_1`. Chạy `npm run test:unit -- tests/unit/renderer/effects tests/unit/renderer/preview`. Expected: FAIL. Thân mới: `opacity = crossfadeWeightAt` cho `to` của crossfade hiệu lực, khác 1; `blackMix = 1 − blackFactorAtFrame(...)` (khung theo `clipOnFrameGrid`). Expected: PASS (`passes-stub.test.ts` vẫn PASS).
5. **Lệnh + xoá.** Tạo `tests/unit/renderer/effects/transition-commands.test.ts` (store thật): `test_setCrossfade_1s_shifts_next_and_later_clips_on_track_left_1s`, `test_setCrossfade_change_to_0_5s_shifts_right_0_5s`, `test_setCrossfade_0_removes_and_restores_positions`, `test_setCrossfade_longer_than_half_shorter_clip_rejected_project_unchanged`, `test_setCrossfade_no_adjacent_next_clip_throws`, `test_setFadeToBlack_twice_keeps_one_transition`, `test_setTransition_duration_snapped_to_frame_grid_min_2_frames`, `test_setCrossfade_one_undo_restores_positions`. Tạo `tests/unit/renderer/timeline/delete-clip-drops-transitions.test.ts`: `test_deleteItems_clip_with_fade_and_crossfade_removes_both_transitions_accepted`. Chạy `npm run test:unit -- tests/unit/renderer/effects tests/unit/renderer/timeline`. Expected: FAIL. Viết `transition-commands.ts`; thêm sau `timeline-commands.ts:118` một dòng lọc `d.transitions` bỏ mọi transition có `fromClipId` hoặc `toClipId` thuộc `gone` (dùng `refKey`). Expected: PASS (test timeline cũ vẫn PASS).
6. **AC-027 export.** Tạo `tests/integration/transitions/crossfade-export.test.ts` (timeout 600 000 ms): A = `coded-2160p30-hevc-vfr-60s.mp4` nguồn 0-3 s tại 0, B = `coded-1080p60-h264-10s.mp4` nguồn 0-3 s tại 2 s, crossfade 1 s, project 30 fps, preset 1080p.
   - `test_export_crossfade_4k_hevc30_to_1080p60_rc0_150_frames_duration_5s_pm_1_frame`
   - `test_export_crossfade_colour_A_patch_y_frame60_206_frame75_176_frame90_146_pm_3` (A có màu (0,2; 1,5; 0)).
   Chạy `npm run test:integration -- tests/integration/transitions/crossfade-export.test.ts`. Expected: PASS (đo tay: 205,7 / 175,9 / 146,0).
7. **AC-028 export.** Tạo `tests/integration/transitions/fade-black-export.test.ts`: clip `coded-1080p30-h264-10s.mp4` 0-3 s, fade từ đen 1 s + về đen 1 s. `test_export_fade_first_and_last_frame_mean_luma_le_20`, `test_export_fade_luma_non_decreasing_frames_0_29_non_increasing_frames_60_89` (`meanLuma` cả khung; khung 29 − khung 0 ≥ 80). Chạy `npm run test:integration -- tests/integration/transitions`. Expected: PASS.
8. **Inspector.** Thêm vào `EffectsInspector.tsx` 3 `NumberField` (giây, bước 0,1, 0 = tắt) gọi `applyEffectEdit(setClipTransitionCommand(...))`; ô crossfade chỉ bật khi `nextAdjacentClip` hoặc crossfade đã có; testid `effects-fade-in`, `effects-fade-out`, `effects-crossfade`; khoá locale vi/en. Thêm vào `effects-inspector.spec.ts`: `test_effects_inspector_crossfade_1s_shifts_next_clip_and_undo_restores` (project 2 clip kề: `makeScene()` đổi `clipB.timelineStartUs = 4_000_000`). Chạy `npm run e2e:locked -- tests/e2e/effects tests/e2e/text/toolbar-layout.spec.ts`. Expected: PASS.
9. **Hồi quy preview.** Chạy `npm run e2e:locked -- tests/e2e/preview`. Expected: PASS.
10. **Golden.** Thêm vào `effects-transitions.spec.ts`:
    - `test_golden_crossfade_4k_hevc30_to_1080p60_1s_project30_20_frames_in_transition_ssim_ge_095` (dự án bước 6 không màu; `sampleTimesUs = framesToUs(framesInRange(60, 90, 20))`; `min ≥ DEFAULT_MIN_SSIM`; `|exportDurationUs − 5 s| ≤ frameToUs(1, 30)`).
    - `test_golden_crossfade_colour_A_patch_rgb_frames_60_75_89_90` (A màu (0,2; 1,5; 1,5); preview và export `patchRgb(…, 960, 810)` ± 6 của (186,234,187), (157,197,157), (130,162,130), (128,160,128); SSIM ≥ 0,95).
    - `test_golden_fade_black_frames_1_15_28_61_75_88_ssim_ge_095_patch_rgb` (dự án bước 7; khung 15 ± 5 của (66,83,66), khung 75 ± 5 của (62,77,62)).
    Sọc động ở các khung này nằm x ≤ 630 (`frame-code.mjs:34-37`). Chạy `node scripts/build-tools/with-out-lock.mjs -- npm run test:golden -- tests/golden/effects-transitions.spec.ts tests/golden/baseline-cuts.spec.ts`. Expected: PASS.
11. **Mutant** (quy trình ở chỉ mục):

    | # | Sửa trong bản copy | Test phải FAIL |
    |---|---|---|
    | M4 | fade-out `start_frame = F − N` → `F − N + 1` | `npm run test:unit -- tests/unit/shared/export-compiler/transition-stage.test.ts`; `npm run test:integration -- tests/integration/transitions/fade-black-export.test.ts` |
    | M5 | `offset` + 1 khung | stage unit; `npm run test:integration -- tests/integration/transitions/crossfade-export.test.ts` |
    | M6 | `piecesOf` bỏ nhánh chồng | `npm run test:unit -- tests/unit/shared/export-compiler/compile-export-transitions.test.ts` |
    | M7 | `opacity = 1 − weight` | `npm run test:unit -- tests/unit/renderer/effects/transition-pass.test.ts` |
    | M8 | lệnh crossfade không dồn clip | `npm run test:unit -- tests/unit/renderer/effects/transition-commands.test.ts` |
    | M9 | bỏ dòng lọc transition trong `deleteItemsCommand` | `npm run test:unit -- tests/unit/renderer/timeline/delete-clip-drops-transitions.test.ts` |
    | M10 | `activeCrossfadesByTo` bỏ kiểm chồng `=== durationUs` | `npm run test:unit -- tests/unit/shared/transition-geometry.test.ts` |
12. Cổng: `npm run typecheck`, `npm run lint`, `npm run test:unit`, `npm run test:integration -- tests/integration/transitions tests/integration/export`, `npm run gate:release`. Expected: rc 0.

## Todo List
- [ ] 1 hình học · [ ] 2 stage · [ ] 3 mảnh export · [ ] 4 preview · [ ] 5 lệnh + xoá · [ ] 6 AC-027 · [ ] 7 AC-028
- [ ] 8 inspector + e2e · [ ] 9 e2e preview · [ ] 10 golden · [ ] 11 mutant · [ ] 12 cổng

## Success Criteria
- Bước 12 rc 0; AC-027, AC-028 PASS theo bảng ở chỉ mục; M4-M10 đều FAIL trên bản copy; `shasum -c` toàn `OK`.

## Risk Assessment
- Pool preview 2 `<video>`/track: crossfade d < 1 s + preroll clip sau (`frame-plan.ts:10`) có thể cần 3 ⇒ giật ở cú cắt sau. Ngoài AC; P14 đo AC-015 có crossfade.
- Trim mép clip đang crossfade ⇒ store từ chối `CLIP_OVERLAP`; dời rời nhau ⇒ crossfade thôi hiệu lực (D5, Q4).
- Audio hai clip cộng nhau trong vùng chồng (D8), có thể vỡ tiếng nếu cả hai lớn (Q3).

## Security Considerations
- `xfade`/`fade` chỉ nhận số compiler tính và enum; không chuỗi người dùng; S-01 kiểm lại.

## Rollback
- Revert commit 12b (kể cả dòng `deleteItemsCommand`). Project có transition vẫn hợp lệ; export cắt cứng như trước, độ dài giữ A + B − d.

## Bổ sung 2026-12-07 (owner duyệt)
Create thêm: `tests/unit/shared/export-compiler/validate-filter-script-lutyuv-hostile.test.ts` (< 200 dòng; KHÔNG thêm vào `validate-filter-script.test.ts` đang 199 dòng).
- Hàng hostile `lutyuv` phải bị từ chối: phần nguyên C rỗng (`.500000`, V3f); dấu K là `.` (V6d); chữ số không ASCII phía K (`١`, VU2); ký tự lạ ở vị trí dấu thập phân phía C và K (VDOT, VDOT2).
- Test lúc chạy ép đuôi `valueAllowed` từ chối kind chuỗi lạ (`vi.doMock` schema có kind giả). Mutant `return true` / `return unhandled` ở đuôi phải đỏ khi đứng một mình.
Sửa thêm trong file đã sở hữu:
- `filter-option-schema.ts:4-6`: comment đúng 4 loại kind + điều kiện D2 (neo `^$`, không dấu tách/khoảng trắng, chỉ ASCII, độ dài chặn, test hostile, security-auditor duyệt).
- `tests/golden/effects-transitions.spec.ts`: `checkCase` assert số khung đo > 0 và đúng số mong đợi (N1); thêm patch đỏ tươi vào ca màu để mutant H1b2 (hằng V 1,402 thay 1,5748) đỏ.
- Test thứ tự "màu trước fade" trong `transition-stage.test.ts` hoặc `compile-export-transitions.test.ts`: mutant X1b (màu áp sau `clipFadeFilters`) phải đỏ khi fade đã thật.
Mutant bổ sung cho bước 11: V3f, V6d, VU2, VDOT, VDOT2, đuôi fail-open, H1b2, X1b — đều FAIL trên bản copy.

## Vòng sửa 1 (owner duyệt 2026-12-07)
- OWNED thêm `tests/unit/renderer/timeline/timeline-commands-delete-tracks.test.ts`: thay test từ chối xoá clip có transition bằng test kỳ vọng `ok` + transition bị bỏ; bỏ biến `code` thừa (H1).
- M2: chỗ cắt đoạn export không được rơi trong vùng fade, hoặc fade export phải khớp preview; có test.
- Q5 giữ: fade từng clip áp trước khi trộn crossfade.
- M2 (owner duyệt 2026-12-07): OWNED thêm `src/shared/export-compiler/segment-plan.ts` (`forbiddenZones` :34-39) và `tests/unit/shared/export-compiler/export-fade-segment-cuts.test.ts`. Q-B → T-064.
