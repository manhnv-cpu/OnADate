## Summary
- Report: /Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/reports/fullstack-developer-261206-t062-phase-11a.md
- Phase: phase-11a-gain-fade-shared-formula-export-preview-inspector · Plan: plans/20261111-2311-video-editor-mvp · Status: completed (còn lại cổng `gate:release` do PM chạy, xem "Chưa kiểm chứng")
- Tasks: 1 công thức: done · 2-3 stage + schema + audio-chain: done · 4 preview: done · 5 làm mượt: done · 6 helper đo: done · 7 AC-023/AC-025: done · 8 AC-022: done · 9 lệnh: done · 10 action + inspector: done · 11 e2e: done · 12 cổng: partial (typecheck/lint/unit/integration/e2e chạy rc 0; `gate:release` chưa chạy theo chỉ đạo)
- Files changed: xem mục "File" bên dưới, tất cả nằm trong OWNED: yes
- Typecheck: `npm run typecheck` exit 0 · Tests: `npm run test:unit` exit 0, 194 file / 1595 passed, 0 failed · `npm run test:integration -- tests/integration/audio tests/integration/export` exit 0, 15 file / 79 passed, 1 skipped (test 60 phút `BETO_LONG`), 0 failed · `npm run e2e:locked -- tests/e2e/audio tests/e2e/text/toolbar-layout.spec.ts` exit 0, 5 passed · Lint: `npm run lint` exit 0 · Not run: `gate:release` (PM chạy ở mốc chung), golden/perf (không thuộc phase)
- RED evidence: xem mục "RED → GREEN"
- Contract: `src/shared/audio-gain.ts` (đúng chữ ký phase + thêm `clipTotalGainDb`); `audioGainFilters(clip, track, durUs)`; `setClipGainCommand`/`setTrackGainCommand`/`setClipFadesCommand`; `applyAudioEdit`; helper đo ở `tests/integration/audio/audio-analysis.ts`. Thêm export không có trong phase: `clipTotalGainDb` (shared), `audioSectionApplies` (audio-actions). IPC giữ v4 (`IPC_CONTRACT_VERSION = 4`), không đổi schema project.
- Rulings: xem mục "Rulings"
- Needs outside OWNED: none
- Unblocks: phase 11b (dùng `AudioInspector.tsx`, `locales/*.json`, `audio-commands.ts`, `audio-gain.ts`, helper đo)
- Deferred / known gaps: xem mục "Chưa kiểm chứng" và "Câu hỏi treo"

## 1. Bước đầu bắt buộc: số đo AAC ở mép fade

Kết luận: tốt hơn ngưỡng −50 dBFS khoảng 19-20 dB. Không dừng, đã làm tiếp.

Đo hai lần, cùng số:

1. Đo tay trước khi viết bất cứ dòng code nào. Lệnh (ffmpeg của `vendor/ffmpeg/bin`, đồ thị y hệt pass audio của export, fade 1 s vào và 1 s ra trên sine 10 s):
   ```
   vendor/ffmpeg/bin/ffmpeg -nostdin -ss 0 -t 10 -i tests/fixtures/media/generated/sine-1khz-10s.wav \
     -filter_complex "[0:a]asetpts=expr=PTS-STARTPTS,aresample=osr=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,afade=t=in:st=0:d=1:curve=tri,afade=t=out:st=9:d=1:curve=tri,adelay=delays=0:all=1[l0];[l0]amix=inputs=1:normalize=0:duration=longest,apad,atrim=end=10[o]" \
     -map "[o]" -c:a aac -b:a 192k -ar 48000 -ac 2 -n fade.m4a
   ffmpeg -i fade.m4a -vn -ac 2 -ar 48000 -f s16le fade.pcm   # rồi RMS kênh trái trong JS
   ```
   Script RMS: `.../scratchpad/p11a/rms.mjs`.
2. Đo lại qua export thật (`ExportService`, file `.mp4`), cùng test AC-025 (dữ liệu: `.../scratchpad/p11a/measure.json`).

| Cửa sổ (kênh trái) | Đo tay (m4a) | Qua export thật (mp4) | Ngưỡng AC |
|---|---|---|---|
| [0, 10 ms) | −69,62 dBFS | −69,62 dBFS | < −50 |
| [T−10 ms, T), T = 10,0 s | −70,85 dBFS | −70,85 dBFS | < −50 |
| [5,0 ; 5,1) giữa clip | −26,03 dBFS | −26,03 dBFS | > −30 |
| 10 cửa sổ 100 ms đầu (dBFS) | n/a | −50,79 −42,35 −38,00 −35,12 −32,95 −31,20 −29,76 −28,51 −27,43 −26,46 (tăng ngặt) | tăng ngặt |
| 10 cửa sổ 100 ms cuối (dBFS) | n/a | −26,46 −27,43 −28,53 −29,76 −31,21 −32,95 −35,12 −38,02 −42,34 −50,83 (giảm ngặt) | không có (tôi thêm) |

- Ước tính của planner (≈ −65) hơi lạc quan về mức tuyệt đối nhưng đúng chiều: thực tế thấp hơn (tốt hơn) khoảng 4-5 dB.
- Độ dài PCM giải mã từ mp4 đúng 10,000 s, nên cửa sổ cuối tại T nằm trong âm thanh thật, không phải phần đệm AAC. Test khẳng định điều này (`pcm.length / 2 / 48000 >= T`).
- Fixture sine mono −20 dBFS đỉnh. Qua `aformat=stereo` (swresample) kênh trái thấp hơn 3 dB (−26,02 thay vì −23). Xem Ruling R1.

## 2. RED → GREEN

| Bước | Test | RED (trước khi viết code) | GREEN |
|---|---|---|---|
| 1 | `tests/unit/shared/audio-gain.test.ts` | rc 1: `Cannot find package '@shared/audio-gain'`, "no tests" | rc 0, 10 passed |
| 2-3 | `tests/unit/shared/export-compiler/audio-gain-stage.test.ts` | rc 1, 9 failed / 2 passed (stub trả `[]`: `expected [] to deeply equal [ 'volume=volume=0.501187' ]`) | `npm run test:unit -- tests/unit/shared/export-compiler` rc 0, 13 file / 119 passed (gồm `filter-policy.test.ts`, `compile-export*.test.ts`) |
| 4 | `tests/unit/renderer/audio/audio-gain-plan.test.ts` | rc 1, 4 failed / 2 passed (`expected 1 to be close to 0.5`) | `tests/unit/renderer/audio` + `tests/unit/renderer/preview`: 25 file / 163 passed |
| 5 | `audio-engine.test.ts` ca mới `..._setGain_ramps_with_10ms_time_constant` | rc 1: `expected [] to deeply equal [ [ 0.5, +0, 0.01 ], ...]` | rc 0, 3 passed |
| 6 | `tests/integration/audio/audio-analysis.test.ts` | rc 1: `Cannot find module './audio-analysis'` | rc 0, 7 passed |
| 7 | `audio-export.test.ts` (đúng như phase: code bước 3 đã có nên xanh ngay) | kiểm âm tính: tạm chèn `if (durUs >= 0) return [];` vào `audioGainFilters` → rc 1, 2 failed: gain `expected 6 to be less than or equal to 0.5`; fade `expected -26.07 to be less than -50`; ca mute vẫn pass (đúng, mute không đi qua filter). Đã khôi phục file từ bản sao, kiểm lại bằng `rg` | rc 0, 3 passed |
| 8 | `music-bed.test.ts` | kiểm âm tính: đặt `hasAudio: false` cho video → rc 1: `beep + music at 10 s vs music alone: expected -21.59 to be greater than or equal to -19.60`; đã khôi phục | rc 0, 1 passed (58 s) |
| 9 | `audio-commands.test.ts` | rc 1: `Cannot find module .../audio-commands` | rc 0, 11 passed |
| 10 | `audio-actions.test.ts` | rc 1: module chưa có; sau đó thêm 3 ca `audioSectionApplies`: 3 failed `TypeError: audioSectionApplies is not a function` | rc 0, 7 passed |
| 11 | `tests/e2e/audio/audio-inspector.spec.ts` | tạm đặt `appliesTo: () => false`: rc 1, 2 failed (`getByTestId('audio-inspector')` không thấy); đã khôi phục | rc 0, 2 passed; cùng lượt có `toolbar-layout.spec.ts` 3 passed (tổng 5 passed) |

Ghi chú trung thực về thứ tự: ở bước 7, 8, 11 code đã có từ bước trước (đúng thiết kế phase), nên RED ở đó là kiểm âm tính, không phải RED trước code. Bước 11 e2e: tôi viết inspector trước e2e, rồi chứng minh e2e đỏ khi tắt section. Các bước 1-6, 9, 10 đỏ thật trước code.

Số đo AC thực tế (đều từ lệnh đã chạy):
- AC-023: `|Δ − 6| ≤ 0,5` đạt; negative cho Δ = 0.
- AC-022: video 300 s, audio 300 s (`streamDurationsS`); cặp cửa sổ (beep+nhạc / chỉ nhạc): t=10: −18,53 / −21,60 (hơn 3,07 dB); t=150: −18,82 / −21,43 (hơn 2,61 dB); t=290: −18,48 / −21,48 (hơn 3,00 dB). Nhạc đơn thuần ≈ −21,5 dBFS (> −35). Biên an toàn so với ngưỡng +2 dB: tối thiểu 0,61 dB (t=150). Planner ước +3,4 dB, thực tế thấp hơn một chút nhưng ổn định (fixture và export đều deterministic, chạy lại 3 lần ra cùng số).
- AC-025: bảng ở mục 1.

## 3. File

Tạo (đều trong OWNED):
- `/Users/nguyenvanmanh/AI-Workspace/src/OnADate/src/shared/audio-gain.ts` (34 dòng)
- `src/renderer/features/audio/audio-commands.ts` (53), `audio-actions.ts` (37), `AudioInspector.tsx` (37), `inspector-section.tsx` (7), `locales/vi.json` (9), `locales/en.json` (9)
- `tests/unit/shared/audio-gain.test.ts`, `tests/unit/shared/export-compiler/audio-gain-stage.test.ts`
- `tests/unit/renderer/audio/{audio-gain-plan,audio-commands,audio-actions}.test.ts`
- `tests/integration/audio/{audio-analysis.ts,audio-analysis.test.ts,audio-export.test.ts,music-bed.test.ts}`
- `tests/e2e/audio/audio-inspector.spec.ts`

Sửa (đều trong OWNED):
- `src/shared/export-compiler/stages/audio-gain-stage.ts` (thay cả file, 21 dòng)
- `src/shared/export-compiler/audio-chain.ts:24` (+0/-0 dòng, đổi lời gọi thành `audioGainFilters(clip, track, at.durUs)`)
- `src/shared/export-compiler/filter-option-schema.ts`: chỉ thêm 2 dòng `volume`, `afade` trong khối audio (file này P12a cũng sửa; tôi Read ngay trước Edit, một lần Edit; sau đó P12a sửa dòng 7 và khối video, hai hunk cùng tồn tại, đã `rg` xác nhận)
- `src/renderer/preview-engine/audio/audio-gain-plan.ts` (thay thân hàm)
- `src/renderer/preview-engine/audio-engine.ts` (hằng `GAIN_SMOOTHING_S = 0.01` + `setTargetAtTime` trong `setGain`)
- `tests/unit/renderer/preview/audio-engine.test.ts` (fake gain có `setTargetAtTime`, + 1 test mới)

Mọi file < 200 dòng (lớn nhất 148). Không có git nên không có `git status`; kiểm bằng danh sách file mới hơn mốc bắt đầu: các file của P12a (effects, color, golden) cũng đổi nhưng không phải của tôi, tôi không chạm. Không sửa `package.json`, `plan`/phase, `docs`, không thêm dependency. Không `rm`, không động đến pid được cấm. Test tạm (negative) đều khôi phục từ bản sao ở scratchpad.

## 4. Kết quả quét type-safety (file đã đổi)
`scan-typescript-files-for-weak-types-and-assertions.py` exit 0, 20 file, 2 LOW, 0 CRITICAL/HIGH: `audio-engine.test.ts:62` (có sẵn từ trước) và `:73` (của tôi) đều là `{} as HTMLMediaElement` trong test, theo đúng mẫu có sẵn. Không có `any`, `as unknown as`, `@ts-ignore`.

`rg -n "volume=volume=-|dB'" src/shared/export-compiler` rỗng (rc 1 = không khớp).

## 5. Rulings
- R1: Test giải mã sine fixture kỳ vọng −26,02 ±0,5 dBFS, không phải −23 ±0,5 như phase · vì fixture mono −20 dBFS đỉnh (RMS −23), `decodePcmS16Stereo` dùng `-ac 2`, swresample trải mono sang L/R mất 3 dB (đo: −26,02; mean `volumedetect` trên file mono gốc ≈ −23) · rủi ro nếu sai: không có, chỉ là hằng số trong 1 test; ngưỡng AC-025 (−30 giữa clip) vẫn dư 4 dB.
- R2: `clampGainDb(NaN)` ném `RangeError` (±Infinity thì kẹp) · vì NaN không phải gain, kẹp sẽ giấu lỗi, và store báo `INTERNAL` ra notice · rủi ro nếu sai: thấp; đổi sang trả 0 chỉ là 1 dòng.
- R3: Kẹp từng gain (clip, track) vào [−60, +12] rồi mới cộng, không kẹp tổng (tổng tới +24 dB hợp lệ như phase ghi) · vì phase nêu rõ "tổng gain tới +24 dB", không limiter · rủi ro nếu sai: tiếng vỡ khi cộng cao, đã ghi ở phase là giới hạn đã biết.
- R4: Thêm khoá notice `audio.notice.fadeTooLong` ngoài `audio.notice.rejected` · vì "Không áp dụng được thay đổi âm thanh này" quá mơ hồ khi fade vào + ra dài hơn clip; chỉ chọn khi store trả `FADE_TOO_LONG`, còn lại vẫn là `audio.notice.rejected` đúng phase · rủi ro nếu sai: thêm 1 khoá locale vi/en, bỏ được dễ.
- R5: `applyAudioEdit` khi thành công chỉ xoá notice có tiền tố `audio.notice.`, giữ notice của tính năng khác (vd `timeline.notice.locked`) · vì khung notice dùng chung; có test riêng · rủi ro nếu sai: một notice audio cũ có thể còn lại nếu tính năng khác ghi đè (không xảy ra).
- R6: Ô fade của inspector tự kẹp `max = độ dài clip − fade bên kia` (kẹp im lặng bằng `NumberField`), store vẫn chặn `FADE_TOO_LONG` làm lưới thứ hai (có test lệnh + test action) · vì UX tốt hơn là cho nhập rồi báo lỗi; e2e `..._fade_out_longer_than_clip_is_capped_by_the_field` · rủi ro nếu sai: người dùng gõ 3 s nhưng thấy 1 s mà không có thông báo (xem câu hỏi Q2).
- R7: Ô nhập dùng `NumberField` của `features/text/fields.tsx` và `text.css` (chỉ import, không sửa) · vì phase chỉ định dùng class `tx-section`, và `SubtitleInspector` đã import chéo từ `text/` · rủi ro nếu sai: phụ thuộc chéo feature; nếu text đổi API `NumberField` thì audio vỡ lúc typecheck (an toàn).
- R8: Tách điều kiện hiển thị section thành hàm `audioSectionApplies` trong `audio-actions.ts` (thay vì viết thẳng trong `inspector-section.tsx`) · vì kiểm được trong unit (môi trường node không import được TSX/CSS), và không đổi hợp đồng `InspectorSection` · rủi ro nếu sai: không có.
- R9: Test hợp đồng cho `compileExport` (clip trên track mute ⇒ `audio === null`, fade-out kết thúc ở mép clip) đặt trong `audio-gain-stage.test.ts` (file của tôi) · vì không được sửa `compile-export*.test.ts` · rủi ro nếu sai: không có.
- R10: Test AC-022/AC-023/AC-025 gán asset audio bằng cách đổi `kind='audio'` và `probe` sau `h.asset(...)` · vì `h.asset` mặc định `kind: 'video'` với probe có hình; phase không nói rõ · rủi ro nếu sai: không có.

## 6. Chưa kiểm chứng
- `npm run gate:release`: chưa chạy (PM chạy ở mốc chung). Typecheck, lint, unit, integration audio+export, e2e audio+toolbar đã chạy rc 0 trên cây hiện tại (có cả code dở dang của P12a, tất cả vẫn xanh).
- Golden, perf: không chạy (ngoài phạm vi 11a).
- Nghe thử preview thật: chưa. `setTargetAtTime` 10 ms chỉ được kiểm bằng AudioContext giả (đúng tham số gọi); không có AC nào đo bước nhảy khi fade ở preview. Độ khớp preview ↔ export ở mức công thức (cùng hàm), không đo âm thanh preview.
- Preview dùng `clipDurationUs(clip)` còn export dùng độ dài trên lưới khung: lệch tối đa nửa khung hình (≈ 16 ms) ở mép fade-out. Không đo.
- Track khoá (`locked`): inspector vẫn sửa được gain/fade của clip trên track khoá (phase không quy định; xem Q1).
- Gain tổng tới +24 dB với `amix normalize=0` có thể vỡ tiếng, không có limiter (đã ghi ở phase).
- Test 60 phút `BETO_LONG` của av-sync bị skip (như mọi lần, không phải do tôi).
- 11b chưa bắt đầu (không thuộc phase).

## Câu hỏi treo

1. Gain/fade của clip trên track bị khoá (`locked`) có nên bị chặn như các thao tác kéo/cắt không?
   Khuyến nghị: chặn ở lớp action (disable ô nhập, hoặc từ chối kèm notice `timeline.notice.locked`), làm cùng 11b vì 11b cũng sửa `AudioInspector.tsx`. Tôi chưa làm vì phase im lặng và `applyAudioEdit(cmd)` không biết track.
   Hệ quả nếu chọn sai: nếu cần chặn mà không làm, người dùng đổi được âm lượng ở track tưởng đã khoá (sai kỳ vọng, không mất dữ liệu); nếu chặn mà không cần, mất khả năng chỉnh nhanh trên track khoá. Chi phí sửa khoảng 0,5 ngày.
   Độ tin cậy: trung bình.

2. Ô fade hiện kẹp im lặng khi nhập vượt phần còn lại (R6). Có cần báo cho người dùng không?
   Khuyến nghị: giữ như hiện tại cho MVP (giá trị hiển thị lại ngay là giá trị thật, store vẫn là lưới an toàn); thêm thông báo `audio.notice.fadeTooLong` ở inspector nếu có phản hồi từ người dùng.
   Hệ quả nếu chọn sai: người dùng gõ 3 s thấy 1 s mà không biết vì sao; không mất dữ liệu.
   Độ tin cậy: trung bình.

3. Biên AC-022 chỉ còn 0,61 dB so với ngưỡng +2 dB ở t=150 s (đo +2,61 dB). Có muốn nới cửa sổ (đo dài hơn 0,1 s) hay giữ nguyên?
   Khuyến nghị: giữ nguyên. Kết quả deterministic (fixture, export đều cố định, 3 lần chạy cùng số), và đổi cửa sổ làm lệch khỏi bảng AC của chỉ mục.
   Hệ quả nếu chọn sai: nếu phiên bản FFmpeg/fixture đổi (sinh lại `music-7min.m4a`), test AC-022 có thể đỏ vì lý do không liên quan code; sửa bằng cách tăng cửa sổ hoặc dịch mốc t.
   Độ tin cậy: cao.

## Fix round 1 (2026-12-06)

Phạm vi (owner duyệt D3): chỉ thêm test, không đổi code sản phẩm. Trạng thái: completed. Không có lệch preview ↔ export trong miền hợp lệ, nên không dừng.

### Test thêm
| File | Test | Nhằm |
|---|---|---|
| `tests/unit/shared/export-compiler/audio-gain-stage.test.ts` (110 → 117 dòng) | `test_audioGainStage_fadein_longer_than_durUs_clamped` | F4e: fade-in 20 s trên clip 10 s ⇒ `afade=t=in:st=0.000000:d=10.000000:curve=tri` (đối xứng với ca fade-out đã có) |
| `tests/unit/shared/audio-gain-preview-export-parity.test.ts` (file mới, 94 dòng) | 10 test `test_audioGainParity_<ca>_export_chain_matches_preview_gain` | M3: parse `volume`/`afade` do `audioGainFilters` sinh, tính hệ số hiệu dụng, so với `clipLinearGain` |
| cùng file | `..._fade_in_4s_plus_out_6s_equals_clip_length_hits_known_values_on_both_sides` | neo giá trị tuyệt đối 0 / 0,5 / 1 / 0,5 / 0 tại 0, 2, 4, 7, 10 s ở cả hai phía (chống mô hình tự khớp công thức) |
| cùng file | `..._filter_that_the_model_does_not_know_is_rejected` | mô hình ném lỗi với filter lạ (vd `curve=qsin`), tránh PASS giả khi ai đổi đường cong |

10 ca parity: không fade; gain −6 + track +3; chỉ fade-in 2 s; chỉ fade-out 3 s kèm gain; vào 1 s + ra 2 s tách nhau; **vào 4 s + ra 6 s = đúng 10 s**; **vào + ra = đúng độ dài với số lẻ micro giây (3 333 333 + 3 666 668 = 7 000 001)**; fade-in = cả clip; fade-out = cả clip; hai fade 1 ms với gain +24 dB. Mỗi ca lấy ít nhất 5 mốc (có assert), tối đa 25: hai đầu, giữa, và quanh mỗi fade (1/4, 1/2, mép, mép ±1 µs). Tên ca viết tay bằng vòng `for` (không dùng `it.each` + `%o`, theo L1).

Mô hình FFmpeg trong test: `afade curve=tri` là đường thẳng 0→1 trên [st, st+d], `t=out` là 1 trừ đường đó, các filter nối tiếp nhân nhau, `volume` đọc từ chuỗi 6 chữ số thập phân.

Sai số cho phép `1e-6` (tuyệt đối). Lý do: `volume` ghi 6 chữ số thập phân (làm tròn ≤ 5e-7) và hệ số fade ≤ 1, nên sai số tối đa 5e-7. Thời gian không cần dung sai vì mọi đầu vào là số nguyên micro giây và `st`/`d` ghi chính xác đến micro giây. Mô hình liên tục, FFmpeg thật lượng tử theo mẫu (48 kHz); phần đó do `tests/integration/audio/audio-export.test.ts` đo PCM thật, file này không thay thế.

Cả hai phía được gọi với cùng `durUs`. Chênh nửa khung giữa `clipDurationUs` (preview) và độ dài trên lưới khung (export) đã ghi ở mục "Chưa kiểm chứng" gốc, vẫn chưa đo.

### Bằng chứng đỏ với mutant
Cách chạy: sao `src/shared` sang `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/a35a284b-90fc-4f6b-9017-f8601f1bc72c/scratchpad/fix-11a/mut/shared`, cấu hình vitest riêng (`/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/a35a284b-90fc-4f6b-9017-f8601f1bc72c/scratchpad/fix-11a/vitest.mut.config.mts`) trỏ alias `@shared` vào bản sao, mỗi mutant sửa bằng `perl` trên bản sao rồi chạy (`/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/a35a284b-90fc-4f6b-9017-f8601f1bc72c/scratchpad/fix-11a/run-mutant.sh`). Cây thật không bị sửa lúc nào. Kiểm bằng `shasum -a 256 -c` sau khi chạy xong: `src/shared/audio-gain.ts: OK`, `src/shared/export-compiler/stages/audio-gain-stage.ts: OK` (so với `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/a35a284b-90fc-4f6b-9017-f8601f1bc72c/scratchpad/fix-11a/baseline-before.sha`). Kiểm chứng bản sao không mutant: xanh (12 passed). Đầu ra từng lần chạy: `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/a35a284b-90fc-4f6b-9017-f8601f1bc72c/scratchpad/fix-11a/out-<nhãn>.txt`.

| Mutant (trên bản sao) | File thử | Kết quả | Test đỏ |
|---|---|---|---|
| **F4e** bỏ `Math.min(.., durUs)` ở fade-in (`stage:16`) | stage | **đỏ 1/12**: `- d=10.000000` / `+ d=20.000000` | `..._fadein_longer_than_durUs_clamped` |
| PA `fadeEnvelope`: `min` → `max` | parity | đỏ 9/12 | các ca có fade |
| PB `min` → tích `rampIn * rampOut` | parity | đỏ 5/12 (sai số tới 0,376 tại 0,25 s) | ca có fade |
| PC `min` → `rampIn + rampOut - 1` | parity | đỏ 5/12 | ca có fade |
| PD `rampOut` chia cho `fadeInUs` | parity | đỏ 6/12 | ca có fade-out |
| E2 fade-out `d` gấp đôi | parity | đỏ 7/12 | ca có fade-out |
| E3 fade-out `st = durUs` | parity | đỏ 7/12 | ca có fade-out |
| E4 fade-out `st = durUs - fadeIn` | parity | đỏ 6/12 | ca có fade-out |
| E5 `curve=tri` → `curve=qsin` | parity | đỏ 9/12 | mô hình từ chối filter lạ |
| E6 fade-in `d` giảm nửa | parity | đỏ 7/12 | ca có fade-in |
| E1 đổi thứ tự afade (ra trước vào) | parity | **sống 12/12 xanh** (tương đương toán học: phép nhân giao hoán) | không có |
| E1 như trên | stage | đỏ 1/12 | `..._fades_emit_afade_in_st0_and_out_ending_at_durUs` |
| E7 bỏ kẹp fade-in | parity | sống (không ca hợp lệ nào vượt độ dài) | không có |
| E7 như trên | stage | đỏ 1/12 | `..._fadein_longer_than_durUs_clamped` (F4e) |
| E8 bỏ kẹp fade-out | parity | sống (như E7) | không có |
| E8 như trên | stage | đỏ 1/12 | `..._fadeout_longer_than_durUs_clamped` |
| PE `dbToLinear`: `db/20` → `db/10` | parity | sống (hàm dùng chung, hai phía cùng sai) | không có |
| PE như trên | `audio-gain.test.ts` | đỏ 1/10 | `audioGain_dbToLinear_minus6_returns_0_501187` |

Ghi chú trung thực:
- Dự đoán ban đầu của tôi là "min → tích" sẽ sống vì khi hai fade không chồng nhau thì một ramp bằng 1. Sai: `rampOut` và `rampIn` không kẹp riêng trước khi `min`, `rampOut` có thể > 1 ở đầu clip, nên tích khác `min`. Mutant bị bắt; số liệu ở bảng là đo thật.
- Đổi thứ tự afade (E1) test parity không bắt được và không thể bắt: thứ tự không ảnh hưởng hệ số. Thứ tự do test chuỗi nguồn ở stage ghim. Đây là mutant tương đương về âm thanh.
- Test parity không thay thế test giá trị chữ ở stage: bỏ kẹp độ dài (E7, E8) và `dbToLinear` sai ở cả hai phía chỉ bị test cũ/mới ở stage và `audio-gain.test.ts` bắt.

### Lệch preview ↔ export
Không có trong miền hợp lệ (fadeIn + fadeOut ≤ độ dài clip): 10 ca, sai số lớn nhất ≤ 1e-6 theo assert (không in giá trị lớn nhất, chỉ assert danh sách vi phạm rỗng). Ngoài miền (fade vào + ra > độ dài clip, hoặc một fade > độ dài), hai phía khác nhau về thiết kế: preview dùng `min` các ramp không kẹp, export kẹp từng fade rồi nhân. Không đo số vì miền này bị chặn: `checkProjectConstraints` (`FADE_TOO_LONG`) được gọi ở `project-store.ts`, `project-file-service.ts` (khi mở file) và `export-service.ts` (trước khi xuất). Tôi chỉ xác nhận ba file có import, chưa đọc từng điểm gọi để chắc nó chặn trước khi tới `compileExport`.

### Lệnh và kết quả
Chạy sau chỉnh sửa cuối cùng, cây hiện tại (có code dở của dev khác):
- `npm run typecheck`: exit 0
- `npm run lint`: exit 0
- `npx vitest run --project unit tests/unit/shared tests/unit/renderer/audio`: exit 0, 32 file / 352 passed, 0 failed
- Quét type-safety 2 file test mới/sửa: exit 0, 0 phát hiện
- `shasum -a 256 -c` hai file sản phẩm: OK
- Dùng `--project unit` vì `vitest.config.mts` là cấu hình nhiều project; lệnh trần của brief sẽ chạy cả project `integration` nếu path khớp (path đã cho chỉ khớp unit).

Phạm vi file: sửa `tests/unit/shared/export-compiler/audio-gain-stage.test.ts`, tạo `tests/unit/shared/audio-gain-preview-export-parity.test.ts`; cả hai nằm trong OWNED. Không git nên không có `git status`; code sản phẩm đối chiếu bằng `shasum`. Không `rm`, không dependency mới, không đụng pid bị cấm.

### Chưa kiểm chứng
- Hệ số của FFmpeg thật theo mẫu (lượng tử 48 kHz): test dùng mô hình liên tục; chưa chạy lại integration audio/export trong vòng này (ngoài lệnh brief, và 11a đã có số đo PCM).
- Preview nghe thật, chênh `clipDurationUs` so với lưới khung (≈ 16 ms ở mép fade-out): vẫn như mục gốc, chưa đo.
- Mutant P*/E* chạy trên unit; không chạy integration/e2e/golden.
- Cổng `gate:release`: không chạy theo chỉ đạo.

### Câu hỏi treo
1. Có nên làm preview và export cùng cách xử lý fade ngoài miền hợp lệ (preview kẹp từng ramp trước khi lấy tích, hoặc export theo `min`)?
   Khuyến nghị: không, giữ nguyên. Miền đó bị `FADE_TOO_LONG` chặn ở store, khi mở file và trước khi xuất; đổi công thức mà không có yêu cầu sẽ thêm rủi ro cho cả hai phía.
   Hệ quả nếu chọn sai: nếu có đường nào bỏ qua `checkProjectConstraints` (file project sửa tay đi thẳng vào export), âm thanh xuất ra khác lúc nghe thử ở đoạn fade chồng nhau; chi phí sửa nhỏ (1 hàm cộng test).
   Độ tin cậy: trung bình (tôi chưa đọc từng điểm gọi `checkProjectConstraints`).

2. Có muốn thêm test cấu trúc ép `audio-gain-plan.ts` gọi `clipLinearGain` (mutant S3 của tester) không? Test parity mới đã bắt mọi lệch số ở các mốc đã thử nhưng không ép dùng chung hàm, và `clipGainAt` (đường preview thật, qua `clipDurationUs`) chưa được đưa vào test parity vì file đó thuộc `tests/unit/renderer/audio`, ngoài OWNED của vòng này.
   Khuyến nghị: không ép bằng test cấu trúc; nếu muốn phủ `clipGainAt`, thêm 1 ca vào `audio-gain-plan.test.ts` gọi `clipGainAt` so với `exportGain` (cần mở OWNED).
   Hệ quả nếu chọn sai: hai bản công thức có thể lệch ở mốc chưa thử mà vẫn xanh nếu ai chép công thức vào `audio-gain-plan.ts`; nếu ép mà không cần thì thêm chi phí sửa test khi refactor.
   Độ tin cậy: cao.
