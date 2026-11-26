# Brainstorm T-001: chọn hướng công nghệ cho app dựng video desktop (MVP)

- Ngày: 2026-11-11 · Agent: brainstormer · Task: T-001 (`PROJECT_STATUS.md`)
- Đầu vào: Scope trong `PROJECT_STATUS.md` (dòng 11-14). `requirements/`, `docs/`, `database/` còn là template, chưa có code.
- Fact cần pin version (Electron, FFmpeg, WebCodecs trên WKWebView, kích thước binary) do T-002 (researcher) xác minh. Số nào trong báo cáo này chưa có nguồn thì đánh dấu "(ước lượng)".

## Giả định (nêu rõ vì chưa có câu trả lời)

| # | Giả định | Nếu sai thì |
|---|---|---|
| A1 | Team 2-3 dev, mạnh TypeScript/Node, có Python, không có dev C++/Rust thạo | Có dev C++/Qt mạnh: phương án C lên điểm |
| A2 | App là sản phẩm có thể đóng mã (closed-source) hoặc chưa quyết | Nếu open source GPL: fork Shotcut thành ứng viên nghiêm túc |
| A3 | MVP chạy macOS Apple Silicon. Windows có thể ở v2. Linux chưa có kế hoạch | Cần Linux sớm: Tauri bị loại hẳn (WebKitGTK yếu về media) |
| A4 | Nguồn chủ yếu là video điện thoại/camera H.264/HEVC 1080p, có thể có 4K | ProRes/RAW chuyên nghiệp: cần pipeline khác, ngoài MVP |
| A5 | Offline hoàn toàn, không tài khoản, không cloud | Có login/cloud: thêm backend, ngoài phạm vi báo cáo này |
| A6 | Không có deadline cứng đã công bố | Deadline < 3 tháng: chỉ phương án A khả thi |

## 1. Problem framing (ba-framing)

### 1.1 Need và presumed solution
- Presumed solution: "xây một app dựng video desktop mới".
- Need (suy luận, chưa xác nhận): một nhóm người dùng cần dựng video ngắn (cắt, chữ, phụ đề, nhạc, export MP4) nhanh và dễ hơn công cụ hiện có, trên máy của họ, không lên cloud.
- Trigger: chưa biết. Không có trong `PROJECT_STATUS.md`.
- Hỏi "tại sao" lần 1: vì sao không dùng iMovie (miễn phí trên macOS), CapCut, Shotcut, DaVinci Resolve? Nếu không có câu trả lời (khác biệt về đối tượng, ngôn ngữ, workflow, mô hình kinh doanh), "do nothing" là đáp án tốt nhất. Đây là câu hỏi Q0 ở cuối.
- Hỏi "tại sao" lần 2: nếu là sản phẩm thương mại, khác biệt nằm ở đâu? MVP 4 tính năng hiện tại là "table stakes" mà mọi đối thủ miễn phí đều có. MVP này kiểm chứng năng lực kỹ thuật của team, chưa kiểm chứng giá trị thị trường.

### 1.2 Core Concept Model

| Concept | Nội dung |
|---|---|
| Need | Dựng video ngắn offline trên desktop: cắt ghép, chữ/phụ đề, nhạc, chuyển cảnh, xuất MP4 |
| Change | Từ 0: app desktop mới, engine dựng không phá hủy (non-destructive), pipeline export, đóng gói/ký số macOS |
| Solution | 3 stack ở mục 2 + "do nothing / fork" |
| Stakeholder | Người dựng video (persona dưới) · dev team (TS/Node/Python) · người phát hành (ký số, notarize, update) · chủ sản phẩm (giấy phép, mô hình kinh doanh) · bên cấp phép bên thứ ba (FFmpeg/LGPL, codec patent H.264/AAC) |
| Value | Chỉ số ở mục 5. Chưa có chỉ số kinh doanh (số user, doanh thu): gap |
| Context | Team TS; macOS bắt buộc; out of scope: web/mobile, cloud, AI, plugin, color grading, multi-cam; vòng này chỉ tài liệu |

### 1.3 Persona (đề xuất, cần xác nhận ở Q0)
- P1 "Creator ngắn": làm video 1-10 phút cho YouTube/TikTok/Facebook. Cần chữ, phụ đề, nhạc nền, có thể khung dọc 9:16. Máy MacBook Air M1/M2 8-16 GB.
- P2 "Người làm nội dung nội bộ/giáo dục": ghép đoạn quay màn hình/bài giảng, thêm phụ đề SRT, xuất MP4 1080p.
- Không phục vụ: editor chuyên nghiệp (multi-cam, color grading, ProRes/RAW).

### 1.4 Hiện trạng và trạng thái tương lai
- Hiện trạng: chưa có code. Chi phí "do nothing" = 0 về kỹ thuật. Người dùng vẫn có iMovie/CapCut/Shotcut miễn phí.
- Tương lai (SMART, đề xuất): trước ngày release MVP, trên MacBook Air M1 8 GB, người dùng mới hoàn thành "bài dựng chuẩn" (3 clip, trim/split, 1 tiêu đề, phụ đề SRT, nhạc nền, 1 crossfade, export 1080p MP4) trong ≤ 10 phút, ≥ 4/5 người test thành công không cần hướng dẫn.
- Không gian giải pháp: build (code), hoặc fork mã nguồn mở, hoặc không build. Ngoài phạm vi: backend, cloud.

### 1.5 Phân loại yêu cầu
- Business: chưa có (vì sao build, đo thành công bằng gì, bán hay miễn phí). **Gap lớn nhất.**
- Stakeholder: P1/P2 ở trên (đề xuất). Dev cần stack hợp kỹ năng TS. Người phát hành cần notarize macOS.
- Functional: 4 nhóm trong Scope. Thiếu chi tiết: danh sách hiệu ứng/chuyển cảnh cụ thể, định dạng phụ đề, preset export, tỉ lệ khung (16:9/9:16/1:1).
- Non-functional (chưa ai nêu, đề xuất ở mục 5): FPS preview, độ chính xác cắt khung hình, lệch tiếng/hình, thời gian export, autosave/khôi phục sau crash, giới hạn độ dài/độ phân giải, kích thước bộ cài, phần cứng tối thiểu, bảo mật khi mở file media không tin cậy.
- Yêu cầu ẩn phải có dù không ai nêu: undo/redo, autosave, relink khi file media bị di chuyển, hủy export giữa chừng, thumbnail và waveform trên timeline.
- Transition: greenfield nên không có migrate dữ liệu. Có: định dạng project file phải có `schemaVersion` ngay từ v1 để migrate về sau.

## 2. Các phương án

Kiến trúc lõi giống nhau cho mọi phương án (khác nhau ở engine preview và ngôn ngữ):

```
Project JSON (nguồn sự thật, có schemaVersion)
  -> Timeline model (tracks, clips: sourceIn/sourceOut/timelineStart, text, subtitle, audio gain, transition)
     -> Preview compositor (realtime, gần đúng, chạy proxy)
     -> Export compiler (hàm thuần: project -> render graph -> lệnh FFmpeg/engine) -> MP4
```

### A. Electron + React/TypeScript + FFmpeg CLI (bản LGPL, chạy tiến trình riêng)
- Preview: Chromium đi kèm app. `<video>` trên proxy + WebGL canvas để ghép lớp, chữ, crossfade. Web Audio cho trộn tiếng/âm lượng. WebCodecs có sẵn trong Chromium nếu sau này cần decode chính xác từng khung.
- Export: hàm TS thuần dịch project thành filter graph FFmpeg (`trim/setpts/concat/xfade/overlay/volume/amix`), ghi graph ra file (tránh giới hạn độ dài argv), spawn `ffmpeg` với `-progress pipe:1` để có tiến độ và hủy được.
- Lợi ích: hợp kỹ năng TS 100%. Một engine web (Chromium) trên mọi OS, nên sang Windows ở v2 ít bất ngờ. Hệ sinh thái mạnh (electron-builder ký số + notarize, auto-update). FFmpeg là tiến trình riêng: FFmpeg crash không kéo sập UI, tuân thủ LGPL đơn giản (binary rời, người dùng thay được).
- Chi phí: bộ cài lớn: DMG khoảng 90-120 MB, cài đặt khoảng 250 MB (ước lượng, T-002 xác minh). RAM nền khoảng 150-300 MB. Phải làm hiệu ứng 2 lần (shader preview + filter FFmpeg).
- Rủi ro: (1) Preview khác export (WYSIWYG drift), xác suất cao, tác động cao. (2) Chromium không phát ProRes và một số codec MOV/AVI: cần proxy. (3) Hiệu năng preview 4K nhiều track yếu hơn engine native.
- Ước lượng MVP: khoảng 18-21 tuần-người (ước lượng, độ tin cậy thấp): spike 1 · model + compiler 2 · timeline UI 3-4 · preview 3-4 · chữ/phụ đề 2 · audio 1,5 · hiệu ứng/chuyển cảnh 1,5 · export 1 · đóng gói/ký số/update 1 · QA 2.

### B. Tauri 2 + Rust + web UI + FFmpeg sidecar
- Giống A về kiến trúc, khác ở webview: macOS dùng WKWebView (Safari), Windows dùng WebView2 (Chromium), Linux dùng WebKitGTK.
- Lợi ích: vỏ app nhỏ (khoảng 5-15 MB + FFmpeg, ước lượng), RAM thấp. Sidecar FFmpeg được bundler ký số cùng app. Bảo mật IPC tốt theo mặc định.
- Chi phí: bất kỳ việc native nào (quản lý tiến trình, file, cache) phải viết Rust: team chưa có. Dự kiến +20-30% thời gian so với A (ước lượng).
- Rủi ro chính: preview phụ thuộc webview hệ điều hành. WebCodecs đầy đủ trên Safari chỉ từ Safari 26 (cuối 2025, nguồn thứ cấp), nghĩa là có thể phải yêu cầu macOS mới. Mỗi OS một engine media khác nhau, nên preview cư xử 3 kiểu. Linux webview không hỗ trợ một số API media (ghi nhận ở dự án Cap). Với app video, lợi thế "bộ cài nhỏ" gần như vô nghĩa: một project của người dùng đã nặng hàng GB.

### C. Qt/C++ (QML) + MLT (hoặc GStreamer)
- Preview và export dùng chung một engine (MLT) nên WYSIWYG gần như tự có. Hiệu năng preview native tốt nhất. Mô hình MLT XML chính là "render graph" có sẵn. Shotcut và Kdenlive chứng minh hướng này chạy được.
- Chi phí: team TS phải học C++/Qt/QML/MLT. Tốc độ phát triển chậm khoảng 1,5-2 lần so với A (ước lượng). Build/ký số app C++ cùng nhiều dylib trên macOS phức tạp hơn.
- Giấy phép: MLT core là LGPL-2.1, nhưng `melt` và module `plusgpl`/GPL là GPLv2 (Debian copyright, mltframework.org). Qt là LGPLv3 hoặc thương mại. Phải tự chọn module để giữ LGPL.
- Biến thể "fork Shotcut" (GPLv3): có đủ 4 tính năng MVP ngay, nhưng buộc toàn bộ app là GPLv3 và code là C++. Chỉ hợp lý nếu sản phẩm là open source và có dev C++.
- GStreamer (GES): mạnh nhưng lắp ghép khó hơn MLT cho editor, tài liệu macOS mỏng. Loại.

### D. Do nothing / nhỏ nhất
- Dùng iMovie/CapCut/Shotcut/DaVinci Resolve, hoặc chỉ viết công cụ CLI/script FFmpeg cho đúng một workflow nội bộ (ví dụ: ghép clip + burn SRT hàng loạt).
- Chỉ đúng nếu need là nội bộ và hẹp. Với sản phẩm cho người dùng cuối, phương án này không đáp ứng.

### Phương án đã loại
- Electron + FFmpeg native addon (libav* qua N-API): crash libav làm sập app, build/ký số mỗi kiến trúc, binding cũ (beamcoder) ít được bảo trì, LGPL khó hơn (phải cho relink). Vi phạm KISS. CLI spawn đủ cho MVP.
- Electron UI + MLT làm engine qua binding C++: gánh cả hai độ phức tạp. Để dành nếu spike A thất bại về WYSIWYG.
- Remotion làm engine: export dựa trên Chromium headless, chậm hơn FFmpeg với video dài. Giấy phép thương mại cho công ty có nhiều hơn 3 người (cần T-002 xác minh). Không hợp.
- Nhúng Python vào app: tăng kích thước, khó ký số. Python chỉ dùng cho tooling/test nếu cần.

### Bảng so sánh

| Tiêu chí | A. Electron | B. Tauri | C. Qt + MLT |
|---|---|---|---|
| Preview timeline | Tốt tới 1080p với proxy; 4K nhiều track yếu | Như A trên macOS mới; khác nhau theo OS | Tốt nhất (native) |
| Preview = export | Phải tự đảm bảo (rủi ro cao) | Như A, cộng chênh lệch giữa các webview | Gần như tự có (cùng engine) |
| Export | FFmpeg filter graph, VideoToolbox | Như A | MLT + FFmpeg |
| Tốc độ phát triển (team TS) | Nhanh nhất | Trung bình (Rust) | Chậm (C++) |
| Hợp kỹ năng | Cao | Trung bình | Thấp |
| Kích thước bộ cài | Lớn (~100 MB DMG, ước lượng) | Nhỏ (~30-50 MB kèm FFmpeg, ước lượng) | Trung bình (Qt + MLT + FFmpeg) |
| Ký số/notarize macOS | Có công cụ sẵn; phải ký cả binary ffmpeg | Bundler ký sidecar | Tự làm nhiều hơn |
| Giấy phép | FFmpeg LGPL (không libx264) | Như A | MLT LGPL core + chọn module; Qt LGPLv3 |
| Windows ở v2 | Dễ (cùng Chromium) | Dễ (WebView2) | Dễ (Qt) nhưng build C++ |
| Rủi ro tổng | Trung bình (WYSIWYG) | Trung bình-cao | Cao (kỹ năng, tiến độ) |

## 3. Khuyến nghị: phương án A (Electron + React/TS + FFmpeg CLI bản LGPL)

Lý do theo giá trị ròng:
1. Rủi ro lớn nhất của dự án là giao hàng (team TS làm một sản phẩm khó). A có chi phí học thấp nhất và thời gian đến MVP ngắn nhất.
2. Rủi ro kỹ thuật duy nhất đáng kể của A (preview khác export) giảm được bằng thiết kế (xem 4.1) và kiểm chứng được trong spike 1 tuần, trước khi cam kết.
3. Lợi thế bộ cài nhỏ của B không quan trọng với app video. Nhược điểm webview khác nhau theo OS thì đánh thẳng vào tính năng lõi (preview).
4. C mạnh nhất về kỹ thuật nhưng đặt cược vào kỹ năng team không có.

Bằng chứng làm tôi đổi ý:
- Spike A không đạt ngưỡng preview (mục 5) trên M1 8 GB: chuyển sang C, hoặc giữ UI Electron và dùng engine native.
- Có dev C++/Qt mạnh và sản phẩm là open source GPL: fork Shotcut (C) rẻ hơn A.
- Chủ sản phẩm chốt "chỉ macOS mãi mãi, macOS 26+" và có dev Rust: B chấp nhận được.
- Cần 4K multi-track mượt là yêu cầu cứng của MVP: C.

## 4. Lưu ý triển khai và rủi ro

### 4.1 Hình dạng kiến trúc (cho T-005)
- Main process: quản lý file, cache (`~/Library/Caches/<app>`), spawn `ffmpeg`/`ffprobe` (import, proxy, thumbnail, waveform, export). Renderer bật sandbox + contextIsolation, IPC có kiểu (typed).
- Project file: JSON, `schemaVersion`, validate bằng schema khi mở. Media tham chiếu bằng đường dẫn tuyệt đối + tương đối + fingerprint (kích thước + hash một phần) để relink. Không copy media.
- Thời gian: số nguyên micro giây, snap theo lưới frame của project. Không dùng số thực giây (sai số tích lũy gây lệch cắt khung).
- Undo/redo: command/patch trên state bất biến. Autosave mỗi ≤ 30 s vào file tạm, khôi phục khi mở lại.
- Proxy: khi import, `ffprobe` kiểm tra. Tạo proxy H.264 GOP ngắn 540p/720p cho mọi clip (seek nhanh và đều, phát được mọi codec trong Chromium). Export luôn đọc file gốc.
- Chữ và phụ đề: một bộ raster duy nhất (canvas trong renderer) vẽ chữ thành PNG, dùng cho cả preview và export (`overlay` có `enable=between(t,a,b)`). Bảo đảm font và vị trí giống hệt (DRY), không phụ thuộc `drawtext`/libass. Import SRT thành track phụ đề nội bộ.
- Chuyển cảnh/hiệu ứng: danh sách đóng, nhỏ. Mỗi mục có shader preview + filter FFmpeg + golden test so sánh.
- Export compiler là hàm thuần `project -> {filterGraph, args}`: unit test bằng snapshot, test tích hợp chạy FFmpeg thật trên clip mẫu vài giây.
- Encoder: `h264_videotoolbox` + AAC native của FFmpeg trong bản LGPL. Không dùng libx264 (GPL) trừ khi chọn GPL hoặc mua license x264 thương mại.

### 4.2 Rủi ro

| Rủi ro | Khả năng | Tác động | Giảm thiểu |
|---|---|---|---|
| Preview khác export (vị trí chữ, thời điểm cắt, crossfade) | Cao | Cao | Raster chữ dùng chung; thời gian nguyên; golden test: so khung export với ảnh chụp preview, SSIM ≥ 0,95 |
| Video điện thoại VFR làm lệch tiếng/hình | Trung bình | Cao | Phát hiện VFR khi import; export ép CFR (`fps`); test 60 phút lệch ≤ 1 khung |
| Seek preview chậm/không chính xác | Trung bình | Trung bình | Proxy GOP ngắn; WebCodecs là đường lui |
| Vi phạm giấy phép (bản FFmpeg GPL lọt vào) | Thấp | Cao | Build FFmpeg tự kiểm soát `configure` (không `--enable-gpl/--enable-nonfree`); CI kiểm tra `ffmpeg -version`; NOTICE + link mã nguồn |
| Patent H.264/AAC khi bán thương mại | Thấp-Trung bình | Trung bình | Dùng encoder của OS (VideoToolbox) nếu được; hỏi pháp lý trước khi bán (không phải tư vấn pháp lý) |
| Notarize thất bại vì binary ffmpeg chưa ký hardened runtime | Trung bình | Trung bình | Ký mọi binary lồng trong bundle; thử notarize từ tuần 1 |
| Lỗ hổng demuxer FFmpeg khi mở file không tin cậy | Thấp | Trung bình | Tiến trình riêng, quyền tối thiểu, cập nhật FFmpeg theo bản vá |
| Bộ nhớ khi nhiều clip/thumbnail | Trung bình | Trung bình | Thumbnail/waveform lưu cache đĩa, ảo hóa (virtualize) timeline |

### 4.3 Spike bắt buộc trước khi chốt (1 tuần, 1 dev)
Electron + 2 track video 1080p30 H.264 (proxy) + 3 lớp chữ + 1 crossfade + nhạc nền trên MacBook Air M1 8 GB. Đo theo ngưỡng mục 5. Đồng thời export cùng project bằng FFmpeg LGPL + VideoToolbox, so 20 khung với preview. Thử ký số + notarize DMG có kèm ffmpeg.

## 5. Chỉ số thành công và cách kiểm chứng (đề xuất, chờ chủ sản phẩm duyệt)

| Chỉ số | Ngưỡng | Cách đo |
|---|---|---|
| FPS preview, 2 track video 1080p30 + 3 chữ + 2 audio, M1 8 GB | ≥ 30 fps, khung rơi ≤ 5% | `requestVideoFrameCallback` đếm khung trong 60 s |
| Seek tới khung bất kỳ | ≤ 200 ms tới khi hiển thị | Đo 50 lần seek ngẫu nhiên, p95 |
| Độ chính xác cắt | Khung đầu/cuối mỗi cut đúng ±0 khung | Export, trích khung, so với timeline |
| Preview so với export | SSIM ≥ 0,95 trên 20 khung mẫu | Filter `ssim` của FFmpeg |
| Lệch tiếng/hình | ≤ 1 khung sau 60 phút | Clip test có tiếng bíp và nháy hình |
| Thời gian export 10 phút 1080p30 | ≤ 5 phút (≤ 0,5x thời lượng) | Đo trên M1 8 GB với VideoToolbox |
| Hủy export | ≤ 2 s, không để file rác | Test tích hợp |
| Mất dữ liệu khi crash | ≤ 30 s thao tác | Kill tiến trình rồi mở lại |
| Bộ cài | Notarized, Gatekeeper chấp nhận trên máy macOS sạch | `spctl --assess`, cài thử |
| Usability | Bài dựng chuẩn ≤ 10 phút, ≥ 4/5 người test | Test người dùng trước release |

## 6. Bước tiếp theo và phụ thuộc
1. T-002 (researcher): pin version Electron, FFmpeg (bản LGPL cho arm64, encoder VideoToolbox, AAC), Chromium codec support trên macOS, WebCodecs trên WKWebView, kích thước bộ cài thật, điều khoản Remotion.
2. T-003 (human): trả lời Q0-Q9 bên dưới, chốt stack.
3. Spike 1 tuần (4.3). Nên đặt thành task riêng trước T-006. Kết quả spike quyết định ADR stack từ Proposed sang Accepted.
4. T-004/T-005: ghi chỉ số mục 5 thành AC. Ghi định dạng project file (4.1) vào `database/` (đây là "database" của app desktop).
5. ADR đề xuất: ADR-001 stack Electron · ADR-002 FFmpeg CLI tiến trình riêng, bản LGPL · ADR-003 project JSON + thời gian nguyên micro giây · ADR-004 raster chữ dùng chung preview/export · ADR-005 proxy khi import.

## 7. Questions for the user

Q0-Q6 là **blocking** (đổi kiến trúc, mô hình dữ liệu hoặc hành vi). Q7-Q9 không blocking nhưng cần trước T-006.

**Q0 (blocking). Vì sao build thay vì dùng iMovie/CapCut/Shotcut? Persona chính là ai (creator mạng xã hội, giáo dục, nội bộ công ty)?**
- Khuyến nghị: ghi rõ 1 persona chính (đề xuất P1 "Creator ngắn") và 1 điểm khác biệt so với đối thủ miễn phí trước khi code.
- Hệ quả nếu chọn sai: làm 18-21 tuần-người ra sản phẩm ngang bằng công cụ miễn phí, không ai chuyển sang dùng. Persona quyết định tỉ lệ khung 9:16, phụ đề, preset export.
- Độ tin cậy: thấp (không có tài liệu business nào trong repo).

**Q1 (blocking). Mô hình phân phối: thương mại đóng mã, miễn phí đóng mã, hay mã nguồn mở (GPL/MIT)?**
- Khuyến nghị: thiết kế tương thích đóng mã: FFmpeg bản LGPL, chạy tiến trình riêng, không libx264/libx265, encoder `h264_videotoolbox`. Cách này giữ được mọi lựa chọn về sau.
- Hệ quả nếu chọn sai: dùng bản FFmpeg GPL (có libx264) rồi bán đóng mã thì vi phạm giấy phép, phải build lại pipeline encode. Ngược lại, nếu chọn GPL sớm thì fork Shotcut rẻ hơn A.
- Độ tin cậy: cao (FFmpeg `LICENSE.md` liệt kê libx264/libx265 là GPL; MLT `melt`/`plusgpl` là GPLv2, Shotcut là GPLv3).

**Q2 (blocking). Danh sách OS: chỉ macOS? Apple Silicon hay cả Intel? macOS tối thiểu? Windows/Linux khi nào?**
- Khuyến nghị: MVP chỉ macOS 13+ Apple Silicon. Windows ở v2. Linux không có kế hoạch.
- Hệ quả nếu chọn sai: cần Linux thì Tauri bị loại và phải test thêm GStreamer. Hỗ trợ Intel làm gấp đôi ma trận test và bộ cài universal to gấp khoảng 2 lần. Nếu sau này cần Windows mà đã chọn stack chỉ chạy macOS (Swift/AVFoundation) thì phải viết lại.
- Độ tin cậy: thấp (quyết định sản phẩm, chưa có dữ liệu người dùng).

**Q3 (blocking). Độ phân giải, fps, tỉ lệ khung và thời lượng tối đa của MVP? Có cần 4K?**
- Khuyến nghị: import tới 4K (qua proxy). Dựng và export tối đa 1080p 30/60 fps. Tỉ lệ 16:9 và 9:16. Project ≤ 60 phút.
- Hệ quả nếu chọn sai: bắt buộc 4K preview mượt nhiều track thì A có thể không đạt, phải chuyển C. Tỉ lệ khung đổi sau thì phải sửa mô hình tọa độ của chữ/phụ đề và mọi project đã lưu.
- Độ tin cậy: thấp (ngưỡng hiệu năng cần spike đo trên M1 8 GB).

**Q4 (blocking). Kênh phát hành: DMG tải trực tiếp (notarized) hay Mac App Store?**
- Khuyến nghị: DMG ký Developer ID + notarize + auto-update. Mac App Store để sau.
- Hệ quả nếu chọn sai: App Store bắt sandbox, nên project file phải lưu security-scoped bookmark cho từng file media (đổi định dạng project). FFmpeg con phải ký với entitlement kế thừa sandbox. Thêm review của Apple vào mỗi lần release.
- Độ tin cậy: cao (App Sandbox của Apple yêu cầu security-scoped bookmark để mở lại file người dùng chọn sau khi app khởi động lại).

**Q5 (blocking). Phụ đề: chỉ import SRT? Burn-in vào hình, hay track phụ đề mềm trong MP4, hay cả hai? Có cần export SRT?**
- Khuyến nghị: import/export SRT, mặc định burn-in, dùng chung bộ raster với chữ overlay. Track mềm (`mov_text`) để v2.
- Hệ quả nếu chọn sai: cần ASS/kiểu chữ phức tạp thì phải thêm libass và chấp nhận chênh lệch với preview. Track mềm cần thêm mô hình dữ liệu ngôn ngữ/track.
- Độ tin cậy: thấp (phụ thuộc persona Q0).

**Q6 (blocking). Danh sách hiệu ứng và chuyển cảnh chính xác cho MVP? Có đổi tốc độ clip (speed) không?**
- Khuyến nghị: chuyển cảnh: crossfade, fade từ/về đen. Hiệu ứng: độ sáng/tương phản/bão hòa, fade in/out audio. Không có speed trong MVP.
- Hệ quả nếu chọn sai: mỗi hiệu ứng phải làm 2 lần (shader preview + filter FFmpeg) cộng golden test, khoảng 2-3 ngày mỗi mục (ước lượng). Speed kéo theo đổi cao độ âm thanh (`atempo`) và remap thời gian trong mô hình dữ liệu.
- Độ tin cậy: thấp (ước lượng chi phí, chưa đo).

**Q7. Định dạng project file: một file JSON tham chiếu media gốc, hay thư mục/gói tự chứa có copy media?**
- Khuyến nghị: một file JSON (`schemaVersion`) tham chiếu media + hộp thoại relink. Lệnh "Collect files" để v2.
- Hệ quả nếu chọn sai: gói tự chứa nhân đôi dung lượng đĩa (nhiều GB). Không lưu fingerprint thì không relink được khi người dùng di chuyển file.
- Độ tin cậy: thấp.

**Q8. Preset export: chỉ MP4 H.264 + AAC? Có HEVC, chọn bitrate/chất lượng?**
- Khuyến nghị: H.264 + AAC, 3 preset (1080p, 720p, 1080x1920 dọc) và một thanh chất lượng đơn giản.
- Hệ quả nếu chọn sai: thêm HEVC thì dễ (VideoToolbox có), nhưng cần test tương thích nền tảng đích. Mở nhiều tham số thì tăng màn hình cài đặt và số ca test.
- Độ tin cậy: thấp.

**Q9. Quy mô team và hạn MVP? Team có ai biết C++/Qt hoặc Rust?**
- Khuyến nghị: giả định 2-3 dev TS, MVP trong khoảng 10-12 tuần lịch, có 1 tuần spike.
- Hệ quả nếu chọn sai: có dev C++ mạnh thì C đáng cân nhắc lại. Hạn < 3 tháng với 1 dev thì phải cắt Q5/Q6 về tối thiểu.
- Độ tin cậy: thấp.

## Nguồn
- MLT giấy phép: https://mltframework.org/docs/copyrightpolicy/ , https://sources.debian.org/src/mlt/7.36.1-1/debian/copyright , https://mltframework.org/projects/
- FFmpeg giấy phép (libx264 là GPL): https://ffmpeg.org/doxygen/8.0/md_LICENSE.html
- WebCodecs (không có demux/mux; Safari 26 hỗ trợ đầy đủ, nguồn thứ cấp): https://developer.mozilla.org/Web/API/WebCodecs_API , https://www.stormstreaming.com/blog/?p=430 , https://www.remotion.dev/docs/webcodecs/misconceptions
- Tauri Linux webview thiếu API media (dự án Cap): https://github.com/cap-so/cap/pull/7
- OpenCut (MIT, đang viết lại, web): https://mer.vin/2026/07/opencut-explained-open-source-capcut-alternative-classic-editor-vs-ground-up-rewrite/
