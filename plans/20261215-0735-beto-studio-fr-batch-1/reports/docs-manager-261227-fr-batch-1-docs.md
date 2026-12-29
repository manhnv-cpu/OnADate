# docs-manager report: FR batch 1 delivery docs (T-109, T-110, T-111)

Mode: update · Repo: `/Users/nguyenvanmanh/AI-Workspace/src/OnADate/.claude/worktrees/fr1-delivery` (branch `docs/fr-batch-1-delivery`, base `ba118cd`). Nothing committed.

## Files changed
| File | What |
|---|---|
| `database/DATABASE_DESIGN.md` | `schemaVersion` now 3 with v1/v2/v3 history. New table "Tỉ lệ project" (5 aspects with sizes, `project-aspects.ts`). `settings.aspect` row, `Project.schemaVersion` row. `MediaAsset.kind` adds `'image'`; `probe.mirrored?`; image notes (`durationUs` = 60 min, caps 50 MP / 64 MiB, no derived files). Clip row: image source in/out ignored by export, image on video track only. `placedLengthUs`. ExportPreset table +4 presets. Constraint line for aspect/size. |
| `database/ERD.md` | PROJECT / MEDIA_ASSET attribute comments (v3, `mirrored`), entity dictionary rows for PROJECT, MEDIA_ASSET, EXPORT_PRESET. |
| `database/MIGRATION_PLAN.md` | Rows "v1 → v2 (T-110)" and "v2 → v3 (T-111)", both identity (`MIGRATIONS = { 1, 2 }`), rollback via `.v1.bak.json` / `.v2.bak.json`. Old illustrative rows relabelled "dự kiến, chưa cài" (their version numbers 2/3 were taken). Closing note updated. |
| `docs/TECHNICAL_DESIGN.md` | Module table: `shared/project-schema` (schema v3), new row `main/cli`. Import flow bullet for images. Line ~140 fixed: `wholeFramesUs` is now a private helper in `src/shared/project/asset-kinds.ts`, placement uses `placedLengthUs` (video/audio whole frames, image 3 s); video track accepts video+image, audio track audio only. Preview playback: image clips do not use `<video>`. New section "Ảnh tĩnh (T-111)": probe layers, `-pattern_type none` on every image2 input (probe, export chain, still frame, raster PNG, spawn-policy last guard), re-check at use (`checkAssetFile`), EXIF autorotate (branch A) and `mirrored`, export chain, preview image-stills cache (cap 6, lookahead 2 s, max 3), `gateStillFetches` and `createPreviewStills`. New section "beto-cli render (headless)": entries, launcher, hidden raster window, temp dir, exit codes 0/1/2/130/129, signal handling. |
| `docs/SYSTEM_ARCHITECTURE.md` | Summary bullet, context diagram (agent/script -> beto-cli), component diagram (CliEntry subgraph), component table row `beto-cli`, file list of the CLI entry (launcher, `out/main/cli.js`, cli-raster preload + page), repo-build-only note. |
| `docs/ARCHITECTURE_DECISIONS.md` | Header paragraph mentions ADR-008 as Proposed. New ADR-008 "beto-cli chạy Electron không giao diện, chữ vẽ bằng cửa sổ raster ẩn", **Status: Proposed 2026-12-27**. No accepted ADR touched. |
| `docs/API_CONTRACT.md` | Two real drifts only: a sentence duplicated in the beto-cli "Quyền" bullet (removed one copy); preset size citation `export-presets.ts:14-16` -> `15-22`. v6 table, changelog rows, beto-cli section otherwise match code. |

Not changed: `README.md` (does not exist in repo), `PROJECT_README.md` (agent-framework readme, lists no features or commands). `docs/DEVELOPMENT_GUIDELINES.md` out of brief (see Gaps).

## Verified against (read in this run)
`src/shared/project/{project-types,project-aspects,asset-kinds,project-schema-defs,project-constraints}.ts`, `src/shared/project-migrations/index.ts`, `src/shared/export-presets.ts`, `src/shared/ipc-contract.ts:10`, `src/main/media/{image-probe,image-file-check,probe,derived-plan}.ts`, `src/shared/export-compiler/{clip-source-chain,still-frame-pass,audio-chain,compile-export}.ts`, `stages/overlay-stage.ts:40`, `src/main/ffmpeg/ffmpeg-spawn-policy.ts`, `src/main/export/{export-job-spec,export-service}.ts`, `src/renderer/preview-engine/{image-stills,frame-plan}.ts`, `src/main/cli/*` (cli-main, cli-args, cli-render, cli-raster-host, cli-startup-guard, cli-output, cli-capabilities), `scripts/cli/beto-cli.mjs`, `electron.vite.config.ts`, T-111 decode-spike report. `test -e` run on every path cited in new text: all exist.
Not run: mermaid render (no CLI used), the CLI itself, any test.

## Gaps
- Changelog / roadmap rows for this delivery: project-manager (not written by me).
- `docs/DEVELOPMENT_GUIDELINES.md` has no `npm run cli` / `scripts/cli/beto-cli.mjs` entry (out of brief).
- Mermaid blocks edited in `SYSTEM_ARCHITECTURE.md` and `ERD.md` are syntax-checked by eye only (subgraph label quoted; ERD attribute comments in double quotes).
- No `tests/fixtures/projects/v3-*.beto.json`: `MIGRATION_PLAN.md` requires a committed fixture per step, but only `v1-16x9-basic` and `v2-4x3-basic` exist; the v2 -> v3 test builds its document in memory (`tests/unit/shared/project-migrations.test.ts:36-48`). I wrote the plan text as is and did not claim a fixture.
- Image thumbnails in bin/timeline, 720p for 1:1 and 4:5, crop-fill: not documented as features (plan marks them deferred); the docs only state letterbox and the 7 presets.

## Stale found, not fixed
- `docs/API_CONTRACT.md` lines ~126, 163-167 cite `export-service.ts:53,57,99,133,134,41,141,95,96,109,123`; `docs/TECHNICAL_DESIGN.md` cites `export-service.ts:79` and `:123`. They had drifted before T-111 (T-111 added only +1/+3 lines there); current lines: `not-granted` 59, `unreadable/missing` 63, `checkRasters` 87, `guardAudioPass` 126, `JOB_RUNNING` 152, `assetPathsOf` call 99. Left because the other cites' intent is not recoverable by line number alone.
- Headers: `TECHNICAL_DESIGN.md` line 5 "ADR-001..006 (Proposed)" and every file's "DRAFT v0.1 2026-11-11" status line are old.
- `DATABASE_DESIGN.md` "Dữ liệu cục bộ" autosave row says `project: ProjectV1`; the type name is still `ProjectV1` in code, so left.

## Needs decision
1. **Accept ADR-008?** Khuyến nghị: owner accepts it (code is already on `main`; text records decision D-b and rejected skia/node-canvas). Hệ quả nếu chọn sai: if rejected, `src/main/cli/` and the hidden raster window must be reworked and four docs sections (TECHNICAL_DESIGN, SYSTEM_ARCHITECTURE, API_CONTRACT beto-cli, ADR) edited; if left Proposed, docs describe running code under an unapproved ADR. Độ tin cậy: cao.
2. **Add a committed v3 project fixture?** Khuyến nghị: yes, small task for developer/tester (`tests/fixtures/projects/v3-image-basic.beto.json` plus chain test v1 -> v3), because MIGRATION_PLAN mandates it. Hệ quả nếu chọn sai: a future v4 migration has no real v3 sample to regress against; the in-memory test could hide a schema difference. Độ tin cậy: trung bình-cao.
3. **Replace `file:line` cites for `export-service.ts` with symbol names?** Khuyến nghị: yes, in a separate docs pass (a line cite goes stale on every edit; 20+ of them exist). Hệ quả nếu chọn sai: readers land on wrong lines, as now. Độ tin cậy: cao.
4. **Which FR-001 does ADR-008 cite?** I wrote "FR-001 AC 3-5 của team video (`beto-exchange`)" because the repo's FRD FR-001 is "project JSON" and CLI FR-001 comes from `beto-exchange/feature-requests/`. Khuyến nghị: keep this wording unless PM prefers an internal requirement ID. Hệ quả nếu chọn sai: a reader maps ADR-008 to the wrong requirement. Độ tin cậy: trung bình (I did not open `beto-exchange`, which is out of my write scope; the mapping comes from `plan.md` line 4 and `cli-main.ts` comments).
