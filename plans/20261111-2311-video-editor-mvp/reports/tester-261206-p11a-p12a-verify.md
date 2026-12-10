# tester · run + audit · phase 11a + 12a · 2026-12-06

Thư mục output thô: `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/a35a284b-90fc-4f6b-9017-f8601f1bc72c/scratchpad/tester-1206/` (gọi tắt `$T`).

## Summary
- Mode: run + audit · Repo: /Users/nguyenvanmanh/AI-Workspace/src/OnADate · Scope: all (unit, integration, e2e, golden, gate:release) + mutant ở bản copy · Range: mốc sha256 `before-code-1206.sha` (không có git)
- Result: 1595 + 179 + 151 + 13 passed, 0 failed, 1 skipped (av-sync 60 phút, cần `BETO_LONG=1`), 0 flaky · Verdict: **green**
- Typecheck / lint: không chạy lại (PM đã chạy rc 0 trên cây gộp; không có trong danh sách lệnh của brief)
- Failures: không có. Không có gì để phân loại new / pre-existing.
- Mutant: 60 mutant chạy, 50 bị bắt, **10 sống** (2 tương đương, 8 là lỗ hổng test thật, xem mục 4)
- Workspace không đổi: `shasum -a 256 -c before-code-1206.sha` trước và sau cho kết quả giống hệt nhau (xem mục 5)
- Not run: perf (brief), `npm run test:scripts`, `BETO_LONG=1`, typecheck/lint, mutant chạy trên integration/e2e (xem mục 6)
- Coverage: không yêu cầu

## 1. Bảng lệnh (tất cả chạy foreground, output ra file, đã đọc cả file)

| # | Lệnh (cwd `src/OnADate`) | rc | Số liệu | Thời gian | Output · sha256 (16) |
|---|---|---|---|---|---|
| 1 | `npm run test:unit` | 0 | 194 file passed; 1595 passed, 0 failed, 0 skipped | 12,8 s | `$T/unit.txt` · 1e37fa92bba0613e |
| 2 | `npm run test:integration` | 0 | 29 file passed; 179 passed, 1 skipped, 0 failed | 173,7 s | `$T/integration.txt` · 03207385390e7a54 |
| 3 | `npm run e2e:locked` | 0 | 151 passed, 0 failed, 0 skipped, 0 flaky | 3,6 phút | `$T/e2e.txt` · 207964b06c604083 |
| 4 | `node scripts/build-tools/with-out-lock.mjs -- npm run test:golden` | 0 | 13 passed, 0 failed | 2,2 phút | `$T/golden.txt` · 5774588f1baf83f9 |
| 5 | `npm run gate:release` (chạy cuối) | 0 | build main/preload/renderer ok; `no test hooks in .../out` | ~1 s | `$T/gate-release.txt` · 5058d2e09aef6d01 |

- Test skip duy nhất: `tests/integration/export/av-sync.test.ts:40` `it.runIf(process.env.BETO_LONG === '1')` (test 60 phút). Có từ trước, cả hai dev đều báo. CI mặc định không đặt `BETO_LONG`.
- T-061 `tests/e2e/text/raster-collection-time.spec.ts` lần này **pass** (818 ms, test #127), không treo. Một lần chạy không đủ để nói đã hết lỗi, chỉ ghi nhận không tái hiện.
- Hai spec mới của phase đều chạy trong lượt e2e đầy đủ: `tests/e2e/audio/audio-inspector.spec.ts` (2 test), `tests/e2e/effects/effects-inspector.spec.ts` (1 test).

## 2. Golden: min SSIM mỗi spec (ngưỡng `DEFAULT_MIN_SSIM = 0.95`, không đổi)

| Case | min SSIM đo | So mốc | Kết luận |
|---|---|---|---|
| text-vi-1080p | 0,992778 | P10 0,992778 | bằng |
| burnin-on-1080p | 0,990397 | P10 0,990397 | bằng |
| baseline-cuts-1080p | 0,991551 | P09 0,991551 | bằng |
| baseline-cuts-1080p-boundaries | 0,991731 | P09 0,991731 | bằng |
| self-check-720p | 0,983918 | P09 0,983918 | bằng |
| effects-colour-1080p (mới, P12a) | 0,985281 | không có mốc | khớp số dev báo; mọi khung có patch RGB (960,810) trong (186,234,187) ±5 |
| text-cut-1080p / text-range-with / text-range-without / text-vertical1080 / default-subtitle-with / burnin-off-no-cues | 0,992878 / 0,99183 / 0,991627 / 0,996091 / 0,992774 / 0,991351 | không có mốc trong brief | đều >= 0,95 |
| burnin-off-with-cues | 0,951486 | không có mốc trong brief | >= 0,95 nhưng sát ngưỡng (case này so preview có phụ đề với export không phụ đề, chủ ý). Ghi lại để theo dõi |

Không có số nào lùi so với mốc. Hai số golden P12a mà dev ghi "chỉ là lập luận" (text-subtitles, harness-self-check chưa chạy lại) giờ đã có lần chạy thật: pass, bằng mốc.

## 3. Phân loại fail

Không có test fail ở 5 lệnh, nên không có fail `new` hay `pre-existing`. Danh sách file đổi/thêm so với mốc (dùng cho audit): 11 file sửa (`shasum -c` báo FAILED: `audio-chain.ts`, `validate-filter-script.ts`, `filter-option-schema.ts`, `gl-shaders.ts`, `audio-engine.ts`, `color-adjust-stage.ts`, `audio-gain-stage.ts`, `validate-filter-script.test.ts`, `color-adjust-pass.ts`, `audio-gain-plan.ts`, `audio-engine.test.ts`) và 35 file thêm trong `src/` + `tests/` (`$T/changed.txt`, 46 dòng). 35 file `scripts/` không nằm trong mốc nên không phân loại được (không liên quan hai phase theo báo cáo dev).

## 4. Audit: mutant trên bản copy

Cách làm: copy `src tests scripts docs licenses` + config sang `$T/mut`; `vendor` và từng mục `node_modules` là symlink tới workspace (chỉ đọc). Kiểm chứng bản copy: chạy `vitest --project unit` trong copy khi chưa đột biến được 194 file / 1595 passed, giống workspace. Mỗi mutant: sửa 1 chỗ trong copy → chạy **toàn bộ** project unit → khôi phục file từ workspace → ghi kết quả. Mutant sống ở unit nếu thuộc shader được chạy tiếp qua golden `effects-transitions` (build lại `out/` của bản copy). "Bị bắt" tính khi có ít nhất 1 assertion fail (`suiteFail=0` ở mọi mutant, không có kết quả giả do lỗi nạp module). Danh sách mutant: `$T/mutants.json`; kết quả: `$T/unit-mutants.txt`, `$T/results-unit-*.json`, `$T/golden-H*.txt`.

### 4a. Phase 11a (gain/fade/mute/preview dùng chung công thức) — 29 mutant, 27 bị bắt

| Luật | Mutant | Kết quả | Test bắt (rút gọn) |
|---|---|---|---|
| dB→tuyến tính | G1 `db/20`→`db/10`; G2 đảo dấu; G6 stage dùng `db/10` inline | bắt (6/6/4 test) | `audioGain_dbToLinear_minus6_returns_0_501187`, `audioGainStage_clip_minus6_emits_volume_0_501187` |
| gain tổng | G3 bỏ gain track; G4 trần +12→+24; G5 bỏ gain âm (`db>0`) | bắt | `clipLinearGain_clip_minus6_track_plus6_returns_1`, `audioGainStage_clip_and_track_gain_add_in_db`, `setClipGain_out_of_range_clamped_...` |
| fade export | F1 bỏ fade-in; F2 bỏ fade-out | bắt (3, 5 test) | `audioGainStage_fades_emit_afade_in_st0_and_out_ending_at_durUs` |
| fade export, đảo chiều | F3 in→out; F3b out→in | bắt | cùng test trên |
| fade export, sai độ dài | F4a d×2; F4b fade-out dùng độ dài fade-in; F4c st=durUs; F4d st lệch nửa độ dài | bắt | `audioGainStage_fades_emit_...`, `..._fadeout_longer_than_durUs_clamped`, `compileExport_audio_clip_gain_and_fade_out_end_on_the_grid_clip_end` |
| fade export, chặn độ dài | **F4e** bỏ `Math.min(.., durUs)` ở fade-in | **SỐNG** | không test nào chạm (xem lý do dưới) |
| fade preview/chung | P1 bỏ ramp vào; P2 bỏ ramp ra; P3, P3b đảo chiều; P4, P4b sai độ dài; P5 bỏ kẹp [0,1] | bắt (7/7) | `audioGain_fadeEnvelope_*`, `clipGainAt_fadeout_reaches_0_at_the_clip_end` |
| track mute | M1 clip trên track mute vẫn "audible" | bắt (2 test) | `timelineIndex_activeItemsAt_audio_...`, `compileExport_clip_on_muted_track_has_no_audio_pass` |
| preview dùng chung công thức | S1 công thức riêng sai (`/10`); S2 riêng bỏ gain track; S4 bỏ fade | bắt | `clipGainAt_clip_minus6_...`, `clipGainAt_track_plus6_...`, `clipGainAt_half_of_fadein_...` |
| preview dùng chung công thức | **S3** công thức riêng nhưng **đúng** | **SỐNG (tương đương)** | xem dưới |
| làm mượt preview | E1 hằng 0,01→0,5; E2 bỏ `setTargetAtTime` | bắt | `audioEngine_setGain_ramps_with_10ms_time_constant` |

Mutant 11a sống:
- **S3 (tương đương hành vi).** Chép công thức đúng vào `audio-gain-plan.ts` thay vì gọi `clipLinearGain` thì mọi test vẫn xanh. Test chỉ chứng minh preview cho **cùng số** với export ở các điểm đã thử (S1, S2, S4 đều bị bắt), không ép việc dùng chung hàm. Nếu sau này ai sửa công thức ở một bên mà đúng ở các điểm thử, sẽ không có test báo lệch. Rủi ro thấp, chỉ ghi nhận.
- **F4e (thật).** Fade-in dài hơn clip không bị chặn ở stage export mà không test nào đỏ. Hiện store chặn `FADE_TOO_LONG` nên project hợp lệ không tới được nhánh này (lớp phòng thủ thứ hai). Phía fade-out thì có test (`audioGainStage_fadeout_longer_than_durUs_clamped`), phía fade-in không có test đối xứng.

### 4b. Phase 12a (màu, validator, shader) — 31 mutant, 23 bị bắt

Công thức (C), K, S:

| Mutant | Kết quả | Test bắt |
|---|---|---|
| C1 bỏ `-128` ở Y | bắt (3) | `colorFormula_adjustYuv8_y146_u117_v115_b02_c15_s15_returns_206_112_109` |
| C2 K dùng `128*B` thay `255*B` | bắt (6) | cùng test + `colorFormula_nondefault_emits_lutyuv_then_hue` |
| C3 S quanh 0 thay vì 128; C3b S chia thay vì nhân | bắt (3, 2) | cùng test |
| C4 `trunc`→`round` ở Y | bắt (1) | `colorFormula_adjustYuv8_clamps_y_0_255_truncates` |
| C5 K luôn dấu `+` | bắt (1) | `colorFormula_negative_offset_written_with_minus_sign` |
| C6 luôn phát `hue`; C7 bỏ nhánh chỉ-contrast; C8 trần contrast 2→4 | bắt | `colorFormula_default_is_default_...`, `..._contrast_only_emits_lutyuv_without_hue`, `..._out_of_range_param_throws_RangeError` |
| X1 áp màu **trước** `pad` (viền không đổi màu) bên export | bắt (1) | `colorStage_compiled_graph_passes_validateFilterScript` (chuỗi `format..setsar,lutyuv`) |

Validator `lutyuv-linear` (`/^\(val-128\)\*\d{1,3}\.\d{6}[+-]\d{1,3}\.\d{6}$/`):

| Mutant | Kết quả | Ghi chú |
|---|---|---|
| V1 bỏ `^` | bắt (1) | biến thể dấu cách đầu |
| V2b bỏ `$` | bắt (6) | |
| V7 thêm cờ `m` | bắt (2) | biến thể xuống dòng |
| V4 cho `\:` / `:` + đuôi; V4b cho đuôi `.*` | bắt (1, 4) | nhóm `lutyuv_hostile_variant_rejected` |
| **V3** `\d{1,3}`→`\d+` cả hai chỗ; **V3b** chỉ C; **V3c** chỉ K | **SỐNG (cả ba)** | không có test với phần nguyên >= 4 chữ số |
| **V5** phần thập phân của K `\d{6}`→`\d*` | **SỐNG** | biến thể "7 chữ số thập phân" của dev chỉ đánh vào phía C, phía K không có |
| **V6** dấu của K `[+-]`→`[+\-*]` | **SỐNG** | không có test cho ký tự toán tử khác ở phía K (`*-1.000000` chỉ thử ở phía C) |

Nhánh cuối `valueAllowed`:

| Mutant | Kết quả | Ghi chú |
|---|---|---|
| L1 xoá nhánh `lutyuv-linear` (rơi xuống `includes` trên chuỗi) | bắt (4) | hợp lệ bị từ chối, và `"(val-128)..."` ngoài danh sách |
| L3 `includes` đặt trước nhánh `lutyuv-linear` | bắt (1) | biến thể `""` (chuỗi rỗng) trong nhóm hostile |
| L4 xoá nhánh `size` (rơi xuống `includes`) | bắt (25) | |
| **L2** `Array.isArray(kind) && kind.includes(value)` (bản sửa Q3 của dev) | **SỐNG (tương đương)** | trên schema hiện tại không có kind chuỗi nào khác lọt tới nhánh cuối, nên không test nào phân biệt được. Đúng như dev nói: chỉ viết được test RED nếu thêm kind giả |

Shader (BT.709 vs BT.601, viền letterbox):

| Mutant | Unit | Golden `effects-transitions` (build lại trong copy) |
|---|---|---|
| H1 toàn bộ hệ số luma sang BT.601 | bắt (`COLOR_ADJUST_GLSL_has_bt709_coefficients...`) | bắt: preview G 225 so với 234 |
| H1d chuyển ngược về RGB bằng 601, chiều thuận vẫn 709 | sống | **bắt**: preview (191,243,191) ngoài (186,234,187)±5 |
| H2b bỏ S ở kênh U | sống | **bắt**: preview B 200 so với 187 |
| **H1b** chỉ đổi ước số chroma U sang 1,772 (601) | sống | **SỐNG**, golden pass, min SSIM 0,9838 |
| **H1c** hoán R/B trong trọng số luma (mọi hằng số vẫn có mặt) | sống | **SỐNG**, golden pass, min SSIM 0,9826 |
| H2 bỏ `bcs.y` | bắt (cùng test regex) | không chạy |
| H3 preview **không** áp màu cho viền letterbox | bắt (`FRAGMENT_SHADER_adjusts_colour_of_letterbox_border_too`) | **sống**: golden pass (min 0,985281) |

Lý do sống:
- Test unit của shader chỉ so chuỗi GLSL (`toContain` các hệ số, `not.toMatch(0.299|0.587|0.114)`), nên đổi cách dùng hệ số mà vẫn giữ nguyên các chuỗi thì lọt (H1b, H1c, H1d, H2b).
- Golden đo một miếng (960,810) có R = B = 128 nên H1c (hoán R/B) cho đúng cùng luma và không đổi giá trị nào ở miếng đó. H1b lệch U khoảng 4,7% nên B đổi dưới ±5.
- Hai nơi duy nhất kiểm viền letterbox là test chuỗi: H3 (preview) và X1 (export). Golden dùng nguồn 1080p vào preset 1080p nên không có viền. Chưa có test đo pixel viền ở bất kỳ phía nào.

### 4c. Cấu trúc test (audit không-mutant)
- 23 file test đổi/thêm: không có `.skip` / `.only` / `.todo` / `xit` / `runIf` / `skipIf`; không có `try/catch` nuốt lỗi; mọi file có test đều có `expect` (3 file không có test là helper: `audio-analysis.ts`, `frame-analysis.ts`, `effects-pixels.ts`).
- Ánh xạ ngược (tên ký hiệu trong `tests/`): mọi hàm export của `audio-gain.ts`, `audio-gain-stage.ts`, `audio-gain-plan.ts`, `audio-commands.ts`, `audio-actions.ts`, `color-adjust-formula.ts`, `effects-commands.ts`, `effects-actions.ts`, `color-adjust-pass.ts` đều có ít nhất 1 file test gọi. Không có hit trực tiếp: `clipTotalGainDb` (được phủ gián tiếp qua `clipLinearGain` và `audioGainFilters`; mutant G3 bị bắt), `GAIN_SMOOTHING_S` (hằng số, phủ qua E1/E2), `AudioInspector.tsx` và `EffectsInspector.tsx` (chỉ phủ bằng e2e qua `data-testid`; test unit chỉ kiểm hàm điều kiện `audioSectionApplies` / `appliesTo`).
- Giới hạn: kiểm cấu trúc + mutant một-điểm do tôi chọn. Không phải mutation testing đầy đủ; mutant "tương đương" (S3, L2) chỉ nhận ra bằng suy luận.

## 5. Chứng minh workspace không đổi
- Trước: `$T/shacheck-pre.txt` (11 dòng FAILED là 11 file hai phase sửa, `rc=1` do `shasum -c` coi đó là lệch). Sau mutant: `$T/shacheck-post-mut.txt`. Sau cả gate:release: `$T/shacheck-post.txt`.
- `diff` của ba file: **giống hệt nhau**. Danh sách file trong `src/ tests/ scripts/` trước và sau: **giống hệt** (`diff` rỗng). Mọi file đã đột biến trong bản copy đã được khôi phục và `cmp` bằng bản workspace.
- Hai ghi chú: (1) các lệnh test ghi vào `out/`, `golden-artifacts/`, `test-results/` của workspace như mọi lần CI chạy, nằm ngoài danh sách mốc. (2) Vitest trong bản copy dùng `node_modules` là symlink, nên không ghi cache vào `node_modules/.vite` của workspace.

## 6. Chưa kiểm chứng
- Typecheck/lint: không chạy lại (PM đã chạy). Perf: không chạy theo brief. `npm run test:scripts`: ngoài danh sách lệnh. `BETO_LONG=1` (60 phút): không chạy.
- Mutant chỉ chạy trên toàn bộ unit; mutant sống ở unit chỉ được chạy tiếp qua golden với nhóm shader. Mutant F4e, V3, V3b, V3c, V5, V6 không chạy qua integration/e2e (các test đó không thể phân biệt vì giá trị vào đều hợp lệ hoặc nằm ở store; không kiểm chứng bằng lần chạy).
- Mutant V8 (Unicode digit) tôi viết nhưng bỏ không chạy: không có cờ `u` thì `\p{Nd}` thành chữ thường, mutant vô nghĩa. Mutant V2 (lần đầu) hỏng mẫu thay thế, chạy lại bằng V2b.
- Không nghe thử preview thật; không đo độ lệch preview ↔ export ở mép fade-out (dev ghi tối đa ~16 ms). Không có test nào đo âm thanh preview.
- Không có test "track khoá thì không sửa được gain/fade/màu" (cả hai dev đều ghi là câu hỏi mở, nên không phải lỗi test).
- e2e chỉ locale `vi`. Màu lúc phát proxy bằng Chromium (không phải khung tĩnh) chưa đo.
- Chạy 1 lần mỗi lệnh; không lặp lại để kiểm tính ổn định (flaky chưa kiểm ngoài lần chạy này, 0 flaky quan sát được).

## 7. Câu hỏi treo

1. Có muốn thêm test đóng 8 mutant sống thật (F4e, V3/V3b/V3c, V5, V6, H1b/H1c) trước khi nghiệm thu 11a/12a không?
   Khuyến nghị: thêm 4 test rẻ, không cần đổi code sản phẩm: (a) validator từ chối `(val-128)*1000.000000+0.000000` hoặc phần nguyên 4 chữ số; (b) validator từ chối K có 7 chữ số thập phân và K dùng `*` thay dấu; (c) stage export: fade-in dài hơn `durUs` bị kẹp đúng như fade-out; (d) test pixel shader nhiều màu (không phải R = B) trong unit bằng bộ giả lập GLSL hoặc thêm patch màu khác vào golden. Mục (d) tốn hơn, làm ở P14 nếu muốn.
   Hệ quả nếu chọn sai: nếu bỏ, regex S-01 có thể bị nới tay (`\d+`) mà không test nào đỏ, và shader có thể lệch BT.709 một phần mà vẫn xanh. Vì `\d+` vẫn chỉ nhận chữ số nên rủi ro an ninh thấp, rủi ro chính là sai lệch màu preview mà không ai biết. Nếu thêm, chi phí khoảng 0,5 ngày.
   Độ tin cậy: trung bình (phụ thuộc cách security-auditor đánh giá S-01).

2. Viền letterbox: có cần test đo pixel (preview và export) cho trường hợp nguồn khác tỉ lệ không?
   Khuyến nghị: có, thêm một case golden nguồn dọc hoặc 4:3 vào preset 1080p với màu khác mặc định, vì hiện chỉ hai test chuỗi (H3, X1) bảo vệ quyết định D3.
   Hệ quả nếu chọn sai: nếu không thêm, một lần refactor `gl-shaders.ts` hoặc `video-clip-chain.ts` giữ nguyên dòng chữ nhưng đổi hành vi sẽ làm viền đen không còn khớp giữa preview và export mà không test pixel nào phát hiện.
   Độ tin cậy: trung bình.

3. S3 và L2 là mutant tương đương, có cần ép "dùng chung công thức" bằng test cấu trúc (ví dụ test import/gọi hàm) không?
   Khuyến nghị: không, giữ nguyên. Test hiện tại đã bắt mọi sai lệch số học giữa preview và export ở các điểm thử; test cấu trúc dễ giòn.
   Hệ quả nếu chọn sai: nếu cần ép mà không làm, hai bản công thức có thể lệch ở điểm chưa thử mà vẫn xanh; nếu ép mà không cần, tăng chi phí sửa test khi refactor.
   Độ tin cậy: cao.

4. `burnin-off-with-cues` có min SSIM 0,951486, sát ngưỡng 0,95. Có cần ghi vào mốc theo dõi không?
   Khuyến nghị: ghi vào bảng mốc ở lần gate kế, vì số này không thuộc brief nên tôi không có mốc so sánh. Case so preview có phụ đề với export không phụ đề (chủ ý), nên số thấp là bình thường; cần biết số trước để phát hiện lùi.
   Hệ quả nếu chọn sai: nếu không theo dõi, một thay đổi sau có thể đẩy số xuống dưới 0,95 và test đỏ mà không có số đo cũ để so.
   Độ tin cậy: trung bình (tôi không kiểm số này ở các phase trước).
