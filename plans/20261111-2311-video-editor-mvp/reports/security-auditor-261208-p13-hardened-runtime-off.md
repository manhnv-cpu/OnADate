## Summary
- Scope: OnADate (BETO), plan review only (no 13b code): `phase-13-packaging-signing-notarize-update.md` (D1-D9), `phase-13b-adhoc-signed-app-build-verify-install.md`, `reports/planner-261207-p13-personal-use-refresh.md`, plus `src/main/**` as needed · surface: secrets (signing key), upload/supply chain (packaging), admin (install to /Applications) · env: macOS 15.7.4 M2, single owner, Electron 45.3.0, electron-builder 26.18.0, no Apple Developer account, no distribution.
- Verdict: **ACCEPT WITH CONDITIONS** (agent scale: FIX_BEFORE_DEPLOY, decided by S-01 High; no verdict floor triggered). D2 `hardenedRuntime: false` is acceptable for this threat model. 13b needs the plan changes in "Next steps" before step 5 (`electron-builder.yml`).
- Findings: 0 Critical, 1 High, 3 Medium, 4 Low · scanner: 0 findings (3 plan files) · gitleaks: not run (not installed) · npm audit: not run (lockfile unchanged; 13b step 1 not done yet)
- Top finding: S-01 the 13b `electron-builder.yml` sets no `entitlements`, so electron-builder signs every Mach-O with its template that contains `disable-library-validation`; the plan says the opposite and `verify:dist` does not check entitlements.
- Not assessed: real launch behaviour of an ad-hoc app with hardened runtime (nothing built); whether macOS 15 App Management protects an ad-hoc `/Applications/BETO.app` (not measured); `launchctl setenv DYLD_*` behaviour on 15.7.4 (not measured).

## Answers to the brief
1. **D2 acceptable?** Yes, residual Low. The attacker that matters is code already running as the owner (malware, an npm `postinstall`). That attacker already reads all of `$HOME` except TCC-protected folders. Hardened runtime off adds two paths into BETO: `DYLD_INSERT_LIBRARIES` (e.g. `open --env DYLD_INSERT_LIBRARIES=/tmp/x.dylib -a BETO`, so BETO is its own TCC-responsible process) and debugger/`task_for_pid` attach (needs DevToolsSecurity enabled or root). The gain is BETO's TCC grants (Desktop/Documents/Downloads/removable volumes, if granted) and the "BETO Safe Storage" key (protects only Chromium cookie store; BETO has no web login). Ad-hoc signing resets grants on each build (DR = cdhash), so standing grants are few; the self-signed cert (step 11) keeps them, which raises this delta slightly. Bundle replacement or dylib planting works the same with or without hardened runtime: no Team ID means library validation cannot protect anything, and a non-quarantined app is not re-assessed at launch. Quarantine is not an attack path; the risk is the owner learning to run `xattr -dr` on things.
   - Option B (`hardenedRuntime: true` + `allow-jit` + `disable-library-validation`, no `allow-dyld-environment-variables`, no `get-task-allow`) is strictly stronger than D2: it blocks both added paths and loses nothing, because under ad-hoc signing library validation is all-or-nothing. The 2026-11-13 ban on `disable-library-validation` (`security-auditor-261113-p01-trust-boundary.md:102`) assumed a Developer ID Team ID; that premise is gone. B is untested (spike E5 never ran hardened runtime, `fullstack-developer-261113-spike-wave3-e3-e5.md:80`). See owner question Q-A.
2. **Fuses enough?** The 7 planned fuse settings are complete for security. Electron 45.3.0 has a 9-position wire (measured: `node_modules/electron/dist/.../Electron Framework`, sentinel found once, version 1, length 9, wire `101100011`). `@electron/fuses` 1.8.0 knows 8 positions (`spike/sign/node_modules/@electron/fuses/dist/config.js:13-20`); the other two (`LoadBrowserProcessSpecificV8Snapshot`, position 8) are not security controls. Fuses cannot cover what hardened runtime adds (DYLD, debugger attach). Neither covers Chromium switches (`--remote-debugging-port`, `--no-sandbox`), see S-02. `verify:dist` gaps: entitlements (S-01), wire length/sentinel count (S-05), `ElectronAsarIntegrity` key present in Info.plist (S-05).
3. **Install/env/cert:** see S-03, S-04, S-06, S-07, S-08. No key printing is planned; the runbook should forbid `.p12` export (it already does) and scope trust to Code Signing only.
4. **Required plan changes:** see Next steps (High S-01; Medium S-03, S-04 before step 9; S-05 Low but required; rest follow-up).

## Findings
### S-01 [High] Default electron-builder entitlements (incl. `disable-library-validation`) are signed into every Mach-O, unchecked
- Boundary: build config → code signature of `BETO.app`, helpers, `Resources/bin/*`, `Resources/lib/*.dylib`.
- Scenario: 13b step 5 yml has no `mac.entitlements`/`entitlementsInherit`. electron-builder then falls back to its template for the app and for every nested file. The template carries `cs.allow-jit`, `cs.allow-unsigned-executable-memory`, `cs.disable-library-validation`. Inert while hardened runtime is off. The moment hardened runtime is turned on (option B, or a later edit), the app runs with DLV and unsigned executable memory, and `verify:dist` still passes.
- Evidence: `spike/sign/node_modules/app-builder-lib/out/mac/MacTargetHelper.js:146-171` (`getEntitlements` returns `getTemplatePath("entitlements.mac.plist")` when none is configured); `spike/sign/node_modules/app-builder-lib/templates/entitlements.mac.plist` (3 keys above); 13b "Security Considerations" says "Không thêm entitlement nào; không `disable-library-validation`"; D9 deletes `build/entitlements.mac.plist`.
- Impact: the signed bundle contradicts the plan and the 2026-11-13 audit; a future hardened-runtime flip ships an unreviewed entitlement set silently.
- Remediation: set `entitlements` and `entitlementsInherit` to one repo file with an empty `<dict/>` (e.g. `build/entitlements.none.plist`; amend D9) for D2, or to `{allow-jit, disable-library-validation}` only if Q-A picks B. Add a `verify:dist` check `entitlements`: `codesign -d --entitlements - --xml` on the app and every nested Mach-O; violation on `disable-library-validation` (D2 only), `allow-dyld-environment-variables`, `get-task-allow`, `allow-unsigned-executable-memory`.
- Verify with: `test_verifyDist_entitlement_disable_library_validation_is_a_violation` in `scripts/release/verify-dist.test.mjs`; Arrange codesign XML fixture with the key / Act run the entitlements check / Assert violation.
- Confidence: high (electron-builder 26.18.0 source read in place).

### S-02 [Medium] Chromium debug/sandbox switches are honoured by the packaged app (no fuse, no hardened-runtime equivalent)
- Boundary: launch argv → renderer (CDP) → preload IPC → path-guarded file grants.
- Scenario: owner-level malware runs `open -a BETO --args --remote-debugging-port=9222`, connects to CDP on 127.0.0.1, `Runtime.evaluate` in the preload isolated world, calls the IPC API. Or `--no-sandbox` turns off the renderer sandbox set at `create-main-window.ts:29`. Needs no native code, unlike DYLD.
- Evidence: `rg "commandLine|remote-debugging|no-sandbox" src/main` returns 0 hits; `EnableNodeCliInspectArguments` covers only Node `--inspect*`/SIGUSR1 (`configuration.d.ts` FuseOptionsV1 doc).
- Impact: same class as S-00 residual (owner-level attacker borrows BETO's grants), cheaper to exploit.
- Remediation (P14 or a small task; 13b may not touch `src/**`): at the top of `src/main/index.ts`, when `app.isPackaged` and `app.commandLine.hasSwitch` for `remote-debugging-port`, `remote-debugging-pipe`, `no-sandbox`, `disable-web-security`, `js-flags`, log and `app.exit(1)` before any window is created.
- Verify with: `test_mainStartup_packaged_with_remote_debugging_switch_exits` in `tests/unit/main/startup-switch-guard.test.ts`; Arrange packaged=true + switch / Act guard / Assert exit 1, no window.
- Confidence: medium (switch honouring is documented Electron behaviour; not run against a BETO build).

### S-03 [Medium] Mitigation "give Terminal App Management" widens every terminal process
- Boundary: install script → `/Applications`.
- Scenario: owner grants Terminal "App Management" to fix `Operation not permitted`. From then on every process started from Terminal (`npm install` postinstall of the ~hundreds of electron-builder transitive deps) can rewrite any app in `/Applications`, not only BETO.
- Evidence: 13b Risk Assessment, "App Management (macOS 13+)" bullet.
- Remediation: default `dest` to `~/Applications/BETO.app` when the `/Applications` write fails, or state "grant, install, revoke" in the runbook. Do not leave the grant on.
- Verify with: manual, step 9 report records where BETO was installed and that the grant is off.
- Confidence: medium (App Management coverage of ad-hoc apps not measured).

### S-04 [Medium] `ditto` merges into an existing destination; backup semantics (move vs copy) unspecified
- Boundary: install/rollback → integrity of `/Applications/BETO.app`.
- Scenario: if the script copies the installed app to `dist/app-backup/` and then `ditto src /Applications/BETO.app`, ditto merges: files removed in the new build stay. `codesign --verify --strict` then fails (sealed resource added), or a stale `Resources/lib/*.dylib`/`app` dir lingers. The unit test fakes ditto with `fs.cpSync`, which also merges, so the test cannot catch it.
- Evidence: 13b step 8 ("bản đang cài → dist/app-backup/…; chép bằng `ditto`", `copy` = `fs.cpSync`).
- Remediation: rename (move) the installed app to the backup path, assert `dest` does not exist, `ditto src dest.tmp`, then rename `dest.tmp` → `dest`. Fall back to ditto+remove only across volumes.
- Verify with: `test_installLocalApp_stale_file_in_old_install_absent_after_install` in `scripts/release/install-local-app.test.mjs`; Arrange old app with extra file / Act install / Assert extra file gone, backup has it.
- Confidence: high (ditto merge behaviour is documented in `man ditto`).

### S-05 [Low, required] Fuse parser fixture assumes wire length 8; real wire is 9
- Evidence: 13b step 2 fixture "byte độ dài 8, 8 byte"; measured Electron 45.3.0 length 9 (Summary item 2).
- Remediation: parser reads the length byte, requires length ≥ 8 and exactly one sentinel (a second sentinel = violation), reads positions 0-7 by index. Add check that Info.plist has `ElectronAsarIntegrity` → `Resources/app.asar` and that `Resources/app/` and `default_app.asar` are absent.
- Verify with: `test_verifyDist_fuse_wire_length_9_reads_first_8_by_index` and `test_verifyDist_two_sentinels_is_a_violation`.
- Confidence: high.

### S-06 [Low] Version strings reach a path and an unquoted shell expansion
- Evidence: 13b step 4 `${BETO_BUILD_VERSION:+-c.extraMetadata.version=$BETO_BUILD_VERSION}` (unquoted, word-split); step 8 backup path `BETO-<CFBundleShortVersionString>.app` read from the installed app.
- Scenario: a version like `0.1.1 -c.mac.identity=x` adds argv words; a plist version `../../x` puts the backup outside `dist/app-backup/`. Owner-controlled inputs, so hardening only.
- Remediation: validate both against `^\d+\.\d+\.\d+(-[0-9A-Za-z.]+)?$` (node wrapper for the build, `readBundleVersion` returns null otherwise → exit 2).
- Verify with: `test_installLocalApp_version_with_slash_exits_2`.
- Confidence: high.

### S-07 [Low] Self-signed cert runbook: trust scope, key ACL, identity match by substring
- Evidence: 13b step 11; `spike/sign/node_modules/app-builder-lib/out/codeSign/macCodeSign.js:228-230` matches identities with `line.includes(qualifier)`.
- Remediation: runbook says trust "Code Signing" only, all other policies "no value"; key stays in login keychain, never exported, no `security export`/`-p12`, no command that prints the key; prefer "Allow" over "Always Allow" for codesign key access (Always Allow lets any owner process sign as BETO via `/usr/bin/codesign`). Allow `BETO_SIGN_IDENTITY` to be the SHA-1 hash; `verify:dist` pins `certificate leaf = H"<sha1>"` with `codesign --verify -R=...` when set.
- Confidence: medium (Keychain UI defaults not re-checked on 15.7.4).

### S-08 [Low] Install script does not verify what it installs; ad-hoc backups can be re-signed by anyone
- Evidence: 13b step 8 `installApp` checks only `isRunning` and Info.plist; verification is a separate manual step (7, 9).
- Remediation: `install-local-app.mjs` runs `codesign --verify --deep --strict` + quarantine check on `src` before copying (also on rollback from `dist/app-backup/`). Note in runbook: with ad-hoc signing this detects corruption only; with the cert + leaf pin (S-07) it detects tampering.
- Confidence: high.

### S-00 [Low, accepted residual] D2 hardened runtime off
- DYLD injection and debugger attach into BETO by owner-level code; impact = BETO's TCC grants. Accepted for one owner, no distribution, if Q-A stays on D2. Reopen if BETO is ever copied to another person's Mac.

## Threat model
| Boundary | Threats considered | Controls found (path:line) | Gaps |
|---|---|---|---|
| Launch env → main | DYLD_*, NODE_OPTIONS, ELECTRON_RUN_AS_NODE, --inspect | fuses (13b step 5), `BETO_*`/`ELECTRON_RENDERER_URL` ignored when packaged (`app-paths-resolve.ts:28`, `ffmpeg-paths.ts:27`, `renderer-url.ts:4`) | DYLD (S-00), Chromium switches (S-02) |
| Main → ffmpeg | env injection into decoder | `spawn-ffmpeg.ts:8,28` MINIMAL_ENV, `shell:false` | none |
| Bundle on disk → load | asar/dylib tampering | asar integrity + OnlyLoadAppFromAsar fuses, `codesign --verify` in `verify:dist` | not enforced at launch for non-quarantined ad-hoc apps (inherent); entitlements unchecked (S-01) |
| Build → signature | wrong entitlements, wrong identity | `codesign-identity` check (13b step 3) | S-01, S-07 |
| Install → /Applications | merge, path, permission widening | `isRunning`, backup | S-03, S-04, S-06, S-08 |
| Keychain → signing key | export, silent use | runbook: no `.p12` in repo, `dist/` ignored (`.gitignore:4`) | S-07 |

## Checked, no finding
- Renderer: `sandbox`, `contextIsolation`, `!nodeIntegration`, `webSecurity`, `!webviewTag` at `src/main/window/create-main-window.ts:29-35`.
- ffmpeg spawn: argv array, `shell:false`, env `{PATH, LC_ALL}` only, `src/main/ffmpeg/spawn-ffmpeg.ts:8,28`; packaged binaries only from `<Resources>/bin`, `ffmpeg-paths.ts:27`.
- Dev overrides off when packaged: `app-paths-resolve.ts:28`, `ffmpeg-paths.ts:27-29`, `renderer-url.ts:4`.
- No update feed: `publish: null` + `no-update-feed` check (13b step 3, 5).
- `GrantFileProtocolExtraPrivileges=false` present (closes 2026-11-13 S-01 depth item).
- Fuse wire: 1 sentinel, length 9, in local Electron 45.3.0; `@electron/fuses` 1.8.0 writes only positions it knows (`dist/index.js:79-85`).
- S-09 (CI actions pinned by tag): trigger was "before a release job gets signing secrets"; D9 removes `release.yml`, no secrets in CI ⇒ stays Low, not blocking.

## Next steps
1. planner: amend 13b before step 5 — S-01 (explicit empty entitlements file + `entitlements` check; amend D9), S-04 (move + staging rename), S-05 (wire length 9, sentinel count, `ElectronAsarIntegrity`); before step 9 — S-03 (no standing App Management grant / `~/Applications` fallback). Fold S-06, S-07, S-08 into steps 4, 8, 11.
2. fullstack-developer: S-02 as a P14 task (touches `src/main/index.ts`, outside 13b Owns).
3. docs-manager: ADR-007 records that 2026-11-13 "hardened runtime, only `allow-jit`" (`security-auditor-261113-p01-trust-boundary.md:101-104`) is superseded by D2 and this report.
4. tester: tests named above. code-reviewer: Risk line can drop to Medium once S-01 is in the plan and its check is green.

## Questions for the owner
- **Q-A — Keep D2 (hardened runtime off) or try option B (on + `allow-jit` + `disable-library-validation`) first?**
  Khuyến nghị: keep D2 for 13b as approved; after AC-035 passes, spend ≤ 30 min trying B on a copy. If BETO starts, previews and exports, switch to B (blocks DYLD and debugger attach at no cost).
  Hệ quả nếu chọn sai: B first and it fails ⇒ half a day lost on launch errors; D2 forever ⇒ owner-level malware can borrow BETO's folder grants with one env var (Low on a single-user Mac).
  Độ tin cậy: medium (B is untested; the security comparison is high).
- **Q-B — Install target: `/Applications` with a temporary App Management grant, or `~/Applications`?**
  Khuyến nghị: `~/Applications/BETO.app` if `/Applications` is refused; never leave Terminal's App Management grant on.
  Hệ quả nếu chọn sai: a standing grant lets any npm postinstall rewrite every app in `/Applications`; `~/Applications` only changes where Launchpad/Spotlight find BETO.
  Độ tin cậy: medium (whether macOS 15 blocks the write for an ad-hoc app is not measured).
- **Q-C — If you adopt the self-signed cert, accept "Allow" prompts on each build instead of "Always Allow"?**
  Khuyến nghị: "Always Allow" for `/usr/bin/codesign` is acceptable for one owner; pin the leaf hash in `verify:dist` (S-07) either way.
  Hệ quả nếu chọn sai: "Always Allow" ⇒ owner-level malware can sign look-alike builds that pass `verify:dist`; "Allow" ⇒ one keychain prompt per signed file during a build (many prompts).
  Độ tin cậy: medium.

## Re-check (2026-12-08)
- Scope: T-069, plan review only. Read: `reports/planner-261208-p13b-security-amend.md`, `phase-13-packaging-signing-notarize-update.md`, `phase-13b-adhoc-signed-app-build-verify-install.md` (103 lines), `phase-13c-optional-self-signed-cert-and-hardened-runtime-trial.md`, `phase-14-i18n-ux-polish-usability-perf.md` step 8, `plan.md` rows 29-33, 53-55. Re-read `spike/sign/node_modules/app-builder-lib/out/mac/MacTargetHelper.js:143-177`, `src/main/index.ts:1-33`. No code, no build, no scanner run (plan text only).
- Verdict: **0 Critical, 0 High** ⇒ 13b may start. Agent scale: MERGE_WITH_FOLLOWUP (1 Medium in P14, 6 Low). Owner decisions Q-A/Q-B/Q-C are reflected as given.

### Closure per finding
| Finding | Closed by | Status |
|---|---|---|
| S-01 High | yml `entitlements` + `entitlementsInherit` → `build/entitlements.empty.plist` (13b:59-61, D9 phase-13:38). Source confirms both keys win over template: app path → `customSignOptions.entitlements`, nested → `entitlementsInherit` (`MacTargetHelper.js:146-165`); only `Library/LoginItems` uses `entitlementsLoginHelper` (BETO has none). Check `[entitlements]` over every file with Mach-O magic, `checked n ≥ 23`, 0 keys without `runtime`, allowlist of 2 with it (13b:33); 3 tests (13b:26); step 7 Helper (Renderer) spot check (13b:69); AC-035 requires `[entitlements] exit 0` on `dist/` and `$DEST` (phase-13:45). `build/` does not exist yet, so no stale `entitlements.mac.plist`. | Closed. Hardening R-05. |
| S-02 Medium | P14 step 8: pure `blockedStartupSwitches`, called before `app.setName`, `app.exit(1)`, 2 unit tests, `lsof`/`pgrep` on 13b build. | Closed for the 5 named switches. New R-01 (denylist misses launcher switches). |
| S-03 Medium | `EPERM`/`EACCES` ⇒ exit 3, staging removed, hint `~/Applications` (13b:77); test (13b:74); step 9 fallback + "no App Management for any terminal" recorded in report (13b:78, 90). Matches Q-B. | Closed. Test covers EPERM on `copy` only; add EPERM on `renameSync(dest, backup)` (App Management blocks modifying the existing bundle, not creating a new one; not measured). |
| S-04 Medium | `copy(src, dest+'.installing')` → `renameSync(dest, backup)` → `renameSync(staging, dest)` (13b:77); stale-file test (13b:72). With the fake `fs.cpSync`, the test now fails if code copies into `dest`, so it can catch the bug. | Closed except R-02 (leftover staging). |
| S-05 Low | D7 (phase-13:36); sentinel exactly once, length ≥ 8, positions 0-5, 7 by index (13b:35); 5 fuse tests + `info-plist` `ElectronAsarIntegrity` + `asar-layout` (13b:25, 34). | Closed. Hardening R-06. |
| S-06 Low | `isSafeVersion`, argv + `shell:false` (13b:38); `readBundleVersion` null ⇒ exit 2; backup path must stay in `backupDir` (13b:77); 2 tests. | Closed. |
| S-07 Low | `BETO_SIGN_IDENTITY` = 40 hex only (D6, 13b:30, 38); `codesign-leaf-pin` `-R='=certificate leaf = H"<sha1>"'` + test (13b:27, 31); install pins leaf (13b:77); runbook: trust Code Signing only, no `security export`, no `.p12`, no key printing (13c:25); Q-C "Always Allow" tied to the pin, residual stated honestly (13c:38). | Closed. Hardening R-07. |
| S-08 Low | `verifySource` before copy on install and rollback (13b:73, 77); `[install-verify] exit 0` expected at steps 9, 10 install and 10 rollback (13b:78-79). | Closed. Hardening R-04. |
| S-00 / Q-A | 13c steps 2-3: separate output `dist/option-b`, not installed, ≤ 30 min, allowlist `allow-jit` + `disable-library-validation`, `runtime` flag required, else stay on D2. | Closed. Planner Q2: `hardenedRuntime` is on for any value `!== false` (`MacTargetHelper.js:177`), so `-c.mac.hardenedRuntime=true` turns it on whether it parses as string or boolean. |

### New or residual items
#### R-01 [Medium] P14 step 8 denylist misses the launcher/prefix switches
- Scenario: owner-level malware runs `open -a "$DEST" --args --renderer-cmd-prefix=/tmp/x.sh` (or `--utility-cmd-prefix`, `--gpu-launcher`). Chromium wraps each child launch with that command. The command runs as a child of BETO, so macOS treats BETO as its responsible process and BETO's TCC grants apply. No dylib needed. Same class as S-02.
- Evidence: P14 step 8 (`phase-14-…:32`) lists only `remote-debugging-port`, `remote-debugging-pipe`, `no-sandbox`, `disable-web-security`, `js-flags`. All three switch names are present in the local `Electron Framework` 45.3.0 binary (`rg -a -c`: 1 hit each). Whether macOS builds honour them was not measured.
- Remediation: use an allowlist instead of a denylist. When packaged, any `process.argv.slice(1)` entry starting with `-` (Chromium also accepts single-dash switches), except `-psn_*`, ⇒ exit. Keep the 5-switch test. Add `test_startupSwitchGuard_packaged_with_unknown_switch_returns_it` and `test_startupSwitchGuard_packaged_single_dash_switch_is_blocked`. Add one smoke run: `open -a "$DEST" --args --renderer-cmd-prefix=/usr/bin/true`, then expect `pgrep -x BETO` exit 1 after 5 s.
- Confidence: medium (denylist gap is high; honouring of prefix switches on macOS not verified).

#### R-02 [Low] Leftover staging brings back the S-04 merge
- `dest + '.installing'` is not required to be absent before `ditto`. A run killed mid-copy (SIGKILL, power loss) leaves it behind, and the next run's `ditto` merges into it, so stale files survive again. Errors are cleaned up only on the caught path (13b:77).
- Fix: before `copy`, `rmSync(staging, {recursive:true, force:true})`. If `renameSync(staging, dest)` fails after `dest` was moved, rename the backup back to `dest`.
- Test: `test_installLocalApp_leftover_staging_is_removed_before_copy`.

#### R-03 [Low] `dest` from argv is not checked to be a BETO bundle before it is moved
- A typo such as `install-local-app.mjs dist/mac-arm64/BETO.app ~/Applications` targets an existing non-BETO directory. The plan does not say what "version cũ" is when `dest` has no Info.plist. If the code falls back to anything, `~/Applications` is renamed into `dist/app-backup/`. This is an owner footgun, not an attacker path.
- Fix: require `basename(dest) === 'BETO.app'`. If `dest` exists, its Info.plist must have `CFBundleIdentifier` = `vn.beto.editor` and a safe version; otherwise exit 2 and change nothing.
- Test: `test_installLocalApp_dest_not_beto_bundle_exits_2_and_changes_nothing`.

#### R-04 [Low] Verify-then-copy gap
- `verifySource(src)` runs before `ditto`, so what gets installed is not what was verified (TOCTOU, plus copy faults).
- Fix: run the same verify on the staging copy before the renames. This keeps exit codes and tests unchanged; only the argument changes.

#### R-05 [Low] `[entitlements]` can fail open
- `codesign -d --entitlements - --xml` on an unsigned file prints nothing to stdout and exits ≠ 0. That output looks the same as "0 keys".
- Fix: treat a non-zero exit as a violation. Walk files with `lstat` (do not follow the framework `Versions/Current` symlinks; following them double-counts toward `n ≥ 23`). Accept magic `cafebabf` as well.
- Tests: `test_verifyDist_entitlements_codesign_error_is_a_violation`, and a runtime-mode fixture equal to electron-builder's 3-key template (`test_verifyDist_runtime_flag_with_builder_template_is_a_violation`) so the original S-01 scenario is itself the regression test.
- Mostly covered already by `codesign-verify --deep` and `nested-macho`, hence Low.

#### R-06 [Low] Fuse wire version byte not asserted
- The parser should require version = 1 before reading positions by index. Add `test_verifyDist_fuse_wire_version_not_1_is_a_violation`.

#### R-07 [Low] Leaf pin value comes from the keychain it defends
- 13c:25 derives `H` by name from `security find-identity` on each use. Record `H` once in the runbook/phase report at cert creation and build with that recorded value.
- A second cert with the same name yields 2 lines and fails the 40-hex check. That part fails closed already.

#### Info
- 13c:26 `npx electron-builder` bypasses `run-electron-builder.mjs`. The args are fixed, so this is acceptable. Prefer `npx --no-install`.

### Planner Q3 (guard runs after Chromium parsed switches)
- Accept, with two conditions written into P14 step 8. (1) The guard is synchronous at module top level, before `app.whenReady()` or any `await`. The current `src/main/index.ts:14` `app.setName` position satisfies this; the hoisted imports at lines 1-12 have no visible launch side effects. (2) Use `app.exit(1)`, not `app.quit()`, which `before-quit` can veto.
- Reason: Electron runs the main script during browser start-up, before the DevTools HTTP handler is started and before any child process launches. Before the run loop exists, `app.exit` calls `exit(code)` directly. So the port should never listen. Source of this: Electron source as recalled, not read in this session (only the binary is local), so confidence is medium.
- Even if a sub-second window exists, there is no webContents and no preload, so no IPC target. Main-process Node is reachable only via `--inspect`, which is fused off.
- The 5 s `lsof` check proves the end state only. That is enough; no polling needed.

### Questions
- **Q-D: Should R-02, R-03 and R-05 be folded into 13b steps 2, 3 and 8 now, or after AC-035?**
  Khuyến nghị: now. They add 4 test names and ~10 lines of code to files 13b already creates, with no new file.
  Hệ quả nếu chọn sai: deferring them means a crashed install or a typo'd `dest` can leave a merged or misplaced bundle that `verify:dist "$DEST"` would then flag late; doing them now costs ~30 min.
  Độ tin cậy: high.
- **Q-E: Should P14 step 8 use an argv allowlist (block every `-` switch when packaged) instead of the 5-switch denylist?**
  Khuyến nghị: allowlist. The packaged BETO gets files through `open-file`, not argv, so it needs no switches.
  Hệ quả nếu chọn sai: denylist ⇒ `--renderer-cmd-prefix`-class launches stay open if macOS honours them. Allowlist ⇒ Cocoa debug args such as `-AppleLanguages` stop working on the packaged app (dev builds unaffected).
  Độ tin cậy: medium (macOS honouring of prefix switches not measured).
