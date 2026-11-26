## Summary
- Report: /Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/reports/fullstack-developer-261126-t050-t053-cleanup.md
- Phase: P08 cleanup (T-050 + T-053) · Plan: plans/20261111-2311-video-editor-mvp · Status: completed
- Tasks: T-050 done · T-053 L-1 done, L-2 done, symlink-root hardening done
- Files changed (all within OWNED: yes; no file outside OWNED needed):
  - src/main/export/export-tmp-sweep.ts (+5/-1)
  - src/main/cache/cache-manager.ts (:26, 'exportTmp' dropped from the Pick)
  - tests/unit/main/export/export-tmp-sweep.test.ts (+19, new RED test)
  - tests/unit/main/export/export-cache-clear.test.ts (3 literals lose exportTmp; no-op `setup()` call and `expect(results).toHaveLength(0)` deleted)
  - tests/unit/main/cache/cache-manager.test.ts (title)
  - tests/integration/export/part-file-safety.test.ts, tests/unit/main/export/export-publish.test.ts, tests/unit/main/export/export-service-temp-files.test.ts, tests/unit/main/jobs/run-job-steps-verify.test.ts (it.each titles)
- Typecheck: `npm run typecheck` exit 0 · Tests: `npm run test:unit` exit 0, 136 files, 1145 passed, 0 failed · Lint: `npm run lint` exit 0 · Integration: `npx vitest run --project integration tests/integration/export/part-file-safety.test.ts` exit 0, 1 file, 4 passed
- Not run: full `test:integration`, e2e (`startup-sweep.spec.ts` untouched; not requested)
- RED evidence: `test_sweepExportTmp_root_that_is_a_symlink_is_not_followed_and_its_target_is_untouched` failed before the fix: `AssertionError: expected 1 to be +0` (sweep followed the link and deleted `precious/keep.txt`; 1 failed | 4 passed, rc 1) → passes after (unit rc 0)
- Contract: `CacheDeps.paths` is now `Pick<AppPaths, 'cache'|'proxies'|'thumbs'|'waveforms'>`. `sweepExportTmp` signature unchanged.
- Unit count delta: 1144 → 1145 = +1 (the new sweep test only). No test removed.
- Rulings:
  - Ruling: symlink root logs `{ code: 'ELOOP' }` as a literal, not `logCode(err)` · because there is no thrown error to derive a code from, and ELOOP matches `/^E[A-Z0-9_]{1,30}$/` · cost if wrong: a different errno label in one warn line.
  - Ruling: it.each placeholders are `%s` for string cases and `%j` for run-job-steps-verify · because `%s` would render `''` as an empty title and `N/A\n` with a raw newline; `%j` gives `"N/A\n"`, `""` · cost if wrong: cosmetic.
  - Ruling: cache-manager test renamed to `test_cacheClear_...` (camelCase system, like the neighbouring tests) · because the pattern is test_[system]_[scenario]_[expected] and the old `test_cache_clear_` was the only snake form · cost if wrong: baseline refresh uses the other spelling.
- Needs outside OWNED: none
- Unblocks: baseline refresh (names below); closes L-1, L-2, symlink tech-debt note, N-2 residue (duplicate titles)
- Deferred / known gaps: sweep still logs and skips a symlink root rather than unlinking it (by instruction: "do not follow"); the e2e startup-sweep spec does not cover the symlink case.

## Old -> new test titles (for the baseline refresh)
Vitest expands each it.each case into its own name, so 1 old name becomes N new names.

| Old | New |
|---|---|
| `test_exportStart_source_named_part_survives_a_successful_export_to_trip_mp4` | `... (lower)`, `... (upper)` |
| `test_exportStart_source_named_part_survives_a_failed_export_to_trip_mp4` | `... (lower)`, `... (upper)` |
| `test_finalizeExportOutput_link_not_supported_and_no_target_publishes_by_rename` | `... (ENOTSUP)`, `(EPERM)`, `(EXDEV)`, `(ENOSYS)`, `(EOPNOTSUPP)` |
| `test_exportService_start_source_clip_named_like_the_part_survives_the_start` | `... (trip.part.mp4)`, `... (Trip.part.mp4)` |
| `test_runJobSteps_unreadable_frame_count_fails_closed` | `... ("N/A\n")`, `... ("")`, `... ("lots\n")`, `... ("300.5\n")` (literal JSON text in the title) |
| `test_cache_clear_proxies_scope_keeps_thumbs_and_all_scope_removes_everything` | `test_cacheClear_proxies_scope_keeps_thumbs_and_all_scope_removes_derived_media_but_keeps_export_tmp` |
| (new) | `test_sweepExportTmp_root_that_is_a_symlink_is_not_followed_and_its_target_is_untouched` |

Titles confirmed with `--reporter=verbose` runs of the five files. Unit-names baseline: the unit file lists 1144 names; the 4 it.each names plus the rename and new test change it (the integration suite name list is separate).

## it.each placeholder check
`rg -n "it.each\(" <4 files>` after the edit, every title carries a placeholder:
- part-file-safety.test.ts:26 `(%s)`, :41 `(%s)`
- export-publish.test.ts:31 `(%s)`
- export-service-temp-files.test.ts:55 `(%s)`
- run-job-steps-verify.test.ts:59 `(%j)`

## Commands (all run after the last edit)
| Command | rc | Result |
|---|---|---|
| `npx vitest run tests/unit/main/export/export-tmp-sweep.test.ts` (RED, before src edit) | 1 | 1 failed, 4 passed |
| `npm run typecheck` | 0 | tsc node + web clean |
| `npm run lint` | 0 | eslint clean |
| `npm run test:unit` | 0 | 136 files, 1145 passed |
| `npx vitest run --project integration tests/integration/export/part-file-safety.test.ts` | 0 | 4 passed |

## Notes
- Other `createCacheManager` callers pass whole `AppPaths` variables, so dropping `exportTmp` from the Pick needed no change there. Only the three object literals in `export-cache-clear.test.ts` needed it.
- Plans live under `src/OnADate/plans/` (no `plans/` at the workspace root), so this report is written there.

## Unresolved questions
- Should the sweep unlink a symlink root instead of only skipping it?
  - Khuyến nghị: keep skip + log. A link at the export-tmp path is abnormal, and the next export's `mkdir`/`mkdtemp` would write through it. Handle that at export time if wanted (separate ticket).
  - Hệ quả nếu chọn sai: if the owner wants it removed, leftovers behind a hostile link stay unswept, and exports could write into the link target.
  - Độ tin cậy: medium-high.
