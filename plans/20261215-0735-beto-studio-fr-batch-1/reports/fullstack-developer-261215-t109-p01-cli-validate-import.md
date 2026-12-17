## Summary
- Report: /Users/nguyenvanmanh/AI-Workspace/src/OnADate/.claude/worktrees/agent-a1156d0132b506596/plans/20261215-0735-beto-studio-fr-batch-1/reports/fullstack-developer-261215-t109-p01-cli-validate-import.md
- Phase: phase-01-t109-cli-validate-import-capabilities · Plan: plans/20261215-0735-beto-studio-fr-batch-1 · Status: completed (uncommitted)
- Worktree: /Users/nguyenvanmanh/AI-Workspace/src/OnADate/.claude/worktrees/agent-a1156d0132b506596 · Branch: feat/t109-cli-p01 (fast-forwarded to 830307a, see Rulings)
- Tasks: s1 launcher done · s2 capabilities done · s3-s5 validate + golden recipe done · s6 args done · s7 import refactor done · s8 import integration done · s9 wiring + smoke done (render NOT started, phase 02)
- Files changed (all inside OWNED: yes):
  M electron.vite.config.ts · M package.json · M src/main/media/media-import-service.ts · M src/renderer/text-rasterizer/font-registry.ts
  new: scripts/cli/{beto-cli.mjs,beto-cli.test.mjs} · src/main/cli/{cli-main,cli-args,cli-output,cli-validate,constraint-field-paths,cli-capabilities,cli-import}.ts, cli-globals.d.ts · src/shared/text-overlay/font-catalog.ts · tests/unit/main/cli/{cli-args,cli-validate,cli-validate-command,cli-validate-golden-recipe,cli-capabilities}.test.ts, cli-golden-recipe.ts · tests/integration/cli/cli-import.test.ts
- Typecheck: npm run typecheck exit 0 · Lint: npm run lint exit 0 · Unit: npm run test:unit exit 0 first run (238 files, 2010 passed); two later runs exit 1 with the same single timing test (see Known gaps) · tests/unit/main/cli exit 0 (5 files, 29 passed) · scripts: node --test scripts/cli/beto-cli.test.mjs 3/3; npm run test:scripts exit 0 (285 passed) · Integration: with-out-lock -- npm run test:integration -- tests/integration/cli/cli-import.test.ts exit 0 (8 passed) · Build: gate:release:unlocked under lock exit 0 · e2e smoke (workspace-layout, 9 passed) exit 0 to prove the two-entry main build still launches the app
- RED evidence (command + rc before code): launcher node --test rc=1 (module missing); cli-capabilities unit rc=1 (font-catalog missing), then runCliCapabilities rc=1 (not a function); cli-validate rc=1; golden-recipe rc=1; cli-args rc=1; cli-validate-command rc=1 (runCliValidate not a function); cli-import integration rc=1 (module missing). All green after implementation.
- Contract: interfaces of phase 01 as written, plus CliResult/emitCliResult/usageResult (cli-output.ts), validateProjectBytes/runCliValidate and optional unreadable flag (cli-validate.ts), runCliCapabilities, settingsAspects, runCliImport(cmd, deps), FONT_CATALOG
- Rulings:
  - Worktree started on main (3868879) without the plan files: ran git merge --ff-only 830307a on the new empty branch · because plan files exist only there · cost if wrong: none (no commits lost)
  - Worktree had no node_modules/vendor/fixtures: cloned them with cp -cR from the main checkout (all gitignored) · because tests and build need them · cost if wrong: none
  - render is parsed by parseCliArgs but cli-main answers exit 2 USAGE "render is not available in this build yet" · because phase 02 owns render · cost if wrong: none
  - render requires both --preset and --quality (FR-001 shows only --burn-subtitles optional) · cost if wrong: add a default in args
  - Project name of a new project = project file stem without .beto.json · because plan says "file stem" · cost if wrong: one-line change
  - Missing project file or unreadable → exit 2 (F4 "missing file"); invalid content → exit 1. validate adds optional `unreadable` to readProjectForCli result
  - cli-import uses vetMediaPaths (app's rule: regular file + MEDIA_EXTENSIONS + read grant) instead of a bare hasExtension; failures: MEDIA_UNSUPPORTED/extension, MEDIA_NOT_FOUND/no-such-file, else the importer's code; report order = input order
  - CLI log lines go to <BETO userData>/logs/cli (read before the userData override), Electron userData = throwaway mkdtemp removed at exit · because deleting logs with the scratch dir would lose them
  - cli-main uses REPO_ROOT = out/main/../.. as ffmpeg appPath: under `electron out/main/cli.js` app.getAppPath() is not the repo root
  - Usage errors write {"usage":[...]} to stdout and the {code:"USAGE"} line to stderr
- Needs outside OWNED: none (createNewProject imported read-only from the renderer folder typechecks and bundles; no Track B edit needed)
- Unblocks: phase 02 (render): CliCommand render shape, CLI_EXIT, writeJsonLine, CliResult, readProjectForCli, buildCliGoldenRecipe, hardened launcher, cli.js build entry
- Deferred / known gaps:
  - Full unit suite is flaky under machine load (load avg 21): tests/unit/main/project/recent-round3.test.ts N-02 has a 50 ms threshold and failed twice at 92-157 ms; passes alone (5/5) and passed in the first full run. Not touched by this phase.
  - "No Dock icon / no window" verified by code (0 BrowserWindow hits in out/main/cli.js and its chunk, app.dock?.hide()), not visually; the golden visibleWindows:0 assertion is phase 02.
  - import on an old-schema project writes <stem>.v<N>.bak.json too (saveProjectFile behaviour shared with the app).
  - Electron under `--`: process.argv keeps or drops `--`; cli-main handles both. Verified: validate -- --remote-debugging-port=9222 is read as a file name.

## AC status
- A1-1 import = app import, new project --aspect: PASS (cli-import.test.ts: asset equals app importMedia asset except id; --aspect 9:16 creates a project that validates; 8/8)
- A1-2 validate exit 0 / JSON errors {code, entityId, path, message}: PASS (27+ unit tests incl. each ConstraintCode path; smoke: valid exit 0, bad file exit 1 with errors, missing file exit 2 with code)
- A1-4 capabilities JSON: PASS (unit; smoke real output rc=0, one JSON line, ffmpegVersion 9.0.2)
- A1-5 no Electron window, runs from a terminal: PASS by construction + smoke (npm run cli / launcher rc=0 from terminal); visual Dock check and golden visibleWindows:0 left to phase 02

## Smoke (real build, under lock)
capabilities rc=0; validate /nonexistent rc=2 {"code":"PROJECT_FILE_NOT_FOUND"}; explode rc=2 USAGE; import fixture --aspect 9:16 rc=0 then validate rc=0 {"ok":true,"errors":[]}; import + note.txt rc=1 failed MEDIA_UNSUPPORTED; import --aspect on existing rc=2; bad project rc=1 SCHEMA_INVALID list.

## Unresolved questions
1. render phản hồi thế nào trước phase 02? Khuyến nghị: giữ exit 2 USAGE "render is not available in this build yet" tới khi phase 02 merge. Hệ quả nếu chọn sai: nếu Studio gọi render sớm sẽ thấy lỗi usage thay vì lỗi "chưa hỗ trợ" riêng; chỉ đổi một chuỗi. Độ tin cậy: cao.
2. --preset và --quality bắt buộc cho render? Khuyến nghị: bắt buộc cả hai như FR-001. Hệ quả nếu chọn sai: Studio phải luôn truyền hai cờ; nếu muốn mặc định phải đổi parser và test. Độ tin cậy: trung bình.
3. Test recent-round3 N-02 (ngưỡng 50 ms) flaky khi máy tải cao do hai developer chạy song song. Khuyến nghị: PM xử lý riêng (ticket test, không thuộc T-109). Hệ quả nếu chọn sai: gate unit có thể đỏ ngẫu nhiên khi chạy full suite lúc máy bận. Độ tin cậy: cao.

## Fix round 1 (review: code-reviewer-261215-t109-p01-review.md)
Deferred, not touched: L2, L4, L5, L6, L8, L9 (phase 02 security-auditor scope).

| Item | Change | RED (before) |
|---|---|---|
| M1 temp userData leak | Launcher (scripts/cli/beto-cli.mjs) makes `beto-cli-XXXXXX`, passes it as BETO_CLI_USER_DATA_DIR (a caller value is dropped), removes it after Electron exits (also on spawn error). cli-main uses it when absolute; without a launcher it makes its own and removes it on `exit` (best effort). First attempt (remove inside cli-main on `process.on('exit')`) still leaked: Chromium re-creates the folder after that, so only the parent can remove it. 9 empty leftover dirs removed with `rmdir` on absolute paths (rc 0); TMPDIR now has 0 `beto-cli-*`. | tests/integration/cli/cli-launcher.test.ts rc 1 (`['beto-cli-aT9bqk']` left); node --test env test rc 1 |
| M2 launcher test | tests/integration/cli/cli-launcher.test.ts spawns the real launcher with `validate --remote-debugging-port=9222 --inspect=0 x.beto.json`: exit 2, stderr `USAGE` naming the switch (so Electron never took it), nothing listening on 9222 before/after, no leftover `beto-cli-*` in the run's private TMPDIR. Second test: `capabilities` rc 0, one JSON line, no leftover. | same run |
| M3 aspect guard | tests/unit/main/cli/cli-import-aspects.test.ts: every `settingsAspects()` entry goes through exported `parseAspect` -> `createNewProject` -> same aspect, size ratio matches, `validateProjectDocument` ok. No typed path exists without copying the list (NewProjectOptions is Track B's), so the cast stays in `parseAspect` with a comment; the test guards it. | rc 1 (parseAspect not exported) |
| M4 non-empty | capabilities test asserts length > 0 for presets, qualities, aspects, assetKinds, trackKinds, transitionKinds, effectKinds, fonts. Strengthening only: it passes on current code (no RED possible without breaking src). | n/a |
| L1 --fps | `fps` is optional in CliCommand (absent != 30). Explicit `--fps` on an existing project = usage error exit 2, bytes unchanged; new project default 30. | cli-args rc 1; integration rc 1 |
| L3 unresolvable path | `runCliImport` returns USAGE exit 2 when `canonicalPath(project)` is null (with or without `--aspect`). | integration rc 1 (grant threw) |
| L7 / Q1 lock | `npm run cli` is now plain `node scripts/cli/beto-cli.mjs` (no out/ lock). USAGE text and launcher header say agents call `node scripts/cli/beto-cli.mjs` directly; USAGE test added. Only phase 02 render needs the lock decision. | cli-args rc 1 |

Commands after the last edit:
- `npm run typecheck` rc 0 · `npm run lint` rc 0
- `npm run test:unit -- tests/unit/main/cli` rc 0, 6 files, 33 passed
- `node --test scripts/cli/beto-cli.test.mjs` rc 0, 4/4 (the directory form `node --test scripts/cli` is not valid, rc 1, ignore)
- `npm run test:scripts` rc 0, 286 passed
- `node scripts/build-tools/with-out-lock.mjs -- npm run build` rc 0, then `with-out-lock -- npm run test:integration -- tests/integration/cli` rc 0, 2 files, 13 passed (launcher 2 + import 11)
- Full `npm run test:unit`: rc 0, 239 files, 2014 passed. One earlier full run showed 16 failures with durations of about 963 s: the host went to sleep mid-run (job, export-power, timer tests); rerun clean. recent-round3 N-02 did not fail this time (tracked as T-118).

Note: out/ now holds a normal (non test-hook) build from `npm run build`; run `npm run gate:release` before any release.

### Unresolved questions
1. Launcher-level test needs a built `out/main/cli.js`. Khuyến nghị: keep it in tests/integration/cli (runs under the out/ lock after a build), and have phase 02 add a build step to its gate. Hệ quả nếu chọn sai: on a clean checkout without out/ the two launcher tests fail with a launcher error until a build exists. Độ tin cậy: trung bình-cao.
2. `import --aspect` cast in `parseAspect` stays until Track B moves createNewProject. Khuyến nghị: keep the guard test and update the import when B merges. Hệ quả nếu chọn sai: a new aspect added to the schema without updating createNewProject makes the guard test red (intended), not a silent wrong project. Độ tin cậy: cao.

## Fix round 2 (Re-review 1: R1, L10, L11, L12)
- **R1 (launcher test could not see a dropped `--`):** `tests/integration/cli/cli-launcher.test.ts` now asserts stderr contains neither `DevTools listening` nor `Debugger listening` and that every non-empty stderr line parses as JSON, besides exit 2, the USAGE line naming the switch, no listener, no leftover temp folder, and a machine-readable stdout `usage`.
  - Mutation proof: scratch copy OUTSIDE the repo at /private/tmp/claude-501/s/268136240296/scratchpad/mutant (launcher copy with `out` and `node_modules` symlinked), mutant line `return [entry, ...argv];` (diff vs real: only line 17). Test pointed at it through `BETO_CLI_TEST_LAUNCHER` (test-only env override). Result: `with-out-lock -- npm run test:integration -- tests/integration/cli/cli-launcher.test.ts` rc 1, 1 failed | 1 passed, `AssertionError: expected 'Debugger listening on ws://127.0.0.1:…' not to contain 'DevTools listening'`. The repo launcher was never edited (`git diff --stat` unchanged: 4 files, +28 -11).
  - GREEN on the real code: `tests/integration/cli` rc 0, 2 files, 13 passed. The stdout `usage` assertion was added after the mutant run; it sits after the banner assertions and does not change the proof.
- **L10:** stale lines at scripts/cli/beto-cli.mjs:2 and :4 rewritten (run directly, no out/ lock; `npm run cli` is the same launcher and does not wait for the lock).
- **L11:** the test fails early with "out/main/cli.js is missing: run `npm run build` (under the out/ lock) before this test" when there is no build, and no longer needs port 9222: the OS picks a free port per run.
- **L12:** the prose hint moved out of `USAGE` into `USAGE_NOTE`; stdout on a usage error is `{usage:[...command lines...], note:"..."}`. RED: `cli-args` unit rc 1 (USAGE_NOTE missing / prose line in USAGE) then rc 0.

Commands after the last edit: `npm run typecheck` rc 0 · `npm run lint` rc 0 · `npm run test:unit -- tests/unit/main/cli` rc 0 (6 files, 33 passed) · `node --test scripts/cli/beto-cli.test.mjs` rc 0 (4/4) · `with-out-lock -- npm run build` rc 0 · `with-out-lock -- npm run test:integration -- tests/integration/cli` rc 0 (2 files, 13 passed). `$TMPDIR` has 0 `beto-cli-*`. Not re-run this round: `npm run test:scripts` and the full unit suite (no source outside src/main/cli/cli-args.ts, cli-main.ts, the launcher comments and tests changed; both were green in round 1).

### Unresolved questions
1. `BETO_CLI_TEST_LAUNCHER` is a test-only hook that lets anyone re-run the mutant check. Khuyến nghị: keep it; it is read only by the test file, never by production code. Hệ quả nếu chọn sai: removing it means the `--` invariant needs a hand-made scratch copy to re-prove. Độ tin cậy: cao.

## Merge adjustment round (branch rebased on origin/feat/t110-aspects-p03: schema 2, IPC v5, PROJECT_ASPECT_LIST)
Start state: HEAD bafa7b7 (my commit) on c9a946d; typecheck rc 0 and the 33 CLI unit tests already green before any change. Nothing committed, added or stashed by me; `.avatar-session.lock` stays untracked.

| # | Item | Result |
|---|---|---|
| 1 | aspects | `capabilities.aspects = [...PROJECT_ASPECT_LIST]` (all 5); `parseAspect` = `PROJECT_ASPECT_LIST.find(a => a === value) ?? null`, typed `ProjectAspect | null`, the cast and `settingsAspects()` are gone. Tests: capabilities aspects equal both the schema branches and the table; parseAspect accepts 16:9, 9:16, 4:3, 1:1, 4:5; the round-trip guard loops `PROJECT_ASPECT_LIST`. These pass on first run: the schema-derived list already held 5 aspects, so this item is a source change with regression guards, not red-first. |
| 2 | no literal schemaVersion | none existed in src/main/cli or its tests (rg). Added `cli-no-literal-schema-version.test.ts` (scans src/main/cli, tests/unit/main/cli, tests/integration/cli, scripts/cli for `schemaVersion: <digit>`). Golden recipe sizes now come from `PROJECT_ASPECTS['9:16']`. Green on first run (guard). |
| 3 | v1 files | `validateProjectDocument` returns `migratedFrom` (absent when current); `validate` prints `{ok, errors, migratedFrom}` for the v1 fixture, exit 0. `import` on a v1 project saves in place (saveProjectFile) and the report gets `migratedFrom` and `backup` (path of `<stem>.v1.bak.json`, only if it exists after the save). Integration test with a copy of tests/fixtures/projects/v1-16x9-basic.beto.json: backup bytes equal the original, live file is `CURRENT_SCHEMA_VERSION` and validates, assets appended to the fixture's own, a second import reports no migration and keeps the first backup; when every file fails the v1 file stays byte for byte and no backup is written. RED: `cli-validate-migration` unit rc 1 (migratedFrom undefined, 2 failed) before code, rc 0 after. The import integration test was written with the code and first failed on a test ordering mistake of mine (fixed), so its report fields have no separate red run. |
| 4 | constants | already read from `CURRENT_SCHEMA_VERSION`, `EXPORT_PRESETS` (7 ids now), `PROJECT_ASPECT_LIST`; the capabilities tests compare to those constants (no counts). |
| 5 | preset-aspect | exists in shared (`presetMatchesAspect`; `export-service.ts:81`, `compile-export.ts:23`). Added `src/main/cli/cli-preset-check.ts` `checkPresetForProject(project, presetId)` returning `{code:'preset-aspect', path:'/settings/aspect'}` or `PRESET_UNKNOWN`; unit test covers every preset against every aspect. `render` itself is still exit 2 USAGE; phase 02 must call it before `createExportService` (that still refuses a second time). RED: rc 1 (module missing). |
| 6 | docs/API_CONTRACT.md | new section "beto-cli (dòng lệnh, không phải IPC)" before the Changelog (bullets only, no table rows, so the doc-parsing tests keep working) and a changelog row 2026-12-17 "5 (không đổi)". `ipc-contract.test.ts` and `ipc-export-preset-ids.test.ts` 15/15 pass. The rebase left the v5 row and the preset text intact and consistent. |
| - | launcher test note | when BETO_CLI_TEST_LAUNCHER is set the test writes `[cli-launcher.test] NOTE: ... launcher under test is <path>` to stderr. Not exercised this round (code path only). |

Commands (after the last edit): `npm run typecheck` rc 0 · `npm run lint` rc 0 · `npm run test:unit -- tests/unit/main/cli` rc 0 (9 files, 40 passed) · `node --test scripts/cli/beto-cli.test.mjs` rc 0 (4/4) · `npm run test:scripts` rc 0 (287 passed) · full `npm run test:unit` rc 0 (249 files, 2043 passed) · `with-out-lock -- npm run build` rc 0 · `with-out-lock -- npm run test:integration -- tests/integration/cli` rc 0 (2 files, 15 passed). Not run: e2e and golden (coordinator runs them at merge).

### Unresolved questions
1. `checkPresetForProject` is added now but has no caller until phase 02. Khuyến nghị: keep it (small, tested) and make phase 02 step "render" call it before `createExportService`. Hệ quả nếu chọn sai: if phase 02 skips it, the CLI still refuses (export-service) but only after raster/grant work, with the same `preset-aspect` reason. Độ tin cậy: trung bình-cao.
2. `import` reports `backup` only when the backup file exists after the save. Khuyến nghị: keep (never name a file that is not there). Hệ quả nếu chọn sai: if the backup write failed silently the agent sees `migratedFrom` without `backup` and should treat the original as unprotected. Độ tin cậy: cao.

## Fix round 3 (Re-review 3: R2 + lows a-d)
- **R2 (backup claim):** `runCliImport` reads the live bytes of an old-schema project before the save, then after the save compares them with `<stem>.v<N>.bak.json`: bytes equal -> `backup: <path>`; file exists with other bytes -> no `backup`, `backupKept: "earlier"`; no file -> neither. `saveProjectFile` is unchanged (it keeps the first backup). New integration test `test_cliImport_second_different_v1_file_at_the_same_path_reports_backupKept_earlier_and_no_backup`: v1 fixture imported, then a different v1 document (other `name`) put at the same path and imported -> report `{added, failed:[], migratedFrom:1, backupKept:'earlier'}`, backup bytes equal the FIRST document and differ from the second, the live file is the migrated second document. The old trivially-true "second import keeps first backup" assertion is replaced by `test_cliImport_current_file_after_a_v1_import_reports_no_migration_fields` (current file -> no migration fields) plus the case above.
  - RED: before the code, `cli-import.test.ts` rc 1 (`expected { …(4) } to deeply equal` the new report: it named `backup`); GREEN after: rc 0.
- **(a) save fails after the backup is written:** the report now carries `migratedFrom`/`backup`/`backupKept` on the error path too. Unit test `cli-import-backup-report.test.ts` (saveProjectFile replaced by one that writes the backup then fails): RED rc 1 (2 failed), GREEN rc 0. Also covers "save fails before any backup" -> `migratedFrom` only.
- **(c) backup absent branch (mutant E):** same unit file, `save ok but no backup file` -> `{added, failed, migratedFrom}` without `backup`/`backupKept`. It passed on first run (the `existsSync` check already existed); it now fails if that check is dropped.
- **(b) docs/API_CONTRACT.md:** `backup` appears only when the file exists and holds this file's original bytes; `backupKept: "earlier"` documented; the error path keeps the fields. `ipc-contract` tests pass.
- **(d) cli-preset-check tests:** every aspect has at least one preset; `constructor`, `__proto__`, `toString`, `hasOwnProperty` give `PRESET_UNKNOWN`. Green on first run (guards).

Commands after the last edit: `npm run typecheck` rc 0 · `npm run lint` rc 0 · `npm run test:unit -- tests/unit/main/cli` rc 0 (10 files, 45 passed) · `node --test scripts/cli/beto-cli.test.mjs` rc 0 (4/4) · `npm run test:scripts` rc 0 (287) · full `npm run test:unit` rc 0 (250 files, 2048 passed) · `with-out-lock -- npm run build` rc 0 · `with-out-lock -- npm run test:integration -- tests/integration/cli` rc 0 (2 files, 17 passed). `$TMPDIR` has 0 `beto-cli-*`. Not run: e2e, golden.

### Unresolved questions
1. When the backup already holds an earlier file, the user gets no automatic recovery path for the second file's original. Khuyến nghị: keep saveProjectFile as is (same as the app) and rely on the `backupKept` warning; a unique-suffix backup would be a Track B change. Hệ quả nếu chọn sai: restoring a second old v1 file over a project and importing loses its original bytes; the agent is told, but cannot undo. Độ tin cậy: cao.
