# Phase 12a — Chỉnh màu: công thức dùng chung → validator → export → shader → inspector (AC-026)

## Context Links
- Chỉ mục, D1-D8, bảng AC, quy trình mutant: `phase-12-color-adjust-and-transitions.md` · bằng chứng + số đo: `reports/planner-261204-p12-refresh.md`
- FR-023 · AC-026 · `database/DATABASE_DESIGN.md:68-75` · spike công thức `reports/fullstack-developer-261112-spike-wave1-ffmpeg.md:65-84`
- Mẫu code: lệnh `src/renderer/features/text/text-commands.ts`; action + notice `src/renderer/features/text/text-actions.ts:12,45-49`; section `src/renderer/features/subtitles/inspector-section.tsx`; ô số `NumberField` (`src/renderer/features/text/fields.tsx:117`); test lệnh qua store thật `tests/unit/renderer/text/text-commands.test.ts:7-13`; golden `tests/golden/baseline-cuts.spec.ts`; export không Electron `tests/integration/export/export-harness.ts`

## Overview
- Priority P1 (FR-023 Should, khoá R-001) · Status pending · Effort M (~3-4 ngày, 1 dev). Bất định: shader khớp khung gốc (đo ở bước 10).
- Lát dọc: công thức → validator nhận `lutyuv` → stage export → integration đo YUV tuyệt đối → shader + uniform → lệnh + section `effects` → e2e Reset → golden SSIM + RGB tuyệt đối.

## Requirements
- Functional (FR-023): brightness −1…1, contrast 0…2, saturation 0…3 (`project-schema-defs.ts:85-91`); Reset về (0, 1, 1); chỉ clip trên track video; mỗi clip tối đa 1 `ColorAdjustEffect`; tham số mặc định ⇒ `effects: []`.
- Non-functional: SSIM preview vs export ≥ 0,95 (NFR-004); graph qua `validateFilterScript`; không IPC, không dependency mới; file < 200 dòng.

## Interfaces
Consumes (có sẵn): `Effect`, `ColorAdjustEffect`, `Clip`, `ProjectV1` (`project-types.ts:75-97`); `validateFilterScript`; `EditCommand`, `projectStore`, `createProjectStore`; `InspectorSection`; `timelineUi`; `NumberField`; `setupExportHarness`; `runGoldenCase`, `DEFAULT_MIN_SSIM`, `evenSampleTimesUs`; `makeProject`, `makeTrack`, `makeClip` (`tests/support/project-builder.ts`).
Produces (12b dùng nguyên văn):
```ts
// src/shared/color-adjust-formula.ts
export interface ColorParams { brightness: number; contrast: number; saturation: number }
export const DEFAULT_COLOR: ColorParams; // { brightness: 0, contrast: 1, saturation: 1 }
export function colorParamsOf(effects: Effect[]): ColorParams; // effect colorAdjust đầu tiên, không có ⇒ DEFAULT_COLOR
export function isDefaultColor(p: ColorParams): boolean;
export function assertColorParams(p: ColorParams): void; // ngoài khoảng / không hữu hạn ⇒ RangeError
export function adjustYuv8(y: number, u: number, v: number, p: ColorParams): [number, number, number];
export function colorFilterParts(p: ColorParams): string[]; // [] | ['lutyuv=y=…'] | ['hue=s=…'] | cả hai
// src/shared/export-compiler/filter-option-schema.ts (dòng 7)
export type FilterOptionKind = 'number' | 'size' | 'lutyuv-linear' | readonly string[];
// src/renderer/features/effects/effects-commands.ts
export function setColorAdjustCommand(clipId: string, p: ColorParams): EditCommand;
export function resetColorAdjustCommand(clipId: string): EditCommand;
// src/renderer/features/effects/effects-actions.ts
export function applyEffectEdit(cmd: EditCommand): boolean; // false + notice 'effects.notice.rejected'
// tests/golden/effects-pixels.ts
export function patchRgb(png: string, x: number, y: number, size?: number): [number, number, number]; // trung bình miếng size×size (mặc định 8)
// tests/integration/transitions/frame-analysis.ts
export function decodeYuvFrames(file: string, width: number, height: number): Buffer[]; // yuv420p từng khung
export function patchYuv(frame: Buffer, width: number, height: number, x: number, y: number): [number, number, number]; // Y 8×8, U/V 4×4
export function meanLuma(frame: Buffer, width: number, height: number): number;
```
Công thức (`adjustYuv8`, nguồn duy nhất): `Y' = clamp(trunc((Y−128)·C + K), 0, 255)`, `K = 128 + 255·B`; `U',V' = clamp(round(128 + S·(U−128)), 0, 255)`. `colorFilterParts`: `lutyuv=y=(val-128)*<C.toFixed(6)><+|-><|K|.toFixed(6)>` khi B ≠ 0 hoặc C ≠ 1; `hue=s=<S.toFixed(6)>` khi S ≠ 1.

## Related Code Files
Create:
- `src/shared/color-adjust-formula.ts`
- `src/renderer/features/effects/{effects-commands.ts,effects-actions.ts,EffectsInspector.tsx,inspector-section.tsx}`, `src/renderer/features/effects/locales/{vi,en}.json`
- `tests/unit/shared/color-adjust-formula.test.ts`, `tests/unit/shared/export-compiler/color-adjust-stage.test.ts`
- `tests/unit/renderer/effects/{color-adjust-pass,effects-commands,effects-actions}.test.ts`
- `tests/integration/transitions/{frame-analysis.ts,color-formula-ffmpeg.test.ts,color-adjust-export.test.ts}`
- `tests/e2e/effects/effects-inspector.spec.ts`, `tests/golden/{effects-pixels.ts,effects-transitions.spec.ts}`

Modify:
- `src/shared/export-compiler/filter-option-schema.ts:7` (kind mới) + chèn sau `:17` khối `// video colour + transitions (P12)` với `lutyuv: { y: 'lutyuv-linear' }`, `hue: { s: 'number' }` (file chung P11, xem chỉ mục)
- `src/shared/export-compiler/validate-filter-script.ts:12-13` (+ hằng regex), `:61-65` (+1 nhánh trước `kind.includes`)
- `src/shared/export-compiler/stages/color-adjust-stage.ts:1-6` (cả file), `src/renderer/preview-engine/passes/color-adjust-pass.ts:1-12` (cả file)
- `src/renderer/preview-engine/gl-shaders.ts:36` (D3)
- `tests/unit/shared/export-compiler/validate-filter-script.test.ts` (+3 test)

Không được sửa: danh sách "Không sửa" ở chỉ mục, cộng `features/{timeline,text,subtitles,audio}/**` (chỉ import), mọi `toolbar-actions.ts`, `stages/transition-stage.ts`, `passes/transition-pass.ts`, `video-clip-chain.ts` (12b).

## Implementation Steps
Điều kiện integration/golden: `vendor/ffmpeg/bin/ffmpeg` và `tests/fixtures/media/generated/coded-1080p30-h264-10s.mp4` có sẵn (thiếu: `npm run ffmpeg:build`, `npm run fixtures:gen`).

1. **Công thức.** Tạo `tests/unit/shared/color-adjust-formula.test.ts`: `test_colorFormula_default_is_default_and_emits_no_filter`, `test_colorFormula_adjustYuv8_y146_u117_v115_b02_c15_s15_returns_206_112_109`, `test_colorFormula_adjustYuv8_clamps_y_0_255_truncates`, `test_colorFormula_contrast_only_emits_lutyuv_without_hue`, `test_colorFormula_negative_offset_written_with_minus_sign` (B = −1, C = 1,8 ⇒ `lutyuv=y=(val-128)*1.800000-127.000000`), `test_colorFormula_out_of_range_param_throws_RangeError`. Chạy `npm run test:unit -- tests/unit/shared/color-adjust-formula.test.ts`. Expected: FAIL (module chưa có). Viết `color-adjust-formula.ts`. Expected: PASS.
2. **Validator.** Thêm vào `validate-filter-script.test.ts`: `test_validateFilterScript_lutyuv_linear_and_hue_s_accepted`, `test_validateFilterScript_lutyuv_value_quoted_or_extra_tokens_rejected` (4 giá trị: `'(val-128)*1.000000+0.000000'`, `(val-128)*1.000000+0.000000:u=val`, `clip(val,0,255)`, `(val-128)*1+0` ⇒ `value-not-allowed`), `test_validateFilterScript_enum_option_equal_to_kind_name_rejected` (`format=pix_fmts=lutyuv-linear` ⇒ `value-not-allowed`). Chạy `npm run test:unit -- tests/unit/shared/export-compiler/validate-filter-script.test.ts`. Expected: FAIL (`filter-not-allowed`). Sửa dòng 7 schema, thêm 2 khoá, thêm:
   ```ts
   const LUTYUV_LINEAR = /^\(val-128\)\*\d+\.\d{6}[+-]\d+\.\d{6}$/;
   if (kind === 'lutyuv-linear') return LUTYUV_LINEAR.test(value);
   ```
   Expected: PASS, gồm `filter-policy.test.ts` (`lutyuv`, `hue` bật, không test-only).
3. **Stage export.** Tạo `tests/unit/shared/export-compiler/color-adjust-stage.test.ts`: `test_colorStage_no_effect_emits_nothing`, `test_colorStage_default_values_effect_emits_nothing`, `test_colorStage_nondefault_emits_lutyuv_then_hue`, `test_colorStage_compiled_graph_passes_validateFilterScript` (qua `compileExport` với clip có effect, `result.ok === true`). Chạy `npm run test:unit -- tests/unit/shared/export-compiler`. Expected: FAIL (stub `[]`). Thân mới: `colorFilterParts(colorParamsOf(effects))`. Expected: PASS (gồm `compile-export.test.ts:153`, vẫn từ chối `hue=/s=…`).
4. **Helper đo.** Tạo `tests/integration/transitions/frame-analysis.ts` (vendored ffmpeg `-f rawvideo -pix_fmt yuv420p -` ra stdout; file ở `tests/integration/` vì cần `node:child_process`, `tsconfig.web.json:12`).
5. **Công thức vs FFmpeg.** Tạo `tests/integration/transitions/color-formula-ffmpeg.test.ts`: `test_colorFormula_matches_vendored_lutyuv_hue_on_ramp_y_exact_uv_le_1` — Arrange khung yuv420p 256×2 (Y = 0..255, U/V ramp) trong test, đưa vào `-f rawvideo -pix_fmt yuv420p -s 256x2 -i pipe:0` (đã đo: `-i -` bị từ chối `Protocol not found`); 6 bộ (B,C,S): (0,1;1,3;1,7) (−0,3;0,5;0,5) (0,5;2;3) (−1;0;0) (1;2;0) (0;1,25;1); `-vf colorFilterParts(p).join(',')`. Assert Y lệch 0, U/V ≤ 1. Chạy `npm run test:integration -- tests/integration/transitions/color-formula-ffmpeg.test.ts`. Expected: PASS (đo 2026-12-04: Y lệch 0 với trunc + kẹp 0..255; `hue` ≤ 1).
6. **AC-026 export tuyệt đối.** Tạo `tests/integration/transitions/color-adjust-export.test.ts`: `test_export_color_b02_c15_s15_patch_960_810_yuv_206_112_108_pm_3` — V1 = `coded-1080p30-h264-10s.mp4` nguồn 0-3 s tại 0, effect (0,2; 1,5; 1,5), preset 1080p; `decodeYuvFrames`; khung 15, 45, 75: `patchYuv(…, 960, 810)` trong ±3 của (206, 112, 108); thêm export không effect cùng khung = (146, 117, 115) ± 3. Chạy `npm run test:integration -- tests/integration/transitions/color-adjust-export.test.ts`. Expected: PASS.
7. **Shader.** Tạo `tests/unit/renderer/effects/color-adjust-pass.test.ts`: `test_colorAdjustUniforms_takes_first_colorAdjust_effect`, `test_colorAdjustUniforms_no_effect_returns_0_1_1`, `test_COLOR_ADJUST_GLSL_has_bt709_coefficients_and_identity_shortcut` (chứa `0.2126`, `0.7152`, `0.0722`, nhánh `bcs == vec3(0.0, 1.0, 1.0)`). Chạy `npm run test:unit -- tests/unit/renderer/effects tests/unit/renderer/preview`. Expected: FAIL. Viết `color-adjust-pass.ts`: RGB → YCbCr BT.709 limited (thang 0..255), `round` Y/U/V, áp công thức `adjustYuv8` (trunc qua `floor` sau kẹp ≥ 0), về RGB, kẹp [0,1]. Đổi `gl-shaders.ts:36` thành `vec3 rgb = colorAdjust(inside ? c.rgb : vec3(0.0), uBcs);`. Expected: PASS (`passes-stub.test.ts` vẫn PASS).
8. **Lệnh + action.** Tạo `tests/unit/renderer/effects/effects-commands.test.ts` (store thật): `test_setColorAdjust_nondefault_adds_single_effect_one_undo_step`, `test_setColorAdjust_twice_keeps_one_effect`, `test_setColorAdjust_default_values_clears_effects`, `test_resetColorAdjust_restores_0_1_1`, `test_setColorAdjust_out_of_range_throws_project_unchanged`, `test_setColorAdjust_clip_on_audio_track_throws`. Tạo `effects-actions.test.ts`: `test_applyEffectEdit_rejected_sets_notice_effects_notice_rejected`, `test_applyEffectEdit_ok_clears_notice`. Chạy `npm run test:unit -- tests/unit/renderer/effects`. Expected: FAIL. Viết hai file (notice như `text-actions.ts:12`). Expected: PASS.
9. **Inspector + e2e.** Viết `EffectsInspector.tsx` + `inspector-section.tsx` (`id: 'effects', order: 40`, áp khi chọn clip trên track video): 3 `NumberField` (bước 0,05), nút Reset; testid `effects-inspector`, `effects-brightness`, `effects-contrast`, `effects-saturation`, `effects-reset`; class `tx-section` (import `../text/text.css`). Khoá `effects.*` ở cả `vi.json`, `en.json`. Tạo `tests/e2e/effects/effects-inspector.spec.ts`: `test_effects_inspector_set_colour_then_reset_restores_0_1_1_and_undo` (`openProject` + `makeScene()` của `tests/e2e/timeline/timeline-helpers.ts:21-35`, click clip A, điền 3 ô, đọc `currentProject`, Reset ⇒ `colorParamsOf` = (0,1,1), `Meta+z` ⇒ giá trị trước Reset). Chạy `npm run test:unit -- tests/unit/renderer` rồi `npm run e2e:locked -- tests/e2e/effects tests/e2e/text/toolbar-layout.spec.ts`. Expected: PASS (D6: toolbar không đổi).
10. **Golden AC-026.** Tạo `tests/golden/effects-pixels.ts` (`patchRgb`: vendored ffmpeg `crop=8:8:x:y`, `-f rawvideo -pix_fmt rgb24 -`) và `tests/golden/effects-transitions.spec.ts`: `test_golden_color_b02_c15_s15_1080p_20_frames_ssim_ge_095_patch_rgb_186_234_187` — dự án như bước 6, `keepArtifacts: true`, mẫu `evenSampleTimesUs(3 s, 20, 30)` (khung 1..88: sọc động ở x = 7n ≤ 616, không đè (960,810)); assert `min ≥ DEFAULT_MIN_SSIM`; mọi mẫu: `patchRgb` preview và export trong ±5 của (186, 234, 187) (đo export 2026-12-04: (185-187, 234-235, 187)). Chạy `node scripts/build-tools/with-out-lock.mjs -- npm run test:golden -- tests/golden/effects-transitions.spec.ts tests/golden/baseline-cuts.spec.ts`. Expected: PASS (baseline không lùi vì D3 chỉ đổi khi `bcs` ≠ mặc định).
11. **Mutant** (quy trình ở chỉ mục):

    | # | Sửa trong bản copy | Test phải FAIL |
    |---|---|---|
    | M1 | `adjustYuv8`: `(y-128)` → `y` | `npm run test:unit -- tests/unit/shared/color-adjust-formula.test.ts` |
    | M2 | `colorFilterParts` bỏ kiểm `isDefaultColor` | `npm run test:unit -- tests/unit/shared/export-compiler/color-adjust-stage.test.ts` |
    | M3a | `LUTYUV_LINEAR` → `/.*/` | `npm run test:unit -- tests/unit/shared/export-compiler/validate-filter-script.test.ts` |
    | M3b | xoá nhánh `kind === 'lutyuv-linear'` | cùng lệnh M3a |
12. Cổng: `npm run typecheck`, `npm run lint`, `npm run test:unit`, `npm run test:integration -- tests/integration/transitions tests/integration/export`, `npm run gate:release`. Expected: rc 0.

## Todo List
- [ ] 1 công thức · [ ] 2 validator · [ ] 3 stage · [ ] 4-5 helper + so FFmpeg · [ ] 6 export tuyệt đối
- [ ] 7 shader · [ ] 8 lệnh + action · [ ] 9 inspector + e2e · [ ] 10 golden · [ ] 11 mutant · [ ] 12 cổng

## Success Criteria
- Bước 12 rc 0; AC-026 PASS theo bảng ở chỉ mục (SSIM + RGB/YUV tuyệt đối + Reset); M1-M3b đều FAIL trên bản copy; `shasum -c` toàn `OK`.
- `rg -n "eq=|'clip\(" src/shared` rỗng.

## Risk Assessment
- Shader đọc khung gốc RGBA (swscale BT.709) nhưng lúc phát dùng proxy qua Chromium: nếu proxy không gắn BT.709, màu lúc phát lệch nhẹ; golden chỉ đo khung chụp. Ghi giới hạn; không chặn AC.
- `round(Y)` trong shader từ RGB 8-bit có thể lệch 1 mức so với Y gốc ⇒ Y' lệch ≤ C (≤ 2 mức). Dung sai ±5 RGB phủ được.
- Kind validator mới chạm S-01: regex neo hai đầu, không nhận nháy/phẩy/hai chấm; `security-auditor` duyệt trước merge (Q1).
- `filter-option-schema.ts` chung P11: chỉ dòng 7 + khối mới sau dòng 17.

## Security Considerations
- Giá trị `y=` chỉ sinh từ số đã qua `assertColorParams` (schema project −1…1, 0…2, 0…3) rồi `toFixed(6)`; validator kiểm lại bằng regex đóng. Không chuỗi người dùng nào vào graph; header `validate-filter-script.ts:1-3` vẫn đúng (không giá trị nào chứa nháy). Không ghi file mới.

## Rollback
- Revert commit 12a. Project có `effects` vẫn hợp lệ, chỉ bị bỏ qua như trước.
