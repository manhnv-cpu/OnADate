```yaml
role: researcher
lens: version-sensitive (video-editing engine facts; no stack recommendation)
research_trigger: T-002 — brainstormer cần dữ kiện có nguồn để so sánh stack desktop video editor (greenfield), ngày kiểm 2026-11-11
claims:
  - claim: FFmpeg stable mới nhất trên ffmpeg.org/download là 9.0.2 (2026-09-18); nhánh 8.1 có 8.1.3 (2026-09-21).
    evidence: https://ffmpeg.org/download.html (đọc 2026-11-11)
    confidence: medium   # qua WebFetch tóm tắt, chưa đối chiếu tag git
  - claim: libx264 và libx265 nằm trong danh sách thư viện GPLv2; kết hợp với FFmpeg bắt buộc --enable-gpl, binary thành GPL v2+.
    evidence: https://raw.githubusercontent.com/FFmpeg/FFmpeg/n9.0.2/LICENSE.md (tag n9.0.2)
    confidence: high
  - claim: h264_videotoolbox / hevc_videotoolbox là encoder native của FFmpeg 9.0.2, deps chỉ "pthreads", file nguồn header LGPL 2.1+, không cần --enable-gpl; VideoToolbox autodetect.
    evidence: https://raw.githubusercontent.com/FFmpeg/FFmpeg/n9.0.2/configure (dòng 369, 3810-3811) + libavcodec/videotoolboxenc.c header (tag n9.0.2)
    confidence: high
  - claim: xfade xuất hiện từ FFmpeg 4.3; bản 9.0.2 có 59 giá trị transition (kể cả custom); yêu cầu 2 input cùng CFR, resolution, pix_fmt, frame rate, timebase.
    evidence: https://raw.githubusercontent.com/FFmpeg/FFmpeg/n9.0.2/Changelog (dòng 602-634) + doc/filters.texi (section xfade)
    confidence: high
  - claim: Electron stable (npm latest) là 45.3.0 (2026-11-10, Chromium 156.0.8078.96); Tauri 2.x stable là crate tauri 2.12.5 (GitHub release 2026-10-21), @tauri-apps/cli 2.12.4; Tauri 3.0.0-alpha.6 (2026-11-06) chỉ là alpha.
    evidence: npm registry (npm view electron) + https://github.com/electron/electron releases v45.3.0 + https://github.com/tauri-apps/tauri releases (gh api, 2026-11-11)
    confidence: high
constraints:
  - "Muốn app đóng-nguồn dùng FFmpeg: build KHÔNG --enable-gpl, KHÔNG --enable-nonfree (=> không libx264/libx265), link động, phát hành nguồn FFmpeg + dòng configure, ghi attribution."
  - "ffmpeg-static (npm) license GPL-3.0-or-later và bundle FFmpeg 6.1.1 (không phải 9.x)."
  - "MLT: các module Qt6, normalize, openfx, plusgpl, resample, LADSPA/LV2/VST2 đều gắn nhãn GPL và mặc định BẬT trong CMake; build LGPL-only phải tắt GPL/GPL3."
  - "macOS phát hành ngoài App Store cần Developer ID + notarization; cần Apple Developer Program (99 USD/năm theo doc Tauri); tài khoản free không notarize được."
  - "WebCodecs đầy đủ trên Safari chỉ từ 26.0; Safari 16.4-18.x chỉ 'video-only' (partial) => Tauri trên macOS dùng WKWebView theo OS."
options: []   # không được yêu cầu; không khuyến nghị stack
risks:
  - "Nếu dùng binary FFmpeg bên thứ ba (evermeet.cx, gyan.dev, johnvansickle, ffmpeg-static) mà đó là build GPL (libx264) thì app đóng-nguồn vi phạm GPL. Chưa xác minh cấu hình configure của các binary này."
  - "Patent H.264/AAC: ffmpeg.org không đưa kết luận pháp lý; cần tư vấn luật sư trước khi bán thương mại."
  - "Thay đổi theo phiên bản: drawtext ở 9.0.2 cần libfreetype + libharfbuzz (configure: drawtext_filter_deps); bản cũ có thể khác (chưa kiểm)."
unknowns: [xem mục 'Câu hỏi còn mở' cuối file]
```

## Questions
1. FFmpeg license: LGPL vs GPL, thành phần ép GPL, nghĩa vụ khi đóng-nguồn, patent H.264/AAC, VideoToolbox có LGPL-safe không · đủ khi: số phiên bản, trích file license/configure.
2. Cách bundle FFmpeg (sidecar, ffmpeg-static, Tauri sidecar, ffmpeg-next) + ký/notarize macOS · đủ khi: version hiện tại + doc chính thức.
3. Preview timeline: HTML5 video + WebCodecs, MLT, GES, và cách Shotcut/Kdenlive/OpenShot/Olive làm preview · đủ khi: version + license + một dòng cơ chế có nguồn.
4. Phụ đề: SRT/ASS, burn-in `subtitles`/`ass`, drawtext, font.
5. xfade / acrossfade / filter_complex: version, danh sách, giới hạn.
6. Electron vs Tauri: bản stable, kích thước điển hình.

## Findings

### Q1 FFmpeg licensing (FFmpeg 9.0.2, tag n9.0.2)
- Answer: Mặc định FFmpeg là LGPL v2.1+. Truyền `--enable-gpl` thì chuyển thành GPL v2+. Các thư viện GPLv2 ép `--enable-gpl` gồm: avisynth, frei0r, libcdio, libdavs2, librubberband, libvidstab, **libx264, libx265**, libxavs, libxavs2, libxvid. `--enable-nonfree` dành cho thư viện không tương thích GPL/LGPL (Fraunhofer FDK AAC, OpenSSL); binary thu được "unredistributable". libass/libfreetype/libharfbuzz không nằm trong danh sách GPL đó (tôi chỉ xác nhận "không có trong danh sách"; license riêng của chúng CHƯA XÁC MINH).
- Nghĩa vụ LGPL để đóng-nguồn (checklist chính thức): build không `--enable-gpl`/`--enable-nonfree`; "Use dynamic linking (on windows, this means linking to dlls)"; phát hành nguồn FFmpeg (đặt cùng webserver với binary), kèm file text mô tả cách build (dòng configure); ghi FFmpeg/LGPLv2.1 ở trang tải + about box + EULA; EULA không cấm reverse engineering; không đổi tên DLL kiểu che giấu (thêm prefix/suffix thì được).
- Sidecar (chạy `ffmpeg` như tiến trình riêng): cách đọc của tôi (không phải trích nguồn) là vẫn phát hành binary FFmpeg LGPL nên vẫn phải tuân thủ checklist trên cho binary đó; ranh giới tiến trình giúp app không bị "liên kết" với FFmpeg. Cần luật sư xác nhận.
- Patent: "We do not know, we are not lawyers"; dùng cá nhân phi thương mại ít rủi ro; sản phẩm thương mại: "You might have a problem here", chủ patent có thể đòi phí, MPEG LA được mô tả là chủ động thu phí. Trang không nêu riêng H.264/AAC. Chi tiết patent pool H.264/AAC hiện hành: CHƯA XÁC MINH.
- VideoToolbox: `allcodecs.c` có `ff_h264_videotoolbox_encoder`, `ff_hevc_videotoolbox_encoder`, `ff_prores_videotoolbox_encoder`; `configure`: `h264_videotoolbox_encoder_deps="pthreads"`, `--disable-videotoolbox ... [autodetect]`. Header `videotoolboxenc.c`: "FFmpeg is free software; you can redistribute it ... GNU Lesser General Public License ... version 2.1". => không kéo GPL. Encoder AAC native của FFmpeg: không có trong danh sách GPL/nonfree ở trên (tôi không kiểm file nguồn aac encoder riêng). Encoder phần cứng Windows/Linux (nvenc/qsv/amf/vaapi/mf): license/khả dụng CHƯA XÁC MINH.
- Evidence: "If those parts get used the GPL applies to all of FFmpeg." · https://ffmpeg.org/legal.html · trang không ghi ngày · tier official. "The following libraries are under GPL version 2: ... libx264 - libx265 ... passing `--enable-gpl` to configure." · https://raw.githubusercontent.com/FFmpeg/FFmpeg/n9.0.2/LICENSE.md · n9.0.2 · tier source.
- Applies to: 9.0.2 (download page, 2026-09-18). Download page cũng liệt kê 8.1.3 (2026-09-21).
- Confidence: high (license/configure đọc từ source), medium (patent/legal: trang không khẳng định).
- Ghi chú: trang download chỉ liệt kê nhà cung cấp build (macOS: evermeet.cx; Windows: gyan.dev, BtbN); trang KHÔNG nói build đó GPL hay LGPL. => CHƯA XÁC MINH cấu hình của các build đó.

### Q2 Bundle FFmpeg + ký/notarize
- Answer (từng lựa chọn):
  - **Sidecar qua child_process** (Electron/Node): chỉ là spawn binary; doc Electron/Node không đọc trong phiên này. Không có số phiên bản riêng.
  - **ffmpeg-static (npm) 5.3.0**: license package `GPL-3.0-or-later` (npm registry); README: "The ffmpeg version currently used is `6.1.1`"; release b6.1.1 ngày 2025-11-14 (cũ hơn FFmpeg 9.0.2 hai major); tải binary lúc install từ gyan.dev (Win x64), sudo-nautilus (Win x86), johnvansickle.com (Linux), evermeet.cx + osxexperts.net (macOS x64 và arm64). README không nói binary có libx264 hay không => CHƯA XÁC MINH; nhưng package license GPL-3.0 là cờ đỏ cho app đóng-nguồn.
  - **Tauri sidecar** (doc "Last updated: Jun 15, 2026"): khai `bundle.externalBin` trong `tauri.conf.json`; "a binary with the same name and a `-$TARGET_TRIPLE` suffix must exist on the specified path"; triple lấy bằng `rustc --print host-tuple`; Rust: `shell().sidecar()` (cần `tauri_plugin_shell::ShellExt`), JS: `Command.sidecar()` cần quyền `shell:allow-execute`/`allow-spawn` trong `capabilities/default.json`. Ví dụ tên: `src-tauri/binaries/my-sidecar-aarch64-apple-darwin`. Trang không nói gì về code signing.
  - **Native binding**: crate `ffmpeg-next` 9.0.0 (crates.io, cập nhật 2026-08-05), `ffmpeg-sys-next` 9.0.1 (2026-10-09). License crate và chế độ link (static/dynamic) CHƯA XÁC MINH. Số 9.x khớp FFmpeg 9.0 (suy luận của tôi từ đánh số, chưa kiểm README crate).
  - Khác: `fluent-ffmpeg` 2.1.3 (MIT), `@ffmpeg/ffmpeg` 0.12.15 (MIT, ffmpeg.wasm) — chỉ ghi số phiên bản npm; license của core wasm và tình trạng bảo trì CHƯA XÁC MINH. `tauri-plugin-shell` 2.6.0 (crates.io, 2026-10-28).
- Ký/notarize macOS: Tauri doc (updated May 17, 2026): "Notarization is required when using a _Developer ID Application_ certificate"; `Developer ID Application` "to ship apps outside the App Store"; chỉ `Account Holder` tạo được cert đó; tài khoản Apple Developer trả phí 99 USD/năm; free "you will not be able to notarize". Electron doc: ký code rồi notarize; cần Apple Developer Program ("requires an annual fee"), cần Xcode trên macOS; Forge dùng @electron/packager, @electron/osx-sign, @electron/notarize. Cả hai trang KHÔNG nói về ký binary lồng nhau (sidecar/FFmpeg). Trang Apple "Notarizing macOS software before distribution" tải được nhưng chỉ trả về tiêu đề => quy tắc hardened runtime / ký từng helper binary theo thứ tự trong-ra-ngoài: CHƯA XÁC MINH ở nguồn chính (kiến thức nền, không dùng làm bằng chứng).
- Evidence: "The ffmpeg version currently used is `6.1.1`." · https://github.com/eugeneware/ffmpeg-static · tag b6.1.1 · tier source. "Notarization is required when using a _Developer ID Application_ certificate." · https://v2.tauri.app/distribute/sign/macos/ · 2026-05-17 · official.
- Confidence: high (phiên bản/license package), medium (Tauri doc), low (nested-binary signing: chưa có nguồn).

### Q3 Preview/playback
- WebCodecs: MDN: "The WebCodecs API also introduces the `VideoDecoder` and `VideoEncoder` interfaces ... `VideoFrame`"; "This feature is available in Dedicated Web Workers." (trang không có bảng tương thích). caniuse data (Fyrd/caniuse, features-json/webcodecs.json): Chrome 94+, Edge 94+, Opera 80+, Firefox 130+, Safari 26.0+ hỗ trợ đầy đủ; Safari 16.4-18.x 'a' = "Video-only support". Ngày dữ liệu caniuse không rõ.
- Electron 45.3.0 dùng Chromium 156.0.8078.96 (đọc từ `DEPS` tag v45.3.0) => trên mốc 94. Tauri: macOS dùng WKWebView theo OS (doc webview-versions, 2026-05-17: "updated with OS updates") => WebCodecs đầy đủ chỉ khi macOS có Safari/WebKit 26+ (suy luận của tôi kết hợp caniuse, chưa test); Windows = WebView2 (Chromium) tự cập nhật; Linux = WebKitGTK, WebCodecs CHƯA XÁC MINH. Electron có hỗ trợ H.264 encode/decode trong WebCodecs hay không (codec proprietary trong libffmpeg của Electron): CHƯA XÁC MINH. (Electron release có asset `ffmpeg-v45.3.0-darwin-arm64.zip` 611,669 B — chỉ cho biết tồn tại libffmpeg riêng, không nói codec.)
- MLT: v7.42.0 (2026-10-03). README: "MLT is a LGPL multimedia framework designed for video editing." COPYING = LGPL 2.1; repo cũng có file GPL (v2). CMake: `option(GPL "Enable GPLv2 components" ON)`, `GPL3 ... ON`, module Qt6/normalize/openfx/plusgpl/resample nhãn "(GPL)" đều ON mặc định => bản LGPL-thuần phải tắt các option này.
- Shotcut v26.9.27 (2026-09-28): GPLv3; README: dùng MLT, Qt 6 (6.4 minimum), FFmpeg. Cây source có `src/widgets/{openglvideowidget,metalvideowidget,d3dvideowidget,directshowvideowidget}` và `mltcontroller.cpp` (quản lý MLT consumer) => cơ chế (paraphrase của tôi): MLT consumer đẩy frame vào widget video theo nền tảng; chi tiết pipeline CHƯA XÁC MINH.
- Kdenlive: tag mới nhất `v26.08.3` (GitHub mirror KDE/kdenlive, không có "release"; ngày chưa lấy), license GPL-3.0 theo GitHub API. Việc Kdenlive dựng trên MLT: CHƯA XÁC MINH ở nguồn chính trong phiên này (chỉ có kiến thức nền). Cơ chế preview CHƯA XÁC MINH.
- OpenShot: openshot-qt v4.1.1, libopenshot v1.1.1 (cùng ngày 2026-11-02). libopenshot SPDX `LGPL-3.0-or-later`; README: "Qt Video Player Included (Ability to display video on any QWidget)", "All FFmpeg Formats and Codecs Supported". Số v1.1.1 của libopenshot khác kiểu đánh số cũ (0.x) — đọc đúng theo GitHub API, chưa đối chiếu changelog.
- Olive: README: "alpha software and is considered highly unstable"; binary 0.1.0 alpha và 0.2.0 nightly; commit cuối 2024-12-05; không có GitHub release "latest"; GPL-3.0 theo GitHub API. Preview CHƯA XÁC MINH.
- GStreamer Editing Services (GES): thuộc monorepo gstreamer; tag mới nhất `1.28.9` (2026-11-06; GES cùng số phiên bản GStreamer: suy luận của tôi); COPYING = LGPL 2.1. Trang chính thức GES tải được nhưng không có nội dung đọc được; README GES trả 404 => mô tả/cơ chế CHƯA XÁC MINH.
- Evidence: MLT README + CMakeLists.txt tại tag v7.42.0 · https://raw.githubusercontent.com/mltframework/mlt/v7.42.0/CMakeLists.txt · tier source. Shotcut README tag v26.9.27 · https://raw.githubusercontent.com/mltframework/shotcut/v26.9.27/README.md · source. caniuse · https://raw.githubusercontent.com/Fyrd/caniuse/main/features-json/webcodecs.json · community-data.
- Confidence: high (phiên bản/license MLT, Shotcut, Electron Chromium), medium (WebCodecs), low (cơ chế preview của Kdenlive/Olive/GES).

### Q4 Phụ đề, text, font (FFmpeg 9.0.2 doc + configure)
- `subtitles`: "Draw subtitles on top of input video using the libass library." Cần `--enable-libass` ("libass >= 0.11.0" trong configure) + libavcodec/libavformat để chuyển file phụ đề sang ASS (nên nhận SRT, ASS, v.v. qua demuxer; danh sách định dạng chính xác CHƯA XÁC MINH). Tùy chọn: `filename`, `original_size`, `fontsdir` ("fonts ... used in addition to whatever the font provider uses"), `alpha`, v.v.
- `ass`: giống `subtitles` nhưng không cần libavcodec/libavformat, chỉ nhận file ASS; có tùy chọn `shaping`.
- `drawtext`: dùng libfreetype; "you need to configure FFmpeg with `--enable-libfreetype` and `--enable-libharfbuzz`"; `font` option + font fallback cần `--enable-libfontconfig`; `text_shaping` cần `--enable-libfribidi`. `configure` n9.0.2: `drawtext_filter_deps="libfreetype libharfbuzz"`. Ví dụ doc: `drawtext="fontfile=/usr/share/fonts/truetype/freefont/FreeSerif.ttf: text='Test Text'"`. Mặc định cũ (trước 9.x) cần harfbuzz hay không: CHƯA XÁC MINH.
- Hệ quả (nhận định của tôi từ doc): build FFmpeg phải bật libass/freetype/harfbuzz (+fribidi/fontconfig nếu cần shape RTL/font hệ thống); binary tải sẵn có thể thiếu — phải kiểm `ffmpeg -filters`. Font nhúng nên đóng gói kèm app và trỏ `fontsdir`/`fontfile`.
- Evidence: https://raw.githubusercontent.com/FFmpeg/FFmpeg/n9.0.2/doc/filters.texi (sections subtitles/ass/drawtext) · tier source (doc đi kèm source).
- Confidence: high.

### Q5 Transitions/effects
- `xfade`: Changelog liệt kê "xfade video filter" dưới "version 4.3:" (không ghi ngày trong file). Doc 9.0.2: "Both inputs must be constant frame-rate and have the same resolution, pixel format, frame rate and timebase." Tùy chọn: `transition`, `duration`, `offset`, `expr`.
- Giá trị `transition` ở 9.0.2 (59 mục): custom, fade, wipeleft, wiperight, wipeup, wipedown, slideleft, slideright, slideup, slidedown, circlecrop, rectcrop, distance, fadeblack, fadewhite, radial, smoothleft, smoothright, smoothup, smoothdown, circleopen, circleclose, vertopen, vertclose, horzopen, horzclose, dissolve, pixelize, diagtl, diagtr, diagbl, diagbr, hlslice, hrslice, vuslice, vdslice, hblur, fadegrays, wipetl, wipetr, wipebl, wipebr, squeezeh, squeezev, zoomin, fadefast, fadeslow, hlwind, hrwind, vuwind, vdwind, coverleft, coverright, coverup, coverdown, revealleft, revealright, revealup, revealdown. Biến thể GPU: `xfade_opencl` (4.3), `xfade_vulkan` (6.1).
- `acrossfade`: doc 9.0.2: "Apply cross fade from one input audio stream to another input audio stream." Tùy chọn `inputs`/`n` (mặc định 2; nhiều input thì nối tiếp "similar to the concat filter"), `nb_samples`/`ns` (mặc định 44100), `duration`/`d`, `overlap`/`o` (mặc định bật), `curve1`... Phiên bản giới thiệu CHƯA XÁC MINH (không có trong Changelog 9.0.2 đã đọc).
- `filter_complex` multi-clip: doc xfade ngụ ý mọi clip phải chuẩn hóa về cùng size/pix_fmt/fps/timebase trước khi xfade (nhận định của tôi). Có filter `fps` (doc có section "fps") và `framerate`. Công thức offset nhiều clip và giới hạn hiệu năng (số input lớn, bộ nhớ, tốc độ CPU): CHƯA XÁC MINH, không có nguồn trong phiên này.
- Evidence: "Both inputs must be constant frame-rate and have the same resolution, pixel format, frame rate and timebase." · https://raw.githubusercontent.com/FFmpeg/FFmpeg/n9.0.2/doc/filters.texi · n9.0.2 · source.
- Confidence: high (xfade/acrossfade doc), low (hiệu năng).

### Q6 Electron vs Tauri (kiểm 2026-11-11)
- Electron: npm `latest` = **45.3.0** (phát hành 2026-11-10, MIT); `alpha` = 46.0.0-alpha.9; `beta` tag npm = 45.0.0-beta.7 (đã cũ); các nhánh còn bản vá gần đây: 44.11.1 (2026-11-11), 43.8.8 (2026-11-10). Chromium 156.0.8078.96. Chính sách "supported versions" CHƯA XÁC MINH. Kích thước asset chính thức v45.3.0 (zip runtime, chưa gồm app): darwin-arm64 121,100,277 B; linux-x64 123,825,417 B; win32-x64 158,018,881 B. Kích thước bản cài (.dmg/.exe) của app thực: CHƯA XÁC MINH.
- Tauri: **2.x stable**: crate `tauri` 2.12.5 (GitHub release tag `tauri-v2.12.5`, 2026-10-21; crates.io `updated_at` 2026-11-06 — lệch ngày, có thể do cập nhật metadata/tải lại), `@tauri-apps/cli` và `@tauri-apps/api` 2.12.4. **3.0.0-alpha.6** (2026-11-06) — alpha, không dùng làm stable; tag cho thấy có `tauri-runtime-cef-v3.0.0-alpha.7` (chỉ tên tag; ý nghĩa CHƯA XÁC MINH). Kích thước: "a minimal Tauri app can be less than 600KB in size" (trang start, 2026-11-05) — con số marketing cho app tối thiểu, không áp dụng cho editor có FFmpeg. Doc size (updated Nov 4, 2025) không đưa con số cụ thể. Kích thước thực app có FFmpeg: CHƯA XÁC MINH (tự đo: cộng kích thước binary FFmpeg vào).
- Webview: Tauri không bundle engine: Windows WebView2 (Chromium, tự cập nhật), macOS WKWebView ("unsupported macOS versions do not receive WebKit updates"), Linux webkit2gtk ("very hard to compile accurate information").
- Evidence: https://v2.tauri.app/start/ (2026-11-05); https://v2.tauri.app/reference/webview-versions/ (2026-05-17); npm registry + gh api releases (2026-11-11).
- Confidence: high (phiên bản), medium (size claims).

## Conflicts between sources
- Tauri 2.12.5: GitHub release 2026-10-21 vs crates.io `updated_at` 2026-11-06. Tôi dùng ngày release GitHub cho ngày phát hành; không ảnh hưởng số phiên bản.
- FFmpeg download page nói "latest stable" 9.0.2 (2026-09-18) nhưng cũng liệt kê 8.1.3 phát hành sau (2026-09-21): hai nhánh song song, không mâu thuẫn; WebFetch tóm tắt trang, nên đối chiếu tag git nếu cần.
- Không có xung đột nào khác.

## Options
Không được yêu cầu.

## Sources
- https://ffmpeg.org/legal.html · fetched 2026-11-11 · FFmpeg legal · official
- https://ffmpeg.org/download.html · fetched 2026-11-11 · FFmpeg download · official
- https://raw.githubusercontent.com/FFmpeg/FFmpeg/n9.0.2/{LICENSE.md, configure, Changelog, doc/filters.texi, doc/encoders.texi, libavcodec/allcodecs.c, libavcodec/videotoolboxenc.c} · fetched 2026-11-11 · tag n9.0.2 · source
- https://github.com/eugeneware/ffmpeg-static (+ gh api releases, contents/download-binaries/index.sh) · fetched 2026-11-11 · source
- https://v2.tauri.app/develop/sidecar/ · fetched 2026-11-11 · official
- https://v2.tauri.app/distribute/sign/macos/ · fetched 2026-11-11 · official
- https://v2.tauri.app/start/ · fetched 2026-11-11 · official
- https://v2.tauri.app/reference/webview-versions/ · fetched 2026-11-11 · official
- https://v2.tauri.app/concept/size/ · fetched 2026-11-11 · official
- https://www.electronjs.org/docs/latest/tutorial/code-signing · fetched 2026-11-11 · official
- https://developer.mozilla.org/en-US/docs/Web/API/WebCodecs_API · fetched 2026-11-11 · MDN (không có bảng tương thích)
- https://raw.githubusercontent.com/Fyrd/caniuse/main/features-json/webcodecs.json · fetched 2026-11-11 · community data
- https://raw.githubusercontent.com/mltframework/mlt/v7.42.0/{README.md, COPYING, CMakeLists.txt} · fetched 2026-11-11 · source
- https://raw.githubusercontent.com/mltframework/shotcut/v26.9.27/{README.md, src/mltcontroller.cpp} (+ gh api git tree) · fetched 2026-11-11 · source
- https://raw.githubusercontent.com/olive-editor/olive/master/README.md · fetched 2026-11-11 · source
- https://raw.githubusercontent.com/OpenShot/libopenshot/develop/README.md · fetched 2026-11-11 · source
- GitHub API (gh api) releases/tags/license: mltframework/mlt, mltframework/shotcut, KDE/kdenlive, OpenShot/libopenshot, OpenShot/openshot-qt, olive-editor/olive, tauri-apps/tauri, electron/electron (+ contents/DEPS tag v45.3.0, release assets) · 2026-11-11 · source
- npm registry (`npm view`) + crates.io API: electron, ffmpeg-static, @tauri-apps/cli, @tauri-apps/api, fluent-ffmpeg, @ffmpeg/ffmpeg, ffmpeg-next, ffmpeg-sys-next, tauri, tauri-plugin-shell · 2026-11-11 · source
- https://gitlab.freedesktop.org/api/v4/projects/gstreamer%2Fgstreamer/repository/tags + .../subprojects/gst-editing-services/COPYING · fetched 2026-11-11 · source
- https://developer.apple.com/documentation/security/notarizing-macos-software-before-distribution · not fetched (trả về chỉ tiêu đề; không dùng làm bằng chứng)
- https://gstreamer.freedesktop.org/modules/gst-editing-services.html · not fetched (không có nội dung đọc được)
- Ngân sách: mặc định 5/8; tôi dùng 9 WebFetch (4 trang không có nội dung dùng được) và nhiều lệnh gh/curl/npm tới nguồn chính, vượt ngân sách vì 6 câu hỏi. Một file tạm (filters.texi) lỡ ghi vào gốc workspace đã được chuyển sang thư mục tạm; không sửa file repo nào.

## Câu hỏi còn mở
1. Binary FFmpeg bên thứ ba (evermeet.cx, osxexperts.net, gyan.dev, johnvansickle, ffmpeg-static) có bật libx264/`--enable-gpl` không?
   - Khuyến nghị: tự build FFmpeg 9.0.2 LGPL (không gpl/nonfree, bật libass+freetype+harfbuzz, videotoolbox) hoặc chạy `ffmpeg -buildconf` trên binary muốn dùng trước khi chọn.
   - Hệ quả nếu chọn sai: app đóng-nguồn kéo GPL, buộc mở nguồn hoặc gỡ phát hành.
   - Độ tin cậy: medium (quy tắc license chắc chắn; cấu hình các binary chưa kiểm).
2. Quy tắc ký/hardened runtime/notarize cho binary lồng (ffmpeg sidecar, dylib) ở nguồn Apple chính thức.
   - Khuyến nghị: lấy bản Apple "Notarizing macOS software" qua trình duyệt hoặc docs-seeker, rồi thử notarize thật với sidecar trước khi chốt packaging.
   - Hệ quả nếu chọn sai: bản build bị Gatekeeper chặn hoặc notarize fail vào phút chót.
   - Độ tin cậy: low (chưa có nguồn chính trong phiên này).
3. Patent H.264/AAC cho bán thương mại (MPEG LA/Via LA, mức phí, ngưỡng).
   - Khuyến nghị: hỏi luật sư; nếu MVP chỉ xuất bằng h264_videotoolbox trên macOS, vẫn hỏi về nghĩa vụ patent của nhà phát hành.
   - Hệ quả nếu chọn sai: nghĩa vụ phí/pháp lý bất ngờ sau khi bán.
   - Độ tin cậy: low.
4. Encoder phần cứng Windows/Linux (nvenc, qsv, amf, vaapi, h264_mf) có LGPL-safe và khả dụng trên build LGPL không?
   - Khuyến nghị: kiểm `configure` n9.0.2 cho từng encoder, rồi chốt chiến lược "Windows/Linux dùng gì thay libx264".
   - Hệ quả nếu chọn sai: không có H.264 encode hợp lệ trên Windows/Linux, hoặc buộc dùng libx264 (GPL).
   - Độ tin cậy: low.
5. WebCodecs trong Electron 45 (H.264 encode/decode, proprietary codec trong libffmpeg của Electron) và trong WebKitGTK/WKWebView < macOS 26.
   - Khuyến nghị: viết spike 1 ngày: `VideoDecoder.isConfigSupported` với avc1 trên Electron 45 và Tauri/macOS thấp nhất cần hỗ trợ.
   - Hệ quả nếu chọn sai: preview timeline kiến trúc dựa WebCodecs không chạy trên máy mục tiêu, phải đổi sang sidecar decode hoặc MLT.
   - Độ tin cậy: low-medium.
6. Kdenlive/Olive/GES/OpenShot cơ chế preview và việc Kdenlive dựng trên MLT (chỉ Shotcut được kiểm một phần).
   - Khuyến nghị: nếu cân nhắc MLT, đọc doc/CMake của Kdenlive và MLT consumer docs; không dựa vào bảng này.
   - Hệ quả nếu chọn sai: ước lượng sai độ khó dựng preview real-time.
   - Độ tin cậy: low.
7. Giới hạn hiệu năng `xfade`/`filter_complex` nhiều clip và công thức offset; phiên bản giới thiệu `acrossfade`.
   - Khuyến nghị: benchmark nội bộ trên timeline mẫu (10-50 clip, 1080p) trước khi cam kết dùng xfade cho export.
   - Hệ quả nếu chọn sai: export chậm hoặc tốn RAM, phải viết lại engine export.
   - Độ tin cậy: low.
8. Kích thước bản cài thực tế (Electron .dmg/.exe; Tauri + FFmpeg).
   - Khuyến nghị: tự đo bằng bản build mẫu tối thiểu mỗi stack.
   - Hệ quả nếu chọn sai: kỳ vọng sai về dung lượng tải/cập nhật.
   - Độ tin cậy: low (chỉ có kích thước runtime Electron, 121-158 MB, và con số marketing 600KB của Tauri).
