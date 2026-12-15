# Phase 01 — T-109 beto-cli: host, `capabilities`, `validate`, `import`

## Context Links
- Plan: `plan.md` (decisions D-a, D-b; ownership matrix; AC A1-1, A1-2, A1-4, A1-5, G1 validate part)
- Request: `/Users/nguyenvanmanh/BETO-studio/beto-exchange/feature-requests/FR-001-beto-cli.md` (AC + golden recipe)
- Status: `PROJECT_STATUS.md` row T-109, "Owner decisions (2026-12-14)" D1/D2
- Code read: `src/shared/project/project-schema.ts:12-27` (`projectAjv`), `src/shared/project/project-constraints.ts:16-94`, `src/shared/project-migrations/index.ts:17-41`, `src/main/project/project-file-service.ts:37-85`, `src/main/media/media-import-service.ts:26-42`, `src/main/app/app-info-service.ts:10-30`, `src/renderer/features/project/create-new-project.ts:22-55`, `scripts/build-tools/with-out-lock.mjs`
- Rules: `docs/DEVELOPMENT_GUIDELINES.md` "Testing", "Build/e2e commands for agents"

## Overview
- Priority: P1 · Status: pending · Effort: M (uncertainty: `app.getVersion()` under `electron <file>`; solved by a build-time define)
- A Node launcher starts Electron on a separate main entry `out/main/cli.js` with `--` before the user's argv. This phase delivers `capabilities`, `validate` and `import`; none of them creates a BrowserWindow. `render` is phase 02.

## Key Insights
- `checkProjectDocument` (`project-file-service.ts:76-85`) stops at the first failing layer and flattens errors to strings; the CLI needs structured errors, so it calls the same three layers itself: `migrateToCurrent` → `projectAjv.getSchema(PROJECT_SCHEMA_ID)` (all errors) → `checkProjectConstraints`. No change to those files.
- `importOne` in `media-import-service.ts:26-42` is private and calls `getCacheManager()`, which throws when unconfigured (`cache-manager.ts:186-189`). Export it with the cache check injected; the CLI passes no cache (it never makes proxies; the app re-creates them with `media:ensureDerived` on open).
- Track B widens schema enums, presets and `MEDIA_EXTENSIONS`. The CLI reads them at runtime (never copies lists), so 4:3 and images appear in `capabilities`/`import` once Track B merges, with no file overlap.
- `no-console` is an ESLint error (`eslint.config.mjs`): write with `process.stdout.write`.

## Requirements
- F1 `beto-cli capabilities` → one JSON object on stdout: `appVersion`, `schemaVersion` (`CURRENT_SCHEMA_VERSION`), `ffmpegVersion`, `presets` (id, width, height, aspect, from `EXPORT_PRESETS`), `qualities` `[0,1,2]`, `aspects`, `assetKinds`, `trackKinds`, `transitionKinds`, `effectKinds` (read from `projectDefs` enums), `fonts` (id, family), `limits` (`MAX_VIDEO_INPUTS_PER_SEGMENT`, `MAX_AUDIO_INPUTS`, `MAX_TIMELINE_US`, `MAX_PROJECT_BYTES`, `MAX_RASTER_BYTES`, `MAX_RASTER_TOTAL_BYTES`). Source: FR-001 AC 4.
- F2 `beto-cli validate <p.beto.json>` → exit 0 and `{"ok":true,"errors":[]}`; else exit 1 and `{"ok":false,"errors":[{code, entityId, path, message}]}`. Codes: the `ConstraintCode`s, `SCHEMA_INVALID` (ajv), `PROJECT_PARSE_ERROR`, `PROJECT_SCHEMA_UNSUPPORTED`, `PROJECT_MIGRATION_FAILED`. `path` = JSON pointer of the field. Source: FR-001 AC 2.
- F3 `beto-cli import <file...> --project <p.beto.json> [--aspect <a>] [--fps 30|60]` → each file through `importMediaFile` (same probe + fingerprint as the app), assets appended, project saved atomically with `saveProjectFile`. Missing project + `--aspect` → new project from `createNewProject` (name = file stem). JSON report `{added:[assetId…], failed:[{path, code, reason}]}`; exit 1 if any file failed. Source: FR-001 AC 1.
- F4 Exit codes: 0 ok · 1 domain failure · 2 usage error (unknown command/option, missing file, CLI not built) · 130 interrupted. Every error line is JSON with `code`.
- NF1 No BrowserWindow in this phase's commands (FR-001 AC 5). NF2 Reads only the files named on the command line plus the asset files a project lists; writes only the `--project` file (FR-001 AC 6). NF3 Files < 200 lines.

## Architecture
`scripts/cli/beto-cli.mjs` (Node) → `spawn(<electron binary>, ['<repo>/out/main/cli.js', '--', ...argv], { env without ELECTRON_RUN_AS_NODE })` → `cli-main.ts`: `app.dock?.hide()`, `app.setPath('userData', mkdtemp(os.tmpdir()/beto-cli-))` before `ready` (no clash with a running BETO), logger dir `<appPaths().logs>/cli`, `configureFfmpegPaths` as in `jobs-ipc.ts:15`, dispatch, `app.exit(code)`. npm script `cli` wraps the launcher in `with-out-lock.mjs` (out/ is shared).

## Interfaces
Produces (used by phase 02):
```ts
// src/main/cli/cli-output.ts
export const CLI_EXIT = { OK: 0, FAILED: 1, USAGE: 2, INTERRUPTED: 130 } as const;
export function writeJsonLine(stream: NodeJS.WritableStream, value: unknown): void;
// src/main/cli/cli-args.ts
export type CliCommand = { name: 'capabilities' } | { name: 'validate'; project: string }
  | { name: 'import'; files: string[]; project: string; aspect?: string; fps: 30 | 60 }
  | { name: 'render'; project: string; output: string; presetId: string; quality: 0 | 1 | 2; burnSubtitles: boolean };
export function parseCliArgs(argv: string[]): { ok: true; command: CliCommand } | { ok: false; message: string };
// src/main/cli/cli-validate.ts
export interface CliError { code: string; entityId: string | null; path: string; message: string }
export function validateProjectDocument(doc: unknown): { ok: boolean; errors: CliError[]; project?: ProjectV1 };
export async function readProjectForCli(path: string): Promise<{ ok: boolean; errors: CliError[]; project?: ProjectV1 }>;
// src/main/media/media-import-service.ts (exported, was private importOne)
export async function importMediaFile(path: string, projectPath: string | undefined, o?: { isDerivedPath?: (p: string) => boolean }): Promise<Result<MediaAsset>>;
// tests/unit/main/cli/cli-golden-recipe.ts (test support, phase 02 golden reuses it; assets passed in)
export function buildCliGoldenRecipe(assets: { clip: MediaAsset }): ProjectV1;
// src/shared/text-overlay/font-catalog.ts
export const FONT_CATALOG: readonly { id: 'be-vietnam-pro' | 'noto-sans' | 'noto-serif'; family: string }[];
```

## Related Code Files
Create: `src/main/cli/cli-main.ts`, `src/main/cli/cli-args.ts`, `src/main/cli/cli-output.ts`, `src/main/cli/cli-validate.ts`, `src/main/cli/constraint-field-paths.ts`, `src/main/cli/cli-capabilities.ts`, `src/main/cli/cli-import.ts`, `src/main/cli/cli-globals.d.ts` (declares `__BETO_VERSION__`), `src/shared/text-overlay/font-catalog.ts`, `scripts/cli/beto-cli.mjs`, `scripts/cli/beto-cli.test.mjs`, `tests/unit/main/cli/cli-args.test.ts`, `tests/unit/main/cli/cli-validate.test.ts`, `tests/unit/main/cli/cli-validate-golden-recipe.test.ts`, `tests/unit/main/cli/cli-golden-recipe.ts`, `tests/unit/main/cli/cli-capabilities.test.ts`, `tests/integration/cli/cli-import.test.ts`.
Modify: `electron.vite.config.ts:23-27` (main input `cli`, define `__BETO_VERSION__` from `package.json`), `package.json` scripts (`"cli": "node scripts/build-tools/with-out-lock.mjs -- node scripts/cli/beto-cli.mjs"`), `src/main/media/media-import-service.ts:26-42` (export `importMediaFile`; `importMedia` passes the cache check), `src/renderer/text-rasterizer/font-registry.ts:18-22` (ids/families from `FONT_CATALOG`).
Read-only (owned by Track B, never edit): `src/shared/project/*`, `src/shared/export-presets.ts`, `src/main/dialog/allowed-extensions.ts`, `src/main/media/probe*.ts`, `src/renderer/features/project/create-new-project.ts`, `tests/support/project-builder.ts`.

## Implementation Steps
1. Launcher test first: `scripts/cli/beto-cli.test.mjs` — `test_betoCli_launchArgs_put_double_dash_before_user_args` (pure `buildLaunch(argv, {electronPath, entry})` returns `[entry, '--', ...argv]`), `test_betoCli_missing_build_exits_2_with_json_error`, `test_betoCli_env_drops_ELECTRON_RUN_AS_NODE`. Run `node --test scripts/cli/beto-cli.test.mjs`. Expected: FAIL (module missing). Write `beto-cli.mjs` (electron path via `createRequire(import.meta.url)('electron')`, stdio inherit, forwards exit code and SIGINT). Expected: PASS.
2. `tests/unit/main/cli/cli-capabilities.test.ts` — `test_cliCapabilities_lists_schema_enums_presets_fonts_limits`: preset ids equal `Object.keys(EXPORT_PRESETS)`, `trackKinds` equal the `Track.kind` enum in `projectDefs`, `fonts` equal `FONT_CATALOG`, `schemaVersion === CURRENT_SCHEMA_VERSION` (never literal values, so Track B merges keep it green). `npm run test:unit -- tests/unit/main/cli/cli-capabilities.test.ts` Expected: FAIL. Add `font-catalog.ts`, point `font-registry.ts` at it, write `buildCapabilities({appVersion, ffmpegVersion})`. Expected: PASS; `npm run test:unit -- tests/unit/renderer` still PASS (font registry).
3. `cli-validate.test.ts` — `test_cliValidate_valid_project_returns_ok_and_no_errors`, `test_cliValidate_schema_error_reports_SCHEMA_INVALID_with_instance_path` (clip `gainDb: 99` → path `/clips/0/gainDb`, entityId = that clip id), `test_cliValidate_newer_schemaVersion_reports_PROJECT_SCHEMA_UNSUPPORTED`, `test_cliValidate_bad_json_reports_PROJECT_PARSE_ERROR` (through `parseJson`). Build docs with `tests/support/project-builder.ts`. Command `npm run test:unit -- tests/unit/main/cli/cli-validate.test.ts` Expected: FAIL. Implement `validateProjectDocument` (ajv `allErrors`, entityId = `id` of the array item the `instancePath` points into, else null). Expected: PASS.
4. Same file: `test_cliValidate_each_constraint_code_maps_to_a_field_path` (table: CLIP_OVERLAP→`/clips/i/timelineStartUs`, SOURCE_RANGE_INVALID→`/clips/i/sourceOutUs`, FADE_TOO_LONG→`/clips/i/fadeInUs`, TRANSITION_TOO_LONG→`/transitions/i/durationUs`, ZERO_LENGTH→duration field of the entity, REF_MISSING→entity root, TIMELINE_TOO_LONG→`/clips`). Expected: FAIL. Implement `constraint-field-paths.ts`. Expected: PASS.
5. `cli-validate-golden-recipe.test.ts` — `test_cliValidate_goldenRecipe_passes` (9:16, 3 clips of `coded-1080p30-h264-10s.mp4` asset made with `makeAsset`, 1 crossfade, 1 text overlay, cues parsed from an inline SRT string with `src/shared/srt/srt.ts`, colorAdjust on clip 2) and `test_cliValidate_goldenRecipe_with_overlap_reports_CLIP_OVERLAP_on_moved_clip_id` (move clip 3 start into clip 2). Export the builder as `buildCliGoldenRecipe()` from this test's sibling `tests/unit/main/cli/cli-golden-recipe.ts` for phase 02. Expected: FAIL then PASS with no src change (proves step 3-4).
6. `cli-args.test.ts` — `test_cliArgs_unknown_option_returns_usage_error`, `test_cliArgs_render_parses_preset_quality_burn` (absent `--burn-subtitles` = false), `test_cliArgs_import_requires_project_and_at_least_one_file`, `test_cliArgs_relative_paths_become_absolute_against_cwd`. Expected: FAIL. Implement with `node:util` `parseArgs({ strict: true, allowPositionals: true })`. Expected: PASS.
7. Refactor `media-import-service.ts`: export `importMediaFile` (body of `importOne`, `isDerivedPath` default `() => false`), `importMedia` passes `(p) => getCacheManager().isDerivedPath(p)`. `npm run test:unit -- tests/unit/main/media` Expected: PASS (behaviour unchanged).
8. `tests/integration/cli/cli-import.test.ts` (real ffprobe, `setupMediaHarness` from `tests/integration/media/media-harness.ts`): `test_cliImport_fixture_asset_equals_app_import_except_id` (compare with `importMedia` on the same granted file), `test_cliImport_new_project_with_aspect_creates_valid_project` (`--aspect 9:16`, result passes `validateProjectDocument`), `test_cliImport_unsupported_extension_fails_and_leaves_project_bytes_unchanged`, `test_cliImport_existing_project_with_aspect_is_usage_error`. `runCliImport(cmd, deps)` takes injected `allowRead/allowWrite` (path-guard) so the test runs without Electron. Command `node scripts/build-tools/with-out-lock.mjs -- npm run test:integration -- tests/integration/cli/cli-import.test.ts` Expected: FAIL, then implement `cli-import.ts` (grant read for each file and the project, write for the project; `hasExtension(path, MEDIA_EXTENSIONS)`; `createNewProject` imported read-only by relative path). Expected: PASS.
9. Wire `cli-main.ts` + build: add the `cli` input and `__BETO_VERSION__` define; `npm run typecheck && npm run lint` Expected: rc 0. Smoke: `npm run gate:release` then `node scripts/build-tools/with-out-lock.mjs -- node scripts/cli/beto-cli.mjs capabilities` Expected: one JSON line, exit 0, no Dock window; `… beto-cli.mjs validate /nonexistent.beto.json` Expected: exit 2, JSON `code`.

## Todo List
- [ ] s1 launcher + test  - [ ] s2 capabilities  - [ ] s3-s5 validate + golden recipe  - [ ] s6 args  - [ ] s7 import refactor  - [ ] s8 import integration  - [ ] s9 wiring + smoke

## Success Criteria
- `npm run test:unit -- tests/unit/main/cli` PASS; `node --test scripts/cli/beto-cli.test.mjs` PASS; `cli-import.test.ts` PASS; `npm run typecheck`, `npm run lint`, `npm run gate:release` rc 0.
- Full `npm run test:unit` shows no new failure (renderer font tests included).

## Risk Assessment
- `electron <file>` reports Electron's version as app version → build-time `__BETO_VERSION__` (s9). 
- Importing `create-new-project.ts` (renderer folder) into the main bundle: pure TS, `crypto.randomUUID` is global in Electron main. If typecheck or the build rejects the import, stop and report to PM (do not copy the function): the fix is moving it to `src/shared`, which touches a Track B file.
- Validator drift from the app's `checkProjectDocument`: s3 test also asserts both agree on ok/not-ok for the same docs.

## Security Considerations
No new privilege in this phase beyond path-guard grants of named files; full audit happens in phase 02 step 10 (covers this phase's launcher, args and grants).

## Rollback
Code-only, no data format change. Revert the phase's commits (`git -C /Users/nguyenvanmanh/AI-Workspace/src/OnADate revert --no-edit <first>^..<last>`); projects written by `import` stay valid app projects.

## Next Steps
Phase 02 (`render`). docs-manager: CLI usage section in `docs/DEVELOPMENT_GUIDELINES.md` after phase 02.
