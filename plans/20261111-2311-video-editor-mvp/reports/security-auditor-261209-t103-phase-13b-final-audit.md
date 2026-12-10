## Summary
- Scope: `src/OnADate`, working tree, files changed after the "Re-check after fix round 3" in `security-auditor-261208-t072-phase-13b-audit.md`: (1) S-09 round 4: `scripts/release/install-local-app.mjs` and its tests; (2) T-084: `src/main/security/startup-switch-guard.ts` plus `src/main/index.ts:16-26`; (3) T-098: `scripts/release/probe-startup-switches*.mjs`; (4) the artifact `dist/drill-p14/BETO-0.1.0.app`, read-only. Surface: upload/admin-like local install path, argv trust boundary, release integrity. Env: local macOS CLI plus a packaged Electron app. No prod and no network.
- Verdict: **MERGE_WITH_FOLLOWUP**. No verdict floor applies. You can run the 13b drill with `dist/drill-p14/BETO-0.1.0.app` and install it with `install-local-app.mjs`, after the 2 pre-drill notes below.
- Findings: 0 Critical, 0 High, 0 Medium, 2 Low, 6 Info.
  - Scanner: 0 findings on 11 files (`.../t103-audit/scanner.md`).
  - gitleaks: not run, because it is not installed.
  - npm audit: not run, because network use is forbidden. `package-lock.json` is modified in the tree.
- Top finding: S-10. The S-09 check runs the full `verify:dist` on the kept side, not just a signature check. In the real step 9 this prints `[install-verify] exit 1` during a successful install. The current backups also cannot be reinstalled with the script. Nothing is lost.
- Pre-drill notes:
  - (a) A BETO from `dist/drill/BETO-0.1.0.app` (CDHash `8a015c4f…`) has been running since 20:28. The installer refuses to run while it is open, so quit it first.
  - (b) Step 9 will end with exit 0 and `installed; replaced build kept at …/BETO-0.1.0-replaced-<ts>.app`. Before that, one `[install-verify] exit 1` line appears for the kept side. This is expected, see S-10.
- Not assessed:
  - `verify:switches`: no Electron was launched. A BETO process was already running, and the probe would write outside scratch (real userData, OS caches).
  - How Chromium parses unicode dashes: not measured, reasoning only.
  - `dist/app-backup/BETO-0.1.1.app` against current `verify:dist`: not run.
  - Anything under `/Applications`: only read (`plutil` / `codesign -d` / `ditto` into scratch).
- Integrity: sha256 of every file was taken before and after the audit. All three sets are identical:
  - `scripts/release/*.mjs`: 20 files, aggregate `fcc38baa70e1…fa425`.
  - `src/main/**`: 95 files, aggregate `5e005606387c…7d38`.
  - `dist/drill-p14/**`: 280 files, aggregate `2a55aedfafca…660f`.
  - Hash lists: `.../t103-audit/hash-{before,after}-{scripts,srcmain,dist}.txt`.

Scratch = `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/a35a284b-90fc-4f6b-9017-f8601f1bc72c/scratchpad/t103-audit/` (written `.../t103-audit/` below).

## Answers to the brief
### 1. S-09 fix (round 4)
- **Is the fix right?** Yes. `install-local-app.mjs:104`: `sameBuild = (x, y) => { try { const h = cdhash(x); return h !== null && h === cdhash(y) && verifySource(y); } catch { return false; } }`. It is called at `:108` only for `.old` moves, with y = the side that stays:
  - for `<backup>.old`, y is the old dest;
  - for `<dest>.old`, y is the new dest.
  - A throwing verify, a null hash or a one-sided hash all keep the build (`catch` → false).
- **Fake-dep probe** (`.../t103-audit/probe4.mjs`, output `probe4-findings.txt`), on a scratch copy of `scripts/release`:

  | Probe | Result |
  |---|---|
  | S9: dest tampered with the same hash, backup pristine | Pristine kept as `-replaced-` |
  | S9b: backup tampered | Tampered copy deleted, pristine kept |
  | S9c, S9d | Correct |
  | E5–E8, N1, N4 | Same results as round 3 |
  | V1: verify throws | Build kept |

- **Can the test fail?** Yes. Mutant: drop `&& verifySource(y)` on a scratch copy. Then `install-local-app-identity.test.mjs` gives 10 pass and 1 fail (`.../t103-audit/tests-mut1.txt`, exit 1), and probe S9 loses the pristine build. Unmutated scratch copy: 40/40 pass (`tests-orig.txt`).
- **Crash after every step** (`probe4-crash.txt`):
  - 6 flows: upgrade and same-version, each with a different, an identical, or a tampered build.
  - A hard crash (`process.exit(137)`) after each of 4 renames and 3 removes gives 27 real crash points. The other points have fewer operations.
  - Every crash point gives `LOST: none`. Every crash that leaves a `.old` makes the next run refuse.
- **Real codesign on scratch ad-hoc bundles** (`.../t103-audit/cdh4/`, output `real4-out.txt`). A and T have the same CDHash `07de702f…`; T fails verify.

  | Run | Result |
  |---|---|
  | R1 | Pristine A kept as `-replaced-` |
  | R2 | Identical copy deleted |
  | R3 (S-06) | B kept |
  | R4 | Correct |
  | R5 | Tampered slot refused at `:63`, exit 1, nothing changed |

- **Regressions on S-06/S-07/S-08/I-1/I-2:** none (E5, E6, E7, E8, N1, N4 above).

### 2. T-084 startup switch guard
- **Order of execution.**
  - `index.ts:18-26` is the first statement in the module body. It runs before `setName` (`:28`), `setPath('userData')` (`:31`) and `whenReady` (`:47`, which checks `startupRefused` at `:48`).
  - `activate` also checks `startupRefused` (`:41`).
  - Imports run before it. The bundled `out/main/index.js` in the drill asar has no top-level side effects before line 6407: an `awk` scan of column-0 statements found only declarations and `projectAjv.addKeyword`. The guard is at 6407-6412 and `setName` at 6414.
- **Fail closed.** `try { stderr.write } finally { app.exit(1) }` (`:21-25`).
- **Bypass matrix** (`.../t103-audit/guard-matrix.txt`; the real `.ts` imported read-only).
  - Blocked:
    - upper-case forms;
    - single-dash forms;
    - `=` forms;
    - a split form (`--gpu-launcher x`);
    - `--` itself and everything after it;
    - `-PSN_0_1`;
    - a bare `-`.
  - Not blocked:
    - `–– — −−`, a leading space, soft hyphen + `--`: Chromium's POSIX parser only treats ASCII `--`/`-` as a switch prefix, so these are not switches (confidence medium, not measured);
    - `-psn_0_1=--gpu-launcher=x`: this parses as the switch `psn_0_1` with an inert value;
    - plain paths.
  - Names printed to stderr are sanitised: `--log-file=/tmp/a\e[31m` prints as `--log-file`.
- **Second instance / `open --args`.**
  - There is no `requestSingleInstanceLock`, `second-instance`, `open-file` or `open-url` handler (`rg` on `src/main`, `src/preload`: 0 hits).
  - So every launch is a new process that runs the guard.
  - `open --args` against a running instance does not deliver argv to it.
  - Nothing in `src/main` reads `app.commandLine` or mutates `process.argv`.
- **Dev-only overrides stay dev-only in the bundle.** `BETO_USER_DATA_DIR`, `BETO_CACHE_DIR` (`out/main/index.js:2011`) and `ELECTRON_RENDERER_URL` (`renderer-url.ts:4`) are honoured only when not packaged.
- **Accepted residuals: still accurate.**
  - `src/main`, `src/preload` and `src/shared` have no file newer than the drill's `app.asar` (14:27).
  - The CDHash `df5780065b81e2082342c62e1d8530ae7b6bc8a8` matches.
  - So the T-096/T-097 measurements apply to this artifact unchanged.
  - Note: Cocoa `-Key value` argv (NSArgumentDomain) is another pre-JS argv effect class. It is covered by the existing "not tried: rest of the switch list" residual and needs the same local shell. This is not a new finding.

### 3. T-098 probe gate
- **What it deletes.** Only `realpathSync(mkdtempSync(<tmpRoot>/beto-switch-probe-<case>-))` (`:133,144`): a 0700 dir with a random suffix. `rmSync` does not follow symlinks.
- **Temp root.** Rejected when it does not exist or its realpath has whitespace (`:127-129`). The marker script is 0755 inside the 0700 dir (`:112`).
- **Child cleanup.**
  - SIGTERM, then SIGKILL after 3 s, direct child only (`:89-93`).
  - The child env drops `ELECTRON_*` and `DYLD_*` (`:46`).
  - `spawn` uses `shell: false`.
- **Port.**
  - `freePort` (`:51-55`) is a TOCTOU, but a race only gives a false fail: `portOpenBefore` (`:115`) makes the case inconclusive.
  - The only connections go to 127.0.0.1.
- **Output.** Case names, rc, tmp paths under `$TMPDIR` (`/var/folders/…`, no account name), and a stderr excerpt of at most 5 lines × 200 chars with control chars replaced (`cases.mjs:72-77`).
- **Tests.**
  - The probe's own tests pass 23/23 with `TMPDIR` = scratch (`.../t103-audit/probe-tests.txt`).
  - Fixtures use placeholder paths only: `/Users/u` and `/Users/me` in `tests/unit/main/startup-switch-guard.test.ts:39,66`. No personal data.
- **Not run against the app** (see Summary).

### 4. Packaged artifact (read-only)
- `codesign -dvvv`: `CDHash=df5780065b81e2082342c62e1d8530ae7b6bc8a8`, `Identifier=vn.beto.editor`, `Signature=adhoc`, `flags=0x2(adhoc)`, `TeamIdentifier=not set` (`.../t103-audit/cs-dvvv.txt`, exit 0).
- `codesign --verify --deep --strict --verbose=2`: exit 0, "valid on disk", "satisfies its Designated Requirement".
- Entitlements: an empty `<dict></dict>` (`ent.txt`).
- Quarantine: no `com.apple.quarantine` (xattr).
- Info.plist:
  - `CFBundleIdentifier` `vn.beto.editor`;
  - `CFBundleShortVersionString` and `CFBundleVersion` `0.1.0`;
  - `LSMinimumSystemVersion` 13.0;
  - `ElectronAsarIntegrity` SHA256;
  - no URL schemes, no document types.
- Fuses (`@electron/fuses read` on a scratch copy, `fuses.txt`):
  - Disabled: RunAsNode, NodeOptions env, CLI inspect, GrantFileProtocolExtraPrivileges.
  - Enabled: CookieEncryption, EmbeddedAsarIntegrity, OnlyLoadAppFromAsar.
- asar (`asar-list.txt`, 603 entries; extracted to `.../t103-audit/asar-x/`):
  - App part: `out/main`, `out/preload`, `out/renderer`, `package.json`. No source maps, no `.env`, no tests.
  - `node_modules/ajv/`: 403 entries.
  - Test hooks: `__betoTest`, `__betoMainTest`, `__TEST_HOOKS__` and `BETO_TEST_HOOKS` each have 0 hits in `out/`.
  - `Resources/` has no `app/`, no `default_app.asar`, no `app-update.yml`.
- `verify:dist` on a scratch copy: all 14 checks exit 0, leaf pin skipped, rc 0 (`verify-dist-copy.txt`). This matches the release checklist (`docs/DEVELOPMENT_GUIDELINES.md:47-52`).

### 5. First-audit questions
- **Q-G (N-01, accept the npm audit build-time advisories).** "accepted by PM" (`plans/.../progress.md:577`). There is no owner decision in `PROJECT_STATUS.md:148-162` and none in the T-072 row (`:235`). Still open for the owner.
- **Q-H (leaf-cert hash read from a committed file).** Deferred to 13c (`progress.md:611`: "leaf-pin policy Q-H | 13c"). No owner decision recorded. Not needed for ad-hoc 13b.

## Findings
### S-10 [Low] The S-09 kept-side check applies today's full `verify:dist` policy, not just a signature check
- Boundary: `install-local-app.mjs` → `rmSync(<backup>.old)` / `rename` to `-replaced-`.
- Scenario: this is the real state, rehearsed on scratch copies (`.../t103-audit/rehearsal.mjs`, output `rehearsal-out.txt`).
  - `/Applications/BETO.app` is 0.1.0, CDHash `ad3197a1…`, and `dist/app-backup/BETO-0.1.0.app` is the same build. Both were built before T-076, so they have `electron.icns`.
  - Step 9 installs the drill-p14 build. `:104` runs `verifyDist` on the kept side, and `app-icon` fails because `electron.icns` ≠ `build/icon.icns`.
  - The run prints `[install-verify] exit 1` (verify #4), then exits 0 with `replaced build kept at …-replaced-<ts>.app`.
  - End state: dest `df5780…`, slot `ad3197…`, and a second identical `ad3197…` copy.
  - A later `install dist/app-backup/BETO-0.1.0.app` is refused at `:63`, because the same `app-icon` violation fails `verify-dist-installed-copy.txt` with exit 1.
- Evidence: `:104` `… && verifySource(y)`. `verify-dist-checks.mjs:10` `REFERENCE_ICON` is the current `build/icon.icns`.
- Impact:
  - No build is lost.
  - The owner sees an `exit 1` line inside a successful install.
  - Each step-9/10 run adds one redundant `-replaced-` copy.
  - Builds made before a `verify:dist` rule change cannot be rolled back to with the script, only with `ditto` by hand.
  - My S-09 remediation asked for `verifySource`, which causes this. S-09 only needed a signature-integrity check.
- Remediation:
  - In `sameBuild`, use `/usr/bin/codesign --verify --deep --strict <y>` (exit 0) as a separate `intact(y)` dep instead of `verifySource(y)`.
  - Keep `verifySource` for src, staging and the new dest.
  - Keep `:63` refusing policy-failing sources, and document in `DEVELOPMENT_GUIDELINES.md:57` that older backups may fail newer rules.
- Verify with: `test_installLocalApp_kept_side_intact_but_failing_new_policy_is_deleted_when_cdhash_matches` in `install-local-app-identity.test.mjs`.
  - Arrange: equal fake hashes, `intact` true, `verifySource(backup)` false.
  - Act: an upgrade.
  - Assert: no `-replaced-` copy, and the `:108` S-09 test still passes with `intact` false.
- Confidence: high (measured on scratch copies of the real bundles).

### S-11 [Low] The docs describe the pre-round-3 undo behaviour
- Evidence: `docs/DEVELOPMENT_GUIDELINES.md:59` says "If the undo itself failed, … the new app stays in `<dest>.installing`". The code renames it to `<dest>.new` (`install-local-app.mjs:98`) and refuses `.new` on the next run (`:71`).
- Not documented:
  - `-replaced-` copies (`:109`);
  - the CDHash and verify rule (`:103-104`);
  - the `.new` refusal.
- Scenario: the owner follows the doc after a stuck restore and looks for `.installing`. A reader who thinks `.installing` is disposable may also delete `.new`. No code path loses data.
- Remediation: rewrite `:57-59` to describe `.new`, `-replaced-`, verify calls ×3 or ×4, and the possible kept-side `exit 1` line (S-10).
- Verify with: review only (docs).
- Confidence: high.

### Info
- I-6. Running BETO: `pgrep -x BETO` → pid 98835 = `dist/drill/BETO-0.1.0.app` (CDHash `8a015c4f…`). `install-local-app.mjs:55` refuses until it quits.
- I-7. Under a guard regression, the probe runs the app against the real userData. In the port case, a CDP listener could live on 127.0.0.1 for up to 20 s. A SIGKILL of the probe itself orphans the child. Both are documented as known limits (`DEVELOPMENT_GUIDELINES.md:55`).
- I-8. The asar ships published third-party extras: `.ts`/`.map` of ajv, ajv-formats and immer, `json-schema-traverse/spec`, `react-dom/test-utils`. They contain no app source and no secrets; hygiene only.
- I-9. Info.plist has `NSAllowsArbitraryLoads` true, the Electron default. ATS does not govern Chromium networking; the real controls are CSP and the navigation guard (`web-contents-hardening.ts:10-25`). `ElectronAsarIntegrity` still lists the removed `default_app.asar`, which is harmless.
- I-10. The `@electron/fuses` reader prints "undefined is Enabled" for fuse 8, which this reader version does not know. `verify:dist` does not assert 6 or 8 by design (`verify-dist-rules.mjs:9`).
- I-11. 3 `src/renderer` files are newer than the drill asar: the drill build lacks the latest renderer edits. There is no main, preload or shared drift.

## Threat model
| Boundary | Threats considered | Controls found (path:line) | Gaps |
|---|---|---|---|
| argv → packaged main | Chromium/Electron switches that run code or open debug ports; case, `=`, `--`, unicode, `-psn_`, second instance | `index.ts:18-26`, `startup-switch-guard.ts:8-11,14-19`, fuses (fuses.txt) | Pre-JS residuals accepted (phase-13b:92-93) |
| env/DYLD/SIGUSR1 → app | Injection through the environment | Fuses NodeOptions/inspect off; dev overrides gated (`app-paths-resolve`, `renderer-url.ts:4`) | Accepted (S-02 Q2) |
| installer argv → fs deletes | Data loss, symlinks, crashes, tampered same-hash builds | `install-local-app.mjs:55-72,77-115`; probes E/N/S9/crash | S-10 (Low) |
| probe → temp fs, children, port | Deleting outside its root, races, orphans, leaks | `probe-startup-switches.mjs:46,89-93,112,127-144` | I-7 |
| build → shipped bundle | Test hooks, source, secrets, signing, entitlements | asar list, `rg` in `out/`, `verify:dist` rc 0 | I-8 |

## Checked, no finding
- `parseCdHash` is anchored `^CDHash=` (`verify-dist-rules.mjs:73`), so it ignores `CandidateCDHash` lines.
- `realDeps` resolves tools by absolute path (`install-local-app.mjs:121-124`, `sysTool`).
- `main` validates `BETO_SIGN_IDENTITY` (`:130`).
- The `switchNames` stderr sanitiser caps names at 64 chars (`startup-switch-guard.ts:14-19`).
- The `stderrExcerpt` control-char strip in the probe (`cases.mjs:73`).
- Test hooks are compiled out (`main-test-hooks.ts:5-6`; 0 hits in the asar `out/`).
- The pre-guard bundle code has no side effects (`out/main/index.js` < 6407).

## Next steps
1. Owner: quit the BETO running from `dist/drill` (I-6), then run the drill. Expect the step-9 output from S-10: one `exit 1` verify line, then exit 0 with a `-replaced-` note.
2. fullstack-developer: S-10 (an `intact` dep in `sameBuild`, plus the test above) and S-11 (docs). Neither blocks the drill.
3. code-reviewer: re-check `install-local-app.mjs:104` after S-10. The Risk line can stay low.

## Questions
- **Q-L: Fix S-10 before the drill?**
  Khuyến nghị: no, run the drill now. The only effects are one confusing `exit 1` line and an extra backup copy. Fix it afterwards with the `intact` dep.
  Hệ quả nếu chọn sai: fixing first delays the drill by about 1 hour. Never fixing means every install over a pre-rule-change build leaves a duplicate `-replaced-` folder, and the owner may stop a good install after seeing `exit 1`.
  Độ tin cậy: high (rehearsed on scratch copies of the real `/Applications` app and backup).
- **Q-G (still open): Accept N-01 (npm audit build-time advisories) as an owner decision?** Today only the PM has accepted it.
  Khuyến nghị: accept, as recommended in the first audit. No `npm audit fix --force`.
  Hệ quả nếu chọn sai: forcing fixes downgrades electron-builder and breaks 13b. Leaving it unrecorded keeps T-072 formally open.
  Độ tin cậy: medium (the advisories were not re-run today: no network; `package-lock.json` has changed since).
- **Q-H (still open, 13c): Should the leaf-pin hash be read from a committed file?**
  Khuyến nghị: decide when 13c creates the certificate. Nothing to do for the ad-hoc 13b.
  Hệ quả nếu chọn sai: deciding now commits to a format before the cert exists. Forgetting it in 13c leaves the pin opt-in through the environment.
  Độ tin cậy: medium.

## Re-check after T-104 (S-10)
Scratch = `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/a35a284b-90fc-4f6b-9017-f8601f1bc72c/scratchpad/t104-recheck/` (written `.../t104-recheck/` below).

### Summary
- Scope: `scripts/release/install-local-app.mjs` (144 lines), `install-local-app-identity.test.mjs`, `install-local-app-test-helpers.mjs`. The files are untracked (`git status`: `?? scripts/release/`), so I compared them with the T-103 hash list. Only these 3 files changed.
- Verdict: **MERGE_WITH_FOLLOWUP**. **S-10 is closed** and S-09 still holds. No verdict floor applies.
- Findings: 0 Critical, 0 High, 0 Medium, 1 Low (S-12, new), 1 Info (I-12). S-11 (docs) looks addressed: `DEVELOPMENT_GUIDELINES.md:57-61` now covers 3 verify lines, `.new`, `-replaced-`, the codesign rule and the old-backup `ditto` fallback. I only spot-read it.
- Integrity: sha256 lists were taken before and after (`.../t104-recheck/hash-{before,after}-{scripts,dist}.txt`). `cmp` shows them identical.
  - `scripts/release/*.mjs`: 20 files, aggregate `3887ffb46cb3…d199`.
  - `dist/drill-p14/**`: 280 files, aggregate `2a55aedfafca…660f`.
  - `/Applications/BETO.app` and `dist/app-backup/BETO-0.1.0.app` both still have CDHash `ad3197a1`.
  - BETO pid 98835 is still running. It was not touched.

### Method
- Rehearsal harness: the real `main()` and `realDeps` from a scratch copy of `scripts/` plus `build/icon.icns`, run under `.../t104-recheck/repo/`. The backup dir is `.../repo/dist/app-backup`.
  - One line is patched: `isRunning: () => false`, because a real BETO is running. The patch is in `repo-patch.diff`.
  - Everything else is real: `verifyDist`, `codesign -dvvv`, `codesign --verify --deep --strict` and `ditto`.
- Bundles are `ditto` copies of the real bundles in `.../t104-recheck/tpl/`:
  - `installed` (`ad3197a1`);
  - `backup010` (`ad3197a1`);
  - `new` = drill-p14 (`df578006`).
- Same-CDHash tampered copies:
  - `installed-T` and `new-T`: 1 byte appended to `Resources/licenses/ffmpeg/SOURCE.md`. The CDHash is unchanged and `--verify --deep --strict` exits 1.
  - `installed-N2`: 1 byte appended to `Electron Framework.framework/Versions/A/Resources/resources.pak`.

### Answers to the brief
1. **S-10 closed.** Command: `.../t104-recheck/step9.sh rollback` (script exit 0). Output: `step9-out.txt`.
   - Step 9 is dest `ad3197a1`, slot `ad3197a1`, src drill-p14.
   - It prints exactly `3 [install-verify] exit 0` (awk count) and no `exit 1` line.
   - It ends with `rc=0` and an empty message.
   - End state: dest `df578006` and slot `ad3197a1`, both verify 0. There is **no `-replaced-` copy**.
   - Step 10, a rollback to the pre-icon slot, is still refused at `:63` with `rc=1` and "failed verification (nothing changed)". This is the intended behaviour and is documented at `DEVELOPMENT_GUIDELINES.md:61`.
2. **S-09 holds with real codesign on real bundles.** Command: `flow.sh` ×6. Output: `.../t104-recheck/flows-out.txt` (exit 0). Every successful run printed exactly 3 `exit 0` verify lines.

   | Flow | Result |
   |---|---|
   | F1: upgrade, kept side (old dest) tampered, same CDHash | rc 0. The pristine `ad3197a1` is kept as `-replaced-` (verify 0). The tampered copy goes to the slot (verify 1). |
   | F2: upgrade, slot tampered | rc 0. The tampered copy is deleted and the pristine copy ends in the slot. |
   | F3: identical builds | Deleted, no `-replaced-` copy. |
   | F4: rollback, dest tampered | The tampered `.old` is deleted and dest is pristine. |
   | F5: rollback from a tampered slot | Refused at `:63`, rc 1, nothing changed. |
   | F6: S-06, different build | Kept as `-replaced-`. |

3. **Crash after every step: no build lost.** Command: `node .../t104-recheck/probe5.mjs crashes`, exit 0. Output: `probe5-crash.txt`.
   - The harness is the T-103 probe with an `intact` fake (`intact = !tampered`). The diff is in the run log.
   - It covers 6 flows (upgrade and same-version, each with a different, identical or tampered build) × 4 renames and 3 removes.
   - There are 27 real crash points. All 27 give `LOST: none`.
   - All 15 crashes that leave a `.old` make the next run refuse (code 1).
   - `probe5-findings.txt`: S9, S9b, S9c, S9d, E5–E8, N1 and N4 match T-103. Every success shows `verify-calls` of 3.
4. **The helper default `intact: () => true` hides nothing.**
   - `intact` is consulted only when both CDHashes are equal (`&&` short-circuit at `:105`).
   - In the identity tests, only `:29` (rollback) and `:70` (upgrade) use equal markers with the default, and both need `true`.
   - `:108` overrides `intact` (it returns false, then throws). `:120` pins `verified == [src, staging, dest]`.
   - `install-local-app.test.mjs` and `install-local-app-recovery.test.mjs` pass no `cdhash`, so `sameBuild` is always false there.
   - Gap: no `intact=false` case for the same-version rollback (`<dest>.old`). There the kept side is the new dest, which already passed the full `verifyDist` at `:89` (including `codesign-verify --deep --strict`). The gap is redundant, not exploitable.
5. **Mutants.** Each runs on its own scratch copy (`.../t104-recheck/mut/M*/`) with `node --test scripts/release/install-local-app*.test.mjs`. Output: `mut/M*-tests.txt`. The diffs are in `mut/M*.diff`.

   | Mutant | Result |
   |---|---|
   | M0: unmutated | 41/41, rc 0 |
   | M1: drop `&& intact(y)` | **killed**, rc 1: `..._kept_side_not_intact_keeps_the_old_copy` |
   | M2: `intact(x)` | **killed**, rc 1: same test |
   | M6: back to `verifySource(y)` | **killed**, rc 1: 2 tests, including the S-10 test |
   | M7: delete `.old` whenever it is intact | **killed**, rc 1: 5 tests |
   | M3: default `intact = () => true` | **survives**, 41/41. No caller omits `intact` (`realDeps:125` passes it). Info, I-12. |
   | M4: realDeps `status !== 1` | **survives**, 41/41. Fails open only if codesign cannot start (status null) or exits with an unusual code. Folded into S-12. |
   | M5: realDeps `['--verify', app]` (no `--deep --strict`) | **survives**, 41/41, and **loses a build on real bundles**. See S-12. |

### S-12 [Low] The `realDeps.intact` codesign argv is not pinned by any test. Dropping `--deep` silently loses the pristine build again.
- Boundary: `install-local-app.mjs:125` → `:109` `remove(to)`.
- Scenario: a later edit "simplifies" `:125` to `codesign --verify <app>`, or flips the status test to `!== 1`. All 41 installer tests and `npm run test:scripts` still pass. Then a step-9-style upgrade runs over an installed app whose nested framework resource was modified, with the CDHash unchanged.
  - Measured with `installed-N2`: `codesign --verify` gives rc 0, `--verify --strict` gives rc 0, and `--verify --deep --strict` gives rc 1.
  - Baseline F7 (`flow-m5-out.txt`): the pristine `ad3197a1` is kept as `-replaced-`.
  - Mutant F7-M5 (`repoM5`): message `""`, the **pristine copy is deleted**, and only the tampered slot is left (verify 1). This is the S-09 loss again.
- Evidence: `:125` `intact: (app) => run(sysTool('codesign'), ['--verify', '--deep', '--strict', app]).status === 0`. `realDeps` is not exported. No test reads it.
  - The developer report (`fullstack-developer-261209-t104-…md`, "Rulings") says "a codesign flag typo would show as 'always keeps'; safe direction". That holds for a typo. It does not hold for dropping a flag, which fails open (measured above).
- Impact: none today. The shipped code is correct (F1, F2, F7). The risk is a regression that the tests do not detect: a lost pristine backup under a tamper scenario.
- Remediation: export the argv as a constant, for example `INTACT_ARGS = ['--verify', '--deep', '--strict']`, plus a pure `intactFromStatus = (s) => s === 0`. Then add a test like the `verify-dist-wiring.test.mjs` pattern (scripted `run`, absolute tool path).
- Verify with: `test_installLocalApp_intact_dep_runs_codesign_verify_deep_strict_and_only_status_0_is_intact` in `install-local-app-identity.test.mjs`.
  - Arrange: a scripted `run` records `(cmd, args)` and returns status 0, 1, 3 or null.
  - Act: call `intact('/x/BETO.app')`.
  - Assert: cmd is `/usr/bin/codesign`, args are `['--verify','--deep','--strict','/x/BETO.app']`, and only status 0 gives true.
- Confidence: high (the mutant was run on real bundle copies).

### Info
- I-12. Mutant M3 (default `intact = () => true`) survives. It is reachable only by a future caller that passes `cdhash` without `intact`. The current default `() => false` keeps the build (safe). A one-line test (`installApp` with `cdhash` but no `intact`, identical builds → one `-replaced-` copy) would pin it. This is optional.
- The F5 refusal message carries about 20 lines of `codesign --verbose=2` output in stderr. This is cosmetic and not new (`verify-dist.mjs` `codesign-verify` check).

### Next steps
1. fullstack-developer: S-12 (export the argv and status rule, plus 1 test), and I-12 optionally. Neither blocks the drill.
2. code-reviewer: the Risk line for `install-local-app.mjs` can stay low.

### Questions
- **Q-M: Fix S-12 before the 13b drill?**
  Khuyến nghị: no. The shipped `:125` is correct (measured in F1, F2 and F7). Add the argv test in the next touch of the installer, before 13c.
  Hệ quả nếu chọn sai: fixing now delays the drill by about 30 min for no runtime change. Never fixing means a future "simplify the codesign call" edit passes CI and can delete the only pristine copy of a build when the kept copy was tampered.
  Độ tin cậy: high (mutant M5 measured on real bundle copies).
