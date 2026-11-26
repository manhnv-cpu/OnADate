## Summary
- Report: /Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/reports/fullstack-developer-261112-spike-wave1-ffmpeg.md
- Phase: phase-00-spike-adr-001-gate (bước 1-5, wave 1) · Plan: plans/20261111-2311-video-editor-mvp · Status: completed (bước 1-5 xong; bước 6-19 ngoài phạm vi wave này)
- Tasks: bước 1 build FFmpeg: done · bước 2 gate giấy phép: done (PASS) · bước 3 OQ-016: done · bước 4 OQ-013: done (số đo trên nội dung tổng hợp, xem Caveat) · bước 5 `-/filter_complex`: done
- Files changed: spike/.gitignore, spike/ffmpeg/{build.sh, bench-oq013.sh, check-color-formula.py, check-avfoundation-playable.swift, build.log, ffmpeg-9.0.2.tar.xz.sha256} (+ các thư mục bị ignore: out/, src/, tmp/, tarball), report này; all within OWNED: yes
- Typecheck/Tests/Lint: not applicable (spike vứt bỏ, không có test sản phẩm theo yêu cầu). Kiểm chứng bằng lệnh đo ở các bảng dưới.
- RED evidence: n/a (throwaway). Có một "đỏ" hữu ích: `lutyuv=y='clip(expr)'` (1 đối số) lỗi parse, đúng cú pháp là `clip(expr,minval,maxval)`.
- Contract: công thức màu (mục 3) và QUALITY_MAP (mục 4) là đầu vào cho P08 và P12.
- Rulings: xem cuối báo cáo.
- Needs outside OWNED: none
- Unblocks: wave 2/3 của P00 (cần `ffmpeg`/`ffprobe` + clip test); P01 (cú pháp filter_complex); P02 (configure line); P08 (QUALITY_MAP); P12 (công thức màu)
- Deferred / known gaps: số đo OQ-013 trên nội dung tổng hợp (cần chạy lại trên clip điện thoại thật); chưa kiểm GPG chữ ký tarball; chưa kiểm Intel Mac (không có máy)

## 0. Môi trường và đường dẫn cho wave 2/3
- Máy: Apple M2, 8 lõi (`sysctl hw.ncpu` = 8), macOS 15.7.4, Apple clang 17.0.0 (clang-1700.0.13.5).
- Binary: `/Users/nguyenvanmanh/AI-Workspace/src/OnADate/spike/ffmpeg/out/bin/{ffmpeg,ffprobe}`. Chạy thẳng, không cần env.
- Dylib: install_name tuyệt đối `<prefix>/lib/libav*.dylib` (otool -L). `env -i out/bin/ffmpeg -version` chạy được ⇒ không cần DYLD_*, không cần rpath. Không thêm cờ ngoài danh sách spec (bản build đầu có `--extra-ldexeflags` rpath, đã bỏ và build lại để configure line đúng nguyên spec).
- **P13 (đóng gói) phải sửa install_name** (`install_name_tool -change` sang `@rpath`/`@loader_path`) vì đường dẫn tuyệt đối chỉ đúng ở máy build. Chưa làm ở spike này.
- Clip test: `spike/ffmpeg/tmp/src60.mov` (ProRes proxy 1080p30 60 s, testsrc2 + `noise=alls=12:allf=t+u`, 369 MB, 49 Mbps). Bị gitignore (`*.mov`, `**/tmp/`). Sinh lại: `out/bin/ffmpeg -f lavfi -i "testsrc2=size=1920x1080:rate=30,noise=alls=12:allf=t+u,format=yuv420p" -t 60 -c:v prores_ks -profile:v 0 tmp/src60.mov` (37 s).
- Công cụ kiểm tra QuickTime/AVFoundation: `spike/ffmpeg/tmp/check-playable <file.mp4>` (biên dịch từ `check-avfoundation-playable.swift` bằng `swiftc -O`; in `playable=` và `decodable_frame`).

## 1. Build (bước 1)
| Mục | Giá trị |
|---|---|
| Lệnh | `bash spike/ffmpeg/build.sh` (tải, sha256, giải nén, configure, `make -j$(sysctl -n hw.ncpu)`, install) |
| Nguồn | `https://ffmpeg.org/releases/ffmpeg-9.0.2.tar.xz` (12.040.788 B) |
| sha256 | `8c3850283eb25fa026482078a04051e0be17347b09ef81a0849bec15a96e002e` (tự tính bằng `shasum -a 256`; ffmpeg.org không có file `.sha256` (404); có `.asc` nhưng chưa verify GPG) |
| Thời gian build | 1 phút 46 giây (`time`: 402,9 s user, 437% cpu), lần build lại cuối; lần đầu 2 phút 05 |
| Kết quả | exit 0, in `BUILD_OK`; `ffmpeg -version` dòng 1 = `ffmpeg version 9.0.2 Copyright (c) 2000-2026 the FFmpeg developers`; `ffprobe` cũng 9.0.2 |
| Cảnh báo | `WARNING: pkg-config not found` (không ảnh hưởng, không có thư viện ngoài); log cấu hình: `License: LGPL version 2.1 or later` (`build.log` dòng 689 lần build đầu) |

Configure line (từ `ffmpeg -version`, lần build cuối):
```
--prefix=/Users/nguyenvanmanh/AI-Workspace/src/OnADate/spike/ffmpeg/out --enable-shared --disable-static --enable-videotoolbox --enable-audiotoolbox --disable-ffplay --disable-doc --disable-network
```

## 2. Gate giấy phép (bước 2): PASS
| Lệnh | Kết quả | PASS/FAIL |
|---|---|---|
| `out/bin/ffmpeg -hide_banner -buildconf \| rg -n 'enable-gpl\|enable-nonfree\|libx26'` | không in gì, rg exit 1 | PASS |
| `out/bin/ffmpeg -hide_banner -encoders \| rg 'libx26'` (trong lệnh gộp) | không có libx264/libx265 | PASS |

## 3. OQ-016 filter màu (bước 3)
Lệnh: `out/bin/ffmpeg -hide_banner -filters | rg -w 'eq|lutyuv|hue|colorlevels|xfade|fade|fps|overlay|amix|afade|volume|adelay|ssim|signalstats'`

| Filter | Có? | Ghi chú |
|---|---|---|
| **eq** | **KHÔNG** | `ffmpeg -h filter=eq` ⇒ `Unknown filter 'eq'.`; `-vf eq=brightness=0.1` ⇒ `No such filter: 'eq'` (exit 8) |
| lutyuv | có (TS) | slice threading + timeline |
| hue | có (T.) | timeline |
| colorlevels | có (TS) | |
| xfade | có (.S) | |
| fade | có (TS) | |
| fps | có | |
| overlay | có (TS) | |
| amix | có | |
| afade | có (T.) | |
| volume | có (T.) | |
| adelay | có (T.) | |
| ssim | có (TS) | |
| signalstats | có (.S) | |

13/14 có; chỉ thiếu `eq`. Đây là **xác minh OQ-016: `eq` bị khoá GPL**. Bằng chứng nguồn, `spike/ffmpeg/src/ffmpeg-9.0.2/configure` dòng 4187: `eq_filter_deps="gpl"` (cũng `histeq_filter_deps="gpl"` dòng 4201). `hue`, `lutyuv`, `overlay`, `xfade`... không có dòng `*_filter_deps` yêu cầu gpl.

**Quyết định theo quy tắc: không có `eq` ⇒ dùng `lutyuv` (Y) + `hue=s=` (saturation).**

Công thức (8-bit yuv420p; B = brightness -1…1, C = contrast 0…2, S = saturation 0…3; tương đương công thức `eq`: `v' = C*(v-0.5)+0.5+B` trên giá trị chuẩn hoá 0…1, nhưng chuẩn hoá theo byte 8-bit):
```
Y' = clip( C*(Y-128) + 128 + 255*B , 16 , 235 )     # lutyuv, chỉ plane Y; U,V giữ nguyên
U' = clip( 128 + S*(U-128) , 0 , 255 )              # hue=s=S (cùng cho V)
V' = clip( 128 + S*(V-128) , 0 , 255 )
```
Filter đầy đủ (đặt sau `format=yuv420p`):
```
lutyuv=y='clip((val-128)*C+128+255*B,minval,maxval)',hue=s=S
# ví dụ B=0.1 C=1.3 S=1.7:
lutyuv=y='clip((val-128)*1.3+128+25.5,minval,maxval)',hue=s=1.7
```
- Dấu nháy đơn bắt buộc quanh biểu thức (có dấu phẩy). `clip` trong lutyuv phải có **3 đối số** `clip(x,minval,maxval)`; dạng 1 đối số `clip(x)` lỗi "Error when parsing the expression". Biểu thức không bọc `clip` cũng chạy (lut tự kẹp).
- `hue` kẹp U/V theo 0…255 (không phải 16…240). Shader preview phải kẹp tương tự, hoặc chấp nhận lệch nhỏ ở vùng bão hoà cao.
- Mặc định (B=0, C=1, S=1) là đồng nhất (sai số 0).
- Kiểm số: `python3 -I spike/ffmpeg/check-color-formula.py` so từng byte một khung `testsrc2` 640x360 với công thức Python, 10 tổ hợp (B -0.5…0.1, C 0.5…2.0, S 0…3). Kết quả: `WORST 1` (tối đa lệch 1 LSB do làm tròn), exit 0. PASS.
- Lưu ý cho P12 (shader): công thức áp trên **Y của YCbCr** (BT.601/709 limited), không phải trên từng kênh RGB. Shader phải đổi RGB→YCbCr (đúng ma trận của clip), áp công thức, đổi ngược, nếu muốn khớp SSIM. Nếu làm trong RGB, màu sẽ lệch (brightness/contrast RGB làm đổi bão hoà).
- `hue` không hỗ trợ `format` khác yuv; luôn `format=yuv420p` trước.

## 4. OQ-013 chất lượng h264_videotoolbox (bước 4)
Lệnh tái lập: `bash spike/ffmpeg/bench-oq013.sh [src] [chiều_cao_scale]` (biến `QS="..."`, `BS="..."` chọn mức). Encode `-an -vf format=yuv420p -c:v h264_videotoolbox`; đo `ffprobe -show_entries format=bit_rate`; thời gian bằng python `time.time()`.

`ffmpeg -h encoder=h264_videotoolbox` xác nhận: `-allow_sw`, `-realtime`, `-require_sw`, `-constant_bit_rate`, `-spatial_aq`, `-profile`, `-level`, `-coder`, `-max_ref_frames`... Pixel format `videotoolbox_vld nv12 yuv420p`. **`-q:v` và `-b:v` là option chung của codec** nên không có trong danh sách, nhưng hoạt động. Nguồn `libavcodec/videotoolboxenc.c` dòng 1245-1253: `-q:v N` ⇒ `kVTCompressionPropertyKey_Quality = N/100` (qua `FF_QP2LAMBDA*100`); dòng 1132: `vtenc_qscale_enabled()` = `!TARGET_OS_IPHONE && TARGET_CPU_ARM64`, tức **chỉ arm64**; Intel Mac báo `-q:v qscale not available for encoder. Use -b:v bitrate instead.`

Clip 1080p30 60 s `src60.mov` (nội dung nhiễu nặng, bitrate cao hơn thực tế):
| Chế độ | Bitrate (kbps) | Thời gian encode | SSIM so với nguồn |
|---|---|---|---|
| `-q:v 30` | 1608 | 8,75 s | 0,9648 |
| `-q:v 45` | 2667 | 8,70 s | 0,9704 |
| `-q:v 60` | 6123 | 8,79 s | 0,9751 |
| `-q:v 65` | 9332 | 8,72 s | n/a |
| `-q:v 70` | 19669 | 8,74 s | n/a |
| `-q:v 75` | 26303 | 8,79 s | 0,9839 |
| `-q:v 90` | 88603 | 14,61 s | n/a |
| `-b:v 6M` | 6029 | 8,69 s | 0,9749 |
| `-b:v 10M` | 10045 | 8,70 s | 0,9768 |
| `-b:v 16M` | 16036 | 8,73 s | 0,9792 |

Cùng 1080p30 nhưng nội dung sạch (testsrc2, không nhiễu): q45 2379 · q60 4667 · q65 5605 · q70 7273 · q75 8488 kbps; `-b:v` 6M/10M/16M ra 6009/9668/15201 kbps.
720p (scale từ nguồn nhiễu): q30 702 · q45 1166 · q55 2368 · q60 3492 · q65 5339 · q70 10342 · q75 16556; `-b:v` 2M/4M/6M ra 2012/4019/6029 kbps; encode 4,5 s/60 s. Sạch: q45 1182 · q60 2632 · q70 4438.
Vertical 1080x1920 (nhiễu): q30 2241 · q45 4096 · q55 9944 · q60 16654 · q65 22839 · q70 34420 · q75 42514; `-b:v` 6M/10M/16M ra 6018/10058/16065.
Tốc độ: encode 60 s 1080p ≈ 8,7 s (0,145× thời lượng); có thể bị giới hạn bởi giải mã ProRes nguồn.

Phát được: `tmp/check-playable` (AVFoundation, engine của QuickTime): 8 file `playable=true decodable_frame@30s=true dur=60.0` (q30/45/60/75/90 và b6M/10M/16M).

**Quy tắc áp dụng: `-q:v` tăng đơn điệu (mọi chuỗi trên đều tăng, 3 độ phân giải, 2 loại nội dung) và QuickTime (AVFoundation) phát được ⇒ MAP THEO q.**

`QUALITY_MAP` (đề xuất; q:v không phụ thuộc độ phân giải vì bitrate tự co theo số điểm ảnh):
| Preset | Thanh chất lượng | 1080p | 720p | vertical1080 | Dải bitrate quan sát (1080p, sạch..nhiễu) | `-b:v` dự phòng (Intel/không hỗ trợ q) |
|---|---|---|---|---|---|---|
| Thấp | 1 | `-q:v 45` | `-q:v 45` | `-q:v 45` | 2,4..2,7 Mbps | 1080p 4M · 720p 2M · vertical1080 4M |
| Vừa (mặc định) | 2 | `-q:v 60` | `-q:v 60` | `-q:v 60` | 4,7..6,1 Mbps | 1080p 8M · 720p 4M · vertical1080 8M |
| Cao | 3 | `-q:v 70` | `-q:v 70` | `-q:v 70` | 7,3..19,7 Mbps | 1080p 16M · 720p 8M · vertical1080 16M |
Bảng `-b:v` dự phòng lấy theo khuyến nghị OQ-013 (6/10/16 Mbps cho 1080p) và hạ cho 720p; chưa đo chất lượng của các giá trị 4M/8M, chỉ đo 6M/10M/16M và 2M/4M/6M.

**Caveat quan trọng**: nội dung test là tổng hợp. Bitrate tuyệt đối của `-q:v` phụ thuộc mạnh vào nội dung (q70 1080p: 7,3 Mbps sạch vs 19,7 Mbps nhiễu; vertical nhiễu q60 đã tới 16,7 Mbps). Thứ tự đơn điệu thì tin cậy; con số Mbps thì không. **Phải chạy lại `bench-oq013.sh` trên clip điện thoại thật** (bước 6 của P00) và chỉnh q Cao nếu vượt 16 Mbps trên 1080p. Không đo: `-maxrate` kèm `-q:v`, `hevc` export.

## 5. `-/filter_complex` (bước 5)
Graph test (`tmp/graph.txt`, nhiều dòng, 3 input lavfi: xfade + volume + afade). Lệnh chung: `ffmpeg -f lavfi -i testsrc2=d=3 -f lavfi -i smptebars=d=3 -f lavfi -i sine=d=3 <opt> -map '[v]' -map '[aout]' -c:v h264_videotoolbox -c:a aac out.mp4`

| Biến thể | Kết quả | PASS/FAIL |
|---|---|---|
| `-/filter_complex tmp/graph.txt` | exit 0, h264 640x360 + aac, duration 4,0 s (đúng: offset 1 + 3 s) | **PASS** |
| `-/filter_complex "tmp/dir with space/g.txt"` (đường dẫn có dấu cách, tương đối) | exit 0 | PASS |
| `-filter_complex "$(cat graph.txt)"` (inline) | exit 0 | PASS |
| `-filter_complex_script tmp/graph.txt` | `Unrecognized option 'filter_complex_script'.` exit 8 | **FAIL: option cũ đã bị gỡ ở 9.0.2** |
| `-/filter_complex tmp/nope.txt` (file thiếu) | `Error opening file ... Error parsing global options: Invalid argument`, exit 234 | lỗi rõ ràng, đúng kỳ vọng |

**Cú pháp dùng cho export: `-/filter_complex <đường_dẫn_file>`** (file là graph thuần, nhiều dòng được; mỗi chuỗi kết thúc bằng `;`). Tiền tố `-/` hoạt động cho option tổng quát khác ("đọc giá trị option từ file"). Đường dẫn có dấu cách không cần nháy thêm khi spawn mảng args (không qua shell). Exit code lỗi file thiếu = 234 (khác 8 của lỗi graph) nếu P08 cần phân loại lỗi.

## 6. Bonus
| Kiểm tra | Kết quả |
|---|---|
| `ffmpeg -encoders \| rg 'videotoolbox\|aac\|prores'` | có `h264_videotoolbox`, `hevc_videotoolbox`, `prores_videotoolbox`, `prores_ks`, `aac`, `aac_at` |
| HEVC: `ffmpeg -f lavfi -i testsrc2=size=1280x720:d=2 -f lavfi -i sine=d=2 -c:v hevc_videotoolbox -tag:v hvc1 -c:a aac hevc.mp4` | exit 0; `hevc,hvc1` + `aac,mp4a`; AVFoundation `playable=true` (PASS) |
| `libx264`/`libx265` | không có (đúng ý) ⇒ clip HEVC test dùng `hevc_videotoolbox`; ProRes nguồn dùng `prores_ks` |

## 7. Kiểm chứng cuối (chạy sau mọi chỉnh sửa)
```
$ spike/ffmpeg/out/bin/ffmpeg -version | head -1
ffmpeg version 9.0.2 Copyright (c) 2000-2026 the FFmpeg developers
$ spike/ffmpeg/out/bin/ffmpeg -hide_banner -buildconf | rg -n 'enable-gpl|enable-nonfree|libx26'   # rg exit=1
$ git -C /Users/nguyenvanmanh/AI-Workspace/src/OnADate status --short
 M PROJECT_STATUS.md, database/{DATABASE_DESIGN,ERD,INDEX_STRATEGY,MIGRATION_PLAN}.md, docs/{API_CONTRACT,ARCHITECTURE_DECISIONS,SYSTEM_ARCHITECTURE,TECHNICAL_DESIGN}.md, requirements/{ACCEPTANCE_CRITERIA,BRD,FRD,OPEN_QUESTIONS,USER_STORIES}.md   (đã sửa từ trước)
?? plans/
?? spike/
```
Dung lượng ignored: `src/` 285 MB, `tmp/` 353 MB (src60.mov 369 MB là file lớn nhất; xoá được), `out/` 23 MB.

## Rulings
- Ruling: bỏ `--extra-ldexeflags` rpath, giữ configure line đúng nguyên spec · because install_name dylib đã tuyệt đối, binary chạy với `env -i`; P02 sẽ lấy configure line này làm chuẩn · cost if wrong: không có ở local; P13 phải tự sửa install_name khi đóng gói.
- Ruling: chọn pivot 128 và `255*B` (khớp `eq` trên byte), kẹp Y trong `minval..maxval` (16..235 với limited range) thay vì 0..255 như `eq` · because `clip(x,minval,maxval)` là dạng lutyuv chấp nhận, đầu ra hợp lệ BT.709 limited · cost if wrong: preview shader và golden SSIM lệch nhẹ ở vùng đen/trắng cháy.
- Ruling: QUALITY_MAP dùng cùng q cho 3 preset độ phân giải · because bitrate co theo số điểm ảnh, đo 3 độ phân giải đều đơn điệu · cost if wrong: vertical1080 có thể ra file lớn hơn mong đợi trên nội dung nhiễu.
- Ruling: nguồn test là ProRes (prores_ks) do build LGPL không có x264 và FFV1 với nhiễu quá lớn · because encode chỉ đo bởi videotoolbox, nguồn không ảnh hưởng thuật toán · cost if wrong: nguồn nhiễu làm bitrate cao hơn thực tế.
- Ruling: không verify GPG `.asc` (không có `gpg` kiểm tra, chỉ sha256 tự tính) · because spike vứt bỏ, nguồn là ffmpeg.org HTTPS · cost if wrong: thấp (không đóng gói bản spike).

## Việc wave 2/3 cần biết
- Dùng `-/filter_complex file`, không dùng `-filter_complex_script`.
- Không dùng `eq` ở bất kỳ graph nào; dùng `lutyuv` + `hue` theo công thức mục 3.
- Xuất bản chất lượng: `-q:v` chỉ arm64; Intel phải đi nhánh `-b:v`.
- Tất cả lệnh dùng `/Users/.../spike/ffmpeg/out/bin/ffmpeg` đường dẫn tuyệt đối (PATH không có ffmpeg).
- VideoToolbox thật chạy trên M2 này (cả h264 và hevc); runner `macos-15` (máy ảo) chưa kiểm (bước 18).
- Chạy `bench-oq013.sh` lại trên clip thật khi có.

## Câu hỏi chưa giải
1. Chọn `-q:v 45/60/70` làm 3 mức Thấp/Vừa/Cao, hay chọn mức Cao thấp hơn (65) để bitrate 1080p không vượt 16 Mbps trên nội dung nhiễu?
   - Khuyến nghị: giữ 45/60/70 cho đến khi đo trên clip điện thoại thật (P00 bước 6); nếu 1080p mức Cao vượt 16 Mbps thì hạ xuống 65 (q65 nhiễu = 9,3 Mbps).
   - Hệ quả nếu chọn sai: mức Cao ra file quá lớn để tải lên (>20 Mbps), hoặc thanh chất lượng gần như không đổi giữa Vừa và Cao.
   - Độ tin cậy: trung bình-thấp (số Mbps phụ thuộc nội dung tổng hợp, thứ tự thì chắc).
2. Có hỗ trợ Mac Intel không? `-q:v` chỉ chạy trên arm64, Intel phải dùng `-b:v` dự phòng.
   - Khuyến nghị: chỉ Apple Silicon cho MVP (plan chuẩn M1); giữ nhánh `-b:v` làm lưới an toàn nhỏ (một `if` theo `process.arch`).
   - Hệ quả nếu chọn sai: nếu có người dùng Intel mà không có nhánh dự phòng, export lỗi `-q:v qscale not available`.
   - Độ tin cậy: cao về nguồn (dòng 1132, 1245 `videotoolboxenc.c`), thấp về nhu cầu thật.
3. Có chấp nhận lệch nhẹ giữa shader preview (RGB hoặc YCbCr) và `lutyuv` + `hue` khi bão hoà cao (U/V kẹp 0..255 chứ không 16..240)?
   - Khuyến nghị: shader làm trong YCbCr đúng công thức mục 3, kẹp như bảng; thêm vào golden test SSIM (P00 E3) một ca B=0.1 C=1.3 S=1.7.
   - Hệ quả nếu chọn sai: chỉnh màu preview và export khác nhau, SSIM < 0,95 ở clip có màu rực.
   - Độ tin cậy: trung bình (công thức khớp 1 LSB trên khung tổng hợp; chưa so với shader thật).
4. SHA256 tarball chưa đối chiếu nguồn thứ hai (không có `.sha256` công bố); có cần verify GPG `.asc` cho bản spike?
   - Khuyến nghị: không cần với spike; P02 (build thật) phải verify GPG hoặc ghim sha256 từ nguồn đáng tin.
   - Hệ quả nếu chọn sai: rủi ro chuỗi cung ứng nếu bản này đi vào sản phẩm (spike không phát hành).
   - Độ tin cậy: cao.
