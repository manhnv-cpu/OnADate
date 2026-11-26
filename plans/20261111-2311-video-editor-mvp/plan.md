# Plan T-006 — BETO MVP (bundle ID `vn.beto.editor`, macOS 13+ arm64)
**Mục tiêu:** app dựng vlog ~5 phút (Electron 45.3.0 + React/TS + FFmpeg 9.0.2 LGPL CLI tiến trình riêng) đạt AC-001..AC-042; 3 dev TS, ~12 tuần. Spike P00 quyết định ADR-001 trước mọi code sản phẩm.
**Nguồn chuẩn:** `PROJECT_STATUS.md` (Scope, T-003 Q0-Q9, R-001..R-004) · `requirements/` · `docs/` (ADR-001 Accepted 2026-11-13, ADR-002..006 Proposed, `API_CONTRACT.md`) · `database/` · `reports/` (BS, RS). Chỉ chạy sau T-007; P01+ chỉ chạy khi P00 = GO.
## Kiến trúc
renderer (React · `project-store` + undo · preview: `<video>` proxy → WebGL + Web Audio · text-rasterizer) ⇄ `window.api` (IPC v1, freeze ở P01) ⇄ main (project · media/jobs/cache · export · updater) ⇄ spawn `ffmpeg`/`ffprobe` LGPL. `compileExport()` thuần ở `src/shared/export-compiler/`. Mỗi hiệu ứng = 1 preview pass + 1 export stage cùng công thức, khoá bằng golden SSIM (R-001).
## Lệnh — script `package.json` (P01 tạo; P00/P02 đã gọi thẳng `bash`/`node`)
`npm run lint` · `typecheck` · `test:unit` · `test:integration` (FFmpeg thật; `test:integration`/`test:e2e`/`test:perf` chạy dưới `run-awake.mjs` = `caffeinate -i`) · `test:e2e` · `test:golden` · `test:perf` (M2 với hệ số an toàn ≥ 1,4; xác nhận M1 8 GB trước RC) · `e2e:locked -- <args>` / `perf:locked -- <args>` (= `test:e2e`/`test:perf` giữ khoá `out/`, `with-out-lock.mjs`; dùng từ P08) · `gate:release` (cổng cuối: dọn `out/` + build + `check:test-hooks`) · `ffmpeg:build` · `ffmpeg:check-license` · `fixtures:gen` · `dev` · `build` · `dist` · `verify:dist`.
## Phases (`F/` = `src/renderer/features/`, `P/` = `src/renderer/preview-engine/passes/`, `S/` = `src/shared/export-compiler/stages/`)
| # | Phase | Owns (độc quyền trong nhóm chạy cùng) | Depends | Effort | Rollback | Status |
|---|---|---|---|---|---|---|
| 00 | [Spike ADR-001](phase-00-spike-adr-001-gate.md) | `spike/**`, báo cáo spike | — | L (5 ngày, 2 dev) | bỏ `spike/` | done 2026-11-13 — GO có điều kiện ([báo cáo](reports/fullstack-developer-261113-spike-adr001-results.md)) |
| 01 | [Scaffold + contract + CI](phase-01-scaffold-shared-contract-ci.md) | config gốc, `ci-verify.yml`, `src/preload/**`, `src/main/{index,window,ipc,security,paths,logging,test-hooks}`, stub `src/main/*/*-ipc.ts`, `src/shared/{ipc-*,app-error,time,dnd-mime,media-url}.ts`, `src/shared/project/**`, `src/renderer/{app,state,i18n,test-hooks}/**`, `F/inspector/**`, `tests/support/**` | 00 GO | L (2 dev × 1 tuần) | revert MR | done 2026-11-14 |
| 02 | [FFmpeg LGPL + fixtures](phase-02-ffmpeg-lgpl-build-and-fixtures.md) | `scripts/{ffmpeg,fixtures}/**`, `licenses/ffmpeg/**`, `ffmpeg-build.yml` | 00 GO | M | revert + `rm -rf vendor/ffmpeg` | done 2026-11-14 |
| 03 | [Project persistence](phase-03-project-persistence-autosave-recent.md) | `src/main/{project,settings}/**`, `src/shared/project-migrations/**`, `F/project/**` | 01 | M | revert | pending |
| 04 | [Media + jobs + cache](phase-04-media-import-jobs-proxy-cache.md) | `src/main/{jobs,ffmpeg,cache}/**`, `src/main/media/**` trừ `relink-*`, `F/media-bin/**` | 01, 02 | L | revert + xoá cache | pending |
| 05 | [Timeline editing](phase-05-timeline-editing.md) | `F/timeline/**` | 01 | L | revert | pending |
| 06 | [Relink](phase-06-media-relink.md) | `src/main/media/relink-*`, `F/relink/**` | 03, 04 | S | revert | pending |
| 07 | [Preview engine](phase-07-preview-engine.md) | `src/renderer/preview-engine/**`, `F/preview/**` | 03, 04 | L | revert | pending |
| 08 | [Export core](phase-08-export-pipeline-core.md) + [segment](phase-08-segment-export.md) + [security](phase-08-security-requirements.md) | `src/shared/export-compiler/**`, `src/shared/export-presets.ts`, `src/main/export/**`, `F/export/**`, `tests/support/av-sync.ts`, `src/main/jobs/run-job-steps.ts`; chỉ thêm: `src/main/jobs/{job-errors,job-finalize,job-types,job-runner}.ts`; test: `tests/integration/export/**`, `tests/unit/main/export/**`, `tests/unit/main/jobs/{job-finalize-typed-error,run-job-steps,job-runner-steps}.test.ts`, `tests/e2e/export/**`, `tests/perf/{export-time,export-100-clips}.spec.ts` | 03, 04, T-021 | L + M (đoạn) | revert | pending |
| 09 | [Golden harness + e2e](phase-09-golden-ssim-harness-integration.md) (refresh 2026-11-26) | `tests/golden/**`, `tests/e2e/integration/**`, `tests/{unit,integration}/golden/**`, 1 dòng include `tsconfig.node.json` | 05, 06, 07, 08; cổng T-025 (M1) + chủ sản phẩm duyệt; ca nền 1080p cần T-011 | S (+ ca nền sau T-011) | xoá file tạo mới + dòng include | pending |
| 10 | [Text + SRT](phase-10-text-subtitles-shared-rasterizer.md) | `src/renderer/text-rasterizer/**`, `src/shared/srt/**`, `src/main/subtitle/**`, `F/{text,subtitles}/**`, `assets/fonts/**`, `P/overlay-pass.ts`, `S/overlay-stage.ts`, `F/export/collect-export-rasters.ts` | 09 | L | revert | pending |
| 11 | [Audio](phase-11-audio-mix-gain-detach-fade.md) | `F/audio/**`, `preview-engine/audio/audio-gain-plan.ts`, `S/audio-gain-stage.ts` | 07, 08 | M | revert | pending |
| 12 | [Màu + chuyển cảnh](phase-12-color-adjust-and-transitions.md) | `F/effects/**`, `P/{color-adjust,transition}-pass.ts`, `S/{color-adjust,transition}-stage.ts` | 09 | M | revert | pending |
| 13 | [Đóng gói + ký + update](phase-13-packaging-signing-notarize-update.md) | `electron-builder.yml`, `build/**`, `scripts/release/**`, `release.yml`, `src/main/{app,update}/**`, `F/{about,update}/**`, `tests/release/**` | 02, 04 | M | trỏ feed về bản trước | pending |
| 14 | [i18n/UX + usability + perf cuối](phase-14-i18n-ux-polish-usability-perf.md) | `F/{settings,notifications}/**`, `testing/usability/**`; sửa tuần tự file đã xong | 10, 11, 12, 13 | M (3 dev × 4 ngày) | revert | pending |
## Phụ thuộc (acyclic) và chiến lược chạy
P00 →(GO) P01, P02 · P01 → P03, P05 · P01+P02 → P04 · P03+P04 → P06, P07, P08 · P02+P04 → P13 · P05+P06+P07+P08 → P09 · P07+P08 → P11 · P09 → P10, P12 · P10+P11+P12+P13 → P14
Tuần 1 P00 · T2 {P01 ‖ P02} · T3-4 {P03 ‖ P04 ‖ P05} · T5-6 {P06→P13 ‖ P07 ‖ P08} · T7 {P09 ‖ P11} · T7-9 {P10 ‖ P11 ‖ P12} · T10 P14 · T11-12 dự phòng + RC. Nhóm `{}` không chung file, không phụ thuộc runtime; điểm cắm là file stub do phase trước tạo (P07/P08 tạo `P/*`, `S/*`; P01 tạo stub `*-ipc.ts`, glob `F/*/inspector-section.tsx`, `F/*/toolbar-actions.ts`, `F/*/locales/*.json`).
## AC coverage (tên test đầy đủ trong file phase)
| AC | Phase / task | Kiểm chứng |
|---|---|---|
| AC-001, AC-002, AC-003, AC-004, AC-041 | P03 | `npm run test:unit -- tests/unit/main/project` + `npm run test:e2e -- tests/e2e/project` |
| AC-005, AC-006 | P06 | `npm run test:integration -- tests/integration/relink` + `npm run test:e2e -- tests/e2e/relink` |
| AC-007, AC-011 | P05 | `npm run test:unit -- tests/unit/renderer/timeline` |
| AC-008, AC-009 | P04 (ngưỡng: P00 đo, P14 chốt) | `npm run test:integration -- tests/integration/media` (ffprobe proxy CFR) + `npm run test:perf -- tests/perf/media-derived.spec.ts` |
| AC-010 | P04 cache + P09 hiển thị + P14 thời gian | `npm run test:e2e -- tests/e2e/integration/thumbnails-waveform.spec.ts` |
| AC-012, AC-013, AC-014 | P05 (state) + P08 (export, bước 7 + S9) | `npm run test:integration -- tests/integration/export/frame-accuracy.test.ts tests/integration/export/segment-seams.test.ts` (đọc mã khung, cả mối nối đoạn) |
| AC-015, AC-016 | P00 cổng → P07 → P14 bản đủ chữ | `npm run test:perf -- tests/perf/preview-playback.spec.ts` trên M1 8 GB |
| AC-017, AC-021 | P10 | `npm run test:golden -- tests/golden/text-subtitles.spec.ts` (SSIM ≥ 0,95) |
| AC-018, AC-019, AC-020 | P10 | `npm run test:unit -- tests/unit/shared/srt` + `npm run test:e2e -- tests/e2e/subtitles` |
| AC-022, AC-023, AC-024, AC-025 | P11 | `npm run test:integration -- tests/integration/audio` (`volumedetect` + giải mã PCM tính RMS trong JS; `astats` đã bỏ ở T-014) |
| AC-026, AC-027, AC-028 | P12 | `npm run test:golden -- tests/golden/effects-transitions.spec.ts` + `npm run test:integration -- tests/integration/transitions` |
| AC-029, AC-031 | P08 | `npm run test:integration -- tests/integration/export/presets-quality.test.ts` (ffprobe, bitrate) |
| AC-030 | P00 đo → P08 (bước 10 + S10) → P14 | `npm run perf:locked -- tests/perf/export-time.spec.ts` (M2; M1 ở T-025/P14) |
| AC-032, AC-033 | P08 (job runner P04 + `steps`) | `npm run e2e:locked -- tests/e2e/export` + `npm run test:integration -- tests/integration/export/segment-cleanup.test.ts` |
| AC-034 | P02 gate CI + P13 About/bundle | `npm run ffmpeg:check-license` + `npm run test:e2e -- tests/e2e/about` + `npm run verify:dist` |
| AC-035, AC-042 | P13 | `npm run verify:dist` + checklist máy sạch + `tests/release/update-flow-runbook.md` |
| AC-036, AC-037 | P08 (+ proxy CFR P04) | `BETO_LONG=1 npm run test:integration -- tests/integration/export/av-sync.test.ts` (qua mọi mối nối đoạn); cổng cuối P08 `npm run gate:release` |
| AC-038 | P14 | 5 người dùng mới làm `testing/usability/standard-edit-task.md`; quan sát ≥ 4/5 xong ≤ 10 phút |
| AC-039 | P01 | `npm run test:e2e -- tests/e2e/security/web-preferences.spec.ts` |
| AC-040 | P00 đo → P03 mở + P05 kéo → P14 | `npm run test:perf -- tests/perf/project-scale.spec.ts` |
## Quyết định planner chốt (chỗ docs để ngỏ; T-007 duyệt)
- D1 `electron-vite` + `electron-builder` + `electron-updater` (OQ-008). Khuyến nghị: chọn, một công cụ cho build/ký/notarize/update. Hệ quả nếu chọn sai: chuyển Forge tốn ~3 ngày ở P13. Độ tin cậy: trung bình.
- D2 Test: Vitest (unit/integration) + Playwright `_electron` (e2e/golden/perf). Khuyến nghị: chọn. Hệ quả nếu chọn sai: viết lại harness e2e ~2 ngày. Độ tin cậy: cao.
- D3 Store tự viết (`useSyncExternalStore` + immer patches cho undo) + `ajv` (JSON Schema 2020-12, payload IPC). Khuyến nghị: chọn, ít phụ thuộc. Hệ quả nếu chọn sai: undo tốn RAM với project 200 clip. Độ tin cậy: trung bình.
- D4 CI GitHub Actions (origin là GitHub): `ubuntu-latest` cho lint/typecheck/unit; `macos-15` cho FFmpeg/integration/e2e nếu VideoToolbox chạy trên runner (P00 bước 17), nếu không → runner tự host M1. Khuyến nghị: chọn. Hệ quả nếu chọn sai: integration đỏ giả trên CI. Độ tin cậy: thấp.
- D5 Mặc định OQ: proxy 720p mọi clip video + proxy AAC cho audio (OQ-006), WebCodecs không dùng (OQ-009), FFmpeg 9.0.2 (OQ-011), SRT UTF-8/UTF-16 BOM (OQ-012), VI+EN (OQ-015), LRU 20 GB (OQ-017). Khuyến nghị: theo "Suggested default" của BA. Hệ quả nếu chọn sai: sửa 1 hằng số/phase. Độ tin cậy: trung bình.
- D6 Crossfade/xfade theo ADR-004; export đọc input bằng `-ss/-t` từng clip + `fps` ép CFR. Kết quả P00 (2026-11-13): E6 cho thấy 100 clip bị swap và 200 clip treo; E4 export graph đơn mất 162,6 s ⇒ **P08 bắt buộc export theo segment** (OQ-010): segment 20 s + concat copy đo được 75,5 s cho 5 phút. OQ-010 chốt 2026-11-24 (chủ sản phẩm duyệt P08): đoạn video ~25 s trong [20, 30] s tránh chữ/cue/transition, audio render 1 lần toàn timeline, nối concat demuxer `-c copy` (`phase-08-segment-export.md`). Độ tin cậy: cao (số đo M2).
## Rủi ro chính
- R-003 → P00 NO-GO: dừng P01-P14, chủ sản phẩm chọn engine native hoặc Qt/MLT (phase-00 "Go / no-go rule").
- R-001 → mỗi hiệu ứng có golden SSIM; `eq` có thể là GPL (OQ-016) → công thức màu LGPL khác, shader phải khớp không gian YUV.
- R-002 → `ffmpeg:check-license` chặn CI ở P02 và kiểm lại bundle ở P13. R-004 → proxy CFR (P04) + `fps` trong export + test AV sync 60 phút (P08).
- Lịch: 2 dev thay 3 → ~15 tuần hoặc cắt nhóm Should (FR-017, 022, 023, 025, 030, 031).
## Câu hỏi cho chủ sản phẩm — ĐÃ TRẢ LỜI 2026-11-12 (T-007), xem mục "Owner decisions" trong `PROJECT_STATUS.md`
**Chốt:** Q1 có Developer ID; máy đo = M2 macOS 15 (hệ số an toàn ≥ 1,4), macOS 13 test trên máy ảo · Q2 3 dev · Q3 thêm `registerDroppedFiles` · Q4 bucket HTTPS tĩnh · Q5 tên **BETO**, bundle ID **`vn.beto.editor`** (sản phẩm cá nhân) · Q6 Be Vietnam Pro, Noto Sans, Noto Serif · Q7 `BETO_REAL_MEDIA_DIR` ngoài git.
- Q1 Tài khoản Apple Developer (Account Holder) + MacBook Air M1 8 GB + 1 máy macOS 13 sạch có trong tuần 1? Khuyến nghị: có trước ngày 1 spike. Hệ quả nếu chọn sai: E5/AC-035 BLOCKED, rủi ro notarize dồn về P13. Độ tin cậy: cao.
- Q2 Team 3 hay 2 dev? Khuyến nghị: 3 (plan tính 3). Hệ quả nếu chọn sai: trễ ~3 tuần. Độ tin cậy: trung bình.
- Q3 Contract v1 thiếu đường kéo-thả từ Finder (FR-005; sandbox cần `webUtils.getPathForFile`). Khuyến nghị: thêm `window.api.registerDroppedFiles(files)` trước khi freeze ở P01, cập nhật Changelog contract. Hệ quả nếu chọn sai: chỉ import qua hộp thoại, FR-005 thiếu một nửa. Độ tin cậy: cao.
- Q4 Host feed update + mã nguồn FFmpeg (OQ-008, NFR-009)? Khuyến nghị: bucket HTTPS tĩnh (S3/CloudFront) chứa cả DMG, `latest-mac.yml`, tarball nguồn. Hệ quả nếu chọn sai: không phát hành vá được; thiếu nghĩa vụ LGPL. Độ tin cậy: trung bình.
- Q5 Tên app + bundle ID chính thức? Khuyến nghị: chốt trước P13 (khoá đường dẫn Application Support và kênh update). Hệ quả nếu chọn sai: đổi sau phát hành làm mất autosave/settings và gãy update. Độ tin cậy: cao.
- Q6 Font OFL (OQ-007)? Khuyến nghị: Be Vietnam Pro, Noto Sans, Noto Serif. Hệ quả nếu chọn sai: đổi font sau P10 phải chụp lại golden. Độ tin cậy: trung bình.
- Q7 Clip điện thoại thật (4K HEVC VFR) để đâu? Khuyến nghị: thư mục chia sẻ ngoài git, biến `BETO_REAL_MEDIA_DIR`, chỉ suite perf dùng. Hệ quả nếu chọn sai: repo phình hoặc perf đo trên clip tổng hợp. Độ tin cậy: trung bình.
## Hoãn / ngoài phạm vi
WebCodecs (OQ-009), `mov_text`, Collect files, Windows, App Store, keyframe/speed (BR-010) — đều ngoài MVP theo `PROJECT_STATUS.md` Scope. Export theo đoạn thuộc MVP, nằm trong P08 (OQ-010 chốt 2026-11-24). Hoãn trong phần đó: kiểm fd 200+ clip sang P14 (Q-S4); track audio im lặng cho project không có tiếng (Q-S1, bản LGPL không có `anullsrc`). OQ-004 (patent), OQ-005 (khác biệt) là việc của chủ sản phẩm, không chặn build.
