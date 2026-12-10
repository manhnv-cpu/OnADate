# Code review: T-084, phase 14h step 8 (packaged startup switch guard, S-02/R-01)

## Verdict
- Critical issues: 0
- Risk: medium
- Secret scan: clean (hand read of the 4 files; no secrets, no paths; pack scanner not run: no git range, 4 known files)
- Typecheck: pass (`npm run typecheck`, both tsconfigs, no output; the settings.spec.ts:51 error the brief mentioned is no longer reported)
- Lint: 3 errors + 1 warning, all in `src/renderer/features/settings/SettingsDialog.tsx` (not in scope, another dev's file); `npx eslint` on the 4 scoped files: rc=0, clean
- Build: not run (out/ lock held by another dev)
- Tests: 14/14 (`npx vitest run` on the two guard test files: `Test Files 2 passed, Tests 14 passed`). e2e/golden/perf/Electron: not run (instruction)
- Handoffs: none (see Questions Q1: the drill decides, a deep audit would not add evidence)
- Plan tasks: 1/1 code, missing: packaged-app check (13b drill) which is what actually closes S-02

## Scope
- Files reviewed: `src/main/security/startup-switch-guard.ts` (16 lines), `src/main/index.ts` (64), `tests/unit/main/startup-switch-guard.test.ts` (63), `tests/unit/main/startup-switch-guard-wiring.test.ts` (127). Context: `electron-builder.yml`, `scripts/release/verify-dist-rules.mjs`, `src/main/{ffmpeg,jobs,media,window,export,test-hooks,paths}`.
- Base..Head: none (not a git repo); file list is the scope.
- Mutants run only on copies in `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/a35a284b-90fc-4f6b-9017-f8601f1bc72c/scratchpad/review-t084/` (m* dirs, `base` is the unmodified copy, 14/14 green there).

## Critical
none.

## High
none.

## Medium

**M1. The JS guard cannot prove it runs before Chromium acts on a switch; unit tests cannot settle this and the drill covers only part of it.**
`src/main/index.ts:18-23`: `const blockedSwitches = blockedStartupSwitches(app.isPackaged, process.argv.slice(1)); ... app.exit(1);`. Main-script JS runs after Chromium has parsed the command line. Switches consumed natively before the main script loads (candidates: `--gpu-launcher`, `--utility-cmd-prefix`, the network/utility service launch, possibly the DevTools HTTP handler for `--remote-debugging-port`) may already have taken effect. I could not confirm the exact order offline (Electron 45.3.0 binary only; I checked that `ELECTRON_FORCE_IS_PACKAGED` exists in it, nothing about launch order). Fuses do not help here: `electron-builder.yml:29-36` and `verify-dist-rules.mjs:10-14` cover runAsNode, NODE_OPTIONS, `--inspect*` and file protocol only, no Chromium switch. The drill in the dev report (`--remote-debugging-port`, `--renderer-cmd-prefix`) tests the two switches most likely to be late enough for the guard to win; `--renderer-cmd-prefix` only matters once a window exists (after `ready`), so it proves little about early processes.
Fix: do not mark S-02 "closed" on the unit tests. Extend the drill with `--gpu-launcher=<script>` and `--utility-cmd-prefix=<script>` where `<script>` is a harmless local script that `touch`es a marker file under the scratchpad; pass criterion is "marker absent", not only `pgrep` rc=1. If a marker appears, JS cannot close it and the remedy is native (launcher wrapper), which is a scope decision for the owner.

**M2. Status claim.** Dev report says "completed (code)" and the guard comments say the switches are "refused"; true for what runs in JS. Keep T-084 step 8 as "code done, S-02 closure pending drill" in the plan (`project-manager` records it). Same evidence as M1.

## Low

**L1. stderr line can still leak a path or inject control characters.** `startup-switch-guard.ts:15`: `blocked.map((arg) => arg.split('=', 1)[0] ?? arg)`. Only `=` is stripped. I ran the same expression in node: `-/Users/me/secret.mov` prints whole, `--x:/p/q` prints whole, and `"--a\u001b[31mred\nforged"` keeps the ESC and the newline (log forging / terminal escape). An element starting with `-` can be anything, so "switch name only" holds for `--name=value` only. Impact is small (the caller already knows its own argv; stderr goes to the launcher). Fix: print the leading `^-{1,2}[A-Za-z0-9_-]*` token, or `JSON.stringify` + a length cap, and add one test with `-/a/path` and a control character. Not covered by any current test (T1: all switch fixtures are `--name=value`).

**L2. `process.stderr.write` sits before `app.exit(1)` unprotected** (`index.ts:21-22`). If the write throws synchronously, `app.exit` is never reached and the app starts normally: fail-open. Node reopens a closed fd 2 to /dev/null at startup, so this is unlikely. Fix: `try { write } finally { app.exit(1); }`. G6 (fail-open vs fail-closed has no test).

**L3. Wiring test kills the "ready return after mkdirSync" mutant only because the real `mkdirSync('/nonexistent/beto-test')` fails.** Mutant mJ (early return moved below the mkdir loop) was killed only through that FS error. On a root-in-container CI, `mkdirSync` succeeds and writes real dirs; the test would then rely on later mock gaps. Fix: assert via the `calls` log (e.g. mock `node:fs` mkdirSync) rather than a side effect. Unit tests should not touch real FS (`test-standards.md`).

## Tech debt
- none new. (Silent refusal for a Finder user: see Declined to judge.)

## Declined to judge
- Env-based switches/loaders outside argv: `ELECTRON_RUN_AS_NODE`, `NODE_OPTIONS`, `--inspect*` are fused off (`electron-builder.yml:30-33`, asserted by `verify-dist-rules.mjs:11-12`), so out of scope and already covered. NOT covered by fuses or the guard: `NODE_EXTRA_CA_CERTS`, `ELECTRON_ENABLE_LOGGING`, SIGUSR1-triggered inspector (unsure the fuse covers it), `DYLD_INSERT_LIBRARIES` (`hardenedRuntime: false`, audit S-01), `LSEnvironment`/plist edits, anything needing filesystem write to the .app. Argv-only blocking was never meant to cover these; see Q2.
- User-visible feedback when refused: the stderr line is invisible under Finder/`open`; the app just does not open. Owner accepted `-AppleLanguages` loss in Q-E; a pre-ready `dialog.showErrorBox` is a possible add but changes scope.
- Windows/Linux `/switch` forms: product is macOS only.

## Checked and clean (the brief's focus points)
- **argv shapes**: `slice(1)` is right. `argv[0]` is the executable; Chromium never parses it as a switch, so a `--flag` there is not a switch (and it does not start the guard's concern). Chromium on POSIX also accepts single-dash `-x` and keeps parsing switches after positional args until `--`; the guard filters every index, `--` itself is blocked, `-` alone is blocked (tests at lines 19-26, 37-44). `process.argv` and `app.commandLine` come from the same `base::CommandLine`; `index.ts` does not read `app.commandLine`, and I found no `appendSwitch` in `src/main` (rg). Chromium reads switches only from argv here; no second source in the app code.
- **psn exemption**: `/^-psn_/` (guard:6). `-psn_<anything>` becomes a harmless switch named `psn_...`; `-psn`, `--psn_*` are blocked and tested. Mutant mS (`/psn_/` unanchored) killed.
- **isPackaged**: native `app.isPackaged`. Env `ELECTRON_FORCE_IS_PACKAGED` exists in the binary but can only force it true (more restrictive). Making it false needs the executable renamed to `electron` (file write), which is outside the threat of an argv attacker. Not spoofable through argv.
- **Ordering inside the module**: imports are hoisted, but I found no top-level `app/session/protocol/ipcMain` call in any imported module (rg `^(app|session|protocol|ipcMain|...)\b` over `src/main`, only `index.ts` hits). `ipcMain.handle` is called from `ipc-router.ts:20` and `registerAllHandlers()`, which `index.ts:58` calls inside `ready`; `protocol.handle` (`media-protocol.ts:54`, `app-protocol.ts:23`) too; `installExportQuitGuard`/`installCancelOnQuit` are installed from the IPC register functions, so no `before-quit` veto exists at guard time and `app.exit` does not emit `before-quit` anyway. ffmpeg `spawn` (`spawn-ffmpeg.ts:28`) is reachable only from an IPC call, `configureFfmpegPaths` runs in `jobs-ipc.ts:15` at registration. `registerSchemesAsPrivileged` (31), `installWebContentsHardening` (32, only `app.on`), `setName/setPath` still run in the same tick after `app.exit` if exit is async: harmless (no listener, no window, no server). `startupRefused` returns in `ready` (45) and `activate` (38) cover the only two handlers that start a window; `window-all-closed` only quits. No other path creates a window.
- **app.exit vs quit**: `app.exit(1)`, never `app.quit()`; mutant mM (quit in the ready handler) killed.
- **Mock fidelity** (wiring test): the mock models `isPackaged`, a throwing and a non-throwing `exit` (covers both real-world options: sync process exit and async), recorded `setName/setPath/protocol/ipcMain/BrowserWindow/session`. Members it leaves `{}` (`dialog`, `shell`, `net`) would fail loudly if a module touched them at load, which is a useful tripwire. It does not model Chromium pre-JS behaviour (M1) and the real mkdir (L3). The three success-path tests would pass on the old code by design (dev says so); the RED test is the first.
- **Mutants (all on copies)**: mA (`/^-{1,2}[A-Za-z]/` instead of `startsWith('-')`, lets `--` and `-` through): killed, 2 tests. mD (exit before stderr): killed. mE (guard moved below `installWebContentsHardening`): killed. mM: killed. mJ: killed (see L3). mS: killed. mG (log full args): killed. None survived. The dev's earlier 12 mutants not re-run.

## Positive observations
- Pure, Electron-free function plus a wiring test that evaluates the real `index.ts`: a good pattern; exit/quit/ordering are pinned (T2, T5).
- `startupRefused` defence-in-depth after the PM ruling is cheap and tested for both handlers.
- Q-E implemented literally: no denylist, one exemption.

## Recommended actions
1. Extend the 13b drill with `--gpu-launcher` and `--utility-cmd-prefix` marker-file checks; mark S-02 closed only after they pass (M1/M2).
2. Wrap the stderr write in `try/finally { app.exit(1) }` (L2).
3. Print only a sanitized switch token and add a test with a path-like and a control-character element (L1).
4. Replace the reliance on a real failing `mkdirSync` with a `calls`-based assertion (L3).
5. Route the `SettingsDialog.tsx` lint errors to the settings ticket owner (not T-084).

## Questions for the user
**Q1. If the drill shows a marker from `--gpu-launcher` or `--utility-cmd-prefix`, is a JS-only guard still acceptable for S-02, or do you want a native fix (a wrapper launcher or similar) before release?**
- Khuyến nghị: run the extended drill first; accept JS-only only if no marker appears, otherwise open a separate ticket for a native-layer mitigation.
- Hệ quả nếu chọn sai: accepting without the drill leaves a command-execution switch that "passes" every unit test; demanding a native fix without evidence costs a release-pipeline change for nothing.
- Độ tin cậy: trung bình. Cites `index.ts:18-23` and the fuse list; Chromium's pre-JS launch order is from memory, not read in this session.

**Q2. Should the audit's out-of-scope list (NODE_EXTRA_CA_CERTS, SIGUSR1 inspector, DYLD injection with `hardenedRuntime: false`) be recorded as accepted residual risk next to S-02, or tracked as separate findings?**
- Khuyến nghị: record them as accepted residual under S-01/S-02 with the owner's name, since they need local code execution or fs write, which the guard never targeted.
- Hệ quả nếu chọn sai: if they stay unrecorded, a later reader assumes "all startup vectors are blocked" because the guard is described as refusing "every" switch.
- Độ tin cậy: trung bình. `electron-builder.yml:17-20,29-36` is cited; SIGUSR1 fuse coverage is unconfirmed.
