## Summary
- Report: /Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/reports/fullstack-developer-261112-spike-wave2-export.md
- Phase: phase-00-spike-adr-001-gate (bước 12, 14, 15; wave 2B) · Plan: plans/20261111-2311-video-editor-mvp · Status: completed (bước 12 PASS; E4 graph đơn FAIL, segment PASS; E6 50 clip PASS, 200 clip FAIL)
- Tasks: bước 12 build-graph + export 20 s: done · bước 14 E4: done · bước 15 E6: done (10/50/100/200)
- Files changed: spike/export/{.gitignore, build-graph.mjs, build-all.sh, make-standin-text-pngs.sh, run-segments.sh, time-export.sh, with-measure-lock.sh} (+ out/ bị ignore), report này; all within OWNED: yes
- Typecheck/Tests/Lint: not applicable (spike vứt bỏ, đo lường). Kiểm chứng bằng ffprobe + AVFoundation + trích khung (mục 1).
- RED evidence: n/a (throwaway). Hai lỗi "đỏ" hữu ích đã bắt được và sửa: `pad` lỗi với hộp lẻ 400x711; PNG chữ stand-in alpha = 0 (mục 6).
- Contract: graph theo mục 1 là đầu vào cho P08 (export); gotcha `pad`/`scale` ở mục 6; khuyến nghị segment export ở mục 4.
- Rulings: xem mục 8.
- Needs outside OWNED: none
- Unblocks: wave 3 E3 SSIM (lệnh mục 7); P08 (segment export), P01 (OQ-010)
- Deferred / known gaps: 200 clip chạy được 0 lần (graph đơn); AV-sync giữa clip chưa đo bằng thiết bị (chỉ so duration); chưa chạy export với PNG chữ THẬT (PNG thật xuất hiện lúc cuối, đang giữ lock bởi agent preview nên không chạy thêm); chưa đo trên M1 8 GB

Máy: Apple M2, 8 lõi, 16 GB RAM (sysctl hw.memsize = 17179869184), macOS 15.7.4, FFmpeg 9.0.2 LGPL, cắm sạc không xác minh. Ghi uptime cạnh từng số; load average lúc bắt đầu 2,9 đến 9,0 (máy KHÔNG rảnh: có các lần chạy trước của chính tôi trong 1 phút và công việc khác) nên coi số giây là cận trên.

## 1. Bước 12: build-graph + export 20 s: PASS
- Mã: `spike/export/build-graph.mjs` (đọc spike-project.json đã đóng băng, KHÔNG sửa). Chạy: `node spike/export/build-graph.mjs project --repeat 1 --name e3-20s` ⇒ sinh `out/e3-20s.graph.txt` + `out/e3-20s.cmd.sh` (lệnh chạy được, `ulimit -n 4096` + `exec ffmpeg ...`).
- Lệnh chính xác (đường dẫn rút gọn `FF=spike/ffmpeg/out/bin/ffmpeg`, `M=/Users/nguyenvanmanh/BETO-media/real-clips`, `X=spike/export/out`):
```
FF -hide_banner -y -nostdin -stats_period 10 \
  -ss 2 -t 10 -i M/IMG_8884.MOV  -ss 0 -t 11 -i M/IMG_7067.MOV  -ss 0 -t 12 -i M/IMG_8876.MOV \
  -i spike/media/music.m4a  -i X/text-standin/x1.png -i X/text-standin/x2.png -i X/text-standin/x3.png \
  -/filter_complex X/e3-20s.graph.txt -map '[v]' -map '[aout]' \
  -c:v h264_videotoolbox -q:v 60 -pix_fmt yuv420p -r 30 -fps_mode cfr \
  -c:a aac -b:a 192k -ar 48000 -movflags +faststart X/e3-20s.mp4
```
- Graph (file đầy đủ `spike/export/out/e3-20s.graph.txt`, 14 câu lệnh; đây là các câu chính):
```
[0:v:0]setpts=PTS-STARTPTS,fps=30,scale=1920:1080,format=yuv420p,setsar=1[c1v0];
[1:v:0]setpts=PTS-STARTPTS,fps=30,scale=608:1080,pad=1920:1080:(ow-iw)/2:(oh-ih)/2:color=black,format=yuv420p,setsar=1[c2v0];
[c1v0][c2v0]xfade=transition=fade:duration=1:offset=9[v1_0];
[2:v:0]setpts=PTS-STARTPTS,fps=30,scale=400:711,format=yuv420p,setsar=1,setpts=PTS+4/TB[c3v0];
[0:a:0]asetpts=PTS-STARTPTS,aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,afade=t=out:st=9:d=1,adelay=0|0[a1_0];
[1:a:0]asetpts=PTS-STARTPTS,aresample=48000,aformat=...,afade=t=in:st=0:d=1,adelay=9000|9000[a2_0];
[3:a:0]asetpts=PTS-STARTPTS,aresample=48000,aformat=...,volume=-12dB,adelay=0|0[am_0];
[v1_0]null[base];
[base][c3v0]overlay=x=1440:y=80:eof_action=pass:enable='between(t,4,16)'[o3_0];
[o3_0][4:v:0]overlay=0:0:enable='between(t,0.5,6)'[ot0];  (x2: 7..13, x3: 14..20 tương tự)
[ot2]format=yuv420p[v];
[a1_0][a2_0][am_0]amix=inputs=3:normalize=0:duration=longest[aout]
```
- c3 tắt tiếng: không map audio của input C. Crossfade âm thanh = `afade` out/in 1 s khớp transition (tương đương `acrossfade` tam giác).

Kết quả (chạy có lock, `time -l`):
| Kiểm tra | Kết quả |
|---|---|
| Exit | 0 |
| Thời gian | 4,76 s thực (0,24x thời lượng), 25,5 s user · max RSS 0,68 GB · uptime lúc bắt đầu: `load averages: 2.90 2.76 3.92` |
| ffprobe video | h264 1920x1080, r_frame_rate 30/1, avg_frame_rate 30/1, nb_frames 600, duration 20.000000 |
| ffprobe audio | aac, duration 20.000000 (chênh A/V = 0 khung) |
| Format | duration 20.000000 s, size 38.720.146 B (15,5 Mbps) |
| CFR | 600 packet, khoảng cách pts duy nhất 0,03333 s (CFR thật dù nguồn VFR) |
| Phát được | `spike/ffmpeg/tmp/check-playable out/e3-20s.mp4`: `playable=true decodable_frame@30s=true dur=20.0` |
| Hình | trích 6 khung (3, 5, 9,5, 12, 15, 19 s) → contact sheet `out/frames/sheet.png`: chữ stand-in đúng thời điểm, c3 hiện 4..16 s, crossfade thấy ở 9,5 s |

## 2. Hướng và VFR
- IMG_8876 (C, 1920x1080 xoay -90): hiển thị đứng (khung trích: cảnh núi dọc, đúng chiều) ⇒ autorotate của FFmpeg 9 áp dụng với input của `filter_complex`; KHÔNG cần `transpose` thủ công. Để tính kích thước contain phải dùng kích thước SAU xoay (build-graph dùng ffprobe + side_data `rotation`).
- IMG_7067 (B, 2160x3840): `[N:v:0]` + `[N:a:0]` map rõ; stream 1 apple_apac bị bỏ. Hiển thị đứng, pillarbox 608x1080 giữa khung 1920x1080 (cột đen 656 px mỗi bên).
- Nguồn VFR ⇒ `fps=30` sau `setpts=PTS-STARTPTS` cho CFR 30 fps đúng (xem bảng trên).
- AV-sync: chỉ kiểm bằng duration (20,000 và 300,000 s) và `adelay` = đúng offset (9000 ms cho c2). Chưa đo lệch tiếng/hình trong clip bằng thiết bị.

## 3. Văn bản chữ (PNG)
- Chạy bước 12, E4, E6: dùng STAND-IN `spike/export/out/text-standin/{x1,x2,x3}.png` (1920x1080 RGBA trong suốt + hộp màu tại vị trí chữ), sinh bằng `bash spike/export/make-standin-text-pngs.sh`.
- Lúc cuối PNG THẬT đã xuất hiện: `spike/media/text/{x1,x2,x3}.png`, ffprobe cả 3 = png rgba 1920x1080. `build-graph.mjs` tự chọn PNG thật khi CẢ 3 file có mặt (in `text PNGs: REAL ...`). Đã sinh `out/e3-20s-real.{graph.txt,cmd.sh}` (chỉ build, CHƯA chạy export vì agent preview đang giữ lock) ⇒ wave 3 chạy lệnh ở mục 7.

## 4. E4: export 5 phút (nhân 15x timeline 20 s)
Timeline: 15 lần dự án, cùng media, thời gian dịch chuyển; 45 cue chữ (3/lần) + 5 cue phụ = **50 PNG cue** dùng lại 3 PNG; 110 input ffmpeg. Graph: `out/e4-300s.graph.txt` (173 câu lệnh). Lệnh: `bash spike/export/out/e4-300s.cmd.sh`.

| Cách | Giây thực | Tỉ lệ/thời lượng | Max RSS | AC-030 ≤ 150 s | M2 hệ số 1,4 ⇒ ≤ 107 s | uptime đầu lần chạy |
|---|---|---|---|---|---|---|
| Graph đơn 300 s | **162,6** | 0,54x | 3,46 GB (peak footprint 57 GB) | **FAIL** | **FAIL** | load 3.62 2.94 3.96 |
| Segment: 15 x 20 s rồi concat demuxer `-c copy` | **75,5** (74,7 + concat 0,8) | 0,25x | 0,89 GB | **PASS** | **PASS** (75,5 ≤ 107) | load 5.99 5.42 4.89 |

- Graph đơn: exit 0, 9000 khung, 300,000 s, 1920x1080 30 fps CFR, `check-playable` true. Chậm hơn tuyến tính (20 s mất 4,76 s ⇒ dự kiến ~71 s) vì footprint 57 GB (nén/swap trên máy 16 GB) và 50 overlay xích dây.
- Segment: file nối 300,021 s, video 9000 khung CFR (delta 0,0333), audio dài hơn 21 ms (đệm AAC mỗi đoạn, nhỏ hơn 1 khung 33 ms), `check-playable` true. CHƯA nghe tiếng/click tại chỗ nối (14 mối nối).
- Lệnh segment: `node spike/export/build-graph.mjs project --repeat 1 --name segNN` (NN=00..14) rồi `bash spike/export/run-segments.sh` (`build-all.sh` dựng tất cả).
- Kết luận E4: graph đơn trượt cả 2 ngưỡng; segment đạt cả 2 với biên rộng (75,5 vs 107).

## 5. E6: RAM + thời gian graph N clip 1080p
Mỗi clip 4 s từ A/B/C luân phiên (`-ss` 0/4/8), 1920x1080 contain, audio mỗi clip + `amix`. Hai biến thể: `xfade` 0,5 s giữa các clip liền kề (xích N-1 xfade), `concat` (cắt cứng, filter `concat`). Lệnh: `bash spike/export/out/e6-<xfade|concat>-<N>.cmd.sh` (dựng bằng `node build-graph.mjs clips --n N --join xfade|concat --name ...`).

| Biến thể | Clip | Thời lượng out | Giây thực | Tỉ lệ | Max RSS | Footprint đỉnh | Kết quả | uptime đầu |
|---|---|---|---|---|---|---|---|---|
| xfade | 10 | 35,5 s | 7,08 | 0,20x | 1,19 GB | 0,8 GB | OK | load 6.60 6.05 5.21 |
| xfade | 50 | 175,5 s | 35,24 | 0,20x | 3,41 GB | 2,4 GB | OK (< 4 GB, < 1x) | load 7.12 6.18 5.26 |
| xfade | 100 | 350,5 s | 172,83 | 0,49x | 7,16 GB | 68,9 GB | chạy được nhưng nặng (swap) | load 8.96 6.14 5.40 |
| xfade | 200 | 700 s | 86,3 (bị dừng) | n/a | 8,03 GB | 90,4 GB | **FAIL**: video đứng ở khung 189 (6,3 s) trong khi audio chạy tới 6:13, tiến trình bị kết thúc bất thường (`time: command terminated abnormally`), file 21 MB không hoàn chỉnh | load 3.80 5.84 5.51 |
| concat | 10 | 40 s | 8,86 | 0,22x | 3,57 GB | 3,4 GB | OK | load 7.88 6.44 5.39 |
| concat | 50 | 200 s | 49,20 | 0,25x | **8,11 GB** | 20,3 GB | **> 4 GB** | load 7.41 6.36 5.37 |

- Đã thử 200 clip vì xfade-50 < 4 GB; trượt, không thử 200 concat (50 concat đã 8,1 GB).
- Quy tắc phase: "50 clip > 4 GB RSS hoặc > 1x thời lượng ⇒ khuyến nghị segment". Biến thể xfade 50 qua ngưỡng (3,41 GB, 0,20x) sát giới hạn; biến thể concat 50 vượt (8,11 GB); 100 clip đã 7,16 GB; 200 clip không chạy được. **Khuyến nghị: export theo segment cho P08** (kết hợp với E4: graph đơn 5 phút trượt AC-030).
- Nguyên nhân RAM concat lớn (giả thuyết, chưa kiểm): filter `concat` cần đọc song song mọi input nên các decoder đều đệm trước. Chưa thử `-filter_threads`/giảm `-thread_queue_size`.
- Ngưỡng 200 clip dừng vì deadlock/bộ nhớ chưa phân biệt được (không đủ thời gian điều tra, ngoài phạm vi spike).

## 6. Gotcha phát hiện (cho P08)
1. `pad` trên yuv420p làm tròn kích thước ĐẦU RA xuống số chẵn: hộp lẻ 400x711 ⇒ `Padded dimensions cannot be smaller than input dimensions` (lỗi hiện ở lần reinit sau khung đầu, kể cả có `-noautorotate`). Cũng `scale=...:force_original_aspect_ratio=decrease` có thể ra 400x712 thay vì 711. Cách làm trong spike: tính contain-fit bằng JS (ffprobe kích thước sau xoay), `scale=W:H` chính xác, bỏ `pad` khi đã khớp hộp, ngược lại pad lên kích thước chẵn. P08 nên ép hộp chẵn hoặc làm như vậy.
2. `drawbox` trên nền RGBA trong suốt cần `replace=1`, nếu không alpha vẫn 0 (PNG stand-in lần đầu hoàn toàn trong suốt, export "đúng" nhưng không thấy chữ; bắt được nhờ xem khung trích).
3. Footprint (`time -l` "peak memory footprint") lớn hơn nhiều max RSS với graph đơn dài (57 GB, 69 GB, 90 GB) ⇒ nén/swap; trên máy M1 8 GB graph đơn 5 phút gần như chắc chắn tệ hơn. Segment (0,89 GB RSS) an toàn.
4. `rg` chỉ là shell function của Claude Code; KHÔNG dùng trong script `.sh` (`time-export.sh` ban đầu lỗi vì điều này, đã sửa dùng `awk`).
5. Bitrate `-q:v 60` trên cảnh điện thoại thật ≈ 12 đến 16 Mbps (E3 20 s: 15,5 Mbps; E4 300 s: 15,5 Mbps; E6 clip: 11,6 đến 13,8 Mbps) so với 4,7 đến 6,1 Mbps trong bảng QUALITY_MAP wave 1 (nội dung tổng hợp). Mức Vừa thực tế ra file lớn hơn dự đoán ~3x.
6. Mở 110 đến 200 input cùng lúc: `ulimit -n 4096` đặt trong cmd.sh (shell hiện tại đã 1.048.576 nên chưa kiểm khi mặc định macOS 256).

## 7. Wave 3 cần
- Re-export 20 s với PNG thật (tự chọn thật nếu cả 3 file có): 
  `cd /Users/nguyenvanmanh/AI-Workspace/src/OnADate/spike/export && node build-graph.mjs project --repeat 1 --name e3-20s-real && bash out/e3-20s-real.cmd.sh` ⇒ `out/e3-20s-real.mp4` (4,8 s). Dòng đầu in `text PNGs: REAL spike/media/text`.
- Trích khung tại t giây (CFR 30 fps ⇒ khung n tại t = n/30; `-ss` trước `-i` là seek chính xác mặc định):
  `/Users/nguyenvanmanh/AI-Workspace/src/OnADate/spike/ffmpeg/out/bin/ffmpeg -hide_banner -loglevel error -y -ss <t> -i spike/export/out/e3-20s-real.mp4 -frames:v 1 out/frames/f_<t>.png`
- Khuyến nghị chọn t cách mép chuyển cảnh/chữ vài khung (mép `enable` và crossfade nhạy SSIM): vd 3, 5, 8, 9,5, 12, 15, 19.
- Tất cả `out/*` (mp4, graph, log) bị ignore (`spike/export/.gitignore` = `out/`; `git check-ignore spike/export/out/e3-20s.mp4` in đường dẫn).
- Đã xoá mp4 lớn (E4/E6/seg, ~2,9 GB) để giải phóng đĩa; sinh lại bằng `bash spike/export/build-all.sh` rồi chạy `out/<name>.cmd.sh` hoặc `run-segments.sh`. Giữ lại `out/e3-20s.mp4` + log/graph.
- Lock: dùng `bash spike/export/with-measure-lock.sh <label> <lệnh...>` (mkdir atomic, tối đa chờ 60 phút).

## 8. Rulings
- Ruling: E4 = 15 lần lặp x 3 chữ = 45 cue + 5 cue phụ = 50 PNG cue (không đúng 10 cue chữ riêng biệt) · because yêu cầu "10 chữ, 50 PNG cue" mơ hồ; 50 overlay là tải graph thực sự · cost if wrong: nếu ý là 10 chữ thì tải overlay thấp hơn (E4 graph đơn có thể nhanh hơn một chút)
- Ruling: E6 dùng xfade 0,5 s + clip 4 s, kèm biến thể concat · because xfade là trường hợp xấu cho RAM, concat là cắt cứng thông dụng · cost if wrong: số liệu RSS có thể không đại diện dự án thật (clip dài hơn, ít chuyển cảnh)
- Ruling: tính contain-fit trong JS thay vì `force_original_aspect_ratio` · because cách filter gây lỗi pad (mục 6.1) · cost if wrong: phụ thuộc ffprobe thêm 1 lần mỗi media
- Ruling: dùng `-ss/-t` option đầu vào thay `atrim` · because nhanh hơn, giữ phase "-ss/-t" · cost if wrong: audio ngắn hơn `-t` thì clip ngắn hơn, không thấy ở dữ liệu này
- Ruling: 200 clip chỉ thử xfade, cắt tại 480 s bằng killpg (không cần vì tiến trình tự chết) · because 50 concat đã vượt RAM, tránh làm máy swap hơn nữa khi agent khác đo · cost if wrong: thiếu một điểm dữ liệu concat-200
- Ruling: xoá các mp4 lớn sau khi đo · because 2,9 GB đĩa, sinh lại được bằng script · cost if wrong: phải chạy lại ~5 phút nếu cần xem file
- Thông báo: một số file (`make-standin-text-pngs.sh`, `with-measure-lock.sh`, `time-export.sh`, `.gitignore`) và 2 lần sửa `build-graph.mjs` được tạo/sửa bằng Bash (heredoc/python) TRƯỚC khi nhận chỉ thị PM "chỉ dùng Edit/Write"; từ sau chỉ thị mọi sửa file dùng Edit/Write, Bash chỉ để chạy lệnh/đọc.

## Câu hỏi chưa giải
1. Phase 08 có chốt thiết kế export theo segment (đoạn ngắn, cắt tại biên không có chuyển cảnh, nối `-c copy`) làm mặc định không?
   - Khuyến nghị: có. Chia theo ~20 đến 30 s, cắt tại điểm không nằm giữa transition/overlay dài; thêm kiểm tra tiếng không click tại mối nối.
   - Hệ quả nếu chọn sai: giữ graph đơn thì dự án 5 phút trượt AC-030 (162,6 s) và dự án lớn (100+ clip) ngốn 7+ GB hoặc bị kill; segment sai biên có thể lộ mối nối (khung giật, tiếng click, chữ cắt đôi).
   - Độ tin cậy: cao cho kết luận số đo trên M2 16 GB; trung bình cho việc áp lên M1 8 GB (chưa đo).
2. Sửa ngưỡng AC-030 hay giữ ≤ 150 s? Với segment đạt 75,5 s (0,25x) trên M2.
   - Khuyến nghị: giữ ≤ 150 s với yêu cầu export segment; ghi chú M1 8 GB phải đo lại trước P14 (hệ số 1,4 cho biên 107 s đã đạt: 75,5 s).
   - Hệ quả nếu chọn sai: nếu M1 8 GB chậm hơn 2x, export 5 phút ~150 s sát ngưỡng; chọn ngưỡng quá chặt gây fail P14 oan.
   - Độ tin cậy: trung bình (đo trên 1 máy, load nền cao, chưa chạy M1).
3. QUALITY_MAP có cần hạ q:v vì bitrate thực tế cao hơn dự đoán ~3x (q60 ≈ 12 đến 16 Mbps trên cảnh điện thoại thật)?
   - Khuyến nghị: chạy lại `spike/ffmpeg/bench-oq013.sh` trên IMG_8884 (clip thật) trước khi chốt; nhiều khả năng hạ Vừa xuống q50 đến 55 và Cao xuống q60 đến 65.
   - Hệ quả nếu chọn sai: file xuất quá lớn (15 Mbps cho mức "Vừa" ≈ 114 MB/phút), thanh chất lượng có thể không phản ánh kỳ vọng người dùng.
   - Độ tin cậy: trung bình (đo qua 3 clip thật, 1 q duy nhất; chưa quét q).
4. Hộp lẻ (c3 400x711): giữ nguyên 711 (đóng băng trong JSON) hay ép chẵn 712/710 cho P08/P11?
   - Khuyến nghị: giữ 711 ở spike (đã chạy, không pad vì scale khớp hộp); ở P08 ép mọi hộp xuất ra thành số chẵn khi chuẩn hoá project để tránh lỗi `pad`.
   - Hệ quả nếu chọn sai: lỗi `Padded dimensions cannot be smaller` với clip tỉ lệ khác; hoặc lệch 1 px so với preview (ảnh hưởng SSIM nhỏ).
   - Độ tin cậy: cao về nguyên nhân (tái hiện được), trung bình về tác động SSIM.
5. 200 clip graph đơn dừng khung 189: nên điều tra (deadlock hàng đợi hay hết RAM) hay chấp nhận kết quả "segment bắt buộc"?
   - Khuyến nghị: không điều tra trong spike; kết luận segment đã đủ. Ghi vào P08 rủi ro "graph > ~50 input dễ chết".
   - Hệ quả nếu chọn sai: nếu cần graph lớn vì lý do khác (preview export hàng loạt), sẽ gặp lại lỗi này mà không biết nguyên nhân.
   - Độ tin cậy: trung bình (một lần chạy, nguyên nhân chưa xác định).
