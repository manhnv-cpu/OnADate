# Review code phase 11a (gain/fade) và 12a (chỉnh màu) — BETO

Người review: code-reviewer · Ngày: 2026-12-06 · Repo: `/Users/nguyenvanmanh/AI-Workspace/src/OnADate`

## Verdict
- Critical issues: 0
- Risk: medium
- Secret scan: clean (46 file, scanner `security-scanner`, 0 hit)
- Typecheck: pass (`npm run typecheck`, rc 0, tôi chạy lại)
- Lint: pass (`npx eslint` trên đường dẫn đã đổi của 11a/12a, rc 0; `npm run lint` toàn repo do PM chạy rc 0, tôi không chạy lại)
- Build: not run (tester đang chạy e2e/golden dùng chung `out/`; `electron-vite build` ghi đè `out/`)
- Tests: 526/526 (unit tập con: `tests/unit/shared`, `renderer/audio`, `renderer/effects`, `renderer/preview`, `renderer/i18n.test.ts`; 59 file, rc 0). Integration, e2e, golden, `gate:release`: not run (tester đang chạy / brief cấm)
- Handoffs: security-auditor (kind validator mới `lutyuv-linear`, S-01; plan đã yêu cầu, chưa có báo cáo)
- Plan tasks: 22/24, missing: bước 12 của 11a và của 12a (`gate:release`, PM chạy ở mốc chung; các lệnh còn lại của bước 12 đã có số của dev)

Risk `medium`: không có High. Các phát hiện Medium là lỗ hổng về bằng chứng (test chỉ chứng minh một điểm), một đoạn mã fail-open tiềm ẩn ở validator, và docs lệch.

## Scope
- Phạm vi: working tree so với HEAD `b87a866` (không có commit cho thay đổi này). Chỉ review phần 11a/12a theo báo cáo dev; file chung với P10 (`i18n.ts`, `Toolbar.tsx`, `ipc-contract.ts`, `video-clip-chain.ts`, `timeline-commands.ts`...) không review.
- File "Sửa" (11): `preview-engine/{audio-engine.ts,audio/audio-gain-plan.ts,gl-shaders.ts,passes/color-adjust-pass.ts}`, `shared/export-compiler/{audio-chain.ts,filter-option-schema.ts,stages/audio-gain-stage.ts,stages/color-adjust-stage.ts,validate-filter-script.ts}`, `tests/unit/renderer/preview/audio-engine.test.ts`, `tests/unit/shared/export-compiler/validate-filter-script.test.ts`.
- File mới (35 trong danh sách untracked đã lọc): `src/shared/{audio-gain,color-adjust-formula}.ts`, `src/renderer/features/{audio,effects}/**`, test unit/integration/e2e/golden tương ứng. Xem danh sách đầy đủ ở brief.
- Đã đọc: phase-11a, phase-12a, chỉ mục phase-11/12 (mục "Owner duyệt 2026-12-06"), hai báo cáo dev, `CLAUDE.md` của repo. `docs/` chỉ đối chiếu các dòng liên quan (không có `code-standards.md`).
- Kiểm tay đã chạy: `rg` hai điều kiện thành công của phase (`volume=volume=-|dB'` trong `src/shared/export-compiler`, `eq=|'clip\(` trong `src/shared`): cả hai rc 1 (rỗng, đạt). ffmpeg vendored: `lutyuv` + `hue` chạy được trên `yuva420p` (lớp trên). Regex `LUTYUV_LINEAR` từ chối chuỗi kết thúc bằng `\n` (node: false).

## Critical
Không có.

## High
Không có.

## Medium

**M1. `valueAllowed` rơi xuống `kind.includes(value)` — fail-open tiềm ẩn nếu có kind chuỗi mới (S-01; 12a Q3).**
`src/shared/export-compiler/validate-filter-script.ts:67`
```ts
  if (kind === 'lutyuv-linear') return LUTYUV_LINEAR.test(value);
  return kind.includes(value);
```
Sau khi loại 3 kind chuỗi, TypeScript hiểu `kind` là `readonly string[]`. Thêm một kind chuỗi thứ tư mà quên viết nhánh riêng thì `kind` vẫn hợp lệ cho `String.prototype.includes`: không có lỗi biên dịch, và `value` là chuỗi con bất kỳ (kể cả chuỗi rỗng) sẽ lọt. Hiện tại không khai thác được (mọi kind đã có nhánh), nên không phải Critical, nhưng đây là rào bảo mật S-01 và kind mới vừa được thêm đúng ở chỗ này.
Sửa (một đoạn, không đổi hành vi hiện tại, không cần thêm kind giả để viết test RED vì lỗi nằm ở biên dịch):
```ts
if (Array.isArray(kind)) return kind.includes(value);
const unhandled: never = kind; // thêm kind mới mà thiếu nhánh ⇒ typecheck đỏ
return unhandled;
```
Làm ngay trong 12a, không chờ lượt security-auditor (đổi 1 chỗ, rủi ro gần bằng 0).

**M2. Shader preview chỉ được chứng minh ở một điểm tham số và bằng test so chuỗi nguồn; golden chưa có negative control (T1, T2; AC-026).**
- `tests/unit/renderer/effects/color-adjust-pass.test.ts:33-46` kiểm GLSL bằng `toContain`/`toMatch` (hệ số `0.2126`, `219.0`, chuỗi `128.0 + 255.0 * bcs.x`...). Test này xanh kể cả khi hệ số ở hàng `vec3 back = ...` (`color-adjust-pass.ts:22`, `0.187324`, `0.468124`) hoặc dấu của chroma sai, vì các số đó không được assert. Đây là "shape guard", không phải test hành vi.
- Bằng chứng hành vi duy nhất của shader là golden `tests/golden/effects-transitions.spec.ts:21` với một bộ (B 0,2; C 1,5; S 1,5) trên một màu phẳng (128,160,128), dung sai ±5. Chưa có ca độ sáng âm, tương phản < 1, bão hoà < 1 ở phía preview. Phía export thì đã có (`color-formula-ffmpeg.test.ts` 6 bộ so với ffmpeg thật).
- Dev ghi rõ golden "không chạy RED" (báo cáo 12a, mục Chưa kiểm chứng). Mutant M5 chỉ chạy trên test chuỗi ở trên, không chạy trên golden.
- Golden không nằm trong CI (`.github/workflows/ci-verify.yml` không có `test:golden`; theo thiết kế dự án T-036), nên bằng chứng AC-026 phía preview phụ thuộc lượt chạy tay.
Sửa: (a) thêm một ca golden thứ hai cùng fixture với bộ (B −0,3; C 0,6; S 0,5): kỳ vọng RGB tính từ `adjustYuv8` rồi đổi sang RGB BT.709 (đo một lần, ghi số tuyệt đối, dung sai ±5), tốn thêm một lượt golden; (b) nhờ tester chạy negative control cho golden hiện có: đổi tạm `uBcs` về `vec3(0,1,1)` trong bản copy ở `/tmp` hoặc scratchpad, kỳ vọng FAIL; (c) giữ test chuỗi nhưng đổi tên/ghi chú là "shape guard".

**M3. Công thức gain/fade được mã hoá hai lần: hàm `fadeEnvelope` (preview) và chuỗi `afade` (export). Không có test nào so hai bên (11a, trọng tâm "không lệch").**
`src/shared/audio-gain.ts:25-29` dùng `min(rampIn, rampOut)`; `src/shared/export-compiler/stages/audio-gain-stage.ts:17-19` phát hai `afade` nối tiếp, FFmpeg nhân hai đường dốc. Hai cách này bằng nhau chỉ khi hai đoạn fade không chồng nhau (fade vào + fade ra ≤ độ dài clip, store đảm bảo). Test hiện tại kiểm từng bên bằng giá trị chữ (`audio-gain-stage.test.ts:36-41`, `audio-gain-plan.test.ts:26-43`), không có test nào tính "hệ số hiệu dụng của chuỗi filter" rồi so với `clipGainAt`. Một thay đổi sau này ở một bên (ví dụ đổi `curve=tri` sang `qsin`, hoặc đổi `min` thành tích) sẽ không làm test nào đỏ.
Ghi nhận: bằng chứng đo PCM (`audio-export.test.ts:56-69`) chỉ kiểm export, và preview không đo âm thanh (dev đã nêu).
Sửa: một unit test trong `audio-gain-stage.test.ts`: parse `volume` và `afade` từ `audioGainFilters(...)`, tính hệ số hiệu dụng theo định nghĩa FFmpeg (`tri` tuyến tính, nhân các filter) tại ~20 offset trong 4 cấu hình (không fade; chỉ vào; chỉ ra; vào + ra = đúng độ dài clip), assert `|hiệu dụng − clipLinearGain| ≤ 1e-6`. Đây cũng là ca biên fade vào + fade ra = độ dài clip mà hiện chưa ai test ở phía export.

**M4. Docs lệch với code (V4/S2): công thức màu và quy tắc S-01.**
- `docs/ARCHITECTURE_DECISIONS.md:55`: ``lutyuv=y='clip((val-128)*C+128+255*B,minval,maxval)',hue=s=S`` — code thật: `lutyuv=y=(val-128)*C±K` (không nháy, không `clip`), K = 128 + 255·B.
- `docs/ARCHITECTURE_DECISIONS.md:99`: "Filter graph chỉ nhận số, kích thước hoặc enum" — nay còn kind `lutyuv-linear` (regex đóng).
- `src/shared/export-compiler/filter-option-schema.ts:4-6` (comment): "using only 'number', 'size' or an enum" — đã lỗi thời (12a Q2).
Dev không được sửa `docs/**` theo phase. Việc cho `docs-manager`; riêng comment ở `filter-option-schema.ts` xem Q2 bên dưới.

## Low

**L1. `it.each` với `%o` bị cắt tên (T6, vitest 5.1.0 tôi vừa chạy).**
`tests/unit/shared/color-adjust-formula.test.ts:106-115` — tên thực tế `...({ brightness: 0, contrast: 1, …(1) })` xuất hiện hai lần (saturation 3,01 và −0,01), `{ brightness: 0, contrast: …(2) }` tương tự cho NaN/Infinity. Tên trùng thì file baseline tên test (`reports/test-name-baselines`) không phân biệt được ca nào rớt. Tương tự `tests/integration/transitions/color-formula-ffmpeg.test.ts:42` (`SETS` + `%o`). Sửa: vòng `for` gọi `it(...)` với nhãn viết tay (`'b1.01'`, `'nan'`...).

**L2. Hostile list của validator: thiếu ca "chỉ có `\n` ở cuối", và một ca dùng ký tự vô hình.**
`tests/unit/shared/export-compiler/validate-filter-script.test.ts:148` chứa U+00A0 thật trong chuỗi (hiển thị giống dòng 135 có dấu cách). Dùng `' '` để người đọc thấy. Thêm `'(val-128)*1.000000+0.000000\n'`: tôi đã kiểm bằng node, regex trả false, nhưng không test nào ghim điều này (`$` của JS không có cờ `m` thì không khớp trước `\n`; đây chính là ca mà người sửa regex sau này dễ làm hỏng).

**L3. `applyEffectEdit` xoá mọi notice khi thành công; `applyAudioEdit` chỉ xoá notice của mình (S3, bất đối xứng giữa hai nhánh cùng đợt).**
`src/renderer/features/effects/effects-actions.ts:13` `if (timelineUi.get().notice) timelineUi.set({ notice: null });` so với `audio-actions.ts:25` (có tiền tố `audio.notice.`, có test `..._keeps_a_notice_of_another_feature`). Hệ quả: sửa màu xong làm biến mất notice "track bị khoá" của timeline. `text-actions.ts` cũng làm kiểu cũ. Sửa: áp cùng tiền tố cho effects, thêm test tương ứng.

**L4. `audio-actions.ts` viết lại thứ timeline đã có (DRY).**
`audio-actions.ts:12-15` (`brokeFadeLimit`) và khoá `audio.notice.fadeTooLong` (vi/en) lặp `rejectNoticeKey` (`timeline-actions.ts:30`) và `timeline.notice.rejected.FADE_TOO_LONG` (đã có, `timeline/locales/{vi,en}.json:39`). Hơn nữa đường này gần như không bao giờ chạy từ inspector vì ô fade đã kẹp trước (`AudioInspector.tsx:32-33`). Sửa (tuỳ chọn): gọi `rejectNoticeKey(result.error.details)`, bỏ `brokeFadeLimit` và hai khoá locale; nhưng nếu giữ làm lưới an toàn thì chấp nhận được.

**L5. Gain preview bắt đầu từ 0 với hằng số 10 ms: phần mở đầu của clip vào trong lúc phát nhỏ hơn export (D4).**
`src/renderer/preview-engine/audio-engine.ts:56` đặt `gain.value = 0`, rồi `:69` `setTargetAtTime(linear, now, 0.01)`: đạt ~95% sau ~30 ms (3τ), ~99% sau ~46 ms (đúng như comment dòng 7). Export không có đoạn này. Owner đã duyệt "giữ 10 ms làm mượt" (phase-11 Q5), nhưng ý duyệt là chống "rè" theo bước khung, không nhất thiết là cả phần vào từ 0. Ảnh hưởng nhỏ, chỉ preview, chủ yếu nghe được ở tiếng bắt đầu đột ngột (ví dụ tiếng "beep" ở đầu clip). Sửa nếu muốn: lần `setGain` đầu sau `attach` dùng `setValueAtTime`, các lần sau mới dùng `setTargetAtTime`. Test hiện tại (`audio-engine.test.ts:70-82`) chỉ kiểm tham số gọi, giữ nguyên được.

**L6. Nhánh `track ? ... : []` ở export và `return 0` ở preview không đối xứng (S1/S3), nhưng không tới được.**
`src/shared/export-compiler/audio-chain.ts:24` `...(track ? audioGainFilters(clip, track, at.durUs) : [])` so với `audio-gain-plan.ts:9` `if (!track) return 0`. `buildTimelineIndex` chỉ đưa vào `audioLane` clip có track (`timeline-index.ts:102-103`), nên `track` luôn có. Sửa: `if (!track) throw` hoặc bỏ ternary, để nếu có ngày tới được thì lỗi hiện ra thay vì phát ở mức 0 dB.

**L7. `appliesTo` của section effects là O(số track × số clip).**
`src/renderer/features/effects/inspector-section.tsx:8` `p.tracks.some(... p.clips.some(...))`. Dùng `find` clip rồi `find` track như `audioSectionApplies` (`audio-actions.ts:32-33`). Chạy mỗi lần chọn, chưa gây vấn đề với 200 clip.

**L8. Nhánh "bỏ colorAdjust thừa của file cũ" chưa có test.**
`src/renderer/features/effects/effects-commands.ts:36` `if (clip.effects.length !== others.length + 1) clip.effects = [current, ...others];` — không test nào dựng clip có hai effect `colorAdjust`. Thêm test: dựng project 2 effect, `setColorAdjustCommand` giữ effect đầu và còn 1 effect; `resetColorAdjustCommand` xoá cả hai.

**L9. Comment đầu `color-adjust-formula.ts` không nói về khoảng hở chroma 16..240 (12a Q1).**
`src/shared/color-adjust-formula.ts:1-4`: thêm một dòng: "lutyuv chạy thì ffmpeg kẹp U/V về 16..240; công thức không mô hình hoá, xem `color-formula-ffmpeg.test.ts` ca `..._clamps_untouched_chroma_to_16_240`". Hiện chỉ có trong test và báo cáo dev.

## Tech debt
- `AudioInspector.tsx:7-8`, `EffectsInspector.tsx:8,10`, `SubtitleInspector.tsx:6-7`: ba feature nhập `NumberField`/`text.css` từ `features/text/`. Nên chuyển `fields.tsx` và lớp `tx-*` sang chỗ dùng chung (ví dụ `features/inspector/`) khi làm P14. Nút Reset (`EffectsInspector.tsx:35`) mượn lớp `tx-notice-actions`, đúng tác dụng bố cục nhưng sai tên ngữ nghĩa.
- Chặn sửa trên track khoá cho mọi section inspector: một quyết định chung (xem Q1 11a, Q4 12a).
- Golden không chạy trong CI (T-036); AC-026 phía preview chỉ có bằng chứng từ lượt chạy tay.
- Gain cộng tới +24 dB với `amix normalize=0`, không limiter: dev và plan đã ghi là giới hạn đã biết.

## Declined to judge
- Clip trên track khoá sửa được gain/fade/màu: theo hai câu hỏi treo, cần owner/PM phán quyết (không có FR/AC; `requirements/FRD.md` không nhắc khoá track).
- Trim ngắn clip dưới tổng fade bị store từ chối `FADE_TOO_LONG` (thông báo có sẵn `timeline.notice.rejected.FADE_TOO_LONG`), trong khi `splitClipCommand` tự kẹp fade (`timeline-commands.ts:91-97`). Bất đối xứng này lộ ra khi 11a cho phép đặt fade; ngoài phạm vi 11a, đề nghị PM ghi nhận cho P14 hoặc 11b.
- Màu lúc phát bằng proxy qua Chromium (không phải khung tạm dừng/chụp) chưa đo: plan đã nêu là giới hạn, không chặn AC.
- Độ khớp preview ↔ export của âm thanh ở mức nghe thực: preview chỉ kiểm bằng AudioContext giả; không có AC đo.
- e2e chỉ chạy ở locale vi; khoá vi/en có test cùng bộ khoá (`i18n.test.ts:84`, tôi đã chạy xanh).
- Bảo mật sâu của kind `lutyuv-linear`: chuyển security-auditor; first-pass của tôi ở mục "Security first-pass" bên dưới.

## Checklist 12 mục
1. Correctness: sạch. Tôi kiểm công thức: `trunc` rồi kẹp (JS) tương đương `floor(clamp)` (GLSL) với giá trị âm; `Math.round` vs `floor(x+0.5)` cùng nửa-lên; hệ số BT.709 ngược (`1.5748`, `1.8556`, `0.187324`, `0.468124`) đúng. `k < 0` với `-0` xử lý đúng (`"+0.000000"`). Fade vào + ra chồng nhau chỉ khi vượt độ dài clip, store chặn.
2. Atomicity/races: sạch. `liveParams` đọc store lúc commit (`EffectsInspector.tsx:15-19`) tránh ghi đè bằng giá trị cũ; `AudioInspector` lấy `max` của ô fade từ render, tuần tự theo blur nên chấp nhận được.
3. Error handling: sạch. Lệnh ném `RangeError`/`Error` trước khi đụng draft, store báo `INTERNAL`, có test; `compileExport` ném thì `export-service.ts:130` bắt, dọn thư mục tạm, trả `INTERNAL`.
4. Data/side effects: sạch. Không ghi file mới, không IPC, không migration.
5. Type safety/lint: sạch (xem M1 cho kiểm tra kind). Scanner type-safety: 7 HIGH đều là giá trị literal `{}` (`apad: {}`, `data: {}`), không phải kiểu; 2 LOW là `{} as HTMLMediaElement` trong test, một cái có sẵn từ trước. Không `any`, không `@ts-ignore` mới.
6. Tests: xem M2, M3, L1, L2, L8. Điểm tốt: RED thật cho bước 1-6, 9, 10 của 11a và bước 1-3, 7, 8 của 12a; kiểm âm tính bằng mutant; số đo tuyệt đối (PCM, YUV, RGB), ngưỡng có biên.
7. Integration: sạch. `audioGainFilters` đổi chữ ký 3 tham số, caller duy nhất `audio-chain.ts:24` đã sửa; `FilterOptionKind` mở rộng, `valueAllowed` là consumer duy nhất (M1); `clipGainAt` giữ chữ ký.
8. Observability: sạch (không có đường nền mới; lỗi báo qua notice và `INTERNAL`).
9. Code quality: xem L3, L4, L6, L7, tech debt. File đều < 200 dòng (lớn nhất `validate-filter-script.test.ts` 176; code lớn nhất `audio-engine.ts` 95).
10. Task completeness: xem Plan tasks. Không còn `TODO/FIXME/console.log/.only/.skip` trong 46 file đã quét. IPC giữ v4 (`ipc-contract.ts:10`), không thêm nút toolbar (`rg` audio/effects/color trong `Toolbar.tsx`, `toolbar-action-types.ts`, `app/locales`: không hit), không đổi `package.json`/`package-lock.json` (`git diff --stat` rỗng).
11. Security first-pass: validator `LUTYUV_LINEAR` neo hai đầu (`^...$`), không cờ `m`/`u`, `\d` ASCII, độ dài chặn `{1,3}` và `{6}`; kind chỉ gắn với `lutyuv.y`, `lutyuv.u/v` và `hue.h` không có trong schema; 22 biến thể hostile bị từ chối; số vào graph luôn qua `assertColorParams`/`clampGainDb` rồi `toFixed(6)`. Không thấy lỗ hổng, kèm M1 là điểm cứng hoá nên làm. Bắt buộc security-auditor duyệt trước merge theo plan.
12. Performance: sạch. Shader có nhánh tắt (`bcs == vec3(0,1,1)`); `setTargetAtTime` mỗi khung chỉ khi gain đổi (`chain.last`); `colorParamsOf` cấp phát một object nhỏ mỗi lớp mỗi khung, bỏ qua được.

## review-lessons
- T1: M3 (cả hai phía dùng cấu hình thuận), M2 (test chuỗi nguồn). Fixture âm thanh chỉ có sine đơn, nhưng đúng mục tiêu AC-025 (đã được owner duyệt).
- T2: 11a có negative control đầy đủ (bước 7, 8, 11); 12a có mutant M1-M5 và `shasum -c` 24/24; còn thiếu cho golden (M2).
- T3: golden không có job CI (M2, tech debt); integration có job `ci-verify.yml:92-94`; e2e có `:63-64`.
- T4: các vòng `forEach(expect)` ở `audio-export.test.ts:65,67` có 10 phần tử cố định, không rỗng.
- T5: các chính sách đã ghim: NaN ném `RangeError` (`audio-gain.test.ts:24`), track thiếu → 0 (`audio-gain-plan.test.ts:61`), mute → không có luồng audio (`audio-export.test.ts:44`), kẹp chroma của lutyuv (`color-formula-ffmpeg.test.ts:63`).
- T6: L1.
- S1: L6. S3: L3, L6. V2: không file nào sát trần. V3: toàn bộ file mới 11a/12a đang untracked (35 file trong danh sách của brief): phải `git add` trước khi build tarball/commit, nếu không rơi mất. G-nhóm: không có hook.
- Phần C/V4: docs lệch (M4).

## Positive observations
- Công thức tách một module (`audio-gain.ts`, `color-adjust-formula.ts`), stage export và preview đều gọi lại; không có số ma thuật rải rác.
- Dev đo AAC ở mép fade trước khi code (−69,6 / −70,9 dBFS so với ngưỡng −50), cửa sổ cuối tính theo T của timeline chứ không theo cuối file, và có assert độ dài PCM ≥ T (`audio-export.test.ts:61`): tránh được PASS giả mà phase cảnh báo.
- Ghi rõ trung thực bước nào RED thật, bước nào chỉ là negative control; báo cáo liệt kê câu hỏi treo kèm khuyến nghị.
- Test so với ffmpeg thật (6 bộ tham số trên ramp 256 mức, Y lệch 0) và ca "lutyuv kẹp chroma" ghi lại khoảng hở thay vì giấu.
- Hostile list của validator rộng (22 biến thể + kiểm kind không lan sang option khác).
- Dev lập luận để giữ nguyên hợp đồng: không IPC, không schema, không dependency, không toolbar.

## Recommended actions
1. (Trước merge 12a) M1: đổi nhánh cuối `valueAllowed` thành `Array.isArray` + `never`. Một đoạn, không cần test mới.
2. (Trước merge) M2: tester chạy negative control cho golden AC-026 và thêm một ca golden thứ hai với tham số khác dấu/khác chiều (B âm, C < 1, S < 1).
3. M3: thêm test hệ số hiệu dụng của chuỗi `volume`/`afade` so với `clipLinearGain`, gồm ca fade vào + ra = độ dài clip.
4. M4: docs-manager sửa `docs/ARCHITECTURE_DECISIONS.md:55` và `:99`; sửa comment `filter-option-schema.ts:4-6` (12b làm cùng khối P12, theo Q2).
5. L1, L2, L8: sửa tên `it.each`, thêm ca `\n` cuối, thêm test nhánh effect thừa. L3: cùng tiền tố notice cho effects. L5: tuỳ chọn, ghi lại nếu bỏ qua.
6. PM: ghi các mục Declined to judge vào plan (khoá track, trim vs split, màu proxy) và nhớ `git add` file mới trước khi build.
7. Sau khi sửa, tester chạy lại: unit đầy đủ, `tests/integration/audio`, `tests/integration/transitions`, golden effects; PM chạy `gate:release` rồi mới đóng bước 12.

## Questions for the user

**11a Q1. Gain/fade của clip trên track khoá có nên bị chặn không?**
Khuyến nghị: chưa chặn trong 11a/12a; làm một quy tắc chung cho mọi section inspector (text, subtitle, audio, effects), ví dụ ô nhập `disabled` khi track của mục đang chọn khoá, trong P14. Riêng nút "Tách audio" của 11b phải từ chối trên track khoá vì nó tạo clip (đổi cấu trúc timeline, cùng loại với thao tác bị chặn ở `timeline-actions.ts:60-104`). Lý do: hiện "khoá" chỉ chặn thao tác cấu trúc (di chuyển, cắt, xoá, thả); `patchTextOverlay` (`text-actions.ts:45-49`) cũng không kiểm khoá, nên làm riêng cho audio sẽ lệch với text và effects. Không có FR/AC nào về khoá track.
Hệ quả nếu chọn sai: nếu cần chặn mà chưa làm, người dùng đổi được âm lượng trên track tưởng đã khoá (hoàn tác được, không mất dữ liệu). Nếu chặn riêng audio ngay bây giờ, hành vi mỗi section một kiểu và phải sửa lại khi làm quy tắc chung; chi phí chặn sau này khoảng 0,5 ngày mỗi section, thấp hơn nếu làm ở `InspectorPanel`.
Độ tin cậy: trung bình (phán đoán UX, không có yêu cầu nào để dẫn).

**11a Q2. Ô fade kẹp im lặng khi nhập vượt phần còn lại: có cần báo không?**
Khuyến nghị: giữ như hiện tại cho MVP. Ô sẽ hiện lại đúng giá trị thật ngay sau blur (`NumberField` làm vậy cho mọi ô có khoảng, `fields.tsx:121-123`), nhất quán với các ô khác, store vẫn là lưới thứ hai. Nếu muốn có thông báo thì dùng khoá có sẵn của timeline (xem L4) thay vì thêm khoá mới.
Hệ quả nếu chọn sai: người dùng gõ 3 s thấy 1 s mà không biết vì sao; không mất dữ liệu, sửa bằng một dòng gọi `notify` trong `onCommit` khi giá trị bị kẹp.
Độ tin cậy: trung bình.

**11a Q3. Biên AC-022 còn 0,61 dB (t = 150 s đo +2,61 dB so với +2 dB): nới cửa sổ hay giữ?**
Khuyến nghị: giữ nguyên cửa sổ 0,1 s và ngưỡng +2 dB, đúng bảng AC của `phase-11-audio-mix-gain-detach-fade.md`. Fixture và export đều xác định (dev chạy 3 lần cùng số); thông báo lỗi của test in cả hai mức (`music-bed.test.ts:44-45`), nên nếu đổi build FFmpeg hoặc sinh lại `music-7min.m4a` mà đỏ thì người đọc thấy ngay con số. Tôi không chạy lại test này (integration 58 s, tester đang chạy suite song song); các số trong ý kiến này lấy từ báo cáo dev.
Hệ quả nếu chọn sai: nếu giữ, một lần regen fixture có thể làm test đỏ vì lý do không liên quan code, sửa bằng dịch mốc t hoặc nới cửa sổ lúc đó. Nếu nới ngay, phải đổi bảng AC và mất sự khớp với chỉ mục.
Độ tin cậy: trung bình (số liệu do dev đo, chưa kiểm lại).

**12a Q1. lutyuv kẹp U/V về 16..240; công thức và preview thì không. Chấp nhận hay phát thêm `:u=val:v=val`?**
Khuyến nghị: chấp nhận như hiện tại, không nới S-01. Preview đi từ RGB sang BT.709 limited nên chroma không bao giờ ra ngoài 16..240 (màu xanh/đỏ thuần cho đúng U = 240), nguồn limited chuẩn cũng vậy; test `color-formula-ffmpeg.test.ts:63-72` ghi lại hành vi. Thêm một dòng vào comment `color-adjust-formula.ts` (L9).
Hệ quả nếu chọn sai: nguồn có chroma ngoài dải (hiếm: overshoot) lệch vài mức chroma giữa export và preview, chỉ khi `lutyuv` chạy (B ≠ 0 hoặc C ≠ 1). Nếu chọn phương án kia thì phải sửa `colorFilterParts`, schema (thêm `u`, `v` enum `['val']`), test, và security-auditor có thêm hai option để duyệt, khoảng 0,5 ngày.
Độ tin cậy: cao (đo của dev ở `color-formula-ffmpeg.test.ts:63-72`, tôi kiểm lại phần "preview không sinh chroma ngoài dải" bằng tính toán).

**12a Q2. Comment `filter-option-schema.ts:4-6` đã lỗi thời. Ai sửa, khi nào?**
Khuyến nghị: để 12b sửa luôn (12b thêm `xfade`, `fade` vào đúng khối này), dùng văn bản dev đề xuất; bổ sung ý "kind có regex đóng phải được security-auditor duyệt". Nếu 12b chưa chạy ngay, PM cho phép dev 12a sửa đúng 1 dòng comment đó.
Hệ quả nếu chọn sai: chỉ là comment sai; người đọc sau có thể coi kind regex là phạm quy ước, hoặc thêm kind mới mà bỏ qua review S-01.
Độ tin cậy: cao (dòng 4-6 của file, đã đọc).

**12a Q3. Đổi dòng cuối `valueAllowed` thành fail-closed?**
Khuyến nghị: có, làm ngay trong 12a theo dạng ở M1 (`Array.isArray` rồi `never`), không chờ lượt audit. Lỗi nằm ở biên dịch nên không cần dựng kind giả để có test RED; mutant tương ứng là thêm một kind chuỗi vào union mà không có nhánh và xem `npm run typecheck` đỏ.
Hệ quả nếu chọn sai: nếu để nguyên, một kind chuỗi mới thiếu nhánh sẽ nhận mọi chuỗi con (kể cả rỗng) mà không có lỗi nào báo, tức là lỗ S-01 im lặng. Nếu sửa thì hành vi hiện tại không đổi.
Độ tin cậy: cao (`validate-filter-script.ts:63-68`).

**12a Q4. Chỉnh màu trên clip thuộc track khoá: chặn hay giữ?**
Khuyến nghị: giữ cho 12a, chốt chung với 11a Q1 (một quy tắc cho cả bốn section, làm ở P14). Dev đúng khi nói text inspector không kiểm khoá (`text-actions.ts:45-49`; chỉ `addTextAtPlayhead` kiểm ở dòng 30).
Hệ quả nếu chọn sai: người dùng kỳ vọng "khoá = không sửa gì được" sẽ thấy màu đổi trên clip đã khoá (hoàn tác được). Chặn sau này tốn khoảng 0,5 ngày cho mỗi section nếu làm lẻ.
Độ tin cậy: trung bình.

---

## Re-review fix round 1 (2026-12-07)

Người review: code-reviewer · Phạm vi: chỉ phần dev sửa theo D3 của owner (8 file đã liệt kê trong brief). Không có git, nên đối chiếu bằng cách đọc code hiện tại và đối chiếu số liệu dev với lần chạy của tôi. Đã đọc: mục "Fix round 1" của hai báo cáo dev, đính chính L-01 ở cuối báo cáo audit, review cũ M1-M3.

### Verdict
- Critical issues: 0
- Risk: medium (chỉ vì M4 docs còn mở, việc của docs-manager; phần code/test của vòng này: low)
- Secret scan: clean (8 file, `security-scanner`, 0 hit)
- Typecheck: pass (`npm run typecheck`, rc 0, tôi chạy lại)
- Lint: pass (`npx eslint` trên 8 file đã đổi, rc 0, tôi chạy lại)
- Build: not run (tester đang chạy e2e/golden dùng chung `out/`)
- Tests: 113/113 (`npx vitest run --project unit` trên `validate-filter-script`, `audio-gain-stage`, `audio-gain-preview-export-parity`, `color-adjust-formula`; 4 file, rc 0). Integration, golden, e2e, `gate:release`: not run (brief cấm / tester đang chạy)
- Handoffs: none (audit L-01 đã có đính chính; theo audit chỉ cần re-audit nếu 12b thêm kind regex mới)
- Plan tasks: 22/24, missing: bước 12 của 11a và 12a (`gate:release`, PM chạy ở mốc chung). Dev ghi 12a là `partial` vì H3 (xem Q1)

### Kết luận theo từng mục của review cũ
| Mục | Kết quả | Bằng chứng của tôi |
|---|---|---|
| M1 fail-closed | **Đóng** | Lúc biên dịch: bản sao `src/shared` thêm kind `'future-kind'` vào union, `tsc --strict` báo `validate-filter-script.ts(69,9): error TS2322: Type '"future-kind"' is not assignable to type 'never'`; bản gốc rc 0. Lúc chạy (72 test, bản sao có mutant): mất nhánh `lutyuv-linear` + đuôi `return unhandled` (đoạn audit gốc) làm đỏ **34/72** (khớp số dev); mất nhánh + `return false` đỏ 3/72 (các ca "chấp nhận", tức là bị từ chối hết, đúng fail-closed); đuôi `return true` với nhánh còn nguyên vẫn xanh 72/72 vì đó là mã không tới được, chỉ `never` chặn lúc biên dịch. Hai lớp bổ sung nhau, không thừa. |
| M2 golden ca 2, ca 3 | **Đóng** (số học đúng; chưa chạy golden, xem N3) | Tôi tính tay lại: ca 2 xanh dương (31,239,117) → Y'=trunc(44,3)=44, U'=round(216,8)=217, V'=round(119,2)=119 → RGB (16,5; 18,4; 220,6); vàng (218,16,138) → (156,38,136) → (177,4; 177,9; 0 sau kẹp). Ca 3: Y'=trunc(57,35)=57, chroma 128 → (57-16)·255/219 = 47,7. Khớp văn bản trong spec và hàm `yuv709ToRgb` (`effects-pixels.ts:32-38`, hệ số BT.709 limited đúng). Kỳ vọng tính từ `adjustYuv8`, không từ ảnh chụp hay shader (`:44-46`). |
| M3 parity | **Đóng** | Mô hình đúng định nghĩa FFmpeg: `curve=tri` là đường thẳng 0→1 trên [st, st+d], `t=out` là 1 trừ đường đó, kẹp ngoài đoạn, các filter nhân nhau (`audio-gain-preview-export-parity.test.ts:17-28`). Tôi kiểm lại miền hợp lệ: khi fadeIn+fadeOut ≤ dur thì `min(rampIn, rampOut)` = tích hai đường đã kẹp, nên 1e-6 là sàn đúng (sai số làm tròn `volume` ≤ 5e-7). Mutant tôi chạy lại: `min` → tích (**5 đỏ/12**), `st` của fade-out lệch 1 ms (**7 đỏ/12**), `curve=qsin` ở stage (**7 đỏ/12**); bản gốc 12/12 xanh. Khớp số của dev. Có ca biên fade vào + ra = đúng độ dài (cả số nguyên giây lẫn 7 000 001 µs), kèm test neo giá trị tuyệt đối 0/0,5/1/0,5/0 chống mô hình tự khớp công thức. |
| L2 | **Đóng** | Thêm `...\n` cuối (`validate-filter-script.test.ts:150`), U+2028 và U+0661 thành escape. Ghi chính xác: ký tự vô hình ở dòng đó là U+2028 (audit đúng), không phải U+00A0 như tôi viết ở review cũ; tôi nhầm. |
| L9 | **Đóng** | `color-adjust-formula.ts:5-6` nêu kẹp U/V 16..240 và trỏ đúng tên test; tên test có thật (`color-formula-ffmpeg.test.ts:63`). |
| Đính chính L-01 (audit) | **Đúng** | `return unhandled` trả về tên kind (chuỗi khác rỗng, truthy), tức fail-open lúc chạy; tôi tái hiện bằng mutant FO2 (34 đỏ). Code thật `validate-filter-script.ts:67-71` dùng `void unhandled; return false;`. Không còn chỗ nào trong `src/`, `docs/` chép đoạn cũ (`rg 'return unhandled'` rỗng). |

Không đổi và vẫn mở từ review cũ (ngoài phạm vi D3, không tính là sót của vòng này): M4 (docs `ARCHITECTURE_DECISIONS.md:55,99` và comment `filter-option-schema.ts:4-6`, vẫn nói "only 'number', 'size' or an enum"; việc của docs-manager và 12b), L1 (`it.each` + `%o` ở `color-adjust-formula.test.ts`, `color-formula-ffmpeg.test.ts`), L3-L8, L5.

### Critical
Không có.

### High
Không có.

### Medium
Không có phát hiện mới. M4 còn mở như ghi ở trên.

### Low

**N1. Ca 2 và ca 3 của golden không assert số khung đo (T4).**
`tests/golden/effects-transitions.spec.ts:96` và `:115`, hàm `checkCase` (`:46-66`): `result.min` là `Math.min(...ssims)` (`golden-harness.ts:138`), với mảng rỗng là `Infinity` nên `>= 0.95` đúng, và vòng `for (const { tUs } of result.ssims)` không chạy nên `off` rỗng: test xanh mà không đo gì. Chỉ ca 1 có `expect(result.ssims.map((s) => s.tUs)).toEqual(sampleTimesUs)` (`:76`). Harness hiện luôn đẩy một mục cho mỗi mẫu, nên rủi ro thấp, nhưng đây đúng loại "xanh giả" nếu harness đổi sau này. Sửa (một dòng, trong `checkCase`, dùng chung cho cả ba ca): thêm tham số `sampleTimesUs` và `expect(result.ssims.map((s) => s.tUs)).toEqual(sampleTimesUs)`.

**N2. `validate-filter-script.test.ts` đạt 199 dòng (V2).**
Dev đã nén bảng hostile để vừa 200 và báo rõ (Ruling 8). Dòng tiếp theo sẽ phá giới hạn, mà 12b thêm kind cho `xfade`/`fade` thì file này chắc chắn bị động tới. Sửa khi 12b mở OWNED: tách khối `lutyuv` (từ `:100` trở đi, khoảng 100 dòng) sang `validate-filter-script-lutyuv.test.ts`. Các hàng bảng gộp (`:150-157`) đọc được nhưng đã sát giới hạn dễ đọc.

**N3. Dung sai golden hợp lý nhưng biên hẹp và mới đo một lần.**
Ca 2 ±4 trên độ lệch đo được tối đa 2,7; ca 3 ±5 trên 3,7 (số của dev). Biên còn 1,3 mức mỗi ca, một lần chạy mỗi lệnh (dev ghi "chưa lặp lại để đo flaky"). Phía có thể tách mutant: H1b lệch +6,4 so với ±4 (biên tách 2,4), H1c lệch ±34, X1/H3 lệch 42; nên dung sai không rộng đến mức vô nghĩa, và một sai lệch hệ số vài phần trăm ở shader sẽ lọt, nhưng công thức đã bị khoá chặt hơn ở phía export (±2 YUV, 6 bộ so với ffmpeg thật). Tôi không chạy golden (tester đang chạy). Đề nghị: sau lượt của tester, chạy lại thêm một lần chỉ riêng `effects-transitions.spec.ts` và so các số `GOLDEN_JSON`; nếu độ lệch nhảy quá 3,5 thì nới ca 3 lên ±6 thay vì để flaky. Ngoài ra `M2(b)` theo đúng chữ (đặt `uBcs` về `vec3(0,1,1)` rồi mong đỏ) không có dòng riêng trong bảng mutant của dev; H1b, H1c, X1 đỏ cho ca 2 và 3 và phép thử kia sẽ đỏ hiển nhiên (lệch hàng chục mức), nên không đòi chạy thêm.

### Tech debt
- Golden chỉ chụp preview bằng khung tĩnh đã xử lý bằng bộ lọc export, nên không bao giờ chạy nhánh `inside` của shader (xem Q1). Ghi nhận vào P14.
- Phần "Tech debt" của review cũ giữ nguyên (3 feature nhập từ `features/text/`, quy tắc khoá track, golden ngoài CI, gain +24 dB).

### Declined to judge
- Độ khớp preview ↔ export ở mức nghe thực và `clipGainAt` qua `clipDurationUs` (lệch nửa khung ở mép fade-out, dev chưa đo): không có AC đo, dev đã nêu. Giữ như review cũ.
- Golden và integration của vòng này: không chạy (xem Verdict); số đo pixel trích từ báo cáo dev, chưa kiểm lại.
- Hai câu hỏi treo mới của 11a (fade ngoài miền hợp lệ, test cấu trúc cho `audio-gain-plan.ts`): xem ý kiến ngắn ở Questions.

### Checklist 12 mục (chỉ phần diff vòng này)
1. Correctness: sạch (hàm công thức, mô hình FFmpeg, tính tay ca 2/3 đã đối chiếu).
2. Atomicity/races: không áp dụng.
3. Error handling: sạch. `valueAllowed` từ chối thay vì chấp nhận khi kind lạ; mô hình parity ném lỗi với filter lạ (`:21`, `:23`) thay vì mặc định 1.
4. Data/side effects: sạch. Golden vẫn ghi `golden-artifacts/`, `test-results/` (hành vi sẵn có của harness).
5. Type safety/lint: sạch; scanner type-safety 8 HIGH đều là literal `data: {}` (`toEqual({ ok: true, data: {} })`), không phải kiểu.
6. Tests: xem N1, N3; M2/M3 đóng. Điểm tốt: mutant sống được ghi trung thực (E1 tương đương toán học, E7/E8/PE bị test khác bắt, H3 sống).
7. Integration: sạch. Chữ ký không đổi; `FilterOptionKind` và `valueAllowed` không đổi hợp đồng.
8. Observability: không áp dụng.
9. Code quality: xem N2. Tất cả file < 200 dòng (validator test 199; parity 94; golden spec 117; integration 86; `validate-filter-script.ts` 96; `color-adjust-formula.ts` 65). Tên test theo `test_<hệ>_<tình huống>_<kết quả>`, AAA có chú thích; vòng `for` + `it(...)` thay `it.each` ở file parity (T6).
10. Task completeness: M1, M2, M3, L2, L9 đã làm; H3 chưa đóng (Q1); không còn `TODO/FIXME/.only/.skip` trong 8 file (`rg` rỗng).
11. Security first-pass: scanner 0 hit; M1 đã biến S-01 thành fail-closed ở cả hai lớp.
12. Performance: sạch (test golden thêm 8 + 4 khung, dev đo ~16 s cả file).

### review-lessons
- T1: parity có 10 hình dạng cấu hình, gồm số lẻ µs, fade = cả clip, hai fade 1 ms với +24 dB; ca 2 golden dùng nguồn khác sắc (R ≠ B). Tốt.
- T2: negative control có và tôi tái hiện được (M1: 34/3 đỏ; M3: 5/7/7 đỏ). Còn H3 sống (đã ghi).
- T4: N1. T5: chính sách fail-closed của kind lạ được ghim gián tiếp (FO1/FO2). T6: file mới dùng `for`; bảng `it.each` có nhãn tay `%s` ở validator ổn.
- V2: N2. V3: các file mới vẫn untracked (không có git trong thư mục này), cần `git add` trước build.

### Positive observations
- Dev tự đo mà không tin đoạn sửa của audit, bắt được lỗi fail-open ở đoạn chép sẵn, rồi PM đính chính lại báo cáo audit để phase sau không chép nguyên văn.
- Ca 2 chọn thanh màu nguyên chất để R ≠ B (tách được trọng số luma và tỉ lệ chroma xanh), kỳ vọng lấy từ YUV thực trong file chứ không từ RGB danh nghĩa (Ruling 5): số hiệu chỉnh 4,7 mức này sẽ ăn hết biên nếu dùng RGB danh nghĩa.
- Thêm hai test export tuyệt đối chạy 6 giây không cần electron (Ruling 6), giết mutant X1 độc lập với golden.
- Mô hình FFmpeg trong test từ chối filter lạ thay vì mặc định, nên đổi đường cong làm test đỏ chứ không lặng lẽ xanh.

### Recommended actions
1. Tester: sau lượt đang chạy, chạy thêm một lần `effects-transitions.spec.ts` để đo độ ổn định của dung sai ±4/±5 (N3); nếu độ lệch đo ≥ 3,5 ở ca 3 thì nới ca 3 lên ±6.
2. N1: thêm assert `result.ssims` khớp `sampleTimesUs` vào `checkCase` (một dòng, cho cả ca 2 và 3).
3. N2: khi 12b mở OWNED cho khối validator, tách phần `lutyuv` sang file riêng trước khi thêm ca mới.
4. PM: ghi H3 vào P14 thành một task có AC rõ (xem Q1), và giữ M4, L1, L3, L4, L5, L6, L7, L8 ở danh sách tồn.
5. PM chạy `gate:release` rồi mới đóng bước 12 của 11a và 12a; nhớ `git add` file mới trước khi build.

### Questions for the user

**12a Q1. H3 (viền letterbox lúc PHÁT) chỉ có test chuỗi: chấp nhận ở 12a và làm e2e ở P14?**
Khuyến nghị: đồng ý chấp nhận ở 12a và làm e2e ở P14, với hai điều kiện. (a) PM ghi nó thành task có AC trong plan P14 chứ không để ở báo cáo dev (golden không chạy trong CI theo T-036, nên sau 12a chỉ còn test chuỗi `color-adjust-pass.test.ts:52` canh, mà test này chỉ ghim đúng một dòng `vec3 rgb = colorAdjust(inside ? c.rgb : vec3(0.0), uBcs);` nên đổi cách tính `uBcs` cho viền hoặc `uRect` ở chỗ khác thì không bắt được). (b) Thiết kế e2e theo kiểu rẻ: tạm dừng ở một mốc, clip 16:9 có màu trong khung 9:16, đọc canvas bằng đường video element (không dùng `layer.still`) rồi đo hai mảng viền, dung sai ±5 như ca 3, kỳ vọng từ `expectedRgb([16,128,128], p)` đã có. Không cần mở lại golden.
Hệ quả nếu chọn sai: nếu chấp nhận mà không ghi vào P14, hồi quy ở nhánh `inside` thì viền đen lúc phát nhưng có màu khi xuất; không test pixel nào đỏ (golden đo khung tĩnh, vẫn xanh). Mức hại nhỏ (chỉ nhìn thấy khi phát clip lệch tỉ lệ có chỉnh màu, export vẫn đúng). Nếu làm e2e ngay ở 12a thì mở OWNED cho `tests/e2e/**` hoặc `golden-harness.ts`, khoảng 0,5 ngày, và thêm một test electron chậm.
Độ tin cậy: cao (đã đọc `gl-shaders.ts:29-36` và `golden-harness`; dev đã đo mutant H3 sống).

**11a Q1 (mới của dev). Fade ngoài miền hợp lệ: đồng bộ công thức preview ↔ export?**
Khuyến nghị: không, giữ như dev đề xuất; miền đó bị `FADE_TOO_LONG` chặn ở store, khi mở file và trước khi xuất. Việc còn lại là PM xác nhận ba điểm gọi `checkProjectConstraints` thật sự chặn trước `compileExport` (dev chưa đọc từng điểm).
Hệ quả nếu chọn sai: một file `.beto.json` sửa tay lọt qua thì âm thanh xuất khác lúc nghe thử ở đoạn fade chồng nhau; sửa nhỏ (một hàm cộng test).
Độ tin cậy: trung bình.

**11a Q2 (mới của dev). Thêm test ép `audio-gain-plan.ts` dùng chung `clipLinearGain`?**
Khuyến nghị: không ép bằng test cấu trúc; nếu muốn phủ đường thật, thêm một ca vào `audio-gain-plan.test.ts` gọi `clipGainAt` rồi so với `clipLinearGain` tại mép fade (không cần mở OWNED ngoài file đó), làm ở P14 hoặc 11b.
Hệ quả nếu chọn sai: ai đó chép công thức vào `audio-gain-plan.ts` thì lệch có thể lọt ở mốc chưa thử; hàm đó chỉ ~10 dòng nên rủi ro thấp.
Độ tin cậy: cao.
