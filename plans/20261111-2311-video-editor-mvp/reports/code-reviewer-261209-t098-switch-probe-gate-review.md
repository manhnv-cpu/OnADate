# Code review: T-098 startup-switch probe gate (`npm run verify:switches`)

## Verdict
- Critical issues: 0
- Risk: medium
- Secret scan: clean (pack scanner, 4 files, 0 findings; no network call except 127.0.0.1 confirmed by reading)
- Typecheck: not run (scripts/**/*.mjs is outside tsconfig.node.json, per the implementer; not re-measured)
- Lint: pass (`npm run lint` exit 0)
- Build: not run (no build in scope; `npm run dist` forbidden)
- Tests: 270/270 (`npm run test:scripts` exit 0; of these 17 are the two new files)
- Handoffs: none
- Plan tasks: 1/1 (T-098) delivered; missing: docs bullet in DEVELOPMENT_GUIDELINES (docs-manager, after review), release-checklist entry (project-manager)

## Scope
- Files reviewed: `scripts/release/probe-startup-switches.mjs` (141 lines), `probe-startup-switches-cases.mjs` (95), `probe-startup-switches.test.mjs` (111), `probe-startup-switches-runner.test.mjs` (123), `package.json:37` (`verify:switches`)
- Base..Head: no git range (repo not a git repo per the brief). The listed files were reviewed as new files.
- Real run: `npm run verify:switches -- dist/drill-p14/BETO-0.1.0.app` once, exit 0, stderr empty, 8/8 cases `exit 0`, residuals printed exactly as T-097 (log.txt 0 bytes, existing.txt truncated, udd chain). No `beto-switch-probe*` dir left under `os.tmpdir()`.
- sha256 of the 4 files and package.json taken before and after my mutant work: identical (`SHA-UNCHANGED`). Mutants lived only in `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/a35a284b-90fc-4f6b-9017-f8601f1bc72c/scratchpad/review-t098/mut/`.

## Critical
none

## High
none

## Medium

**M1. Failure output hides the app's stderr, so a failure is not actionable.** `probe-startup-switches.mjs:113-114` / `probe-startup-switches-cases.mjs:76-95`. `obs.stderr` is only searched, never printed. Scratch run with a fake app that writes `bad option: --foo crash detail` and exits 9:
```
ERR [gpu-launcher] exit 9, expected 1
ERR [gpu-launcher] stderr lacks "BETO refused command-line switches"
OUT [gpu-launcher] kept /private/tmp/.../beto-switch-probe-gpu-launcher-la8gZJ
```
The reason the app died (`bad option ...`, `spawn failed: EACCES` written into `stderr` at line 82, a Mach rendezvous line, a crash message) is lost. The "kept" dir does not hold it either. Same for a timeout. Fix: on any violation print the first ~10 lines / 1 KB of `obs.stderr` (and cap `stderr` accumulation at line 74, now unbounded), and add a test asserting the excerpt appears.

**M2. Three of the nine behaviours the tests claim are not pinned (T2 / T1: green after the code is changed).** Scratch mutants, each run with both new test files (17 tests):

| Mutant | Result |
|---|---|
| mA: drop the `DYLD_` filter (`probe-startup-switches.mjs:45`) | 17/17 pass, survives |
| mB: delete the SIGKILL escalation (`:87`) | 17/17 pass, survives |
| mC: ignore `sha` in `same` (`cases.mjs:67`) | 17/17 pass, survives |
| mD: drop fd3/fd4 `error` handlers (`:76`) | 17/17 pass, survives |
| mE: allow any file when one residual file exists (`cases.mjs:29`) | 4 fail, killed |
| mF: no grace sleep (`:99`) | 1 fail, killed |

- mA: only `ELECTRON_RUN_AS_NODE` is exercised (runner test line 61). A host `DYLD_INSERT_LIBRARIES` leaking in would change what is measured, and nothing would notice a regression.
- mB: no test uses a child that ignores SIGTERM. If the escalation breaks, a stuck app makes the probe hang forever (`await exited`), and the 20 s timeout becomes a lie. Fake mode idea: `process.on('SIGTERM', () => {})`.
- mC: every diff test builds `sha: sha-${size}`, so size and sha always move together (T1). A rewrite with the same size and different bytes (a log file refilled to 38 bytes) is the exact shape missing. The production code compares sha correctly; only the test is absent. Add one `snapshotDiff` case with equal size, different sha.
- mD: a broken-pipe error on fd3 would be an unhandled `error` and crash the probe; no test covers it. Low value, noted for completeness.

**M3. Two of the three marker cases cannot detect their own effect; only the exit/guard checks guard them.** `cases.mjs:40-41`. T-096 measured: on stock Electron `--utility-cmd-prefix` never runs the wrapper (SIGTRAP crash), and `--renderer-cmd-prefix` has no positive control (needs a window). Only `--gpu-launcher` is proven able to produce a marker. A guard regression on those two is still caught, but through exit code (signal / not 1) or the missing guard line, not through the marker. This is an accepted, documented limit (T-096 "Rulings"); I record it so the gate is not read as three independent marker proofs. Suggest one comment line above the two cases in `cases.mjs`.

## Low

**L1. Whitespace guard checks the unresolved temp root, but the used path is the realpath.** `probe-startup-switches.mjs:121` vs `:125`. A `TMPDIR` that is a symlink to a path with spaces passes the check, then `--gpu-launcher=<path with space>` is split by Chromium and the marker can never run (false pass for that case, if the guard also failed). Check `dir` after `realpathSync` (or the realpath of `tmpRoot`) instead. Default macOS `os.tmpdir()` (`/var/folders/.../T`) has no spaces; I measured it.

**L2. Env is a denylist (`ELECTRON_*`, `DYLD_*`).** `:45`. Everything else in the host env reaches the app (`NODE_OPTIONS`, any other variable that changes logging or paths). I could not confirm that any extra variable affects the packaged app; the stripped set matches what T-096 found (`ELECTRON_RUN_AS_NODE`). If a stricter, reproducible gate is wanted, pass an allowlist (`PATH`, `HOME`, `TMPDIR`, `LANG`, `USER`). Not blocking.

**L3. Snapshot cannot see some changes.** `probe-startup-switches.mjs:36-38`, `cases.mjs:67`. mode/permission changes and a same-length symlink retarget are equal under `{type,size,sha}`. Effects outside the case dir (default `~/Library/Application Support/BETO`, the real HOME) are not snapshotted (declared in the T-098 report, "Chưa kiểm chứng"). Acceptable for the residual the owner accepted; revisit if S-02 is reopened.

**L4. Port detection is poll-based.** `:89-94,100`. A listener that opens and closes between two polls (about 10 ms plus connect time) while the app lives is missed. The `DevTools listening` stderr check (`cases.mjs:90`) is the stronger signal, and T-097 showed Chromium prints it. Already stated by the implementer; no change needed.

**L5. A failing run keeps its temp dirs and these pile up.** `:131`. Intentional and printed (`kept <dir>`); a short note in the docs bullet that the dirs are the operator's to delete would help, since the probe correctly never deletes anything but its own passing dirs.

## Checks against the focus list

| Question | Answer, with evidence |
|---|---|
| Marker path with spaces | Guarded for `tmpRoot` (`:121`, runner test `exits_2` covers it); gap L1 for symlinked roots. Arg values are not quoted anywhere, so no other path with spaces can be produced: dir name is `beto-switch-probe-<case>-<random>`. |
| Env leakage | `ELECTRON_*` and `DYLD_*` stripped; the runner test proves `ELECTRON_RUN_AS_NODE` is stripped (fake exits 9 otherwise). `DYLD_` untested (M2 mA). Denylist: L2. |
| Port race | Free port bound then released (`:50-54`); a squatter before launch is detected (`cases.mjs:88`, "inconclusive"); a squatter that appears during the run can only cause a false FAIL, never a false pass. Late listener after main exit is pinned by a runner test (mutant m2b in the implementer's list; mF here also dies). Poll gap: L4. |
| Pipe fd handling | `stdio` gets fd3/fd4 `pipe` only for the pipe case; request is written to fd3 at spawn; fd4 bytes counted through the grace period; streams destroyed at the end (`:101`). Verified by the effects test (`fd4 returned N bytes`). |
| Timing | 20 s timeout, 1.5 s grace after exit, 3 s SIGKILL escalation. Real run: 146-269 ms per case, grace dominates (about 1.5 s x 8). SIGKILL escalation untested (M2 mB). |
| Residual too loose | No. `noEffect` rejects any created, changed or removed entry; `allowCreated` permits only the exact `log.txt` (file, size 0) or the three `udd` dirs; truncation allowed only for `existing.txt` to size 0. mE shows tests kill the "allow any" loosening. A same-size rewrite is caught by the code (sha) but not pinned (M2 mC). |
| Only terminates its own child | Yes: `child.kill` on the spawned handle only (`:86,87`), guarded by an `alive` flag set from that child's `exit`/`error`. No pkill / pid list / process-group kill anywhere. Grandchildren are not signalled (they die with the parent or exit by themselves). |
| Temp dir handling | `rmSync` is called once (`:132`), on a path from `realpathSync(mkdtempSync(...))` created in the same iteration, only when the case passed. Recursive rm does not follow symlinks. Nothing else is ever deleted. Test-side `after` removes only its own `mkdtemp` dirs. |
| Network | Only `net.createServer().listen(0,'127.0.0.1')` and `net.connect({host:'127.0.0.1'})`. Nothing else. The launched app inherits the host env but is launched with a refused switch. |
| Failure messages | Per-violation text is specific (file, size, port, bytes, switch name) but loses app stderr (M1). |
| File size / naming | All files under 200 lines (141/95/111/123). kebab-case names; test names follow `test_[system]_[situation]_[result]`; Arrange/Act/Assert comments present. Longest line 193 characters, within the repo's existing range (verify-dist.mjs 248, test 235). Header comments name the usage and exit codes like `verify-dist.mjs`. |
| Wiring | `package.json:37` one line; no dependency change. Not part of `test:scripts` (tests use a fake app); no docs bullet yet (pending docs-manager). |

## Tech debt
- `probe-startup-switches.mjs`: runner holds `launch` + `runCase` + CLI in one file (141 lines); fine now, split `launch` out if a second launch mode is added.
- Residual table is hard-coded to the T-097 measurement; any change in the S-02 record must edit `cases.mjs` and the record together.

## Declined to judge
- Whether the accepted residual (S-02 option A) is the right policy: owner decision A, 2026-12-09, `phase-13b...md:93`. I only checked the probe enforces it exactly.
- Whether `renderer-cmd-prefix` and `utility-cmd-prefix` should stay as marker cases given M3: kept as-is, ruling is the owner's / PM's.
- Real-Electron detection proof (stock Electron controls): T-096/T-097 evidence; I did not launch stock Electron (rule: never without a refused switch).
- Finder / `open --args` launch path: out of scope, direct exec only.

## Positive observations
- Every case runs in a fresh mkdtemp dir with a before/after snapshot (lstat, sha256), so "any new file must fail" holds structurally, not by a deny-list of names.
- Pure verdict (`cases.mjs`) separated from the runner; the runner tests use a fake app that really spawns, binds ports, uses fd4, and a detached grandchild for the late-listener race. That is a real negative control, not a mock.
- Guard line must name every switch passed; a vanished residual is info, not a failure; both are pinned by tests.
- Exit codes and `[<case>] exit <n>` follow `verify-dist.mjs`.

## Recommended actions
1. M1: print a stderr excerpt on any violation, cap stderr buffering, add a test.
2. M2: add tests for `DYLD_` stripping, SIGTERM-ignoring child (SIGKILL), and same-size/different-sha in `snapshotDiff`.
3. L1: run the whitespace check on the realpath actually used.
4. M3: one comment in `cases.mjs` stating which cases have a positive control.
5. After fixes: docs-manager adds the DEVELOPMENT_GUIDELINES bullet; project-manager adds `verify:switches` after `verify:dist` in the release checklist.

## Questions for the user
- Q1: Are M2/L1 blocking for T-098 DONE, or may they be a follow-up ticket? Khuyến nghị: M1 and the three M2 tests in this ticket (small, about 40 lines); L1 and L2 as follow-up. Hệ quả nếu chọn sai: if skipped, a later edit can remove `DYLD_` stripping or the SIGKILL fallback with the suite staying green, and a failing release probe gives no stderr to act on. Độ tin cậy: cao (mutants run, outputs above).
- Q2: Switch the env from denylist to allowlist (L2)? Khuyến nghị: no for now; keep the denylist, it matches the measured T-096/T-097 conditions. Hệ quả nếu chọn sai: an unlisted host variable could alter what a run measures (no instance found). Độ tin cậy: trung bình.

---

# Re-review fix round 1

## Verdict
- Critical issues: 0
- Risk: low
- Secret scan: clean (round 0 scan stands; round 1 adds no network, credential or external-input code; re-scan not run)
- Typecheck: not run (scripts/**/*.mjs outside tsconfig.node.json)
- Lint: pass (`npm run lint` exit 0)
- Build: not run (forbidden / out of scope)
- Tests: 276/276 (`npm run test:scripts` exit 0)
- Handoffs: none
- Plan tasks: 1/1 (T-098) delivered; missing: docs bullet (docs-manager), release-checklist entry (project-manager)

## Scope
- Files: `scripts/release/probe-startup-switches.mjs` (153 lines), `-cases.mjs` (109), `.test.mjs` (134), `-runner.test.mjs` (173); package.json unchanged (sha 3699962f...). All under 200 lines; longest line 193 chars as before.
- sha256 of the 4 files and package.json taken before and after my round-1 work: identical (`SHA-UNCHANGED`). Mutants and the stress run lived in `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/a35a284b-90fc-4f6b-9017-f8601f1bc72c/scratchpad/review-t098/{mut1,stress}/`.
- Real run once: `npm run verify:switches -- dist/drill-p14/BETO-0.1.0.app` exit 0, 8/8 `exit 0`, stderr empty (0 bytes), same residuals, no `beto-switch-probe*` dir left, no drill-p14 process.

## Status of my round-0 findings

| Id | State | Evidence |
|---|---|---|
| M1 stderr hidden | Closed | `probe-startup-switches.mjs:127-130` prints `[case] app stderr: <line>` via `stderrExcerpt` (`cases.mjs:68-75`) on any violation, plus a truncation notice; cap at `:22,:76-79`. Tests: runner crash + `spawn failed` excerpt, flood cap, pure excerpt test (head 2, gap marker, tail 2, 200-char cut, `\u001b`/`\u0007` become `?`). Mutants: mD (control-char replace removed) and mE (no cap) and mG (tail replaced by head) and mH (no truncation notice) each fail 1 test. |
| M2 mA (DYLD_) | Closed | mutant now fails 1 test (22 pass, 1 fail) |
| M2 mB (SIGKILL) | Closed | mutant now fails 1 test |
| M2 mC (sha) | Closed | mutant now fails 1 test (same-size, different-sha pure test) |
| M2 mD (fd3/fd4 error handlers) | Open by PM ruling | Not pinned; failure mode is a loud non-zero exit, not a false pass. I agree. |
| M3 comment | Closed | `cases.mjs:38-40` states only `--gpu-launcher` has a positive control |
| L1 whitespace on resolved root | Closed | `probe-startup-switches.mjs:118-121` uses `realpathSync(opts.tmpRoot)` and creates case dirs under `root`; mutant mF (back to unresolved root) fails the symlink test. Missing root returns exit 2 with `temp root not found` (that branch has no test; Low). |
| L2-L5 | Open, documented | unchanged, acceptable |

## New-issue checks

- **Excerpt sanitising:** `\p{Cc}` covers ESC, BEL, CR, NUL, so the terminal cannot be driven by app output. Unicode format characters (bidi overrides, U+2028) are not replaced. Low; a diagnostic line shown to the operator only. Line cut at 200 chars may split a surrogate pair; harmless.
- **Cap math:** `stderr += d` then slice to 65536 keeps at most cap + one chunk and never more than cap after each chunk. `spawn failed: <code>` is appended after the cap, so it always shows. When the cap is hit, the excerpt's "last 2 lines" are the last of the first 64 KiB, not the real tail; the printed `truncated at 65536 chars` line tells the reader. The guard-line search also sees only the first 64 KiB, fine because the guard line is first. Low.
- **Excerpt count:** n lines > 5 gives head 2 + gap marker + tail 2 = 5 printed; marker says `n-4`, correct (pure test: 8 lines, `4 more lines`).
- **SIGKILL test flakiness:** the fake needs its SIGTERM handler installed before the 1.5 s timeout; first exec measured about 300 ms by the dev. I ran the sigterm, symlink and cap tests 6 times in parallel while 16 CPU burners ran on 8 cores: 6/6 runs, 0 failures. Timeline is about 2.0 s against a 4 s assertion and an 8 s node:test timeout, so a regression fails instead of hanging. Residual risk is only a machine so loaded that node takes over 1.5 s to start; Low.
- **Symlinked root:** the realpath is checked and used for mkdtemp, so a symlinked `TMPDIR` into a path with spaces exits 2 before any launch (test pins it, `readdirSync(target)` empty). rm still only touches the mkdtemp dir.
- **No new network or deletion paths.** Terminate-only-own-child unchanged.

## Findings
- Critical: none. High: none. Medium: none.
- Low: (a) Unicode format characters are not sanitised in the excerpt; (b) a flood hides the real tail of stderr (notice printed); (c) the `temp root not found` branch has no test; (d) mD, L2, L3, L4, L5 carry over as documented.

## Đã thay đổi
- Only this appended section and scratchpad files. No repo file touched (sha unchanged).

## Đã kiểm chứng
- test:scripts 276/276 rc 0; lint rc 0; one real probe 8/8 exit 0 with clean stderr.
- Mutants mA, mB, mC (previous survivors) now fail 1 test each; five extra mutants (control-char replace, cap, tail, truncation notice, unresolved root) each fail 1 test; all on scratch copies.
- SIGKILL test stable under load (6 parallel runs, 16 burners, 0 failures).

## Chưa kiểm chứng
- Real-Electron detection (T-096/T-097 controls only); typecheck and build.
- SIGKILL test on a slower or more loaded machine than the stress above.
- Effects outside the case dir (L3) and the Finder / `open --args` path.

## Còn lại
- docs-manager: DEVELOPMENT_GUIDELINES bullet (add "on failure, prints an app stderr excerpt"; temp dirs of failing cases are kept for the operator to delete).
- project-manager: record T-098 fix round 1 and add `verify:switches` after `verify:dist` in the release checklist.

## Questions for the user
- Q1: Close T-098 now with the four Low items open? Khuyến nghị: yes; none can produce a false pass. Hệ quả nếu chọn sai: a lost stderr tail on a flooding app, or a flake of the SIGKILL test on a very slow machine, costs one rerun. Độ tin cậy: cao (mutants and stress run above).
- Q2: Pin mD (fd error handlers) with a test? Khuyến nghị: no, only if the pipe case is touched again. Hệ quả nếu chọn sai: a dropped handler crashes the probe loudly with an unhandled `error` (non-zero exit, no false pass). Độ tin cậy: cao.
