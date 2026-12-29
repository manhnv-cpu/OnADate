# Plan: BETO Studio FR batch 1 — T-109 beto-cli · T-110 aspects 4:3/1:1/4:5 · T-111 still images

Goal: Studio agents validate/render `.beto.json` from a terminal with the same compiler as the app (T-109); projects in 4:3, 1:1, 4:5 (T-110); JPG/PNG (HEIC if the build decodes it) as free-length clips (T-111).
Sources: `PROJECT_STATUS.md` "Owner decisions (2026-12-14)" D1-D3, rows T-109..T-111; FR files in `/Users/nguyenvanmanh/BETO-studio/beto-exchange/feature-requests/` (FR-001, FR-005, FR-006). No SU (direct mode): AC below are the FR checkboxes, ids `derived`.

```
Track A (T-109)                         Track B (T-110 -> T-111)
scripts/cli/beto-cli.mjs --(-- argv)--> Electron main out/main/cli.js   P03 schema v2 + presets + UI
  validate/capabilities/import (P01)      P04 image: spike, schema v3, probe, export chain
  render (P02): createExportService  <-- same compileExport / spawn policy / path guard / S-01
     + hidden raster page (ADR-005 rasterizer, never shown)           P05 image: timeline, preview stills, golden
```

| # | Phase file | Task | Depends on | Effort | Status |
|---|---|---|---|---|---|
| 01 | `phase-01-t109-cli-validate-import-capabilities.md` | T-109 | — | M | done (#10 `85d2540`) |
| 02 | `phase-02-t109-cli-render-headless.md` | T-109 | 01 | L (hidden-window raster is the unknown) | done (#12 `5f71881`) |
| 03 | `phase-03-t110-aspect-ratios.md` | T-110 | — | M (FR said S; schema + IPC bump + UI + golden) | done (#9 `a28172d`) |
| 04 | `phase-04-t111-image-import-export.md` | T-111 | 03 | L (EXIF/HEIC branch decided by spike) | done (#11 `3866eb5`) |
| 05 | `phase-05-t111-image-timeline-preview.md` | T-111 | 04 | M | done (#15 `ba118cd`) |

Why 5 files, not 3: T-109 and T-111 do not fit one day or 15 KB each; split by runnable slice (planner rule), task id kept in each name.

**Execution:** Track A (01→02) runs in parallel with Track B (03→04→05). Graph acyclic: 01→02; 03→04→05.
**Ownership matrix** (exclusive; full lists in each phase "Related Code Files"):
| Area | Track A (01/02) | Track B (03/04/05) |
|---|---|---|
| `src/main/cli/**`, `src/preload/cli-raster-preload.ts`, `src/renderer/cli-raster/**`, `scripts/cli/**`, `electron.vite.config.ts`, `package.json`, `src/main/media/media-import-service.ts`, `src/renderer/text-rasterizer/font-registry.ts`, `src/shared/text-overlay/font-catalog.ts` | owns | never edits |
| `src/shared/project/*`, `project-migrations/`, `export-presets.ts`, `ipc-contract.ts`, `ipc-schemas.ts`, `docs/API_CONTRACT.md`, `export-compiler/*`, `main/media/probe*.ts`, `derived-*.ts`, `still-frame-service.ts`, `dialog/allowed-extensions.ts`, `tests/support/project-builder.ts`, `scripts/fixtures/*`, renderer project/export/timeline/media-bin/preview-engine | never edits | owns (03 then 04 then 05) |
Shared at runtime only: Track A reads `EXPORT_PRESETS`, schema enums, `MEDIA_EXTENSIONS`, `probeFile`, `createNewProject` (read-only; B only widens types, e.g. `NewProjectOptions.aspect`). Shared resources: `out/` and generated fixtures → every build/golden/e2e/integration/fixtures command in this plan runs under `node scripts/build-tools/with-out-lock.mjs -- …`.

## AC coverage (all `derived` from the FR checkboxes)
| AC | Phase/step | Verification |
|---|---|---|
| A1-1 import = app import; new project `--aspect` | 01 s6-s8 | `…with-out-lock.mjs -- npm run test:integration -- tests/integration/cli/cli-import.test.ts` |
| A1-2 validate exit 0 / JSON errors code+entityId+path+message | 01 s3-s5 | `npm run test:unit -- tests/unit/main/cli` |
| A1-3 render = in-app export (SSIM), JSON-lines progress, exit≠0 + code | 02 s1-s3, s8-s9 | `…with-out-lock.mjs -- npm run test:integration -- tests/integration/cli/cli-render.test.ts`; golden 02 s8 |
| A1-4 capabilities JSON | 01 s2 | `tests/unit/main/cli/cli-capabilities.test.ts` |
| A1-5 no Electron window, runs in terminal | 01 s1, s9; 02 s7-s8 | golden spec asserts `visibleWindows: 0`; `node --test scripts/cli/beto-cli.test.mjs` |
| A1-6 spawn policy / filter whitelist / path guard; read only inputs, write only output | 02 s4-s5, s10 | `tests/integration/cli/cli-render-guards.test.ts` + security-auditor report |
| G1 golden recipe FR-001 | 01 s5, 02 s8 | `…with-out-lock.mjs -- npm run test:golden -- tests/golden/cli-render-matches-app-export.spec.ts` min SSIM ≥ 0.98 (≥ 0.95 required) |
| A6-1 4:3 project 1440×1080 (+1:1 1080², 4:5 1080×1350) | 03 s2-s5, s8 | `tests/unit/shared/project-aspects.test.ts`, e2e `new-project-aspects.spec.ts` |
| A6-2 4:3 presets, 3 qualities, ffprobe size/ratio | 03 s6-s7 | `tests/integration/export/presets-aspects.test.ts` |
| A6-3 preview 4:3, text at x 0.135 y 0.50 | 03 s9-s10 | e2e `preview-aspect-ratios.spec.ts`; golden `aspect-4x3.spec.ts` |
| A6-4 64 inputs/segment still enforced | 03 s7 | `tests/unit/shared/export-compiler/compile-export-aspects.test.ts` |
| G6 golden FR-006 (960×720, text spot, no black bars) | 03 s10 | `tests/golden/aspect-4x3.spec.ts` |
| A5-1 import JPG/PNG (+HEIC) with size + EXIF | 04 s1-s7 | `tests/unit/main/media/probe-image.test.ts`, `tests/integration/media/image-import.test.ts` |
| A5-2 free length, trim/extend/move | 04 s3, 05 s1-s3 | `tests/unit/renderer/timeline/image-clip-placement.test.ts` |
| A5-3 11 × 1 406 000 µs back to back | 04 s9 | `tests/integration/export/image-clips-export.test.ts` duration 15 466 000 µs ± 1 frame |
| A5-4 off-ratio image: letterbox (crop-fill = T-112) | 04 s9 | same test, pad colour rows check |
| A5-5 preview = export, no flicker, no resolution loss | 05 s4-s8 | golden `image-clips.spec.ts`; e2e `preview-image-clips.spec.ts` `dropped === 0` |
| A5-6 4000×3000 within export limits | 04 s10 | `perf:locked -- tests/perf/export-images-high-res.spec.ts` (≤ 1× timeline, ffmpeg RSS ≤ 2 GB, Q-S2) |
| G5 golden FR-005 (3 JPG, 4.2 s ± 1 frame, EXIF) | 05 s8 | `tests/golden/image-clips.spec.ts` |

## Decisions taken (direct mode)
- D-a Schema: per `database/MIGRATION_PLAN.md:8` every format change bumps: T-110 1→2, T-111 2→3, identity migrations; IPC per `ipc-contract.ts:2`: v4→v5 (T-110), v5→v6 (T-111). Old app (0.1.1) then answers `PROJECT_SCHEMA_UNSUPPORTED` for new files; first save of an old project writes `<stem>.v1.bak.json` (existing behaviour).
- D-b CLI = separate Electron main entry launched by a Node script with `--` before user args (Chromium switches cannot be injected); text rasters from a never-shown renderer page using the ADR-005 rasterizer. Rejected: Node + skia/node-canvas (new native dep, second rasterizer, breaks ADR-005).
- D-c Preset ids: `1080p-4x3` 1440×1080, `720p-4x3` 960×720, `1080p-1x1` 1080×1080, `1080p-4x5` 1080×1350.
- D-d Image asset: `probe.durationUs = MAX_TIMELINE_US` (trim/constraints need no special path), placed length 3 s, source time ignored (frozen frame), letterbox like video.
- D-e Security-auditor gates: P02 (argv, grants, hidden window, temp dir), P04 (image2 input, pattern_type, caps, EXIF parser/filter schema if added). P01, P03, P05 none.

## Constraints
No ffmpeg rebuild (D3); 64 video inputs/segment (`export-limits.ts:5`); S-01 filter schema; spawn policy `ffmpeg-spawn-policy.ts`; `no-console` lint rule (CLI writes via `process.stdout.write`); files < 200 lines.

## Deferred / out of scope
720p for 1:1/4:5 (9:16 has none either) · image thumbnails in bin/timeline · crop-fill (T-112) · CLI from the installed `.app` (needs S-02 startup-guard review) · CLI SRT import · move `createNewProject` to `src/shared` after both tracks merge · ADR-008 "beto-cli headless host" (docs-manager drafts after owner approval) · docs updates (docs-manager after each phase).

## Questions for the owner
1. Hidden renderer for text (D-b). Khuyến nghị: chấp nhận cửa sổ ẩn không bao giờ hiện, Dock ẩn. Hệ quả nếu chọn sai: không có cửa sổ ẩn thì project có chữ/phụ đề đốt không render được từ CLI. Độ tin cậy: cao.
2. CLI chạy từ bản build trong repo (`out/`), chưa chạy từ `/Applications/BETO.app`. Khuyến nghị: đồng ý. Hệ quả nếu chọn sai: Studio cần bản cài thì phải thêm một task và rà soát S-02. Độ tin cậy: trung bình.
3. Tên/kích thước preset ở D-c, không có 720p cho 1:1 và 4:5. Khuyến nghị: đồng ý. Hệ quả nếu chọn sai: đổi tên sau khi phát hành phải migrate `lastExport.presetId`. Độ tin cậy: trung bình-cao.
4. Giới hạn ảnh: ≤ 50 MP và ≤ 64 MiB mỗi file. Khuyến nghị: đồng ý, security-auditor chốt. Hệ quả nếu chọn sai: thấp quá thì từ chối ảnh 48 MP của iPhone; cao quá thì một ảnh “bom giải nén” làm ffmpeg ngốn RAM. Độ tin cậy: trung bình.
5. Hai track chạy song song trên hai `git worktree` riêng. Khuyến nghị: dùng worktree riêng (khoá `out/` vẫn dùng chung theo máy). Hệ quả nếu chọn sai: chung một cây thư mục thì file đang sửa dở của track này làm typecheck/lint của track kia đỏ. Độ tin cậy: trung bình.
