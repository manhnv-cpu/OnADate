# T-096: P14 drill build + pre-JS switch marker test (S-02 / review M1)

## Summary
- Report: /Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/reports/fullstack-developer-261209-t096-p14-drill-build-and-switch-marker-test.md
- Phase: 14h step 8 (S-02 drill) · Plan: plans/20261111-2311-video-editor-mvp · Status: completed
- Tasks: T-096 build: done · copy + verify:dist: done · guard-in-asar: done · marker tests: done
- Files changed: dist/mac-arm64/BETO.app (rebuilt), dist/drill-p14/BETO-0.1.0.app (new), out/ (by npm run dist), scratchpad t096/, this report. All within OWNED: yes. No src/tests/scripts/config edits, no git.
- Build: `npm run dist` exit 0 · `npm run verify:dist -- dist/drill-p14/BETO-0.1.0.app` exit 0 (13 checks exit 0, `[codesign-leaf-pin] skip`, ad-hoc)
- Result: guard refused both switches (exit 1, ~150-270 ms); **no marker** from the packaged BETO for `--gpu-launcher` or `--utility-cmd-prefix`. Positive control (stock Electron 45.3.0, same binary family) proves `--gpu-launcher` DOES execute the helper on this macOS when JS lets the app live, so "no marker" in BETO is meaningful: the guard exits before the GPU process launches.
- Rulings: added positive controls with stock Electron from node_modules (not in the brief) · because without them "no marker" cannot be told apart from "switch ignored on macOS" · cost if wrong: 3 crash reports written by macOS outside WS (see Side effects).
- Needs outside OWNED: none · Deferred / known gaps: see Chưa kiểm chứng.

## New app
| Item | Value |
|---|---|
| Path | /Users/nguyenvanmanh/AI-Workspace/src/OnADate/dist/drill-p14/BETO-0.1.0.app |
| CFBundleShortVersionString / CFBundleVersion | 0.1.0 / 0.1.0 (no BETO_BUILD_VERSION) |
| CDHash (`/usr/bin/codesign -dvvv`) | df5780065b81e2082342c62e1d8530ae7b6bc8a8 (same for dist/mac-arm64/BETO.app and the ditto copy) |
| Signature / Identifier / Team | adhoc / vn.beto.editor / not set |
| sha256 Contents/Resources/app.asar | 1b4476426c8c3d389188fee9fee00f84895d0fbfe8defda04be05b25b739d387 (copy identical) |
| sha256 Contents/MacOS/BETO | 6c78f5c7a52ef8c95a1b2aa699e4d21f2d7c2eb16215b20b78537e2b3553bfd3 |
| Previous dist/mac-arm64 CDHash (0.1.1, before rebuild) | b5c599231e6486483f21440a3e9f3f75df26a547 (preserved in dist/drill/BETO-0.1.1.app, untouched) |

Note: same version string 0.1.0 as frozen dist/drill/BETO-0.1.0.app but a different build (contains T-084 guard). Tell them apart by CDHash/asar sha, not by name.

## Commands (all run this session)
- `npm run dist > t096/dist.log` exit 0 (14:26:58-14:27:09; clean-out, electron-vite build, "no test hooks in .../out", electron-builder 26.18.0, fuses, ad-hoc sign, notarize skipped).
- `mkdir -p dist/drill-p14 && ditto dist/mac-arm64/BETO.app dist/drill-p14/BETO-0.1.0.app` exit 0 (dir did not exist before).
- `npm run verify:dist -- dist/drill-p14/BETO-0.1.0.app` exit 0: codesign-verify, codesign-identity, nested-macho, entitlements, info-plist, app-icon, asar-layout, fuses, quarantine, licence-files, no-update-feed, check-ffmpeg-buildconf, check-macho-bundle = exit 0; codesign-leaf-pin skip.
- Guard inside asar: `rg -a -c 'refused command-line switches' .../app.asar` -> 1 (rc 0); match text `process.stderr.write(\`BETO refused command-line switches: ${switchNames(blockedSwitches).join(" ")}\n\`)`; `npx --no-install asar list` shows `/out/main/index.js`.

## Method
- Scratchpad S=/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/a35a284b-90fc-4f6b-9017-f8601f1bc72c/scratchpad/t096/
- `$S/marker-launcher.sh`: `touch $S/marker-${MARKER_NAME}-$$; exec "$@"`. `$S/marker-launcher-verbose.sh`: same plus a `T096-WRAPPER-RAN` line on stderr (diagnostic).
- `$S/run-launch.mjs`: spawns ONE binary directly (no `open`), captures stdout/stderr/exit/signal/wall time, diffs marker files before/after (+1.5 s grace), SIGTERM->SIGKILL only its own child after 20 s. **Timeout never fired** (killedByRunner=false in every run). Raw JSON: `$S/run*.json`.
- Finding during the run: this shell has `ELECTRON_RUN_AS_NODE` set (Claude Code host). BETO ignores it (RunAsNode fuse off; guard message proves app mode). Round 1 had it inherited; rounds 2/4 removed it with `env -u ELECTRON_RUN_AS_NODE`. Results identical.
- After every round: `pgrep -fl 'drill-p14|electron/dist/Electron.app'` rc 1 (no leftover process). No other process signalled; listed pids not touched.

## Per-switch table, packaged BETO (dist/drill-p14/BETO-0.1.0.app/Contents/MacOS/BETO)
| Switch | Round | rc | stderr | Marker | Time |
|---|---|---|---|---|---|
| `--gpu-launcher=$S/marker-launcher.sh` | 1 (env inherited) | 1 | `BETO refused command-line switches: --gpu-launcher` | no | 184 ms |
| same | 2 (env -u) | 1 | same | no | 146 ms |
| `--gpu-launcher=…verbose.sh` | 4 (env -u) | 1 | same, no WRAPPER-RAN line | no | 146 ms |
| `--utility-cmd-prefix=$S/marker-launcher.sh` | 1 | 1 | `BETO refused command-line switches: --utility-cmd-prefix` | no | 145 ms |
| same | 2 | 1 | same | no | 156 ms |
| `--utility-cmd-prefix=…verbose.sh` | 4 | 1 | same, no WRAPPER-RAN line | no | 268 ms |
| `--some-unknown-switch` (control) | 1 | 1 | `BETO refused command-line switches: --some-unknown-switch` | no | 147 ms |
| same | 2 | 1 | same | no | 144 ms |

## Positive controls (stock node_modules/electron/dist/Electron.app 45.3.0, windowless script `$S/positive-control-main.js`, userData=$S/ctl-ud, exits after 6 s)
| Case | rc / signal | stderr | Marker | Time |
|---|---|---|---|---|
| no switch (baseline) | 0 | empty | no | 6285 ms |
| `--gpu-launcher=marker-launcher.sh` | 0 | empty | **yes** `marker-ctl2gpu-80932` | 6342 ms |
| `--utility-cmd-prefix=marker-launcher.sh` (x2) | SIGTRAP | `Mach rendezvous failed, terminating process (parent died?)` from the helper pid | no | 313 / 346 ms |
| `--utility-cmd-prefix=…verbose.sh` | SIGTRAP | same; no WRAPPER-RAN line | no | 343 ms |
| round 1 (ELECTRON_RUN_AS_NODE inherited) | exit 9 | Node `bad option` | no | invalid run, discarded |

## Conclusion per switch (input to S-02 Q1)
- `--gpu-launcher`: guard refused (exit 1 + message). Marker NOT created. Control shows the switch works on this macOS/Electron and the GPU process starts after the main script loads, so the JS guard wins the race. Residual pre-JS exec via this switch: not observed.
- `--utility-cmd-prefix`: guard refused. Marker NOT created. On stock Electron the wrapper is never executed at all (no marker, no stderr line); the utility helper is launched directly, fails Mach rendezvous and the browser dies with SIGTRAP. So on macOS this switch is a crash vector, not a code-exec vector, and in BETO the guard exits before any utility process starts.
- Control `--some-unknown-switch`: refused as designed.
- Reading for Q1: evidence supports option A (accept residual for these two switches); it does not prove every pre-JS switch is safe.

## Đã thay đổi
- dist/mac-arm64/BETO.app rebuilt (0.1.1 -> 0.1.0 with T-084 guard; CDHash df5780065b81…). New dist/drill-p14/BETO-0.1.0.app. out/ rebuilt by npm run dist. Scratchpad scripts/logs in t096/.
- Side effects outside WS (not deleted, no rm): 3 macOS crash reports `~/Library/Logs/DiagnosticReports/Electron-2026-12-09-1428{52},1429{10},1429{24}.ips` from the stock-Electron utility controls. ~/Library/Application Support/BETO and …/Electron mtimes unchanged (Dec 8 22:27:57 / Nov 23 20:02:02).

## Đã kiểm chứng
- Build, copy, verify:dist rc 0; CDHash copy == source; guard string in packaged asar.
- 3 switches x 2-3 rounds: rc 1, guard message, no marker, no leftover process, no 20 s timeout.
- gpu-launcher marker mechanism works (positive control); utility-cmd-prefix wrapper is not executed on macOS (verbose diagnostic).

## Chưa kiểm chứng
- Other pre-JS candidates from review M1: `--remote-debugging-port` / `--remote-debugging-pipe`, `--renderer-cmd-prefix`, `--enable-logging --log-file=<path>`, `--user-data-dir` (file writes before JS). Not in this ticket.
- Finder/`open --args` launch path (not allowed here); only direct exec tested.
- Why the utility prefix crashes rather than wraps (no Chromium source read; observed behaviour only).
- dist/drill/** and dist/app-backup/** mtimes unchanged (08:19-08:21, Dec 8 22:28); no content hash compared.

## Còn lại
- Owner decision S-02 Q1 (A/B) using this evidence. project-manager to record T-084 step 8 status.

## Unresolved questions
- Q1 (S-02): accept JS-only guard (A) or require native launcher fix (B)? Khuyến nghị: A for these two switches, since both show no marker and the GPU positive control proves the test can detect a hit; keep B as follow-up only if the extra switches below show a pre-JS effect. Hệ quả nếu chọn sai: if another early switch acts pre-JS, a local attacker with argv control gets a side effect before refusal (exec still requires write to a script path they control). Độ tin cậy: cao for the two switches tested, trung bình for "all pre-JS switches".
- Q2: extend the drill to `--remote-debugging-port`, `--enable-logging --log-file`, `--user-data-dir` (check port open / file created after refusal)? Khuyến nghị: yes, one short ticket reusing `$S/run-launch.mjs`. Hệ quả nếu chọn sai: S-02 closed with untested early-acting switches (file write / debug port window). Độ tin cậy: trung bình.
- Q3: the 3 Electron .ips crash reports in ~/Library/Logs/DiagnosticReports. Khuyến nghị: owner may delete them manually; harmless otherwise. Hệ quả nếu chọn sai: only clutter / a misleading crash entry. Độ tin cậy: cao.

---

# T-097 follow-up: other pre-JS switch candidates (same app, no rebuild)

## Summary
- App: dist/drill-p14/BETO-0.1.0.app, CDHash re-read df5780065b81e2082342c62e1d8530ae7b6bc8a8 (unchanged). Status: completed.
- **Result:** every switch was refused (rc 1, guard message, ~150 ms; the port run took 352 ms because of lsof polling). Two switches **do act before the guard**:
  - `--enable-logging --log-file=<path>` creates the file, and **truncates an existing file to 0 bytes**.
  - `--user-data-dir=<path>` creates the directory tree (nested, like mkdir -p, mode 0700, left empty).
- Not observed: debug port listening, debug pipe answering, renderer-prefix marker.
- Method: new runner `$S/t097/run-launch-t097.mjs` (same rules as T-096). It removes `ELECTRON_RUN_AS_NODE` from the child env, polls `/usr/sbin/lsof -nP -iTCP:<port> -sTCP:LISTEN` every ~20 ms plus lsof time while the child lives, and for `--remote-debugging-pipe` gives the child fd3/fd4 pipes and sends one CDP request (`Browser.getVersion`) on fd3. It terminates only its own child after 20 s; that **never fired**. Raw JSON: `$S/t097/*.json` (S = /private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/a35a284b-90fc-4f6b-9017-f8601f1bc72c/scratchpad/t096).
- `pgrep -fl 'drill-p14|electron/dist/Electron.app'` rc 1 after every round. No new `.ips` crash report: the newest are still the 3 from T-096 (14:28:52 / 14:29:10 / 14:29:24). ~/Library/Application Support/BETO and …/Electron mtimes unchanged.

## Per-switch table (packaged BETO)
| Switch | rc | stderr | Pre-JS effect | Time | Control |
|---|---|---|---|---|---|
| `--remote-debugging-port=47391` | 1 | `BETO refused command-line switches: --remote-debugging-port` | none: 7 lsof polls, never LISTEN; no "DevTools listening" line; nothing listening after exit | 352 ms | stock Electron port 47392: "DevTools listening on ws://127.0.0.1:47392/…", LISTEN first seen at 311 ms, exit 0 |
| `--remote-debugging-pipe` (fd3/fd4 given, CDP request sent) | 1 | `… --remote-debugging-pipe` | none: 0 bytes back on fd4 | 151 ms | stock Electron: fd4 reply `{"id":1,"result":{"protocolVersion":"1.3","product":"Chrome/156.0.8078.96",…}`, exit 0 |
| `--enable-logging --log-file=$S/t097/log.txt` (new path) | 1 | `… --enable-logging --log-file` | **file created**, 0 bytes | 154 ms | not needed (hit in BETO) |
| `--enable-logging --log-file=$S/t097/existing.txt` (24 bytes, sha c7dfe5e0…) | 1 | `… --enable-logging --log-file` | **truncated to 0 bytes** (sha e3b0c442…, empty) | 159 ms | not needed |
| `--log-file=$S/t097/log-only.txt` (no --enable-logging) | 1 | `… --log-file` | none: file not created | 153 ms | n/a |
| `--enable-logging=stderr` | 1 | `… --enable-logging` | none seen (stderr only the guard line) | 153 ms | n/a |
| `--user-data-dir=$S/t097/udd` | 1 | `… --user-data-dir` | **dir created**, 0700, empty | 153 ms | not needed |
| `--user-data-dir=$S/t097/udd2/a/b` | 1 | `… --user-data-dir` | **udd2/, udd2/a, udd2/a/b all created**, 0700, empty | 153 ms | not needed |
| `--renderer-cmd-prefix=$S/marker-launcher.sh` | 1 | `… --renderer-cmd-prefix` | none: no marker | 159 ms | skipped (see Rulings) |

## Rulings
- I skipped the renderer-prefix control. A renderer starts only after `ready` plus a window, and the guard prevents both (`index.ts`: exit before setName; `whenReady`/`activate` return when `startupRefused`). A control would need a window, and on macOS a prefixed helper can crash like the T-096 utility case (one `.ips` per crash). Cost if wrong: the "no marker" result for the renderer has no positive control; it rests on the code path, not on a detected hit.
- I added the truncation, log-file-only, logging=stderr and nested user-data-dir probes, which were not in the brief. They decide how serious the log-file and user-data-dir effects are. All writes stayed inside the scratchpad.

## Đã thay đổi
- Only the scratchpad `$S/t097/` (runner, control script, JSON, log.txt, existing.txt now empty, udd/, udd2/a/b) and this appended section. No rebuild; dist/** and other areas untouched. No new crash reports.

## Đã kiểm chứng
- All 9 BETO launches: rc 1 with the guard message; no leftover process.
- Port and pipe checks can detect a hit (stock Electron controls positive); BETO negative on both.
- Pre-JS file effects: `--enable-logging --log-file` creates or truncates any path the user can write; `--user-data-dir` does a recursive mkdir.

## Chưa kiểm chứng
- **Port result:** lsof polls had gaps of about 40-50 ms, so a LISTEN that opened and closed between two polls could be missed. The missing "DevTools listening" stderr line is the stronger evidence.
- `--log-file` pointing at a path outside the scratchpad (not tried, by rule). I assume it behaves the same; it is the same code path.
- Whether `--user-data-dir` writes files (not just dirs) in a longer-lived process. Here the guard exited first and the dirs were empty.
- Renderer prefix: no positive control. The Chromium switch list is large; only the 7 T-096/T-097 candidates were tested.

## Còn lại
- Owner decision S-02 Q1 with the updated evidence below; project-manager to record T-084 step 8 / T-097.

## Updated S-02 Q1
- Q1: is a JS-only guard (A) still acceptable, or is a native pre-JS fix (B, e.g. a small launcher that checks argv before exec'ing the Electron binary) needed? Khuyến nghị: **A, with the residual written down in the S-02 record**. Code exec and debug access are not reachable through the 7 switches tested: gpu/utility/renderer prefixes, debug port and debug pipe all show no effect. The only pre-JS effects are file truncate/create (`--enable-logging --log-file`) and empty-dir creation (`--user-data-dir`), with the user's own rights. On macOS, documents and URLs reach the app through Apple Events, not argv. Whoever can set BETO's argv can already run a shell command as the user, so these give no new capability. Pick B only if some feature will pass untrusted data into argv (a URL-scheme or CLI integration), or if release policy demands zero pre-JS side effects. Hệ quả nếu chọn sai: with A, if a future path lets an untrusted party set argv, they can truncate any user-writable file (data loss, e.g. a project file) before the refusal; JS cannot block this. With B, extra native code, signing and packaging work for a threat that currently needs local shell access. Độ tin cậy: cao for the measured facts (7 switches, with controls where needed); trung bình for "no other pre-JS switch has a worse effect" (only candidates tested, not the full Chromium list).
- Q2 (replaces the T-096 Q2): add a release-gate drill that re-runs these probes on every packaged build? Khuyến nghị: yes, but as its own ticket. The probes are reproducible from `$S/t097/run-launch-t097.mjs`, but a gate script belongs in scripts/ (outside this ticket's OWNED). Hệ quả nếu chọn sai: an Electron upgrade could move the DevTools server or a launcher prefix before JS without anyone noticing. Độ tin cậy: trung bình.
