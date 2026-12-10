# T-098: startup-switch probe gate (`npm run verify:switches`)

## Summary
- Report: /Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/reports/fullstack-developer-261209-t098-switch-probe-gate.md
- Ticket: T-098 (owner-approved 2026-12-09) · Plan: plans/20261111-2311-video-editor-mvp · Status: completed
- Tasks: probe script: done · case table + verdict: done · wiring: done · unit tests (RED first): done · negative controls: done · real run on dist/drill-p14: done (pass)
- Files changed, all within OWNED: yes
  - `scripts/release/probe-startup-switches.mjs` (new, 141 lines): runner + CLI
  - `scripts/release/probe-startup-switches-cases.mjs` (new, 95): pure case table, `snapshotDiff`, `evaluateCase`
  - `scripts/release/probe-startup-switches.test.mjs` (new, 111): 12 pure tests
  - `scripts/release/probe-startup-switches-runner.test.mjs` (new, 123): 5 runner tests against a fake app
  - `package.json`: one line in `scripts` (`"verify:switches": "node scripts/release/probe-startup-switches.mjs"`). No dependency change (5 deps / 16 devDeps, same as before).
- Typecheck: not applicable (`tsconfig.node.json` does not include `scripts/**`; the files are `.mjs`) · Tests: `npm run test:scripts` exit 0, 270 tests, 270 pass, 0 fail · Lint: `npm run lint` exit 0
- RED evidence: both test files failed first with `ERR_MODULE_NOT_FOUND` for the module under test (logs `$S/red1.log`, `$S/red2.log`), then passed. Mutant m2b showed one uncovered line; I added a test that kills it (see Negative controls).
- Contract: the output follows verify-dist: `[<case>] exit <n>` per case, violations on stderr, exit 0 = all pass / 1 = a case failed / 2 = usage or invalid input.
- Needs outside OWNED: one docs line (proposed below) · Unblocks: release checklist step "verify:switches" · Deferred: see Còn lại

S = /private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/a35a284b-90fc-4f6b-9017-f8601f1bc72c/scratchpad/t098

## Design
- I made it a separate script, not a check inside verify-dist. Reasons:
  1. `verifyDist` is synchronous and static, while the probe is async (spawn, 127.0.0.1 connect polling, fd4 pipe).
  2. `install-local-app.mjs` calls `verifyDist` three times per install. Putting the probe there would launch the app 24 times during an install and couple the install to the port and temp-dir state.
  3. The probe needs a packaged app, so it must stay out of the unit and e2e runs. `test:scripts` runs only its tests, which use a fake app.
- Per case: a fresh `mkdtemp` dir under `os.tmpdir()` (realpath). I snapshot the dir before and after the launch (lstat, type, size, sha256), spawn `Contents/MacOS/BETO` directly (`shell:false`) and drop every `ELECTRON_*` and `DYLD_*` variable from the child env. The 20 s timeout sends SIGTERM, then SIGKILL after 3 s, and only to the probe's own child; a timeout fails the case. After the exit the probe waits 1.5 s for late markers, late stderr or a late listener.
- Pass rules (`evaluateCase`). Every case: exit code 1 (a signal or another code fails), stderr has `BETO refused command-line switches`, and that line names every switch passed. Then per case:
  - gpu-launcher, utility-cmd-prefix, renderer-cmd-prefix: the marker script `touch "$(dirname "$0")/marker-$$"; exec "$@"`; any new entry in the dir fails.
  - remote-debugging-port: a free port bound on 127.0.0.1. The probe tries to connect to it every ~10 ms while the app lives, plus once after the grace period. A connection, or `DevTools listening` in stderr, fails. A port that is already in use before the launch also fails, marked inconclusive.
  - remote-debugging-pipe: fd3/fd4 pipes, one CDP `Browser.getVersion` request written on fd3. Any byte back on fd4 fails.
  - Residual cases (owner decision A), where only the T-097 effect is allowed:
    - `log-file-new`: `log.txt` may appear as a 0-byte file.
    - `log-file-existing`: `existing.txt` may be truncated to 0 bytes.
    - `user-data-dir`: the dirs `udd`, `udd/a`, `udd/a/b` may be created.
  - Anything else in the dir fails: another file, content, a removal or a symlink. A residual that no longer appears is printed as info, `known residual not observed`, and does not fail.
- If the temp root contains whitespace, the probe exits 2. Chromium splits launcher prefixes on spaces, so the marker could never run and the case would pass falsely.
- Cleanup: on pass, the probe removes its own mkdtemp dir. On fail it keeps the dir and prints `[<case>] kept <dir>`.

## Probe output: `npm run verify:switches -- dist/drill-p14/BETO-0.1.0.app` (exit 0, stderr empty)
CDHash before and after: df5780065b81e2082342c62e1d8530ae7b6bc8a8. `codesign --verify --deep --strict` rc 0. app.asar sha256 1b447642… is unchanged.

| Case | App result | Verdict | Residual |
|---|---|---|---|
| gpu-launcher | rc 1, 294 ms | exit 0 | none |
| utility-cmd-prefix | rc 1, 171 ms | exit 0 | none |
| renderer-cmd-prefix | rc 1, 173 ms | exit 0 | none |
| remote-debugging-port | rc 1, 162 ms | exit 0 | none (no connect, no DevTools line) |
| remote-debugging-pipe | rc 1, 171 ms | exit 0 | none (0 bytes on fd4) |
| log-file-new | rc 1, 171 ms | exit 0 | log.txt created (0 bytes) |
| log-file-existing | rc 1, 170 ms | exit 0 | existing.txt truncated to 0 bytes |
| user-data-dir | rc 1, 174 ms | exit 0 | empty dirs udd, udd/a, udd/a/b |

- A second run also exited 0, with 8 cases at exit 0 (`$S/probe-real2.out`).
- `verify:switches` without an argument → rc 2 with the usage line. A missing app → rc 2 with `not an executable: …/Contents/MacOS/BETO`.
- After the runs:
  - `pgrep -fl drill-p14` → rc 1, no leftover process.
  - 0 `beto-switch-probe*` dirs left in `os.tmpdir()`.
  - The DiagnosticReports count for BETO|Electron is still 3, the T-096 reports. No new crash report.
  - `~/Library/Application Support/BETO` mtime is unchanged (Dec 8 22:27).

## Negative controls (scratch copies only, `$S/neg/<mutant>/`, runner `$S/neg/run-mutants.py`)
| Mutant | Caught by |
|---|---|
| m1 keep ELECTRON_* in child env | runner: app that only refuses exits 0 |
| m2 ignore connects while alive | runner: app with effects fails every case |
| m2b drop post-grace port check | **survived first**; added `test_probeSwitches_runner_debug_port_opened_after_main_exit_is_caught_after_the_grace` (grandchild listens after the main process exits), now caught |
| m3 no fd4 byte count | runner: effects |
| m4 no cleanup on pass | runner: refuses → temp root not empty |
| m5 user-data-dir allows files | pure udd test + runner effects |
| m6 no switch-name check in guard line | pure guard-line test |
| m7 log file of any size allowed | pure log-file-new test + runner effects |
| m8 timeout never marks the case | runner: hanging app |

## Rulings
- Ruling: a separate `verify:switches` script, not a verify-dist check · because verify-dist is sync and static and runs inside the install three times · cost if wrong: the release checklist must call two commands; merging later is a small change.
- Ruling: a residual that disappears is info, not a failure · because the gate exists to catch NEW pre-JS effects, and an Electron upgrade that removes one is an improvement · cost if wrong: the S-02 residual record could go stale without an alarm. The info line makes the change visible in the output.
- Ruling: the guard line must name every switch passed, not only contain the message · because a guard that refuses for an unrelated reason would hide a bypass of the switch itself · cost if wrong: a reword of `switchNames` output would fail the gate until the table is updated.
- Ruling: strip every `ELECTRON_*` (not only `ELECTRON_RUN_AS_NODE`) and `DYLD_*` from the child env · because `ELECTRON_ENABLE_LOGGING` and similar variables in the host shell would change stderr and file effects · cost if wrong: none known.
- Ruling: one case for the nested user-data-dir (T-097 also tried a flat one) · because the nested case contains the flat case's effect · cost if wrong: none.

## Needs outside OWNED (docs/DEVELOPMENT_GUIDELINES.md, for docs-manager)
Proposed bullet under "Release build, verify and local install", after the `verify:dist` bullet:
```
- `npm run verify:switches -- <path-to-BETO.app>` (T-098, audit S-02): launches the packaged app once per switch in `scripts/release/probe-startup-switches-cases.mjs` (gpu/utility/renderer launcher prefixes, remote-debugging port and pipe, `--enable-logging --log-file` new and existing, nested `--user-data-dir`), each in its own temp dir, and fails on any effect beyond the accepted residual (empty log file / truncation / empty user-data-dir chain). Prints `[<case>] exit <n>`; exit `0` pass, `1` a case failed (its temp dir is kept and printed), `2` usage. Run it on every packaged build, after `verify:dist`. Not part of `test:scripts` (its tests use a fake app).
```

## Đã thay đổi
- 4 new files in `scripts/release/` (probe, cases, 2 test files) and one `scripts` line in `package.json`. Scratch files are in `$S` (logs, mutants).
- Nothing else in the repo changed. I compared sha256 against a baseline taken before the first edit: only `package.json` differs. `find src tests docs scripts -newer <baseline>` lists only the 4 new files. No git, no rm, no rebuild, no install.

## Đã kiểm chứng
- `npm run test:scripts` exit 0 (270/270). `npm run lint` exit 0.
- RED (module missing) on both test files, then green. 9 mutants are all caught; one needed a new test.
- Real probe on dist/drill-p14, run twice: exit 0. The residuals observed match T-097 exactly. The CDHash and asar sha are unchanged, no leftover process, no temp dir left, no new crash report.

## Chưa kiểm chứng
- Detection against real Electron effects inside this gate. The fake app proves the runner sees markers, a connect, fd4 bytes and file effects. The proof that real Electron produces those effects when JS does not stop it comes from the T-096/T-097 stock-Electron controls. I did not repeat them here, because a stock-Electron launch without a guard opens a GUI or crashes helpers.
- Port detection is a poll every ~10 ms plus one check after the grace period. A listener that opens and closes between two polls while the app lives could still be missed. The `DevTools listening` stderr check covers the normal Chromium path.
- Effects outside the case dir, such as the default `~/Library/Application Support/BETO`. The probe does not snapshot it; I checked its mtime by hand after the run.
- `open --args` / Finder launch paths (direct exec only, as in T-096/T-097).

## Còn lại
- docs-manager: add the docs bullet above.
- project-manager: record T-098 and add `verify:switches` to the release checklist after `verify:dist`.

## Unresolved questions
- Q1: should `verify:switches` become a mandatory step of the release flow (for example called by `install-local-app.mjs` on the source app once, or listed as a required step next to `verify:dist`)? Khuyến nghị: list it as a required manual step next to `verify:dist` for now, and do not call it from the install: it launches the app 8 times (~15 s) and needs a free 127.0.0.1 port. Hệ quả nếu chọn sai: if it stays optional and is skipped, an Electron upgrade can move a switch effect before the guard unnoticed; if wired into install, an install can fail on a busy port or slow machine for reasons unrelated to the bundle. Độ tin cậy: trung bình.
- Q2: should a residual that disappears (info `known residual not observed`) fail the gate so the S-02 record is updated? Khuyến nghị: no, keep it as info. The gate's job is to catch new effects, and the line is visible in the output. Hệ quả nếu chọn sai: if it should have failed, the S-02 record may describe a residual that no longer exists (documentation drift only, no security impact). Độ tin cậy: cao.

---

# Fix round 1 (review: reports/code-reviewer-261209-t098-switch-probe-gate-review.md, 0 Critical/High)

## Summary
- Status: completed. Covered: M1, M2 (mA, mB, mC), M3, L1. Not done by PM ruling: mD, L2, and L3/L4/L5, which stay documented.
- Files (all OWNED):
  - `probe-startup-switches.mjs`: 141 → 153 lines
  - `probe-startup-switches-cases.mjs`: 95 → 109 lines
  - `probe-startup-switches.test.mjs`: 111 → 134 lines, +2 tests
  - `probe-startup-switches-runner.test.mjs`: 123 → 173 lines, +4 tests and a DYLD_ check in test 1
  - `package.json`: unchanged this round (sha 3699962f… same as the end of round 0)
- `npm run test:scripts`: exit 0, 276 tests, 276 pass, 0 fail. `npm run lint`: exit 0.
- Real run, `npm run --silent verify:switches -- dist/drill-p14/BETO-0.1.0.app`: exit 0, 8/8 cases exit 0, stderr empty, the same residuals as round 0. App rc 1 in 158-333 ms. CDHash after the run: df5780065b81e2082342c62e1d8530ae7b6bc8a8. `pgrep drill-p14` rc 1, 0 temp dirs left, crash report count still 3.

## Changes
- **M1.** On any violation the probe now prints `[case] app stderr: <line>`. The excerpt (`stderrExcerpt`, in cases.mjs) is at most 5 lines: the first 2, `… N more lines`, then the last 2. Each line is cut at 200 chars and control chars become `?`. The excerpt includes `spawn failed: <code>`. The stderr buffer keeps 65,536 chars, plus at most one chunk while reading. When it was cut, the probe prints `[case] app stderr truncated at 65536 chars`.
- **M2 tests:**
  - mA: test 1 now also passes `DYLD_PROBE_TEST=1` in the host env. The fake exits 9 if any `DYLD_*` variable reaches it.
  - mB: a fake that ignores SIGTERM and exits by itself at 5 s. With timeout 1.5 s and a SIGKILL grace of 300 ms, the test expects `app signal SIGKILL` within 4 s. The node:test timeout is 8 s, so a regression fails instead of hanging.
  - mC: a `snapshotDiff` with the same size and a different sha counts as a change, and `log-file-existing` then fails with `38 -> 38 bytes`.
- **M3.** A comment above `SWITCH_CASES` says only `--gpu-launcher` has a stock-Electron positive control. For utility and renderer, a regression is caught by the exit code and the guard line.
- **L1.** The whitespace check now runs on `realpathSync(tmpRoot)`, and the case dirs are created under that resolved root. A missing root exits 2. Test: a symlink without spaces pointing to `x y` → exit 2, nothing created.

## RED evidence
- New tests run on the unchanged round-0 code (`$S/r1-red.log`):
  - Pure file: failed to import (`does not provide an export named 'stderrExcerpt'`).
  - Runner file: 4 tests failed (excerpt, cap, symlink root, and SIGKILL). The SIGKILL test failed only because its 300 ms timeout was too tight: the fake takes about 300 ms to first exec on macOS and died from SIGTERM before its handler was installed (measured directly, `$S/stub-check2.mjs`). I widened the bounds, and it then passed on the round-0 code, as expected for a test that pins existing behaviour. Its RED is the mB mutant below.
- mA, mB and mC pin behaviour the code already had, so their RED is the scratch mutant (table below).

## Negative controls (scratch copies `$S/neg/r1-*`, runner `$S/neg/run-mutants-r1.py`; sha256 of the 4 real files checked OK before and after both mutant runs)
| Mutant | Killed by |
|---|---|
| mA drop DYLD_ filter | runner: app that only refuses |
| mB drop SIGKILL escalation | runner: child ignoring SIGTERM |
| mC ignore sha in `same` | pure: same-size rewrite |
| mG no stderr excerpt | runner: excerpt (crash + spawn failed) |
| mH no stderr cap | runner: cap test. On the first try it survived: the early-return line was redundant (the slice line already capped). I removed that line; the mutant of the real cap statement is killed |
| mI whitespace check on the given root | runner: symlinked root |
| m1-m8 from round 0, re-run on round-1 code | all still killed |

S = /private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/a35a284b-90fc-4f6b-9017-f8601f1bc72c/scratchpad/t098

## Rulings
- Ruling: the excerpt shows the first 2 and last 2 lines, not only the first ones · because the guard line comes first and a crash reason comes last · cost if wrong: a reason in the middle of long stderr is hidden. The kept temp dir and a manual rerun recover it.
- Ruling: the cap measures chars (JS string length), not bytes · because stderr is collected as a string · cost if wrong: none for a diagnostic.
- Ruling: the SIGKILL test uses a 1.5 s timeout, not 300 ms · because a new script file needs ~300 ms to first exec on macOS (measured) · cost if wrong: about 2 s more test time.

## Đã thay đổi
- Only the 3 code/test files listed plus the pure test file; this section added. No change to package.json, src/, tests/, docs/ or dist/: sha256 baseline, `find -newer` lists nothing.

## Đã kiểm chứng
- test:scripts exit 0 (276/276), lint exit 0, all 15 mutants killed, real probe exit 0 with the same residuals, no leftover process (`pgrep` rc 1 for drill-p14 and for the fake apps).

## Chưa kiểm chứng
- The other mutants ran before the final 2-line cap edit. That edit touches only the cap lines, which no other mutant touches, and the full suite passed after it.
- mD (fd3/fd4 `error` handlers) is not pinned, by PM ruling.
- The `spawn failed` path is tested with a missing shebang interpreter (ENOENT-class code), not with other spawn errors.

## Còn lại
- docs-manager: the docs bullet proposed in round 0 still applies. Optionally add: "on failure, prints an app stderr excerpt".
- project-manager: record T-098 fix round 1.

## Open questions
- Q1: Should mD (a broken pipe on fd3/fd4 crashing the probe) get a test later? Khuyến nghị: no separate ticket. Add it only if the pipe case is touched again; the handlers are two lines and are visible in review. Hệ quả nếu chọn sai: a refactor that drops them could crash the probe with an unhandled `error` on the pipe case. The probe exits non-zero, which is a loud failure, not a false pass. Độ tin cậy: cao.
