# tester · run + audit · xác nhận vòng sửa 1 của 11a + 12a · 2026-12-07

Thư mục output thô (gọi tắt `$T`): `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/a35a284b-90fc-4f6b-9017-f8601f1bc72c/scratchpad/tester-1207/`

## Summary
- Mode: run + audit · Repo: `/Users/nguyenvanmanh/AI-Workspace/src/OnADate` · Scope: all (unit, integration, e2e, golden, gate:release) + mutant ở bản copy · Range: mốc sha256 `before-code-1206.sha` (không có git)
- Result: unit 1622 passed · integration 181 passed, 1 skipped · e2e 151 passed · golden 15 passed · 0 failed · 0 flaky · Verdict: **green**
- Typecheck: pass (rc 0) · Lint: pass (rc 0). Chạy thêm ngoài danh sách của brief, vì vòng sửa đổi `validate-filter-script.ts` (nhánh `never`).
- Failures: không có, nên không có gì để phân loại new / pre-existing.
- Mutant (viết lại độc lập): **84 mutant, 70 bị bắt, 14 còn sống** sau mọi lớp test đã chạy. Trong 14 con: 7 là tương đương hoặc không với tới được ở trạng thái hiện tại, **7 là lỗ hổng test thật** (mục 4).
- Phát hiện chính: (1) mutant "nhánh cuối `valueAllowed` fail-open" **chỉ bị bắt khi đi kèm việc xoá một nhánh phía trên**; đứng một mình (đúng như brief mô tả) nó **sống** vì nhánh đó không với tới được trên schema hiện tại. (2) H3 xác nhận dev đúng, có bằng chứng độc lập. (3) V6/V3/V5 và các mutant brief yêu cầu đều bị bắt, nhưng phía K còn thiếu vài biến thể (VU2, V6d, V3f) và dấu chấm thập phân chưa được ép (VDOT, VDOT2).
- Workspace không đổi: `shasum -a 256 -c` trên 691 file `src tests scripts docs` + danh sách file + `before-code-1206.sha` giống hệt trước và sau (mục 5).
- Not run: perf, `npm run test:scripts`, `BETO_LONG=1` (xem mục 6).
- Coverage: không yêu cầu.

## 1. Bảng lệnh (foreground, ra file, đã đọc cả file; cwd `src/OnADate`)

| # | Lệnh | rc | Số liệu | Thời gian | Output · sha256 (16) |
|---|---|---|---|---|---|
| 1 | `npm run test:unit` | 0 | 195 file passed; **1622 passed**, 0 failed, 0 skipped | 14,02 s | `$T/unit.txt` · 49494ef3e74a0b3c |
| 2 | `npm run test:integration` | 0 | 29 file passed; **181 passed**, 1 skipped, 0 failed | 174,99 s | `$T/integration.txt` · d9940c0d4074240b |
| 3 | `npm run e2e:locked` | 0 | **151 passed** (3,4 phút), 0 failed, 0 skipped, 0 flaky, 0 retry | 3,4 phút | `$T/e2e.txt` · 9bacfdb71c8a2883 |
| 4 | `node scripts/build-tools/with-out-lock.mjs -- npm run test:golden` | 0 | **15 passed** (2,4 phút), 0 failed | 2,4 phút | `$T/golden.txt` · b968f2ce08d5d45e |
| 5 | `npm run gate:release` (chạy cuối, sau cả mutant) | 0 | build main/preload/renderer ok; `no test hooks in .../out` | ~2 s | `$T/gate-release.txt` · 04fbb5e76e9c6760 |
| + | `npm run typecheck` / `npm run lint` | 0 / 0 | tsc node + web sạch; eslint không cảnh báo | | `$T/typecheck.txt`, `$T/lint.txt` |

- Chênh so với lượt trước (1595 / 179 / 151 / 13): unit +27 = file parity mới 12 test + validator +14 (58 → 72) + stage +1; integration +2 (hai test export tuyệt đối); golden +2 (ca 2 thanh màu, ca 3 viền letterbox); e2e không đổi.
- Test skip duy nhất: `tests/integration/export/av-sync.test.ts:40` `it.runIf(process.env.BETO_LONG === '1')` (60 phút). Có từ trước, CI mặc định không đặt `BETO_LONG`.
- T-061 `tests/e2e/text/raster-collection-time.spec.ts` pass (736 ms, test #127). Hai lượt liên tiếp pass; chưa đủ để nói hết treo, chỉ ghi nhận không tái hiện.
- 3 spec e2e của phase đều chạy: `audio-inspector.spec.ts` (2 test), `effects-inspector.spec.ts` (1 test).

## 2. Golden: min SSIM mỗi spec (ngưỡng `DEFAULT_MIN_SSIM = 0.95`, không đổi)

| Case | min SSIM đo | Mốc brief | Kết luận |
|---|---|---|---|
| text-vi-1080p | 0,992778 | 0,992778 | bằng |
| burnin-on-1080p | 0,990397 | 0,990397 | bằng |
| burnin-off-with-cues | 0,951486 | 0,951486 | bằng (vẫn sát ngưỡng 0,95; chủ ý: so preview có phụ đề với export không phụ đề) |
| baseline-cuts-1080p | 0,991551 | 0,991551 | bằng |
| baseline-cuts-1080p-boundaries | 0,991731 | 0,991731 | bằng |
| self-check-720p | 0,983918 | 0,983918 | bằng |
| effects-colour-1080p (ca 1) | 0,985281 | 0,985281 | bằng |
| effects-colour-bars-1080p (ca 2, mới) | 0,986603 | không có mốc | khớp số dev báo (0,986603) |
| effects-colour-letterbox-vertical (ca 3, mới) | 0,994274 | không có mốc | khớp số dev báo (0,994274) |
| text-cut / text-range-with / text-range-without / text-vertical1080 / burnin-off-no-cues / default-subtitle-with | 0,992878 / 0,99183 / 0,991627 / 0,996091 / 0,991351 / 0,992774 | không có mốc | đều >= 0,95 |

Không có số nào lùi so với mốc. Số liệu lấy từ dòng `GOLDEN_JSON` của `$T/golden.txt`. Lưu ý ca 2 và ca 3 chỉ đo pixel nên SSIM của chúng không phản ánh độ nhạy của test (xem H1b2 ở mục 4).

## 3. Phân loại fail
Không có test fail ở 5 lệnh (kể cả typecheck/lint). Không có fail `new`, `pre-existing` hay `unclassified`.
Mốc `before-code-1206.sha`: `shasum -c` báo 11 file FAILED (đúng 11 file hai phase sửa, như lượt trước, `$T/shacheck-before-code-pre.txt`); danh sách này giống hệt sau khi chạy xong, nên không có file nào đổi trong lúc tôi chạy. Các file vòng sửa mới (`effects-pixels.ts`, `effects-transitions.spec.ts`, `audio-gain-preview-export-parity.test.ts`, `color-adjust-export.test.ts`, `color-adjust-formula.ts`) không nằm trong mốc, nên không phân loại theo mốc được.

## 4. Audit mutant (84 mutant do tôi viết lại, chạy trên bản copy)

Cách làm: `rsync` `src tests scripts docs licenses` + config sang `$T/mut`; `vendor` và `tests/fixtures/media` là symlink tới workspace (chỉ đọc); `node_modules` là thư mục chứa symlink từng mục (không symlink `.vite`/`.vitest-cache`, nên không ghi cache vào workspace). Kiểm chứng bản copy: `vitest --project unit` trong copy cho 195 file / 1622 passed, giống workspace (`$T/control-unit.txt`); golden trong copy ở trạng thái không đột biến: 3 passed, min SSIM 0,985281 (`$T/golden-control.txt`).
Mỗi mutant: sửa **một chỗ** (nhiều chỗ ở nhóm FC/FD/FE/FF, ghi rõ) trong copy → chạy **toàn bộ** project unit (`suiteFail=0` ở mọi mutant, không có kết quả giả do lỗi nạp module) → khôi phục file từ workspace. Mutant sống ở unit thuộc shader chạy tiếp qua golden `effects-transitions` (build lại `out/` của copy, rồi build lại bản gốc sau mỗi mutant); X1/X1b chạy thêm integration `tests/integration/transitions`. Định nghĩa mutant: `$T/gen-mutants.mjs` → `$T/mutants.json`. Kết quả: `$T/results-unit-*.json`, `$T/results-integration-*.json`, `$T/golden-<id>.txt`.

### 4a. Mutant brief yêu cầu "phải bị bắt"

| Mutant | Sửa (trong copy) | Kết quả | Test bắt |
|---|---|---|---|
| V3 | C và K `\d{1,3}` → `\d+` | **bắt** (4 đỏ) | `..._lutyuv_constant_not_3_digits_6_decimals_or_sign_rejected` |
| V3b | chỉ C → `\d+` | **bắt** (2 đỏ) | cùng test |
| V3c | chỉ K → `\d+` | **bắt** (2 đỏ) | cùng test |
| V5 | thập phân của K `\d{6}` → `\d*` | **bắt** (2 đỏ) | cùng test |
| V6 | dấu của K `[+-]` → `[+\-*]` | **bắt** (1 đỏ) | cùng test |
| F4e | bỏ `Math.min(.., durUs)` ở fade-in | **bắt** (1 đỏ) | `test_audioGainStage_fadein_longer_than_durUs_clamped` |
| H1b | chia U cho 1,772 thay 1,8556 (chiều thuận) | **bắt** bởi golden ca 2 (unit **sống**) | preview B 227-228,5 so với kỳ vọng 220,6 ± 4 |
| H1c | hoán trọng số luma R/B | **bắt** bởi golden ca 2 (unit **sống**) | ca 2 đỏ; ca 1 và ca 3 vẫn xanh |
| X1 | áp màu trước `pad` | **bắt** ở cả 3 lớp | unit `test_colorStage_compiled_graph_passes_validateFilterScript`; integration `test_export_color_b025_c12_s05_letterbox_bars_yuv_57_128_128_pm_2_plain_16_128_128`; golden ca 3 |
| nhánh cuối `valueAllowed` trả `true` / trả tên kind, **đứng một mình** (FA, FB, FB2) | đổi `return false` ở đuôi | **SỐNG** | không test nào chạm |
| cùng đuôi fail-open **kèm xoá nhánh `lutyuv-linear`** (FC trả `true`; FC2 trả tên kind; FC3 `includes(value)` trên chuỗi) | | **bắt** (34 / 34 / 6 đỏ) | `..._hostile_variant_rejected`, `..._value_quoted_or_extra_tokens_rejected`, `..._empty_or_kind_name_value_rejected_for_every_schema_option` |
| kèm xoá nhánh `number` (FD trả `true`; FF trả tên kind) | | **bắt** (4 / 4 đỏ) | |
| kèm xoá nhánh `size` (FE trả `true`) | | **bắt** (1 đỏ) | `..._empty_or_kind_name_value_rejected_for_every_schema_option` |

Giải thích về dòng "SỐNG": đuôi `const unhandled: never = kind; void unhandled; return false;` chỉ chạy khi có một kind kiểu chuỗi mà không nhánh nào phía trên xử lý. Schema hiện tại có đúng 3 kind chuỗi (`number`, `size`, `lutyuv-linear`) và cả ba đều có nhánh, nên đuôi **không với tới được** trên dữ liệu thật. Đổi nó thành `true` hay tên kind không đổi hành vi nào quan sát được; đây là mutant tương đương **ở trạng thái hiện tại**. Bảo vệ thật nằm ở hai chỗ: `tsc` (`never`; dev chứng minh bằng mutant FT: thêm kind giả, `TS2322`) và test duyệt toàn schema (bắt khi nhánh bị xoá, FC/FC2/FC3). Không có lớp nào ép **hành vi lúc chạy** của chính đuôi. Nếu ai đó sau này bỏ `never` (ví dụ ép kiểu) rồi thêm kind chuỗi, đuôi fail-open vẫn xanh. Xem câu hỏi Q1.

Mutant cùng nhóm tôi chạy thêm: FG (nhánh enum chấp nhận mọi giá trị) bắt (6 đỏ); FI (nhánh lutyuv dùng `NUMBER`) bắt (5); FJ (nhánh lutyuv trả `true`) bắt (34); FC4 (xoá nhánh lutyuv, đuôi vẫn `false`) bắt (4, bởi các test "chấp nhận"); FH (`Array.isArray(kind) && kind.includes(value)`, bản L2) **sống, tương đương** (không còn kind nào khác để phân biệt).

### 4b. H3: viền letterbox lúc phát — dev đúng, có bằng chứng độc lập

Kết luận: **đúng**, golden không với tới nhánh `inside` của shader. Bằng chứng, từ code lẫn đo:
1. Đọc code: `capturePreviewFrame` → `engine.captureFrame` → `frame-renderer.ts` `capture()` (dòng 100-113). Khi có `stills` (production luôn có, `use-preview-engine.ts` truyền `fetchStill`), mỗi layer lấy từ `stillsOf(wants, true)` với `only: true`; `buildLayers` (`layers.ts:61-72`) cho layer `still` và **bỏ qua layer không có ảnh tĩnh** (không bao giờ rơi về `el`). `gl-compositor.ts:113-120`: `layer.still` được vẽ bằng `drawQuad(..., { x: 0, y: 0, w, h }, ...)`, tức hình chữ nhật phủ cả khung, nên `uv` luôn trong [0,1) và `inside` luôn `true`. Ảnh tĩnh do main dựng bằng chuỗi lọc của export (đã `pad`), nên viền đã nằm sẵn trong texel.
2. Đo: build lại `out/` của copy với shader đột biến và kiểm chuỗi đột biến có trong gói: `rg` thấy `inside ? c.rgb : vec3(1.0, 0.0, 0.0)` trong `out/renderer/assets/index-*.js` (`$T/h3b-build.txt`), sau đó khôi phục và build lại (chuỗi biến mất).

| Mutant | Unit | Golden `effects-transitions` (3 test) |
|---|---|---|
| H3 `inside ? colorAdjust(c.rgb) : vec3(0.0)` (viền không đổi màu) | **bắt** (`FRAGMENT_SHADER_adjusts_colour_of_letterbox_border_too`) | **sống**, 3 passed, min 0,985281 |
| H3b phần ngoài khung thành **đỏ tươi** `vec3(1,0,0)` trước khi chỉnh màu | **bắt** (cùng test chuỗi) | **sống**, 3 passed, min 0,985281; viền ca 3 vẫn xám 48, không đỏ |
| H3c `bool inside = true;` (texel mép bị kéo ra viền) | **sống** | **sống**, 3 passed, min 0,985281 |

H3b mạnh hơn H3: nếu `!inside` được chạy ở bất kỳ pixel nào của khung chụp, ca 3 phải thấy đỏ. Không thấy, nên nhánh đó chưa bao giờ được chạy. Hậu quả: toàn bộ hành vi viền lúc **phát** (phần tử `<video>`, `uRect` thật) chỉ có test chuỗi bảo vệ (H3, H3b), còn H3c (`inside` luôn đúng) **không có test nào** bắt. Không có test e2e/golden đo pixel canvas của đường phát với màu (`rg` `getImageData|readPixels|toDataURL|screenshot` trong `tests/e2e`: chỉ phụ đề, thumbnail).

### 4c. Các mutant còn lại (đã chạy, kết quả đầy đủ)

Phase 11a (audio, F4e/F4f/F1/F2/F3/F4c/F4g/F4h, G1/G3/G4/G7/G8, P3/P4/P5, S3): bắt hết trừ S3.

| Nhóm | Mutant | Kết quả |
|---|---|---|
| dB → tuyến tính, gain | G1 `db/10`; G3 bỏ gain track; G4 trần +12 → +24; G7 bỏ filter `volume`; G8 luôn phát `volume` | bắt (6 / 4 / 3 / 13 / 6 đỏ) |
| fade export | F1 bỏ fade-in; F2 bỏ fade-out; F3 fade-in ghi `t=out`; F4c st = durUs; F4f bỏ `min` ở fade-out; F4g kẹp ở `durUs/2`; F4h fade-out dùng độ dài fade-in | bắt (11 / 12 / 9 / 10 / 1 / 2 / 9 đỏ) |
| fade chung (file parity mới) | P3 `min` → `max`; P4 `rampOut` chia cho `fadeInUs`; P5 bỏ kẹp [0,1] | bắt (15 / 7 / 4 đỏ); P3 bắt chủ yếu bởi các test `test_audioGainParity_*` |
| công thức riêng ở preview | **S3** chép công thức **đúng** vào `audio-gain-plan.ts` thay vì gọi `clipLinearGain` | **sống, tương đương hành vi** (như lượt trước, ghi nhận) |

Phase 12a (màu, export):

| Mutant | Kết quả |
|---|---|
| C1 bỏ `-128` ở Y; C2 K dùng `128*B`; C4 `trunc` → `round`; C5 K luôn dấu `+`; C6 luôn phát `hue`; C7 chỉ-contrast không phát `lutyuv` | bắt (3 / 6 / 1 / 1 / 6 / 1 đỏ) |
| **X1b** áp màu **sau** `clipFadeFilters` (màu sau fade-to-black) | **sống** ở unit và ở integration `transitions` (10 test). **Tương đương hôm nay**: `clipFadeFilters` là stub trả `[]` (`transition-stage.ts:12`, P12b mới thay), nên đổi thứ tự không đổi gì. Sẽ thành lỗ hổng thật khi 12b nạp fade (xem Q4) |

Validator regex `lutyuv-linear` (ngoài V3/V3b/V3c/V5/V6 ở 4a):

| Mutant | Kết quả | Test bắt / ghi chú |
|---|---|---|
| V1 bỏ `^`; V2 bỏ `$`; V7 cờ `m`; VN `\n?$`; VW `\s*$` | bắt (1 / 8 / 3 / 1 / 3 đỏ) | `..._lutyuv_hostile_variant_rejected` |
| VU C nhận chữ số Ả Rập `١` | bắt (1) | cùng test |
| V3d C `\d{1,4}`; V3e K `\d{1,4}`; V5b K `\d{6,}`; V5c K `\d{5,6}`; V5d C thập phân `\d*`; V5e C thập phân `\d{6,7}`; V6b K nhận `/`; V6c dấu K tuỳ chọn; VV `val` → `[a-z]+`; V128 `128` → `\d+` | bắt (1 mỗi con, V5d 2) | |
| **V3f** phần nguyên của C rỗng cho phép (`\d{0,3}`, nhận `.500000`) | **SỐNG** | không test có C không phần nguyên |
| **V6d** dấu K nhận `.` (`[+.-]`) | **SỐNG** | không test ký tự `.` ở vị trí dấu của K |
| **V6e** dấu K nhận `:` (`[+:-]`) | **SỐNG, tương đương qua API** | `:` thô không bao giờ tới regex vì bộ tách `split(..., ':')` chạy trước; `\:` là hai ký tự nên `[+:-]` cũng không khớp. Chỉ phân biệt được nếu test trực tiếp regex (không export) |
| **VU2** chữ số `١` ở phía **K** | **SỐNG** | `VU` chỉ bắt được ở phía C. Cùng mẫu với V5 lượt trước: thử một phía |
| **VDOT** dấu chấm thập phân của C thành `.` (bất kỳ ký tự) | **SỐNG** | không test có ký tự khác `.` ở vị trí đó (ví dụ `1x000000`, `1\000000`) |
| **VDOT2** như trên cho K | **SỐNG** | như trên |

Shader (chiều thuận/nghịch BT.709):

| Mutant | Unit | Golden (3 test) |
|---|---|---|
| H1 toàn bộ luma → BT.601 | bắt (1, test chuỗi) | không chạy (đã bắt) |
| H2 bỏ `bcs.y`; H2e K dùng `128*B`; H2f Y không `floor`; H5 bỏ lối tắt mặc định | bắt (1 mỗi con) | không chạy |
| H1b U chia 1,772 (thuận) | sống | **bắt** (ca 2 đỏ) |
| H1c hoán R/B luma | sống | **bắt** (ca 2 đỏ) |
| H1d chiều nghịch B 1,772 | sống | **bắt** (ca 2 đỏ: preview B 210-211 so với 220,6) |
| H1e chiều nghịch R 1,402 | sống | **bắt** (ca 2 đỏ) |
| H1f chiều nghịch G sang hệ số 601 | sống | **bắt** (ca 1 và ca 2 đỏ) |
| H1g hoán G/B luma | sống | **bắt** (ca 1 và ca 2 đỏ) |
| H2b bỏ S ở U; H2c bỏ S ở V | sống | **bắt** (ca 1 và ca 2 đỏ) |
| H2g Y đủ dải (không 219/255) | sống | **bắt** (cả 3 ca đỏ) |
| **H1b2** chia V cho 1,402 thay 1,5748 (chiều **thuận** của V) | sống | **SỐNG**, 3 passed, min SSIM 0,983597 |

H1b2: ca 2 đo hai màu (xanh dương, vàng) có V gần trung tính (độ lệch V chỉ ~1,3 mức ở xanh dương và ~1,4 ở vàng, thành lệch R ~2 mức, nằm trong dung sai ±4). Hằng số thuận của V chỉ lộ ra với màu có R vượt trội (đỏ tươi: lệch ~13,5 mức V). Vì chiều nghịch R (H1e) được kiểm, bất đối xứng này tạo ra đúng một lỗ hổng: thuận V.

### 4d. Tổng kết mutant

| | Số lượng |
|---|---|
| Đã chạy | 84 |
| Bị bắt (ở ít nhất 1 lớp) | 70 |
| Còn sống sau mọi lớp | 14: FA, FB, FB2, FH, S3, X1b, V6e (7 tương đương hoặc không với tới hiện tại) + V3f, V6d, VU2, VDOT, VDOT2, H1b2, H3c (7 lỗ hổng test thật) |
| Bị bắt chỉ bởi test chuỗi (golden không bắt) | H3, H3b (viền lúc phát) |

Mức nghiêm trọng của 7 lỗ hổng thật: V3f, V6d, VU2, VDOT, VDOT2 là thấp (bộ ký tự vẫn nằm trong chữ số, dấu chấm và dấu; VDOT/VDOT2 cho phép `\` hoặc ký tự lạ ở vị trí dấu chấm, trái tinh thần "backslash chỉ bảo vệ dấu phân cách khi tách" của S-01, nhưng không ra được tới câu lệnh khác vì dấu phân cách đã bị tách). H1b2 là sai lệch màu thật lúc xem trước với màu đỏ. H3c cùng lớp với H3.

## 5. Chứng minh workspace không đổi
- Trước chạy: ảnh chụp sha256 của 691 file trong `src tests scripts docs` (trừ `node_modules`, `tests/fixtures/media`): `$T/snap-pre.sha`, danh sách `$T/files-pre.txt`; `shasum -c` của `before-code-1206.sha`: `$T/shacheck-before-code-pre.txt` (11 FAILED = 11 file hai phase sửa).
- Sau toàn bộ mutant (trước gate): `shasum -a 256 -c $T/snap-pre.sha` rc=0, mọi dòng `OK` (`$T/snap-post-mut.txt`); danh sách file **giống hệt**; `diff` của `shacheck-before-code` **giống hệt**; `diff -rq` bản copy với workspace cho `src` và `tests` **rỗng** (mọi file đột biến đã khôi phục).
- Sau gate:release và typecheck/lint: `shasum -c` rc=0 (`$T/snap-post-gate.txt`), danh sách file giống hệt, `diff` mốc giống hệt (`$T/shacheck-before-code-post.txt`).
- Ghi chú: các lệnh test ghi vào `out/`, `golden-artifacts/`, `test-results/` của workspace như mọi lần CI chạy (ngoài danh sách mốc); `gate:release` xoá và dựng lại `out/` (hành vi sẵn có). Bảy pid cấm (90723 90737 90738 90739 90741 90745 90746) còn sống sau khi xong (`ps` thấy 7/7), tôi không gửi tín hiệu cho pid nào. `~/BETO-media/real-clips` không đọc, không ghi. Không git, không `rm`, không `.env`.

## 6. Chưa kiểm chứng
- Không chạy: perf; `npm run test:scripts`; `BETO_LONG=1` (60 phút).
- Mỗi lệnh chạy 1 lần; không lặp để đo flaky (0 flaky quan sát được).
- Mutant chỉ chạy qua unit toàn bộ; shader qua golden `effects-transitions` (3 test); X1/X1b qua integration `transitions` (10 test). Mutant FA/FB/FB2/V3f/V6d/VU2/VDOT/VDOT2/H1b2/H3c không chạy qua e2e (các test đó không với tới: giá trị vào hợp lệ hoặc nằm ở store).
- Tôi chưa chứng minh bằng test thật rằng đuôi `valueAllowed` không với tới (kết luận từ đọc code + 3 mutant đứng một mình sống). Không viết test chèn kind giả vì cấm sửa test.
- Hành vi viền lúc **phát** thật (video element), màu lúc phát bằng Chromium, nghe thử preview: không có test đo; không tự đo.
- Không đọc lại phần security-auditor (L-01/L-03) ngoài những gì cần để chạy mutant.
- Bản copy mutant (`$T/mut`) và log còn nguyên ở `$T` (cấm `rm`).

## 7. Câu hỏi treo

1. Đuôi fail-open của `valueAllowed` (`return false` sau `never`) không có test hành vi lúc chạy; có cần thêm một test chèn kind chuỗi giả?
   Khuyến nghị: có, một test dùng `vi.resetModules()` + `vi.doMock('@shared/export-compiler/filter-option-schema', ...)` nạp schema có một option kind `'future-kind'`, rồi `import` validator và khẳng định mọi giá trị bị từ chối (cả `''`, `'future-kind'` và giá trị bất kỳ). Không cần đụng code sản phẩm. Bắt FA, FB, FB2 và mọi lần ai đó gỡ `never`.
   Hệ quả nếu chọn sai: nếu bỏ, chốt chặn thứ hai (lúc chạy) của S-01 chỉ còn một lớp là `tsc`; một `as` hay `// @ts-expect-error` sau này làm đuôi trở thành `true` mà vẫn xanh. Nếu thêm, chi phí khoảng 20 dòng test.
   Độ tin cậy: cao (3 mutant sống đo trực tiếp, lý do không với tới đã đọc từ code và schema).

2. Có thêm các hàng hostile còn thiếu cho regex `lutyuv-linear` (V3f, V6d, VU2, VDOT, VDOT2)?
   Khuyến nghị: có, thêm vào `lutyuv_constant_not_3_digits_6_decimals_or_sign_rejected` (file đang 199 dòng, sát trần 200, nên có thể phải tách file `...-lutyuv-shape.test.ts`, cần mở OWNED): `(val-128)*.500000+0.000000` (C không phần nguyên), `(val-128)*1.000000.0.000000` (dấu `.`), `(val-128)*1.000000+١.000000` (chữ số Ả Rập phía K), `(val-128)*1x000000+0.000000` và `(val-128)*1\000000+0.000000` (ký tự lạ thay dấu chấm), cùng hai hàng tương tự cho K.
   Hệ quả nếu chọn sai: nếu bỏ, ai nới tay regex theo hướng này không test nào đỏ. Rủi ro an ninh thấp (không ký tự phân cách nào lọt), rủi ro tính đúng thấp. Nếu thêm, chi phí rất thấp.
   Độ tin cậy: cao.

3. Lỗ hổng H1b2 (hằng chia V chiều thuận) và H3/H3c (viền lúc phát): có đóng trước khi nghiệm thu 12a?
   Khuyến nghị: H1b2: thêm một patch **đỏ tươi** vào golden ca 2 (ví dụ vạch đỏ của testsrc2 nếu có trong khung 0-3 s, hoặc một ca thứ tư với nguồn có đỏ) để chiều thuận V lộ ra; chi phí nhỏ. H3/H3c: chấp nhận test chuỗi ở 12a như dev đề xuất (Q1 của dev), hoặc đo pixel canvas đường phát (e2e) ở P14; mức 0,5 ngày.
   Hệ quả nếu chọn sai: nếu không đóng H1b2, hằng V có thể lệch 601 mà preview vẫn xanh (đỏ nặng sẽ sai ~13 mức V, màu da sai nhẹ). Nếu không đóng H3/H3c, viền lúc phát có thể đen trong khi export có màu mà không ai biết.
   Độ tin cậy: trung bình (H1b2 đo thật là 0 test đỏ nhưng ảnh hưởng nhìn thấy chỉ ước lượng từ phép tính; H3/H3c đo thật).

4. X1b (màu áp sau `clipFadeFilters`) sống chỉ vì `clipFadeFilters` hiện là stub: cần test thứ tự này trước khi 12b nạp fade?
   Khuyến nghị: có, làm điều kiện nghiệm thu của 12b: một test unit chuỗi nguồn (màu trước fade, giống shader `colorAdjust` rồi `mix` với đen) và một test integration màu + fade-to-black cùng clip (khung đầu phải là đen, không phải xám). Ghi vào AC của 12b.
   Hệ quả nếu chọn sai: nếu bỏ, một clip có màu sáng (`brightness > 0`) và fade-in sẽ xuất ra khung đầu xám thay vì đen, trong khi preview là đen (shader: màu rồi mix đen); không test nào đỏ.
   Độ tin cậy: trung bình (suy ra từ thứ tự trong shader và từ chuỗi export; chưa đo vì filter fade chưa có).

5. S3 (preview chép công thức đúng) và FH/L2: vẫn tương đương, giữ nguyên như quyết định lượt trước (không thêm test cấu trúc)?
   Khuyến nghị: giữ nguyên. Test parity mới đã chứng minh preview và export cho cùng số ở 10 ca × tối thiểu 5 mốc; `clipGainAt` thật (qua `clipDurationUs`) vẫn chưa đưa vào parity (ngoài OWNED của dev), vẫn là khoảng hở nhỏ.
   Hệ quả nếu chọn sai: nếu ép mà không cần, tăng chi phí sửa test khi refactor; nếu cần mà không ép, hai bản công thức có thể lệch ở mốc chưa thử.
   Độ tin cậy: cao.
