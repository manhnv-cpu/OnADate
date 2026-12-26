## Summary
- Scope: OnADate worktree `agent-a134035555a1e7ef3`, branch `feat/t109-cli-p02`, working tree vs 85d2540 (3 modified + 18 untracked files) · surface: CLI argv, project file as untrusted input, hidden raster window + IPC, temp/output files, signals, build config · env: macOS, Electron 45.3.0 dev binary from `node_modules`, release build in `out/` (built 23:24, after the last source edit at 23:18)
- Verdict: MERGE_WITH_FOLLOWUP (no Critical or High; no verdict floor applies: no secret, money or personal-data path)
- Findings: 0 Critical, 0 High, 1 Medium, 2 Low · scanner: 0 findings over 21 files · gitleaks: not run (not installed) · npm audit: not run (no `package.json`/lockfile change in the range)
- Top finding: S-01. A second SIGINT/SIGTERM kills the CLI through Chromium's default signal action. No JSON line is printed, SIGTERM gives exit 1, and `beto-cli-export-*` is left with segments, audio and text PNGs (4 of 4 runs).
- Coordinator check: in CLI mode, nothing can veto a quit except cli-main's own handler, which always vetoes it. The app's `will-quit` wiring is not affected. A first signal can still be swallowed without the process ending (S-02). See "Coordinator question: before-quit".
- L8: the shipped app never runs `beto-cli`. Excluding the CLI files from `electron-builder.yml` does not break the video team. See "L8 answer".
- Not assessed: SIGHUP and closing the terminal; a full `gate:release` rerun (I used the existing release `out/` and `check:test-hooks`); golden and e2e reruns.

## Findings

### S-01 [Medium] A second signal skips all cleanup: export temp folder left, no JSON line, SIGTERM exits 1
- Boundary: terminal or agent signal → CLI exit path → temp files holding the project's user content.
- Scenario: `render` of a 10 s clip at quality 2. On the first progress line, send SIGTERM to the Electron pid, then a second SIGTERM 30 ms later. Harness: `/private/tmp/claude-501/s/268136240296/scratchpad/audit-p02/sigtest.mjs`.
  - electron-term (1 signal): exit 130, last line `JOB_CANCELLED`, nothing left (correct).
  - electron-double-term: exit 1, last line is a progress line, `beto-cli-export-SZNLl1` left.
  - electron-double-int: exit 130 (from the launcher's mapping), `beto-cli-export-t2Kw9D` left.
  - launcher-double-term: exit 1, `beto-cli-export-DlSy89` left.
  - launcher-double-int: exit 130, `beto-cli-export-W9Mvh7` left.
  - Each left folder (0700) held `audio.m4a`, `seg-0000.mp4`, `segments.ffconcat` and `raster-<uuid>.png` (the rendered text of the project). No ffmpeg survived. No `.part` was left in these runs. I deleted the 4 folders.
- Evidence:
  - After the first signal, Chromium resets the signal to its default action, so the second signal kills Electron before any JS runs. `onSignal()` → `finish()` → `removeLiveCliTemps()` never executes (`src/main/cli/cli-main.ts:122-133`, `:78`).
  - The temp folder sits under `os.tmpdir()`, which the launcher does not clean: `src/main/cli/cli-main.ts:87` `tmpRoot: tmpdir()`, `src/main/cli/cli-render.ts:135`.
  - The launcher maps a signal death to 130 only for SIGINT: `scripts/cli/beto-cli.mjs:55` `process.exit(code ?? (signal === 'SIGINT' ? 130 : 1))`.
  - Why the dev test passes: `tests/integration/cli/cli-render-launcher.test.ts:71-72` sends both SIGINTs in the same tick. They coalesce into one pending signal, so the graceful path runs. This is also why the dev report's "survivor" mutant (removing `removeLiveCliTemps()` from `finish()`) is not caught: that line is unreachable on the path it was written for.
  - `docs/API_CONTRACT.md` (render bullet) and the dev report's line "second signal exits 130 at once … the export temp folder is removed anyway" do not match this behaviour.
- Impact: user content (text PNGs, partial video) stays in the per-user temp dir until the OS purges it. An agent sees exit 1 and no error line after a double SIGTERM (for example a supervisor that escalates), and the contract promises 130. Same-user only (`$TMPDIR` is 0700), so this is not cross-user disclosure.
- Remediation (smallest):
  1. In `cli-main.ts:87`, pass `tmpRoot: fromLauncher ?? tmpdir()`, so the export temp lives inside the launcher's scratch folder. The launcher removes that folder on any child exit, including SIGKILL (`scripts/cli/beto-cli.mjs:45,53-54`). This needs `fromLauncher` hoisted out of the `else` block.
  2. In `beto-cli.mjs:55`, map any signal death to 130.
  3. Fix the test: separate the two signals by at least 30 ms, and add a SIGTERM variant.
  4. Update the API_CONTRACT sentence: the `.part` beside the output can remain after a second signal.
- Verify with: `test_cliRender_second_sigterm_30ms_later_exit_130_and_no_beto_cli_export_left` in `tests/integration/cli/cli-render-launcher.test.ts`.
  - Arrange: launcher render of a 10 s clip, per-test TMPDIR.
  - Act: SIGTERM, wait 30 ms, SIGTERM.
  - Assert: exit 130 and `leftovers()` is empty.
- Confidence: high (4 of 4 runs; the single-signal control is clean).

### S-02 [Low] A FIFO as the project file hangs `render` forever and the first signal is swallowed
- Boundary: project path (argv or agent-chosen) → `readRegularFile` → open(2).
- Scenario: `mkfifo in/pf.beto.json`, then `beto-cli render in/pf.beto.json o.mp4 --preset vertical1080 --quality 0`. The process hung for more than 10 min (pid 88920). One SIGTERM: still alive after 6 s. The second SIGTERM killed it (launcher exit 1).
- Evidence:
  - `src/main/project/project-file-service.ts:38` `open(path, O_RDONLY | O_NOFOLLOW)` blocks on a FIFO with no writer. The `isFile()` check on line 41 runs only after open returns.
  - The call path is `src/main/cli/cli-render.ts:110` → `src/main/cli/cli-validate.ts:97`, with no abort hook.
  - `src/main/cli/cli-main.ts:124-125` sets `rendering = true` at render start, so the first signal only calls `abortRender.abort()`, which nothing in this stage observes.
- Impact: an agent waits forever on one render and a polite stop is ignored. DoS of one CLI run only.
- Remediation: add `constants.O_NONBLOCK` to the open flags at `project-file-service.ts:38`. Regular files are unaffected; a FIFO then opens at once and line 41 refuses it. This is a shared app file, not OWNED by the phase, so the PM routes it. In `cli-render.ts`, also wrap `readProjectForCli` and `openProjectFile` with the existing `unlessAborted(…, d.signal)`.
- Verify with: `test_cliRender_fifo_project_exits_2_within_5s` in `tests/integration/cli/cli-render-guards.test.ts`.
  - Arrange: `mkfifo` p.beto.json.
  - Act: runCliRender.
  - Assert: exit 2 in under 5 s.
- Confidence: high (reproduced).

### S-03 [Low] The direct-run switch guard misses two argv shapes
- Boundary: `electron out/main/cli.js …` started without the launcher → Chromium/Node switches.
- Scenario: run in a scratch folder with a 20 s kill guard.
  - A: `Electron out/main/cli.js --remote-debugging-port=0 capabilities` prints `DevTools listening on ws://127.0.0.1:59917/...`, then exit 2.
  - B: the same switch after the command prints `DevTools listening on ws://127.0.0.1:59920`, then exit 2.
  - C: `Electron --inspect=0 out/main/cli.js -- capabilities` prints `Debugger listening on ws://127.0.0.1:59921`, then exit 2 (`unknown command: …/cli.js`).
  - D: `--js-flags` before `--` is refused (correct).
  - F: the launcher with `--remote-debugging-port=0` as a user arg opens no port (correct).
- Evidence:
  - `src/main/cli/cli-startup-guard.ts:9` `return separator < 0 ? [] : …`: no `--` means nothing is refused.
  - `src/main/cli/cli-main.ts:36` `strayStartupSwitches(process.argv.slice(2))`: argv[1] (a switch placed before the entry) is never inspected.
  - The app's own guard scans `argv.slice(1)` (`src/main/index.ts:18`).
- Impact: every case still ends with exit 2, but a debug port is open until `app.exit`. `--inspect-brk` would pause main before any guard runs. Exploiting this requires controlling the Electron command line, which already equals the owner's trust. The launcher path is safe. This is hardening only, and no JS guard can stop Node's `--inspect`, which runs before the entry. The dev Electron has no fuses.
- Remediation: in `strayStartupSwitches`, treat a missing `--` as refused (the launcher always passes one). Scan `process.argv.slice(1)` minus the entry path, as `index.ts:18` does. In the API_CONTRACT, document that only the launcher is supported.
- Verify with: `test_cliStartupGuard_no_separator_refuses_switch_anywhere` and `test_cliStartupGuard_switch_before_entry_is_refused` in `tests/unit/main/cli/cli-startup-guard.test.ts`. Each one: Arrange an argv array, Act call the guard, Assert a non-empty result.
- Confidence: high (reproduced). The impact rating is medium-confidence because it depends on who can start Electron directly.

## Coordinator question: before-quit (both parts answered)
1. **Can anything veto the quit after `before-quit` in CLI mode? Only cli-main itself, always and on purpose.**
   - `src/main/cli/cli-main.ts:130-133` calls `event.preventDefault()` on every `before-quit`. The CLI never lets Electron finish a quit and ends only through `app.exit` (`cli-main.ts:78`), which emits neither `before-quit` nor `will-quit`.
   - No other veto source exists in the CLI process:
     - `out/main/cli.js` has exactly two app listeners: `:952` `window-all-closed` (no-op, so closing the hidden window does not quit) and `:1030` `before-quit`.
     - The shared chunk `out/main/app-protocol-BNQH1L7C.js` has no quit or `window-all-closed` listener (rg: 0).
     - The raster page bundles `out/renderer/assets/cli-raster-DBMhkz4w.js` and `collect-export-rasters-CxDy6OD0.js` have no `beforeunload` (rg: 0). `src/renderer/cli-raster/cli-raster-page.ts:1-25` registers none.
     - `export-quit-guard.ts:29` (before-quit veto) and `cancel-on-quit.ts:15` (will-quit) are installed only from `export-ipc.ts:30`, `jobs-ipc.ts:21` and `media-ipc.ts:34`. Those are reached only from `register-all-handlers.ts:21-25` in the app entry, and the CLI imports none of them.
     - The app's renderer close guard (`src/renderer/features/project/use-close-guard.ts:25`) runs in the main window only, and the CLI loads no such page.
   - So "job aborted but quit vetoed by someone else" cannot happen. The related failure does exist: the abort only ends the process if `runCliRender` returns, and in stages with no abort hook the process keeps running after the first signal (S-02, reproduced). A second signal is a hard kill with no cleanup (S-01).
   - The CLI runner is not wired to `will-quit`. Children are stopped only by abort → `runner.cancelAll()` (`cli-render.ts:93-94`). No ffmpeg survived in my runs.
2. **Is the app's `will-quit` cancel-on-quit wiring unaffected? Yes.**
   - `cli-main.ts` is a separate rollup entry (`electron.vite.config.ts:31`, inputs `index` and `cli`). `out/main/index.js` requires only `./app-protocol-BNQH1L7C.js` (`index.js:1`) and never `cli.js`.
   - The app's handlers are intact in `out/main/index.js`: `:659` `before-quit` (export quit guard), `:708` `will-quit` (installCancelOnQuit), `:2006` `window-all-closed`.
   - The app and the CLI never share an Electron process, so the CLI's handler cannot reach the app.
   - Not rerun by me: the dev's 84 e2e app/security specs.

## L8 answer: exclude the CLI files from `electron-builder.yml`? Yes, it is safe
- The CLI runs from the repo build, not from the installed app:
  - `scripts/cli/beto-cli.mjs:13` `CLI_ENTRY = <repo>/out/main/cli.js`.
  - `:39` uses the `electron` npm package binary.
  - `:46` spawns `electron out/main/cli.js -- …`.
  - Plan decision: `plan.md:70` ("CLI chạy từ bản build trong repo (`out/`), chưa chạy từ `/Applications/BETO.app`").
- The packaged app cannot start `cli.js`:
  - `package.json` `main: ./out/main/index.js`.
  - Fuses `runAsNode: false` and `onlyLoadAppFromAsar: true` (`electron-builder.yml:30,35`).
  - The packaged startup guard refuses any `-` switch (`src/main/index.ts:18-26`).
- The installed `/Applications/BETO.app` (0.1.0) asar contains only `/out/main/index.js` and `/out/preload/index.js`, with no `cli.js` (listed with `@electron/asar`).
- The video team's repos have no reference to `BETO.app` as a CLI. `beto-studio/CLAUDE.md:41,46` only names `beto-cli` as a future automation level.
- What shipping these files costs: dead code, plus `app://beto/cli-raster/cli-raster.html` becomes a servable page in the packaged app (harmless: without the CLI preload it does nothing).
- Exact globs to exclude: `!out/main/cli.js`, `!out/preload/cli-raster.js`, `!out/renderer/cli-raster/**`, `!out/renderer/assets/cli-raster-*.js`.
- Do NOT exclude:
  - `out/main/app-protocol-*.js`: `index.js:1` requires it.
  - `out/renderer/assets/collect-export-rasters-*.js`: the app's `index-JuD5_LCv.js` and `index.html` also reference it (rg).
- Owner: devops-engineer or fullstack-developer. `electron-builder.yml` is outside this phase's OWNED list.

## Threat model
| Boundary | Threats considered | Controls found (path:line) | Gaps |
|---|---|---|---|
| argv via launcher | Chromium switch injection, unknown options, `-`-named paths | `beto-cli.mjs:16-18` `--`; `cli-args.ts:29` strict parseArgs; cases E/F refused | none |
| argv direct to Electron | `--remote-debugging-port`, `--inspect`, `--js-flags` | `cli-startup-guard.ts:7-10`; `cli-main.ts:36-44` | S-03 |
| `BETO_CLI_USER_DATA_DIR` | point Chromium state at a foreign folder | `cli-startup-guard.ts:16-27` (realpath, own uid, 0700, direct child of tmp, `beto-cli-` prefix); `beto-cli.mjs:26` drops inherited value; case H: foreign dir stayed empty | none |
| project file | FIFO/device, oversize, schema bypass | `project-file-service.ts:37-47`, `:76-84`; `/dev/zero` → exit 2 `IO_PERMISSION_DENIED` | S-02 (FIFO) |
| project assets → ffmpeg | `/etc/passwd`, symlink.mp4 → passwd, fifo.mp4, `pipe:0`, `http://`, `-i`, ffconcat and HLS text named `.mp4` | `vet-media-paths.ts:26-45`; `export-service.ts:57-62`; `ffmpeg-spawn-policy.ts:76,86-90`; `spawn-ffmpeg.ts:25` | none; all refused (`not-granted`, `format-not-whitelisted`, `invalid-data`) |
| output path | overwrite, asset alias (symlink, hard link), wrong extension, read-only dir, `-`, `pipe:1.mp4` | `cli-render.ts:130` allowWrite; `export-service.ts:88-101`; `export-publish.ts:63-85` link(2) no-replace; `pipe:1.mp4` written as a literal file | dangling symlink is followed (by design, see below) |
| hidden window | shown window, node access, navigation, popups, permissions | `cli-raster-host.ts:52-70` (show false, sandbox, contextIsolation, nodeIntegration off, webviewTag off, own preload); `web-contents-hardening.ts:10-34` with `{}`; `cli-raster.html:6-9` CSP; no `show`/`showInactive`/`focus` in the CLI sources (rg) | none |
| IPC `cli-raster:job`/`:result` | foreign sender, sub-frame, oversize or malformed result, path traversal via refId | `cli-raster-result.ts:41-49` (sender id = window, main frame, exact app URL + path); `:21-32` shape + max items; `export-raster-check.ts:29-53` refs/PNG/size/8 MiB/256 MiB; refIds are schema uuids (`project-schema-defs.ts:119,131`) before `export-service.ts:73` builds a file name | none |
| temp and signals | leftovers, cleanup on cancel | `cli-render.ts:135-143`; `cli-main.ts:122-133` | S-01, S-02 |
| build | test hooks in release, chunk move breaking `app://` | `electron.vite.config.ts:9-10,31`; `assert-no-test-hooks.ts` → `no test hooks in …/out`; rg `visibleWindows\|__betoMainTest\|cliRasterDiag` in `out/` → 0 | see question 2 below (test build in shared `out/`) |

## Checked, no finding
- Webpreferences of the hidden window match the main window (`create-main-window.ts:25-37` vs `cli-raster-host.ts:57-69`), plus `show:false` (`:53`). Dock hidden (`out/main/cli.js:950`).
- `denyAllPermissions()` runs before the window exists (`cli-raster-host.ts:36-41,50`). `installWebContentsHardening({})` is registered before ready (`:30-33`). The dev-server origin is never trusted (`trusted-sender.ts:18`).
- IPC handlers are removed on every end path (`cli-raster-host.ts:77-83`): success, failure, crash (`:95`), load failure (`:96`), timeout (`:76`, cap 300 s).
- The CLI's output reasons are tokens only (`cli-job-events.ts:16-23`). No ffmpeg stderr, path or message reaches stdout in any of the 20+ runs above.
- The CLI uses the app's own `createExportService` + `createJobRunner` (`cli-render.ts:91-92`), so `validateFfmpegArgs` (`run-job-steps.ts:41-44`, `spawn-ffmpeg.ts:25`) and S-03 publish apply unchanged. The IPC router schema is skipped, but `checkRasters` membership plus the project schema uuid give the same refId guarantee.
- Relative-path fallback (`asset-resolver.ts:21-27`) gives the same trust as opening the project in the app. Case a5 (`originalPath: "-i"`, `relativePath: ../w/clip.mp4`) rendered from the vetted canonical path, not `-i`.
- A dangling-symlink output writes to the link target (`…/elsewhere/victim.mp4`, exit 0). `stdout.outputPath` reports the canonical target. This is the same rule as the app (`path-guard.ts:5-7`) and only crosses into folders the same user controls.
- R1 `chunkFileNames: '[name]-[hash].js'` (`electron.vite.config.ts:31`): chunks sit beside the entries, so `__dirname` = `out/main` for `rendererDir()` (`app-protocol.ts:14`) and the preload paths. No security effect. A real render with text worked (exit 0, `out1.mp4`).
- Scanner: `scan-files-for-owasp-vulnerabilities-and-credential-leaks.py` over 21 changed or untracked files: 0 findings.

## Next steps
1. fullstack-developer: fix S-01 (tmpRoot under the launcher scratch folder, launcher exit 130 for any signal, spaced-signal test, API_CONTRACT sentence) and S-03 (guard shapes). Both are in OWNED files.
2. PM routes S-02's `O_NONBLOCK` (shared `project-file-service.ts`, not OWNED). Developer adds `unlessAborted` around the two reads in `cli-render.ts`.
3. devops-engineer or developer: the L8 exclusion globs above in `electron-builder.yml`, then `npm run dist` + `verify:dist` to prove the app still starts.
4. tester: the three tests named above.
5. code-reviewer: the Risk line can stay Low/Medium. Nothing here blocks merge.

## Unresolved questions
1. Fix S-01 in this phase or as a follow-up?
   - Khuyến nghị: in this phase. It is two lines (`cli-main.ts:87`, `beto-cli.mjs:55`) plus a test fix, and the current docs and dev report state the opposite behaviour.
   - Hệ quả nếu chọn sai: if deferred, agents that send SIGTERM twice get exit 1 with no error line, and text PNGs plus partial segments pile up in `$TMPDIR` without anyone noticing, because the existing test cannot see it.
   - Độ tin cậy: cao (reproduced 4 of 4).
2. After any `test:e2e`, `test:golden` or `test:perf`, `out/` holds a `BETO_TEST_HOOKS=1` build, and `beto-cli` runs whatever `out/` holds. Should the launcher refuse a test-hooks build, or should the video team use a dedicated checkout?
   - Khuyến nghị: a dedicated clean checkout for the video team, built with `gate:release`. Optionally, the launcher prints a warning when `cli.js` contains the diag marker.
   - Hệ quả nếu chọn sai: impact today is small (an extra stderr `diag` line, main test globals with no IPC exposure in the CLI). But the CLI output contract silently differs, and a later test hook could add real surface.
   - Độ tin cậy: trung bình (operational; I found no exploitable hook in the CLI bundle).
3. Should S-03 make the guard require `--`, given that `--inspect` cannot be stopped from JS anyway?
   - Khuyến nghị: yes. Require the separator and scan `argv.slice(1)`; document "launcher only".
   - Hệ quả nếu chọn sai: if left as is, the guard reads as "fail closed" in docs and tests while two common argv shapes pass. If over-engineered (fuses for a dev binary), effort is spent for no gain.
   - Độ tin cậy: cao for the gap, trung bình for its importance.
