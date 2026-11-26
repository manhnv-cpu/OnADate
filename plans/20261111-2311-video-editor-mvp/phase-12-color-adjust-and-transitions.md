# Phase 12 — Chỉnh màu (brightness/contrast/saturation) + crossfade + fade đen

## Context Links
- FR-023, FR-024, FR-025 · NFR-004 · AC-026, 027, 028 · R-001 · OQ-016 · ADR-004
- `database/DATABASE_DESIGN.md` Effect, Transition, Constraints · `requirements/FRD.md` Edge cases (crossfade dài, khác fps/res) · researcher Q5 (`xfade` yêu cầu CFR, cùng res/pix_fmt/timebase)
- Báo cáo spike: filter màu + công thức đã chọn · phase-07 (`color-adjust-pass.ts`, `transition-pass.ts` stub) · phase-08 (`color-adjust-stage.ts`, `transition-stage.ts` stub) · phase-09 (`runGoldenCase`)

## Overview
- Priority P1 (FR-024 Must; FR-023, FR-025 Should) · Status pending · Effort M (1 dev, ~2 tuần). Song song P10, P11.
- Lát dọc: chọn clip → chỉnh màu/reset → preview shader → export filter LGPL cùng công thức; chọn 2 clip kề → crossfade → preview trộn → export `xfade`; fade từ/về đen.

## Key Insights
- FFmpeg chỉnh màu trên YUV; shader nhận RGB từ `<video>`. Shader phải đổi RGB → YUV (BT.709, limited range như proxy), áp đúng công thức filter, đổi ngược. Viết công thức 1 lần dạng số liệu trong `src/shared/color-adjust-formula.ts`, sinh cả chuỗi filter lẫn hằng số GLSL.
- Crossfade theo ngữ nghĩa `xfade`: `to.timelineStartUs = from end − durationUs`; thêm crossfade dồn `to` và các item sau trên track sang trái `durationUs` (AC-027: thời lượng = A + B − 1 s).
- Preview crossfade = opacity của `to` tăng tuyến tính trong vùng chồng = `xfade transition=fade`.
- **Export theo đoạn (P08, OQ-010 chốt 2026-11-24):** chữ ký `colorAdjustFilters`, `clipFadeFilters`, `joinTrackSegments` giữ nguyên (`phase-08-export-pipeline-core.md:50-53`), nhưng compiler gọi chúng cho từng cửa sổ: clip đã cắt theo cửa sổ và chỉ transition nằm trong cửa sổ (`phase-08-segment-export.md:88`) ⇒ offset `xfade` tính từ đầu cửa sổ. `planSegments` không cắt trong [mốc − d, mốc + d] của transition hay vùng fade clip (`:16`) ⇒ một transition/fade không bao giờ bị chia đôi. P12 không sửa `segment-plan.ts` (P08 sở hữu); vùng ±d giữ nguyên.

## Requirements
- Functional: `brightness` -1…1, `contrast` 0…2, `saturation` 0…3, reset về 0/1/1 (AC-026); crossfade giữa 2 clip kề cùng track, `durationUs ≤ min(len A, len B)/2`; fade from black ở đầu clip, fade to black ở cuối, ≤ độ dài clip; xoá clip có transition → xoá transition theo.
- Non-functional: SSIM preview vs export ≥ 0,95 (AC-026, AC-027 vùng chuyển cảnh); khung đầu/cuối fade luma Y ≤ 20, đơn điệu trong 1 s (AC-028); clip khác fps/res/codec vẫn export được (AC-027).

## Interfaces
Consumes: `COLOR_ADJUST_GLSL`, `colorAdjustUniforms`, `transitionStateAt` stub (P07); `colorAdjustFilters`, `clipFadeFilters`, `joinTrackSegments`, `TrackSegment`, `GraphBuilder` stub (P08; chữ ký không đổi, đầu vào theo cửa sổ đoạn); `runGoldenCase` (P09); `projectStore`, `EditCommand`, `InspectorSection`, `ToolbarAction`, `checkProjectConstraints`, `Effect`, `Transition`, `Clip` (P01); `deleteItemsCommand` (P05).
Produces:
```ts
// src/shared/color-adjust-formula.ts
ColorParams = { brightness: number; contrast: number; saturation: number }
colorAdjustYuv(y: number, u: number, v: number, p: ColorParams): [number, number, number]   // tham chiếu, 0..255 limited
colorAdjustFilterString(p: ColorParams): string   // chuỗi filter LGPL đã chọn ở spike
// src/renderer/features/effects/effects-commands.ts
setColorAdjustCommand(clipId: string, p: ColorParams): EditCommand; resetColorAdjustCommand(clipId: string): EditCommand
addTransitionCommand(t: { kind: Transition['kind']; fromClipId: string | null; toClipId: string | null; durationUs: number }): EditCommand
setTransitionDurationCommand(id: string, durationUs: number): EditCommand; removeTransitionCommand(id: string): EditCommand
```

## Related Code Files
- Modify (stub P07/P08): `src/renderer/preview-engine/passes/{color-adjust-pass,transition-pass}.ts`, `src/shared/export-compiler/stages/{color-adjust-stage,transition-stage}.ts`.
- Create: `src/shared/color-adjust-formula.ts`, `src/renderer/features/effects/{effects-commands.ts,inspector-section.tsx,toolbar-actions.ts,locales/vi.json,locales/en.json}`, `tests/unit/shared/color-adjust-formula.test.ts`, `tests/unit/shared/export-compiler/{color-adjust-stage,transition-stage}.test.ts`, `tests/unit/renderer/effects/*.test.ts`, `tests/e2e/effects/*.spec.ts`, `tests/integration/transitions/{fade-black,color-formula-ffmpeg}.test.ts`, `tests/golden/effects-transitions.spec.ts`.

## Implementation Steps
Lệnh là script npm do P01 định nghĩa.
1. Test `color-adjust-formula.test.ts`: `test_colorFormula_defaults_identity`, `test_colorFormula_filter_string_uses_only_lgpl_filter_from_spike` (không chứa `eq` nếu spike ghi `eq` không có), và ở `tests/integration/transitions/color-formula-ffmpeg.test.ts`: `test_colorFormula_matches_ffmpeg_on_16_solid_patches` (PNG màu đặc → `ffmpeg -vf <filter>` → so `colorAdjustYuv`, lệch ≤ 2/255). Chạy `npm run test:unit -- tests/unit/shared/color-adjust-formula.test.ts` và `npm run test:integration -- tests/integration/transitions/color-formula-ffmpeg.test.ts`. Expected: FAIL. Viết formula. Expected: PASS.
2. Test `color-adjust-stage.test.ts`: `test_colorStage_default_effect_emits_nothing`, `test_colorStage_nondefault_emits_formula_filter`. FAIL → thay thân `colorAdjustFilters` → PASS.
3. Thay `COLOR_ADJUST_GLSL` + `colorAdjustUniforms` bằng chuyển RGB→YUV(BT.709 limited)→công thức→RGB. E2E `tests/e2e/effects/color.spec.ts`: `test_colorShader_vs_ffmpeg_16_solid_patches_max_diff_le_3`, `test_inspector_color_reset_restores_0_1_1` (AC-026 reset). Chạy `npm run test:e2e -- tests/e2e/effects`. Expected: FAIL trước, PASS sau.
4. Test `effects-commands.test.ts`: `test_addCrossfade_shifts_to_clip_and_following_left_by_duration`, `test_addCrossfade_longer_than_half_shorter_clip_rejected`, `test_addFadeFromBlack_longer_than_clip_rejected`, `test_deleteClip_with_transition_removes_transition`, `test_crossfade_undo_restores_positions`. FAIL → viết commands (xoá transition kèm theo khi xoá clip qua lệnh bọc `deleteItemsCommand`) → PASS.
5. Test `transition-pass` trong `tests/unit/renderer/effects/transition-pass.test.ts`: `test_transitionStateAt_crossfade_midpoint_to_opacity_0_5`, `test_transitionStateAt_fadeToBlack_last_frame_blackMix_1`. FAIL → thay thân → PASS.
6. Test `transition-stage.test.ts`: `test_joinTrack_crossfade_emits_xfade_fade_with_offset_len_minus_duration`, `test_joinTrack_mixed_concat_and_xfade_offsets_accumulate`, `test_clipFadeFilters_from_black_emits_fade_in_color_black`, `test_joinTrack_first_clip_cut_at_window_start_xfade_offset_window_local` (clip đầu bị cắt ở mép cửa sổ ⇒ offset = độ dài phần trong cửa sổ − d). FAIL → thay thân `joinTrackSegments`, `clipFadeFilters` → PASS.
7. UI: inspector clip (3 slider + Reset), inspector transition (độ dài); toolbar "Crossfade với clip sau", "Fade từ đen", "Fade về đen".
8. Integration `tests/integration/transitions/fade-black.test.ts`: `test_export_fade_from_to_black_first_last_frame_luma_le_20_monotonic_1s` (AC-028; luma trung bình từng khung: giải mã `-vf scale=32:18,format=gray -f rawvideo -pix_fmt gray -` rồi tính trung bình bằng JS, cùng kiểu `forEachGrayFrame` của `scripts/fixtures/fixture-verify.mjs`). Chạy `npm run test:integration -- tests/integration/transitions`. Expected: PASS.
9. Golden `tests/golden/effects-transitions.spec.ts`: `test_golden_color_adjust_20_frames_ssim_ge_095` (AC-026), `test_golden_crossfade_4k_hevc30_to_1080p60_project30_duration_A_plus_B_minus_1s_ssim_ge_095_in_transition` (AC-027; `ffprobe` thời lượng + 20 khung trong vùng chuyển cảnh). Chạy `npm run test:golden -- tests/golden/effects-transitions.spec.ts`. Expected: PASS.

## Todo List
- [ ] công thức màu + kiểm FFmpeg · [ ] color stage · [ ] shader + e2e reset · [ ] commands transition
- [ ] transition pass · [ ] transition stage (xfade/fade) · [ ] UI · [ ] AC-028 · [ ] golden AC-026/027

## Success Criteria
- `npm run test:unit -- tests/unit/shared/export-compiler tests/unit/renderer/effects`, `npm run test:e2e -- tests/e2e/effects`, `npm run test:integration -- tests/integration/transitions`, `npm run test:golden -- tests/golden/effects-transitions.spec.ts` PASS; AC-026, 027, 028 PASS.

## Risk Assessment
- Filter LGPL thay `eq` không có tham số saturation tương đương → dùng `hue=s=`; công thức kiểm bằng 16 mảng màu (bước 1) trước khi viết shader.
- `xfade` lỗi khi timebase khác → mọi clip đã qua `fps=<fps>,format=yuv420p,setsar=1` (P08); thêm `settb=1/<fps>` nếu test bước 6 trên FFmpeg thật báo lỗi.
- Dồn clip khi thêm crossfade làm lệch text/cue người dùng căn theo hình → chỉ dồn item cùng track (đúng FR-024); ghi giới hạn đã biết.

## Security Considerations
- Filter graph (T-014, finding N1): `lutyuv`, `hue`, `xfade`, `fade` nhận số và enum (`transition=` lấy từ danh sách cố định của `Transition['kind']`); graph chỉ dựng từ giá trị có kiểu, chữ người dùng không bao giờ vào giá trị option của filter (chữ được vẽ thành PNG ở P10). Biểu thức `lutyuv=y=` phải chỉ ghép từ số đã kiểm `Number.isFinite` và kẹp khoảng, không từ chuỗi người dùng. `ssim` chỉ dùng trong golden test và app không đặt `stats_file` (tuỳ chọn này ghi file); `security-auditor` quyết định giữ `ssim` trong bản phát hành.
- Binary không có filter in số liệu ra log hay file (`metadata`, `ametadata` và các filter thống kê đi kèm): đo độ sáng/âm lượng trong test phải giải mã ra rawvideo/PCM rồi tính bằng JS (như `scripts/fixtures/fixture-verify.mjs`).

## Conflict Prevention
- Song song P10/P11: chỉ sửa `color-adjust-pass.ts`, `transition-pass.ts`, `color-adjust-stage.ts`, `transition-stage.ts`; tạo `features/effects/**`, `src/shared/color-adjust-formula.ts`, test effects.
