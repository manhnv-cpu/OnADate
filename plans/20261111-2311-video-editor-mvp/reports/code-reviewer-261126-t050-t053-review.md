## Verdict
- Critical issues: 0
- Risk: low
- Secret scan: clean
- Typecheck: pass (`npm run typecheck`, rc 0)
- Lint: pass (`npm run lint`, rc 0, 0 errors)
- Build: not run (not requested; typecheck covers the change)
- Tests: 208/208 (`npx vitest run --project unit tests/unit/main/export tests/unit/main/cache tests/unit/main/jobs`, rc 0, 30 files). Full suite and e2e: not run (tester runs it).
- Handoffs: none
- Plan tasks: 2/2 (T-050, T-053), missing: none

## Scope
- Files reviewed: src/main/export/export-tmp-sweep.ts, src/main/cache/cache-manager.ts (:26), tests/unit/main/export/export-tmp-sweep.test.ts, export-cache-clear.test.ts, tests/unit/main/cache/cache-manager.test.ts, it.each titles in part-file-safety.test.ts, export-publish.test.ts, export-service-temp-files.test.ts, run-job-steps-verify.test.ts. Neighbours opened: src/main/index.ts:34-44, src/main/export/export-service.ts:97-98, src/main/jobs/error-code.ts.
- Base..Head: no git (owner rule); the file list comes from the dev report fullstack-developer-261126-t050-t053-cleanup.md.
- Scanners: security scanner 0 findings. Type-safety scanner 1 low hit (export-tmp-sweep.ts:28 `(err as NodeJS.ErrnoException).code`). It is the old errno read, not new code, and it is the standard narrowing. Dropped.

## Critical
none

## High
none

## Medium
none

## Low
- **L-1 (Dev question, symlink root: skip+log vs unlink).** Severity Low (hardening, not a defect). Agree with "skip + log". Scenario: a symlink at `<userData>/cache/export-tmp` (export-tmp-sweep.ts:22) makes the next export's `mkdir`/`mkdtemp` (export-service.ts:97-98, `tmpDir = await mkdtemp(join(d.exportTmp, 'export-'))`) create and write `export-XXXX/` inside the link target. Reasons it stays Low:
  - Creating that link needs same-user write access to the app's cache dir, so it grants the attacker nothing they lack. The renderer cannot address export-tmp (index.ts comment, only proxies/thumbs/waveforms are readable).
  - The app deletes only the `export-XXXX` dir it created itself. It never deletes the target's other contents.
  - Unlinking would break a legitimate user setup (a cache dir symlinked to another disk) the wrong way. Skip+log is the safe direction.
  - index.ts:34 `mkdirSync(dir, { recursive: true })` already accepts a symlink to a directory, so startup does not trip on it. A dangling link makes `mkdir` throw EEXIST at export time, which is visible and fails closed.
  - If the owner wants export-time hardening, do it as a separate ticket: `lstat` the root in `export-service.ts` before `mkdtemp` and refuse with an error code. Not needed for this cleanup. No tech-debt row needed beyond the dev report's note.
- **L-2 (naming claim in the dev report is inaccurate).** cache-manager.test.ts:71 `test_cache_clear_with_running_job_returns_JOB_RUNNING` and :113 `test_cache_lookup_returns_null_...` still use the snake form. The report said the old title was "the only snake form". The new title `test_cacheClear_...` (:84) is accurate for its content ("derived media but keeps export_tmp" matches assertions :106-109) but is now the odd one out in its own file. Cosmetic. Either rename the neighbours in a later pass or leave it. No action needed now; just note it for the baseline refresh.

## Checklist walk (12 items) and review-lessons
1. Correctness: clean. ENOENT on the root: `lstat` throws ENOENT (:22), the catch (:27-29) swallows it silently and returns 0. The `nope` test (:66-69) now exercises the lstat path, because lstat runs first.
2. Atomicity/races: lstat (:22) to readdir (:26) is a TOCTOU window. It only matters if a same-user attacker swaps the dir for a link in microseconds. That is not in the threat model and the effect is bounded to what the app can already do (startup, nothing else is running). Not a finding. `lstat` does not guard the per-entry `rm`, but `rm` unlinks symlink entries without following them (pinned by the existing :34 test).
3. Error handling: clean. `lstat` rejecting for EACCES, ENOTDIR or ELOOP goes to the same catch, which logs `logCode(err)` and returns 0, so it never throws. index.ts:43 `await sweepExportTmp(...)` cannot crash startup from this path. A non-Error rejection yields `EUNKNOWN` through `logCode`. The symlink branch logs the literal `{ code: 'ELOOP' }`, which matches `/^E[A-Z0-9_]{1,30}$/` and carries no path. The test asserts the regex and that the JSON contains no `precious` path (:62-63).
4. Data/side effects: clean. 5. Types/lint: clean (typecheck and lint pass). The `as` cast is pre-existing. 6. Tests: see below. 7. Integration: `CacheDeps.paths` is `Pick<AppPaths, 'cache'|'proxies'|'thumbs'|'waveforms'>` (cache-manager.ts:26). Typecheck is green and all `createCacheManager` callers compile: they pass whole `AppPaths` variables, or object literals now without `exportTmp` (export-cache-clear.test.ts:78). `paths.exportTmp` is not read anywhere in cache-manager.ts (`roots` at :47 uses only the three derived dirs). 8. Observability: warn with code only, consistent with the other branches. 9. Quality: export-tmp-sweep.ts 41 lines, test 88 lines, under the V2 cap. 10. Plan: T-050 and T-053 done, no TODO/FIXME in the changed src. 11. Security: scanner clean. 12. Performance: one extra `lstat` at startup, trivial.
- review-lessons: T2 satisfied, see below. T3: tests live under tests/unit and ran in the vitest unit project (208 passed). T4 n/a. T5: the symlink-root policy is now pinned by a test (:47). T6: the `it.each` cases use `%s`/`%j` placeholders rather than interpolated `${}` names. Titles verified in the dev report with verbose runs. I did not re-run verbose. S3/G1 n/a.

## Test checks
- **Can the new test fail? Yes, confirmed independently.** I copied export-tmp-sweep.ts, its deps and the test into the scratchpad dir `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/75be244a-1074-4072-abc4-53eb3a9fd13e/scratchpad/m` and replaced the guard `(await lstat(exportTmp)).isSymbolicLink()` with `false as boolean`. Result: `1 failed | 4 passed`, `AssertionError: expected 1 to be +0` on `test_sweepExportTmp_root_that_is_a_symlink_is_not_followed_and_its_target_is_untouched`. This matches the dev report's RED evidence. The repo was not touched. The test asserts behaviour (target file survives, removed 0, one warn, errno-shaped code, no path), not just that a mock was called.
- Fixture shape (T1): the symlink root points at a real dir with a file. A dangling link and a link to a file are not covered. The behaviour is the same (lstat says symlink, skip), so the gap is acceptable.
- No assertion weakened. export-cache-clear.test.ts: only the 3 `exportTmp` literal keys, a no-op `setup()` call and `expect(results).toHaveLength(0)` were dropped. The remaining :82-83 asserts `{ ok: true, data: { freedBytes: 0 } }` and `readdirSync(exportTmp) == ['stray.txt']`, which cover the same intent. In the test at :75 `results` belonged to an unused `setup()` and could never hold anything. cache-manager.test.ts:106-109 still asserts export-tmp is kept.
- it.each titles: part-file-safety.test.ts:26 and :41 `(%s)` with [folder, name] tuples (title shows the folder, e.g. `lower`/`upper`, unique). export-publish.test.ts:31 `(%s)` ENOTSUP/EPERM/EXDEV/ENOSYS/EOPNOTSUPP, unique. export-service-temp-files.test.ts:55 `(%s)` unique. run-job-steps-verify.test.ts:59 `(%j)` renders `"N/A\n"`, `""`, `"lots\n"`, `"300.5\n"`, unique, no raw newline in the title. All present and unique.

## Tech debt
none new (the symlink-at-export-time hardening in L-1 is optional and already named in the dev report).

## Declined to judge
- Baseline refresh of test names (1 old name becomes N): the owner's process; the dev report's mapping table looks consistent with the titles read here.
- e2e startup-sweep spec not covering the symlink root: not run, outside the requested scope; the unit test covers the behaviour.

## Positive observations
- A minimal fix: 5 lines in src, uses `lstat` (not `stat`), reuses the one catch, logs only an errno-shaped code.
- A true RED test, confirmed by an independent mutation.

## Recommended actions
1. Merge as is. Optional: align the neighbouring cache-manager test names (L-2) when the baseline is refreshed.
2. Keep skip+log for the symlink root (L-1); a refusal in `export-service.ts` before `mkdtemp` is a separate optional ticket.
