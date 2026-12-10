# P10 split · planner · 2026-11-27

Mode: direct (no SU). Input: refresh `phase-10-text-subtitles-shared-rasterizer.md` + `reports/planner-261127-p10-refresh.md`; owner approved Q1-Q8 on 2026-11-27 (`PROJECT_STATUS.md:138`). No code, docs, git touched.

## Files written
| File | Bytes | Content |
|---|---|---|
| `phase-10a-srt-ipc-shared-overlay-spans-export-burn-in.md` | 12 987 | Packages A+B, steps 0-9 (0 = ADR-005 Accepted in docs, 9 = gate) |
| `phase-10b-fonts-text-rasterizer-preview-and-text-subtitle-ui.md` | 13 063 | Packages C+D, steps 1-9 (4 = Low 2 RED→GREEN) |
| `phase-10c-text-subtitle-golden-ssim-and-regression-gate.md` | 6 379 | Package E, steps 1-5 (1 = T-059 Q3 precondition) |
| `phase-10-text-subtitles-shared-rasterizer.md` | 3 535 | Index: sub-phase table, D1-D5 summary, AC map, rollback. No step text. |
| `plan.md` | 77 lines | Row 10 replaced by rows 10a/10b/10c. No other row touched. |

## Ownership (exclusive, no overlap)
- 10a: `src/shared/{srt,text-overlay}/**`, `src/main/subtitle/**`, `src/main/export/{export-service,export-raster-check}.ts`, `src/shared/{ipc-contract,ipc-schemas}.ts`, `src/main/dialog/{dialog-ipc,allowed-extensions}.ts`, `S/overlay-stage.ts`, `tests/support/png-fixture.ts`, `tests/fixtures/srt/**`, export harness + export/ipc tests.
- 10b: `src/renderer/text-rasterizer/**`, `src/renderer/assets/fonts/**`, `licenses/fonts/**`, `F/{text,subtitles}/**`, `P/overlay-pass.ts`, `frame-renderer.ts`, `F/export/collect-export-rasters.ts`, `tests/support/ttf-cmap.ts`, capture-harness + capture-overlap test, `tests/e2e/{text,subtitles}/**`.
- 10c: `tests/golden/{text-subtitles.spec.ts,text-subtitle-cases.ts}` only. Harness stays with T-059/P09.
- No file shared, so no sequencing of a single file. Sequence is by interface: 10a → 10b (steps 3+) → 10c. 10b steps 1-2 (fonts, rasterizer) can run in parallel with 10a.

## Changes vs the refresh (deliberate)
- Added `src/renderer/features/text/test-hooks.ts` (10b): the rasterizer e2e needs a renderer hook; pattern `src/renderer/features/timeline/test-hooks.ts`. Loaded from `toolbar-actions.ts` (features have no `index.tsx`).
- Added tests for gaps in the refresh: `srt-too-large`, `raster-duplicate`, `raster-not-png`, `deleteCue` undo, blank text sends no raster, `requiredRasterIds` burn-off.
- Named the test helpers' exports: `solidPng(...)` (10a), `cmapCodepoints(...)` (10b).
- Step numbering is per sub-phase (`10a/6` etc.); the refresh report's global step numbers are historical.
- 10b rollback corrected: with 10a still in place, a project with text is refused `raster-missing` (not silently exported without text).

## For the PM (I did not edit these)
- `plan.md:28` dependency line still says `P09 → P10`; suggested: `P09 → P10a → P10b → P10c; T-059 Q3 → P10c`, and `P10c+P11+P12+P13 → P14`.
- `plan.md` AC rows for AC-017..021 still use bare `npm run test:golden` / `test:e2e`; suggested: `node scripts/build-tools/with-out-lock.mjs -- npm run test:golden -- tests/golden/text-subtitles.spec.ts`, `npm run e2e:locked -- tests/e2e/subtitles`, phase `P10a/P10b/P10c`.
- `docs/ARCHITECTURE_DECISIONS.md:5,97-103` still shows ADR-005 Proposed. 10a step 0 stops until docs-manager records it Accepted (text in the refresh report).
- No `plan-attestations` dir exists (checked WS and repo); nothing to re-attest. Status-flag literal scan on all touched files: 0 hits.

## Self-review
- Placeholder scan (`TBD|TODO|appropriate|similar to|as needed`): 0 hits. `APPROVED`: 0.
- Cited existing paths checked with `test -e`/`rg`; commands from `package.json` (`test:unit`, `test:integration`, `e2e:locked`, `perf:locked`, `test:golden`, `gate:release`, `lint`, `typecheck`) and `scripts/build-tools/with-out-lock.mjs`.
- Consumes/Produces names identical across 10a → 10b → 10c.
