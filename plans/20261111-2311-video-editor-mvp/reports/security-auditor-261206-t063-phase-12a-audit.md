# security-auditor · T-063 · phase 12a (kind `lutyuv-linear`, S-01) · 2026-12-06

## Summary
- Scope: `src/OnADate`, phase 12a, các file: `validate-filter-script.ts`, `filter-option-schema.ts`, `color-adjust-formula.ts`, `stages/color-adjust-stage.ts`, `validate-filter-script.test.ts`. Không dùng git (brief cấm), nên không có diff: đối chiếu bằng cách đọc nguyên file hiện tại với luật S-01 ở `phase-08-security-requirements.md`. Surface: injection vào filter graph FFmpeg (S-01), đọc file qua filter/option. Env: Electron, FFmpeg 9.0.2 LGPL vendored, macOS.
- Verdict: **PASS**, tương đương `MERGE_WITH_FOLLOWUP`. Chỉ có Low, không có điều kiện chặn merge. Không có verdict floor nào áp dụng.
- Findings: 0 Critical, 0 High, 0 Medium, 3 Low. Scanner: 0 finding trên 5 file (`$S/scanner.md`). gitleaks: not run (chưa cài). npm audit: not run (không có lockfile đổi).
- Top finding: L-01. Dòng cuối của `valueAllowed` (`kind.includes(value)`) là lỗ fail-open tiềm ẩn. Hôm nay không dùng được, đã đo trên toàn bộ schema.
- Not assessed: shader preview (`color-adjust-pass.ts`, `gl-shaders.ts`) vì đường này chỉ ở renderer và không chạm ffmpeg. Q1 (kẹp chroma) và Q4 (track khoá) không phải vấn đề bảo mật. Không xác nhận bằng diff rằng P12a không đổi gì khác trong validator; chỉ đối chiếu file hiện tại với luật S-01.

`$S` = `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/a35a284b-90fc-4f6b-9017-f8601f1bc72c/scratchpad/audit-12a`

## Kết luận cho 4 trọng tâm
1. **Regex `LUTYUV_LINEAR` (`validate-filter-script.ts:15`) không thoát được.**
   - Thứ tự xử lý: tách `;` (`:71`), bóc nhãn, tách `,` (`:75`), tách `:` (`:81`), rồi `=` đầu tiên (`:82`). Giá trị đem test là toàn bộ phần từ sau `y=` đến dấu `:`, `,` hoặc `;` kế tiếp không nằm trong nháy hay ngoặc vuông. Regex neo `^…$`, không có cờ `m`, nên không có kẽ hở xuống dòng.
   - Bảng chữ cái được nhận chỉ gồm `( ) * + - . 0-9 v a l`. Không có `' \ : , ; [ ] = @`, khoảng trắng, NUL hay ký tự ngoài ASCII. Độ dài tối đa 31 ký tự. Regex tuyến tính, không có ReDoS.
   - Mọi `'` và `\` mà `split` giữ lại đều rơi vào một mảnh có kiểm tra: nhãn theo `LABEL`, tên filter là khoá schema, tên option theo `OPTION_NAME`, giá trị theo regex hoặc enum. Không regex nào nhận hai ký tự này, nên một graph được nhận không chứa chúng. Vì vậy cách tách của validator khớp với tokenizer của FFmpeg trên mọi graph lọt qua, ngoại trừ chuyện khoảng trắng Unicode ở L-02 (vẫn an toàn khi hỏng).
   - Probe (`$S/probe-out.txt`): giá trị có NUL đầu/cuối, U+00A0, U+2028, U+FEFF, `\r`, `\t`, U+2212, `：`, `．`, `VAL`, `'`, `\`, `=x`, `@x` đều bị `value-not-allowed`.
   - `movie`/`amovie` không thể xuất hiện. Hai filter này không phải khoá schema, và build đã tắt chúng (`scripts/ffmpeg/configure-flags.txt:94`). Biểu thức `av_expr` không có hàm I/O, và regex chặn mọi tên hàm hay biến khác `val`.
2. **Q3, `kind.includes(value)` ở `:67`: hôm nay không dùng được, là Low tiềm ẩn (L-01).** Đã thử 10 giá trị (`''`, `number`, `size`, `lutyuv-linear`, `lutyuv`, `linear`, `-`, `n`, `e`, `x`) trên mọi cặp filter.option của schema: **0 giá trị được nhận**.
3. **`hue.s` kiểu `number`:**
   - Validator nhận `-1`, `-0`, `-10.5`, `100000`, `00001.5`, và cả 400 chữ số `9`. Nó từ chối `1e5`, `1E5`, `0x10`, `+1`, `.5`, `1.`, `inf`, `nan`, `t`.
   - FFmpeg 9.0.2 xử lý mọi giá trị ngoài dải bằng cách kẹp về [-10, 10] và in cảnh báo, exit 0 (`$S/ff-probe-out.txt`). Giá trị này không đọc file, không phải biểu thức.
   - Compiler không sinh được giá trị ngoài [0, 3], vì có 3 lớp chặn: `ipc-schemas.ts:79-80` gắn `project-schema-defs.ts:90` (`maximum: 3`), sau đó `color-adjust-formula.ts:36` (`assertColorParams`).
   - Không có finding.
4. **Luật S-01 cũ không bị nới.**
   - P12a chỉ thêm `lutyuv: { y }` và `hue: { s }` (`filter-option-schema.ts:18-20`) và một nhánh `valueAllowed` (`:66`).
   - `LABEL`, `OPTION_NAME`, `NUMBER`, `SIZE` (`:10-13`) khớp nguyên văn luật ở `phase-08-security-requirements.md`.
   - `lutyuv` và `hue` nằm ngoài khối `@test-only` (`configure-flags.txt:56-57`).
   - Các option khác của hai filter (`u`, `v`, `a`, `r`, `g`, `b`, `c0..c3`, `h`, `H`) không có trong schema, nên bị `option-not-allowed`.
   - Vitest `tests/unit/shared/export-compiler`: exit 0, 14 file, 152 pass (`$S/vitest-export-compiler.txt`).

## Findings

### L-01 [Low] `valueAllowed` rơi xuống so chuỗi con khi một kind chuỗi chưa có nhánh riêng (Q3)
- Boundary: `.beto.json` → IPC `export:start` → `compileExport` → `validateFilterScript` → spawn ffmpeg.
- Scenario: hôm nay không dùng được. Lỗ chỉ mở khi một phase sau (vd P12b) thêm kind `'expr-x'` vào union `FilterOptionKind` mà quên viết nhánh. Khi đó giá trị `''`, `expr`, `x` lọt qua, vì `'expr-x'.includes('')` là `true` (đã đo trong `$S/probe-out.txt` mục 2b). Nếu option đó nhận giá trị rỗng hay chuỗi con có nghĩa, S-01 thủng mà không có báo hiệu gì.
- Evidence: `src/shared/export-compiler/validate-filter-script.ts:67` `return kind.includes(value);`. TypeScript không chặn trường hợp này. Đã thử với tsc 6.0.3 `--strict` (`$S/tsq/q3.ts`): union `'future-kind' | readonly string[]` gọi `.includes` vẫn biên dịch sạch.
- Impact: không ai mất gì hôm nay. Đây là chốt fail-closed còn thiếu trên validator bảo mật.
- Remediation: thay dòng 67 bằng đoạn dưới. Cách này vừa fail-closed lúc chạy, vừa biến việc thiếu nhánh thành lỗi biên dịch: đã đo, tsc báo `TS2322: Type '"future-kind"' is not assignable to type 'never'`.
  ```ts
  if (typeof kind !== 'string') return kind.includes(value);
  const unhandled: never = kind;
  return unhandled;
  ```
  Đề xuất của PM là `Array.isArray(kind) && kind.includes(value)`. Cách đó đúng lúc chạy nhưng không cho lỗi biên dịch; chọn nó cũng được nếu thêm test bên dưới.
- Verify with: `test_validateFilterScript_empty_or_kind_name_value_rejected_for_every_schema_option` trong `validate-filter-script.test.ts`. Arrange: duyệt mọi filter.option của `FILTER_OPTION_SCHEMA` với giá trị `''` và tên kind. Act: `validateFilterScript('[0:v]f=o=v[o]')`. Assert: không cái nào `ok`. Test này xanh ngay hôm nay. Cổng RED thật là `npm run typecheck` khi có kind mới thiếu nhánh, nhờ `never`, nên không cần thêm kind giả vào schema.
- Confidence: high.

### L-02 [Low] `statement.trim()` cắt khoảng trắng Unicode, FFmpeg thì không (có từ P08, không do 12a)
- Boundary: như L-01.
- Scenario: không có đường do người dùng điều khiển, vì compiler chỉ ghi số và không ghi khoảng trắng (`graph-builder.ts:15,18`). Nếu một stage sau này ghi chuỗi có U+00A0, U+2028 hay U+FEFF ở đầu/cuối statement, validator sẽ nhận mà FFmpeg lại hiểu khác. Đã đo 3 graph validator nhận nhưng FFmpeg từ chối:
  - `; [a]lutyuv=…` ⇒ exit 234 "Trailing garbage"
  - NBSP bao quanh cả graph ⇒ exit 234
  - giá trị `…0.000000 ` ở cuối graph không nhãn ⇒ "Invalid chars"
  
  Cả 3 đều an toàn khi hỏng: job lỗi, không có lệnh nào chạy thêm.
- Evidence: `src/shared/export-compiler/validate-filter-script.ts:47` `let body = statement.trim();`. JS `trim` cắt cả khoảng trắng Unicode, còn graph parser của FFmpeg chỉ bỏ qua ` \n\t\r`.
- Impact: hôm nay không có. Đây là chênh lệch ngữ pháp giữa validator và FFmpeg, loại lỗi thường mở ra bypass ở các phase sau.
- Remediation: ở đầu `validateFilterScript`, thêm `if (!/^[!-~]+$/.test(graph)) return refuse('filter-not-allowed');` (chỉ nhận ASCII in được, không khoảng trắng) và bỏ `.trim()`. Trước khi gộp, chạy `tests/unit/shared/export-compiler` + `filter-policy.test.ts` để xác nhận không graph compiler nào có khoảng trắng; tôi mới đọc `graph-builder.ts`, chưa quét mọi stage.
- Verify with: `test_validateFilterScript_non_ascii_or_whitespace_anywhere_rejected` trong `validate-filter-script.test.ts`. Arrange: 3 graph ở trên cùng `\t`, `\n`. Act: validate. Assert: `ok:false`.
- Confidence: high (về chênh lệch) · medium (về việc compiler không ghi khoảng trắng ở mọi stage).

### L-03 [Low] Luật S-01 trên giấy chưa có loại "kind theo regex đóng"
- Evidence: `filter-option-schema.ts:4-6` ghi "using only 'number', 'size' or an enum". `phase-08-security-requirements.md` (Requirements S-01 và Interfaces) cũng chỉ ghi `number`, `size`, enum. Trong khi đó `filter-option-schema.ts:7` đã có `'lutyuv-linear'`.
- Scenario: phase sau đọc comment cũ thì có hai khả năng. Một là tưởng kind regex vi phạm quy ước. Hai là chép mẫu này thêm một regex lỏng hơn (vd `[^:,;]+`) mà không qua audit.
- Remediation: sửa comment `:4-6` (bản dev đề xuất ở Q2 là được), và ghi vào luật S-01 điều kiện cho một kind regex mới:
  - regex neo `^…$`, không cờ `m`/`s`;
  - bảng chữ cái không chứa `' \ : , ; [ ] =`, khoảng trắng hay ký tự ngoài ASCII;
  - chặn độ dài;
  - có test danh sách giá trị thù địch;
  - security-auditor duyệt.
- Verify with: review tài liệu, không cần test.
- Confidence: high.

## Threat model
| Boundary | Threats considered | Controls found (path:line) | Gaps |
|---|---|---|---|
| `.beto.json` → main (mở file) | số ngoài dải, NaN, thiếu trường, thừa trường | `project-schema-defs.ts:88-90` (min/max), `object()` `additionalProperties:false` `:16-21`, `project-file-service.ts:79` | không |
| renderer → IPC `export:start` | renderer bị chiếm gửi project giả, NaN qua structured clone | `ipc-router.ts:26` (sender tin cậy), `ipc-schemas.ts:79-80` (project schema), `color-adjust-formula.ts:36` (`Number.isFinite` + dải) | không |
| số → chuỗi filter | `toFixed` ra số mũ, `-0`, dấu sai | `color-adjust-formula.ts:40,60-61`. Fuzz 200 704 bộ (B, C, S) gồm biên, `-0`, ±1e-9: 0 phần bị validator từ chối. 5 bộ ngoài dải đều ném `RangeError`, bị bắt ở `export-service.ts:130` ⇒ `INTERNAL` | không |
| chuỗi filter → ffmpeg | chèn option/filter, `/opt=file`, `movie=`, biểu thức `st/while/random`, escape `\`, nháy, Unicode, NUL | `validate-filter-script.ts:15,63-87`, `compile-export.ts:46-50`, `configure-flags.txt:94`, `spawn-ffmpeg.ts:28` (`shell:false`, argv) | L-01, L-02 (tiềm ẩn) |
| ffmpeg chạy | DoS bằng biểu thức, đọc file | regex không có hàm; `lutyuv` tính bảng 256 phần tử một lần; build không có `movie`/`amovie` | không |

## Checked, no finding
- Regex neo, không cờ `m`; `\d` chỉ khớp ASCII; độ dài ≤ 31; không ReDoS: `validate-filter-script.ts:15`.
- Thứ tự tách `;` → `,` → `:` → `=`; `\` giữ ký tự kế tiếp trong mảnh nên mảnh đó trượt regex: `validate-filter-script.ts:20-42,71-87`.
- Biên rộng của regex (C, K tới 999.999999) vô hại: FFmpeg chạy exit 0 và `lutyuv` kẹp kết quả. Compiler chỉ sinh C ∈ [0, 2], K ∈ [-127, 383].
- `hue.s`: FFmpeg kẹp về [-10, 10] và cảnh báo; compiler giới hạn [0, 3] ở 3 lớp (mục 3 ở trên).
- Hai nhãn output trên `lutyuv` (`…[x][o]`) được validator nhận vì `peelLabels` lặp, nhưng FFmpeg từ chối "More output link labels … 2 > 1" (exit 234). An toàn khi hỏng, có từ P08.
- Option khác của `lutyuv`/`hue` ⇒ `option-not-allowed`: test `:161-167` và probe.
- Test `:148` đúng là U+2028 (đã kiểm bằng `od`), không phải dấu cách trùng với `:135`.
- `compileExport` validate mọi pass có graph trước khi trả plan: `compile-export.ts:46-50`. Test mock stage ghi `hue=/s=/etc/passwd` ⇒ `VALIDATION_ERROR`: `compile-export.test.ts:153`.
- Spawn dùng argv, `shell:false`, env tối thiểu: `spawn-ffmpeg.ts:28`.

## Next steps
1. Owner `fullstack-developer` (12b, vì 12b sửa tiếp khối P12): sửa L-01 (3 dòng + 1 test) và L-03 (comment). L-02 tuỳ chọn, chạy cả bộ `export-compiler` sau khi sửa.
2. Owner `tester`: thêm 2 test ở L-01 và L-02.
3. Owner `code-reviewer`: dòng Risk của 12a có thể để Low; không cần re-audit cho L-01/L-03, chỉ cần re-audit nếu 12b thêm một kind regex mới (vd geometry `xfade`/`fade`).

## Câu hỏi treo
- **Q-A (owner/PM): chấp nhận "kind theo regex đóng" là loại giá trị thứ tư của S-01 không?** Luật owner duyệt ngày 2026-11-14 chỉ có `number`, `size` và enum.
  - Khuyến nghị: chấp nhận, kèm 5 điều kiện ở L-03. Build không có `eq`, `lutyuv.y` chỉ nhận biểu thức, và giá trị là số liên tục nên không viết thành enum được.
  - Hệ quả nếu chọn sai: nếu từ chối, P12a phải bỏ chỉnh độ sáng/tương phản, hoặc build lại FFmpeg có `eq` (thêm một filter vào bề mặt LGPL và lặp lại C-1). Nếu chấp nhận mà không ghi điều kiện, phase sau có thể thêm regex lỏng mà không qua audit.
  - Độ tin cậy: cao.
- **Q-B (PM): sửa L-01 trong 12b hay mở task riêng?**
  - Khuyến nghị: làm trong 12b, vì 12b có thể thêm kind cho `xfade`/`fade`, đúng lúc cái chốt `never` có tác dụng.
  - Hệ quả nếu chọn sai: để sau 12b thì kind mới đầu tiên chạy mà không có chốt biên dịch. Nếu nó thiếu nhánh, S-01 thủng mà không có báo hiệu gì.
  - Độ tin cậy: trung bình (chưa đọc phase 12b để biết có kind mới hay không).

## Đính chính L-01 (PM 2026-12-07)
- Đoạn sửa đề xuất ở L-01 (`const unhandled: never = kind; return unhandled;`) fail-open lúc chạy: nó trả tên kind (chuỗi khác rỗng = truthy). Bản đã áp dụng ở `src/shared/export-compiler/validate-filter-script.ts:67-71` là `void unhandled; return false;` (tsc vẫn báo TS2322 khi thiếu nhánh). Bằng chứng: mutant FO2 làm 34 test đỏ, mục "Fix round 1" trong `fullstack-developer-261206-t063-phase-12a.md`. Không chép đoạn cũ.
