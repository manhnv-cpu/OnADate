# Code review — T-072 phase 13b (ad-hoc signed .app, verify:dist, local install/rollback)

## Verdict
- Critical issues: 0
- Risk: medium
- Secret scan: clean (pack scanner, 14 files, 0 findings; no key/cert material in the files)
- Typecheck: pass (`npm run typecheck` exit 0)
- Lint: pass (`npm run lint` exit 0)
- Build: not run (`npm run dist` forbidden by the brief; electron-builder ordering read from `node_modules/app-builder-lib/out/platformPackager.js` instead)
- Tests: 187/187 (`npm run test:scripts`, 0 fail). `test:unit` not run (outside the allowed list; dev report says 1831 passed)
- Handoffs: security-auditor for `npm audit` only (already assigned by the caller; 1 critical / 1 high reported by dev, not inspected here)
- Plan tasks: 9/11, missing: step 9 GUI part (Gatekeeper dialog, About screen), step 10 AC-042 part (project `ac042`, `recent-projects.json`, `settings.json` sha256; file did not exist)

## Scope
- Files reviewed: `package.json`, `electron-builder.yml`, `build/entitlements.empty.plist`, `scripts/release/{run-electron-builder,verify-dist,verify-dist-rules,verify-dist-checks,install-local-app,after-pack-remove-default-app}.mjs` and the 5 `*.test.mjs` files. Not reviewed: `package-lock.json`.
- Base..Head: none. `OnADate` is not a git repo; the listed files were read in full.
- Not run: `verify:dist` on the real bundle, anything against `/Applications` (both outside the brief's allowed list). Dev report evidence for those is cited as the dev's, not mine.
- Method extras (scratchpad only): `codesign -R` syntax probe on a copy of `/usr/bin/true`; three mutation copies of the scripts under `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/a35a284b-90fc-4f6b-9017-f8601f1bc72c/scratchpad/t072-review/m1..m3`.

## Critical
None.

## High
None.

## Medium

**M1. `verifyDist` wiring has no test that a failing check gives exit 1. Two mutations survive (T2, T5).**
- `verify-dist.mjs:58` `if (result.violations.length > 0) code = 1;` — removed in a scratch copy: `node --test verify-dist.test.mjs` still 9/9 pass.
- `verify-dist.mjs:26` `const fromRun = (r) => ({ violations: r.status === 0 ? [] : [...] })` — replaced by `() => ({ violations: [] })` (every codesign/xattr/plutil/ffmpeg-checker failure ignored): still 9/9 pass.
- Why it matters: this is the gate that decides "bundle is fine". The pure rules (`verify-dist-rules.test.mjs`) are well tested, but the part that feeds them real command results and turns them into the exit code is not. The dev's one live tamper run (`[codesign-verify] exit 1`) is manual evidence only.
- Also untested: `checkNestedMacho` (`verify-dist-checks.mjs:50`, the `< 7` dylib floor and per-file codesign), the `licence-files`, `no-update-feed`, `quarantine`, `info-plist` (throw on bad JSON) and `asar-layout` wiring in `verify-dist.mjs:41-46`.
- Fix: add 3-4 tests with the existing `fakeIo`: (a) `run` returns status 1 for `codesign --verify` ⇒ `verifyDist` returns 1, `out` has `[codesign-verify] exit 1` and others `exit 0`; (b) `plutil` stdout not JSON ⇒ returns 1 (the try/catch at `:53`); (c) `checkNestedMacho` with 6 dylibs ⇒ violation, with a failing codesign ⇒ violation; (d) missing licence file ⇒ violation.

**M2. Same-version reinstall from its own backup deletes `dest` before the last rename; failure leaves no app, and the header says it cannot.**
- `install-local-app.mjs:53-54`: `if (backup !== null && path.resolve(backup) === path.resolve(src)) { drop(dest); ...`, then `rename(staging, dest)` at `:62`. If that rename throws, `moved` is false (`:64`), so nothing is restored; `:68` drops staging; `dest` is gone. Header line 6 says "1 refused or failed (nothing left half-installed)".
- Not catastrophic: `src` (the backup) and the verified staging copy still exist until `:68` drops staging, and the user can rerun. But the state is "no BETO.app", and no test covers this branch's failure (`test_installLocalApp_final_rename_failure_restores_old_app` uses a different version).
- Related: `:64` `if (moved) rename(backup, dest);` — if the restore itself throws, the original error is lost and the message does not say the old app sits in `backupDir`. Fix: in this branch rename `dest` to `dest.old` first, delete it only after the final rename succeeds, restore on failure; on a failed restore, put the backup path in the message. Add one test for each.

## Low

**L1. "Changes nothing" is false when a same-version backup already exists and the backup rename fails.** `install-local-app.mjs:57-58` `drop(backup); rename(dest, backup);` — if `rename` throws EPERM, the old backup is already deleted. Test `..._eperm_on_dest_dir_exits_3_and_changes_nothing` never pre-seeds `BETO-<old>.app` (T1: fixture shape). Impact small (same version as the installed app, rebuildable). Fix: rename the old backup aside and delete it after success, or seed the fixture and assert it survives. The dev flagged this trade-off in the report.

**L2. Source/backup identity compared by `path.resolve`, not real path.** `:53`. On case-insensitive APFS (`beto-0.1.0.app` vs `BETO-0.1.0.app`) or a symlinked prefix (`/tmp` vs `/private/tmp`) the guard misses, and `drop(backup)` at `:58` deletes `src`. The staged copy was already verified, so no install is lost; only the user's rollback source. Fix: `realpathSync` both sides.

**L3. Install-time quarantine check is weaker than `verify:dist` and fails open if `xattr` cannot start.** `:82` `run('xattr', ['-p', 'com.apple.quarantine', app]).status !== 0` — top-level only (Gatekeeper reads the top level, so mostly fine), and a spawn error has `status === null`, which counts as "absent". `verify-dist.mjs:44` uses `xattr -r -l` and fails closed. Fix: check `r.error`, or reuse the verify-dist form.

**L4. Plan text contradicts the accepted ruling.** Phase file step 2 line 27 says argv `-R==certificate leaf = H"<hash>"`; code and test use `-R=certificate...`. Update the plan (`project-manager`), or the next reader will "fix" the code back.

**L5. Cosmetic.** `install-local-app.mjs:70` `{ ...stop(...), version: null }` repeats what `stop` already sets. `install-local-app.mjs` accepts `src === dest + '.installing'`, and `:50` would delete the source (leftover staging only; harmless).

## Answers to the focus list

1. **Can each verify:dist check fail? Fail-closed?** Rules and entitlements/fuse logic: yes, each has a failing unit test. Fail-closed paths confirmed by reading: spawn failure gives status 127 (`verify-dist.mjs:22`); a thrown error becomes a violation (`:53`); codesign exit != 0 reading entitlements is a violation (`verify-dist-rules.mjs:36`); a `-dvv` failure makes `runtime` false so any key is flagged (`verify-dist-checks.mjs:42`); fewer than 23 Mach-O is a violation (`:45`); fuse bytes shorter than the wire give `undefined !== want` ⇒ violation (`rules:28`). Weak point: the wiring (M1).
2. **install atomicity / `rmSync` reach.** Every `rmSync` target is one of: `dest + '.installing'`, `dest` (only after `basename === 'BETO.app'` and bundle id `vn.beto.editor` are verified, `:39-43`), or `backupDir/BETO-<version>.app` where `<version>` passed `isSafeVersion` (no `/`). `rmSync` does not follow symlinks. I found no path to delete outside `dist/app-backup` or the DEST bundle. Atomicity gaps: M2, L1. Cross-volume `renameSync` (EXDEV) is caught and gives exit 1 with dest untouched.
3. **argv/env validation.** `BETO_SIGN_IDENTITY`: empty or `^[0-9A-Fa-f]{40}$` checked in all three entry points (`run-electron-builder.mjs:21`, `verify-dist.mjs:30`, `install-local-app.mjs:92`, parenthesisation of `||`/`&&` is right). `BETO_BUILD_VERSION`: `^\d+\.\d+\.\d+(-[0-9A-Za-z.]+)?$`, JS `$` has no trailing-newline hole (test has `'0.1.1\n'`). Values reach electron-builder only as argv with `shell: false`.
4. **Leaf-pin ruling: correct.** Measured on an ad-hoc copy of `/usr/bin/true`: `-R==identifier "t"` and `-R==certificate leaf = H"…"` give `Requirement syntax error: unexpected token: =` (exit 1); `-R=identifier "t"` and `-R=certificate leaf = H"A1B2…"` parse and report "failed to satisfy" (exit 3). getopt gives the option argument `=certificate…`, i.e. a literal requirement. Uppercase hex parses. Negative control also holds: an ad-hoc binary fails the pin (exit 3). Never run against a real certificate (none exists).
5. **afterPack ordering: correct and the comment is accurate.** `platformPackager.js:247` `emitAfterPack` (user hook) → `:249` framework afterPack → `:253` `doAddElectronFuses` → `:256` `doSignAfterPack`. The hook only deletes `default_app.asar` from `dist/`, so fuses and signature are computed over the final contents. It refuses a `productFilename` containing a separator.
6. **S-01 / D2.** `build/entitlements.empty.plist` is `<dict/>`; `electron-builder.yml` sets both `entitlements` and `entitlementsInherit` to it and `hardenedRuntime: false`. Builder-template scenario (3 keys + runtime flag) has its own test. Meets the audit conditions.
7. **Files under 200 lines:** yes. Largest: `install-local-app.test.mjs` 152, `install-local-app.mjs` 103.

## Tech debt
- `verify-dist-checks.mjs` `walkRegularFiles` / `checkNestedMacho` have no direct tests (see M1).
- `package-lock.json` not reviewed; dev reports `npm audit` 21 vulnerabilities (security-auditor).

## Declined to judge
- No check asserts the `runtime` flag is absent on the main app although D2 says hardened runtime is off. An accidental `true` with the empty plist would make library validation reject the ffmpeg dylibs at launch, not weaken security. Plan is silent; left as is.
- `ElectronAsarIntegrity` is checked for algorithm only, not the hash against the real `app.asar`; Electron validates at runtime through the fuse.
- `isRunning` is checked once before a ~286 MB copy (TOCTOU). Local single-user tool; accepted.
- Fuse positions 6 and 8 are not asserted (documented in `verify-dist-rules.mjs:7`).
- The dev installed into `/Applications` during the drill; I did not inspect `DEST` (forbidden). Not a defect.

## Positive observations
- Pure rules / fs checks / CLI split keeps every file small and lets the rules run on Linux CI (`ci-verify.yml:50` runs `npm run test:scripts`).
- Install tests use real temp directories and snapshot the whole tree, so "changes nothing" is really checked (mutation of the same-version branch is caught: `test_installLocalApp_reinstall_from_backup_of_same_version_keeps_source` goes red).
- Staging copy is verified before any rename, and the old app is restored when the last rename fails.
- Empirical `codesign -R` measurement before choosing the argv form.

## Recommended actions
1. Add the verifyDist wiring tests from M1 before 13c adds a real certificate on top of this gate.
2. Make the same-version reinstall branch reversible and report the backup path when a restore fails (M2); pre-seed the backup in the EPERM test (L1).
3. Use `realpathSync` in the backup/src comparison (L2); align the install quarantine check with verify-dist (L3).
4. `project-manager`: correct plan step 2 argv to `-R=` (L4); record step 9 and 10 as partial with the missing owner-run items.

## Questions for the user
1. Should the M2 branch (reinstall of the same version from its own backup) be made reversible now, or removed?
   - Khuyến nghị: make it reversible (rename to `dest.old`, delete after success); about 10 lines plus 2 tests. The branch is a real rollback path.
   - Hệ quả nếu chọn sai: if left, a failed final rename leaves no `/Applications/BETO.app` until the user reruns the script; the rollback source is still intact.
   - Độ tin cậy: cao (`install-local-app.mjs:53-64`, `:68`).
2. Block 13c on the M1 tests?
   - Khuyến nghị: yes. The gate is the only automatic proof that a signed bundle is intact, and 13c adds the leaf pin to it.
   - Hệ quả nếu chọn sai: a future edit can silently disable checks and `verify:dist` still prints green; the two scratch mutations show no test would notice.
   - Độ tin cậy: cao (mutations run: m1, m2 both 9/9 pass).

---

## Re-review (2026-12-09)

### Verdict
- Critical issues: 0
- Risk: low
- Secret scan: clean (pack scanner, 6 files, 0 findings)
- Typecheck: pass (`npm run typecheck` exit 0)
- Lint: pass (`npm run lint` exit 0)
- Build: not run (`npm run dist` forbidden)
- Tests: 220/220 (`npm run test:scripts` exit 0, re-run by me; `test:unit` not run)
- Handoffs: none
- Plan tasks: 9/11 unchanged, missing: step 9 GUI part, step 10 AC-042 part (owner-run; `project-manager` to record as partial)
- Result: M1, M2, L1-L5 and S-01..S-05 all closed. 0 High/Medium. 2 new Low, 1 Info.

### Scope and method
- Files read in full: `install-local-app.mjs` (121 lines), `install-local-app-recovery.test.mjs` (147), `install-local-app.test.mjs` (152), `verify-dist.mjs` (67), `verify-dist-checks.mjs` (63), `verify-dist-rules.mjs` (sysTool, line 4), `verify-dist-wiring.test.mjs` (118), plan phase-13b file. All under 200 lines.
- Mutants run on scratch copies in `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/a35a284b-90fc-4f6b-9017-f8601f1bc72c/scratchpad/t072-rereview/m1..m7` (`node --test` on single files). `shasum -a 256 scripts/release/*.mjs` before and after (also after my typecheck/lint/test run): identical (`sha-before.txt`, `sha-after.txt`, `cmp` clean). No rm, no git, nothing against `/Applications`.

### Earlier findings, closed
| Id | Status | Where |
|---|---|---|
| M1 verifyDist wiring | Closed | `verify-dist-wiring.test.mjs`: 21 tests, one failing tool or fs fact each, asserts exit 1 + `[check] exit 1` + every other check `exit 0` (`:57-62`), plus 4 gaps from my list (6-dylib floor `:111`, licence `:109`, plutil non-JSON `:93`, xattr 127 `:96`). Mutants below |
| M2 same-version reinstall | Closed | `install-local-app.mjs:75-76` `move(dest, dest.old)`, deleted only at `:93` after final rename and `:83` verify; tests `recovery:44,51` assert whole-tree snapshot equal on failure |
| L1 backup deleted before move | Closed | `:79` `move(backup, backup.old)` before `:80`; test `recovery:76` pre-seeds the backup (the fixture shape I asked for, T1) |
| L2 `path.resolve` identity | Closed | `:38` `samePath` via `realpathSync.native`, used at `:56`, `:64`; symlink test `recovery:113`. Case-insensitive APFS case not testable portably (accepted by me) |
| L3 quarantine fail-open | Closed | install now calls `verifyDist` (`:102`): `xattr -r -l`, status 127 on spawn failure, test `wiring:96` |
| L4 plan `-R==` | Closed | plan line 27 now `-R=certificate leaf = H"<hash>"`; `verify-dist.test.mjs:46` asserts the same argv |
| L5 cosmetic / src == staging | Closed | `:52` `stop` sets `version: null` once; `:56` exit 2; test `recovery:141` |
| S-01 / S-02 / S-03 | Closed | same as M2 / L1; restore failure keeps staging and names both paths (`:88-90`, test `recovery:90` asserts both paths in message, `boom` kept, both apps on disk) |
| S-04 | Closed | `verifySource` = `verifyDist` (`:102`), pin applied when `BETO_SIGN_IDENTITY` set; `isRunning` re-checked at `:74` (test `recovery:121`); `pgrep` status !== 1 is "running" (`:101`) |
| S-05 | Closed for 13b files | `sysTool` = `/usr/bin/<name>` (`rules:4`) used for codesign/plutil/xattr (`verify-dist.mjs:36-44`, `checks:40-57`) and pgrep/ditto (`install:101,103`); test `wiring:71` asserts the exact set `{/usr/bin/codesign, plutil, xattr}` |

### Questions of the brief
1. **Rollback/undo order.** Correct. `move()` records a rename only after it succeeded (`:69`), so a failing rename is never "undone". `undoMoves` (`:42-48`) walks in reverse and attempts every step, so undo is the exact inverse; a step that cannot run leaves its source where it is and is listed (`<where it is> (belongs at <where>)`). `drop(staging)` runs only when `stuck` is empty (`:88`), i.e. when everything is back and staging holds only the failed or unmoved new copy. `.old` copies are deleted only in the success loop (`:93`), after the final rename and the dest verify. Same-version case: the source is the backup and is never a move target; the copy that is moved aside is `dest`. I found no path that deletes the only copy of an app. When an undo step fails, later undo steps hit a non-empty target and fail with ENOTEMPTY (POSIX rename of a directory onto a non-empty one), so nothing is overwritten.
2. **`.old` refusal.** Correct (`:65-66`): checked before the copy, exit 1, lists the paths, nothing changed; `dest.old` always, `backup.old` only when the backup branch will use it. Test `recovery:130` loops dest and backup, asserts exit 1, path in message, whole-tree snapshot equal. Mutant m5 (refusal disabled) turns it red.
3. **dest re-verify.** `:83`, after the last rename, inside the try, so a failed or throwing verify triggers the full undo; test `recovery:105` (exit 1, message, snapshot equal). Mutant m3 turns it red.
4. **`/usr/bin/<tool>`.** Confirmed for every call in the 13b files (rg of `spawnSync|execFile|spawn(` over `scripts/`). Out of scope but PATH-resolved: `check-macho-bundle.mjs:38` `process.env.OTOOL ?? 'otool'` (P02, runs inside verify-dist with `cleanEnv()` that keeps `OTOOL`), and `run-awake`/`with-out-lock` (not release). See I1.
5. **Tests able to fail (negative controls, scratch copies, originals unchanged).**
   | mutant | change | result |
   |---|---|---|
   | m1 | same-version branch `move(dest, dest.old)` -> `drop(dest)` (the M2 bug) | 2 fail (`recovery:44`, `:51`) |
   | m2 | `undoMoves` forward instead of reverse | 2 fail (`recovery:83`, `:105`) |
   | m3 | dest re-verify removed | 1 fail (`recovery:105`) |
   | m4 | staging always dropped, even when restore failed | 1 fail (`recovery:90`) |
   | m5 | leftover `.old` refusal disabled | 1 fail (`recovery:130`) |
   | m7 | leaf pin always `skip` in verify-dist | 2 fail (`wiring:77`, `verify-dist.test:46`) |
   | m6 | `realRun`: `r.status ?? 127` -> `?? 0` (a tool that cannot start counts as success) | **53/53 pass, survives** (N1) |
   Dev's m1-m4 for the wiring (exit code, fromRun, dylib floor, quarantine) not repeated; I ran m7 instead.
6. **New regressions.** None found. Behaviour changes to know: each install runs the full `verify:dist` 3 times (src, staging, dest) and prints 13 lines each; a pre-13b backup (non-empty entitlements) is now refused on rollback (dev Q1); `message` may be non-empty with code 0 (printed to stderr by `main`, `:115`).

### Low

**N1. The real "tool cannot start" path of `verify-dist` is not tested; mutant m6 survives (G6, T2).**
- `verify-dist.mjs:22` `status: r.status ?? 127` is what makes a missing or unlaunchable `/usr/bin/codesign` fail closed. Replaced by `?? 0` in a scratch copy: `verify-dist-wiring.test.mjs` + `verify-dist.test.mjs` + `verify-dist-rules.test.mjs` 53/53 pass. The wiring test `xattr_cannot_start` (`wiring:96`) injects status 127 itself, so it tests the consumer, not the producer. `realRun` is not exported. Same for `realDeps` (`install:98-106`: `isRunning` `!== 1`, ditto status mapping): dev disclosed no unit test.
- Impact: low. A future edit could turn a missing tool into a green gate; absolute paths make it unlikely on macOS.
- Fix: export `realRun`, test `realRun('/nonexistent/x', [])` gives status 127 and non-empty stderr (works on Linux CI); same for a `realDeps` `isRunning` with a fake spawn if it is made injectable.

**N2. `drop(staging)` in the catch is not guarded (`install-local-app.mjs:88`).**
- `rmSync(..., { force: true })` still throws on EPERM/EBUSY. If it throws after a fully successful undo, the exception leaves `installApp`, `main` prints a stack trace and returns no exit code via `stop`. State is safe (old app restored, only the failed new copy remains in `.installing`, which the next run removes at `:71`), so only the message and exit code are wrong.
- Fix: `try { drop(staging); } catch { tail = ... }` or reuse the `notDeleted` pattern of `:93`. No test needed beyond one fake `rm`; `drop` is module-level so a small injection would be required (YAGNI: acceptable to leave).

### Info
- **I1.** `check-macho-bundle.mjs:38` resolves `otool` through PATH/`OTOOL` env; `cleanEnv` in `verify-dist.mjs:25` removes only `DYLD_*`. Out of the 13b file list (P02). Same class as audit S-05; suggest `/usr/bin/otool` default in a later touch of that file.
- **I2.** Deliberately accepted by me: no test for the case-insensitive APFS case of `samePath`, and the ~3x slower install.

### Tech debt
- `realDeps`, `realRun`, `main` of install/verify-dist: no direct tests (N1). Covered only by the dev's read-only run on the real bundle (`exit 0`, `checked 23`), which I did not repeat (outside my allowed list).

### Declined to judge
- Real behaviour of a full install/rollback against `/Applications` and the App Management prompt (forbidden to run; owner's AC-042 drill).
- Verify of `dist/app-backup/*` built before 13b under the stricter check (dev Q1): not run.

### Recommended actions
1. N1: one test for `realRun` status 127 (5 lines) before 13c adds the pin on top; optional for N2.
2. `project-manager`: record plan steps 9 and 10 as partial; plan step 3 still shows the shell form `-R='=certificate leaf = H"<sha1>"'` (dev noted), align it.
3. 13b can proceed to the owner's AC-042 drill; N1/N2 do not block.

### Questions for the user
1. Keep install-time verification at full `verify:dist` strength (3 runs, ~30 s per install; a pre-13b backup is refused on rollback)?
   - Khuyến nghị: yes. It is the audit's remediation, and the pin/fuse/entitlement checks then also protect rollback. If an old backup must be restored, rebuild it with 13b instead.
   - Hệ quả nếu chọn sai: if too strict, the owner cannot roll back to a pre-13b backup until a rebuild; if relaxed, a tampered ad-hoc re-signed backup could be installed.
   - Độ tin cậy: trung bình (full-strength run verified on the dist bundle by the dev only; I did not run it on `dist/app-backup/*`).
2. Fix N1 now (before 13c) or leave it?
   - Khuyến nghị: fix now; 5 lines, same file family, and 13c makes this gate the trust anchor.
   - Hệ quả nếu chọn sai: a later refactor of `realRun` could make a missing `codesign` pass silently, and no test would turn red.
   - Độ tin cậy: cao (mutant m6 ran: 53/53 pass).
