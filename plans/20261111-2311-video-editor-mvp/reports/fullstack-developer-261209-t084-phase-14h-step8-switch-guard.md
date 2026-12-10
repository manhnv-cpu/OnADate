# T-084 · Phase 14h step 8: block Chromium switches in the packaged build

## Summary
- Report: /Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/reports/fullstack-developer-261209-t084-phase-14h-step8-switch-guard.md
- Phase: phase-14 step 8 (14h) · Plan: plans/20261111-2311-video-editor-mvp · Status: completed (code); manual packaged check handed to the 13b drill
- Tasks: T-084 step 8 guard + tests: done · manual packaged-app check: not started (owner, 13b drill)
- Files changed (no git in this repo, so these are line counts, not diff stats):
  - `src/main/security/startup-switch-guard.ts` (new, 16 lines)
  - `tests/unit/main/startup-switch-guard.test.ts` (new, 63 lines)
  - `tests/unit/main/startup-switch-guard-wiring.test.ts` (new, 92 lines)
  - `src/main/index.ts` (+8: 1 import line and the 6-line guard block with its comment, all placed before `app.setName`; now 60 lines)
  - All within OWNED: yes.
- Typecheck: `npm run typecheck` exit 0 · Lint: `npm run lint` exit 0 · Unit: `npm run test:unit` exit 0, `Test Files 229 passed (229)`, `Tests 1899 passed (1899)` · E2E: `npm run e2e:locked -- tests/e2e/app` exit 0, `24 passed (13.3s)`. That run rebuilt `out/`, and `out/main/index.js` contains the guard.
- Not run: the manual packaged-app check. It needs an installed app, so it moves to the owner-run 13b drill (commands below).
- RED evidence:
  - The unit file failed with `Error: Cannot find module '../../../src/main/security/startup-switch-guard'`.
  - The wiring test `..._packaged_with_switch_exits_1_before_setName_and_whenReady` failed with `AssertionError: promise resolved "{ [Symbol(Symbol.toStringTag)]: 'Mod…' }" instead of rejecting`.
  - Summary line: `Test Files 2 failed (2)`, `Tests 1 failed | 2 passed (3)`. The other two wiring tests check that startup still works, so they pass on the old code by design.
  - After the implementation: `Tests 13 passed (13)`, re-run after the last edit, rc=0.
- Contract: `blockedStartupSwitches(isPackaged: boolean, argv: string[]): string[]` is pure and has no electron import, following the `renderer-url.ts` pattern. Input is `process.argv.slice(1)`. It also exports `switchNames(blocked)`, which strips `=value` for the stderr line.
- Rulings:
  - The stderr line shows only the switch name (`--x=/a/path` becomes `--x`) · because the value can be a path, and the repo's logs carry no paths (log-meta-carries-codes-only) · cost if wrong: the drill output shows a little less.
  - `-psn` (no underscore) and `--psn_*` are blocked; only `^-psn_` is exempt · because Q-E says `-psn_*` · cost if wrong: none for real Finder launches, which use `-psn_0_N`.
  - `--` on its own is blocked · because it starts with `-` (Q-E, no exceptions) · cost if wrong: none known.
- Needs outside OWNED: none.
- Unblocks: the step 8 part of the 13b drill.
- Deferred / known gaps: see Q1 (code after `app.exit(1)` in the same tick).

## Implementation
- The guard in `src/main/index.ts` is the first statement after the imports. It is synchronous, at module level, and comes before `app.setName`, `appPaths()`, `registerSchemesAsPrivileged` and `whenReady`. A non-empty list writes `BETO refused command-line switches: <names>` to stderr, then calls `app.exit(1)`. It never calls `app.quit()`.
- The dev and e2e builds (`isPackaged=false`) are unchanged. The e2e app suite proves this.

## Tests
- Unit: the 4 tests named in step 8 (the any-dash case is an `it.each` over the 5 switches), plus `..._packaged_double_dash_psn_or_mixed_args_returns_every_switch_in_order` and `..._packaged_without_args_returns_empty`.
- Wiring: evaluates the real `src/main/index.ts` against a recording `electron` mock in which `app.exit` throws, the way the process would end.
  - Packaged with a switch: the import rejects, the calls are exactly `['exit:1']` (nothing ran before or after), and stderr names the switch but not its value.
  - Packaged with `-psn_0_123` only: the first call is `setName`, then `whenReady`; no exit.
  - Unpackaged with switches: no exit and no quit; `whenReady` is reached.
- Mutants, run on copies in `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/a35a284b-90fc-4f6b-9017-f8601f1bc72c/scratchpad/t084/mut`. All 9 were killed:

| Mutant | Failed |
|---|---|
| no psn exemption | 3 |
| `startsWith('--')` | 1 |
| ignore `isPackaged` | 2 |
| `^-psn` without the underscore | 1 |
| `app.quit()` | 1 |
| guard after `setName` | 1 |
| guard inside `whenReady` | 1 |
| full value logged | 1 |
| `argv.slice(2)` | 1 |

## Manual check for the 13b drill (owner; not run here)
`DEST` is the installed BETO.app path.
```bash
open -a "$DEST" --args --remote-debugging-port=9222
sleep 5; pgrep -x BETO; echo "pgrep rc=$?"            # expect rc=1
lsof -nP -iTCP:9222 -sTCP:LISTEN                       # expect no output
open -a "$DEST" --args --renderer-cmd-prefix=/usr/bin/true
sleep 5; pgrep -x BETO; echo "pgrep rc=$?"            # expect rc=1
open "$DEST"                                           # no args: opens normally; quit it afterwards
```

## Unresolved questions
- Q1. `app.exit(1)` at module level does not stop the rest of `index.ts` from running in the same tick. `setName`, `setPath`, `registerSchemesAsPrivileged` and the `whenReady().then(...)` registration all still run. I could not confirm, offline, whether Electron fires `ready` (and starts the DevTools HTTP handler, the GPU process or a window) before an early `app.exit` takes effect. The contract (planner Q3) fixes `app.exit(1)`, and I changed nothing else in `index.ts`.
  - Khuyến nghị: let the 13b drill decide (`pgrep` rc=1, `lsof` 9222 empty). If either fails, add a one-line `if (blockedSwitches.length > 0) return;` at the top of the `whenReady` callback, with a wiring test, in a follow-up ticket.
  - Hệ quả nếu chọn sai: if `ready` fires before the exit, a packaged BETO started with `--remote-debugging-port` could listen briefly, or start a window with `--renderer-cmd-prefix`, so S-02 stays partly open.
  - Độ tin cậy: medium. The order of Electron's early exit versus `ready` comes from memory of the source, not from docs read in this session.

## Follow-up Q1 (PM ruling: add defence-in-depth now)
- Status: completed. `app.exit(1)` is unchanged.
- `src/main/index.ts` (now 64 lines, +4 vs the first pass):
  - New module-level `const startupRefused = blockedSwitches.length > 0`, computed once.
  - `if (startupRefused) return;` is the first line of the `app.on('activate')` handler and of the `whenReady().then(...)` callback.
  - I checked the other handlers. `window-all-closed` only quits, `web-contents-created` (hardening) opens nothing, and the `process.on` handlers only log. No other startup handler needs the early return.
- Test: `test_startupSwitchGuard_wiring_packaged_with_switch_and_async_exit_ready_and_activate_do_nothing` in `tests/unit/main/startup-switch-guard-wiring.test.ts` (now 127 lines).
  - Mock setup: `app.exit` does not throw, `whenReady` keeps its callback, and `app.on` keeps the handlers.
  - The test fires `activate` and then `ready`.
  - It asserts that `exit:1` was recorded, that the electron calls are unchanged (no `session.fromPartition`, no `new BrowserWindow`, no `protocol.handle`, no `ipcMain.*`), and that no error was thrown.
- RED before the change: `Tests 1 failed | 3 passed (4)`. The diff showed `+ "session.fromPartition", + "new BrowserWindow"` after `exit:1`, which means `activate` built a window.
- GREEN: `Tests 14 passed (14)`, rc=0 (the two guard files).
- Scratchpad mutants (copies in `.../scratchpad/t084/mut`), all killed:
  - Drop the `ready` early return: 1 failed (ready throws on `mkdirSync`).
  - Drop the `activate` early return: 1 failed.
  - Drop both: 1 failed.
- Re-verify:
  - `npm run lint` exit 0.
  - `npm run test:unit` exit 0: `Test Files 229 passed (229)`, `Tests 1900 passed (1900)`.
  - `npm run e2e:locked -- tests/e2e/app` exit 0: `24 passed (13.0s)`. The run rebuilt `out/`, and the guard and `startupRefused` are in `out/main/index.js`.
  - `npm run typecheck` exit 2. The only error is `tests/e2e/settings/settings.spec.ts(51,91): TS2339 Property 'data' does not exist on type 'Result<AppSettings>'`. That file is not mine and was modified at 12:20:03 today by a parallel task. `tsc -p tsconfig.node.json` reports 1 error total, none in my files. `tsc -p tsconfig.web.json` exit 0.
  - In the first pass, `npm run typecheck` was exit 0 (see Summary above).
- Q2. `npm run typecheck` fails right now because of `tests/e2e/settings/settings.spec.ts:51` (outside OWNED, parallel dev).
  - Khuyến nghị: PM routes it to the owner of the settings e2e (14 Settings ticket). The fix is to narrow `Result` (`if (!r.ok) throw ...`) before reading `.data`. T-084 does not need to change.
  - Hệ quả nếu chọn sai: if this is ignored, CI typecheck stays red for everyone. If I fixed it myself, I would collide with that dev's ongoing edit.
  - Độ tin cậy: high. tsc lists exactly 1 error, in that file, and the file's mtime is later than my last edit to my test file.

## Fix round 1 (code-reviewer-261209-t084-switch-guard-review.md, L1-L3)
- L1: `switchNames` now keeps only the match of `^-{1,2}[A-Za-z0-9_-]*`, cut to 64 chars (`startup-switch-guard.ts`, 20 lines).
  - New `it.each` cases:

    | Input | Prints |
    |---|---|
    | `-/Users/me/secret.mov` | `-` |
    | `--x:/p/q` | `--x` |
    | `--remote-debugging-port=9222` | `--remote-debugging-port` |
    | `--a<ESC>[31mred<LF>forged` | `--a` |
    | `-AppleLanguages` | `-AppleLanguages` |
    | `--` | `--` |

  - Also added: a test that no `\p{Cc}` character reaches the output (ESC/BEL/CR/LF inputs), and a test that a 202-char name is cut to 64.
- L2: `index.ts` now wraps the stderr write in `try { ... } finally { app.exit(1); }` (67 lines).
  - New `test_startupSwitchGuard_wiring_stderr_write_throws_still_exits_1`: `stderr.write` throws, and `calls` must be exactly `['exit:1']`.
- L3: the wiring test now mocks `node:fs` `mkdirSync` as a recorded call. No test creates a real directory (`/nonexistent` still absent).
  - The async-exit test also asserts that no `mkdirSync` call happens.
  - Ruling: the module-level `setName`/`setPath` after an async `app.exit` stay as they are · because the reviewer found them harmless, and blocking them would mean editing outside the guard · cost if wrong: none (no window, server or process).
- RED, before the change: `Tests 6 failed | 17 passed (23)`.
  - 5 `switchNames` cases failed (path, colon_value, escape_and_newline, control characters, the 64 cap).
  - The L2 test failed: `expected [] to deeply equal [ 'exit:1' ]`.
- Mutants on scratchpad copies (`.../scratchpad/t084/mut`), all killed:

  | Mutant | Failed |
  |---|---|
  | R1: old `split('=')` | 5 |
  | R2: no 64 cap | 1 |
  | R3: regex `[^=]*` | 4 |
  | R4: no try/finally | 1 |
  | R5: ready return moved after the mkdir loop | 1 |
  | R6: no ready return | 1 |
  | R7: no activate return | 1 |

  - R5 died on the mock: the diff shows `+ "mkdirSync"` ×4, not a filesystem error.
- Verify, run after the last edit:
  - `npx vitest run` on the 2 test files: rc=0, `Test Files 2 passed (2)`, `Tests 23 passed (23)`.
  - `npx eslint` on the 4 files: rc=0, 0 problems. The first run had 1 `no-control-regex` error in my test; I fixed it with `/\p{Cc}/u`.
  - `npm run test:unit`: rc=0, `Test Files 229 passed (229)`, `Tests 1909 passed (1909)`.
  - `npm run typecheck`: rc=0.
  - E2E: not re-run (not requested this round).
