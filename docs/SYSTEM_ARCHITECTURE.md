# System Architecture

> Owner: `solution-architect` · Status: DRAFT v0.1 — 2026-11-11

Mọi quyết định ở đây là **Proposed** (`docs/ARCHITECTURE_DECISIONS.md`), chờ spike 1 tuần. Nguồn fact: [BS] = `plans/20261111-2311-video-editor-mvp/reports/brainstormer-261111-video-editor-stack-options.md`, [RS] = `.../researcher-261111-video-editing-engine-facts.md`.

## Summary (for the owner)
- App desktop đơn máy, không server. Vỏ Electron 45 (Chromium 156 [RS Q6]) + UI React/TypeScript.
- FFmpeg 9.0.2 bản LGPL tự build, chạy **tiến trình riêng** (`ffmpeg`, `ffprobe`): crash FFmpeg không kéo sập UI (ADR-002).
- Project = 1 file JSON, thời gian số nguyên µs, có `schemaVersion` (ADR-003).
- Preview: proxy CFR + `<video>` Chromium + WebGL ghép lớp + Web Audio. Export: hàm TS thuần sinh `filter_complex` cho FFmpeg (ADR-004).
- Chữ/phụ đề vẽ bằng **một** rasterizer dùng chung cho preview và export (ADR-005).
- Có cửa vào thứ hai không giao diện, `beto-cli` (T-109): cùng main process và cùng đường export, chạy từ bản build trong repo; chữ vẽ trong một cửa sổ ẩn không bao giờ hiện (ADR-008, Accepted 2026-12-29).
- Đóng gói dùng cá nhân: `.app` ký ad-hoc cài cục bộ, không DMG, không notarize, không update feed (ADR-007, Accepted 2026-12-08; thay ADR-006 DMG + Developer ID + notarize + auto-update cho bản dùng cá nhân).
- Rủi ro chính: preview khác export (R-001), preview < 30 fps (R-003), VFR lệch tiếng (R-004), lọt GPL (R-002).

## Context diagram

```mermaid
flowchart LR
  User[Creator vlog] -->|dựng, xem, export| App[BETO]
  App -->|đọc, không ghi| Media[(Media gốc trên đĩa)]
  App -->|đọc/ghi| ProjectFile[(Project .beto.json)]
  App -->|ghi| Mp4[(MP4 / SRT xuất ra)]
  Builder[Chủ sản phẩm] -->|npm run dist, verify:dist, install-local-app| App
  VideoTeam[Agent / script] -->|node scripts/cli/beto-cli.mjs| Cli[beto-cli]
  Cli -->|đọc media, ghi project/MP4| ProjectFile
  Cli -->|ghi| Mp4
```

## Containers and components

```mermaid
flowchart TB
  subgraph Electron App
    subgraph Renderer[Renderer - sandbox, contextIsolation]
      UI[React UI: media bin, timeline, inspector, export dialog]
      Store[Timeline store + command history undo/redo]
      Preview[Preview engine: video pool + WebGL compositor + Web Audio mixer]
      Raster[Text rasterizer - canvas]
    end
    Preload[Preload: contextBridge, typed IPC API]
    subgraph Main[Main process - Node]
      IPC[IPC router + validation]
      ProjectSvc[Project service: open/save/autosave/migrate]
      MediaSvc[Media service: probe, fingerprint, relink]
      JobRunner[FFmpeg job runner: queue, progress, cancel]
      Compiler[Export compiler - pure TS, shared/]
      Cache[Cache manager: proxy, thumbs, waveform]
      Settings[Settings + recent projects]
      Updater[Update stub - khong co feed, tra ket qua co dinh]
    end
    subgraph CliEntry["beto-cli (out/main/cli.js, khong co UI)"]
      CliMain[cli-main: capabilities, validate, import, render]
      RasterHost[Cua so raster an, tao chi khi project co chu]
    end
  end
  FF[ffmpeg / ffprobe child processes - LGPL 9.0.2]
  UI --> Store --> Preview
  Preview --> Raster
  UI -->|window.api.*| Preload --> IPC
  IPC --> ProjectSvc & MediaSvc & JobRunner & Settings & Updater
  JobRunner --> Compiler
  JobRunner -->|spawn| FF
  MediaSvc --> Cache
  JobRunner --> Cache
  CliMain -->|dung lai export service, job runner, compiler| JobRunner
  CliMain --> RasterHost --> Raster
```

| Thành phần | Trách nhiệm | Không làm |
|---|---|---|
| Renderer | UI, state timeline, undo/redo, preview realtime, vẽ chữ ra PNG | Truy cập file/Node trực tiếp |
| Preload | Expose đúng API trong `docs/API_CONTRACT.md` qua `contextBridge` | Logic nghiệp vụ |
| Main | File I/O, validate + migrate project, spawn FFmpeg, cache, update | Render UI, giải mã video |
| Export compiler (`shared/`) | Hàm thuần `compileExport(input) → Result<ExportPlan>` (`ExportPlan` = `{audio, segments[], mux, extraFiles, durationUs}`; mỗi pass có `inputs`, `filterGraph` truyền inline qua `-filter_complex`, `outputArgs`); video chia đoạn ~25 s, audio một lần, mux `-c copy` (`src/shared/export-compiler/compile-export.ts`) | I/O, spawn |
| `beto-cli` (`src/main/cli/`) | Cửa vào dòng lệnh: `capabilities`, `validate`, `import`, `render`; stdout JSON, stderr JSON lỗi, mã thoát `0/1/2/130`. `render` gọi `createExportService` của app; cửa sổ raster ẩn chỉ để chạy rasterizer chữ | Đi qua `window.api`/router IPC của app, hiện cửa sổ, ghi `userData` của BETO đang mở |
| `ffmpeg`/`ffprobe` | Probe, proxy, thumbnail, waveform, export | Chạy trong tiến trình app |

Thư mục mã đề xuất (planner chốt ở T-006): `src/main/`, `src/preload/`, `src/renderer/`, `src/shared/` (types project, IPC contract, export compiler, time utils).

Cửa vào `beto-cli` (T-109) gồm các file sau; build bằng `electron.vite.config.ts` (thêm input `cli` cho main, `cli-raster` cho preload và renderer):
- `scripts/cli/beto-cli.mjs`: launcher Node, chạy `electron out/main/cli.js -- <tham số>`, tạo thư mục `beto-cli-*` làm `userData` tạm, chuyển tiếp tín hiệu, xoá thư mục khi Electron thoát. Cách chạy được hỗ trợ duy nhất.
- `out/main/cli.js` (nguồn `src/main/cli/cli-main.ts`): parse tham số (`cli-args.ts`), từ chối khởi động sai (`cli-startup-guard.ts`), điều phối lệnh, thoát bằng `app.exit`.
- `src/main/cli/cli-raster-host.ts` + preload `src/preload/cli-raster-preload.ts` (`out/preload/cli-raster.js`) + trang `src/renderer/cli-raster/` (`cli-raster.html`, `cli-raster-page.ts`): cửa sổ ẩn vẽ chữ/phụ đề bằng rasterizer của app.
Thiết kế chi tiết: `docs/TECHNICAL_DESIGN.md`, mục "beto-cli render (headless)"; giao diện lệnh: `docs/API_CONTRACT.md`, mục "beto-cli". CLI chỉ chạy từ bản build trong repo (`out/`), chưa chạy từ `BETO.app` đã cài.

## Deployment view
- Đóng gói (ADR-007, `electron-builder.yml`): `.app` arm64 trong `dist/mac-arm64/BETO.app` (target `dir`, không DMG), `minimumSystemVersion` 13.0 (BR-012), bằng electron-builder 26.18.0. Lệnh build, kiểm và cài: `docs/DEVELOPMENT_GUIDELINES.md`, mục "Release build, verify and local install". Không có update feed: `update:check` luôn `available: false` (`docs/API_CONTRACT.md`).
- Binary lồng: `Contents/Resources/bin/ffmpeg`, `ffprobe` (tự build, dynamic link, LGPL); kèm `licenses/FFmpeg-LGPL.txt`, `ffmpeg-configure.txt`, link nguồn (NFR-009).
- Ký (ADR-007): ad-hoc (`identity: "-"`), `hardenedRuntime: false`, entitlements rỗng (`build/entitlements.empty.plist`), không notarize; Electron fuses bật qua `electronFuses`. Cert tự ký + ghim leaf và hardened runtime thử nghiệm là tuỳ chọn 13c, chưa làm. Developer ID + notarize (ADR-006) chỉ áp dụng nếu sau này phát hành cho người khác.
- Dữ liệu cục bộ (chi tiết `database/DATABASE_DESIGN.md`):
  - `~/Library/Application Support/<App>/`: `settings.json`, `recent-projects.json`, `autosave/`, `logs/`.
  - `~/Library/Caches/<App>/`: `proxies/`, `thumbs/`, `waveforms/`, `export-tmp/` (thư mục `export-XXXXXX` của từng export; phần còn sót lại sau crash chỉ được dọn lúc khởi động bởi `src/main/export/export-tmp-sweep.ts`, `cache:clear` không động đến).
- Cập nhật: không có feed và không tải bản mới (ADR-007); cập nhật = build lại và cài lại bằng `scripts/release/install-local-app.mjs`, bản cũ nằm ở `dist/app-backup/`. Kế hoạch cũ (feed HTTPS, bản tải có chữ ký hợp lệ, FR-031, OQ-008) thuộc ADR-006.
- Build FFmpeg: script tái lập trong repo, ghim tag `n9.0.2`, CI kiểm `ffmpeg -buildconf` không có `--enable-gpl`/`--enable-nonfree` (AC-034).

## Cross-cutting concerns (security, logging, config, observability)
- **Bảo mật:**
  - `BrowserWindow`: `sandbox: true`, `contextIsolation: true`, `nodeIntegration: false`, CSP chặn script ngoài, chặn `window.open`/navigation (AC-039).
  - Renderer nạp từ scheme riêng có đặc quyền `app://beto/` (chỉ phục vụ file trong bundle renderer), KHÔNG từ `file://`: dưới `file://` CSP `'self'` khớp mọi URL `file:` ⇒ renderer bị chiếm đọc được mọi file (audit S-01, 2026-11-13). IPC chỉ nhận từ main frame của cửa sổ chính, origin đúng `app://beto`.
  - Hai scheme `app` và `beto-media` chỉ được đăng ký (`protocol.handle`) trên session riêng `persist:beto` (`src/main/window/beto-session.ts`), và chỉ cửa sổ chính dùng session đó (`webPreferences.session`). Không đăng ký trên `defaultSession`. Lý do: Electron 45 không áp CORS cho response của `protocol.handle`, nên rào thật là "không session nào khác phân giải được scheme" (audit P04 S-01), không phải header `Access-Control-Allow-Origin`. Cửa sổ thêm sau này (trợ giúp, updater: P13) phải có session riêng không đăng ký hai scheme này; không mở cửa sổ thứ hai trong `defaultSession` khi `beto-media` còn đăng ký ở đó. Cả hai session đều từ chối mọi permission (`denyAllPermissions`); event job (`sendToRenderer`) chỉ gửi tới cửa sổ chính.
  - `beto-media://` chỉ phục vụ file trong thư mục dẫn xuất của cache (proxies, thumbs, waveforms), không bao giờ file gốc hay file khác trong thư mục đã cấp quyền đọc (`src/main/media/media-protocol-handler.ts`).
  - Path guard tách quyền đọc/ghi: `resolveAllowed(p, 'read'|'write')` trả đường dẫn chuẩn hoá; handler PHẢI dùng giá trị trả về, mở file với `O_NOFOLLOW` + `fstat` (file thường). Media import chỉ có quyền đọc; ghi chỉ vào đúng file từ hộp thoại lưu/export hoặc thư mục cache/autosave. Quyền của project cũ bị xoá khi `project:open`/`project:recover` kế tiếp thành công, hoặc khi cửa sổ đóng (chưa có kênh `project:close`). Thư mục người dùng chọn để relink (`dialog:pickFolder`) không phải quyền đọc, cũng không bao giờ thành quyền ghi hay quyền mở project: main chỉ đăng ký nó làm search root dùng một lần (`allowSearchRoot`, audit P06 S-01), `media:relinkSearch` lấy nó một lần bằng `takeSearchRoot` (khớp đúng đường dẫn chuẩn hoá, lấy xong là mất) và chỉ file khớp đúng fingerprint mới nhận `allowRead` (`src/main/security/path-guard.ts`, `src/main/media/relink-service.ts`). `resolveAllowed` không đọc danh sách search root, nên file trong thư mục đó không nhập, không băm được. `allowReadDirectory` (quyền đọc đệ quy) còn trong `path-guard.ts` nhưng không có nơi gọi trong code production; chỉ test còn dùng, xoá ở T-034. Việc tìm có trần (20 000 file, 50 000 thư mục, độ sâu 32, 120 s), một lần tìm tại một thời điểm, bỏ qua symlink, thư mục con trên thiết bị khác và file trong thư mục cache; chi tiết ở `docs/API_CONTRACT.md` (ghi chú 2026-11-20).
  - Preview engine (`src/renderer/preview-engine/`) chỉ nạp `<video>` từ URL `beto-media://local/...` của proxy (qua `fromMediaUrl`), nên không có đường đọc file gốc từ renderer. Preview chỉ ghi console ở một chỗ (`preview-engine/report-code.ts`), và chỉ ghi mã lỗi.
  - Main validate mọi payload IPC bằng schema; path chỉ chấp nhận path từ hộp thoại hệ thống, từ project đang mở, hoặc trong thư mục app data/cache.
  - Spawn FFmpeg bằng mảng args (không qua shell); filter graph ghi ra file tạm, không nối chuỗi lệnh shell.
  - FFmpeg build chỉ bật demuxer/protocol cần thiết (không `hls`/`dash`/mạng, không filter `movie`/`amovie`); lúc spawn thêm `-nostdin -protocol_whitelist file,pipe -format_whitelist <danh sách>` (audit S-05).
  - Media không tin cậy chỉ được giải mã trong `ffmpeg`/`ffprobe` (tiến trình riêng) hoặc Chromium sandbox [BS §4.2].
  - Không có tài khoản, không có secret lúc chạy. Secret ký số chỉ ở máy/CI phát hành.
- **Logging:** log xoay vòng trong `logs/` (main + stderr FFmpeg cắt gọn); không ghi nội dung chữ/phụ đề người dùng ở mức info. Log lỗi chỉ mang mã (`errorCode()` ở `src/main/jobs/error-code.ts`: errno, hoặc tên lỗi), không mang `message`/stack/path. FFmpeg của job chạy với `-v error`; dòng metadata của file nguồn (title, comment, vị trí) bị bỏ khỏi log (`redactFfmpegStderrTail`). Quy ước chi tiết: `docs/DEVELOPMENT_GUIDELINES.md`. Nút "Mở thư mục log" để gửi khi báo lỗi.
- **Config:** `settings.json` (ngôn ngữ, giới hạn cache, chất lượng export mặc định, autosave interval). Không có biến môi trường bắt buộc.
- **Observability:** không telemetry trong MVP (offline, BR-007). Chỉ số hiệu năng đo bằng bộ test spike/benchmark, không thu từ người dùng.
- **Độ bền dữ liệu:** ghi project theo kiểu atomic (ghi file tạm → `fsync` → rename); autosave ≤ 30 s (FR-002).
- **Giấy phép:** About box + thư mục `licenses/` liệt kê FFmpeg, Electron/Chromium, font OFL (OQ-007).
