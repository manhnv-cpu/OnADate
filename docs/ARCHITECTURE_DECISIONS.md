# Architecture Decision Records

> Owner: `solution-architect (proposes) / PM (accepts after human approval)` · Status: DRAFT v0.1 — 2026-11-11

ADR-001 **Accepted** ngày 2026-11-13 sau spike P00 (GO có điều kiện); ADR-002, ADR-003 **Accepted** cùng ngày (trước P01/P02). ADR-004 **Accepted** ngày 2026-11-24 (chủ sản phẩm duyệt, kèm Amendment 2026-11-24; Amendment 2026-11-26 về khung tạm dừng/chụp đọc từ media gốc, **Accepted** ngày 2026-11-26, chủ sản phẩm duyệt). ADR-005 **Accepted** ngày 2026-11-27 (chủ sản phẩm duyệt, kèm Amendment 2026-11-27 về cách đốt chữ theo đoạn; code nằm ở P10, chưa có trong `src/`). ADR-006 (DMG + Developer ID + notarize + auto-update) **Superseded (cho bản dùng cá nhân)** bởi ADR-007, **Accepted** ngày 2026-12-08 (chủ sản phẩm duyệt plan P13, Q1-Q4); ADR-006 không bị bỏ nếu sau này phát hành cho người khác. ADR-008 (`beto-cli` chạy Electron không giao diện với cửa sổ raster ẩn) **Accepted** ngày 2026-12-29 (chủ sản phẩm duyệt; đề xuất 2026-12-27, mã T-109 đã nằm trên `main` ở `src/main/cli/`). Nguồn: [BS] §2-§4, [RS] Q1-Q6 (đường dẫn trong `requirements/BRD.md`).

## ADR template

### ADR-NNN: Title
- **Status:** Proposed | Accepted | Superseded
- **Context:**
- **Options considered:**
- **Decision:**
- **Consequences / trade-offs:**
- **Related requirements:**

---

### ADR-001: Stack Electron + React/TypeScript
- **Status:** Accepted — 2026-11-13, chủ sản phẩm duyệt (GO có điều kiện sau spike P00; OQ-001 đóng)
- **Spike result** (`plans/20261111-2311-video-editor-mvp/reports/fullstack-developer-261113-spike-adr001-results.md`, đo trên M2 16 GB với hệ số an toàn ×1,4):
  - Tiêu chí 1 PASS: chủ sản phẩm chấp nhận đo bằng "mất khung decoder→canvas" (0,6-1,7%) và chứng minh ×1,4 bằng stress 1,4× tốc độ, thay cho "≥42 fps tuyệt đối".
  - Tiêu chí 2 PASS: seek p95 31,8 ms.
  - Tiêu chí 3 FAIL: 19/20 khung đạt, min SSIM 0,9338. Nguyên nhân chính là proxy 720p.
  - Tiêu chí 4 PASS khi export theo segment (75,5 s cho 5 phút).
  - Tiêu chí 5 BLOCKED: chờ chủ sản phẩm ký bằng Developer ID.
  - Tiêu chí 6: 50 clip 3,4 GB; 200 clip treo.
- **Điều kiện kèm Accepted:**
  1. Xem lại ADR-004/005 trước P07/P08. Khung tạm dừng đọc ≥1080p; preview và export co ảnh cùng một bộ lọc: đã quyết định bằng ADR-004 Amendment 2026-11-26, thực thi ở phase 09a (T-055); điều kiện chỉ coi là thoả khi E3 đo lại ở P09 bước 7 đạt ≥ 0,95.
  2. P08 export theo segment.
  3. Chỉnh lại `QUALITY_MAP` theo footage thật.
  4. Thumbnail/waveform sinh từ proxy.
  5. Ký + notarize thật (tiêu chí 5) trước P13.
  6. Xác nhận lại trên máy chuẩn trước P14 (ghi ban đầu: M1 8 GB; chủ sản phẩm 2026-11-27: máy chuẩn = Apple M2 16 GB, M1 không kiểm).
- **Context:** Team 2-3 dev TS, không có dev C++/Rust (Q9). MVP macOS 13+ arm64, Windows ở v2 (Q2). Rủi ro lớn nhất là giao hàng và preview khớp export [BS §3].
- **Options considered:**
  - A. Electron 45.3.0 (Chromium 156) + React/TS + FFmpeg CLI: hợp kỹ năng nhất, cùng engine web trên mọi OS; bộ cài lớn (runtime zip darwin-arm64 121.100.277 B [RS Q6]).
  - B. Tauri 2.12.5 + Rust: vỏ nhỏ; webview macOS là WKWebView theo OS, WebCodecs đầy đủ chỉ từ Safari 26 [RS Q3]; cần Rust.
  - C. Qt/C++ + MLT 7.42.0: preview = export tự nhiên; team phải học C++, chậm 1,5-2× (ước lượng [BS]); module GPL bật mặc định trong CMake MLT [RS Q3].
  - D. Không build / fork Shotcut (GPLv3): mâu thuẫn Q1 (đóng mã).
- **Decision:** Chọn A, với điều kiện spike đạt **tiêu chí thoát**:
  1. Preview 2 track video 1080p30 (proxy) + 3 lớp chữ + 1 crossfade + nhạc nền trên máy chuẩn (ghi ban đầu: M1 8 GB; chủ sản phẩm 2026-11-27: máy chuẩn = Apple M2 16 GB, M1 không kiểm): ≥ 30 fps, rơi khung ≤ 5% trong 60 s.
  2. Seek ngẫu nhiên 50 lần: p95 ≤ 200 ms.
  3. Export cùng project bằng FFmpeg 9.0.2 LGPL + `h264_videotoolbox`: 20 khung so với preview có SSIM ≥ 0,95.
  4. Thời gian export đo được và ghi lại để chốt OQ-002 (mục tiêu ≤ 0,5× thời lượng).
  5. DMG chứa `ffmpeg`/`ffprobe` ký + notarize thành công, `spctl --assess` chấp nhận trên máy sạch (OQ-003).
  6. Benchmark filter graph 10/50/100/200 clip ghi RAM + thời gian (OQ-010). Đã đo (spike P00, M2): một graph 50 clip dùng 3,4 GB (xfade) đến 8,1 GB (concat), 100 clip 7,2 GB, 200 clip dừng giữa chừng; export 5 phút bằng một graph mất 162,6 s so với 75,5 s khi cắt đoạn rồi nối. Kết luận: export theo đoạn (ADR-004), chủ sản phẩm duyệt 2026-11-24.
  - Không đạt 1-2: xét engine native cho preview hoặc C. Không đạt 3: xem lại ADR-004/005. Không đạt 5: xem lại ADR-006.
- **Consequences / trade-offs:** Phát triển nhanh nhất; RAM nền và bộ cài lớn; hiệu ứng làm 2 lần (shader + filter); preview 4K nhiều track yếu hơn native (đã giới hạn bằng proxy, BR-003).
- **Related requirements:** NFR-001, NFR-002, NFR-004, NFR-014, AC-015, AC-016.

### ADR-002: FFmpeg LGPL tự build, chạy CLI ở tiến trình riêng
- **Status:** Accepted — 2026-11-13, chủ sản phẩm duyệt trước P02
- **Bổ sung từ spike P00** (W1 + W3 trong báo cáo `fullstack-developer-261113-spike-adr001-results.md`):
  - Filter `eq` chỉ có khi build GPL (`eq_filter_deps="gpl"`). Màu dùng `lutyuv=y='clip((val-128)*C+128+255*B,minval,maxval)',hue=s=S`; shader P12 tính trong YCbCr.
  - Dylib phải dùng `@rpath` (`--install-name-dir=@rpath`, rpath `@executable_path/../lib`). Sửa bằng `install_name_tool` thì phải ký lại.
  - Graph truyền inline qua `-filter_complex <chuỗi>`. Spawn policy từ chối mọi tuỳ chọn bắt đầu bằng `-/` và `-filter_complex_script`/`-filter_script` (`src/main/ffmpeg/ffmpeg-spawn-policy.ts:85-86`), nên không đưa graph qua file.
  - Bổ sung sau review P02 + audit (2026-11-13, chủ sản phẩm duyệt): chỉ LGPL **2.1** (cấm `--enable-version3`, cấm build tĩnh); `MACOSX_DEPLOYMENT_TARGET=13.0` + `--disable-autodetect`; chỉ bật demuxer/protocol cần thiết (không `hls`/`dash`/protocol mạng), tắt filter `movie`/`amovie`; gate kiểm theo allow-list `configure-flags.txt`.
- **Context:** Phải giữ khả năng đóng mã (Q1). libx264/libx265 ép `--enable-gpl` [RS Q1]. npm `ffmpeg-static` 5.3.0 có license GPL-3.0-or-later, kèm FFmpeg 6.1.1 [RS Q2]. Cấu hình build bên thứ ba (evermeet.cx, ...) CHƯA XÁC MINH.
- **Options considered:** (a) tự build FFmpeg 9.0.2 LGPL, gọi CLI; (b) `ffmpeg-static`; (c) binary tải sẵn bên thứ ba; (d) native addon libav* qua N-API; (e) ffmpeg.wasm.
- **Decision:** (a). Configure không `--enable-gpl`/`--enable-nonfree`, link động, bật VideoToolbox (autodetect), encoder `h264_videotoolbox` + AAC native. Không cần libass/drawtext vì chữ đi qua PNG (ADR-005). Spawn bằng `child_process.spawn` với mảng args, `-progress pipe:1`.
- **Consequences / trade-offs:** Crash/lỗ hổng demuxer cô lập khỏi UI (NFR-007, NFR-011); tuân thủ LGPL đơn giản (binary rời, người dùng thay được). Phải duy trì script build và CI gate `-buildconf`, phát hành nguồn + dòng configure + notice [RS Q1]. Overhead spawn/IPC nhỏ. (d) bị loại vì crash libav làm sập app và khó ký số [BS §2]. Patent H.264/AAC vẫn mở (OQ-004). Filter chỉnh màu phải có trong build LGPL (OQ-016).
- **Related requirements:** BR-006, NFR-007, NFR-009, AC-033, AC-034.

### ADR-003: Project JSON không phá huỷ, thời gian số nguyên µs, `schemaVersion`
- **Status:** Accepted — 2026-11-13, chủ sản phẩm duyệt trước P01
- **Context:** Q7 chọn 1 file JSON tham chiếu media gốc + relink theo fingerprint. Số thực giây tích luỹ sai số làm lệch cắt khung [BS §4.1].
- **Options considered:** (a) JSON + µs nguyên; (b) JSON + giây số thực; (c) JSON + chỉ số khung; (d) SQLite/gói thư mục có copy media.
- **Decision:** (a). Mọi thời gian là số nguyên µs (`*Us`); snap theo `round(n·1e6/fps)`. File có `schemaVersion` (bắt đầu 1), validate bằng JSON Schema khi mở, migrate tuần tự. Asset lưu `originalPath`, `relativePath`, `fingerprint`. Ghi atomic.
- **Consequences / trade-offs:** Chính xác khung, diff/test dễ, đổi fps project không mất dữ liệu như (c). Cần hàm chuyển đổi dùng chung và test biên (30 fps không chia hết 1e6). JSON không chống sửa tay → luôn validate. (d) nhân đôi dung lượng; "Collect files" để v2.
- **Related requirements:** FR-001-004, BR-001, BR-008, BR-013, NFR-006.

### ADR-004: Preview bằng proxy CFR + `<video>` Chromium + WebGL; export bằng `filter_complex` sinh từ hàm TS thuần
- **Status:** Accepted 2026-11-24 (owner)
- **Context:** Chromium không phát mọi codec/MOV; video điện thoại VFR làm lệch tiếng và `xfade` cần input CFR cùng res/pix_fmt/timebase [RS Q5]; preview phải ≥ 30 fps.
- **Options considered:** (a) proxy CFR 720p H.264 GOP ngắn + `<video>` + WebGL + Web Audio; (b) WebCodecs decode từng khung (H.264 trong Electron CHƯA XÁC MINH [RS câu hỏi 5]); (c) FFmpeg render khung preview gửi về renderer; (d) export bằng Chromium/Remotion.
- **Decision:** Preview (a); export: `compileExport()` thuần trong `shared/` sinh filter graph (`trim/setpts/fps/scale/format/xfade/concat/overlay/volume/afade/amix`) truyền inline qua `-filter_complex` (không ghi ra file), FFmpeg đọc **media gốc**; video chia đoạn, audio một lần, nối bằng concat demuxer `-c copy` (OQ-010). (b) là đường lui nếu seek không đạt (OQ-009).
- **Consequences / trade-offs:** Seek đều, phát được mọi codec, VFR được chuẩn hoá; tốn đĩa (cache LRU, OQ-017) và thời gian tạo proxy. Mỗi hiệu ứng viết 2 lần + golden test SSIM. Compiler test được bằng snapshot không cần FFmpeg; test tích hợp chạy FFmpeg thật trên clip vài giây. Hiệu năng graph lớn đã đo ở spike P00 (OQ-010 DECIDED 2026-11-24): một graph 5 phút mất 162,6 s (trượt AC-030) và 100 clip dùng 7,2 GB, nên export chạy theo đoạn video ~25 s ([20, 30] s) + audio một lần + nối `-c copy` (75,5 s, RSS đỉnh 0,89 GB cho 5 phút). Export theo đoạn đã cài ở P08 (`src/shared/export-compiler/segment-plan.ts`, `src/main/export/export-service.ts`, `src/main/jobs/run-job-steps.ts`); tester đo AC-030 58,0 s cho 5 phút 1080p30 và 100 clip 62,1 s với RSS đỉnh ffmpeg 361 MB (`plans/20261111-2311-video-editor-mvp/reports/tester-261124-t046-p08-verify.md`); chi tiết ở `docs/TECHNICAL_DESIGN.md` mục Export.
- **Related requirements:** FR-006, FR-013, FR-023-028, NFR-001-005.
- **Amendment 2026-11-24** (owner chọn phương án A, OQ-010):
  - Export render video theo đoạn ~25 s, mỗi đoạn trong [20, 30] s, biên nằm trên lưới khung, không bao giờ cắt giữa transition hoặc chữ.
  - Audio render một lần, đủ độ dài.
  - Các đoạn nối bằng concat demuxer `-c copy`: whitelist `concat,mov`, tên file tương đối, không dùng `-safe 0`.
  - Filter graph truyền inline qua `-filter_complex`, không đọc từ file, vì spawn policy từ chối `-/` và `*_script` (`src/main/ffmpeg/ffmpeg-spawn-policy.ts`, `validateFfmpegArgs`).
  - Bằng chứng: spike E4/E6 (`plans/20261111-2311-video-editor-mvp/reports/fullstack-developer-261112-spike-wave2-export.md`). Graph đơn 100 clip dùng 7,2 GB, 200 clip dừng giữa chừng; export theo đoạn đỉnh 0,89 GB.

#### ADR-004 Amendment 2026-11-26 (Accepted): khung tạm dừng/chụp đọc từ media gốc bằng chuỗi lọc của export
- **Status:** Accepted — 2026-11-26, chủ sản phẩm duyệt (T-011; chủ chọn phương án A ngày 2026-11-26, bản cụ thể A2 đã được duyệt)
- **Context:** Spike E3: proxy 720p phóng lên 1,5× cho min SSIM 0,8198; proxy 1080p q75 còn 0,9338 vì WebGL co ảnh bilinear còn export dùng swscale bicubic. ADR-001 điều kiện 1 yêu cầu khung tạm dừng ≥1080p và cùng bộ lọc co ảnh hai phía.
- **Options considered:**
  - (A1) Proxy 1080p cho cả phát lại: tốn đĩa 3-11×, chỉ khớp bộ lọc khi vẽ 1:1, phải đo lại E1/E2/AC-008/AC-010.
  - (A2) Giữ proxy 720p để phát/scrub; khung tạm dừng và khung chụp giải mã từ media gốc bằng ffmpeg với đúng chuỗi seek/`fps`/`trim`/`scale`/`pad` của export (`clipSourceChain`), ở kích thước đích, WebGL vẽ 1:1.
- **Decision:** (A2). Phát lại: không đổi (a) của ADR-004. Tạm dừng: hiện khung proxy ngay, sau debounce thay bằng khung gốc ở kích thước project. Chụp (`captureFrame`, golden): luôn dùng khung gốc ở kích thước preset; lỗi thì báo lỗi, không lùi về proxy. Kênh IPC mới `media:stillFrame` (`IPC_CONTRACT_VERSION` 3), đường dẫn chỉ lấy qua path guard, tối đa 1 tiến trình, huỷ khi thoát. AC-016 vẫn đo tới khung proxy đúng chỉ số; độ trễ khung gốc là số theo dõi, không phải AC.
- **Consequences / trade-offs:** Preview và export co ảnh cùng swscale từ cùng khung nguồn; SSIM chỉ còn chịu mất mát do nén export. Không thêm đĩa, không đổi proxy. Khung tạm dừng "nét lên" sau ~0,2-1 s (ước lượng); có thể lệch màu nhẹ khi thay khung (YUV→RGB của Chromium khác swscale). Thêm một kênh main đọc media gốc theo yêu cầu renderer (cần security review). Đường lui: nếu SSIM khung gốc vs export < 0,95 thì xét A1 với q75.
- **Related requirements:** NFR-004, AC-016, AC-017, AC-021, AC-026, AC-027; ADR-001 điều kiện 1.

### ADR-005: Một text rasterizer dùng chung cho preview và export
- **Status:** Accepted 2026-11-27, chủ sản phẩm duyệt (Amendment 2026-11-27: cách đốt chữ theo đoạn)
- **Context:** Chữ lệch vị trí/font giữa preview và export là nguồn sai khác chính (R-001). `drawtext` cần libfreetype + libharfbuzz, `subtitles` cần libass [RS Q4]. Export chạy theo đoạn (ADR-004 Amendment 2026-11-24). Khung tạm dừng/chụp đọc từ media gốc (Amendment 2026-11-26). Filter graph chỉ nhận số, kích thước hoặc enum (S-01, `src/shared/export-compiler/filter-option-schema.ts`). Input concat chỉ có whitelist `concat,mov`.
- **Options considered:** (a) canvas trong renderer vẽ chữ → texture (preview) và PNG (export), với 3 cách đặt PNG vào thời gian: (a1) 1 chuỗi ảnh ffconcat mỗi đoạn (cần whitelist `concat,image2`); (a2) `overlay enable=between(t,…)` (cần kiểu giá trị biểu thức trong schema S-01); (a3) mỗi khoảng hiện của một item là 1 input `image2` `-loop 1`, đặt thời gian bằng `concat` với khoảng `color=black@0`. (b) `drawtext`. (c) `subtitles`/libass.
- **Decision:** (a) với (a3). Font đóng gói: Be Vietnam Pro, Noto Sans, Noto Serif (OFL-1.1, Regular + Bold, ghim sha256), không dùng font hệ thống. Toạ độ chuẩn hoá 0..1 theo khung project. PNG cắt sát chữ, vẽ lại ở kích thước preset; gốc toạ độ (số chẵn) do một hàm dùng chung tính. Item hiện ở khung k khi `usToFrame(start) ≤ k < usToFrame(end)`; preview và export dùng cùng một hàm. Cue chồng nhau: hiện cue bắt đầu muộn nhất. Khung tạm dừng/chụp: chữ vẽ trên khung gốc. Khung chụp dùng bitmap riêng ở kích thước preset, đóng sau khi vẽ; nếu bitmap đã đóng thì báo lỗi `PREVIEW_OVERLAY_LOST`, không bỏ lớp im lặng.
- **Consequences / trade-offs:** WYSIWYG chữ gần như tuyệt đối. Build FFmpeg, whitelist và schema filter không đổi. Renderer phải sống tới khi `export:start` trả `jobId`, vì mọi PNG đi trong request; sau đó export không cần renderer vẽ thêm. Main kiểm PNG: id thuộc danh sách cần vẽ, không trùng, không thiếu, chữ ký + IHDR khớp, ≤ kích thước preset, ≤ 8 MiB/ảnh, ≤ 256 MiB tổng; ghi tuần tự. Mỗi khoảng hiện trong một đoạn là 1 input, tính vào trần 64 input video/đoạn: phụ đề rất dày cộng nhiều clip có thể bị từ chối `too-many-inputs` (chủ sản phẩm chấp nhận cho MVP, đo lại ở P14). `-loop 1` giải mã lại PNG mỗi khung (PNG nhỏ, đo ở P10). Emoji/ký tự ngoài font lấy font hệ thống; preview = export trên cùng máy, máy khác có thể khác. Không có hiệu ứng chữ động trong MVP. Phụ đề đặt cố định ở x 0,5, y 0,9, căn giữa; MVP không có vị trí riêng cho từng cue.
- **Giá trị trong code (ghi lại, không đổi quyết định):** vị trí phụ đề `SUBTITLE_POSITION` = `{ x: 0.5, y: 0.9, anchor: 'center' }` (`src/shared/text-overlay/overlay-geometry.ts:7`); text overlay mới tạo bắt đầu ở `{ x: 0.5, y: 0.5, anchor: 'center' }` (`src/renderer/features/text/text-commands.ts:33`), người dùng đổi được.
- **Related requirements:** FR-014..FR-018, NFR-004, AC-017..AC-021; ADR-004 Amendments 2026-11-24, 2026-11-26.

### ADR-006: Phân phối DMG + Developer ID + notarization + auto-update
- **Status:** Superseded (for personal-use builds) by ADR-007 — 2026-12-08. Quyết định (a) không được cài; chưa từng được duyệt (Proposed trước đó).
- **Context:** Q4: DMG tải trực tiếp, Mac App Store để sau. Developer ID bắt buộc notarize; tài khoản free không notarize được [RS Q2]. Quy tắc ký binary lồng CHƯA XÁC MINH ở nguồn Apple (OQ-003).
- **Options considered:** (a) DMG Developer ID + notarize + auto-update; (b) Mac App Store (sandbox, security-scoped bookmark, ký FFmpeg với entitlement kế thừa [BS Q4]); (c) DMG không ký.
- **Decision:** (a). Hardened runtime cho app và từng binary lồng, ký trong-ra-ngoài, notarize + staple trong pipeline phát hành; thử notarize từ tuần spike. Cơ chế update: OQ-008.
- **Consequences / trade-offs:** Cần Apple Developer Program 99 USD/năm, Account Holder tạo cert [RS Q2]; secret ký chỉ ở máy/CI phát hành. Không cần sandbox nên project dùng path thường; lên App Store sau phải đổi định dạng (bookmark).
- **Related requirements:** FR-031, NFR-010, NFR-014, AC-035, AC-042.

### ADR-007: Đóng gói dùng cá nhân: `.app` ký ad-hoc, cài cục bộ, không auto-update
- **Status:** Accepted 2026-12-08, chủ sản phẩm duyệt plan P13 (Q1-Q4, `plans/20261111-2311-video-editor-mvp/phase-13-packaging-signing-notarize-update.md`, mục "Owner duyệt"). Thay ADR-006 cho bản dùng cá nhân; ADR-006 chỉ còn đúng nếu BETO phát hành cho người khác.
- **Context:** BETO dùng cá nhân trên một máy (macOS 15.7.4, arm64): không dùng Developer ID nên không notarize; không có update feed (chủ sản phẩm, 2026-12-06, `src/main/update/update-service.ts`). Bản ký ad-hoc và bản cert tự ký đều không có Team ID, nên library validation của hardened runtime sẽ chặn nạp `Electron Framework` và các dylib FFmpeg; cách duy nhất giữ hardened runtime là entitlement `disable-library-validation`, mà audit 2026-11-13 cấm khi còn giả định có Team ID. Audit 2026-12-08 (`reports/security-auditor-261208-p13-hardened-runtime-off.md`): ACCEPT WITH CONDITIONS cho `hardenedRuntime: false`, và cho thử lại entitlement đó như phương án B.
- **Options considered:** (a) giữ ADR-006 (cần Developer Program); (b) script tự chép `Electron.app` (không thêm dependency, nhưng mất asar, asar integrity và fuses, phải tự viết ký trong-ra-ngoài); (c) electron-builder, target `dir`, ký ad-hoc, tự cài vào `/Applications`; (d) như (c) nhưng hardened runtime + `disable-library-validation` (phương án B, giữ làm thử nghiệm ở 13c).
- **Decision:** (c).
  - Công cụ: `electron-builder` 26.18.0 ghim chính xác, `electron` 45.3.0 ở `devDependencies` (`package.json`). `electron-builder.yml`: target `dir` arm64 (không DMG), `identity: "-"` (ad-hoc), `notarize: false`, `publish: null`, `minimumSystemVersion: "13.0"`.
  - D2: `hardenedRuntime: false`. Entitlements tường minh và rỗng (S-01): `entitlements` và `entitlementsInherit` đều trỏ `build/entitlements.empty.plist`; thiếu hai key này electron-builder dùng mẫu 3 entitlement, trong đó có `disable-library-validation`.
  - Electron fuses (`electronFuses` trong `electron-builder.yml`): `runAsNode` tắt, `enableCookieEncryption` bật, `enableNodeOptionsEnvironmentVariable` tắt, `enableNodeCliInspectArguments` tắt, `enableEmbeddedAsarIntegrityValidation` bật, `onlyLoadAppFromAsar` bật, `grantFileProtocolExtraPrivileges` tắt. Hook `afterPack` (`scripts/release/after-pack-remove-default-app.mjs`) xoá `default_app.asar` khỏi bản sao trong `dist/`.
  - `npm run verify:dist` kiểm bundle sau build và sau mỗi lần cài (chi tiết trong `docs/DEVELOPMENT_GUIDELINES.md`); không có `Resources/app-update.yml`.
  - Cài cục bộ: `scripts/release/install-local-app.mjs` cài vào `/Applications/BETO.app` (mặc định), lùi về `~/Applications/BETO.app` khi macOS từ chối (Q-B, không cấp quyền App Management cho terminal); bản cũ được chuyển sang `dist/app-backup/BETO-<version>.app`, nên rollback = cài lại thư mục đó; mọi bước đổi tên được hoàn tác ngược khi lỗi.
  - Không có update feed và không có updater: cập nhật = build lại + cài lại. `update:check`/`update:install` trả kết quả cố định (`docs/API_CONTRACT.md`, ghi chú 2026-12-09).
  - Tuỳ chọn, chưa làm (13c, `phase-13c-optional-self-signed-cert-and-hardened-runtime-trial.md`): (1) cert tự ký `BETO Local Signing`, truyền bằng SHA-1 (`BETO_SIGN_IDENTITY`) và ghim leaf ở `verify:dist` và install, chỉ khi hộp thoại hỏi quyền (TCC, keychain) gây phiền (Q3); (2) thử phương án B (hardened runtime + `allow-jit` + `disable-library-validation`, không bao giờ `allow-dyld-environment-variables` hay `get-task-allow`) trong tối đa 30 phút trên bản sao, chỉ chuyển nếu app chạy, preview và export được (Q-A).
- **Consequences / trade-offs:** Không cần Developer Program và không có secret ký trong repo. Bản build chỉ chạy trên máy build: không notarize, không phân phối cho người khác; macOS 13 chỉ kiểm tĩnh (`LSMinimumSystemVersion` và `minos` của FFmpeg/dylib), không có máy macOS 13 (Q4/D8). Không có hardened runtime: biến `DYLD_*` và việc gắn debugger có hiệu lực với tiến trình BETO (S-00, mức Low, chấp nhận); bù bằng fuses, asar integrity và `verify:dist` chạy lại sau cài. Ký lại ad-hoc đổi `cdhash` mỗi lần build, nên quyền TCC và mục keychain "BETO Safe Storage" có thể hỏi lại (lý do của 13c bước 1). Không có kênh cập nhật tự động.
- **Related requirements:** FR-031 (bị thu hẹp: không auto-update), NFR-010, NFR-014, AC-034, AC-035, AC-042; supersedes ADR-006.

### ADR-008: `beto-cli` chạy Electron không giao diện, chữ vẽ bằng một cửa sổ raster ẩn
- **Status:** Accepted — 2026-12-29, chủ sản phẩm duyệt (đề xuất 2026-12-27). Mã đã có (T-109, phase 01-02 của `plans/20261215-0735-beto-studio-fr-batch-1/`): `src/main/cli/`, `scripts/cli/beto-cli.mjs`, `src/preload/cli-raster-preload.ts`, `src/renderer/cli-raster/`.
- **Context:** Team video cần dựng project, kiểm tra và render MP4 mà không mở giao diện (FR-001 AC 3-5 của team video, `beto-exchange/feature-requests/`; không phải FR-001 của FRD). Export của app dùng `createExportService`, `compileExport` và spawn policy ở main; chữ và phụ đề đốt vào hình là PNG do rasterizer canvas trong renderer vẽ (ADR-005), nên một lệnh `render` cho project có chữ cần một renderer. Tham số dòng lệnh do người dùng gõ không được tới Chromium/Electron (cờ như `--remote-debugging-port` mở cổng debug). BETO đang mở cùng lúc không được mất trạng thái Chromium.
- **Options considered:** (a) Một entry main thứ hai của chính Electron (`out/main/cli.js`), khởi động bằng launcher Node đặt `--` trước tham số người dùng; chữ vẽ trong một `BrowserWindow` `show: false` dùng đúng rasterizer của ADR-005. (b) CLI Node thuần, vẽ chữ bằng skia/node-canvas: thêm phụ thuộc native và rasterizer thứ hai, phá ADR-005 (R-001: preview khác export); bị loại trong plan (quyết định D-b).
- **Decision:** (a).
  - Launcher `scripts/cli/beto-cli.mjs` chạy `electron out/main/cli.js -- <tham số>` với `shell: false`, bỏ `ELECTRON_RUN_AS_NODE` khỏi env, tạo thư mục `beto-cli-*` (mode 0700) làm `userData` tạm của Electron và xoá nó khi Electron thoát. Entry từ chối khởi động nếu thiếu `--` hoặc có cờ trước `--` (`cli-startup-guard.ts`), và chỉ tin `BETO_CLI_USER_DATA_DIR` khi đúng thư mục do launcher tạo.
  - `render` gọi `createExportService` của app, CLI không thêm filter, demuxer hay giá trị whitelist: file ra bằng file app xuất cho cùng project/preset/quality (golden `tests/golden/cli-render-matches-app-export.spec.ts`).
  - Cửa sổ raster ẩn chỉ tạo khi project có raster cần vẽ (`requiredRasterIds`), `show: false`, sandbox, `contextIsolation`, session riêng, preload riêng với hai lời gọi, hai kênh IPC (`cli-raster:job`, `cli-raster:result`) chỉ tồn tại lúc cửa sổ chạy và kiểm sender, huỷ ngay khi có ảnh; Dock ẩn. Project không chữ: không cửa sổ nào.
  - File tạm của render nằm trong thư mục của launcher, không phải `export-tmp` của app. Mã thoát `0/1/2/130`, launcher thêm `129` cho SIGHUP.
  - Chỉ chạy từ bản build trong repo (`out/`), không chạy từ `BETO.app` đã cài.
- **Consequences / trade-offs:** Giữ WYSIWYG chữ giữa app, preview và CLI, không thêm dependency. Đổi lại: có một cửa sổ Electron (không hiện) trong tiến trình CLI, khởi động Electron chậm hơn Node thuần, và bề mặt tấn công thêm (cửa sổ ẩn, hai kênh IPC) cần giữ đúng các rào ở trên (security-auditor đã soát phase 02: `plans/20261215-0735-beto-studio-fr-batch-1/reports/security-auditor-261217-t109-p02-cli-render.md`). Cờ Chromium chỉ bị chặn sớm nếu đi qua launcher; chạy thẳng Electron không có bảo đảm dọn thư mục tạm. Ctrl-C trong terminal gửi hai tín hiệu liền nhau nên Electron có thể chết trước khi in `JOB_CANCELLED` (xem `docs/API_CONTRACT.md`). Cho phép chạy từ `BETO.app` đã cài cần thêm một task và rà soát lại startup guard (hoãn trong plan).
- **Related requirements:** FR-001 AC 3-5 của team video (`beto-exchange`); ADR-005; ADR-002 (ffmpeg tiến trình riêng, không đổi).
