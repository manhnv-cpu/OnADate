# fullstack-developer · T-063 · phase 12a (chỉnh màu, AC-026) · 2026-12-06

## Summary
- Report: /Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/reports/fullstack-developer-261206-t063-phase-12a.md
- Phase: phase-12a-color-adjust-formula-validator-shader-inspector · Plan: plans/20261111-2311-video-editor-mvp · Status: completed (riêng bước 12 `gate:release` để PM chạy theo brief)
- Tasks: 1 công thức: done · 2 validator: done · 3 stage: done · 4-5 helper + so với FFmpeg: done · 6 export tuyệt đối: done · 7 shader: done · 8 lệnh + action: done · 9 inspector + e2e: done · 10 golden: done · 11 mutant: done · 12 cổng: done, trừ `gate:release` (PM chạy)
- Files changed: 18 file tạo + 6 file sửa (liệt kê bên dưới), tất cả nằm trong OWNED: yes
- Typecheck: `npm run typecheck` exit 0 · Tests: `npm run test:unit` exit 0, 194 file / 1595 pass / 0 fail · `npm run test:integration -- tests/integration/transitions tests/integration/export` exit 0, 76 pass / 1 skipped (`av-sync` 60 phút, cần `BETO_LONG=1`, có từ trước) · e2e exit 0, 4/4 · golden exit 0, 3/3 · Lint: `npm run lint` exit 0 · Not run: `npm run gate:release` (brief: PM chạy khi cả hai dev xong)
- RED evidence: mỗi test unit đều fail trước khi có code (chi tiết ở §RED → GREEN); test export, e2e, shader có RED qua mutant M4/M5 và bản tắt section
- Contract: `src/shared/color-adjust-formula.ts` (ColorParams, DEFAULT_COLOR, colorParamsOf, isDefaultColor, assertColorParams, adjustYuv8, colorFilterParts); `FilterOptionKind` có thêm `'lutyuv-linear'`; `setColorAdjustCommand`, `resetColorAdjustCommand`, `applyEffectEdit`; helper test `decodeYuvFrames`, `patchYuv`, `meanLuma`, `patchRgb`. Đều khớp chữ ký ở phase file.
- Rulings: 8 điều, xem §Rulings
- Needs outside OWNED: không bắt buộc. Có một đề xuất tuỳ chọn: sửa comment đầu file `filter-option-schema.ts:4-6` (§Câu hỏi treo Q2)
- Unblocks: 12b (dùng `colorFilterParts`, `FilterOptionKind`, khối schema P12, `EffectsInspector.tsx`, `effects-transitions.spec.ts`, `frame-analysis.ts`)
- Deferred / known gaps: lutyuv kẹp chroma 16..240 (Q1) · chưa có security-auditor duyệt S-01 · màu lúc phát proxy chưa đo · sửa clip trên track khoá vẫn được (Q4)

## File đã tạo (18)
- `src/shared/color-adjust-formula.ts` (63 dòng)
- `src/renderer/features/effects/effects-commands.ts` (44), `effects-actions.ts` (15), `EffectsInspector.tsx` (43), `inspector-section.tsx` (11), `locales/vi.json`, `locales/en.json` (7 khoá `effects.*`, hai file cùng bộ khoá)
- `tests/unit/shared/color-adjust-formula.test.ts` (127), `tests/unit/shared/export-compiler/color-adjust-stage.test.ts` (60)
- `tests/unit/renderer/effects/color-adjust-pass.test.ts` (54), `effects-commands.test.ts` (106), `effects-actions.test.ts` (44)
- `tests/integration/transitions/frame-analysis.ts` (42), `color-formula-ffmpeg.test.ts` (73), `color-adjust-export.test.ts` (49)
- `tests/e2e/effects/effects-inspector.spec.ts` (53)
- `tests/golden/effects-pixels.ts` (24), `tests/golden/effects-transitions.spec.ts` (46)

## File đã sửa (6), diff so với bản chụp trước khi sửa
- `src/shared/export-compiler/filter-option-schema.ts`: dòng 7 `'number' | 'size' | 'lutyuv-linear' | readonly string[]`; chèn sau `setsar` (dòng 18-20): comment `// video colour + transitions (P12) …`, `lutyuv: { y: 'lutyuv-linear' }`, `hue: { s: 'number' }`. Đã đọc lại ngay trước khi sửa. Lúc đó P11 đã thêm `volume`, `afade` vào khối audio; tôi không đụng hai dòng đó.
- `src/shared/export-compiler/validate-filter-script.ts`: thêm hằng `LUTYUV_LINEAR` sau `SIZE` (dòng 14-15) và một nhánh trong `valueAllowed` (dòng 66). Không đổi gì khác.
- `src/shared/export-compiler/stages/color-adjust-stage.ts`: viết lại cả file, thân hàm là `colorFilterParts(colorParamsOf(effects))`.
- `src/renderer/preview-engine/passes/color-adjust-pass.ts`: viết lại cả file (GLSL BT.709 limited + `colorAdjustUniforms` lấy từ `colorParamsOf`).
- `src/renderer/preview-engine/gl-shaders.ts:36`: `vec3 rgb = colorAdjust(inside ? c.rgb : vec3(0.0), uBcs);` (D3).
- `tests/unit/shared/export-compiler/validate-filter-script.test.ts`: thêm 5 nhóm test (+77 dòng).

## Regex validator mới (nguyên văn)
```ts
const LUTYUV_LINEAR = /^\(val-128\)\*\d{1,3}\.\d{6}[+-]\d{1,3}\.\d{6}$/;
if (kind === 'lutyuv-linear') return LUTYUV_LINEAR.test(value);
```
- Regex neo hai đầu, không có cờ `m`/`u`. Trong JS, `\d` chỉ khớp ASCII 0-9; `$` không có cờ `m` thì không khớp trước `\n`.
- Kind chỉ gắn với `lutyuv.y`. `lutyuv.u/v` và `hue.h` không có trong schema ⇒ `option-not-allowed`. `hue.s` là `'number'`.

### Ca từ chối đã test (đều `ok: false`)
Nhóm `test_validateFilterScript_lutyuv_value_quoted_or_extra_tokens_rejected`, kiểm cả reason:
- `'(val-128)*1.000000+0.000000'` (nháy) ⇒ `value-not-allowed`
- `(val-128)*1.000000+0.000000:u=val` ⇒ `option-not-allowed` (Ruling 1)
- `clip(val,0,255)` ⇒ `value-not-allowed`
- `(val-128)*1+0` (thiếu 6 chữ số thập phân) ⇒ `value-not-allowed`

Nhóm `test_validateFilterScript_lutyuv_hostile_variant_rejected` (22 biến thể):
- dấu phân cách: `;movie=/etc/passwd`, `[x];[x]null`, xuống dòng `\nmovie=x`, `\:x` (escape), phẩy cuối `,`
- khoảng trắng: dấu cách ở cuối, dấu cách ở đầu
- nháy kép `"`
- trò dấu: `++`, `*-1.000000`, 7 chữ số thập phân, `*2` ở cuối
- tên khác: `(val-127)`, `(u-128)`
- hàm/biến khác: `st(0,1)`, `if(gt(val,1),255,0)`, `maxval`, `random(0)*255`
- unicode: ` `, chữ số Ả Rập `١`
- số mũ `1e5`, chuỗi rỗng

Thêm hai test:
- `test_validateFilterScript_lutyuv_kind_only_on_lutyuv_y_and_hue_only_s`: `lutyuv=u=…`, `hue=h=90` ⇒ option; `hue=s=<biểu thức>`, `lutyuv=y=1.5` ⇒ value.
- `test_validateFilterScript_enum_option_equal_to_kind_name_rejected`: `format=pix_fmts=lutyuv-linear`, `pad=…:x=lutyuv-linear` ⇒ `value-not-allowed`.

## RED → GREEN (lệnh, exit, số)
| Bước | Lệnh | RED (trước khi có code) | GREEN |
|---|---|---|---|
| 1 | `npm run test:unit -- tests/unit/shared/color-adjust-formula.test.ts` | exit 1, `Cannot find package '@shared/color-adjust-formula'` | exit 0, 17 pass |
| 2 | `npm run test:unit -- …/validate-filter-script.test.ts` | exit 1, 6 fail / 52 pass (`filter-not-allowed`) | exit 0, 60 pass (gồm `filter-policy.test.ts`) |
| 3 | `npm run test:unit -- tests/unit/shared/export-compiler` | exit 1, 2 fail / 150 pass (`expected [] …`) | exit 0, 152 pass (gồm `compile-export.test.ts:153`) |
| 5 | `npm run test:integration -- …/color-formula-ffmpeg.test.ts` | lần chạy đầu exit 1: 2/6 bộ lệch U/V 8 và 16, do lutyuv kẹp chroma (Ruling 5) | exit 0, 7 pass |
| 6 | `npm run test:integration -- …/color-adjust-export.test.ts` | RED qua mutant M4 (stage stub): `[145.25,117.75,115]: expected false to be true` | exit 0, 1 pass |
| 7 | `npm run test:unit -- tests/unit/renderer/effects tests/unit/renderer/preview` | exit 1, 3 fail / 159 pass | exit 0, 162 pass (`passes-stub.test.ts` vẫn pass) |
| 8 | `npm run test:unit -- tests/unit/renderer/effects` | exit 1, `Cannot find module …effects-actions` / `…effects-commands` | exit 0, 13 pass |
| 9 | `npm run e2e:locked -- tests/e2e/effects tests/e2e/text/toolbar-layout.spec.ts` | RED khi tạm cho `appliesTo` trả false: `getByTestId('effects-inspector')` không thấy | exit 0, 4 pass (toolbar không đổi, D6) |
| 10 | `node scripts/build-tools/with-out-lock.mjs -- npm run test:golden -- tests/golden/effects-transitions.spec.ts tests/golden/baseline-cuts.spec.ts` | không chạy RED (§Chưa kiểm chứng) | exit 0, 3 pass |

Các bước 6 (export), 9 (UI) và 10 (golden) viết code trước test theo đúng thứ tự trong phase file. RED của bước 6 và 9 được chứng minh lại bằng mutant/bản tắt section, sau đó đã khôi phục: `cmp` bằng nhau, `shasum -c` OK, e2e chạy lại xanh.

## Cổng cuối (chạy sau lần sửa cuối)
- `npm run typecheck` exit 0
- `npm run lint` exit 0
- `npm run test:unit` exit 0: `Test Files 194 passed (194)`, `Tests 1595 passed (1595)`
- `npm run test:integration -- tests/integration/transitions tests/integration/export` exit 0: `Test Files 14 passed (14)`, `Tests 76 passed | 1 skipped (77)`
- `npm run e2e:locked -- tests/e2e/effects tests/e2e/text/toolbar-layout.spec.ts` exit 0: 4 passed
- golden như bước 10: exit 0, 3 passed
- `rg -n "eq=|'clip\(" src/shared` không có kết quả (rg exit 1)
- Type-safety scan trên 22 file .ts/.tsx: 7 HIGH, đều là báo nhầm (`{}` là giá trị literal như `data: {}`, `apad: {}`, không phải kiểu). Không có `any`, `as`, `@ts-ignore` mới.
- Mọi file < 200 dòng; file lớn nhất là `validate-filter-script.test.ts` với 176 dòng.

## Số đo pixel
**Export, YUV, miếng 8×8 tại (960,810), khung 15/45/75** (integration):
- Có màu (0,2; 1,5; 1,5): (204,86; 112,75; 109) · (205,66; 112; 108,75) · (205,69; 112; 108). Ngưỡng (206, 112, 108) ± 3: đạt.
- Không màu: (145,25; 117,75; 115) · (146; 117; 114,25) · (146; 117; 115). Ngưỡng (146, 117, 115) ± 3: đạt.
- `adjustYuv8(146,117,115)` = (206, 112, 109).

**Golden, RGB, miếng 8×8 tại (960,810), 20 khung (1..88)**:
- Preview: R 184-187, G 234,3-235, B 186-190.
- Export: R 184,5-186,7, G 232,9-234,7, B 186-188,7.
- Mọi khung đều trong (186, 234, 187) ± 5.
- SSIM: min 0,985281 (khung 24: 0,9853), ngưỡng `DEFAULT_MIN_SSIM = 0.95` (không đổi).
- Baseline không lùi: `baseline-cuts-1080p` min 0,991551; `boundaries` min 0,991731.

**So với FFmpeg vendored** (ramp 256×2, 6 bộ tham số): Y lệch 0, U/V ≤ 1 trên chroma hợp lệ 16..240.

## Mutant (quy trình ở chỉ mục, bản copy ở `$SCRATCH/p12a/p12-mut`)
| # | Sửa trong bản copy | Lệnh | Kết quả |
|---|---|---|---|
| M1 | `Math.trunc((y - 128) * c + k)` → `Math.trunc(y * c + k)` | unit color-adjust-formula | FAIL 3/17 |
| M2 | bỏ cả hai điều kiện trong `colorFilterParts` (luôn phát lutyuv + hue), Ruling 3 | unit color-adjust-stage | FAIL 2/4 |
| M3a | `LUTYUV_LINEAR = /.*/` | unit validate-filter-script | FAIL 21/58 |
| M3b | xoá nhánh `kind === 'lutyuv-linear'` | cùng lệnh | FAIL 3/58 |
| M4 (thêm) | stage về stub `[]` | unit stage + integration export | FAIL 2/4 · FAIL 1/1 |
| M5 (thêm) | `gl-shaders.ts:36` về bản cũ | unit color-adjust-pass | FAIL 1/4 |

Sau mutant, `shasum -a 256 -c p12-sha-before.txt` cho kết quả **24/24 dòng `OK`**: đủ 24 file phase tạo/sửa, từ `src/shared/color-adjust-formula.ts: OK` đến `tests/unit/shared/export-compiler/validate-filter-script.test.ts: OK`.

Phát hiện phụ từ M3b: `valueAllowed` rơi xuống `kind.includes(value)`. Khi kind là chuỗi, đây là phép tìm chuỗi con (`'lutyuv-linear'.includes('') === true`) ⇒ chuỗi rỗng lọt qua. Code hiện tại không dính lỗi này vì nhánh chuỗi đứng trước. Xem Q3.

## Rulings
- Ruling 1: `(val-128)*…:u=val` cho kết quả `option-not-allowed`, không phải `value-not-allowed` như phase ghi · because bộ tách tách ở `:` trước khi kiểm giá trị, nên `u=val` là option thứ hai và `u` không có trong schema · cost if wrong: chỉ khác reason, đằng nào cũng bị từ chối.
- Ruling 2: regex dùng `\d{1,3}` thay cho `\d+` · because C ≤ 2 và |K| ≤ 383, nên chặn độ dài là chặt hơn mà không bỏ sót giá trị hợp lệ nào · cost if wrong: không có (mọi giá trị `colorFilterParts` sinh ra đều có tối đa 3 chữ số nguyên).
- Ruling 3: `colorFilterParts` không có bước `isDefaultColor` riêng · because hai điều kiện từng phần (B≠0 hoặc C≠1; S≠1) đã cho `[]` ở mặc định, thêm bước đó là thừa · cost if wrong: M2 được hiểu là "bỏ điều kiện mặc định" theo đúng hình dạng code thật, và vẫn FAIL.
- Ruling 4: `adjustYuv8` dùng C, K, S đã làm tròn `toFixed(6)` · because đó đúng là con số ffmpeg đọc, tránh lệch trunc kiểu 51,4999… so với 51,5 · cost if wrong: không đáng kể (chênh < 1e-6).
- Ruling 5: test ramp dùng chroma 16..240 và có thêm test mô tả việc lutyuv kẹp chroma về 16..240 (`test_colorFormula_vendored_lutyuv_clamps_untouched_chroma_to_16_240`) · because biểu thức mặc định của `u`/`v` trong lutyuv là `clipval` (đo: U=0 ⇒ 16, V=255 ⇒ 240), còn preview (RGB ⇒ BT.709 limited) không bao giờ sinh chroma ngoài 16..240 · cost if wrong: nguồn có chroma ngoài dải hợp lệ thì export lệch preview tối đa vài mức chroma, xem Q1.
- Ruling 6: Reset bị `disabled` khi màu đang ở mặc định; mỗi ô commit sẽ trộn với giá trị đang có trong store (`liveParams`), không dùng giá trị của lần render · because `NumberField` commit có trễ, trộn với giá trị cũ có thể ghi đè ô vừa sửa · cost if wrong: thấp, chỉ là UX.
- Ruling 7: sửa màu clip trên track khoá vẫn được, giống text inspector (`patchTextOverlay` không kiểm lock) · because phase không nói gì, giữ nhất quán với mẫu có sẵn · cost if wrong: xem Q4.
- Ruling 8: section `effects` hiện với `selection.kind === 'clip'` khi clip nằm trên track video; lệnh cũng ném lỗi nếu clip không ở track video (phòng hai lớp) · because FR-023 chỉ cho clip video · cost if wrong: không có.

## Những gì CHƯA kiểm chứng
- `npm run gate:release`: không chạy theo brief (PM chạy).
- `npm run test:integration` toàn bộ: chỉ chạy `transitions` và `export` như bước 12. Các thư mục `media`, `relink`, `golden` chưa chạy.
- Golden toàn bộ: chỉ chạy `effects-transitions` và `baseline-cuts`. `text-subtitles.spec.ts` và `harness-self-check.spec.ts` chưa chạy lại. Lập luận: khi `bcs` ở mặc định, shader trả nguyên `rgb`, còn `colorAdjust(vec3(0))` ở mặc định = `vec3(0)`, nên D3 không đổi pixel nào. Đây là lập luận, chưa có lần chạy chứng minh.
- Golden chưa có RED thật trên máy. Lập luận: trước khi sửa shader, preview sẽ đọc RGB khoảng (128,160,128), nằm ngoài ±5 của (186,234,187).
- Màu lúc phát bằng proxy qua Chromium (không phải khung chụp/tạm dừng) chưa đo (rủi ro đã nêu trong phase).
- e2e chỉ chạy ở locale vi.
- security-auditor chưa duyệt kind `lutyuv-linear` (S-01).
- Typecheck đọc cây thư mục chung tại thời điểm chạy, gồm cả file P11 đang làm dở; lúc đó exit 0. Nếu P11 sửa tiếp thì kết quả có thể khác.
- Bản copy mutant vẫn nằm ở scratchpad (`p12a/p12-mut`), không xoá vì brief cấm `rm`.

## Câu hỏi treo
- **Q1 (owner/security):** lutyuv tự kẹp U/V về 16..240 mỗi khi chạy (biểu thức mặc định `clipval`), còn `adjustYuv8` và preview thì không. Chấp nhận như hiện tại, hay phát thêm `:u=val:v=val` để export khớp tuyệt đối? Phương án sau phải thêm `u: ['val'], v: ['val']` vào schema S-01.
  Khuyến nghị: chấp nhận như hiện tại. Video nguồn chuẩn có chroma trong 16..240, preview không sinh được giá trị ngoài dải đó, đã có test ghi lại hành vi này. Không nới S-01.
  Hệ quả nếu chọn sai: nếu cần khớp tuyệt đối thì phải sửa `colorFilterParts`, schema và test (~0,5 ngày), và S-01 có thêm 2 option enum để duyệt. Nếu bỏ qua, nguồn có chroma ngoài dải (hiếm) lệch vài mức chroma giữa preview và export.
  Độ tin cậy: cao.
- **Q2 (PM):** comment đầu `filter-option-schema.ts:4-6` vẫn ghi "chỉ 'number', 'size' hoặc enum", giờ đã lỗi thời vì có `'lutyuv-linear'`. Các dòng này nằm ngoài hunk tôi được sửa (chỉ dòng 7 + khối sau 17). Đề xuất đổi đuôi dòng 6 thành: `change as its tests, using only 'number', 'size', an enum, or a kind with a closed regex in validate-filter-script.ts ('lutyuv-linear', P12).`
  Khuyến nghị: PM cho 12b (vốn sửa tiếp khối P12) sửa luôn dòng này, hoặc làm lúc merge.
  Hệ quả nếu chọn sai: chỉ là comment sai lệch. Người đọc sau có thể nghĩ kind regex là vi phạm quy ước, hoặc thêm kind mới mà không qua review S-01.
  Độ tin cậy: cao.
- **Q3 (security-auditor):** `valueAllowed` kết thúc bằng `kind.includes(value)`. Nếu sau này có kind dạng chuỗi mà quên viết nhánh riêng, `includes` sẽ thành phép tìm chuỗi con và cho lọt (đã thấy ở M3b: chuỗi rỗng được nhận). Có nên đổi dòng cuối thành `return Array.isArray(kind) && kind.includes(value);` để luôn fail-closed không?
  Khuyến nghị: có, nhưng làm trong lượt duyệt S-01. Đổi 1 dòng, hành vi hiện tại không đổi. Tôi chưa làm vì chưa viết được test RED cho nó nếu không thêm kind giả vào schema.
  Hệ quả nếu chọn sai: nếu để nguyên, một kind chuỗi mới thiếu nhánh sẽ nhận chuỗi con, kể cả chuỗi rỗng, tức là lỗ S-01 im lặng. Nếu sửa thì gần như không rủi ro.
  Độ tin cậy: trung bình.
- **Q4 (owner):** clip trên track đang khoá vẫn chỉnh màu được qua inspector, giống cách text inspector đang làm. Có nên chặn và hiện notice như `text.notice.locked` không?
  Khuyến nghị: giữ như hiện tại cho 12a. Nếu muốn chặn thì làm đồng loạt cho mọi inspector ở P14, để không mỗi section một kiểu.
  Hệ quả nếu chọn sai: nếu người dùng kỳ vọng "khoá = không sửa gì được", họ sẽ thấy màu đổi trên clip đã khoá (vẫn hoàn tác được). Thêm chặn sau này tốn ~0,5 ngày cho mỗi section.
  Độ tin cậy: trung bình.

---

## Fix round 1 (2026-12-06)

Vòng sửa theo D3 của owner: M1/L-01, M2, L2, L9, mutant sống V3/V3b/V3c/V5/V6/H1b/H1c/H3/X1. Scratchpad `$F` = `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/a35a284b-90fc-4f6b-9017-f8601f1bc72c/scratchpad/fix-12a`.

### Kết quả ngắn
- Status: **partial**. Đóng V3, V3b, V3c, V5, V6, VN (mới), H1b, H1c, X1. **H3 không đóng được bằng golden** (xem Ruling 3 và Q1): golden chụp preview bằng khung tĩnh đã có viền sẵn, nhánh `inside` của shader không bao giờ chạy trong golden.
- Typecheck, lint, unit, integration, golden đều exit 0 (bảng lệnh bên dưới). Không chạy `gate:release`.
- Ngoài OWNED: không sửa gì. Không có `scripts/fixtures/**` bị đụng (dùng fixture có sẵn `silent-video-1080p30-5s.mp4`, nội dung testsrc2).

### Thay đổi (6 file sửa, tất cả trong OWNED)
| File | Dòng | Nội dung |
|---|---|---|
| `src/shared/export-compiler/validate-filter-script.ts` | 96 (+4) | Nhánh cuối `valueAllowed`: `if (typeof kind !== 'string') return kind.includes(value);` rồi `const unhandled: never = kind; void unhandled; return false;`. |
| `src/shared/color-adjust-formula.ts` | 65 (+2) | L9: comment nêu `lutyuv` kẹp U/V về 16..240 và trỏ tới test `..._clamps_untouched_chroma_to_16_240`. |
| `tests/unit/shared/export-compiler/validate-filter-script.test.ts` | 199 (+23) | Import `FILTER_OPTION_SCHEMA`; 11 ca hình dạng hằng số (V3/V5/V6...), 1 test biên chấp nhận, 1 test duyệt toàn schema; ca hostile thêm `\n` cuối; U+2028 và U+0661 thành escape. Nén bảng hostile thành các hàng theo nhóm để không vượt 200 dòng. |
| `tests/golden/effects-pixels.ts` | 46 (+22) | `yuv709ToRgb`, `expectedRgb(srcYuv, params)` (= `adjustYuv8` rồi BT.709 limited sang RGB). Không dùng shader hay ảnh chụp để tính kỳ vọng. |
| `tests/golden/effects-transitions.spec.ts` | 117 (+71) | Ca 1 giữ nguyên số liệu. Thêm ca 2 (thanh màu) và ca 3 (viền letterbox). Gom phần đo vào `checkCase`. |
| `tests/integration/transitions/color-adjust-export.test.ts` | 86 (+37) | Giữ test cũ; thêm 2 test export tuyệt đối: thanh màu và viền letterbox 9:16. Phía export không cần electron nên chạy 6 giây. |

`color-adjust-formula.test.ts` và `frame-analysis.ts` không đổi (shasum còn `OK`).

### Contract
Không đổi `FilterOptionKind`, schema, IPC (v4), `DEFAULT_MIN_SSIM = 0.95`. Chỉ siết hành vi lỗi: kind chuỗi không có nhánh giờ là lỗi biên dịch và bị từ chối khi chạy.

### Lệnh và exit code (chạy sau lần sửa cuối)
| Lệnh | Exit | Số liệu |
|---|---|---|
| `npm run typecheck` | 0 | tsc node + web sạch |
| `npm run lint` | 0 | không cảnh báo |
| `npx vitest run tests/unit/shared` | 0 | 29 file, 342 pass (file validator: 72 pass, trước 58) |
| `npm run test:unit` | 0 | 195 file, 1622 pass, 0 fail (chạy thêm; có thay đổi của dev audio đang song song) |
| `npm run test:integration -- tests/integration/transitions` | 0 | 2 file, 10 pass (3 test `color-adjust-export` + 7 test `color-formula-ffmpeg`) |
| `node scripts/build-tools/with-out-lock.mjs -- npm run test:golden -- tests/golden/effects-transitions.spec.ts` | 0 | 3 pass (15,8 s) |
| Type-safety scan 6 file | có finding | 8 HIGH đều là literal `{}` (`data: {}`), không có `any`/`as unknown as`/`@ts-ignore` mới; `as const` thôi |

Log trong `$F/out/`: `final-typecheck.txt`, `final-lint.txt`, `final-unit-shared.txt`, `final-unit-all.txt`, `final-integration.txt`, `final-golden.txt`.

### Bằng chứng đỏ: mutant trên BẢN COPY
Copy ở `$F/mut` (rsync `src tests scripts docs` + config, `node_modules`, `vendor`, `licenses`, `tests/fixtures/media` là symlink chỉ đọc). Mỗi mutant sửa 1 chỗ trong copy, chạy, rồi chép lại file từ workspace (`mut.py`, `mutants.py` ở `$F`). Workspace không bị chạm: không có file nào ngoài 6 file trên mới hơn mốc bắt đầu (`find -newer`). Baseline copy không đột biến: unit 72/72 pass, golden 3/3 pass, integration 3/3 pass. Các test mới là test gia cố chạy xanh trên code đúng, nên "đỏ trước" chứng minh qua mutant, không qua code thiếu.

| Mutant | Sửa trong copy | Test đỏ (rút gọn) | Kết quả |
|---|---|---|---|
| V3 | `\d{1,3}` → `\d+` cả C và K | `..._constant_not_3_digits_6_decimals_or_sign_rejected` (C 4 chữ số, K 4 chữ số, C 12, K 12) | 4 đỏ / 72 |
| V3b | chỉ C | C 4 chữ số, C 12 chữ số | 2 đỏ |
| V3c | chỉ K | K 4 chữ số, K 12 chữ số | 2 đỏ |
| V5 | thập phân của K `\d{6}` → `\d*` | K 5 thập phân, K 7 thập phân | 2 đỏ |
| V6 | `[+-]` → `[+\-*]` | K dấu `*` (V6) | 1 đỏ |
| VN (mới) | regex thêm `\n?` trước `$` | `..._hostile_variant_rejected ("...\n")` | 1 đỏ |
| VW (mới) | regex thêm `\s*` trước `$` | hostile: dấu cách cuối, `\n` cuối, U+2028 | 3 đỏ |
| VU (mới) | `\d` → `[\d١]` ở C | hostile `"(val-128)*١.000000+0.000000"` (nay là escape `١`) | 1 đỏ |
| FO1 | mất nhánh `lutyuv-linear` + đuôi cũ `return kind.includes(value)` (đúng kịch bản của audit) | `..._empty_or_kind_name_value_rejected_for_every_schema_option` đỏ đầu tiên, thêm 4 test | 5 đỏ |
| FO2 | mất nhánh `lutyuv-linear` + đuôi theo đoạn sửa của audit (`return unhandled;`) | test duyệt toàn schema, mọi ca hostile, mọi ca hằng số | 34 đỏ |
| FO3 | mất nhánh `lutyuv-linear` + đuôi mới của tôi | không có test duyệt-schema đỏ (đúng: từ chối hết), nhưng 3 test "chấp nhận" đỏ | 3 đỏ |
| FT | thêm kind `'future-kind'` vào union, không có nhánh | `tsc --noEmit -p tsconfig.node.json` và `-p tsconfig.web.json` đều exit 2: `validate-filter-script.ts(69,9): error TS2322: Type '"future-kind"' is not assignable to type 'never'` | RED biên dịch |
| H1b | `/ 1.8556 * 224.0` → `/ 1.772 * 224.0` ở dòng U của shader | golden ca 2: preview xanh dương B 227 so với kỳ vọng 220,6 ± 4 | 1 đỏ (ca 1 và ca 3 vẫn xanh) |
| H1c | trọng số luma R↔B (`0.0722*r + ... + 0.2126*b`) | golden ca 2 đỏ | 1 đỏ (ca 1, ca 3 xanh) |
| H3 | `inside ? colorAdjust(c.rgb, uBcs) : vec3(0.0)` | không test golden nào đỏ | **sống**, xem Ruling 3 |
| X1 | `colorAdjustFilters` đặt TRƯỚC `chain.filters` (màu trước `pad`) | golden ca 3 đỏ; integration `test_export_color_b025_c12_s05_letterbox_bars_...` đỏ: `#0 got [16,128,128] want [57,128,128]` | đỏ ở cả hai |

Chạy mutant golden: build lại `out/` trong copy bằng `npm run test:golden` (không qua `with-out-lock` vì `out/` của copy tách riêng). Log mỗi mutant ở `$F/out/<mutant>.txt`.

### Số pixel đo
Golden ca 1 (không đổi, B 0,2 / C 1,5 / S 1,5, mảng 960,810): min SSIM 0,985281 (20 khung); RGB kỳ vọng (186,234,187) ± 5; đo preview R 184-187, G 234,3-235, B 186-188,5; export R 184,5-186,7, G 232,9-234,7, B 186-188,7.

Golden ca 2 (B -0,1 / C 0,6 / S 0,8; thanh màu testsrc2 của `silent-video-1080p30-5s.mp4`; 8 khung; min SSIM **0,986603**):
- Nguồn trong file: thanh xanh dương (0,0,255) và vàng (255,255,0) mã hoá thành YUV (31,239,117) và (218,16,138) (đọc lại từ export không màu: `[[31,239,117],[218,16,138]]` ở cả 3 khung).
- Cách tính tay: xanh Y' = trunc((31-128)*0,6 + 102,5) = 44; U' = round(128 + 0,8*111) = 217; V' = round(128 - 0,8*11) = 119 ⇒ RGB (16,5; 18,4; 220,6). Vàng Y' = 156, U' = 38, V' = 136 ⇒ RGB (177,4; 177,9; 0). Hàm `expectedRgb` cho đúng các số này.
- Xanh: preview (18/18/218), export (15-18 / 18-19 / 218-223,3). Vàng: preview (177/178/0), export (176-177 / 177-178 / 0). Dung sai ±4.
- Với H1b preview xanh B = 227 (lệch +6,4 so với kỳ vọng, quá ±4). Với H1c G lệch ±34.
- Export (YUV, integration, 3 khung): xanh (44,217,119 / 44,217,118 / 44,217,120), vàng (156,38,136 / 156,38,135); kỳ vọng `adjustYuv8` = (44,217,119) và (156,38,136), dung sai ±2.

Golden ca 3 (B 0,25 / C 1,2 / S 0,5; nguồn 1080p trong khung 1080×1920 preset `vertical1080`; 4 khung; min SSIM **0,994274**):
- Đen = YUV (16,128,128) ⇒ Y' = trunc((16-128)*1,2 + 191,75) = 57, chroma 128 ⇒ xám (57-16)*255/219 = 47,7. Kiểm bằng test: `adjustYuv8(16,128,128,p)` = [57,128,128].
- Viền trên (500,200) và dưới (500,1700): preview 48/48/48; export 44-47 / 45-46 / 46-48. Dung sai ±5 (mutant X1/H3 cho 0, cách xa 42).
- Export (YUV, integration): viền (57,128-129,127-128), không màu (16,128,127-128); đo ở khung 15/45/75.

### Rulings
- Ruling 1: đoạn sửa L-01 của audit (`const unhandled: never = kind; return unhandled;`) **fail-open lúc chạy**: nếu nhánh bị mất, giá trị trả về là chuỗi tên kind (truthy), validator chấp nhận hết. Mutant FO2 làm đỏ 34/72 test. Tôi dùng `void unhandled; return false;` · because mutant FO2 đo được, còn `tsc` vẫn báo `TS2322` khi thêm kind (mutant FT) · cost if wrong: không có; hành vi hiện tại không đổi.
- Ruling 2: ký tự vô hình ở `validate-filter-script.test.ts:148` là U+2028 (đã kiểm bằng script Python, khớp audit), không phải U+00A0 như review L2 ghi; dòng 150 là U+0661. Cả hai thành escape ` `, `١` · because script quét ký tự > 127 trả đúng hai dòng đó, nay không còn ký tự non-ASCII nào · cost if wrong: không có.
- Ruling 3: **H3 không được đóng bằng golden**. `capturePreviewFrame` vẽ khung tĩnh đã qua filter của export (`gl-compositor.ts:114-121`, `layer.still`: "Already scaled and letterboxed by the export's filters") và vẽ ở rect đầy khung, nên `inside` luôn đúng và viền là texel đen đã `colorAdjust`. Mutant H3 chạy golden: 3/3 xanh, preview viền vẫn 48 · because đo trực tiếp (`$F/out/H3.txt`) · cost if wrong: hồi quy về viền trên đường PHÁT (video element, `uRect`) chỉ còn `FRAGMENT_SHADER_adjusts_colour_of_letterbox_border_too` (test chuỗi) bảo vệ. Đã ghi chú trong đầu `effects-transitions.spec.ts`.
- Ruling 4: ca 2 dùng thanh màu của `silent-video-1080p30-5s.mp4` thay cho nền của fixture `coded-...` · because fixture coded có B = 128 cố định, mô hình tính cho H1b chỉ lệch tối đa 2,1 mức ở B (S = 1,5) nên không phân biệt được với nhiễu ±2,7; thanh xanh dương nguyên chất cho +8,4 ở S = 0,8 · cost if wrong: ca 2 phụ thuộc fixture testsrc2 (đã có trong `tests/fixtures`, không đổi `scripts/fixtures/**`).
- Ruling 5: kỳ vọng ca 2 tính từ YUV thật trong file (31,239,117) chứ không từ RGB danh nghĩa (32,240,118) · because bản lần đầu dùng danh nghĩa, xanh B lệch -4,7 (preview 218 so với 222,7), ăn hết biên của H1b · cost if wrong: nếu fixture sinh lại và mã hoá khác đi vài mức, hằng (31,239,117) phải cập nhật; test integration `..._blue_and_yellow_bars_yuv_equal_formula_pm_2` sẽ đỏ trước và chỉ ra.
- Ruling 6: thêm 2 test export vào `color-adjust-export.test.ts` ngoài yêu cầu golden · because chúng chạy 6 giây không cần electron, đo được dung sai export ±1 (nên đặt ±2) và giết X1 độc lập với golden · cost if wrong: thêm 37 dòng test.
- Ruling 7: ca 2 chạy 8 khung, ca 3 chạy 4 khung (ca 1 vẫn 20 khung theo AC) · because ca 2/3 chứng minh giá trị pixel, không phải AC SSIM 20 khung; thanh màu phẳng nên các khung giống nhau (min SSIM 0,9866 và 0,9943) · cost if wrong: thêm khung tốn ~1 giây mỗi khung.
- Ruling 8: file validator test đạt 199 dòng (nhỏ hơn 200 là mức quy định) bằng cách gộp hàng bảng hostile theo nhóm; không tách file vì ngoài OWNED · because OWNED chỉ liệt kê file này · cost if wrong: phải thêm 1 file mới `...-lutyuv-shape.test.ts` nếu có thêm ca; sẽ phải xin mở OWNED.

### Chưa kiểm chứng
- `npm run gate:release`: không chạy (tester chạy).
- H3 qua đường phát: không có test hành vi (xem Q1). Mutant H3 vẫn sống ở golden.
- Ca 2 và ca 3 chỉ kiểm ở locale/bản dựng hiện tại, một lần chạy mỗi lệnh; chưa lặp lại để đo flaky. Biên nhiễu: ca 2 xanh B lệch tối đa 2,7 trên dung sai ±4; ca 3 viền export lệch tối đa 3,7 trên dung sai ±5.
- Mutant chạy trên copy với cây mã tại 23:15 hôm nay (gồm file audio đang sửa của dev khác); kết quả mutant không phụ thuộc file audio nhưng chưa chứng minh bằng lần chạy riêng.
- `golden-artifacts/` và `test-results/` trong repo bị ghi lại bởi mỗi lần chạy golden (hành vi sẵn có của harness, ngoài OWNED); không dọn vì cấm `rm`.
- Không đọc lại 4 báo cáo ngoài các mục được chỉ định (M1/M2/L2/L9/L-01/danh sách mutant).
- Bản copy mutant còn ở `$F/mut` và các log ở `$F/out/` (không xoá do cấm `rm`).

### Câu hỏi treo
- **Q1 (owner/tester):** H3 (preview không áp màu cho viền letterbox khi PHÁT) hiện chỉ có test chuỗi bảo vệ. Muốn có test hành vi thì phải đo pixel trên đường phát (video element) thay vì khung tĩnh. Làm như vậy cần đụng `tests/e2e/**` hoặc `tests/golden/golden-harness.ts`, đều ngoài OWNED lượt này.
  Khuyến nghị: chấp nhận test chuỗi cho H3 ở 12a; nếu muốn đóng hẳn thì thêm một e2e riêng ở P14 (mở ảnh xem trước của canvas lúc tạm dừng với clip 16:9 trong khung 9:16 có màu, đo viền) và mở OWNED cho nó.
  Hệ quả nếu chọn sai: nếu chấp nhận mà sau này ai đó đổi shader/`video-clip-chain` giữ nguyên chữ nhưng đổi hành vi, viền khi phát có thể đen trong khi export có màu và không test pixel nào bắt được (golden đo khung tĩnh, vẫn xanh). Nếu làm e2e thì tốn khoảng 0,5 ngày và thêm một test electron chậm.
  Độ tin cậy: cao (đã đo trực tiếp mutant H3 sống ở golden và đọc `gl-compositor.ts:114-121`).
- **Q2 (security-auditor):** đoạn sửa L-01 trong báo cáo audit (`return unhandled;`) fail-open lúc chạy (mutant FO2). Có nên sửa báo cáo audit hoặc ghi chú lại không, để phase sau không chép nguyên văn?
  Khuyến nghị: có, ghi một dòng đính chính vào mục L-01 của audit và dùng `return false` như code hiện tại.
  Hệ quả nếu chọn sai: người đọc sau chép đoạn của audit thì mất chốt fail-closed lúc chạy mà vẫn được `tsc` hài lòng; nếu có thêm test duyệt-schema như hiện tại thì mutant đó vẫn bị bắt (FO2 34 đỏ) nên rủi ro thấp.
  Độ tin cậy: cao.
- **Q3 (PM):** comment đầu `filter-option-schema.ts:4-6` vẫn nói chỉ có `'number'`, `'size'` hoặc enum (12a Q2, audit L-03 chưa sửa vì ngoài OWNED). Giao cho 12b hay sửa lúc merge?
  Khuyến nghị: giao cho 12b như đã đề xuất, kèm điều kiện luật S-01 cho kind regex mới (neo, không cờ `m`, bảng chữ cái kín, giới hạn độ dài, test hostile, audit duyệt).
  Hệ quả nếu chọn sai: người sau tưởng kind regex vi phạm quy ước hoặc thêm regex lỏng hơn mà không qua audit; test duyệt-schema mới chỉ chặn giá trị rỗng/tên kind, không chặn regex lỏng.
  Độ tin cậy: cao.
