# T-065 S-01 spike: đệm đoạn trống đầu clip theo kiểu streaming (giữ AV sync, RAM phẳng)

Ngày 2026-12-08 · debugger · chỉ đo, không sửa code repo. Scratch: `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/a35a284b-90fc-4f6b-9017-f8601f1bc72c/scratchpad/t065-s01-spike/` (`graph.sh`, `run-case.sh`, `mem.sh`, `*.py`, `out/case-{a,b,c}.txt`, `out/pts-trace.log`).
Binary: `vendor/ffmpeg/bin/ffmpeg` (9.0.2 vendored). Harness tái tạo đúng chuỗi của `audio-chain.ts:27-35` bằng ffmpeg trần (không chạy qua `compileExport`).

## Summary
- Symptom: F1 (`aresample=async=1:first_pts=-N`, `audio-chain.ts:32`) giữ cả đoạn trống trong RAM: đo lại 2708.6 MB (1 clip @60 phút), 1555.5 MB (8 clip @1..8 phút).
- Root cause (của việc A1/A2 hỏng, và vì sao A3 sửa được): `adelay` lấy `next_pts` từ `current_pts` của inlink. Giá trị này còn NOPTS cho tới khi có frame đầu tiên được consume (`af_adelay.c:383-390`, `avfilter.c` `ff_inlink_acknowledge_status`: `*rpts = li->l.current_pts`). Vì vậy đặt `asetpts` TRƯỚC `adelay` không đổi được gì. Còn `asetpts=expr=N/SR/TB` SAU `adelay` thì đánh lại pts theo số mẫu, nên các frame im lặng mang pts rác thành 0, 2048, … và frame thật đầu tiên mang đúng 347200.
- Khuyến nghị: **A3**. Thay cho mỗi clip `adelay=delays=<N>S:all=1,asetpts=expr=N/SR/TB`, giữ nguyên phần sau `amix`.
- Confidence: cao. PCM 48 kHz và bitstream AAC giống hệt F1 từng byte ở 9 ca. RSS ≤ 23.9 MB ở mọi ca.
- Reproduction: ca (a) với OLD cho `m4a start 7.211667 dur 14.021667` (lỗi gốc tái hiện được). A3 cho `0.000000, 21.233333`, beep ở 8.738667 / 18.744 s, giống F1.
- Phát hiện thêm: F1 **sai** khi đoạn trống ≥ ~2^27 mẫu (46 phút ổn, 47 phút hỏng). Lỗi in ra là `SWR … Failed to compensate for timestamp delta of 2820.000000`, có một đoạn tiếng rác 24 ms ở 2795.86 s, và tiếng thật trễ 1023 mẫu. Như vậy F1 hỏng trong giới hạn 60 phút của sản phẩm, không chỉ tốn RAM.
- Fix belongs in: `src/shared/export-compiler/audio-chain.ts:32`, `filter-option-schema.ts:33-34` + kind mới trong `validate-filter-script.ts`. Owner: fullstack-developer. Kind mới cần security-auditor review (quy tắc D2).
- Blast radius: mọi clip có tiếng ở vị trí > 0. A3 cũng gỡ nguy cơ bộ nhớ của S-02: clip @`4800000000000000S` chạy xong ngay, RSS 6.8 MB.

## Bảng kết quả

Ca (a): beepflash nguồn 255..675 đặt ở khung 217 (`-ss 8.5 -t 14`, N = 347200). Mốc đúng là beep 8.738667 / 18.744 s (F1; độ trễ dò onset khoảng 5 ms là của bộ dò).
Ca (b): đầu vào là `sine` 1 s (chỉ dùng trong harness, giống PoC), `-f null`, đo bằng `/usr/bin/time -l`.

| Ứng viên | Chuỗi khoảng trống mỗi clip (+ đuôi sau `amix`) | (a) offset | (b) RSS 60 phút / 8 clip 1..8 phút / 32×59 phút | (c) so với F1 |
|---|---|---|---|---|
| OLD (trước T-065) | `adelay=delays=7233:all=1` · `apad,atrim` | **sai**: m4a start 7.211667, beep 1.505 s (sớm 7.23 s) | not run | khác |
| F1 (hiện tại) | `aresample=async=1:first_pts=-N` · `asetpts=PTS-STARTPTS,apad,atrim` | đúng | **2708.6 MB / 1555.5 MB** / not run (ước vài chục GB); **sai từ 47 phút** | mốc so sánh |
| A1 | `asetpts=expr=PTS-STARTPTS,adelay=delays=7233:all=1` · đuôi F1 | **sai**: chỉ còn 7.233 s im lặng, mất toàn bộ tiếng | not run (đã loại) | khác |
| A1b | `atrim=start=0,asetpts=…,adelay=…` · đuôi F1 | **sai** (giống A1) | not run | khác |
| A2 | `adelay=delays=347200S:all=1` · đuôi F1 | **sai**: 7.233333 s im lặng, mất tiếng | not run | khác |
| **A3** | `adelay=delays=<N>S:all=1,asetpts=expr=N/SR/TB` · đuôi F1 | **đúng**, 0 mẫu lệch so với F1 (0.16 khung so với mốc lý thuyết, bằng F1) | **7.1 MB / 10.5 MB / 23.9 MB** | giống từng byte (PCM + AAC) |
| A3ms | `adelay=delays=<ms 6 chữ số thập phân>:all=1,asetpts=expr=N/SR/TB` · đuôi F1 | đúng | 6.9 / 10.0 MB | giống từng byte ở các ca ngắn; lệch tới **16 mẫu** khi đoạn trống lớn (float32) |
| A4 | `adelay=delays=<N>S:all=1` · đuôi `asetpts=expr=N/SR/TB,apad,atrim` | đúng | 6.6 / 10.9 / 23.7 MB | giống từng byte |

Ca (c) (đường dẫn file trong `out/`). Mọi dòng dưới đây: A3/A3ms/A4 so với F1 cho `pcm=same aac=same`:
- `zero` (255..675 @0, N = 0, không có filter khoảng trống): 14.000000 s.
- `two` (ca 2 clip của integration test: 255..420 @30 + 585..720 @300): 14.5 s, beep 2.505333 / 10.510667.
- `dbg2` (8.5 s @7.2333 + 19.5 s @2.0): beep 2.510667 / 8.738667 / 18.744.
- `kf` (nguồn đúng keyframe 8.0 s @217): beep 9.217333 / 19.222667.
- `real1` / `real2` (`~/BETO-media/real-clips/IMG_7067.MOV`, GOP 0.967 s, `-ss 1.5` @3 s; thêm 1 clip @0): 11.000000 s. OLD hỏng ở `real1` (start 2.978667).
- `vfr` (`beepflash-1080p30-vfr-5min.mp4`, `-ss 100.5 -t 60` @7.2333): 67.233333 s, 6 beep trùng F1. OLD hỏng.
- 8 clip 1..8 phút: f32 48 kHz giống từng byte. Chỗ bắt đầu sine = 2880001 … 23040001 (bằng mốc lý thuyết + 1, vì mẫu đầu của sine là 0) ở cả F1 lẫn A3. Bản s16/8 kHz khác byte, do bộ resample tự chèn ở đầu ra của CLI khi kích thước frame khác nhau (F1 dùng frame 4096, A3 dùng 2048; cả hai không đứt pts). Đầu ra AAC 48 kHz thật của app thì giống byte.

## Evidence
- Pts sau `adelay` ở A3, ca (a) (`out/pts-trace.log`): `nan` thành `1000000000` (sau N/SR/TB, đã +1e9 để đánh dấu), `-9223372036854773760` thành `1000002048` … frame im lặng cuối `1000346112`, frame thật `347200.000000` thành `1000347200`. Như vậy lỗi NOPTS của 9.0.2 vẫn xảy ra trong A3 và được sửa ngay sau đó, không phải do may mắn về thời điểm chạy.
- Độ chính xác ở đoạn trống lớn (30 fps, khung 85904, N = 137446400): mẫu khác 0 đầu tiên của A3 = 137446401 (lệch 0). A3ms = 137446417 (lệch 16). F1 = 137447424 (lệch 1023, kèm `Failed to compensate for timestamp delta of 2863.466667`).
- Quét giả lập float32 của `parse_delays` (`af_adelay.c:159-182`: `float delay; *result = delay * sample_rate / div`) cho 24/25/30/60 fps, mọi khung tới 60 phút: lỗi tối đa 16 mẫu với ms 6 chữ số thập phân, 32 mẫu với ms nguyên (`float-ms-sweep.py`).
- Ngưỡng hỏng của F1: 46 phút cho tiếng ở 2759.9986 s, đúng. 47 phút cho `[(2795.8601, 2795.8843), (2820.0196, 2820.9999)]`. 2795.86 s ≈ 2^27 mẫu. Nguồn lỗi: `libswresample/swresample.c:948`.
- `adelay` có `all=1` và hậu tố `S`: `d->delay -= padding` cho kênh nào cũng bằng 0, nên không cấp phát buffer trễ (`af_adelay.c:217-246`). Im lặng được phát mỗi lần 2048 mẫu (`:393`). Đây là lý do RSS phẳng.
- `amix` căn theo số mẫu, không theo pts của input. pts đầu ra lấy từ frame của input 0 (`af_amix.c:319,381`). Vì vậy `N/SR/TB` không đổi nội dung mix.
- Lưu ý khi viết test: chuỗi `7.2s` sẽ bị `adelay` hiểu là 7.2 **ms**. `sscanf "%"SCNd64"%c"` đọc ra `type='.'`, nên chia cho 1000 (`af_adelay.c:168-170`). Không được dùng hậu tố `s`.

## Hypotheses tested
| # | Giả thuyết | Phép thử | Kết quả |
|---|---|---|---|
| H1 | `asetpts` ngay trước `adelay` cho `adelay` pts hợp lệ (A1/A1b) | ca (a) | Bác bỏ: chỉ ra 7.233 s im lặng. `next_pts` lấy từ `current_pts` của link, không phải từ pts của filter phía trước |
| H2 | Trễ chính xác theo mẫu (`NS`) đủ để sửa (A2) | ca (a) | Bác bỏ: đoạn trống đúng 7.233333 s nhưng mất tiếng. Pts rác vẫn đi qua `amix` |
| H3 | Đánh lại pts theo số mẫu ngay sau `adelay` sửa được lỗi (A3) | ca (a) + trace pts | Xác nhận: giống F1 từng byte, trace cho thấy pts rác thành 0…346112, rồi 347200 |
| H4 | `adelay` streaming giữ RSS phẳng | `mem.sh` | Xác nhận: 7.1 MB @60 phút, 23.9 MB với 32×59 phút |
| H5 | F1 đúng trong toàn dải 60 phút | quét 10/20/30/45/46/47/60 phút | Bác bỏ: hỏng từ 47 phút |
| H6 | Delay theo ms (kind `number`) đủ chính xác | quét float32 + chạy 1 ca ffmpeg | Đúng ≤ 1 khung, nhưng lệch tới 16 mẫu (0.33 ms), không chính xác theo mẫu |

## Proposed fix (not applied)
`audio-chain.ts:32`, chuỗi khuyến nghị:
```ts
...(samplesOf(at.startUs) > 0 ? [`adelay=delays=${samplesOf(at.startUs)}S:all=1`, 'asetpts=expr=N/SR/TB'] : []),
```
`audio-chain.ts:35` giữ nguyên (`amix…,asetpts=expr=PTS-STARTPTS,apad,atrim=end=…`), vì A3 được đo với đuôi này. Cập nhật comment dòng 3-6.
Ví dụ graph ca (a): `[0:a]asetpts=expr=PTS-STARTPTS,aresample=osr=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,adelay=delays=347200S:all=1,asetpts=expr=N/SR/TB[a0];[a0]amix=inputs=1:normalize=0:duration=longest,asetpts=expr=PTS-STARTPTS,apad,atrim=end=21.233333[o]`.

Schema (`filter-option-schema.ts`):
- `adelay: { delays: 'adelay-samples', all: ['1'] }`. Kind closed-regex mới `adelay-samples` = `/^[1-9]\d{0,8}S$/` (tối đa 999 999 999 mẫu ≈ 5.8 giờ, đủ cho 60 phút = 172 800 000). Thêm vào union `FilterOptionKind`, nhánh `valueAllowed` (`validate-filter-script.ts:63-71`), và các dòng hostile: `0S`, `-1S`, `1s`, `1`, `1S|2S`, `1S\:x`, `1e3S`, `１S` (fullwidth), `1234567890S`, `01S`, `1S ` (có khoảng trắng), `'1S'`. Không cho `|` thì cũng chặn được delay theo từng kênh.
- `asetpts: { expr: ['PTS-STARTPTS', 'N/SR/TB'] }` (enum; `/` không phải ký tự phân tách, `pad.x` đã có tiền lệ `(ow-iw)/2`).
- `aresample: { osr: ['48000'] }`: gỡ `async`, `first_pts` (đóng luôn S-03).
- `adelay` vẫn bật trong `configure-flags.txt:75`, ngoài `@test-only`, nên không cần build lại ffmpeg.

Regression test đề xuất:
- Unit: `test_compileExport_audio_clip_at_nonzero_start_pads_with_streaming_adelay_in_samples`. Assert có `adelay=delays=347200S:all=1,asetpts=expr=N/SR/TB` và không có `first_pts`.
- Giữ 2 test trong `tests/integration/export/audio-offset-off-keyframe.test.ts` (phải vẫn xanh).
- Integration: `test_export_audio_clip_at_50_min_starts_on_its_exact_sample`. F1 đỏ (lệch 1023 mẫu + tiếng rác), A3 xanh.
- Integration RSS: `test_export_audio_eight_clips_spread_over_8_min_peak_rss_below_100mb` (đo được 10.5 MB; F1 1555 MB nên đỏ). `/usr/bin/time -l` chỉ có trên macOS; phải lấy mẫu RSS bằng `ps` nếu CI chạy Linux.
- Validator: các dòng hostile ở trên + `asetpts=expr=N/SR/TB/2` phải bị từ chối.
- Defense-in-depth: giữ `export-audio-guard.ts` (start/duration của `audio.m4a`). Bỏ clip có start ≥ `totalUs` khi compile (S-02) vẫn nên làm, dù A3 đã gỡ phần bộ nhớ.

## Risks and side effects of the fix
- Bỏ `async=1` thì mất phần bù gián đoạn pts > 0.1 s trong một clip mà F1 có thêm. Hành vi quay về như trước T-065; `amix` vốn không theo pts. Ca VFR 5 phút và file camera thật vẫn giống F1 từng byte.
- Kind mới `adelay-samples` thì cần security-auditor review trước khi merge (D2).
- Sau khi sửa, frame audio có kích thước khác (2048 so với 4096). Đầu ra AAC giống byte, nhưng test nào so chuỗi graph thì phải cập nhật: `compile-export.test.ts`, `audio-gain-stage.test.ts`, `audio-chain-first-pts.test.ts`, `validate-filter-script*.test.ts`.
- `N/SR/TB` dựa trên giả định `adelay` không làm rơi mẫu. Đúng theo code (`:392-414`). Nếu một bản FFmpeg sau đổi cách `adelay` phát mẫu thì guard `audio.m4a` sẽ bắt.

## Chưa kiểm chứng
- Chưa chạy qua `compileExport` + export service + suite thật (không được sửa repo).
- Chưa chạy F1 với 32×59 phút (ước vài chục GB; cố ý không chạy).
- Nguồn chỉ có audio (mp3/wav), sample rate khác 48 kHz trước `aresample=osr`: không thử.

## Questions for the user
1. Dùng hậu tố mẫu `NS` (kind closed-regex mới `adelay-samples`) hay ms thập phân (kind `number` có sẵn, A3ms)?
   - Khuyến nghị: `NS`. Chính xác theo mẫu, giống F1 từng byte ở mọi ca. Regex chỉ có chữ số + `S`, review nhẹ.
   - Hệ quả nếu chọn sai: chọn ms thì các clip nối nhau có thể chồng hoặc hở tới 16 mẫu (0.33 ms, có thể nghe thấy tiếng click nhỏ ở chỗ nối). Chọn `NS` mà bỏ qua review thì thủng quy trình D2.
   - Độ tin cậy: cao (đo ffmpeg + quét float32).
2. Sửa per-clip (A3) hay chỉ sửa ở đuôi sau `amix` (A4, ít filter hơn)?
   - Khuyến nghị: A3. Sửa pts ngay tại nguồn, `amix` không bao giờ nhận pts NOPTS/INT64_MIN.
   - Hệ quả nếu chọn sai: A4 đúng trong mọi ca đã đo, nhưng phụ thuộc vào việc `amix` chịu được pts rác ở input (EOF/status dùng pts đó). Một bản FFmpeg khác có thể làm vỡ.
   - Độ tin cậy: trung bình (A4 không có ca nào hỏng; lý do chọn A3 là lý do thiết kế).
3. Có coi lỗi F1 ≥ 47 phút là blocker riêng của release hiện tại?
   - Khuyến nghị: có. Gộp vào cùng thay đổi S-01 (A3 sửa cả hai) và thêm test 50 phút.
   - Hệ quả nếu chọn sai: project dài hơn 46.6 phút có clip đặt sau mốc đó sẽ xuất ra tiếng rác 24 ms và lệch khoảng 21 ms, kèm 1–3 GB RAM mỗi clip.
   - Độ tin cậy: cao (tái hiện 47/60 phút và ca 47.7 phút).
