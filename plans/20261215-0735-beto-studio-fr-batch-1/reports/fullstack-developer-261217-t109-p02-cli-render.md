## Summary
- Report: /Users/nguyenvanmanh/AI-Workspace/src/OnADate/.claude/worktrees/agent-a134035555a1e7ef3/plans/20261215-0735-beto-studio-fr-batch-1/reports/fullstack-developer-261217-t109-p02-cli-render.md
- Phase: phase-02-t109-cli-render-headless · Plan: plans/20261215-0735-beto-studio-fr-batch-1 · Status: partial (everything except step 10, the security-auditor gate, which the PM dispatches)
- Branch: `feat/t109-cli-p02` from 85d2540. Nothing committed, nothing staged. Base SHA 85d254092482e08efc0f5e92ba978df78ad93a42.
- Tasks: s1 job events: done · s2-s3 render core: done · s4-s5 guards + temp lifecycle: done · s6 hidden raster page + host: done · s7 diag + gate: done · s8 golden: done · s9 signals: done · s10 security-auditor: not started (by instruction)
- Files changed (all within OWNED except the 7 flagged below): see "Files" section.
- Typecheck: `npm run typecheck` exit 0 · Lint: `npm run lint` exit 0
- Tests: CLI unit `npm run test:unit -- tests/unit/main/cli` exit 0, 77 passed (13 files) · full `npm run test:unit` exit 0, 2080 passed, 0 failed (253 files) · `node --test scripts/cli/beto-cli.test.mjs` exit 0, 4 pass · build + integration `with-out-lock -- npm run test:integration -- tests/integration/cli` exit 0, 39 passed (5 files) · golden `with-out-lock -- run-awake -- npm run test:golden -- tests/golden/cli-render-matches-app-export.spec.ts` exit 0, 5 passed (13.2 s), 3 clean runs in a row at the end · `npm run gate:release` exit 0, last line `no test hooks in …/out` · e2e smoke (`tests/e2e/app` + `tests/e2e/security`, because I changed the main build layout) exit 0, 84 passed
- Not run: full e2e / full golden / perf (not touched; only the two e2e folders above and the new golden spec ran). Step 10 security-auditor.
- RED evidence: see "RED / mutant evidence".
- Contract: `src/renderer/cli-raster/cli-raster-contract.ts` (two invoke channels `cli-raster:job`, `cli-raster:result`, `CliRasterBridge`); `CliRenderDeps` in `src/main/cli/cli-render.ts`; render stdout JSON lines in `docs/API_CONTRACT.md` (beto-cli section). IPC_CONTRACT_VERSION unchanged (5).
- Rulings: 11, listed below.
- Needs outside OWNED: none blocking; one alternative to a ruling (R1) described below.
- Unblocks: phase 04 does not depend on this; docs-manager (CLI section, ADR-008 draft) and PM release note + CAPABILITIES.md.
- Deferred / known gaps: security-auditor scope list; 4 untouched P01 Lows (L2, L4, L5, L8); `removeLiveCliTemps` wiring in `finish()` is not killed by any process-level test (mutant survives); a second signal may leave a `.part`.

## Two findings the PM must read first
1. **Build-layout hazard found and fixed (R1).** The moment `cli.js` imported `app-protocol.ts`, rollup moved it into the shared chunk `out/main/chunks/app-protocol-*.js`. `rendererDir()` there is `join(__dirname, '../renderer')`, so `__dirname` became `out/main/chunks` and `app://` served 404 for everything. That would have blanked the MAIN app too (index.js calls the same function). I saw it as `DBG navigate app://beto/cli-raster/cli-raster.html 404` on the first hand render. Fix: `output.chunkFileNames: '[name]-[hash].js'` in the main block of `electron.vite.config.ts` (chunks now sit beside the entries, `__dirname` = `out/main`). This is beyond "inputs only"; I judged the app breakage worse than the config line. Proof the app still works: existing `aspect-4x3` golden passes (it launches the app), the 84 e2e app/security specs pass, and my golden launches the app next to the CLI. Alternative with no config change: make `rendererDir()` independent of `__dirname` (file `src/main/window/app-protocol.ts`, not mine; `create-main-window.ts:27` has the same `__dirname` use for the preload path, today safe because only index.js imports it).
2. **P01's SIGINT/SIGTERM handlers never worked (fixed).** In Electron's main process Chromium takes SIGINT/SIGTERM and starts a graceful quit (exit 0, no JSON); `process.on('SIGINT')` never fires. Minimal repro in the scratchpad (`sigtest/main.js`): output `ready, before-quit, will-quit`, exit 0, handler never ran. Before this fix, Ctrl-C on `render` returned exit 0 and left the export temp folder. Now `app.on('before-quit', e => { e.preventDefault(); onSignal(); })`: first signal during render aborts the job (JOB_CANCELLED, exit 130), any other case or a second signal exits 130 at once. Nothing else in the CLI calls `app.quit`, so any `before-quit` is a signal.

## What was built
- `src/main/cli/cli-job-events.ts`: runner `emit` sink. One watched job's progress = one stdout line `{type:progress, ratio, outTimeUs[, speed, etaSec]}`; end = outcome for `wait()` (a terminal event before `wait()` is kept). `cliErrorLine` prints code plus `details.reason` only when it is a short token (`/^[A-Za-z0-9._-]{1,64}$/`); free text is dropped.
- `src/main/cli/cli-render.ts`: `runCliRender(cmd, deps)` returns the exit code. Order: read+validate project (`readProjectForCli`) → `checkPresetForProject` → `openProjectFile(grant: allowRead)` → `allowWrite(output)` → rasters only if `requiredRasterIds` is non-empty → `mkdtemp(<tmpRoot>/beto-cli-export-)` 0700 → app's `createExportService` with `createJobRunner({emit})`, `overwrite: false` → wait → `done` / `error` line. Temp folder removed in `finally`; also tracked for `removeLiveCliTemps()`.
- `src/main/cli/cli-raster-host.ts` (Electron only): `declareCliRasterScheme()` (before ready: privileged `app` scheme + `installWebContentsHardening({})`, dev-server origin never trusted) and `rasterizeInHiddenWindow`: `show:false` (no `show()` anywhere in the file), `paintWhenInitiallyHidden`, same webPreferences as the main window (own session, sandbox, contextIsolation, no node), own preload, page `app://beto/cli-raster/cli-raster.html`. IPC `handle` on two channels, only while the window runs, sender must be that webContents and its main frame (`parent === null`) on exactly that page. Window destroyed on success, failure, crash or timeout (30 s + 50 ms per picture, cap 300 s, `RASTER_TIMEOUT`).
- `src/main/cli/cli-raster-result.ts` (+ unit test): Electron-free shape check of the page's reply and the sender check. `export-service` `checkRasters` still runs after it.
- `src/preload/cli-raster-preload.ts`: exposes `getJob` and `submit`, nothing else. `src/renderer/cli-raster/cli-raster.html` (CSP like index.html but `media-src 'none'`, no `beto-media:`), `cli-raster-page.ts` (runs the app's own `collectExportRasters`), `cli-raster-contract.ts`.
- `src/main/cli/cli-startup-guard.ts` (+ unit test): `strayStartupSwitches` (P01 L9) and `trustedScratchDir` (the P01 "BETO_CLI_USER_DATA_DIR direct-run" issue).
- `src/main/cli/cli-main.ts`: render branch, abort controller, `before-quit` signal path, `window-all-closed` no-op (without it Electron quits when the hidden window closes), `__TEST_HOOKS__` diag line, L6 and L9, trusted scratch dir, `removeLiveCliTemps()` before `app.exit`.
- `electron.vite.config.ts`: preload input `cli-raster`, renderer input `cli-raster/cli-raster.html`, plus R1.
- `docs/API_CONTRACT.md`: `render` bullet, header sentence, changelog row (version stays 5).

## Output contract (stdout / stderr / exit)
| Case | stdout | stderr | exit |
|---|---|---|---|
| ok | progress lines, `{"type":"done","outputPath"}` | (test builds: diag line) | 0 |
| project invalid | `{"type":"error","code":<first validate code>,"reason":"project-invalid","errors":[…]}` | | 1 |
| preset not matching aspect | `{"type":"error","code":"VALIDATION_ERROR","reason":"preset-aspect"}` | | 1 |
| output exists / is an input | `EXPORT_OUTPUT_EXISTS` + `exists` / `is-input` | | 1 |
| asset missing | `MEDIA_NOT_FOUND` + `not-granted` | | 1 |
| not `.mp4` | `VALIDATION_ERROR` + `extension` | | 1 |
| raster failure | `INTERNAL` + `raster-timeout` / `raster-failed` / `raster-empty`… | | 1 |
| project file unreadable, unknown preset id | empty | `{code, message}` (`PROJECT_FILE_NOT_FOUND`, `PRESET_UNKNOWN`) | 2 |
| SIGINT / SIGTERM | `{"type":"error","code":"JOB_CANCELLED"}` | | 130 |

## RED / mutant evidence
I wrote some implementation before its test in two steps (s3 included the s5 temp lifecycle; the signal code was written with s3). For those the "red" is a mutant of the implementation, not an earlier failing run; stated here so the reviewer does not read it as classic RED.
- s1 `cli-job-events.test.ts`: before impl `npm run test:unit -- …cli-job-events.test.ts` failed "Cannot find module" (no tests collected); after: 7 passed.
- s2 `cli-render.test.ts`: before impl failed "Cannot find module '…/cli-render'"; after impl 8 passed first run (2.8 s). Later added: abort x2, `removeLiveCliTemps` (now 11).
- s4/s5 `cli-render-guards.test.ts` (5 tests) passed on first run; mutant "remove `rm(exportTmp)`" → 2 failed (`does_not_write_outside_output_and_its_tmp`, `failed_export_leaves_no_temp_folder…`). Restored (diff clean).
- Abort: mutant "no abort listener / no post-start abort check" → `test_cliRender_abort_signal_cancels…` failed `expected +0 to be 130`.
- `removeLiveCliTemps` test: RED before the function existed (1 failed, 10 passed), green after (11 passed).
- `cli-raster-result.test.ts`: RED "Cannot find module"; first green run had 1 failure (Node `URL.origin` of `app://` is `"null"`), fixed by using `isAppUrl`; 13 passed.
- `cli-startup-guard.test.ts`: RED "Cannot find module"; 12 passed.
- Launcher tests (real Electron), three mutants, each killed: trust any `BETO_CLI_USER_DATA_DIR` → `…does_not_use_a_user_data_folder_it_did_not_make` red; `startupRefused = false` → `…switch_before_the_separator_exits_2` red; no `before-quit` handler → SIGINT and SIGTERM tests red. First run of the signal test (before the before-quit fix) was red: exit 0 instead of 130.
- Golden mutants: burn-in dropped on the CLI side → min SSIM 0.9747 (frames 28, 41, 54, 134, 187…), tests 1 and 2 red; `win.showInactive()` added → `test_cliGolden_no_visible_window_for_any_command` red (`Expected -1 / Received +1`; diag `visibleWindows: 1` seen by hand too).
- Survivor: removing `removeLiveCliTemps()` from `finish()` in cli-main is not caught (the double-signal launcher test passes 3/3 with the line removed, because the first signal's normal cancel path already cleans up). The function itself is tested in-process.

## Measurements (item for the dev report in step 6)
- Golden recipe (9:16, 3 clips + crossfade + colour effect, 1 text overlay + 3 cues, quality 1, burn-in), app export via dialog vs CLI render with the app still open: **min SSIM 1.0000 over 20 frames** (outputs are visually and numerically identical, even the two 659,802-byte files have the same size); FR-001 floor 0.95, this spec's floor 0.98. Durations differ by ≤ 1 frame (asserted).
- Hidden-window cost: hand runs of the same recipe, 3 each: with text/subtitles 2.35 / 2.36 / 2.32 s wall (window + fonts + 4 pictures), same project without them 2.10 s x3. About +0.25 s.
- Subtitle band mean luma (rows 0.85-0.95, black bar of the 9:16 frame): no cue 8, cue 2 30.8, cue 3 23.4; the assertion is a gain ≥ 3.
- Window diag (test build): capabilities / validate / import / text-free render: `windowsCreated 0, visibleWindows 0`; render with text: `windowsCreated 1, visibleWindows 0`. Release build has no `diag`/`visibleWindows` string in `out/main/cli.js` (`rg` empty).

## Rulings
1. R1: `output.chunkFileNames` in `electron.vite.config.ts` (beyond "inputs only") · because the shared chunk moved `__dirname` and 404'd `app://` for the main app · cost if wrong: one-line merge conflict with Track B; alternative above.
2. Signals via `before-quit`, Node handlers removed · because Electron swallows SIGINT/SIGTERM (repro in scratchpad) · cost if wrong: a future Electron that delivers `process.on('SIGINT')` would still work (before-quit also fires).
3. Render's typed outcome goes to stdout (as F1 says); only the two exit-2 cases use stderr `{code,message}` like `validate` · because F1 names stdout and an agent reads one stream for render · cost if wrong: agents that only watch stderr miss exit-1 reasons.
4. Unknown `--preset` id: exit 2 + stderr `PRESET_UNKNOWN`; known preset not matching the project aspect: exit 1 + `VALIDATION_ERROR`/`preset-aspect` on stdout · because the first is argv-only (usage), the second depends on file content · cost if wrong: an agent expecting one code.
5. Four helper files outside the literal OWNED list, all `cli-*` / `cli-raster/` next to owned ones and used only by this phase: `tests/integration/cli/cli-render-kit.ts`, `src/main/cli/cli-raster-result.ts` (+ `tests/unit/main/cli/cli-raster-result.test.ts`), `src/main/cli/cli-startup-guard.ts` (+ `tests/unit/main/cli/cli-startup-guard.test.ts`), `src/renderer/cli-raster/cli-raster-contract.ts` (inside the owned dir glob). Pure/Electron-free so they can be unit tested · cost if wrong: file ownership matrix gets 6 more rows.
6. Real-launcher cases (SIGINT/SIGTERM, direct-run guards) in `cli-render-launcher.test.ts`, not in `cli-render.test.ts` · because that file needs a build in `out/` and the render-core file must not · cost if wrong: none; both match `cli-render*.test.ts`.
7. Raster timeout = 30 s + 50 ms per picture (cap 300 s) instead of a flat 30 s · because a long SRT has hundreds of cues · cost if wrong: slower failure report for a stuck page on a big project.
8. Raster page CSP is tighter than index.html (`media-src 'none'`, no `beto-media:`) · page loads no media · cost if wrong: none seen.
9. Error-line `reason` is printed only if it is a short token · the audio guard sets free text that could quote a path · cost if wrong: an agent loses a reason string.
10. Golden asserts the subtitle as a luma gain in its row band, not `SUBTITLE_INK` dark pixels · in 9:16 the subtitle (y 0.9) sits in the black bar, so dark outline pixels are invisible there · cost if wrong: threshold (3) was set from measured 22-31 vs 8.
11. P01 items done here: L6 (log dir via `appPaths().userData`, honours `BETO_USER_DATA_DIR`), L9 (switch before `--` refused, exit 2), direct-run `BETO_CLI_USER_DATA_DIR` (used only if it is a real, own, 0700 `beto-cli-*` folder directly in the temp dir; else a private folder is made) · cost if wrong: none.

## Observations (not defects of this phase, but seen)
- **JOB_STALLED flake, 4 sequences, shared machine.** In 4 of ~20 golden sequences an ffmpeg export got no `-progress` for 60 s (`STALL_WATCHDOG_MS`) and failed: twice in the APP's own export (`export failed: JOB_STALLED`, before the CLI ran), once with the CLI export, and one render exit 1 that left `beto-cli-export-*` behind (the process was gone before its `finally`; I could not reproduce the cause, which is why `removeLiveCliTemps` exists). Every stall happened in a sequence that followed heavy runs or a killed run; 12 consecutive runs after that, and 3 at the very end, were green. Another agent's scratch (`…/scratchpad/mut/…fake-ffmpeg.mjs --mode=hang-sil`) was running on the same machine. I have no proof of cause. The spec now prints the render's stdout tail in the failure message.
- A second signal exits immediately and may leave the `.part` beside the output (the runner's cleanup is not awaited); the export temp folder is removed anyway.
- A direct run (no launcher) can still leave its own `beto-cli-*` userData folder: Chromium re-creates it during `app.exit`, so the launcher owns the cleanup (P01 note, unchanged; the new test only asserts the foreign folder stays empty).
- The CLI log (`beto-cli done`, exit code only) goes to the real BETO userData `logs/cli/main.log` when `BETO_USER_DATA_DIR` is not set; my hand runs wrote there too (`~/Library/Application Support/BETO/logs/cli/main.log`, lines `beto-cli done {"exit":N}`).

## For the security-auditor brief (step 10, not run)
- Launcher/argv: `--` separator, strict `parseArgs`, new direct-run guard (`strayStartupSwitches`) and tests; `ELECTRON_RENDERER_URL` is ignored (hardening called with `{}`, the page is loaded from `app://beto` only).
- Grants: read = project file + the assets of the project that pass `vetMediaPaths` (a project file can name any media-extension path; same trust as opening it in the app); write = exactly `allowWrite(output)`; S-03 is the app's own (`is-input`, `exists`, `.mp4` after symlink resolution).
- Hidden window: sandbox, contextIsolation, CSP, preload with two calls, sender id + main-frame + exact URL check on both channels, handlers removed after use, `checkRasters` still applied, `denyAllPermissions`, window never shown (golden `visibleWindows 0`), destroyed in every path.
- Temp: `beto-cli-export-*` under `os.tmpdir()`, 0700, removed in `finally`, plus `removeLiveCliTemps`; separate scratch userData from the launcher (0700, removed by the launcher); not the app's `export-tmp`.
- No stderr echo: error lines carry code + token reason only (unit-tested with a path in message and details).
- P01 deferred Lows not in my files, still open: L2 (extension check on typed path vs canonical write target, `cli-import.ts`), L4 (`isDerivedPath` default false for the CLI), L5 (failure code guessed from the typed name), L8 (`electron-builder.yml` `files: out/**/*` now also ships `out/preload/cli-raster.js`, `out/renderer/cli-raster/` and `cli.js`; unreachable as an entry in the packaged asar but dead code with a wrong `REPO_ROOT`). Decide exclude-or-keep.
- Also for the audit: R1 (shared chunk), the diag line is compiled out of release builds (checked).

## Files (all inside the worktree)
Modified: `docs/API_CONTRACT.md` (+4/-3), `electron.vite.config.ts` (+5/-3), `src/main/cli/cli-main.ts` (+77/-21, now 147 lines).
New source: `src/main/cli/cli-render.ts` (144), `cli-job-events.ts` (62), `cli-raster-host.ts` (98), `cli-raster-result.ts` (49)*, `cli-startup-guard.ts` (27)*, `src/preload/cli-raster-preload.ts` (12), `src/renderer/cli-raster/cli-raster.html` (15), `cli-raster-page.ts` (25), `cli-raster-contract.ts` (22)*.
New tests: `tests/unit/main/cli/cli-job-events.test.ts`, `cli-raster-result.test.ts`*, `cli-startup-guard.test.ts`*; `tests/integration/cli/cli-render.test.ts` (11 tests), `cli-render-guards.test.ts` (5), `cli-render-launcher.test.ts` (6), `cli-render-kit.ts`*; `tests/golden/cli-render-matches-app-export.spec.ts` (197 lines, 5 tests, tag `@media`).
`*` = outside the literal OWNED list (ruling 5). `git status --porcelain` shows only these paths; `node_modules` and `vendor/ffmpeg` in the worktree are symlinks to the main checkout (ignored), generated fixtures were made with `npm run fixtures:gen`. Every new source file is untracked: `git add` them before any clean-clone build.
Type-safety scan (18 files): 0 critical/high, 4 low (`as` on `ipcRenderer.invoke` result and 3 test `JSON.parse` casts).

## Unresolved questions
1. R1: keep the `chunkFileNames` line, or fix `rendererDir()` in `app-protocol.ts` (and the preload path in `create-main-window.ts`) so no module depends on its chunk location? Khuyến nghị: keep the config line for this merge (one line, proven by app e2e/golden), and open a small ticket to remove the `__dirname` dependence. Hệ quả nếu chọn sai: if neither is kept, the next module shared by both entries re-breaks `app://` silently (blank window, only e2e/golden notices). Độ tin cậy: cao (reproduced and fixed, proven by 84 e2e + 5 golden + aspect-4x3).
2. JOB_STALLED flake on the shared machine: open a ticket next to T-119 or ignore? Khuyến nghị: ticket with the 4 sequences above; before release run the new golden 3 times in a row on a quiet machine. Hệ quả nếu chọn sai: a stall in CI/golden reads as a CLI bug, or a real encoder stall (VideoToolbox) goes unnoticed. Độ tin cậy: thấp-trung bình (no cause proven; only correlation with load and a hung fake-ffmpeg process of another agent).
3. Should a second signal also wait for the runner to delete the `.part`? Khuyến nghị: no, keep "second signal = leave now" (documented). Hệ quả nếu chọn sai: a user who presses Ctrl-C twice can find a `.part` file next to the output (harmless, ignored by the app). Độ tin cậy: trung bình.
4. Exit-1 reasons for `render` go to stdout only (F1 wording). Should they also be echoed to stderr as `{code,message}` like the other commands? Khuyến nghị: no (one stream per command; docs say so). Hệ quả nếu chọn sai: agents written against the other commands' "errors on stderr" rule miss render failures until they read stdout. Độ tin cậy: trung bình.
5. L8: exclude `out/main/cli.js`, `out/preload/cli-raster.js`, `out/renderer/cli-raster/**` from `electron-builder.yml` `files`? Khuyến nghị: exclude (the CLI is repo-build only, Q2 of the plan) and let the auditor confirm. Hệ quả nếu chọn sai: dead code and a second HTML page ship to users. Độ tin cậy: trung bình-cao.

## Fix round 1 (security audit S-01, S-02, S-03, L8)

Audit: `plans/20261215-0735-beto-studio-fr-batch-1/reports/security-auditor-261217-t109-p02-cli-render.md` (MERGE_WITH_FOLLOWUP, 0 C / 0 H / 1 M / 2 L). Same worktree, branch `feat/t109-cli-p02`, nothing committed or staged. This section supersedes the lines above about a second signal ("exits 130 at once, temp removed anyway", and the "survivor" mutant note).

### Result per item
| Item | Fix | Files |
|---|---|---|
| S-01 Medium | `exportTmpRoot = fromLauncher ?? tmpdir()` in cli-main: the export temp folder now lives inside the launcher's scratch folder, which the launcher removes on every exit. Launcher: `exitCodeFor` gives 130 for SIGINT and SIGTERM (other signal = 1); `removeScratch` retries and never throws (an orphan may still write for a moment). | `src/main/cli/cli-main.ts`, `scripts/cli/beto-cli.mjs` |
| S-02 Low | `cli-render.ts` does `lstat` on the project path before any read; a non-regular file gives stdout `{type:error, code:VALIDATION_ERROR, reason:project-not-regular-file}`, exit 1. Both reads (`readProjectForCli`, `openProjectFile`) are wrapped in `unlessAborted`. `project-file-service.ts` not touched. | `src/main/cli/cli-render.ts` |
| S-03 Low | `strayStartupSwitches` replaced by `startupRefusal(process.argv.slice(1))`: refuses a dash argument before `--` (also one ahead of the entry file) and any start without `--`. Message names the switch, or points to the launcher. | `src/main/cli/cli-startup-guard.ts`, `cli-main.ts` |
| L8 | `files:` in `electron-builder.yml` excludes `out/main/cli.js`, `out/preload/cli-raster.js`, `out/renderer/cli-raster/**`, `out/renderer/assets/cli-raster-*.js`. | `electron-builder.yml` (outside OWNED, PM-approved) |
| Docs | API_CONTRACT: launcher-only start, second-signal behaviour, temp folder location, new `project-not-regular-file` reason, changelog row. | `docs/API_CONTRACT.md` |

New or changed tests (all new files are untracked): `tests/integration/cli/cli-render-signals.test.ts` (signal tests moved out of `cli-render-launcher.test.ts`, which was 118 lines), `tests/integration/cli/cli-render-shim.ts` (ffmpeg shim helper, outside the literal OWNED list like `cli-render-kit.ts`), `cli-render-launcher.test.ts` (direct-run shapes), `cli-render-guards.test.ts` (FIFO, device, stuck reads), `tests/unit/main/cli/cli-startup-guard.test.ts`, `scripts/cli/beto-cli.test.mjs` (+2: `exitCodeFor`, `removeScratch`). Test-only deps added to `CliRenderDeps`: `readProject?`, `openProject?` (same pattern as the existing `createRunner?`).

### RED evidence (old `out/` build and old source, before any fix)
- Unit `npm run test:unit -- tests/unit/main/cli/cli-startup-guard.test.ts`: exit 1, 6 failed (`startupRefusal is not a function`).
- Integration, under the out-lock, old release build: exit 1, 9 failed, 16 passed.
  - S-03: `test_cliMain_direct_run_with_a_switch_without_any_separator_...`, `..._after_the_command_without_a_separator_...`, `..._before_the_entry_file_...`, `test_cliMain_direct_run_without_a_separator_is_refused_even_with_no_switch`. (The shape "before the separator" passed on old code: it was already refused; kept as a regression.)
  - S-02: `test_cliRender_fifo_project_file_is_refused_at_once_exit_1` failed by hanging until its 10 s timeout (10010 ms); the device case, and the two stuck-read cases (old code ignores the injected reads and renders to the end, exit 0 instead of 130) failed too.
- S-01, first attempt: the spaced double-signal tests PASSED on old code at quality 0 with real ffmpeg, because the cancel finished inside the 30 ms gap, so the second signal never arrived mid-wind-down. A test that can pass without testing the bug is not acceptable, so the shim got a `stopDelayMs` (1500 ms): the first signal's cancel is held open and the second signal always lands in it. Old code, shim variants plus a real-ffmpeg quality 2 variant: 4 of 4 red (SIGINT: `beto-cli-export-*` left; SIGTERM: exit 1 instead of 130 and a folder left). I then dropped the real-ffmpeg variants: on the fixed launcher with only the SIGTERM mapping broken they did not fail (timing), so they are not a guard. The audit's real-ffmpeg repro stays as evidence in the audit report.

### GREEN and mutants (after the fix)
- Mutant A, `exportTmpRoot = tmpdir()` (S-01 core reverted): `cli-render-signals` 4 failed (the double-signal tests at that time: 2 shim and 2 real-ffmpeg variants), killed.
- Mutant B, launcher maps only SIGINT to 130 (rebuilt clean first; the first attempt reused a stale mutant-A build and is discarded): `test_cliRender_second_SIGTERM_30ms_later_exits_130_and_leaves_no_beto_cli_folder` fails (`expected 1 to be 130`), and the unit `test_betoCli_exit_code_is_130_when_sigint_or_sigterm_ended_electron` fails. Killed.
- Mutant C, `runner.cancelAll()` neutralised: `test_cliRender_first_SIGINT_stops_an_ffmpeg_that_only_ends_on_sigterm` and the SIGTERM twin both time out at 60 s (the shim never ends), killed. No shim process left (`ps` checked).
- Quit-kill lesson (real ffmpeg dies of SIGPIPE, so "ffmpeg is gone" can pass falsely): the two `first_%s` tests use a shim that leaves the process group (setsid), ignores SIGPIPE and exits only on SIGTERM, so it ends only because `cancelAll()` told it to (mutant C proves this). The double-signal tests assert only the exit code and the absence of `beto-cli-*` folders; both come from the launcher, not from ffmpeg dying, so they cannot pass or fail because of SIGPIPE. They do not assert that the ffmpeg orphan is gone: after a hard kill the shim orphan stays up (cleaned in `afterEach`); a real ffmpeg ends itself within its next progress write.
- Survivor mutant (`removeLiveCliTemps()` removed from `finish()` in cli-main): NOT covered, and cannot be reached by a signal test. I tried a direct-run test with two SIGINT in one tick: Electron exits by signal (status null, not 130) on the old and the new build, so the signals do not coalesce and `finish()` never runs for a second signal; the earlier launcher test most likely looked green because the launcher mapped the signal death to 130 (inferred from the null status, not separately traced). The only JS path into `finish()` with a temp folder alive is an uncaught error or unhandled rejection inside a render, which needs a test hook. The function itself keeps its in-process unit test. I deleted the direct-run test.

### Commands and exit codes (after the fixes, in this order)
| Command | Exit | Result |
|---|---|---|
| `npm run typecheck` | 0 | clean |
| `npm run lint` | 0 | clean |
| `npm run test:unit` | 0 | 253 files, 2083 passed |
| `node --test scripts/cli/beto-cli.test.mjs` | 0 | 6 pass, 0 fail |
| `with-out-lock -- sh -c 'npm run build && npm run test:integration:run -- tests/integration/cli'` | 0 | 6 files, 50 passed |
| same three signal/launcher/guards files, 5 more runs in a row (`with-out-lock`) | 0 x5 | 22 passed each, no flake |
| `with-out-lock -- run-awake -- npm run test:golden -- tests/golden/cli-render-matches-app-export.spec.ts` | 0 | 5 passed (14.4 s) |
| `npm run dist` (pack dry-run, wraps its own lock) | 0 | `dist/mac-arm64/BETO.app` built, ad-hoc signed |
| `npm run verify:dist -- dist/mac-arm64/BETO.app` | 0 | every check exit 0 (`codesign-verify`, `fuses`, `asar-layout`, `licence-files`, `check-macho-bundle`, ...) |
| `npm run gate:release` (last, unwrapped) | 0 | "no test hooks in .../out"; no `diag` / `visibleWindows` in `out/main/cli.js` |
| Type-safety scan of 20 changed files | n/a | 0 critical, 0 high, 5 low (`as` casts in tests and the preload) |

Packaging proof: `asar list dist/mac-arm64/BETO.app/Contents/Resources/app.asar` (549 entries) holds `/out/main/index.js`, `/out/main/app-protocol-BNQH1L7C.js`, `/out/preload/index.js`, `/out/renderer/assets/collect-export-rasters-CxDy6OD0.js`; no `cli.js`, `cli-raster.js`, `cli-raster/` or `cli-raster-*.js` (the only `cli` matches are `react-dom/.../react-dom-client*` and `client.js`). Not done: launching the packaged app (it would use the real user's data folder). `electron-builder` printed "cannot find path for dependency" for six dependencies because `node_modules` in this worktree is a symlink to the main checkout; unrelated to the globs. I removed `dist/` after the check. The shared `out/` ends as the release build from `gate:release`.

### Rulings (new, plus the PM's decisions on my earlier questions)
- Ruling: FIFO or device project path gives stdout `VALIDATION_ERROR` + `project-not-regular-file`, exit 1 · because the PM asked for the existing validation error shape and the same shape already carries `preset-aspect` and `extension` · cost if wrong: the audit's test name expected exit 2; `/dev/zero` used to give exit 2 `IO_PERMISSION_DENIED` and now gives exit 1, one line to change if agents want exit 2.
- Ruling: the `lstat` check runs on the canonical path and falls through when `lstat` fails, so a missing file keeps its exit 2 `PROJECT_FILE_NOT_FOUND` · because existing tests and the contract rely on it · cost if wrong: none.
- Ruling: the direct-run guard now requires `--` (the CLI refuses `electron out/main/cli.js capabilities`) · because the PM said so and Electron keeps the `--` in argv (measured with a scratch app: `[electron, main.js, "--", "capabilities"]`) · cost if wrong: someone who ran the entry file by hand without `--` gets a USAGE error with the launcher hint.
- Ruling: `removeScratch` retries (10 x 100 ms) and swallows errors · because an orphaned ffmpeg can still write into the folder for a moment, and a throw in the `exit` handler would change the exit code from 130 · cost if wrong: a folder the OS purges later.
- Ruling: the deterministic S-01 tests use only the slow-stop shim (see RED evidence) · cost if wrong: no real-ffmpeg double-signal test remains; the audit's repro covers it by hand.
- PM decisions recorded: keep `chunkFileNames` in `electron.vite.config.ts` (ticket T-122); the JOB_STALLED flake is ticket T-123; second signal = leave now, with the temp folders now removed by the launcher; render exit-1 output stays on stdout only.

### Known gaps (not fixed here)
- A direct run of Electron (no launcher) after a second signal still leaves `beto-cli-export-*` in the temp dir: no JS runs and nobody cleans up. Documented in the API contract as unsupported.
- After a hard kill, an ffmpeg that ignores SIGPIPE would keep running (real ffmpeg stops at its next progress write, within about half a second). Not asserted by any test.
- S-02 `O_NONBLOCK` in `project-file-service.ts` is left to the PM's ticket. Until then the app's own project open still hangs on a FIFO; the CLI no longer reaches it for the main path (the TOCTOU swap case is abortable).
- `validate` and `import` (phase 01 code) still use `readProjectForCli` with no pre-`lstat`, so `validate` on a FIFO should still hang (by inspection, not run). Same cause, outside this phase's render scope.
- L2, L4, L5, L8 of P01: L8 done here; L2, L4, L5 still open in files this phase does not own.

### Unresolved questions
1. Should `validate` and `import` also refuse a non-regular project path before reading it? Khuyến nghị: yes, move the `lstat` into `readProjectForCli` (phase 01 file `cli-validate.ts`) in a small follow-up; render would then need no check of its own. Hệ quả nếu chọn sai: an agent that runs `validate` on a pipe hangs and ignores the first signal, same as the audit's S-02. Độ tin cậy: cao.
2. Should the FIFO/device refusal be exit 2 (unreadable file) instead of exit 1? Khuyến nghị: keep exit 1 (the PM's shape) unless agents need to tell "bad input path" from "bad project". Hệ quả nếu chọn sai: a script that branches on exit 2 for "cannot read project" will treat a pipe as a domain failure. Độ tin cậy: trung bình.
3. Should the launcher also reap the process group of Electron after a hard kill so a SIGPIPE-ignoring ffmpeg cannot outlive it? Khuyến nghị: no for now (real ffmpeg stops by itself; setsid shims would escape a group kill anyway). Hệ quả nếu chọn sai: a non-standard ffmpeg build could keep encoding for a while after a double Ctrl-C. Độ tin cậy: trung bình.

## Fix round 2 (non-regular project path for validate and import)

PM rulings: do it now in the shared read path; keep exit 1 for the refusal; no process-group reaping for now (recorded below). Same worktree, branch `feat/t109-cli-p02`, nothing committed or staged.

### Change
- `src/main/cli/cli-validate.ts` (phase 01 file, PM-authorised): `readProjectForCli` now `lstat`s the canonical path first. A pipe or device returns `{ok:false, errors:[{code:'VALIDATION_ERROR', entityId:null, path:'/', message:'The project path is not a regular file'}], notRegularFile:true}`. A missing or unreadable path still falls through to the read and keeps its exit 2.
- `validate` prints that as `{ok:false, errors:[...]}`, exit 1. `import` takes its existing "read but not usable" branch: exit 1, same `out`, `err {code:'VALIDATION_ERROR', message}`; `--aspect` does not turn a pipe into a new project. `render` maps `notRegularFile` to stdout `{type:error, code:VALIDATION_ERROR, reason:project-not-regular-file}`, exit 1 (unchanged output).
- `src/main/cli/cli-render.ts`: duplicate `lstat` check, `isSpecialFile` and the `fs/promises` `lstat` import removed (151 lines). The `unlessAborted` wrap on the reads stays.
- `docs/API_CONTRACT.md`: the `validate` bullet and the render bullet and the changelog row now say all three commands refuse a non-regular path.
- New test file (outside the literal OWNED list, as the PM's change reaches a phase 01 file): `tests/integration/cli/cli-project-not-regular-file.test.ts`, 3 tests.

### RED, then green
- Before the change, `npm run test:integration:run -- tests/integration/cli/cli-project-not-regular-file.test.ts`: exit 1, 3 failed, 0 passed.
  - `test_cliValidate_fifo_project_is_refused_at_once_exit_1`: hangs, fails by the 5 s timeout (5009 ms). This is the proof that the current `validate` hangs on a pipe.
  - `test_cliImport_fifo_project_is_refused_at_once_exit_1_and_nothing_is_written`: same hang, timeout at 5004 ms.
  - `test_cliValidate_device_project_is_refused_exit_1` (`/dev/zero`): `expected 2 to be 1`.
  - Cleanup: `afterEach` opens the pipe's write end, so no read stays blocked after a failing run.
- After the change: the new file plus `cli-render-guards.test.ts`: exit 0, 12 passed.
- Mutant (check disabled with `false &&` in `readProjectForCli`): 5 failed, 7 passed. Red: the three new tests and the two render tests (`fifo`, `device`), so the render tests now cover the shared path. Restored and diffed clean.

### Commands and exit codes (after the change)
| Command | Exit | Result |
|---|---|---|
| `npm run typecheck` | 0 | clean |
| `npm run lint` | 0 | clean |
| `npm run test:unit` | 0 | 253 files, 2083 passed |
| `node --test scripts/cli/beto-cli.test.mjs` | 0 | 6 pass, 0 fail |
| `with-out-lock -- sh -c "npm run build && npm run test:integration -- tests/integration/cli"` | 0 | 7 files, 53 passed |
| `npm run gate:release` (last, unwrapped) | 0 | "no test hooks in .../out" |
| Not run this round | | the golden and the e2e smoke (the change touches only the pre-open check; the golden never takes that path) |

No `ps` leftovers (no shim or `mkfifo` process).

### Rulings
- Ruling: for `validate` and `import` the refusal keeps each command's own output shape (`{ok:false, errors:[...]}`) with code `VALIDATION_ERROR`; the `reason` token `project-not-regular-file` is only in `render`'s JSON lines · because `CliError` has no `reason` field and adding one would change the documented `validate` output · cost if wrong: an agent that wants the token from `validate` must match on `message`; adding `reason` to `CliError` is one field.
- Ruling: the marker is a new optional field `notRegularFile` on `CliValidation` (like `unreadable`), not a new code · because render needs to tell this case from a schema error · cost if wrong: none.

### Known gaps (updated)
- Closed: `validate` and `import` hanging on a pipe.
- Recorded as decided by the PM: no process-group reaping in the launcher after a hard kill. An ffmpeg that ignores SIGPIPE could keep running after a double Ctrl-C; real ffmpeg stops at its next progress write. A setsid process would escape a group kill anyway.
- Still open: a direct Electron run (no launcher) leaves `beto-cli-export-*` after a second signal (documented as unsupported); the app's own project open still blocks on a pipe (PM ticket for `O_NONBLOCK` in `project-file-service.ts`); P01 Lows L2, L4, L5.

### Unresolved questions
1. Should `CliError` get an optional `reason` field so `validate` and `import` also print the token `project-not-regular-file`? Khuyến nghị: no for now; the code `VALIDATION_ERROR` plus the message is enough for an agent, and the field would widen a documented shape. Hệ quả nếu chọn sai: an agent that only reads `reason` (as it does for `render`) cannot tell a pipe from another validation error in `validate`. Độ tin cậy: trung bình.

## Fix round 3 (code review `code-reviewer-261218-t109-p02-review.md`)

Same worktree and branch, nothing committed or staged. PM rulings (delegation C) applied; L-6 and L-8 skipped, L-3 left to the PM.

### Per item
| Item | What was done | Evidence |
|---|---|---|
| M-2 (blocks merge) | 3 tests in `tests/integration/cli/cli-render.test.ts` (`describe rasterFailure`), project with a text overlay and an injected `rasterize`: free-text page error gives stdout exactly `{type:error, code:INTERNAL, reason:raster-failed}` with no path or page text anywhere; `RASTER_TIMEOUT` gives `raster-timeout`; an abort while the page never answers gives exit 130 + `JOB_CANCELLED`, no temp left. | below |
| M-1 | Docs only: a terminal Ctrl-C reaches Electron twice, so exit 130, last stdout line is a `progress` line (no `JOB_CANCELLED`), nothing left; `kill <launcher pid>` gives `JOB_CANCELLED`. Launcher not made `detached` (PM ticket). | `docs/API_CONTRACT.md` |
| L-1 | `liveTemps`, `removeLiveCliTemps`, the call in `finish()`, its test and the `rmSync` import are deleted. The comment on `onSignal` in `cli-main.ts` no longer mentions a second signal reaching JS. | `rg` over both files: no `liveTemps` or `removeLiveCliTemps` left |
| L-2 | Launcher forwards SIGHUP too (SIGINT, SIGTERM, SIGHUP) and records the first signal it got. `exitCodeFor(code, signal, received)`: 129 for SIGHUP (both a native death and the CLI's graceful 130 when the launcher received SIGHUP), SIGINT/SIGTERM stay 130, other signals 1. Scratch folder removed on each. | below |
| L-4 | Contract: directory is also refused (`project-not-regular-file`, exit 1; new test for `validate` on a directory); `INTERRUPTED` stderr line for a signal outside `render`; exit code 129 added; the ~3.4k-character render bullet split into short sub-bullets (stdout, exit 1 list, exit 2, signal once, signal twice, grants and temp, window). Changelog row extended. | `docs/API_CONTRACT.md` |
| L-5 | Dead fallback `'PROJECT_SCHEMA_INVALID'` in `cli-render.ts` replaced by the documented `SCHEMA_INVALID` (the type needs a string; `errors` is never empty when `ok` is false). | typecheck 0 |

### RED / mutants
- M-2, run on the real code: 3 passed. Then two mutants of `cli-render.ts`, each restored and diffed clean:
  - Reason guard removed (`const word = err instanceof Error ? err.message : 'raster-failed'`): 2 failed (`..._free_text_error_gets_the_generic_reason...`, `..._raster_timeout_status_word...`), 1 passed. Killed.
  - `unlessAborted` removed around `d.rasterize(...)`: `test_cliRender_signal_while_the_text_pictures_are_being_drawn_exits_130` fails by its 10 s timeout (10010 ms). Killed.
- L-2, before the launcher change: `node --test scripts/cli/beto-cli.test.mjs` exit 1, `test_betoCli_exit_code_is_129_when_the_terminal_hung_up` failed (6 pass, 1 fail). Integration `test_cliRender_sighup_cancels_exits_129_and_leaves_no_beto_cli_folder` failed by its 60 s timeout: the launcher died of SIGHUP and left Electron running (its pipes stayed open). I checked with `ps` afterwards: no `out/main/cli.js` or shim process was left. After the change: node 7 pass; the SIGHUP test passes (exit 129, last line `JOB_CANCELLED`, shim gone, nothing in `beto-cli-*`).
- Host test for `cli-raster-host.ts` (timeout, handler removal): not added. It needs a real `BrowserWindow` in the Electron main process, so it is not cheap; the happy path stays covered by the golden. The two failure words that matter for output are now pinned through `cli-render.ts`.

### Commands and exit codes (after all edits, in this order)
| Command | Exit | Result |
|---|---|---|
| `npm run typecheck` | 0 | clean |
| `npm run lint` | 0 | clean |
| `npm run test:unit` | 0 | 253 files, 2083 passed |
| `node --test scripts/cli/beto-cli.test.mjs` | 0 | 7 pass, 0 fail |
| `with-out-lock -- sh -c "npm run build && npm run test:integration -- tests/integration/cli"` | 0 | 7 files, 57 passed (53 + 3 raster + SIGHUP + directory, minus the deleted `removeLiveCliTemps` test) |
| `with-out-lock -- run-awake -- npm run test:golden -- tests/golden/cli-render-matches-app-export.spec.ts` | 0 | 5 passed (13.6 s) |
| `npm run gate:release` (last, unwrapped) | 0 | "no test hooks in .../out" |

### Rulings
- Ruling: for SIGHUP the launcher returns 129 also when the CLI itself exits 130 after a graceful cancel, based on the first signal the launcher received · because the PM asked for 129 for SIGHUP and Electron does the graceful path for it (the reviewer saw `JOB_CANCELLED`) · cost if wrong: a script that tests for 130 after a hang-up sees 129; one line in `exitCodeFor`.
- Ruling: a render that finished with 0 or 1 before a SIGHUP took effect keeps its own code · because only the CLI's "interrupted" code is rewritten · cost if wrong: none.
- Ruling: the contract names `kill <launcher pid>` as the way to get the `JOB_CANCELLED` line · because that is what the signal tests do and what the reviewer measured · cost if wrong: none.

### Known gaps (updated)
- `cli-raster-host.ts` end paths (timeout, crash, load failure, handler removal) have no test of their own.
- Terminal Ctrl-C prints no `JOB_CANCELLED` line (documented); `detached` launcher is the PM's ticket.
- Unchanged from before: a direct Electron run leaves `beto-cli-export-*` on a hard kill (unsupported, documented, and now with no `finish()` cleanup either, per L-1); no process-group reaping; app-side `O_NONBLOCK` (T-124); P01 Lows L2, L4, L5; the golden spec is 197 lines (L-7, next edit must split it); `jsonLines` copied in 4 test files (L-8, skipped).
- L-3: phase 04 (PR #11) also edits `docs/API_CONTRACT.md` and `PROJECT_STATUS.md`; the PM rebases whichever merges second.
- L-7 reminder: every new file is untracked; `git add` them (not `-A`) before any commit or clean-clone build.

### Unresolved questions
1. Should a test for `cli-raster-host.ts` be added as an Electron e2e (a hidden window that never answers, to see `RASTER_TIMEOUT` and the removed IPC handlers)? Khuyến nghị: not for this merge; open a ticket and use the `__TEST_HOOKS__` diag path if it is done. Hệ quả nếu chọn sai: a change to the host's end paths (a handler left registered after a timeout) stays green. Độ tin cậy: trung bình.
