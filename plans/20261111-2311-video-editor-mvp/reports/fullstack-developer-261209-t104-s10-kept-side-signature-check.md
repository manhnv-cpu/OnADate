## Summary
- Report: /Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/reports/fullstack-developer-261209-t104-s10-kept-side-signature-check.md
- Phase: T-104 (S-10 fix) · Plan: plans/20261111-2311-video-editor-mvp · Status: completed
- Tasks: T-104: done
- Files changed (all within OWNED: yes):
  - scripts/release/install-local-app.mjs (142 -> 144 lines; new `intact` dep, `sameBuild` uses it, header comment, real `intact` in `realDeps`)
  - scripts/release/install-local-app-identity.test.mjs (119 -> 135 lines; S-09 test adjusted + new S-10 test)
  - scripts/release/install-local-app-test-helpers.mjs (`deps()` default `intact: () => true`)
  - install-local-app.test.mjs and install-local-app-recovery.test.mjs: not changed (they have no cdhash dep, so `sameBuild` was already false there; no verify-count assertion exists in any test file, nothing to update).
- Typecheck: n/a (plain .mjs) · `node --check scripts/release/install-local-app.mjs` exit 0 · Tests: `npm run test:scripts` exit 0, 277 tests, 277 pass, 0 fail, 0 skipped · Lint: `npm run lint` (eslint .) exit 0 · Not run: installer against /Applications or dist/app-backup (forbidden); electron (forbidden).
- RED evidence: `node --test scripts/release/install-local-app-identity.test.mjs` on the unchanged real code, exit 1, 2 failures (output in scratchpad .../t104/red.txt):
  - `test_installLocalApp_kept_side_intact_but_failing_new_policy_is_deleted_when_cdhash_matches`: `replacedCopies` actual `[ '.../BETO-0.1.0-replaced-20261209T140123Z.app' ]`, expected `[]`.
  - `test_installLocalApp_identical_cdhash_but_kept_side_not_intact_keeps_the_old_copy` (S-09 test, now driven by `intact`): fails because the old code ignores `intact` and verifies with `verifySource`.
  - After the change: same file 12/12 pass (green-identity.txt).
- Contract: `installApp(args, deps)` gains optional dep `intact(appPath) -> boolean` (default `() => false` = keep the build). `realDeps.intact` = `/usr/bin/codesign --verify --deep --strict <app>` via spawnSync, args array, `shell:false`; status 0 -> true, any other status or spawn error (status null) -> false. `sameBuild(x,y)` = `cdhash(x) !== null && cdhash(x) === cdhash(y) && intact(y)`; a throw from either dep -> false.
- Rulings:
  - Default `intact = () => false` (not true) · because the spec says unknown -> keep the build; a caller that omits the dep (the recovery/other test files) keeps the old copy, same as before · cost if wrong: an extra `-replaced-` copy, no data loss.
  - Removed nothing from S-09 coverage: the old "verify no / cannot run" test was renamed `..._kept_side_not_intact_keeps_the_old_copy` and now throws/returns false from `intact` · because `verifySource` no longer participates · cost if wrong: none.
  - `realDeps.intact` is not unit-tested through the module (realDeps is not exported; YAGNI to export it). Checked by hand instead: the same call returned `false` for an unsigned scratch bundle, `false` for a missing path, `true` for `/Applications/BETO.app` (read-only codesign, nothing modified) · cost if wrong: a codesign flag typo would show as "always keeps"; safe direction.
- Needs outside OWNED: none (docs are S-11, for docs-manager).
- Unblocks: S-11 docs rewrite (docs/DEVELOPMENT_GUIDELINES.md ~:57-59).
- Deferred / known gaps: none.

## Exact new behaviour (for docs-manager, S-11)
Full `verifySource` = verify:dist policy (`[install-verify] exit N` line each call). Calls per flow:
- Successful install or rollback (upgrade, same-version rollback, fresh install): exactly 3 full verifications, in order: source (`:63`), staging copy, new dest after the final rename. Not 4.
- Source fails policy: 1 call, exit 1 "failed verification (nothing changed)". Staging fails: 2 calls, exit 1, nothing changed. New dest fails: 3 calls, renames undone, exit 1 (or 3 on EPERM).
- Replaced-build cleanup (after success) makes 0 full verifications. It runs `codesign --verify --deep --strict` on the copy that stays (dest on same-version rollback, the `BETO-<v>.app` backup slot on an upgrade) plus two `codesign -dvvv` CDHash reads. Delete the replaced copy only if both CDHashes are known and equal and the codesign verify exits 0; otherwise keep it as `<backupDir>/BETO-<version>-replaced-<UTC>.app` and add `replaced build kept at ...` to the message (exit 0).
- Can an `[install-verify] exit 1` line appear inside a successful install? No. In a successful install all 3 full verifications return exit 0, so every printed line is `exit 0`. An `exit 1` line appears only when src/staging/dest verification fails, and then the run is a refusal/failure (code 1 or 3), never code 0. This removes the S-10 symptom.
- Older backups that fail newer verify:dist rules (e.g. pre-T-076 `electron.icns`): a rollback from them is still refused at `:63` (kept by spec; use `ditto` by hand), but as the replaced side they are now deleted when the CDHash matches and the signature is intact, so no redundant `-replaced-` copy.

## Unresolved questions
1. Should `realDeps.intact` be exported/covered by a unit test that runs the real codesign on a scratch bundle?
   - Khuyến nghị: no for now; the pure logic is covered with fakes and the real call was checked by hand on 3 inputs. Revisit if realDeps grows.
   - Hệ quả nếu chọn sai: a regression in the codesign args would go unnoticed until an install keeps an extra `-replaced-` copy (harmless).
   - Độ tin cậy: medium-high.
2. Is keeping `:63` strict (an old pre-rule backup cannot be rolled back to via the script) acceptable to the owner?
   - Khuyến nghị: yes, as the audit says; document the `ditto` fallback in S-11.
   - Hệ quả nếu chọn sai: the owner cannot one-command rollback to an older build after a rule change; workaround exists.
   - Độ tin cậy: medium.

## Fix round 2 (S-12, I-12)

## Summary
- Report: /Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/reports/fullstack-developer-261209-t104-s10-kept-side-signature-check.md (this section)
- Phase: T-104 fix round 2 · Plan: plans/20261111-2311-video-editor-mvp · Status: completed
- Tasks: S-12: done · I-12: done
- Files changed (all within OWNED: yes):
  - scripts/release/install-local-app.mjs (144 -> 148 lines): exports `INTACT_ARGS = ['--verify', '--deep', '--strict']` and `intactFromStatus = (s) => s === 0`; `realDeps` is now exported with an injectable third parameter `run` (default = the same `spawnSync(cmd, args, { encoding: 'utf8', shell: false })`); `realDeps.intact` = `intactFromStatus(run(sysTool('codesign'), [...INTACT_ARGS, app]).status)`. Runtime behaviour unchanged.
  - scripts/release/install-local-app-identity.test.mjs (131 -> 149 lines): 2 new tests, import line extended.
  - install-local-app-test-helpers.mjs: not changed (the helper default `intact: () => true` stays; the I-12 test overrides it with `intact: undefined`).
- Typecheck: n/a (plain .mjs) · `node --check scripts/release/install-local-app.mjs` exit 0 · Tests: `npm run test:scripts` exit 0, 279 tests, 279 pass, 0 fail, 0 skipped (was 277) · Lint: `npm run lint` (eslint .) exit 0 · Not run: real codesign on bundles (not needed, argv and status are asserted through the scripted `run`), installer against /Applications or dist/** (forbidden).
- RED evidence: `node --test scripts/release/install-local-app-identity.test.mjs` before touching the installer, exit 1: `SyntaxError: The requested module './install-local-app.mjs' does not provide an export named 'INTACT_ARGS'` (feature missing; output in scratchpad/red-r2.txt). After the change: same file 14/14 pass, exit 0 (scratchpad/green-r2.txt). The I-12 test passes on the unchanged default by design (it pins existing behaviour); its RED is mutant M3 below.
- Contract: new exports of `scripts/release/install-local-app.mjs`: `INTACT_ARGS`, `intactFromStatus(status) -> boolean`, `realDeps(env, out, run?)`. `installApp` signature unchanged.
- Rulings:
  - Exported `realDeps` with an optional `run` instead of a separate `makeIntact(run)` factory · because the spec asks to exercise `realDeps.intact` itself, and this keeps the tested code path identical to the shipped one (M5b/M4b below, inline edits of `realDeps.intact`, are killed too) · cost if wrong: one more export of an internal; no behaviour change.
  - I-12 test builds its deps as `{ ...deps(), intact: undefined }` · because an explicit `undefined` triggers the parameter default, and omitting the key from the shared helper would have required changing the helper · cost if wrong: none.
- Needs outside OWNED: none.
- Unblocks: nothing new (S-11 docs unchanged; docs say `codesign --verify --deep --strict`, still true).
- Deferred / known gaps: none.

### New tests
- `test_installLocalApp_intact_dep_runs_codesign_verify_deep_strict_and_only_status_0_is_intact`: asserts `INTACT_ARGS` deep-equals `['--verify','--deep','--strict']`; `intactFromStatus` true for 0, false for 1, 3, null, undefined; `realDeps({}, noop, scriptedRun).intact('/x/BETO.app')` for statuses 0/1/3/null gives true/false/false/false and the recorded call is exactly `/usr/bin/codesign` with `['--verify','--deep','--strict','/x/BETO.app']`.
- `test_installLocalApp_without_intact_dep_keeps_the_replaced_build`: rollback with equal CDHashes ('build A' both), `intact` omitted -> code 0, exactly one `-replaced-` copy holding 'build A', message contains `replaced build kept at`.

### Mutants on scratch copies
Scratch: `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/a35a284b-90fc-4f6b-9017-f8601f1bc72c/scratchpad/t104r2/<M>/` (a copy of `scripts/`, real files never edited; outputs `<M>.out` next to it). Command per mutant, from inside the copy: `node --test scripts/release/install-local-app-identity.test.mjs`.

| Mutant (sed on the scratch copy of install-local-app.mjs) | Exit | Result | Killed by |
|---|---|---|---|
| M0 unmutated | 0 | 14 pass, 0 fail | n/a |
| M3 `intact = () => true` default (line 57) | 1 | 13 pass, 1 fail | `test_installLocalApp_without_intact_dep_keeps_the_replaced_build` |
| M4 `intactFromStatus = (s) => s !== 1` | 1 | 13 pass, 1 fail | `test_installLocalApp_intact_dep_..._only_status_0_is_intact` |
| M5 `INTACT_ARGS = ['--verify']` | 1 | 13 pass, 1 fail | same test (argv deep-equal) |
| M5b realDeps hard-codes `['--verify', app]` | 1 | 13 pass, 1 fail | same test (recorded argv) |
| M4b realDeps `.status !== 1` inline | 1 | 13 pass, 1 fail | same test (status null/3 -> false) |

Before this round M3, M4 and M5 survived 41/41 (audit table).

## Unresolved questions
1. Is exporting `realDeps` (with the injectable `run`) acceptable, or should the owner prefer a smaller surface?
   - Khuyến nghị: keep it; it is the only way to pin the real argv through the shipped function, and `main` still builds it the same way.
   - Hệ quả nếu chọn sai: if reverted, the S-12 argv test must target a factory instead; a few lines of rework, no runtime impact.
   - Độ tin cậy: high.
2. Should a one-time real-codesign test on a scratch bundle (tampered nested resource, `--deep --strict` exits 1) be added?
   - Khuyến nghị: no; it needs macOS codesign and signing identities, and the argv plus status rule are now pinned. The tamper behaviour was measured by the auditor (F7).
   - Hệ quả nếu chọn sai: a codesign behaviour change in a future macOS would not be caught by CI; the release drill would still show it.
   - Độ tin cậy: medium-high.
