# Architecture Decision Records

> Owner: `solution-architect (proposes) / PM (accepts after human approval)` · Status: DRAFT v0.1 — 2026-11-11

ADR-001 **Accepted** ngày 2026-11-13 sau spike P00 (GO có điều kiện); ADR-002, ADR-003 **Accepted** cùng ngày (trước P01/P02). ADR-004 **Accepted** ngày 2026-11-24 (chủ sản phẩm duyệt, kèm Amendment 2026-11-24). ADR-005, ADR-006 vẫn **Proposed**: chưa code nào được phụ thuộc vào chúng cho tới khi chủ sản phẩm duyệt (CLAUDE.md §6). Nguồn: [BS] §2-§4, [RS] Q1-Q6 (đường dẫn trong `requirements/BRD.md`).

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
  1. Xem lại ADR-004/005 trước P07/P08. Khung tạm dừng đọc ≥1080p; preview và export co ảnh cùng một bộ lọc; đo lại E3 trong golden test P07.
  2. P08 export theo segment.
  3. Chỉnh lại `QUALITY_MAP` theo footage thật.
  4. Thumbnail/waveform sinh từ proxy.
  5. Ký + notarize thật (tiêu chí 5) trước P13.
  6. Xác nhận lại trên M1 8 GB trước P14.
- **Context:** Team 2-3 dev TS, không có dev C++/Rust (Q9). MVP macOS 13+ arm64, Windows ở v2 (Q2). Rủi ro lớn nhất là giao hàng và preview khớp export [BS §3].
- **Options considered:**
  - A. Electron 45.3.0 (Chromium 156) + React/TS + FFmpeg CLI: hợp kỹ năng nhất, cùng engine web trên mọi OS; bộ cài lớn (runtime zip darwin-arm64 121.100.277 B [RS Q6]).
  - B. Tauri 2.12.5 + Rust: vỏ nhỏ; webview macOS là WKWebView theo OS, WebCodecs đầy đủ chỉ từ Safari 26 [RS Q3]; cần Rust.
  - C. Qt/C++ + MLT 7.42.0: preview = export tự nhiên; team phải học C++, chậm 1,5-2× (ước lượng [BS]); module GPL bật mặc định trong CMake MLT [RS Q3].
  - D. Không build / fork Shotcut (GPLv3): mâu thuẫn Q1 (đóng mã).
- **Decision:** Chọn A, với điều kiện spike đạt **tiêu chí thoát**:
  1. Preview 2 track video 1080p30 (proxy) + 3 lớp chữ + 1 crossfade + nhạc nền trên M1 8 GB: ≥ 30 fps, rơi khung ≤ 5% trong 60 s.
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

### ADR-005: Một text rasterizer dùng chung cho preview và export
- **Status:** Proposed
- **Context:** Chữ lệch vị trí/font giữa preview và export là nguồn sai khác chính (R-001). `drawtext` cần libfreetype + libharfbuzz, `subtitles` cần libass [RS Q4] — mỗi cái tự layout chữ khác canvas.
- **Options considered:** (a) canvas trong renderer vẽ chữ → texture (preview) và PNG (export, `overlay enable=between`); (b) `drawtext`; (c) `subtitles`/libass (SRT → ASS).
- **Decision:** (a). Font đóng gói kèm app (OQ-007), toạ độ chuẩn hoá 0..1 theo khung project, vẽ lại ở độ phân giải preset khi export. Phụ đề gom thành 1 chuỗi ảnh ffconcat.
- **Consequences / trade-offs:** WYSIWYG chữ gần như tuyệt đối, build FFmpeg gọn hơn. Export phụ thuộc renderer còn sống để vẽ PNG trước khi spawn; nhiều cue → nhiều PNG (chấp nhận với ≤ vài trăm cue). Không có hiệu ứng chữ động trong MVP.
- **Related requirements:** FR-014, FR-018, NFR-004, AC-017, AC-021.

### ADR-006: Phân phối DMG + Developer ID + notarization + auto-update
- **Status:** Proposed
- **Context:** Q4: DMG tải trực tiếp, Mac App Store để sau. Developer ID bắt buộc notarize; tài khoản free không notarize được [RS Q2]. Quy tắc ký binary lồng CHƯA XÁC MINH ở nguồn Apple (OQ-003).
- **Options considered:** (a) DMG Developer ID + notarize + auto-update; (b) Mac App Store (sandbox, security-scoped bookmark, ký FFmpeg với entitlement kế thừa [BS Q4]); (c) DMG không ký.
- **Decision:** (a). Hardened runtime cho app và từng binary lồng, ký trong-ra-ngoài, notarize + staple trong pipeline phát hành; thử notarize từ tuần spike. Cơ chế update: OQ-008.
- **Consequences / trade-offs:** Cần Apple Developer Program 99 USD/năm, Account Holder tạo cert [RS Q2]; secret ký chỉ ở máy/CI phát hành. Không cần sandbox nên project dùng path thường; lên App Store sau phải đổi định dạng (bookmark).
- **Related requirements:** FR-031, NFR-010, NFR-014, AC-035, AC-042.
