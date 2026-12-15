# Phase 02 — T-109 beto-cli `render` (same compiler as the app, hidden text rasterizer)

## Context Links
- Plan: `plan.md` (D-b, D-e, AC A1-3, A1-5, A1-6, G1; question 1 and 2)
- Phase 01 interfaces (`CLI_EXIT`, `writeJsonLine`, `parseCliArgs`, `readProjectForCli`, `buildCliGoldenRecipe`)
- Request: FR-001 (AC 3, 5, 6; golden recipe)
- Code read: `src/main/export/export-service.ts:28-158`, `src/main/export/export-ipc.ts:16-19`, `src/main/export/export-job-spec.ts`, `src/main/jobs/job-runner.ts:23-46`, `src/main/jobs/jobs-ipc.ts:15-16`, `src/main/export/export-raster-check.ts:12-13`, `src/renderer/features/export/collect-export-rasters.ts`, `src/main/window/create-main-window.ts:16-38`, `src/main/window/app-protocol.ts:14-30`, `src/main/security/path-guard.ts` (`allowRead`, `allowWrite`), `src/main/project/project-file-service.ts:57-74`
- Test patterns: `tests/integration/export/export-harness.ts`, `tests/golden/golden-frames.ts` (`extractFrame`, `ssimOf`, `evenSampleTimesUs`, `probeDurationUs`), `tests/golden/text-subtitles.spec.ts:17` (`MATCH_MIN_SSIM = 0.98`), `tests/e2e/export/export-helpers.ts:51` (`startExport`)

## Overview
- Priority: P1 · Status: pending · Effort: L (uncertainty: fonts + canvas in a never-shown window; measured in step 6)
- `render` calls the app's own `createExportService` (compileExport, spawn policy, S-01 validator, raster checks, publish) with a job runner whose events become JSON lines. Text overlay and subtitle pictures come from a hidden page that runs `collectExportRasters` (ADR-005: one rasterizer).

## Key Insights
- `createExportService` needs `runner`, `blocker`, `exportTmp`, `resolvePaths` only (`export-service.ts:28-40`); grants come from the module path guard. No edit to export code is needed.
- The CLI must NOT use the app's `export-tmp`: the app's startup sweep (`index.ts:58`) would delete a running CLI export. Use `mkdtemp(os.tmpdir()/beto-cli-export-)`, mode 0700, removed at exit.
- `job:progress` payload already has `ratio`, `outTimeUs`, `speed`, `etaSec` (`ipc-contract.ts` IpcEvents) → print as-is with `type`.
- The raster page is a second renderer input served by `app://` like `index.html`; it gets its own preload with one call, no access to the app IPC router (contract v4/v5 unchanged).

## Requirements
- F1 `beto-cli render <p.beto.json> <out.mp4> --preset <id> --quality 0|1|2 [--burn-subtitles]`; stdout JSON lines: `{"type":"progress","ratio",…}` …, last line `{"type":"done","outputPath"}` (exit 0) or `{"type":"error","code","reason"}` (exit 1). FR-001 AC 3.
- F2 Output = the app's export for the same project/preset/quality/burn: golden SSIM ≥ 0.98 (≥ 0.95 is the AC). FR-001 AC 3 + golden.
- F3 SIGINT/SIGTERM → `runner.cancelAll()`, `{"type":"error","code":"JOB_CANCELLED"}`, exit 130, no `.part` or temp left.
- NF1 No visible window: a hidden BrowserWindow (`show: false`, never `show()`), created only when `requiredRasterIds` is non-empty; Dock hidden. FR-001 AC 5.
- NF2 Read grants: project file + its asset files (via `openProjectFile` `grant: allowRead`); write grant: exactly the output path; output must end `.mp4` (existing check). FR-001 AC 6.
- NF3 ffmpeg stderr never printed (S-01 rule 3); error lines carry code + reason only.

## Architecture
```
cli-main --render--> cli-render.runCliRender(cmd, deps)
   readProjectForCli -> openProjectFile(grant=allowRead) -> allowWrite(out)
   rasters = needsRasters ? deps.rasterize(project, presetId, burn) : []
   service = createExportService({ runner: createJobRunner({ emit: jsonLines }), blocker: createCountingBlocker(powerSaveBlocker), exportTmp: cliTmp, resolvePaths })
   service.start({ project, presetId, quality, burnSubtitles, outputPath, overwrite: false, rasters }) -> wait job:done/failed -> exit
cli-raster-host.rasterizeInHiddenWindow -> BrowserWindow(show:false, session: betoSession(), sandbox, contextIsolation, preload cli-raster-preload)
   loads app://beto/cli-raster/cli-raster.html -> page calls collectExportRasters -> preload sends PNG bytes on channel 'cli-raster:result' (sender id checked)
```

## Interfaces
Consumes (phase 01): `CLI_EXIT`, `writeJsonLine`, `CliCommand` (`name: 'render'`), `readProjectForCli`, `buildCliGoldenRecipe` (tests).
Produces:
```ts
// src/main/cli/cli-render.ts
export interface CliRenderDeps { rasterize(project: ProjectV1, presetId: ExportPresetId, burn: boolean): Promise<ExportRequest['rasters']>;
  tmpRoot: string; out: NodeJS.WritableStream; resolvePaths: () => Result<FfmpegPaths> }
export async function runCliRender(cmd: Extract<CliCommand, { name: 'render' }>, d: CliRenderDeps): Promise<number>; // exit code
// src/main/cli/cli-raster-host.ts (Electron only)
export function rasterizeInHiddenWindow(project: ProjectV1, presetId: ExportPresetId, burn: boolean): Promise<ExportRequest['rasters']>;
```

## Related Code Files
Create: `src/main/cli/cli-render.ts`, `src/main/cli/cli-job-events.ts` (runner emit → JSON lines, waits for one job), `src/main/cli/cli-raster-host.ts`, `src/preload/cli-raster-preload.ts`, `src/renderer/cli-raster/cli-raster.html` (CSP copied from `src/renderer/index.html:6-8`), `src/renderer/cli-raster/cli-raster-page.ts`, `tests/unit/main/cli/cli-job-events.test.ts`, `tests/integration/cli/cli-render.test.ts`, `tests/integration/cli/cli-render-guards.test.ts`, `tests/golden/cli-render-matches-app-export.spec.ts`.
Modify: `src/main/cli/cli-main.ts` (render branch, signals, temp dir, `__TEST_HOOKS__` diagnostic line), `electron.vite.config.ts` (preload input `cli-raster`, renderer input `cli-raster/cli-raster.html`).
Read-only: everything under `src/main/export/`, `src/shared/export-compiler/`, `src/renderer/text-rasterizer/` (rasterizer reused, never forked).

## Implementation Steps
1. `tests/unit/main/cli/cli-job-events.test.ts` — `test_cliJobEvents_progress_becomes_one_json_line_per_event`, `test_cliJobEvents_failed_prints_code_and_reason_only` (a fake AppError with a path in `message` → printed line has no path), `test_cliJobEvents_events_of_other_jobs_are_ignored`. `npm run test:unit -- tests/unit/main/cli/cli-job-events.test.ts` Expected: FAIL (module missing). Implement. Expected: PASS.
2. Integration test file `tests/integration/cli/cli-render.test.ts` (real ffmpeg; `deps.rasterize` = `async () => []`, so no Electron): `test_cliRender_project_without_text_writes_mp4_with_preset_size_and_exit_0` (ffprobe size 1080×1920), `test_cliRender_prints_progress_lines_then_done`, `test_cliRender_preset_not_matching_aspect_exits_1_with_VALIDATION_ERROR_preset_aspect`, `test_cliRender_missing_asset_exits_1_with_MEDIA_NOT_FOUND`. Command `node scripts/build-tools/with-out-lock.mjs -- npm run test:integration -- tests/integration/cli/cli-render.test.ts` Expected: FAIL (module missing).
3. Implement `cli-render.ts` per Architecture (temp root from `deps.tmpRoot`; `overwrite: false` → existing output = `EXPORT_OUTPUT_EXISTS` exit 1). Same command. Expected: PASS.
4. `tests/integration/cli/cli-render-guards.test.ts` — `test_cliRender_output_equal_to_an_asset_is_refused_is_input` (existing S-03 rule), `test_cliRender_output_not_mp4_exits_1_extension`, `test_cliRender_does_not_write_outside_output_and_its_tmp` (snapshot of the fixture dir and `os.tmpdir()` entries before/after: only `out.mp4` new, `beto-cli-export-*` gone), `test_cliRender_spawned_args_pass_validateFfmpegArgs` (spy on runner `enqueue`, every step's args through `validateFfmpegArgs`). Expected: FAIL for the tmp-cleanup case until s5. 
5. Temp dir lifecycle in `cli-render.ts`: create with `mkdtemp` mode 0700, `rm(recursive)` in `finally`. Same command. Expected: PASS.
6. Hidden raster page: write `cli-raster.html`, `cli-raster-page.ts` (reads the job via preload `getJob()`, runs `collectExportRasters`, returns `{refId, png, width, height}[]`), `cli-raster-preload.ts` (`contextBridge` exposes `getJob` and `submit`), `cli-raster-host.ts` (window as in `create-main-window.ts:17-34` plus `show: false`, `paintWhenInitiallyHidden: true`; `ipcMain.handleOnce` with `event.sender.id === win.webContents.id`; 30 s timeout → `{"type":"error","code":"INTERNAL","reason":"raster-timeout"}`; window destroyed after). Measure: `npm run gate:release` then render the golden recipe once by hand (s8 command) and note raster time in the dev report. Expected: exit 0.
7. `cli-main.ts`: under `__TEST_HOOKS__` only, at exit write to stderr `{"type":"diag","windowsCreated":N,"visibleWindows":M}` (`BrowserWindow.getAllWindows()` + a counter in `cli-raster-host`). `npm run typecheck && npm run lint` Expected: rc 0; `npm run gate:release` Expected: rc 0, last line `no test hooks in …/out` (diag absent from release build).
8. Golden spec `tests/golden/cli-render-matches-app-export.spec.ts` (tag `@media`): app side — `launchApp`, import fixtures, load the recipe from `buildCliGoldenRecipe` (phase 01) with real assets, export through the dialog (`startExport`), save the project JSON to a temp file; CLI side — `node scripts/cli/beto-cli.mjs render <p> <out> --preset vertical1080 --quality 1 --burn-subtitles` (spawned; `out/` built by `test:golden`). Asserts: `test_cliGolden_render_matches_app_export_min_ssim_0_98` (20 `evenSampleTimesUs`, `extractFrame` + `ssimOf` CLI vs app), `test_cliGolden_render_duration_equals_app_export` (`probeDurationUs`, ±1 frame), `test_cliGolden_validate_recipe_exit_0_and_overlap_exit_1_with_entityId`, `test_cliGolden_no_visible_window_for_any_command` (diag `visibleWindows: 0` for render; `windowsCreated: 0` for capabilities/validate/import). Command `node scripts/build-tools/with-out-lock.mjs -- npm run test:golden -- tests/golden/cli-render-matches-app-export.spec.ts` Expected: FAIL before s6-s7 are wired, PASS after; record min SSIM in the dev report.
9. Signals: integration case `test_cliRender_sigint_cancels_and_leaves_no_part_file` in `cli-render.test.ts` (send SIGINT to the spawned launcher on the first progress line; exit 130; no `*.part.mp4` beside the output). Implement handlers in `cli-main.ts`. Command as s2. Expected: PASS.
10. **security-auditor gate (before merge)**: brief covers launcher argv (`--` separator, strict `parseArgs`), grants (read = project + its assets, write = output), hidden window (sandbox, contextIsolation, CSP, sender check, `checkRasters` still applied), temp dir (not the app's export-tmp; 0700; cleanup), userData temp dir, no stderr echo. Fixes for Critical/High before merge; report path in `plans/20261215-0735-beto-studio-fr-batch-1/reports/`.

## Todo List
- [ ] s1 job events  - [ ] s2-s3 render core  - [ ] s4-s5 guards + tmp  - [ ] s6 hidden raster  - [ ] s7 diag + gate  - [ ] s8 golden  - [ ] s9 signals  - [ ] s10 security-auditor

## Success Criteria
- s2, s4, s9 integration PASS; s8 golden PASS with min SSIM ≥ 0.98 and `visibleWindows: 0`; typecheck, lint, `gate:release` rc 0; full `npm run test:unit` no new failure; security-auditor 0 Critical/High open.

## Risk Assessment
- Hidden window may not lay out fonts identically (no paint) → `paintWhenInitiallyHidden: true`; golden s8 catches any drift (text areas in SSIM). Fallback if it fails: offscreen rendering (`webPreferences.offscreen: true`) — same code path, one flag.
- `out/` rebuilt by another agent during a render → `npm run cli` runs under `with-out-lock.mjs`.
- A running BETO app and the CLI on one machine: separate userData (phase 01) and separate temp dir (s5); two ffmpeg exports at once are slower, not wrong.
- VideoToolbox encodes of identical graphs differ slightly → threshold 0.98, not equality.

## Security Considerations
New attack surface: argv from the terminal user (same trust as the owner), a second renderer page, a new IPC channel outside the router. Mitigations in s6 and audited in s10. The CLI never adds a filter, demuxer or whitelist value; S-01 and `validateFfmpegArgs` apply unchanged.

## Rollback
Code-only. Revert the phase commits (`git -C /Users/nguyenvanmanh/AI-Workspace/src/OnADate revert --no-edit <first>^..<last>`). Files rendered meanwhile are ordinary MP4s; nothing in project files depends on the CLI.

## Next Steps
docs-manager: CLI section (usage, exit codes, JSON shapes) + ADR-008 draft; PM: release note + `beto-exchange/capabilities/CAPABILITIES.md` (CLAUDE.md §7a).
