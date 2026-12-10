## Summary
- Report: /Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/reports/fullstack-developer-261208-t072-phase-13b.md
- Phase: phase-13b-adhoc-signed-app-build-verify-install · Plan: plans/20261111-2311-video-editor-mvp · Status: partial (everything automatable is done and green; GUI-only parts of steps 9-10 not run, see gaps)
- Tasks: step 1 done · 2-3 done · 4 done · 5 done · 6 done · 7 done · 8 done · 9 partial (install, verify, launch, logs done; Gatekeeper dialog and About screen not visible to me) · 10 partial (0.1.1 build, install, backup, log, rollback done; project `ac042` / recent-projects / settings sha not run) · 11 done
- Files changed (all within OWNED: yes): `package.json` (scripts `dist`, `dist:unlocked`, `verify:dist`; `electron-builder` 26.18.0 added; `electron` 45.3.0 moved to devDependencies), `package-lock.json`, new `electron-builder.yml`, `build/entitlements.empty.plist`, `scripts/release/`: `run-electron-builder.mjs` (+test), `verify-dist.mjs` + `verify-dist-rules.mjs` + `verify-dist-checks.mjs` (+ `verify-dist.test.mjs`, `verify-dist-rules.test.mjs`), `install-local-app.mjs` (+test), `after-pack-remove-default-app.mjs` (+test). All files < 200 lines. No git/`.claude/`/`src/**` change.
- Typecheck: `npm run typecheck` exit 0 · Tests: `npm run test:unit` exit 0 (219 files, 1831 passed, 0 failed); `npm run test:scripts` exit 0 (187 passed, 0 failed; the 6 new files add 56 tests) · Lint: `npm run lint` exit 0 · `npm run gate:release` exit 0 (run last, via the out/ lock; "no test hooks in out") · Not run: Playwright e2e (not in step 11)
- RED evidence: each of the 5 new test files was run before its module existed: `ERR_MODULE_NOT_FOUND` for `verify-dist-rules.mjs`, `verify-dist.mjs`, `run-electron-builder.mjs`, `install-local-app.mjs`, `after-pack-remove-default-app.mjs` → all pass after. Logs in scratch `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/a35a284b-90fc-4f6b-9017-f8601f1bc72c/scratchpad/t072/red{1,2,3}.log`.
- Contract: env `BETO_SIGN_IDENTITY` (empty or 40 hex) and `BETO_BUILD_VERSION` (`x.y.z[-tag]`) → `run-electron-builder.mjs`; `verify:dist` output lines `[<check>] exit <n>`; `install-local-app.mjs` exit codes 0/1/2/3. Exported: `isSafeVersion`, `isSha1Identity`, `electronBuilderArgs`, `readBundleVersion`, `installApp`, `verifyDist`, `checkEntitlements`, `evaluateFuses`.
- Rulings: see below (4)
- Needs outside OWNED: none
- Unblocks: 13c (cert + option B), P14 step 8 (can measure the launcher switches on the built app)
- Deferred / known gaps: see below

## Results by acceptance (all commands run in this session)
| Check | Command | Result |
|---|---|---|
| Step 1 | `npm install --cache <scratch>/npm-cache --save-dev --save-exact electron-builder@26.18.0 electron@45.3.0`; `npm ls electron electron-builder` | install exit 0, ls exit 0 (`electron-builder@26.18.0`, `electron@45.3.0`); `dependencies.electron` = `undefined` |
| Step 6 | `npm run dist` | exit 0; log `signing ... identityName=- identityHash=none`; `dist/mac-arm64/BETO.app` = **286M** (`du -sh`, OQ-014) |
| Step 7 | `npm run verify:dist -- dist/mac-arm64/BETO.app` | exit 0; 12 lines `exit 0` + `[codesign-leaf-pin] skip`; `[entitlements] checked 23`; nested-macho 9 files (7 dylibs) |
| Step 7 tamper | copy of the app with 1 byte appended to `licenses/ffmpeg/SOURCE.md` | exit 1, `[codesign-verify] exit 1` (copy lives in scratch) |
| asar has `ajv` | `npx --no-install asar list .../app.asar` piped to `rg -c "node_modules/ajv/"` | 403 |
| Helper (Renderer) entitlements | `codesign -d --entitlements - --xml` | `<dict></dict>` (empty), exit 0 |
| Step 9 install | `node scripts/release/install-local-app.mjs dist/mac-arm64/BETO.app` | exit 0, `[install-verify] exit 0` x2, `[install] 0.1.0 -> /Applications/BETO.app; backup none`. **DEST = `/Applications/BETO.app`** (no refusal, no `~/Applications` fallback needed) |
| Step 9 verify DEST | `npm run verify:dist -- /Applications/BETO.app` | exit 0, 12 x `exit 0` (also re-run after the drill, exit 0) |
| Step 9 launch | `open /Applications/BETO.app` | process up after 8 s (BETO, GPU, network, renderer helpers); `main.log`: `BETO starting {"version":"0.1.0","packaged":true}`; `rg -c "renderer failed to load\|app protocol read failed"` prints nothing (exit 1) |
| Step 10 update | `BETO_BUILD_VERSION=0.1.1 npm run dist` exit 0 → `verify:dist` exit 0 (12 x `exit 0`) → install over DEST | exit 0, `[install-verify] exit 0`, backup `dist/app-backup/BETO-0.1.0.app` (Info.plist 0.1.0) ; log `"version":"0.1.1","packaged":true` |
| Step 10 rollback | `install-local-app.mjs dist/app-backup/BETO-0.1.0.app /Applications/BETO.app` | exit 0, `[install-verify] exit 0`; 0.1.1 moved to `dist/app-backup/BETO-0.1.1.app`; log `"version":"0.1.0","packaged":true`. **Machine ends at 0.1.0** (DEST Info.plist 0.1.0, BETO not running) |
| Step 11 | lint / typecheck / test:unit / test:scripts / gate:release | all exit 0 (see Summary) |

- App Management: I granted it to no terminal and was never asked for it; the install into `/Applications` (replace and move of an existing BETO.app) ran from the terminal without a prompt. I cannot read `TCC.db` here, so "not enabled" is by action, not by inspection. Owner: System Settings > Privacy & Security > App Management should list no terminal.
- Quit between runs used `osascript -e 'tell application id "vn.beto.editor" to quit'` (no kill). No prompt appeared. No pid in the protected list was touched.

## Rulings
- Ruling: `codesign` requirement argv is `-R=certificate leaf = H"<hash>"` (one `=`), not the plan's `-R==certificate...` · because measured on an ad-hoc scratch binary: `-R==identifier "e"` gives `Requirement syntax error: unexpected token: =` (exit 1), `-R=identifier "e"` parses (exit 3 = requirement not met) · cost if wrong: leaf pin (13c, `BETO_SIGN_IDENTITY` set) would reject every build; ad-hoc path unaffected. Test `test_verifyDist_leaf_pin_requirement_uses_identity_hash` pins this form. Never run against a real cert (none created).
- Ruling: added `scripts/release/after-pack-remove-default-app.mjs` (+test) and `afterPack:` in `electron-builder.yml` · because with `electronDist` set, electron-builder keeps Electron's `default_app.asar` (`app-builder-lib/out/electron/ElectronFramework.js:234-241`, cleanup only after a download), so the plan's own `[asar-layout]` check failed on the first real build (`Resources/default_app.asar exists`); the hook runs before fuses and signing (`platformPackager.js:247-262`) · cost if wrong: one extra file in OWNED; remove the `afterPack` line and relax `asar-layout` to go back.
- Ruling: `verify-dist` split into `verify-dist.mjs` (CLI), `verify-dist-checks.mjs` (fs/codesign), `verify-dist-rules.mjs` (pure) with 2 test files · because one file would exceed 200 lines · cost if wrong: none; `verify-dist.mjs` re-exports the rest.
- Ruling: `install-local-app` also requires the source's `CFBundleIdentifier` = `vn.beto.editor` (exit 2) and removes the same-version backup before renaming over it · because a wrong source folder should never replace the app, and `renameSync` onto an existing directory fails · cost if wrong: a failed backup rename after the old same-version backup was deleted loses that older backup only.
- Also: npm cache `~/.npm` has root-owned files (EACCES on first `npm install`); used `--cache <scratch>/npm-cache` for that one command, no sudo, no config change.

## Deferred / known gaps
- Not run (needs GUI, I cannot see or click): Gatekeeper dialog absence (only inferred: app launched and showed renderer process with no `com.apple.quarantine`; `com.apple.provenance` xattr is present and harmless), About screen content (0.1.0, FFmpeg 9.0.2, licence table), AC-042 project `ac042` (create in 0.1.0, save `~/Movies/ac042.beto.json`, `recent-projects.json` count, project opens after update and after rollback), `settings.json` sha256 before/after (file did not exist: no settings saved yet; userData `Cache`, `Local State` etc. untouched by scripts). Owner steps: open BETO 0.1.0 at `/Applications/BETO.app`, check About, create and save `ac042`; then rerun the AC-042 drill (`BETO_BUILD_VERSION=0.1.1 npm run dist`, `verify:dist`, install with DEST, rollback) and check the project list.
- `dist/mac-arm64/BETO.app` currently holds the 0.1.1 build; `dist/app-backup/` holds `BETO-0.1.0.app` and `BETO-0.1.1.app`. `npm run dist` rebuilds the folder.
- `npm install` reported 21 vulnerabilities (19 moderate, 1 high, 1 critical) in the dependency tree after adding electron-builder; not investigated (devDependency tooling, no runtime path). Needs `npm audit` review.
- `codesign --verify` failure output on a tampered bundle is verbose (`--verbose=2` lines on stderr); detail only, exit code correct.
- `[codesign-leaf-pin]` and `BETO_SIGN_IDENTITY` paths are unit-tested only; no certificate exists (13c).
- S-02/R-01 (launcher switches) belongs to P14 step 8; not touched.

## Questions
- **Q1: Should the project `ac042` / About checks of AC-042 and AC-035 be signed off by the owner by hand, or driven by an e2e against the packaged app?**
  Khuyến nghị: owner checks by hand (5 minutes, steps above); Playwright cannot attach because the fuse `enableNodeCliInspectArguments` is off, and UI scripting would need Accessibility for a terminal, which the rules forbid.
  Hệ quả nếu chọn sai: if skipped, the userData continuity claim of AC-042 stays unproven.
  Độ tin cậy: high.
- **Q2: Accept the `afterPack` hook (ruling 2) as part of 13b?**
  Khuyến nghị: accept; without it `verify:dist` can never pass on a real build.
  Hệ quả nếu chọn sai: if rejected, `asar-layout` must stop flagging `default_app.asar`, which weakens S-05 coverage slightly (fuse `onlyLoadAppFromAsar` still blocks loading it).
  Độ tin cậy: high.
- **Q3: Review `npm audit` (1 critical, 1 high) before 13c?**
  Khuyến nghị: yes, run `npm audit` and see whether they come from electron-builder's tree; build-time only.
  Hệ quả nếu chọn sai: a vulnerable build-time dependency could run during `npm run dist` on the owner machine.
  Độ tin cậy: medium (not inspected).
