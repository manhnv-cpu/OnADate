# T-065 — Export mất đoạn trễ đầu audio (AV lệch 216,4 khung)

Ngày 2026-12-07 · debugger · chỉ điều tra, không sửa code. Scratch: `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/a35a284b-90fc-4f6b-9017-f8601f1bc72c/scratchpad/debug-t065/`.

## Summary
- Symptom: clip `beepflash-1080p30-30s.mp4` nguồn khung 255..675 đặt ở khung 217: audio xuất ra 14,02 s thay vì 21,233 s, tiếng sớm 216,4 khung (báo cáo 11b, "Fix round 1", mục 4).
- Root cause: `adelay` (FFmpeg 9.0.2, `libavfilter/af_adelay.c:389-410`) phát các frame im lặng đầu (`padding`) TRƯỚC khi biết pts của frame vào đầu tiên. Nếu `activate()` chạy khi inlink chưa có frame nào thì `next_pts` còn `AV_NOPTS_VALUE`: frame im lặng 1 mang pts NOPTS, các frame sau mang `INT64_MIN + k·2048`. Tới `atrim=end=…` (`trim.c:199-202`) phép `end_pts - pts` tràn số, frame bị bỏ. Toàn bộ 7,233 s im lặng biến mất. `audio.m4a` khi đó bắt đầu ở pts 7,2117 s, và pass mux `-c copy` đưa nó về 0, nên tiếng sớm 7,21 s.
- Điều kiện kích hoạt: clip có `startUs > 0` VÀ điểm `-ss` cách keyframe video đứng trước ≥ 2048 mẫu (≈ 42,67 ms). FFmpeg seek lùi về keyframe rồi bỏ các frame audio trước điểm cắt. Graph bị "bơm" request trong lúc chưa có frame nào tới `adelay`. Fixture có keyframe mỗi 1,000 s, nên 8,5 s hỏng còn 5/8/9/10 s thì ổn.
- Confidence: cao (tái hiện bằng ffmpeg trần, quan sát pts ngay sau `adelay`, quét ngưỡng, 3 lần lặp cho cùng kết quả).
- Reproduction: `ffmpeg -ss 8.5 -t 14 -i beepflash… -filter_complex "<graph của compileExport>"` cho `audio.m4a` start 7,211667, dur 14,021667; mux xong audio start 0, beep ở 1,5266 s (đúng: 8,7386 s).
- Introduced by: `adelay` trong `audio-chain.ts` có từ P08 (review P08 2026-11-24 đã nhắc `adelay`). Không phải do 11b. Không có git nên không có commit.
- Fix belongs in: `src/shared/export-compiler/audio-chain.ts:25,28` + `filter-option-schema.ts:34` (aresample). Owner: fullstack-developer.
- Blast radius: mọi clip có tiếng (clip video có audio, clip audio đã tách) nằm ở vị trí > 0 trên timeline và có source-in lệch keyframe. Với file camera thật (GOP ≥ 1 s) thì gần như mọi lần trim đều dính. Project nhiều clip: clip hỏng bị dồn về đầu timeline, chồng lên clip khác (đo được ở ca 2 clip: mất cả beep của clip 2).

## Timeline (bằng chứng từng bước)
1. `compileExport` cho project 255..675 @217 (script `compile-plan.ts`, bundle bằng `rolldown`, chạy bằng node) sinh input `-ss 8.500000 -t 14.000000` và graph:
   `[0:a]asetpts=expr=PTS-STARTPTS,aresample=osr=48000,aformat=…,adelay=delays=7233:all=1[l0];[l0]amix=inputs=1:normalize=0:duration=longest,apad,atrim=end=21.233333[l1]`
   Project chỉ có clip trên V1, không tách audio, nên lỗi không phụ thuộc 11b.
2. Demuxer seek về 8,000 s, tức keyframe (`-debug_ts`: `demuxer -> … pkt_pts_time:8`, `demuxer+ffmpeg -> pkt_pts_time:-0.5`). 0,5 s audio đầu bị bỏ trước khi vào graph.
3. Pts ngay sau `adelay` (chèn `asetpts=expr=print(PTS)` sau nó):
   - `-ss 8.5`: `nan`, `-9223372036854773760`, `-9223372036854771712` … rồi `347184` (frame thật).
   - `-ss 8`: `0`, `2048`, `4096` … (đúng).
4. Cô lập từng tầng (framecrc pcm, `-ss 8.5`):
   | graph | frame đầu | ghi chú |
   |---|---|---|
   | `…adelay` (không gì sau) | 0 | aresample tự chèn của CLI che lỗi |
   | `…adelay,apad,atrim` | 0, rồi nhảy tới 347184 | frame 2..169 bị `atrim` bỏ |
   | `…adelay` + `amix,apad,atrim` (graph thật) | 347184 | cả frame 1 cũng bị bỏ (amix đổi NOPTS thành INT64_MIN) |
   | cùng graph với `-ss 8` | 0, liền mạch | |
5. `atrim` giữa graph thay cho `-ss` (`atrim=start=8.5:end=22.5`, không seek) cũng hỏng y hệt (14,02 s). Vậy nguyên nhân là frame bị bỏ ở phía trước `adelay`, không riêng cờ `-ss`.
6. Mux theo `compile-export.ts:56` (`-c copy`) với video giả 21,233 s: audio start 7,211667 trong `.m4a` thành start 0 trong `.mp4`, dur 14,021667.

## Evidence
- Code FFmpeg (`spike/ffmpeg/src/ffmpeg-9.0.2/libavfilter/af_adelay.c`):
  - `:389` `if (s->next_pts == AV_NOPTS_VALUE && pts != AV_NOPTS_VALUE) s->next_pts = …`, với `pts` = `current_pts` của inlink (`avfilter.c:1467`), giá trị này còn NOPTS khi chưa consume frame nào.
  - `:392-410` nhánh `padding` chạy trước `if (s->input)` và không chờ có frame vào; `frame->pts = s->next_pts; s->next_pts += frame->duration;` nên NOPTS + 2048 thành `INT64_MIN+2048`.
  - `:338` `filter_frame` đặt lại `next_pts` từ frame thật, nên phần tiếng vẫn đúng vị trí (347184), chỉ mất phần im lặng.
- `trim.c:199-202` `end_sample = FFMAX(end_sample, s->end_pts - pts)` tràn số khi `pts ≈ INT64_MIN`, rồi `:221` `start_sample >= end_sample` nên `goto drop`.
- Quét `-ss` (graph thật, framecrc): ổn ở 0 · 0,01 · 0,0333 · 1 · 5 · 7 · 8 · 8,01 · 8,0426 · 9 · 12 · 20. Hỏng ở 0,05 · 0,1 · 0,5 · 1,5 · 7,99 · 8,04267 · 8,05 · 8,1 · 8,5 · 12,3 · 20,5. Ngưỡng: 8,0426 ổn, 8,04267 hỏng, tức 2048 mẫu sau keyframe. Keyframe video: 0, 1, 2, …, 29 s (`ffprobe -skip_frame nokey`).
- Khớp đủ bảng đo của 11b: 150 (5,0 s) / 240 (8,0) / 270 (9,0) / 300 (10,0) / 0 thì ổn; 255 (8,5) / 260 (8,667) thì hỏng; 255 @0 thì ổn vì `delays=0` không có padding.
- Delay nhỏ cũng hỏng: `adelay=delays=33`, `-ss 8.5` cho beep sớm 12 ms (1,5266 so với 1,5386).

## Hypotheses tested
| # | Giả thuyết | Phép thử | Kết quả |
|---|---|---|---|
| H1 | `amix` làm mất trễ | bỏ `amix`, giữ `adelay,apad,atrim` | Bác bỏ một phần: vẫn mất 168/169 frame im lặng. `amix` chỉ làm mất thêm frame 1 |
| H2 | AAC priming / `-ss` làm sai pts frame thật | in pts sau `adelay` | Bác bỏ: frame thật đúng 347184. Chỉ frame im lặng sai |
| H3 | `adelay` phát padding với pts rác khi chạy trước frame đầu | `print(PTS)` sau `adelay`, 8,5 so với 8 | Xác nhận: `nan`, `INT64_MIN+k·2048` so với `0, 2048…` |
| H4 | Kích hoạt do frame bị bỏ trước `adelay` (lệch keyframe) | quét `-ss`; `atrim` trong graph thay `-ss` | Xác nhận: ngưỡng 2048 mẫu sau keyframe; `atrim` trong graph cũng hỏng |
| H5 | Mux làm mất vị trí | ffprobe `.m4a` và `.mp4` | Góp phần: `.m4a` start 7,2117 thành 0 sau `-c copy` |
| H6 | Không tất định | 3 lần × (8,5 ; 8) | Tất định trên máy này, cùng kết quả cả 3 lần |

## Q3 — Preview có lệch giống vậy không
Không, theo đọc code (chưa chạy Electron). Preview không dùng FFmpeg/`adelay`: tiếng phát từ chính `<video>` của clip, được nối vào Web Audio (`src/renderer/preview-engine/audio-engine.ts:50-58`). Vị trí đặt bằng `currentTime = sourceTimeUs(clip, t)` = `sourceIn + (t - timelineStart)` (`frame-plan.ts:29-31`, `video-pool.ts:123-133`). Gain chỉ bật khi clip ở trạng thái audible (`frame-renderer.ts:76`). Kết luận: export lệch, preview đúng. Người dùng thấy preview khớp nhưng file xuất ra sai.

## Proposed fix (not applied)
Bộ lọc có trong binary (`ffmpeg -filters`, 51 mục): adelay afade aformat amix anull apad aresample asetpts atrim pan silencedetect volume volumedetect aevalsrc sine … `aevalsrc`/`sine` nằm trong `@test-only` (`scripts/ffmpeg/configure-flags.txt:83-90`), nên không được dùng trong export.

**F1 (khuyến nghị, đổi nhỏ nhất, chỉ dùng filter production + option kiểu số).** Đệm im lặng bằng `aresample` theo pts thay cho `adelay`:
- `audio-chain.ts:25`: `adelay=delays=${ms}:all=1` thành `aresample=async=1:first_pts=-${N}` với `N = Math.round(at.startUs * 48000 / 1e6)` (tính theo mẫu, chính xác hơn ms). Bỏ filter khi `N = 0` hoặc giữ `first_pts=0`.
- `audio-chain.ts:28`: chèn `asetpts=expr=PTS-STARTPTS` ngay sau `amix` (trước `apad`).
- `filter-option-schema.ts:34`: `aresample: { osr: 'number', async: ['1'], first_pts: 'number' }`. NUMBER đã nhận số âm (`validate-filter-script.ts:12`).
- Phải đặt SAU gain/fade: `afade st` tính từ 0 của clip (`audio-gain-stage.ts:3`). Không gộp vào `aresample=osr` ở đầu chuỗi.
- Đo (ffmpeg trần + mux giống compiler): 8,5 s ra `.m4a` 0/21,233333, beep 8,738625 / 18,743958 (đúng tuyệt đối). 8,0 s vẫn ổn (9,217292, bằng code cũ). delay 0 ổn. 2 clip (8,5 @7,2333 + 19,5 @2,0) ra beep 2,510625 / 8,738625 / 18,743958, đúng cả 3 (code cũ mất beep clip 2).
- Vì sao sửa đúng gốc: swr chèn im lặng ngay trong frame có pts thật (`first_pts` so với pts frame đầu), không còn frame im lặng nào sinh ra trước khi biết pts.

**F2.** `asetpts=expr=PTS+N/SR/TB,aresample=async=1:first_pts=0` theo từng clip. Đo cũng đúng (8,738625). Nhưng cần một kiểu biểu thức closed-regex mới cho `asetpts` (quy tắc D2 trong `filter-option-schema.ts:7-10`) và review của security-auditor. To hơn F1.

**F3.** `aevalsrc` (im lặng) + `concat` theo từng clip. Đo đúng (8,738625) nhưng phải đưa `aevalsrc` ra khỏi `@test-only`: đổi chính sách build/allow-list, có thể phải build lại ffmpeg. Không khuyến nghị.

Loại bỏ: giữ `adelay` và né thời điểm chạy (không điều khiển được scheduler). `-noaccurate_seek` (tiếng lệch tới 1 s). `-copyts`/edit list ở mux (mất vẫn mất, chỉ dời; phụ thuộc player).

**Regression test (đỏ trước khi sửa):**
- Integration `tests/integration/audio/…` hoặc `tests/integration/export/…`: `test_export_audio_clip_trimmed_off_keyframe_at_nonzero_start_av_offset_le_1_frame`. Dùng `beepflashProject({255, 675, 217})`, chưa tách. Assert audio duration bằng video duration ± 1 khung (21,233 s), `events = 2`, `maxAbsOffsetFrames <= 1`. Hiện tại ra 216,4 nên đỏ.
- Thêm biến thể 2 clip (8,5 @217 + một clip ngắn ở vị trí khác): `test_export_audio_two_clips_off_keyframe_each_keeps_its_timeline_position`.
- Unit `compile-export.test.ts`: `test_compileExport_audio_clip_at_nonzero_start_pads_with_sample_exact_first_pts`. Assert có `first_pts=-347200` và không có `adelay`. Đỏ trước khi sửa.

**Defense-in-depth:** sau pass audio (`src/main/export/export-job-spec.ts:33`), ffprobe `audio.m4a`: `start_time ≈ 0` và `duration ≈ durationUs` (± 1 khung). Lệch thì job fail rõ ràng, không mux im lặng ra file sai.

Test có thể phải sửa theo F1: `compile-export.test.ts:114` (`adelay=delays=1000:all=1`), `audio-gain-stage.test.ts:106` (`…curve=tri,adelay=`). Nếu gỡ `adelay` khỏi schema: `validate-filter-script.test.ts:76`, và có thể `scripts/ffmpeg/check-ffmpeg-filter-allow-list.test.mjs:94,121` (chỉ khi gỡ khỏi build; không cần gỡ). Các test `toContain('amix=inputs=1…')` vẫn xanh.

## Risks and side effects of the fix
- `async=1` để swr bù gián đoạn pts > 0,1 s giữa clip (trước đây bỏ qua). Pts từ decoder liền mạch, nên rủi ro thấp; chưa thử trên VFR 5 phút.
- Trễ < 1 ms (`min_comp` mặc định 0,001 s) không được đệm. Sai số ≤ 48 mẫu, nhỏ hơn mức làm tròn ms hiện tại.
- Bỏ `adelay` thì 2 test kiểu chuỗi đổi; golden/AV-sync hiện có vẫn phải xanh (cùng số mẫu im lặng).

## 4 khối

### Đã thay đổi
- Không sửa file nào trong `src/`, `tests/`, `out/`. Chỉ ghi vào scratch `debug-t065/` (`compile-plan.ts/.mjs`, `rolldown.config.mjs`, `measure.sh`, `gaps.awk`, `*.crc`, `*.m4a`, `*.mp4`, `*.log`) và file báo cáo này.

### Đã kiểm chứng
- Tái hiện: graph thật, `-ss 8.5` cho `.m4a` 7,211667/14,021667; mux cho start 0, beep 1,526625 (đúng 8,738625, lệch 7,212 s = 216,4 khung).
- Pts sau `adelay` là NOPTS / `INT64_MIN+k·2048` khi hỏng; `0, 2048…` khi ổn.
- Ngưỡng 2048 mẫu sau keyframe; tất định qua 3 lần.
- `compileExport` sinh đúng graph đó cho project chưa tách (P08/P11a, không phụ thuộc 11b).
- F1/F2/F3 đều cho beep đúng trên ffmpeg trần. F1 đúng cả ca 2 clip và delay 0/33 ms.

### Chưa kiểm chứng
- Chưa chạy F1 qua `compileExport` + export service thật / suite (không sửa code).
- Preview: chỉ đọc code, không chạy Electron.
- Cơ chế chính xác trong scheduler CLI giải thích ngưỡng "2048 mẫu" chưa truy tới dòng code. Đây là quan sát thực nghiệm trên fixture này. File/máy khác (đa luồng) có thể kích hoạt ở điều kiện khác.
- Chưa kiểm tra FFmpeg upstream đã sửa `af_adelay.c` chưa.
- Chưa thử nguồn chỉ có audio (mp3/m4a/wav) và VFR 5 phút.

### Còn lại
- Chọn phương án (câu hỏi 1), giao fullstack-developer sửa `audio-chain.ts` + schema, thêm 3 test trên (đỏ trước).
- Gỡ R10 của 11b: thêm cấu hình 255..675 @217 vào suite sau khi sửa.

## Questions for the user
1. Chọn F1 (`aresample async/first_pts`), F2 (`asetpts` biểu thức mới) hay F3 (`aevalsrc` ra khỏi test-only)?
   Khuyến nghị: F1. Chỉ thêm 2 option kiểu số/enum vào schema, không cần kiểu biểu thức mới, không đổi build ffmpeg.
   Hệ quả nếu chọn sai: F2/F3 kéo theo security review hoặc build lại ffmpeg (chậm vài ngày). Giữ `adelay` thì lỗi lệch hàng giây vẫn ra file người dùng.
   Độ tin cậy: cao (đo trên ffmpeg 9.0.2 vendored, 1 và 2 clip, delay 0/33 ms/7,2 s).
2. Có thêm kiểm tra `start_time`/`duration` của `audio.m4a` trong main (defense-in-depth) ngay trong ticket này?
   Khuyến nghị: có. Rẻ (1 lần ffprobe), chặn mọi lỗi kiểu "audio ngắn/sớm" sau này, kể cả lỗi scheduler khác.
   Hệ quả nếu chọn sai: không thêm thì một hồi quy filter sau này lại lặng lẽ ra file lệch; thêm mà ngưỡng quá chặt thì export fail giả (AAC priming lệch ~21 ms là bình thường).
   Độ tin cậy: trung bình.
3. Có chặn release/phase đang chạy vì lỗi này?
   Khuyến nghị: không chặn 11b/12b. Ưu tiên sửa trước gate release vì ảnh hưởng gần như mọi clip trim từ máy quay thật.
   Hệ quả nếu chọn sai: release kèm lỗi thì AV lệch hàng giây trên đa số project thật; chặn phase thì trễ việc không liên quan.
   Độ tin cậy: trung bình-cao.
