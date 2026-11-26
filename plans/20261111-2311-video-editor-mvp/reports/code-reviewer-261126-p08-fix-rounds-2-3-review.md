# Code review: P08 fix rounds 2 (N-1, N-2) and 3 (R-02), T-046 follow-up

Range: no git range (owner rule: no git). Files taken from the dev report sections "Fix round 2" and "Fix round 3". Base: not applicable.

## Verdict
- Critical issues: 0
- Risk: low
- Secret scan: clean (pack scanner, 10 files, 0 findings)
- Typecheck: pass (`npm run typecheck`, rc 0)
- Lint: pass (`npm run lint`, rc 0)
- Build: not run (not asked; typecheck covers compile)
- Tests: 1144/1144 unit (`npm run test:unit`, rc 0, 136 files); scoped `npx vitest run --project unit tests/unit/main/cache tests/unit/main/jobs tests/unit/main/export tests/unit/main/logging` 233/233 rc 0; integration `export-ui-flow-guards` 6/6 rc 0 (`--reporter=verbose`). e2e `startup-sweep.spec.ts` not run (not in scope).
- Handoffs: none (R-02 was already audited by security-auditor; this review adds the lens requested, no new boundary)
- Plan tasks: 3/3 scoped items done (N-1, N-2, R-02), missing: none. Whole-phase task count not assessed (out of scope).

## Scope
- Reviewed: `src/main/jobs/run-job-steps.ts`, `src/main/cache/cache-manager.ts`, `src/main/export/export-activity.ts`, `src/main/export/export-tmp-sweep.ts`, `src/main/index.ts:43`, `tests/unit/main/jobs/run-job-steps-verify.test.ts`, `tests/unit/main/export/export-cache-clear.test.ts`, `tests/unit/main/export/export-tmp-sweep.test.ts`, `tests/unit/main/cache/cache-manager.test.ts`, `tests/integration/export/export-ui-flow-guards.test.ts`; docs lines that cite them (`docs/API_CONTRACT.md:75,158`, `docs/TECHNICAL_DESIGN.md:51,104`).
- Checks I ran, all rc 0: typecheck, lint, scoped unit, full unit, integration guards test. Output in the session scratchpad (`unit.txt`, `unit-full.txt`, `integ.txt`).
- Negative controls: done in a scratchpad copy (`.../scratchpad/ctl`, symlinked `node_modules`), never in the repo; repo files untouched.
  - Restored the old export-tmp loop in the copy: `test_cacheClear_accepted_first_then_export_starts_during_clear_keeps_the_export_temp_dir` RED (`freedBytes 79` vs 40, same as the dev's RED), `test_cacheClear_when_no_export_is_starting_leaves_export_tmp_to_the_startup_sweep` RED (1 vs 0), `test_cache_clear_proxies_scope_keeps_thumbs_...` RED (21 vs 20).
  - Removed the `verifyFrames` log line in the copy: both new run-job-steps-verify tests RED, 11 old green.

## Critical
none

## High
none

## Medium
none

## Low

### L-1 `CacheDeps.paths` still lists `exportTmp`; it is a dead field and removing it is cheap (checklist 9)
- `src/main/cache/cache-manager.ts:26` `paths: Pick<AppPaths, 'cache' | 'proxies' | 'thumbs' | 'waveforms' | 'exportTmp'>;`
- No code in `cache-manager.ts` reads `paths.exportTmp` any more (`rg exportTmp src` hits only the sweep, the export service, `export-ipc.ts`, `app-paths-resolve.ts`). The dev report says dropping it "would break object literals in other tests". I checked in the scratchpad copy: dropping `| 'exportTmp'` gives exactly one `tsc` error, `tests/unit/main/export/export-cache-clear.test.ts:79` (the new test's own literal). The other callers pass a variable or `appPaths()`, so no excess-property error.
- Why it matters: the type tells the next reader that the cache manager may touch export-tmp, which is the exact thing R-02 forbade. A future edit could re-add the loop with no compile signal.
- Fix: remove `'exportTmp'` from the `Pick` and from the literal at `export-cache-clear.test.ts:79` (and the `paths` object at `:20`/`:49` if wanted).

### L-2 Third test has a vacuous assertion and an unused `setup()` (T4)
- `tests/unit/main/export/export-cache-clear.test.ts:77` `const { results } = setup();` and `:83` `expect(results).toHaveLength(0);`
- `setup()` builds a service and cache that this test never uses; `results` is only filled from `enqueue`, which is never called, so the assertion is always true. The real assertions (`freedBytes: 0`, `stray.txt` still there, lines 84-85) are good and the test is RED on the old loop (I proved it), so this is noise, not a gap.
- Fix: delete line 77 and line 83.

## Tech debt
- `src/main/export/export-activity.ts:13-14` and the S-05 test (`export-cache-clear.test.ts:40`): after R-02 the "export between mkdtemp and enqueue" window no longer endangers anything (clear never touches export-tmp). The guard now only makes `cache:clear` wait for an export. It is harmless and conservative; keep it, but if cache:clear later needs to work during an export, this is the one to drop, not a bug fix.
- `src/main/export/export-tmp-sweep.ts:21` `names = await readdir(exportTmp);` follows a symlink at `export-tmp` itself (audit "hardening note", not scored, still open). Needs same-uid write access to the cache dir. Optional fix: `lstat` and skip unless a real directory.
- `src/main/index.ts:43` awaits the sweep before `registerAllHandlers` and `createMainWindow`. A crashed export leaves up to a few GB of segments; unlinking them delays the first window by an unknown amount (not measured). Acceptable now; if it shows up, run it after `createMainWindow` (still before the export handler is registered).

## Declined to judge
- R-01 (second instance's startup sweep deleting the first instance's live export): already ticketed T-049, not re-reported.
- Pre-existing `it.each` titles without `%s` (T-050), errorCode to logCode (T-048): ticketed.
- e2e `tests/e2e/export/startup-sweep.spec.ts` exists but I did not run it (needs the Electron build); the unit test covers `sweepExportTmp`, and nothing in `src` or `tests/unit` tests the wiring at `index.ts:43` beyond that spec.

## Round-by-round findings (checklist walk)

### Round 2
- N-1 closed. `run-job-steps.ts:85` (line of the log call): `o.log?.error('segment frame count differs from the plan', { step: stepIndex, expected: check.frames, ...(actual === undefined ? {} : { actual }) });`. Values are the loop index, the planned frame count and `Number()` of a string matched by `/^\d+$/`. No path, no stderr, no raw ffprobe text. No `code` key, so the errno-shape rule (`/^E[A-Z0-9_]{1,30}$/`, `errno-shape.ts:3`) has nothing to check; the source scan `log-meta-carries-codes-only` passes. The `actual` omission when ffprobe prints no integer is a deliberate, tested choice (T5 satisfied: `..._unreadable_frame_count_logs_step_and_expected_without_an_actual`). Two log lines per mismatch (this one plus `{ kind }` in `jobErrorFor`) is acceptable until P14, as the dev ruled.
- N-2 closed. Verbose run shows two distinct names: `test_exportFlow_start_where_collectRasters_throws_shows_a_failed_state` and `test_exportFlow_start_where_the_invoke_throws_shows_a_failed_state`. They are not truncated (T6 checked by observation under vitest 5.1.0, not assumed). The `_title` parameter is unused in the body; fine.

### Round 3 (R-02), security lens
- Can `cache:clear` still delete a running or starting export's files? No. `clear` iterates `roots = [proxies, thumbs, waveforms]` (`cache-manager.ts:47`) via `scan`/`removeKey`; `rg exportTmp src` shows no deleter of export-tmp other than the startup sweep, and `src/main/export` has no reference to the derived cache, so an export neither lives in nor reads the dirs `clear` empties. The RED/green pair above proves the interleaving "clear accepted first, export starts during clear" now keeps the export dir (`export-cache-clear.test.ts:55-72`). Guard direction "export first, clear second" is unchanged (`tryClear`, `cache-manager.ts:171-172`, test at `:40`).
- Leftover export-tmp growth: bounded to a crash or Force Quit (docs `TECHNICAL_DESIGN.md:103` says every normal path cleans its own dir). Leftovers stay until next launch; "clear all" no longer reclaims them. Accepted by the owner; I agree. Risk: a long-running app after a failed `onSettled` rmdir keeps a few KB-GB until restart. No fix needed now.
- Startup sweep safety: runs before any handler exists, so in a single instance nothing can be running; per-entry `rm` failures are logged by code only (`export-tmp-sweep.ts:31-33`, `logCode`), and a symlink entry is unlinked, not followed (tested, `export-tmp-sweep.test.ts` symlink case).
- `exportTmp` in `CacheDeps.paths`: dead, see L-1.
- Docs and comments are consistent with the code: `export-activity.ts:1` already carries the corrected header, `API_CONTRACT.md:158` and `TECHNICAL_DESIGN.md:104` cite `cache-manager.ts:154` and `index.ts:43`, both correct now. Untouched: V4 clean for this change.

### Other checklist items
- Correctness, atomicity, error handling, data/side effects, integration, observability, performance, task completeness: clean for these files. 189 and 129 lines, under the 200 cap (V2; `cache-manager.ts` at 189 has 11 lines of headroom, watch it).
- Type safety scan: 2 hits, both dropped. `export-ui-flow-guards.test.ts:43` `: {}` is a value literal in a ternary, not a type; `export-tmp-sweep.ts:23` `(err as NodeJS.ErrnoException)` follows a `readdir` rejection, which is always an Error.
- review-lessons: T1 ok (fixtures vary: 299 vs 300, `N/A`, 40 keys), T2 shown (negative controls above), T4 L-2, T5 ok, T6 ok, G4 ok (log meta is a closed set of numbers), C-items n/a, S-items n/a.

## Positive observations
- R-02 fixed by deleting the racing deleter instead of adding a second guard; fewer deleters, fewer races. The new race test uses real service, real cache manager and real folders, and fails with the exact 79 vs 40 byte difference when the loop returns.
- The N-1 test pins the privacy rule with `JSON.stringify(...).not.toMatch(/\/private|seg-0000|nb_frames/)`.

## Recommended actions
1. L-1: drop `'exportTmp'` from `CacheDeps.paths` (2 lines, one test literal).
2. L-2: delete the unused `setup()` call and the vacuous `toHaveLength(0)` in the third test.
3. Optional hardening: `lstat` the export-tmp root before sweeping.

## Questions for the user
1. Should the startup sweep move after `createMainWindow` if leftover cleanup ever delays launch?
   - Khuyến nghị: keep it as is until a measured delay (no leftover ever measured here); the order guarantee "before any handler" holds either way as long as it runs before `registerAllHandlers`.
   - Hệ quả nếu chọn sai: if kept and leftovers reach several GB, the first window appears late after a crash; if moved too early, a sweep could race the first export (only if placed after handler registration).
   - Độ tin cậy: medium (no timing measured, only reasoning from code).
