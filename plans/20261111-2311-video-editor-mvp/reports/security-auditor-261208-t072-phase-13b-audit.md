## Summary
- Scope: OnADate (BETO), T-072 / phase 13b code as paths (no git used, per owner rule): `electron-builder.yml`, `build/entitlements.empty.plist`, `package.json`, `package-lock.json` (audit only), `scripts/release/*.mjs` (11 files) · surface: supply chain (packaging, deps), admin (install to `/Applications`), secrets (signing identity) · env: macOS 15.7.4 M2, single owner, Electron 45.3.0, electron-builder 26.18.0, ad-hoc signing, no distribution.
- Verdict: **MERGE_WITH_FOLLOWUP**. No verdict floor triggered (no secret in files, no auth path, no webhook, no migration).
- Findings: 0 Critical, 0 High, 0 Medium, 5 Low, 1 Info · scanner: 0 findings (14 files, `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/a35a284b-90fc-4f6b-9017-f8601f1bc72c/scratchpad/t072-audit/scanner.md`) · gitleaks: not run (not installed) · npm audit: 23 (1 critical, 4 high, 18 moderate), all dev-only, 0 in the shipped asar (`.../t072-audit/npm-audit.json`).
- Top finding: S-01 same-version reinstall deletes `/Applications/BETO.app` in place with `rmSync`; a mid-delete failure leaves a broken bundle that the next run refuses (exit 2).
- Not assessed: 13c items (cert runbook, R-07, Q-A option B, Q-C), not built yet. P14 S-02/R-01 startup-switch guard: not implemented yet (`rg blockedStartupSwitches src/main` = 0 hits), still owned by P14. Real App Management behaviour (dev saw no prompt; TCC.db not readable). Whether electron-builder downloads any tool archive for a mac `dir` build (build log not read).
- Workspace note: brief `WS` (`src/OnADate`) has no `.claude/`; the scanner ran from `/Users/nguyenvanmanh/AI-Workspace/.claude`. `src/OnADate` does have a `.git` dir, but no git command was run.

## Answers to the brief
1. **Earlier conditions met?** Yes for every 13b item. See the table below. Open items are outside 13b: S-02/R-01 (P14) and S-07 runbook, R-07, Q-A, Q-C (13c).
2. **install-local-app reach.** `rmSync` and `rename` touch exactly 3 paths: `${dest}.installing` (`install-local-app.mjs:50,52,68`), `dest` (`:54`, only after `dest` passed the id + version check at `:43`), and `backupDir/BETO-<safe version>.app` (`:47,57`). `basename(dest)` must be `BETO.app` (`:39`). The version passes `isSafeVersion` (`run-electron-builder.mjs:14`, anchored, no `/`). `backupDir` is fixed from `import.meta.dirname` (`:14,97`), not from argv. Node `rmSync({recursive})` does not follow symlinks inside the tree, and `renameSync` acts on a symlink itself, not its target. So crafted args or a `BETO.app` symlink cannot reach other paths. Parent-directory symlinks are owner-controlled and only change where the fixed names live. TOCTOU: no attacker gain, because an actor who can race these paths already has the owner's write access. Availability gaps: S-01, S-02, S-03, plus Info lines under S-04.
3. **afterPack.** It does not weaken anything; it removes an unused file. Order (measured in `app-builder-lib/out/platformPackager.js:248-258`): `emitAfterPack` → `framework.afterPack` → `sanityCheckPackage` → `doAddElectronFuses` → `doSignAfterPack`. So the deletion happens before fuses and before the seal, and `codesign --verify` stays valid. `ElectronAsarIntegrity` covers `app.asar` only and is computed earlier (`:228-235`). The hook resolves by named export (`util/resolve.js:51-56`) and its path must stay inside the workspace root (`resolve.js:38-41`). `removeDefaultApp` rejects a `productFilename` that contains a path separator (`after-pack-remove-default-app.mjs:8`). If the hook ever stops working, `[asar-layout]` catches it (`verify-dist-rules.mjs:66`).
4. **Can a tampered or wrong bundle pass verify?**
   - **Wrong bundle: no.** `[codesign-identity]` checks `Identifier=vn.beto.editor` and ad-hoc vs. identity (`verify-dist-rules.mjs:43-51`). `[info-plist]` checks the id, `13.0` and the asar integrity key (`:53-60`). Fuses 0-5 and 7 are read by index after a version-1 check and a single-sentinel check (`:16-29`); a removed fuse (`r`) or a truncated wire fails. Positions match `@electron/fuses` 1.8.0 `config.js` (0..7). Entitlements walk every Mach-O with `lstat`, treat codesign exit ≠ 0 as a violation and require n ≥ 23 (`verify-dist-checks.mjs:21-46`).
   - **Tampered bundle: yes, if it is re-signed ad-hoc.** A tampered bundle passes whenever the attacker re-signs it ad-hoc and keeps the same fuses, entitlements and layout. This is the accepted S-08 residual. Only the 13c leaf pin closes it.
   - **Leaf pin.** The dev's `-R=certificate leaf = H"<hash>"` (`verify-dist.mjs:38`, `install-local-app.mjs:77`) is correct. `man codesign` "SPECIFYING REQUIREMENTS": an argument that begins with `=` is literal requirement text. The short option's argument is `=certificate leaf = ...`, so codesign compiles `certificate leaf = H"..."`. The plan's `-R==` would compile `=certificate...`, which is a syntax error, as the dev measured. Under `--deep`, `-R` applies to the top-level code; nested code is bound through the outer seal, which a re-signer cannot rebuild without the key.
   - **Residuals.** (a) The pin is applied only when `BETO_SIGN_IDENTITY` is set at that moment, so after 13c a forgotten env var skips it silently (see S-04). (b) Hex case: `isSha1Identity` accepts lowercase; whether `H"..."` accepts lowercase was not run (medium).
5. **npm audit:** see N-01. Accept. Optionally bump `cross-spawn` in range to ≥ 7.1.1. Do not take npm's suggested "fix" (it downgrades to electron-builder 25.1.0). Do not force `tar@8`.

## Earlier conditions → code
| Item | Where in code | Status |
|---|---|---|
| S-01 empty entitlements + check | `electron-builder.yml:21-22`; `build/entitlements.empty.plist:4` `<dict/>`; `verify-dist-checks.mjs:36-47`, `verify-dist-rules.mjs:35-40`; tests in `verify-dist-rules.test.mjs` | Met (dev: `checked 23`, Helper `<dict></dict>`) |
| S-03 EPERM ⇒ exit 3, hint, no grant | `install-local-app.mjs:33,69-70`; test `..._eperm_on_dest_dir_exits_3...` covers `copy` and `rename(dest)` (`install-local-app.test.mjs:106-107`) | Met. Dev reports no grant, by action only |
| S-04 move + staging | `install-local-app.mjs:46-66` | Met |
| S-05 wire len ≥ 8, 1 sentinel, asar integrity, layout | `verify-dist-rules.mjs:16-29,53-68` | Met |
| S-06 version/identity validation, argv, no shell | `run-electron-builder.mjs:14-24,32`; `install-local-app.mjs:18-21` | Met |
| S-07 40-hex identity, leaf pin | `run-electron-builder.mjs:15,21`; `verify-dist.mjs:30,38`; `install-local-app.mjs:77,92` | Met in code; runbook is 13c |
| S-08 verify before install/rollback | `install-local-app.mjs:44,80-85` | Met (weaker than `verify:dist`, S-04 below) |
| R-02 leftover staging, restore on final rename | `:50`, `:61-66` | Met; restore-failure path S-03 |
| R-03 dest must be BETO bundle | `:39,42-43` (+ source id `:41`) | Met |
| R-04 verify staging | `:52` | Met |
| R-05 lstat, exit ≠ 0, `cafebabf` | `verify-dist-checks.mjs:8,21-33`; `verify-dist-rules.mjs:36` | Met |
| R-06 version byte = 1 | `verify-dist-rules.mjs:25` | Met |
| S-02 / R-01 | P14 step 8 | Open (not 13b) |
| R-07, Q-A, Q-C, S-07 runbook | 13c | Open (not 13b) |
| Q-B | default `/Applications/BETO.app` (`:96`), exit-3 hint `~/Applications` (`:69`) | Met; DEST = `/Applications/BETO.app` per dev |

## Findings
### S-01 [Low] Same-version reinstall deletes `dest` in place; a partial delete leaves a broken bundle
- Boundary: `install-local-app.mjs` → `/Applications/BETO.app`.
- Scenario: the owner rolls back to `dist/app-backup/BETO-0.1.0.app` while 0.1.0 is installed. `backup === src`, so `:54` runs `rmSync(dest, {recursive:true})`. If one file is not removable (EPERM from App Management or a root-owned file), the delete stops part-way and `:68-70` returns exit 3. `/Applications/BETO.app` is now partial. On the next run, `readInfo(dest)` fails or the id is gone (`:43`), so the script exits 2 every time until the owner deletes the bundle by hand.
- Evidence: `install-local-app.mjs:54` `drop(dest); // reinstalling the same version from its own backup`. The other branch moves with `rename` (`:58`).
- Impact: availability only. The source backup survives, and userData is not touched.
- Remediation: move first, delete later. `const old = \`${dest}.replaced\`; drop(old); rename(dest, old);` then `rename(staging, dest)`. If that fails, `rename(old, dest)`. On success, `drop(old)`.
- Verify with: `test_installLocalApp_same_version_reinstall_delete_failure_keeps_dest_intact` in `scripts/release/install-local-app.test.mjs`. Arrange: dest 0.1.0, src = its backup, `rename` throws EPERM on dest. Act: `installApp`. Assert: `marker(dest)` = 0.1.0, exit 3.
- Confidence: high.

### S-02 [Low] An existing same-version backup is deleted before the move that replaces it
- Evidence: `install-local-app.mjs:57-58` `drop(backup); rename(dest, backup);`. The dev's ruling 4 already names this.
- Scenario: `rename(dest, backup)` fails (EPERM, or EXDEV if the repo moves to another volume) after `drop(backup)` ran. Result: the old `BETO-<v>.app` backup is gone, and `dest` is unchanged.
- Remediation: `rename(backup, \`${backup}.prev\`)` before the move. Restore it on failure, and drop it after success.
- Verify with: `test_installLocalApp_backup_rename_failure_keeps_previous_backup`.
- Confidence: high.

### S-03 [Low] Restore failure deletes the verified new app and hides where the old one is
- Evidence: `install-local-app.mjs:63-68`. If `rename(backup, dest)` at `:64` throws, its error replaces `e`. Then `:68` `drop(staging)` deletes the verified new build, and the message names neither path. The header promise "nothing left half-installed" (`:6`) does not hold here.
- Scenario: both final renames fail (e.g. App Management revoked mid-run). End state: no `/Applications/BETO.app`, the old app sits in `dist/app-backup/`, and the owner sees only `install failed: ...`.
- Remediation: wrap `:64` in its own try. On failure, keep staging and return exit 1 with `old app at <backup>, new app at <staging>`.
- Verify with: `test_installLocalApp_restore_failure_keeps_staging_and_names_backup`.
- Confidence: high.

### S-04 [Low] `install-verify` is weaker than `verify:dist`; the leaf pin is opt-in per run
- Evidence: `install-local-app.mjs:80-85` runs only `codesign --verify --deep --strict` plus `xattr -p` on the bundle dir. `verify-dist.mjs:35-49` adds identity, fuses, entitlements, Info.plist and a recursive quarantine check. The pin is added only if the env var is set (`:77`).
- Scenario: `dist/app-backup/` is owner-writable and not covered by App Management. A process running as the owner flips `runAsNode` in a backup and re-signs it ad-hoc. Rollback then installs it with `[install-verify] exit 0`. With ad-hoc signing this is the accepted S-08 class, but a fuse or entitlement regression is something the install step could catch and does not. After 13c, omitting `BETO_SIGN_IDENTITY` skips the pin silently.
- Remediation: `verifySource: (app) => verifyDist(app, env, io) === 0` (already exported, `verify-dist.mjs:28`). After 13c, read the recorded hash (R-07) from a repo file and require it when that file exists.
- Info (same function): `pgrep` is checked once (`:79`). If BETO is started during the ditto, a running app is renamed under itself. Re-check right before the first rename. A missing `pgrep` gives `status === null` and is read as "not running" (fail-open).
- Verify with: `test_installLocalApp_real_verify_rejects_runAsNode_fuse_on` (fixture through `verifyDist` with a fake `run`).
- Confidence: high.

### S-05 [Info] System tools are resolved through PATH
- Evidence: `verify-dist.mjs:21` and `install-local-app.mjs:76` call `codesign`, `xattr`, `plutil`, `ditto`, `pgrep` by name. `npm run verify:dist` puts `node_modules/.bin` first in PATH. No shadowing bin exists today (`ls node_modules/.bin` matches only `electron-builder`).
- Remediation: use `/usr/bin/<tool>`. This costs nothing and stops a future dependency bin from answering for codesign.

### N-01 [Low, accept] npm audit: 23 advisories, all build-time, none in the shipped app
- Measured (`npm audit --json`, exit 1): 1 critical, 4 high, 18 moderate. The dev's figure was 21; the count differs because advisory data changed between runs. Every flagged package has `dev: true` in `package-lock.json`. The asar ships only 10 production packages (ajv 8.20.0, ajv-formats, fast-deep-equal, fast-uri, immer, json-schema-traverse, react, react-dom, require-from-string, scheduler), and none is flagged.
- **Critical `cross-spawn` 7.0.6** (via `builder-util`, `eslint`, `@malept/cross-spawn-promise`). GHSA-ghv9-86vm-4v8m, -m6qr-m48x-3xhh and -w3gc-668g-rf8f are all Windows command or argument injection; on macOS cross-spawn passes through to `child_process.spawn`. Exploit path on the owner's Mac: none. Recommendation: accept. Optionally move to in-range ≥ 7.1.1 (`fixAvailable: true`, range `^7.0.6` allows it) in a lockfile-refresh task. Version taken from the advisory range, not checked on the registry.
- **High `tar` 7.5.24** (symlink escape, PAX injection and DoS; all fixed only in `<8.0.0` → 8.x). Its dependents `node-gyp`, `@electron/rebuild` and `app-builder-lib` are flagged High because of it. Reach:
  - `app-builder-lib/out/targets/archive.js:39` only creates tar targets, which BETO does not use.
  - `out/util/electronGet.js:217,234` extracts electron-builder's own tool downloads, checksum-verified at `:397-406`.
  - `node-gyp` runs only through `@electron/rebuild`, which is skipped: `npmRebuild: false` (`electron-builder.yml:8`, `packager.js:469-470`).
  - npm's own installs use npm's bundled tar.
  - Real path: an attacker would need a malicious archive that matches a pinned checksum, which means compromising electron-builder itself, and then tar is moot.
  - Recommendation: accept. Do not override to `tar@8` (major, outside `^7.5.7`/`^7.5.4`). Reject npm's suggested fix `electron-builder@25.1.0`, a semver-major downgrade.
- **Moderate.** glob, minimatch and rimraf in builder and eslint. In-range fixes: `typescript-eslint` 8.75.0, `eslint` 10.16.0 (`fixAvailable`). Fold into a routine dev-deps bump.
- Re-check trigger: electron-builder releasing a version on `tar@8`, or any advisory on a production package.

## Threat model
| Boundary | Threats considered | Controls found (path:line) | Gaps |
|---|---|---|---|
| Env → build argv | option injection, identity substring match | `run-electron-builder.mjs:14-24,32` (regex, argv, `shell:false`) | none |
| Build config → signature | default entitlements, DLV, update feed | `electron-builder.yml:20-22,27`; `[entitlements]`, `[no-update-feed]` | none |
| afterPack → bundle | path escape, ordering vs seal | `after-pack-remove-default-app.mjs:8`; `platformPackager.js:248-258`; `resolve.js:38-41` | none |
| Bundle → verify | wrong id, fuse flip, extra files, quarantine, wrong cert | `verify-dist.mjs:35-49`, rules `:16-68` | ad-hoc re-sign (S-08 residual, 13c) |
| argv → install (rm/rename) | traversal, symlink, non-BETO dest, merge, TOCTOU | `install-local-app.mjs:39-58` | S-01, S-02, S-03 (availability) |
| Backup dir → rollback | tampered backup | codesign verify `:80-85` | S-04 |
| Dependencies → build host | vulnerable build tools | `npmRebuild:false`, checksum-verified downloads | N-01 accepted |
| Dependencies → shipped app | vulnerable runtime deps | 10 prod packages, 0 advisories | none |

## Checked, no finding
- Scanner: 0 findings on 14 files. No secret, key or certificate in the read files; `dist/` ignored (`.gitignore:4`).
- `readBundleVersion` returns null on an unsafe version (`install-local-app.mjs:18-21`). JS `$` without `m` rejects a trailing newline.
- `[fuses]`: exactly 1 sentinel, version 1, length ≥ 8, positions by index (`verify-dist-rules.mjs:16-29`). Positions match `@electron/fuses` 1.8.0 `dist/config.js`.
- `[entitlements]`: Mach-O files found by magic, not by name, so a renamed binary is still checked (`verify-dist-checks.mjs:38`).
- `verify:dist` strips `DYLD_*` for the child checkers (`verify-dist.mjs:25,34`).
- `afterPack` uses `force:true`, so it does not fail when the file is absent; `[asar-layout]` still asserts the result.
- Leaf-pin argv form matches `man codesign` "SPECIFYING REQUIREMENTS".

## Next steps
1. fullstack-developer: S-01, S-02, S-03 in `install-local-app.mjs` (move-aside instead of `rmSync`, protect the previous backup, keep staging on restore failure). S-04: use `verifyDist` as `verifySource`. S-05: absolute tool paths. One small task, no new file.
2. tester: the 4 tests named above.
3. owner: confirm System Settings > Privacy & Security > App Management lists no terminal (dev could not read TCC.db).
4. code-reviewer: Risk line can stay Low. No Critical or High from this audit.
5. 13c: record the leaf hash in a repo file (R-07) so the pin can become mandatory (S-04).

## Questions
- **Q-F: Should S-01..S-05 be fixed now, or after AC-042 is signed off by hand?**
  Khuyến nghị: now. About 25 lines in one existing file plus 4 tests, before the owner runs the manual AC-042 drill, which uses the rollback path that S-01 affects.
  Hệ quả nếu chọn sai: deferring means a failed same-version rollback can leave a broken `/Applications/BETO.app` that the script then refuses to touch; fixing now costs about 1 hour.
  Độ tin cậy: high.
- **Q-G: Accept the npm audit result (N-01) without overrides?**
  Khuyến nghị: accept. Optionally do an in-range lockfile refresh for `cross-spawn` ≥ 7.1.1, `typescript-eslint` 8.75.0 and `eslint` 10.16.0 in a separate, owner-approved task. No `npm audit fix --force`, no `tar` override.
  Hệ quả nếu chọn sai: forcing the fix downgrades electron-builder to 25.1.0 and breaks the 13b config and checks; a `tar@8` override can break electron-builder extraction. Accepting carries only Windows-only or checksum-gated build-time paths.
  Độ tin cậy: high (Windows-only scope stated in the advisories; tar reach read in `app-builder-lib` 26.18.0).
- **Q-H: After 13c, should `install-local-app` require the leaf pin whenever a recorded hash exists, instead of reading it from the env each run?**
  Khuyến nghị: yes. Read the hash from a committed file written once at cert creation (R-07); the env var stays an override only.
  Hệ quả nếu chọn sai: env-only ⇒ a forgotten variable silently installs an unpinned bundle; a mandatory pin ⇒ a lost cert blocks installs until the file is updated.
  Độ tin cậy: medium (13c not built).

## Re-check installer rewrite (2026-12-09)

### Summary
- Scope: `scripts/release/install-local-app.mjs` (122 lines), `verify-dist.mjs`, `verify-dist-checks.mjs`, `verify-dist-rules.mjs`, tests `install-local-app.test.mjs`, `install-local-app-recovery.test.mjs`, `verify-dist-wiring.test.mjs`. Focus: data loss only. No git, nothing run against `/Applications` or `dist/app-backup`, integration suite not run.
- Verdict: **MERGE_WITH_FOLLOWUP**. The drill (0.1.0 → 0.1.1 → rollback to 0.1.0) is safe to run. No verdict floor applies.
- Findings: 0 Critical, 0 High, 1 Medium, 2 Low, 3 Info · scanner: 0 findings on 7 files (`/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/a35a284b-90fc-4f6b-9017-f8601f1bc72c/scratchpad/t072-audit2/scanner.md`) · gitleaks: not run (not installed) · npm audit: not run (no lockfile change).
- Top finding: S-06. A same-version rollback deletes the installed build and keeps no copy of it. The drill does not take this path.
- Earlier S-01..S-05: all closed (table below).
- Method: I ran `installApp` with real fs calls on fake bundles under `.../scratchpad/t072-audit2/runs/`, with a path guard that refuses anything outside the scratch dir. Only `isRunning` and `verifySource` were fakes. Hard crashes were simulated with `process.exit(137)` right after the N-th rename or remove, followed by a normal second run (script `.../t072-audit2/probe.mjs`, output `probe-out.txt` and `crash-out.txt`). `shasum` of `scripts/release/*.mjs` was identical before and after (`sha-before.txt`).
- Not assessed: real App Management or EPERM behaviour on `/Applications` (forbidden to run), the `ditto` and `pgrep` wiring in `realDeps` (`:99-106`, no unit test), and whether the Go `app-builder` unpack step ever touches `dist/` outside `dist/mac-arm64` (not read).

### Earlier findings → code
| Id | Status | Where |
|---|---|---|
| S-01 same-version delete in place | Closed | `install-local-app.mjs:75-76` `move(dest, dest.old)`. It is deleted only after the final rename and the dest verify (`:82-83`, loop `:94`). Tests `recovery:44,51`. Crash probe: no loss at any step |
| S-02 backup deleted before move | Closed | `:79` `move(backup, backup.old)` runs before `:80`. Tests `recovery:76,83` |
| S-03 restore failure | Closed | `:85` reverse undo (`:42-48`). When the undo is stuck, staging is kept and every path is named (`:88-90`). Test `recovery:90`. Probe E14: the old app is at the backup path, the new one at `.installing`, both on disk |
| S-04 weak install verify | Closed | `:103` uses full `verifyDist`. `:102` treats a pgrep status ≠ 1 as running (fail-closed). `:74` re-checks after the copy. Residual: the leaf pin is still opt-in through env (13c, Q-H) |
| S-05 PATH tools | Closed for these files | `verify-dist-rules.mjs:4` `sysTool`, used at `install-local-app.mjs:102,104`, `verify-dist.mjs:37-45` and `verify-dist-checks.mjs:40,42,57`. `check-macho-bundle.mjs` otool is still resolved through PATH (review I1, out of scope) |

### Answers to the brief
1. **Crash, EPERM or ENOSPC at each step: is the only copy ever lost?** No, measured.
   - Hard crash after each of the 3 renames and each of the 4 removes, in both the upgrade flow and the same-version flow: no crash point loses an app.
   - In two states the next run refuses: an upgrade killed after `backup→backup.old`, and a same-version run killed after the final rename. In both cases a `.old` is left and the second run exits 1 with its path.
   - ENOSPC during the copy (E13): exit 1, old state kept.
   - All renames fail, including the undo (E14): exit 3, every path named, nothing deleted.
   - `rename` onto a non-empty directory gives ENOTEMPTY (E2), so a failed undo step never overwrites anything.
2. **Is every `rmSync` target provably a BETO bundle?** No. The names are fixed. Symlinks are never followed: E1, E10 and E11 show that `rmSync` on a symlink removes only the link and the target survives. Content is not always checked:
   - `<dest>.installing` (`:71,73,74,89`): only the name is fixed (basename `BETO.app` checked at `:54`). Content not checked. See I-2.
   - `<dest>.old` (`:94`): this is the former `dest`, which passed the bundle id and safe version checks at `:59-60`. Proven.
   - `<backup>.old` (`:94`): this is whatever sat at `BETO-<v>.app`. Only `existsSync` is checked (`:79`). Probe E7: a non-bundle folder at that name was deleted. See S-08.
   - None of these uses realpath to delete, and none needs to, because `rmSync` does not follow the link.
3. **Symlinks, case and APFS.** The scratch volume is case-insensitive (E3).
   - A lower-case path to the backup is still recognised as the same backup, because `realpathSync.native` (`:38`) returns the real case (E4).
   - A `dest` in the wrong case, such as `beto.app`, is refused with exit 2 (`:54`, E4b).
   - A `dest` that is a symlink has its link moved into `dist/app-backup`. The real app behind it is untouched (E9).
4. **App running.** pgrep is checked at `:53` and again at `:74`, and it fails closed (`:102`). The app could start between `:74` and the renames: that only moves a running bundle, and userData is not touched. Accepted.
5. **Does undo restore exactly?** Yes, for names and contents, because a rename keeps the bytes. Snapshot-equal tests: `recovery:44,51,76,83,105`. The only trace left is an empty `dist/app-backup` created by `:78`.
6. **Personal data in messages?** None beyond file paths, versions and OS error text (`:53-96`, `main` `:111,118`). When the repo sits under `/Users/<account>`, the printed paths contain the macOS account name. This stays in the local terminal: the script sends nothing anywhere. Test fixtures contain no personal data (`rg` for name, email and `/Users/` patterns in `scripts/release/` found 0 hits).

### Findings
#### S-06 [Medium] Same-version rollback deletes the installed build and keeps no copy of it
- Boundary: `install-local-app.mjs` argv `src = dist/app-backup/BETO-<v>.app` → `rmSync(<dest>.old)`.
- Scenario: `package.json` stays at `0.1.0` across rebuilds (`package.json:4`). Build A is installed. Build B (still 0.1.0) is installed, so A goes to `BETO-0.1.0.app`. Then `npm run dist` runs again, or `dist/mac-arm64` changes, so the only copy of B is `/Applications/BETO.app`. The owner then rolls back with `i dist/app-backup/BETO-0.1.0.app`. Because `sameBackup` is true, `:76` moves B to `.old` and `:94` deletes it. Probe E5 end state: `Applications/BETO.app=A`, `BETO-0.1.0.app=A`, and B is gone.
- Evidence: `:64` `const sameBackup = backup !== null && existsSync(backup) && samePath(backup, src);` and `:94` `for (const [, to] of moves) if (to.endsWith('.old')) { try { remove(to); } ...`. Only the folder path is compared, not the contents.
- Impact: the current verified build is lost. It can be rebuilt only from the same source state. userData is untouched. The drill does not hit this, because its two versions differ.
- Remediation: in the `sameBackup` branch, delete `<dest>.old` only when its code-directory hash equals the source's (`/usr/bin/codesign -dvvv` → `CDHash=`). Otherwise rename it to `BETO-<v>-replaced-<yyMMddHHmm>.app` inside `backupDir` and name it in `message`.
- Verify with: `test_installLocalApp_same_version_rollback_of_a_different_build_keeps_the_replaced_build` in `install-local-app-recovery.test.mjs`. Arrange: dest marker B, backup marker A, both 0.1.0, fake hash dep. Act: `installApp(backup)`. Assert: code 0, `dest`=A, and one `BETO-0.1.0-replaced-*.app` has marker B.
- Confidence: high (E5 measured).

#### S-07 [Low] `sameBackup` trusts the folder name, not the version inside it
- Scenario: `dist/app-backup/BETO-0.1.0.app` holds a 0.2.0 build, for example after a manual rename or copy. The installed app is 0.1.0 and the owner installs that folder. `:64` sees the same path, `:76` moves the 0.1.0 dest aside and `:94` deletes it. That was the only 0.1.0 copy (probe E6: both slots end as 0.2.0).
- Evidence: `:63-64`. `srcInfo.version` is never compared with `old.version`.
- Remediation: `if (samePath(backup, src) && srcInfo.version !== old.version) return stop(2, '<src> name does not match its version (nothing changed)')`. Refusing is needed: simply making `sameBackup` false would move `src` itself to `.old` at `:79` and then delete it.
- Verify with: `test_installLocalApp_backup_folder_with_another_version_inside_exits_2_and_changes_nothing`.
- Confidence: high (E6 measured; the precondition needs a manual edit).

#### S-08 [Low] One backup per version; the replaced backup is deleted without an identity check
- Scenario A, constant version: B 0.1.0 is installed, `BETO-0.1.0.app` = A, and C 0.1.0 is installed. A goes to `.old` and is deleted. Probe E8: only B is kept.
- Scenario B: any folder the owner places at `BETO-<v>.app` is deleted on the next install over a `<v>` dest (E7).
- Evidence: `:79` `if (existsSync(backup)) move(backup, \`${backup}.old\`);` checks existence only, and `:94` deletes it.
- Remediation: before `:79`, `readInfo(backup)` must give `vn.beto.editor` and a safe version, otherwise exit 2 (same rule as dest at `:60`). Delete `backup.old` only when its CDHash equals that of the dest being backed up (same helper as S-06); otherwise keep it under a `-replaced-<ts>` name.
- Verify with: `test_installLocalApp_non_bundle_at_backup_name_exits_2_and_is_kept`.
- Confidence: high (E7, E8 measured). This is by design from my earlier S-02 remediation; it is listed so the owner knows how deep rollback goes.

#### Info
- I-1. An orphan `.old` is not reported when `dest` is missing or has another version: the check at `:65` runs only for `old !== undefined` and only for the current version. It shows up after crash probes (upgrade after rename #3, same-version after rename #1) and after E14's next run. No loss, but leftovers can accumulate. Fix: warn on any `${dest}.old` or `backupDir/*.old` in every run.
- I-2. After a stuck restore, `:90` says "verified new app kept at <dest>.installing", and the next run deletes it without asking (`:71`). The source copy normally still exists. It is lost only if `dist/mac-arm64` was rebuilt in between.
- I-3. Backups live in git-ignored `dist/` (`.gitignore:4`). `npm run dist` cleans only `out/` (`scripts/build-tools/clean-out.mjs:11-14`). In app-builder-lib, the only `rm` calls in the mac packager are for universal builds (`macPackager.js:198-199`). A manual `rm -rf dist` would wipe every backup. Confidence: medium (Go `app-builder` unpack not read).

### Pre-drill checklist for the owner (read-only checks first)
Before step 9:
1. Quit BETO. `pgrep -x BETO` must print nothing.
2. Run `ls -d /Applications/BETO.app* dist/app-backup/*`. The only expected entries are `/Applications/BETO.app` (if installed) and `BETO-<v>.app` folders. If you see any `*.installing` or `*.old`, stop. A `.old` may be the only copy: check its version with `plutil -extract CFBundleShortVersionString raw <path>/Contents/Info.plist`, then move it back to its name without `.old` if that name is free, or elsewhere. A `.installing` will be deleted by the next run.
3. Read the installed version with the same `plutil` command on `/Applications/BETO.app`. If it is 0.1.0 and `dist/app-backup/BETO-0.1.0.app` already exists, step 9 replaces that backup with the app now installed (S-08). If you want to keep that older backup, move it out of `dist/app-backup` first.
4. Optional insurance: `ditto /Applications/BETO.app ~/BETO-pre-drill.app`. The installer never touches that path.

Expected state per command (DEST = `/Applications/BETO.app`, or `~/Applications/BETO.app` after an exit 3):
| Command | Output | DEST after | dist/app-backup after |
|---|---|---|---|
| step 9 `i dist/mac-arm64/BETO.app` | `[install-verify] exit 0` ×3, `[install] 0.1.0 -> DEST; backup none` or `.../BETO-<prev>.app` | 0.1.0 (this build) | unchanged, or + `BETO-<prev>.app` (the app installed before) |
| step 10 `i dist/mac-arm64/BETO.app "$DEST"` (0.1.1) | ×3 exit 0, `backup .../BETO-0.1.0.app` | 0.1.1 | `BETO-0.1.0.app` = step-9 build |
| rollback `i dist/app-backup/BETO-0.1.0.app "$DEST"` | ×3 exit 0, `backup .../BETO-0.1.1.app` | 0.1.0 | `BETO-0.1.0.app` (still there: it is copied, not moved) + `BETO-0.1.1.app` |

After every command, nothing ends in `.installing` or `.old`. On a non-zero exit:
- Exit 1 or 3 with "(nothing changed)": the state is as it was before.
- "Restore failed too": move each `X (belongs at Y)` back by hand, in the order listed.
- "left over from an earlier failed install": do step 2.
- "installed, but could not delete X.old": the install is good. X is a superseded copy; check it before deleting.

Do not roll back to a same-version backup of a different build during the drill (S-06), and do not delete `dist/` (I-3).

### Next steps
1. fullstack-developer: S-07 (one guard line), then S-06 and S-08 (CDHash compare plus a `-replaced-<ts>` name, a few lines, same file). None of these blocks the drill.
2. tester: the 3 tests named above.
3. owner: run the drill with the checklist above.

### Questions
- **Q-I: Fix S-06/S-07/S-08 before or after the AC-042 drill?**
  Khuyến nghị: after. The drill uses two different versions and never reaches these paths. Fix them before you start rolling back between same-version rebuilds.
  Hệ quả nếu chọn sai: fixing first delays the drill by about 1 hour. Deferring with no fix at all means a later same-version rollback can delete a build that has no other copy.
  Độ tin cậy: high (E5–E8 measured on scratch; drill steps read in `phase-13b-...md:79-80`).
- **Q-J: Keep one backup per version (current), or keep every replaced build under a timestamped name?**
  Khuyến nghị: keep a replaced build only when its CDHash differs (S-06/S-08 remediation). Identical copies are still deleted, so disk use stays flat.
  Hệ quả nếu chọn sai: one-per-version loses distinct same-version builds; keeping every build grows `dist/app-backup` by about one bundle size per install.
  Độ tin cậy: medium (bundle size not measured in this pass).

### Re-check after fix round 3
- Scope: `install-local-app.mjs` (141 lines), `verify-dist-rules.mjs:73` `parseCdHash`, and the new `install-local-app-identity.test.mjs` (10 tests). Same rules as before. Scanner: 0 findings on 4 files (`.../t072-audit2/scanner3.md`). sha256 of `scripts/release/*.mjs` is identical before and after (`sha3-before.txt`).
- Probes: `.../t072-audit2/probe2.mjs`, run on `runs3/` only. The fake `cdhash` returns the marker text. Output is in `probe3-out.txt` (E5–E8, CDHash, collision, `.new`) and `crash3-out.txt`: 4 flows (upgrade and same-version, each with a different or identical build), hard crash after each of the 4 renames and 3 removes, then a normal next run.
- Real `codesign` on scratch ad-hoc bundles (`.../t072-audit2/cdh/`):
  - An identical copy gives the same CDHash. A re-signed build with a different resource gives a different one.
  - A missing app gives status 1, so `cdhash` returns null.
  - A copy with a resource edited and not re-signed keeps the same CDHash, but `codesign --verify` fails (exit 1). This drives S-09.
- **Verdict: MERGE_WITH_FOLLOWUP.** The drill is safe to run. 0 Critical, 0 High, 0 Medium, 1 Low (S-09), 2 Info.

| Id | Status | Where | Probe |
|---|---|---|---|
| S-06 | Closed | `:103-111`. A `.old` is deleted only when `sameBuild` is true (`:107`). Otherwise it is renamed to `BETO-<v>-replaced-<ts>.app` (`:108-110`) | E5: B kept as `-replaced-`, A installed. E5b: an identical build is deleted |
| S-07 | Closed | `:68` exit 2, nothing changed | E6 |
| S-08 | Closed | `:69-70` bundle check, exit 2 | E7 exit 2 with the folder kept. E8: A is kept as `-replaced-` |
| I-1 | Closed | `:71-72` refuses any `<dest>.old`, `<dest>.new` or `backupDir/*.old`, whether or not dest exists | N4, and every crash state that left a `.old` |
| I-2 | Closed, with a residual | `:97-99` moves the kept app to `.new`. The next run refuses `.new` (`:71`) | N1. Residual: when the `.new` rename also fails, the app stays at `.installing` and the next run deletes it (N2). The source still exists. The dev disclosed this |

Specific checks:
- **Unknown CDHash.** These cases keep the build: `null`, a throwing `cdhash`, or a hash known on one side only (`:103`; H1, H2, H3). The cost is an extra `-replaced-` copy, never a deletion.
- **`-replaced-` name collision.**
  - A non-empty folder at that name: the rename fails with ENOTEMPTY, and the build stays at `.old`. The message says "could not clean up", and the next run refuses (C1).
  - An empty folder at that name is replaced, which loses nothing (C2).
  - The name cannot collide with a backup slot: `0.1.0-replaced-…` has a second `-`, so `isSafeVersion` rejects it as a version.
  - A version-mislabelled backup slot is kept under the installed version's name (E8b). The name is wrong but nothing is lost (Info).
- **`.new`.** After a stuck restore the verified new app is renamed to `.new` (N1). The next run refuses `.new` with exit 1, both with and without a dest (N3, N4). Installing from `.new` is also refused (N5): rename it first.
- **Crash after every step.** No build is lost in any of the 4 flows. Every crash that leaves a `.old` makes the next run refuse. Crashes after the `-replaced-` rename or after a remove resume cleanly.

#### S-09 [Low] An identical CDHash is not proof that the kept side still works
- Scenario: `/Applications/BETO.app` (0.1.0, build X) has a resource modified after install, with the signature unchanged. `dist/app-backup/BETO-0.1.0.app` holds the pristine X. The owner installs a newer 0.1.0 build, or 0.1.1. `:85-86` moves pristine X to `.old` and the modified dest into the backup slot. `:107` compares CDHashes, finds them equal, and deletes pristine X. Later, rolling back to `BETO-0.1.0.app` fails verification, and no working X exists anywhere.
- Evidence: `:107` `if (sameBuild(to, to.slice(0, -4))) { remove(to); continue; }`. For `backup.old` the kept side is the old dest, and nothing verifies it in this run (only `src`, staging and the new dest are verified, at `:63,79,89`). Measured: `cdh/T.app` has the same CDHash as `A.app`, and `codesign --verify` gives exit 1.
- Precondition: the installed bundle was changed after install. That is unlikely, so confidence is medium. The `dest.old` case is safe, because its kept side is the new dest, which is verified at `:89`.
- Remediation: delete only when `sameBuild` is true and the kept side passes `/usr/bin/codesign --verify --deep --strict`. You can use `verifySource(to.slice(0, -4))`, which adds about 10 s and only on this path. Otherwise keep it as `-replaced-`.
- Verify with: `test_installLocalApp_identical_cdhash_but_kept_side_fails_verify_keeps_the_old_copy` in `install-local-app-identity.test.mjs`. Arrange: dest and backup with equal fake hashes, and `verifySource` false for the backup slot. Act: an upgrade. Assert: a `-replaced-` copy exists with the backup's marker.
- Confidence: medium.

#### Info
- I-4. `-replaced-` copies are never pruned. Each differing same-version install adds one bundle to `dist/app-backup`.
- I-5. A real `cdhash` failure (no `codesign`, unsigned bundle) gives null, so the build is kept. This fails safe.

#### Checklist changes (these replace the matching lines above)
Before step 9:
- Step 2: any `*.old` in `dist/app-backup`, `/Applications/BETO.app.old`, or `/Applications/BETO.app.new` now makes every run refuse with exit 1.
  - A `.old` may be the only copy: move it back to its name without `.old` if that name is free, otherwise move it aside.
  - A `.new` is a verified new build: rename it to use it.
  - A leftover `.installing` is still deleted by the next run.
- Step 3: you no longer need to move an older `BETO-0.1.0.app` out first. If it differs from the installed build, it is kept as `BETO-0.1.0-replaced-<UTC>.app`.

| Command | Output | DEST after | dist/app-backup after |
|---|---|---|---|
| step 9 | ×3 `[install-verify] exit 0`, `[install] 0.1.0 -> DEST; backup …`. Possibly stderr `installed; replaced build kept at …-replaced-<ts>.app`, still exit 0 | 0.1.0 (this build) | + `BETO-<prev>.app`, plus a `-replaced-` folder if a different same-version backup was already there |
| step 10 (0.1.1) | ×3 exit 0, `backup …/BETO-0.1.0.app` | 0.1.1 | `BETO-0.1.0.app` = step-9 build. Also a `BETO-0.1.0-replaced-<ts>.app` if a 0.1.0 backup from before step 9 differed |
| rollback | ×3 exit 0, `backup …/BETO-0.1.1.app` | 0.1.0 | `BETO-0.1.0.app` (still there) + `BETO-0.1.1.app` |

After every command, nothing ends in `.installing`, `.old` or `.new`.
- "could not clean up X.old": the install is good. X is either a different build or one whose `-replaced-` name was taken. Move it aside before the next run.
- `-replaced-` folders: delete them by hand once you no longer need them.

#### Next steps
1. fullstack-developer: S-09 (one condition at `:107` plus one test). It does not block the drill.
2. Owner: run the drill with the updated checklist.

#### Questions
- **Q-K: Fix S-09 before the drill?**
  Khuyến nghị: no, fix it afterwards. The drill does not take this path unless the installed app was modified after install.
  Hệ quả nếu chọn sai: fixing first delays the drill by under an hour. Never fixing means a rare post-install modification can leave the backup slot as the only, broken copy of a build.
  Độ tin cậy: medium (equal CDHash with a failing verify measured on a scratch bundle; how often post-install modification happens is not measured).
