## Summary
- Report: /Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/reports/fullstack-developer-261209-t072-13b-fix-round-1.md
- Phase: phase-13b-adhoc-signed-app-build-verify-install (T-072 fix round 1) · Plan: plans/20261111-2311-video-editor-mvp · Status: completed
- Tasks: M1 done · M2/S-01 done · L1/S-02 done · S-03 done · L2 done · L3 done (via S-04) · L4 done · L5 done · S-04 done · S-05 done · N-01 accepted, untouched
- Files changed (all within OWNED, except the one new test file, see Ruling 1):
  - scripts/release/install-local-app.mjs (rewritten installApp + realDeps, 121 lines)
  - scripts/release/install-local-app-recovery.test.mjs (new, 147 lines, 12 tests)
  - scripts/release/verify-dist-wiring.test.mjs (new, 118 lines, 21 tests)
  - scripts/release/verify-dist.mjs, verify-dist-checks.mjs, verify-dist-rules.mjs (absolute tool paths via `sysTool`, +1 export)
  - scripts/release/verify-dist.test.mjs (1 line: `'codesign'` -> `'/usr/bin/codesign'`)
  - plans/20261111-2311-video-editor-mvp/phase-13b-adhoc-signed-app-build-verify-install.md line 27 (`-R==` -> `-R=` only)
  - all within OWNED: yes (new file names follow the `install-local-app*` / `verify-dist*` families; see Ruling 1). `git status` not run (no git allowed; OnADate is not a git repo)
- Typecheck: `npm run typecheck` exit 0 · Tests: `npm run test:scripts` exit 0, 220 tests, 220 pass, 0 fail (was 187) · Lint: `npm run lint` exit 0 · Not run: `npm run dist`, `gate:release`, `test:unit`, install against /Applications (forbidden / tester's job)
- RED evidence: new tests run before any fix (`/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/a35a284b-90fc-4f6b-9017-f8601f1bc72c/scratchpad/t072-fix1/red.txt`): 33 tests, 31 fail, 2 pass (the two pass are success-path guards). After the fix all pass.
  - Install: 10 RED for the right reason (same-version reinstall deleted `dest` and did not restore; previous backup deleted before the move; restore failure lost staging and the old app path; symlinked src not recognised as the backup; no second running-check; no post-rename verify; leftover `.old` overwritten; src == staging path).
  - Wiring tests were RED only because the tools were not yet called by absolute path (S-05). The M1 proof is the mutation table below.
- M1 mutation proof (copies in `.../scratchpad/t072-fix1/m1..m4`; originals sha256 unchanged, `sha-before.txt` vs after: identical):
  | mutant | old tests (verify-dist.test + rules) | new `verify-dist-wiring.test.mjs` |
  |---|---|---|
  | m1: drop `if (result.violations.length > 0) code = 1;` (verify-dist.mjs:58) | 32/32 pass (survives) | 19 fail, 2 pass |
  | m2: `fromRun` never reports (verify-dist.mjs:26) | not re-run (review: 9/9 survive) | 7 fail |
  | m3: `dylibs < 7` -> `< 0` (checks:54) | survives (untested before) | 1 fail |
  | m4: quarantine hit ignored | survives (untested before) | 1 fail |
- Real-bundle sanity (read-only): `node scripts/release/verify-dist.mjs dist/mac-arm64/BETO.app` exit 0, 12 checks exit 0, `checked 23`, 7 dylibs. Proves the `/usr/bin/<tool>` paths work on macOS 15.
- Contract: `installApp(params, deps)` signature unchanged; result `{ code, message, version, backup }` unchanged, but `message` may now be non-empty with `code 0` (warning when an `.old` copy could not be deleted; `main` prints it to stderr). New export `sysTool(name)` in verify-dist-rules.mjs.
- Rulings:
  1. New test file `install-local-app-recovery.test.mjs` instead of growing `install-local-app.test.mjs` (152 + ~100 lines > 200 cap) · because the 200-line rule is hard · cost if wrong: one extra file, trivially mergeable.
  2. Aside names `<dest>.old` and `<backup>.old`; a leftover one from an earlier failed run is refused with exit 1 and its path, never deleted or overwritten · because deleting an unknown leftover is exactly the data loss S-01/S-03 describe · cost if wrong: the owner must move it by hand once (message says so).
  3. Rollback is generic: every rename is recorded and undone in reverse; a failed undo keeps `<dest>.installing` (verified new app) and the message lists each `<where it is> (belongs at <where>)`, original error kept.
  4. Added a verify of `dest` after the final rename (PM: "after final rename + install-verify"); failure undoes everything, exit 1, message `installed copy failed verification`.
  5. S-04 done by `verifySource = verifyDist(app, env)` (audit's remediation, 1 line). This also gives L3 (recursive `xattr -r -l`, fail-closed via status 127) and the leaf pin when `BETO_SIGN_IDENTITY` is set. Cost: each install runs verify:dist 3 times (src, staging, dest), roughly 3x ~10 s; prints 13 lines each. A backup built before 13b (non-empty entitlements) would now be refused on rollback. Cost if wrong: revert that one line.
  6. `isRunning` now treats any pgrep status other than 1 as running (fail-closed) and is re-checked after the staging copy, before the first rename (S-04 Info).
  7. L2 uses `realpathSync.native` (real case on APFS), falling back to `path.resolve` for a missing path. The case-insensitive case itself is not tested (not portable to Linux CI); the symlinked-prefix case is.
  8. L5: `src` equal to `<dest>.installing` now exits 2 (it would have been deleted). Removed the redundant `version: null`.
  9. Test files keep the repo's `rmSync` cleanup of their own `mkdtemp` dirs under the OS temp dir (same as the existing tests); I ran no rm command myself.
- Needs outside OWNED: none
- Unblocks: 13c (leaf pin on top of a gate whose wiring is now tested); owner's manual AC-042 drill (rollback path is now reversible)
- Deferred / known gaps:
  - Leaf-pin policy (mandatory pin once 13c records the hash, R-07): 13c, as decided.
  - `realDeps` (pgrep/ditto/verifyDist wiring) has no unit test; covered by the real-bundle verify run above and by installApp tests with fakes. Not exercised: a real `install-local-app` run (forbidden here).
  - N-01 npm audit: accepted, no dependency change.
  - Plan step 3 text still shows the shell form `-R='=certificate leaf = H"<sha1>"'` (a different line, outside the allowed one-line edit); `project-manager` may align it.
  - `project-manager` still has to record step 9 (GUI part) and step 10 (AC-042 part) as partial (review recommendation 4).

## Questions
1. Should install-time verification stay at full `verify:dist` strength (Ruling 5)?
   - Khuyến nghị: yes. It is the audit's remediation and costs ~20 s more per install; the pin and fuse/entitlement checks then apply to rollback too.
   - Hệ quả nếu chọn sai: if too strict, rolling back to an older backup that predates the 13b entitlements is refused (exit 1) and the owner needs the old light check again (one line in `realDeps`).
   - Độ tin cậy: trung bình (verified on the real dist bundle only; not on a `/Applications` install or on `dist/app-backup/*`, which I did not run against).
2. Is refusing a leftover `.old` (Ruling 2) the right behaviour, versus overwriting it like the old `drop(backup)`?
   - Khuyến nghị: refuse. The leftover only exists after a failed restore, so it may be the only copy of the old app.
   - Hệ quả nếu chọn sai: one manual move before the next install; no data lost.
   - Độ tin cậy: cao.

## Fix round 2 (2026-12-09)
- Scope: re-review N1 and N2. I1 (`check-macho-bundle.mjs` otool via PATH) not touched, as instructed. PM rulings 2 and 5 kept as they were.
- N1 done. `realRun` is now exported from `scripts/release/verify-dist.mjs`. New test `test_verifyDist_wiring_real_run_of_a_tool_that_cannot_start_reports_status_127_and_a_reason` in `verify-dist-wiring.test.mjs`: `realRun('/nonexistent/beto-no-such-tool', [])` gives status 127 and non-empty stderr; a real child exiting 3 reports 3. Works on Linux CI.
  - RED before the export: the file failed to load (`does not provide an export named 'realRun'`).
  - Mutant m6 (`r.status ?? 127` changed to `?? 0`) on scratch copy `.../scratchpad/t072-fix1/m6`: this test fails (21 pass, 1 fail). sha256 of `verify-dist.mjs` and `install-local-app.mjs` identical before and after the mutant run (`sha2-before.txt`).
- N2 done. `installApp` takes an optional `remove` dep (default `drop`, used for every delete inside `installApp`). The staging delete in the catch is wrapped: after a clean undo, a throwing delete gives exit 1 and the message `install failed: <original error>. Old app is back in place, but <dest>.installing could not be deleted (<reason>); the next install removes it`. No stack trace leaves `installApp`.
  - New test `test_installLocalApp_staging_cleanup_failure_after_a_clean_undo_exits_1_and_names_the_staging_path` in `install-local-app-recovery.test.mjs`. RED before the fix: the message did not name the staging path. After: green, and the old app (marker 0.1.0) is still in `dest`.
  - Ruling: `remove` injection instead of leaving N2 untested (the re-review allowed either) · because a throwing rmSync cannot be forced portably otherwise · cost if wrong: one optional dep, default unchanged.
- Verify after both edits: `npm run test:scripts` exit 0, 222 tests, 222 pass, 0 fail · `npm run typecheck` exit 0 · `npm run lint` exit 0. Files: install-local-app.mjs 122, recovery test 156, wiring test 124, verify-dist.mjs 68 lines (all < 200).
- Still not covered: `realDeps` `isRunning` (`!== 1`) and the ditto status mapping have no unit test (not made injectable; re-review marked this optional).
- Files changed in round 2, all in OWNED: `scripts/release/verify-dist.mjs`, `scripts/release/install-local-app.mjs`, `scripts/release/verify-dist-wiring.test.mjs`, `scripts/release/install-local-app-recovery.test.mjs`.

## Fix round 3 (2026-12-09)
- Scope: security re-check S-06 [Medium], S-07, S-08 [Low], I-1, I-2. All five done (each was <= 15 lines).
- Code (`scripts/release/install-local-app.mjs`, 141 lines; `verify-dist-rules.mjs` +`parseCdHash`):
  - S-06 / S-08 rule: after the new app is in place and verified, each moved-aside `.old` build is deleted only when `cdhash(old) === cdhash(its replacement)` and both are known. Otherwise it is renamed to `<backupDir>/BETO-<version>-replaced-<UTC yyyyMMddTHHmmssZ>.app` and named in `message` (code 0). An unknown CDHash (null or a throwing dep) counts as different, so it keeps. If even that rename fails, the build stays at `.old` and the message says so.
  - New optional dep `cdhash(app)`, default `() => null`. Real one: `/usr/bin/codesign -dvvv <app>` then `parseCdHash(stderr)`. Read-only check on `dist/mac-arm64/BETO.app`: status 0, 40-hex CDHash parsed.
  - S-07: `src` inside the backup slot whose version differs from the installed one: exit 2 `does not match its version`, nothing changed (refuse, not "sameBackup = false").
  - S-08: an existing folder at `BETO-<v>.app` that is about to be replaced must be a `vn.beto.editor` bundle with a safe version, else exit 2, nothing changed.
  - I-1: any `<dest>.old`, `<dest>.new` or `<backupDir>/*.old` now refuses the run (exit 1) and is named, whatever `dest` holds.
  - I-2 (see Ruling): after a stuck restore the verified new app is renamed `<dest>.installing` -> `<dest>.new` (falls back to staying at `.installing` if that rename fails too). `.new` is refused by the next run, so it is never deleted silently.
- Tests (RED first, `.../scratchpad/t072-fix1/red3.txt`: 9 install tests failed, the rules file failed on the missing `parseCdHash` export; the two "identical build is deleted" tests passed as guards):
  - New `install-local-app-identity.test.mjs` (10 tests) with shared fixtures in `install-local-app-test-helpers.mjs` (not a test file). Includes the 3 the auditor named: `same_version_rollback_of_a_different_build_keeps_the_replaced_build`, `backup_folder_with_another_version_inside_exits_2_and_changes_nothing`, `non_bundle_at_the_backup_name_exits_2_and_is_kept`. Also: identical build deleted, unknown CDHash keeps, upgrade over different/identical same-version backup, replaced build that cannot be moved is reported, leftover `.old` without dest / for another version, kept `.new` survives the next run.
  - `verify-dist-rules.test.mjs`: `test_verifyDist_parseCdHash_reads_the_CDHash_line_of_codesign_dvvv`.
  - `install-local-app-recovery.test.mjs`: the stuck-restore test now expects `<dest>.new` (was `.installing`).
- Mutants on scratch copies (`.../scratchpad/t072-fix1/m7..m9`; sha256 of the originals identical before and after, `sha3-before.txt`):
  - m7 `sameBuild` always true: 4 tests fail (the S-06 test, the upgrade-over-different-backup test, unknown-CDHash, replaced-build-cannot-be-moved).
  - m8 S-07 guard removed: 1 fails (`backup_folder_with_another_version...`).
  - m9 S-08 bundle check removed: 1 fails (`non_bundle_at_the_backup_name...`).
- Verify: `npm run test:scripts` exit 0, 233 tests, 233 pass, 0 fail · `npm run typecheck` exit 0 · `npm run lint` exit 0. All files < 200 lines.
- Rulings:
  1. S-07 refuses with exit 2, as decided by PM.
  2. A moved-aside build is "the same" only on equal, known CDHashes; unknown means keep · cost if wrong: an extra `-replaced-` folder in `dist/app-backup`.
  3. I-2 done with a `.new` rename rather than a marker file or a verify-the-leftover rule, because `.installing` must stay deletable (a killed copy leaves a partial one) · cost if wrong: if the `.new` rename fails, the old silent-delete behaviour remains for that case (message still names the path).
  4. I-1 refuses (exit 1) instead of only warning, since a `.old` can be the only copy of an app · cost if wrong: one manual move.
- Not done / gaps: the `replaced` copies are never pruned (they accumulate in `dist/app-backup`; the owner deletes by hand). `realDeps.cdhash` is not unit-tested beyond `parseCdHash` and the manual read-only run above. I-3 (a manual `rm -rf dist` wipes backups) is a documentation point for the owner, not code.
- Files changed in round 3 (all in the owned families): `install-local-app.mjs`, `verify-dist-rules.mjs`, `verify-dist-rules.test.mjs`, `install-local-app-recovery.test.mjs`, new `install-local-app-identity.test.mjs`, new `install-local-app-test-helpers.mjs`.

## Fix round 4 (2026-12-09)
- S-09 [Low] closed. In `install-local-app.mjs` (142 lines) `sameBuild` now needs equal known CDHashes AND `verifySource(<copy that stays>)` to pass. A failing or throwing verify counts as "not the same", so the replaced build is kept as `BETO-<ver>-replaced-<UTC>.app`. Cost: one extra verify (~10 s) only on the path where a replaced build exists.
- Test: `test_installLocalApp_identical_cdhash_but_kept_side_fails_verify_keeps_the_old_copy` in `install-local-app-identity.test.mjs` (two variants: verify returns false, verify throws). RED before the fix (`.../scratchpad/t072-fix1/red4.txt`: 1 fail, 10 pass), green after.
- Mutant m10 (`&& verifySource(y)` removed) on scratch copy `.../scratchpad/t072-fix1/m10`: the new test fails (1 fail, 10 pass). sha256 of the original `install-local-app.mjs` identical before and after (`sha4-before.txt`).
- Verify: `npm run test:scripts` exit 0 (234 tests, 234 pass, 0 fail) · `npm run typecheck` exit 0 · `npm run lint` exit 0.
- Files changed: `scripts/release/install-local-app.mjs`, `scripts/release/install-local-app-identity.test.mjs` (both in OWNED families). No rm, git, dist or /Applications actions.
