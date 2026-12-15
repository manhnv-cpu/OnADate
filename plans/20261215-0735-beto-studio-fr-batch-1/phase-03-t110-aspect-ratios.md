# Phase 03 — T-110 aspect ratios 4:3, 1:1, 4:5 (schema v2, presets, new-project UI, preview, golden)

## Context Links
- Plan: `plan.md` (D-a, D-c, AC A6-1..A6-4, G6; question 3, 5)
- Request: `/Users/nguyenvanmanh/BETO-studio/beto-exchange/feature-requests/FR-006-aspect-ratio-4x3.md`; owner D1 (also 1:1 and 4:5)
- Code read: `src/shared/project/project-schema-defs.ts:28-33,128,135`, `src/shared/project/project-types.ts:5-20`, `src/shared/export-presets.ts:4-33`, `src/shared/project-migrations/index.ts:12`, `src/shared/ipc-contract.ts:1-10,26`, `src/shared/ipc-schemas.ts:81`, `src/renderer/features/project/create-new-project.ts:9,24,43`, `src/renderer/features/project/NewProjectDialog.tsx:13,40-50`, `src/renderer/features/export/export-model.ts:8-20`, `src/shared/export-compiler/still-frame-pass.ts:13-14`, `src/renderer/preview-engine/canvas-size.ts`, `database/MIGRATION_PLAN.md:8-11`
- Tests to update: `tests/unit/shared/export-compiler/presets.test.ts:13-25` (asserts `width > height` iff 16:9, false for 1:1), `tests/unit/shared/ipc-contract.test.ts:85` (pins 4, reads `docs/API_CONTRACT.md`), `tests/unit/shared/project-migrations.test.ts`, `tests/support/project-builder.ts:32` (`schemaVersion: 1`)

## Overview
- Priority: P2 · Status: pending · Effort: M (FR guessed S; the schema/IPC bumps and the 4:3 fixture add work, low uncertainty)
- One table of project sizes drives schema, types, new project and presets. Export already letterboxes any source into the preset size (`clip-source-chain.ts:36-37` scale + pad), and text positions are frame-relative, so compiler and rasterizer need no change.

## Key Insights
- `STILL_MAX_PIXELS = 1920*1080` (`still-frame-pass.ts:14`) still covers 1440×1080, 1080×1080, 1080×1350: only its comment is stale.
- The golden "no black bars" needs a 4:3 source clip; fixtures today are 16:9 only → add one generated fixture.
- `IPC_CONTRACT_VERSION` test reads the doc line `` `IPC_CONTRACT_VERSION = N` `` in `docs/API_CONTRACT.md`, so the bump edits that doc in the same change.

## Requirements
- F1 Aspects and project sizes: 16:9 1920×1080, 9:16 1080×1920, 4:3 1440×1080, 1:1 1080×1080, 4:5 1080×1350; fps 30/60 unchanged. FR-006 AC 1, owner D1.
- F2 Presets (D-c): `1080p-4x3` 1440×1080, `720p-4x3` 960×720, `1080p-1x1` 1080×1080, `1080p-4x5` 1080×1350; quality levels 0/1/2 (`QUALITY_MAP`). FR-006 AC 2.
- F3 New-project dialog offers the 5 aspects (vi/en labels); export dialog lists only presets of the project aspect. FR-006 AC 1-2.
- F4 Preview canvas has the project ratio; text overlay at (0.135, 0.50) lands at that frame-relative spot. FR-006 AC 3.
- F5 64 inputs/segment and every export rule unchanged. FR-006 AC 4.
- F6 `CURRENT_SCHEMA_VERSION` 1→2 with identity `MIGRATIONS[1]`; `IPC_CONTRACT_VERSION` 4→5 + Changelog row. D-a, `MIGRATION_PLAN.md:8`, `ipc-contract.ts:2`.
- NF1 Old (v1) projects open unchanged and migrate in memory; a v2 file in 0.1.1 → `PROJECT_SCHEMA_UNSUPPORTED`.

## Interfaces
Produces (phase 04/05 and Track A at runtime):
```ts
// src/shared/project/project-aspects.ts
export type ProjectAspect = '16:9' | '9:16' | '4:3' | '1:1' | '4:5';
export const PROJECT_ASPECTS: Readonly<Record<ProjectAspect, { width: number; height: number }>>;
// project-types.ts
export const CURRENT_SCHEMA_VERSION = 2 as const;
export type ExportPresetId = '1080p' | '720p' | 'vertical1080' | '1080p-4x3' | '720p-4x3' | '1080p-1x1' | '1080p-4x5';
export interface ProjectSettings { aspect: ProjectAspect; width: number; height: number; fps: Fps; sampleRate: 48000 }
// export-presets.ts
export type ExportAspect = ProjectAspect;
```

## Related Code Files
Create: `src/shared/project/project-aspects.ts`, `tests/unit/shared/project-aspects.test.ts`, `tests/unit/shared/project-schema-aspects.test.ts`, `tests/unit/renderer/project/create-new-project-aspects.test.ts`, `tests/unit/shared/export-compiler/compile-export-aspects.test.ts`, `tests/integration/export/presets-aspects.test.ts`, `tests/e2e/project/new-project-aspects.spec.ts`, `tests/e2e/preview/preview-aspect-ratios.spec.ts`, `tests/golden/aspect-4x3.spec.ts`.
Modify: `src/shared/project/project-schema-defs.ts:28-33` (settings `oneOf` built from `PROJECT_ASPECTS`), `:128` (LastExport enum from `EXPORT_PRESETS` ids), `:135` (`schemaVersion` const from `CURRENT_SCHEMA_VERSION`); `src/shared/project/project-types.ts:5-20`; `src/shared/project-migrations/index.ts:12` (`MIGRATIONS = { 1: (doc) => doc }`); `src/shared/export-presets.ts:4-29`; `src/shared/ipc-schemas.ts:81` (enum = `Object.keys(EXPORT_PRESETS)`); `src/shared/ipc-contract.ts:10,26`; `docs/API_CONTRACT.md` (version line + Changelog row); `src/shared/export-compiler/still-frame-pass.ts:13` (comment); `src/renderer/features/project/create-new-project.ts:9,24,43`; `src/renderer/features/project/NewProjectDialog.tsx:13,40-50`; `src/renderer/features/project/locales/vi.json`, `en.json` (3 labels); `src/renderer/features/export/export-model.ts:8`; `src/renderer/features/export/locales/vi.json`, `en.json` (4 preset labels); `scripts/fixtures/fixture-specs.mjs` (+ `coded-960x720p30-h264-5s.mp4`); `tests/support/project-builder.ts:32`; `tests/unit/shared/export-compiler/presets.test.ts`; `tests/unit/shared/ipc-contract.test.ts:85`; `tests/unit/shared/project-migrations.test.ts`; any other test that fails only because of the literal `schemaVersion: 1` (list from s3).

## Implementation Steps
1. `tests/unit/shared/project-aspects.test.ts` — `test_projectAspects_sizes_are_even_and_match_ratio` (w/h equals the aspect ratio exactly, both even), `test_projectAspects_every_aspect_has_a_1080_preset` (some preset per aspect with height or width 1080). `npm run test:unit -- tests/unit/shared/project-aspects.test.ts` Expected: FAIL (module missing). Create `project-aspects.ts`; add presets to `EXPORT_PRESETS` + `QUALITY_MAP` (encoder 45/60/70 like the others). Expected: PASS.
2. Rewrite `presets.test.ts` size test as `test_presets_sizes_are_even_and_ratio_matches_their_aspect` (ratio from `PROJECT_ASPECTS`, replaces the `width > height` rule) and add `test_presets_4x3_ids_sizes` (`720p-4x3` 960×720, `1080p-4x3` 1440×1080). `npm run test:unit -- tests/unit/shared/export-compiler/presets.test.ts` Expected: FAIL on the old rule removed / new ids absent → PASS after s1.
3. Schema v2: `tests/unit/shared/project-schema-aspects.test.ts` — `test_projectSchema_accepts_each_aspect_with_its_size`, `test_projectSchema_rejects_4x3_with_1920x1080`, `test_projectSchema_lastExport_accepts_new_preset_ids`; in `project-migrations.test.ts` add `test_migrations_v1_project_migrates_to_v2_unchanged_except_version`. Expected: FAIL. Build the settings `oneOf` from `PROJECT_ASPECTS`, bump version, add `MIGRATIONS[1]`, set `project-builder.ts:32` to `CURRENT_SCHEMA_VERSION`. Run `npm run test:unit` Expected: PASS except tests with a literal v1 document; fix each by using `CURRENT_SCHEMA_VERSION` (or keep v1 where the test is about migration) and list them in the dev report.
4. IPC v5: update `ipc-contract.test.ts:85` to expect 5 → `npm run test:unit -- tests/unit/shared/ipc-contract.test.ts` Expected: FAIL; bump `IPC_CONTRACT_VERSION`, comment on `:26`, enum in `ipc-schemas.ts:81`, `docs/API_CONTRACT.md` version line + Changelog row "v5: export presets 1080p-4x3, 720p-4x3, 1080p-1x1, 1080p-4x5". Expected: PASS.
5. New project: unit test `tests/unit/renderer/project/create-new-project-aspects.test.ts` — `test_createNewProject_each_aspect_gets_its_table_size` (result passes `validateProjectV1`). Expected: FAIL. Change `create-new-project.ts` to `PROJECT_ASPECTS[o.aspect]`; widen `NewProjectOptions.aspect` to `ProjectAspect` (signature otherwise unchanged: Track A imports it). Expected: PASS.
6. `tests/integration/export/presets-aspects.test.ts` (uses `setupExportHarness`): `test_export_720p_4x3_ffprobe_960x720_each_quality` (quality 0,1,2; ffprobe width/height and `display_aspect_ratio` 4:3), `test_export_1080p_1x1_and_1080p_4x5_sizes`. Command `node scripts/build-tools/with-out-lock.mjs -- npm run test:integration -- tests/integration/export/presets-aspects.test.ts` Expected: PASS once s1-s3 are in (red first if run before s1).
7. `compile-export-aspects.test.ts` — `test_compileExport_4x3_project_with_65_video_inputs_refuses_too_many_inputs`, `test_compileExport_preset_of_other_aspect_refuses_preset_aspect` (4:3 project + `vertical1080`). `npm run test:unit -- tests/unit/shared/export-compiler/compile-export-aspects.test.ts` Expected: PASS with no compiler change (guards hold for new aspects); if red, stop and report (compiler is assumed aspect-agnostic).
8. UI: `NewProjectDialog.tsx` radios generated from `PROJECT_ASPECTS` keys; labels keep `project.new.aspect.landscape`/`.portrait` and add `.classic43` ("4:3 (ngang)"), `.square` ("1:1 (vuông)"), `.portrait45` ("4:5 (dọc)") in vi and en (`tests/unit/renderer/i18n-coverage.test.ts` must stay green); `export-model.ts` `ALL_PRESETS = Object.keys(EXPORT_PRESETS)`; labels vi/en. e2e `tests/e2e/project/new-project-aspects.spec.ts` — `test_newProject_4x3_creates_1440x1080_project` and the same for 1:1, 4:5 (save, then read `settings` from the file on disk as `tests/e2e/project/new-save-open.spec.ts:28-33` does). `npm run e2e:locked -- tests/e2e/project/new-project-aspects.spec.ts` Expected: FAIL before the dialog change, PASS after.
9. Preview: `tests/e2e/preview/preview-aspect-ratios.spec.ts` — `test_preview_canvas_ratio_equals_project_ratio_for_each_aspect` (canvas width/height within 1 px of the project ratio). `npm run e2e:locked -- tests/e2e/preview/preview-aspect-ratios.spec.ts` Expected: PASS (`canvas-size.ts` is ratio-generic); if red, fix inside `src/renderer/preview-engine/canvas-size.ts`/`layout.ts` and add them to OWNED in the report.
10. Fixture + golden: add `coded-960x720p30-h264-5s.mp4` to `fixture-specs.mjs` (same builder as `coded-1080p30-h264-10s`), run `node scripts/build-tools/with-out-lock.mjs -- npm run fixtures:gen`, `node --test scripts/fixtures/fixture-specs.test.mjs` Expected: PASS. `tests/golden/aspect-4x3.spec.ts` (tag `@media`, `runGoldenCase` from `tests/golden/golden-harness.ts`, preset `720p-4x3`, 1 clip of the 4:3 fixture, 1 text overlay "my 2026" at x 0.135 y 0.50 anchor center): `test_golden_4x3_preview_matches_export_min_ssim_0_98`, `test_golden_4x3_export_is_960x720` (ffprobe), `test_golden_4x3_text_centre_within_2px_of_0_135_0_50` (pixel helpers in `tests/golden/text-subtitle-pixels.ts`), `test_golden_4x3_no_black_rows_or_columns_at_edges` (edge rows/columns mean luma > 30). Command `node scripts/build-tools/with-out-lock.mjs -- npm run test:golden -- tests/golden/aspect-4x3.spec.ts` Expected: PASS.
11. `npm run typecheck && npm run lint && npm run gate:release` Expected: rc 0.

## Todo List
- [ ] s1-s2 aspects + presets  - [ ] s3 schema v2 + migration  - [ ] s4 IPC v5  - [ ] s5 new project  - [ ] s6-s7 export  - [ ] s8 UI e2e  - [ ] s9 preview e2e  - [ ] s10 fixture + golden  - [ ] s11 gate

## Success Criteria
- All listed tests PASS; full `npm run test:unit` and `node scripts/build-tools/with-out-lock.mjs -- npm run test:integration` no new failure; golden `aspect-4x3` min SSIM ≥ 0.98; ffprobe 960×720; typecheck/lint/`gate:release` rc 0.

## Risk Assessment
- Literal `schemaVersion: 1` in ~10 test files (rg count 18 hits) → s3 fixes each; behaviour tests keep v1 inputs on purpose.
- Track A reads `createNewProject` and `EXPORT_PRESETS`: signatures kept; Track A tests use `CURRENT_SCHEMA_VERSION`, never literals (stated in phase 01).
- `display_aspect_ratio` may print `4:3` only with `setsar=sar=1` (already in `clip-source-chain.ts:39`).

## Conflict Prevention
Track A (phases 01-02) runs at the same time. This phase never edits `src/main/cli/**`, `scripts/cli/**`, `electron.vite.config.ts`, `package.json`, `src/main/media/media-import-service.ts`, `src/renderer/text-rasterizer/font-registry.ts`. Builds, integration, golden, e2e and `fixtures:gen` run under `with-out-lock.mjs`. A typecheck/lint error inside a Track A file is reported, not fixed.

## Rollback
Schema + IPC change. Revert the phase commits (`git -C /Users/nguyenvanmanh/AI-Workspace/src/OnADate revert --no-edit <first>^..<last>`), then `npm run gate:release`. Data written meanwhile: projects saved as v2 will not open in the reverted build (`PROJECT_SCHEMA_UNSUPPORTED`); the first save of each older project left `<stem>.v1.bak.json` beside it — restore that file, or set `schemaVersion` to 1 by hand when the project uses only 16:9/9:16 and old presets.

## Next Steps
Phase 04. docs-manager: `database/DATABASE_DESIGN.md` settings sizes, `database/MIGRATION_PLAN.md` v2 row, `docs/API_CONTRACT.md` already bumped here. PM: CAPABILITIES + release note.
