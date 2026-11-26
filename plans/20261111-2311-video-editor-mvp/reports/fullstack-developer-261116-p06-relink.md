## Summary
- Report: /Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/reports/fullstack-developer-261116-p06-relink.md
- Phase: phase-06-media-relink · Plan: plans/20261111-2311-video-editor-mvp · Status: completed
- Tasks: relink-service: done · IPC: done · integration AC-005: done · command + undo: done · dialog UI: done · e2e AC-005/006: done
- Files changed (all within OWNED: yes; no git, so no diff stat; sizes from `wc -l`):
  - src: `src/main/media/relink-service.ts` (118, new), `relink-walk.ts` (47, new), `relink-ipc.ts` (9, rewritten from stub); `src/renderer/features/relink/{index.tsx 29, RelinkDialog.tsx 73, relink-actions.ts 29, relink-commands.ts 39, relink-flow.ts 111, relink-ui-store.ts 38, relink.css, locales/vi.json, locales/en.json}`
  - one function added to a non-relink file: `src/renderer/features/project/project-ui-store.ts` lines 54-57 (+5 lines incl. blank, nothing else touched): `markAssetsFound(ids)` removes relinked ids from `missingAssetIds`
  - tests: `tests/unit/main/media/relink-service.test.ts` (246), `tests/unit/renderer/relink-commands.test.ts`, `tests/integration/relink/{relink.test.ts 147, relink-flow.test.ts 238, relink-ipc.test.ts 75}`, `tests/e2e/relink/{relink.spec.ts 111, relink-helpers.ts 59}`
- Verification (all run after the last code edit, from `/Users/nguyenvanmanh/AI-Workspace/src/OnADate`):
  - `npm run lint` exit 0
  - `npm run typecheck` exit 0
  - `npm run test:unit` exit 0, 99 files, 836 tests passed (includes my 16 service + 9 command tests and the log-meta source scan `log-meta-carries-codes-only`)
  - `npm run test:integration -- tests/integration/relink` exit 0, 3 files, 22 tests passed
  - `npm run test:e2e -- tests/e2e/relink` (inside lock) exit 0, 4 passed
  - `rm -rf out && npm run build && npm run check:test-hooks` (inside lock) exit 0, "no test hooks in .../out"
  - Lock was taken and released for each e2e/build run (3 runs: green, RED, final).
- RED evidence:
  - `relink-service.test.ts`: module `relink-service` missing -> "Test Files 1 failed, no tests"; after impl 16 passed.
  - `relink-commands.test.ts`: same (module missing) -> after impl 9 passed.
  - `relink-flow.test.ts`: module missing -> 12 passed; the extra `markAssetsFound` test failed (not a function) -> passes after adding it (14).
  - e2e: run against the placeholder `RelinkPanel` (temporarily restored, then put back; identical to the backup): 4 failed, `waiting for getByRole('dialog', { name: 'Liên kết lại media' })`; with the dialog: 4 passed.
  - NOT red first: `relink.test.ts` and `relink-ipc.test.ts` (integration). The service they call already existed from the unit step, so they went green at first run. They are regression coverage for the real guard/ffprobe/project file, not RED-first evidence.
- Contract: no change to `src/shared/**`. `FINGERPRINT_MISMATCH` already exists in `ERROR_CODES` (`src/shared/ipc-error-codes.ts:12`), `retryable: false` (not in `RETRYABLE_CODES`). New renderer types: `RelinkUpdate`, `RelinkTarget` (`relink-commands.ts`).
- Acceptance criteria:
  - AC-005 PASS: integration `test_relink_project_5_assets_moved_folder_all_relinked_no_missing` (real fixtures, ffprobe, path guard, project file save/reopen: 5 missing -> 0) and e2e `test_relinkDialog_pick_folder_relinks_5_assets` (UI, reopen shows no dialog).
  - AC-006 PASS: e2e `test_relinkDialog_mismatch_requires_second_confirmation` (after picking the wrong file: warning, project data equals the one before; after "Vẫn dùng file này": relinked, same id, new fingerprint; Undo restores). Backed by integration `test_relinkCheck_real_files_match_for_the_moved_file_and_mismatch_for_another_video` and flow tests.
- Rulings:
  - Ruling: `relinkCheck` mismatch = `fail('FINGERPRINT_MISMATCH', ..., { candidateFingerprint })`, match = `{ match: true, candidateFingerprint }` · because phase file requires it; contract res type `{match: boolean}` is still satisfied by `match: true` · cost if wrong: the doc row (`docs/API_CONTRACT.md:59`) already lists FINGERPRINT_MISMATCH "khi match=false", so only the `match:false` branch of the res type is never returned (deviation recorded as asked).
  - Ruling: mismatch `candidateFingerprint.durationUs` is the probed duration, 0 when ffprobe cannot read the file (never invented) · because the type requires a number and probing a non-media file fails · cost if wrong: a consumer reading 0 as a real duration; the UI does not use it (it re-measures through `media:import`).
  - Ruling: same bytes (size + head/tail hash) but ffprobe fails -> return the probe error (`MEDIA_PROBE_FAILED`), not a mismatch; in the folder search that candidate is skipped (logged by code) · because it is unreadable media, not different media · cost if wrong: a user with a corrupt copy sees a probe error instead of a mismatch warning.
  - Ruling: duration compared by exact equality of `durationUs` (same file => same ffprobe value) · because INDEX_STRATEGY only asks for "thêm durationUs" with no tolerance · cost if wrong: none for identical bytes.
  - Ruling: folder-search relinks ALL matches in one history step (`relinkAssetsCommand`, plus single-asset `relinkAssetCommand` from the phase interface) · because 5 undo steps for one click is poor UX; the phase signature is kept · cost if wrong: remove the plural helper, call the singular 5 times.
  - Ruling: symlinks are skipped entirely during the walk (not only "out of the folder"); BFS in name order; the 20,000 cap counts visited regular non-hidden files; assets not matched when the cap hits are `unresolved` (log line carries counts only) · because the contract has no "truncated" field · cost if wrong: a symlinked file inside the folder is never matched.
  - Ruling: path-guard names differ from the phase text (`allowPath`/`isAllowedPath`/`allowDirectory` do not exist); used `resolveAllowed(p,'read')`, `allowRead`, and the folder grant from `dialog:pickFolder` (`allowReadDirectory`) · because `src/main/security/path-guard.ts` · cost if wrong: none.
  - Ruling: relinkCheck/relinkSearch also refuse paths under the cache dirs (`isDerivedPath`), as `media:import` does · because those dirs are app read dirs and resolveAllowed would otherwise accept them · cost if wrong: none.
  - Ruling: "Vẫn dùng file này" calls `media:import` (as the phase says) and takes only path/relativePath/fingerprint/probe of the result; the asset id is kept. `media:import` also queues derived jobs under the throwaway id; `ensureDerivedAsset` dedupes by file+profile, so `media:ensureDerived` with the real id joins them (the returned JobRef may carry the throwaway assetId, so the bin progress for that asset may not show) · cost if wrong: only the progress bar of that one asset in that one flow.
  - Ruling: extra unit/integration tests live in `tests/integration/relink/` (flow, ipc), not `tests/unit/renderer/`, because OWNED lists only `relink-commands.test.ts` in unit · cost if wrong: move the files.
  - Ruling: flow method named `acceptMismatchedFile` (not `useMismatchedFile`) to stay clear of the react-hooks lint naming rule · cost if wrong: none.
- Needs outside OWNED: none (the single allowed function is in project-ui-store.ts; `FINGERPRINT_MISMATCH` already in the shared union).
- Unblocks: P13 (same dev slot), any phase that reads `missingAssetIds` after open.
- Deferred / known gaps:
  - After a relink then Undo, the old path is back but `missingAssetIds` is not re-filled until the project is reopened (renderer cannot know the file is absent). Dialog does not re-open.
  - Forcing a mismatched file whose duration is shorter than a clip's source range is refused by the store (`VALIDATION_ERROR`, SOURCE_RANGE_INVALID) with a message in the dialog; covered by a flow test, not e2e.
  - `tests/unit/main/media/relink-service.test.ts` (246) and `tests/integration/relink/relink-flow.test.ts` (238) exceed 200 lines (dev rule is for code files; tests not split).
  - Type-safety scan: 4 "HIGH" hits are `{}` object literals (false positives), 1 LOW `as RelinkFlowDeps['invoke']` in the test's fake invoke (same pattern as `import-flow.test.ts`).
  - Folder search runs sequentially (one hash at a time); fine for the 20,000 cap, not measured on a large folder.
  - No progress percentage, only a "Đang tìm…" status text while searching.
- Process notes:
  - I ran one read-only `git -C . status` by mistake (it printed "On branch main"); no other git command, no state changed.
  - Mid-run, `npm run lint`/`typecheck` failed only on P07's in-progress `src/renderer/preview-engine/frame-plan.ts` (not mine). They were exit 0 when re-run at the end, after P07 fixed it. My own files were linted separately (`npx eslint` on them, exit 0) in the meantime.

## Detail

### Contract used
- `media:relinkCheck`: `{ asset, candidatePath }` -> ok `{ match: true, candidateFingerprint }` | error `MEDIA_NOT_FOUND` (not granted, cache file, missing, not a regular file) | `FINGERPRINT_MISMATCH` (`details.candidateFingerprint`, retryable false) | probe error.
- `media:relinkSearch`: `{ folder, assets }` -> `{ matches, unresolved }`; `IO_PERMISSION_DENIED` (`details.reason` `not-granted` | `not-a-folder` | errno) when the folder has no grant from `dialog:pickFolder`.
- Matches get `allowRead` (re-granting what the walk found); size filter runs before hashing; ffprobe only for a file whose hash matched.

### Logging
All log lines carry codes or counts only (`errorCode(err)`, `probed.error.code`, `scanned`, `unresolved` as numbers). Source-scan test `test_mainLogging_no_log_call_in_src_main_passes_a_raw_error_or_reason` passes in the 99-file unit run.

### UI behaviour
`RelinkPanel` (status bar, still mounted in AppShell) opens `RelinkDialog` by itself when `missingAssetIds` is not empty; "Để sau" closes it (status-bar button "Còn N media thiếu. Liên kết lại" reopens); the dialog closes itself when nothing is missing. Per row: "Chọn file", warning + "Vẫn dùng file này" / "Huỷ" after a mismatch. Global: "Tìm trong thư mục". Escape = "Để sau". VI + EN strings in `locales/`.

### Unresolved questions
1. Should Undo of a relink re-flag the asset as missing (so the dialog can reopen)? Today it does not.
   - Khuyến nghị: leave as is for MVP; reopening the project re-detects it. If wanted, P13/P03 owner adds a `projectStore` subscription that re-adds ids whose `originalPath` equals a path recorded at relink time.
   - Hệ quả nếu chọn sai: user undoes a relink and the preview/export shows a missing file with no relink prompt until reopen.
   - Độ tin cậy: medium.
2. Update `docs/API_CONTRACT.md` row for `media:relinkCheck` to say "res `match` is always true; a different file is the error `FINGERPRINT_MISMATCH` with `details.candidateFingerprint`"? (docs are outside OWNED; shared contract unchanged.)
   - Khuyến nghị: yes, docs-manager adds the one sentence (no contract version bump, behaviour already within the declared error list).
   - Hệ quả nếu chọn sai: a future client may wait for `match:false` and never see it.
   - Độ tin cậy: high.
3. Symlinks inside the chosen folder are skipped even when they point to a file inside the same folder. Accept?
   - Khuyến nghị: accept (strictest reading of "không theo symlink"; Finder aliases are not symlinks and are not matched either).
   - Hệ quả nếu chọn sai: a user who organises media with symlinks sees those assets as unresolved and must pick the file by hand.
   - Độ tin cậy: medium.

## Fix round 1 (security audit S-01..S-04, code review L2)

Status: completed. Tests first for every fix; RED logs: `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/75be244a-1074-4072-abc4-53eb3a9fd13e/scratchpad/fix1-red-unit.log`, `fix1-red-int.log`, `fix1-red-semantic.log` (same dir). No git command was run this round, no `rm -rf`.

### Verification (after the last edit, from `/Users/nguyenvanmanh/AI-Workspace/src/OnADate`)
- `npm run lint` exit 0 · `npm run typecheck` exit 0
- `npm run test:unit` exit 0: 104 files, 884 passed
- `npm run test:integration` (whole suite) exit 0: 10 files, 80 passed
- `npm run test:e2e` (full suite, inside lock) exit 0: 106 passed (2.1m)
- Final gate inside lock, last: `npm run build && npm run check:test-hooks` exit 0 ("no test hooks in .../out"). I did not use `rm -rf out` (forbidden this round); electron-vite empties `out/` itself on build.
- RED run: unit `path-guard.test.ts` + `relink-service.test.ts` = 14 failed / 33 passed; integration `tests/integration/relink` = 9 failed / 19 passed (before any production change).

### Per finding
- S-01 [Medium] picked folder is a single-use search root, not a read grant
  - Change: `src/main/security/path-guard.ts` adds `searchRoots` (line 68), `allowSearchRoot` (110), `takeSearchRoot` (116, canonical + exact match + consumed), cleared by `clearGrants` (159), exported 168-169. `resolveAllowed` is unchanged: since `pickFolder` no longer adds to `readDirs`, a picked folder covers nothing. `src/main/dialog/dialog-ipc.ts:80` calls `allowSearchRoot` (header comment lines 7-8 updated). `relink-service.ts` consumes it through `deps.takeSearchRoot` (line 84). `relinkCheck` still uses `resolveRead` = exact grant only (dialog:openMedia, or a file a search matched), so there is no size/hash oracle on folder files. Matches keep exact `allowRead`.
  - RED: unit `test_pathGuard_search_root_is_not_a_read_grant`, `..._takeSearchRoot_is_exact_and_single_use`, `..._resolves_a_symlink_to_the_picked_folder`, `..._clearGrants_drops_search_roots` all `TypeError: guard.allowSearchRoot is not a function`. Semantic RED (old behaviour under the new name, temporary alias, reverted): `test_relinkCheck_file_under_picked_folder_is_MEDIA_NOT_FOUND` -> `AssertionError: expected { ok: true, …(1) } to match object { ok: false, …(1) }` (oracle open); `test_mediaImport_file_under_a_picked_folder_is_refused` -> `AssertionError: expected [ { …(6) } ] to deeply equal []` (a file under the folder was imported).
  - GREEN: unit command exit 0; `npm run test:integration -- tests/integration/relink` exit 0 (28 passed); whole integration exit 0. New: `pick-folder.test.ts` (2), `relink-ipc.test.ts` (second call with same root refused, check of an unmatched file under the folder is MEDIA_NOT_FOUND with no hash in the reply, match gets an exact grant only), `relink.test.ts` (`media:import` under the folder refused).
  - Other callers of `allowReadDirectory` / `readDirs` (rg): none in production now. The function and `readDirs` stay in `path-guard.ts` because non-owned tests still use it: `tests/unit/main/project/project-audit-fixes.test.ts:19,32,44` and `tests/integration/media/protocol-access.test.ts:19` (plus owned `path-guard.test.ts`, still green). Reported as Q1.
- S-02 [Low] cache dir as root / cache files in the walk
  - Change: new `src/main/media/relink-cache-guard.ts` (`overlapsCacheDirs`: root is, is inside, or contains a derived folder; folders taken from `getCacheManager().derivedPaths(<probe key>, …)`, so `cache-manager.ts` is untouched). `relink-service.ts:86` refuses with `IO_PERMISSION_DENIED`, `details.reason: 'cache-folder'`; line 105 skips `isDerivedPath(file.path)` per file.
  - RED: unit `test_relinkSearch_cache_dir_as_root_is_IO_PERMISSION_DENIED`, `test_relinkSearch_skips_files_under_derived_dirs` failed; integration `test_relinkSearch_root_that_is_or_holds_the_cache_is_IO_PERMISSION_DENIED` (real cache manager, root = harness dir that holds the cache, and = `<cache>/proxies`) failed.
  - GREEN: same commands as above, exit 0.
- S-03 [Low] caps
  - Change: `relink-walk.ts` takes `WalkLimits` (`maxFiles` 20,000, `maxDirs` 50,000, `maxDepth` 32 at lines 14-21, 49-50, 57), skips a subfolder whose `lstat` `dev` differs from the root's (57, `lstatDevice`), stops on a deadline (49, 67) and reports `stats.stoppedBy`. `relink-service.ts`: `RELINK_LIMITS` (deadline 120 s), `searching` flag (49, 74) returns `JOB_RUNNING` (retryable) before the root is taken, so the refused call does not burn the root; the flag is cleared in `finally`. The log line carries `stoppedBy` and counts only. Added `relink.error.JOB_RUNNING` to both locales.
  - RED: unit `test_relinkSearch_stops_at_directory_cap`, `..._stops_at_depth_cap`, `..._does_not_enter_a_subfolder_on_another_device`, `..._concurrent_call_is_JOB_RUNNING_and_the_next_one_after_it_runs` (`AssertionError: expected [] to have a length of 1 but got +0`: the search root was never taken, so the parked first search never started; `vi.waitFor` 1003 ms), `..._past_the_deadline_stops_and_reports_the_rest_unresolved` failed.
  - GREEN: unit exit 0 (47 passed in the two changed unit files; 884 in the whole run).
- S-04 [Low] grant only inside the root
  - Change: `relink-service.ts:139` `grantInside`: canonicalise the match (`deps.canonical` = `canonicalPath`, the guard's own resolver), require `isInside(root, canonical)`, grant the canonical path; otherwise skip and log without a path.
  - RED: `test_relinkSearch_match_resolving_outside_root_is_not_granted` -> `AssertionError: expected [ …(3) ] to deeply equal [ …(2) ]` (the outside-resolving file was matched and granted). GREEN: unit exit 0.
- L2 [Low] one vanished file no longer drops all matches
  - Change: same `grantInside` wraps `deps.grantRead` in try/catch (log `errorCode(err)`), the asset goes to `unresolved`, the loop continues. The outer catch now only covers a failing root.
  - RED: `test_relinkSearch_one_file_that_vanishes_before_its_grant_leaves_the_other_matches` -> `AssertionError: expected false to deeply equal [ …(2) ]` (the whole search failed, f1 and f3 matches lost). GREEN: unit exit 0.

### PM rulings recorded
- Auditor Q1 (high): folder = single-use search root, import under a picked folder refused, UI unchanged (imports only through `dialog:openMedia`, verified by the green e2e `test_relinkDialog_mismatch_requires_second_confirmation`).
- Auditor Q2 (medium): `/`, home and `~/Library` are not refused; S-03 caps added instead.
- Ruling (mine): `JOB_RUNNING` is checked before `takeSearchRoot` so a refused concurrent call keeps the user's root · because burning it would force a re-pick · cost if wrong: none.
- Ruling (mine): subfolder device check uses `lstat().dev` per enqueued folder (one extra syscall per folder, bounded by `maxDirs`) · cost if wrong: slower walk on very large trees, not measured.
- Ruling (mine): `relink-service.test.ts` is now 386 lines and `relink-flow.test.ts` 238 (tests, not split; see round 0 note).

### Unresolved questions
1. Remove `allowReadDirectory` / `readDirs` from `path-guard.ts` now that no production code uses them?
   - Khuyến nghị: not in this round (non-owned tests `project-audit-fixes.test.ts` and `protocol-access.test.ts` use it); a follow-up that rewrites those tests to `allowRead` per file then deletes it.
   - Hệ quả nếu chọn sai: a future dialog may call it again and bring back the S-01 reach; if deleted now without the test rewrite, 2 non-owned test files break.
   - Độ tin cậy: high.
2. Deadline 120 s, 50,000 folders, depth 32 are my picks. Keep?
   - Khuyến nghị: keep for MVP; adjust only if a real library hits them (the user sees the rest as "Chưa tìm thấy" and can pick the file).
   - Hệ quả nếu chọn sai: too low = a big external disk is only partly searched; too high = a hung network mount holds a worker thread longer (still one search at a time).
   - Độ tin cậy: medium.
3. A refused concurrent search returns `JOB_RUNNING` but the dialog already disables the button while busy; the message only shows if a second window/renderer call races. Fine?
   - Khuyến nghị: fine as is.
   - Hệ quả nếu chọn sai: none visible to a normal user.
   - Độ tin cậy: high.

## Fix round 2 (Re-audit 1: PM rulings 1-4)

Status: completed. Tests first. RED logs in `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/75be244a-1074-4072-abc4-53eb3a9fd13e/scratchpad/`: `fix2-red-unit.log`, `fix2-red-unit-hash.log`, `fix2-red-int.log`. Only lint, typecheck, unit and integration were run (no e2e, perf, build, git, rm).

### Verification (after the last edit, from `/Users/nguyenvanmanh/AI-Workspace/src/OnADate`)
- `npm run lint` exit 0 · `npm run typecheck` exit 0
- `npm run test:unit` exit 0: 104 files, 896 passed
- `npm run test:integration` exit 0: 10 files, 81 passed
- RED run before any production change: unit `relink-service.test.ts` 8 failed / 29 passed (one of the 8 was my test bug, `three` out of scope, fixed and re-run red separately); integration `relink.test.ts` 1 failed / 6 passed.

### Per ruling
1. Cache guard "contains" branch removed (high)
   - Change: `src/main/media/relink-cache-guard.ts:16` is now `dir === root || isInside(dir, root)` (is, or lies inside, a cache folder); header and doc comment say a folder that merely holds the cache is allowed. The per-file skip `relink-service.ts` (`deps.isDerivedPath(file.path)` in the loop) stays and is what protects S-02 for `~`, `/`, `~/Library`.
   - RED: unit `test_overlapsCacheDirs_root_/c_is_false` and `..._root_/_is_false` -> `AssertionError: expected true to be false`; `test_relinkSearch_root_that_holds_the_cache_skips_cache_files_and_finds_others` -> `AssertionError: expected { ok: false, error: { …(4) } } to deeply equal { ok: true, data: { …(2) } }` (cache-folder refusal); integration `test_relinkSearch_root_that_holds_the_real_cache_still_searches_and_never_matches_a_cache_file` failed (real cache manager, root = harness dir holding the cache, a copy in the cache and one outside: only the outside one may match).
   - Also changed: the round-1 integration test that expected a holding root to be refused is now `test_relinkSearch_root_that_is_or_is_inside_a_cache_folder_is_IO_PERMISSION_DENIED` (`<cache>/proxies` and a folder below it).
   - GREEN: unit exit 0, integration exit 0.
2. R-1 the deadline enforces itself (Low)
   - Change: `relink-service.ts` `searchRelinkFolder` (lines 73-98, timer at 85, `.catch` at 87, cancel at 91, `finish` at 152): a `setTimeout(deadlineMs)` backstop is raced against the search (`Promise.race`); on expiry it sets `progress.cancelled`, answers `ok` with the matches found so far and everything else `unresolved`, and `finally` always clears the timer and the one-search flag. The search state moved into a shared `Progress` object (`matches`, `scanned`, `cancelled`); the abandoned search checks `cancelled` after each await (hash, probe) and in `expired()`, so it never grants after the answer, and has a `.catch` so a late failure is not an unhandled rejection. `finish()` builds the result for both paths.
   - RED: `test_relinkSearch_hung_filesystem_call_ends_at_the_deadline_with_everything_unresolved_and_frees_the_flag` (st_dev of the root never settles) -> `Error: Test timed out in 5000ms`; `test_relinkSearch_hung_hash_keeps_the_matches_found_before_it_and_does_not_grant_after_the_deadline` -> `Error: Test timed out in 5000ms`.
   - GREEN: unit exit 0 (both pass in well under 1 s).
   - Caveat (as the re-audit said): releasing the flag lets a later search start while a hung call may still pin a libuv thread. Each search needs a fresh folder pick by the user (root is single use), so stacking is bounded by user clicks. Ruled by PM.
3. Inner loop checks deadline and folder cap per entry (Low)
   - Change: `relink-walk.ts` entries loop: `limits.expired()` per entry; folders are counted when queued (`queued`, cap `maxDirs`, checked before the `dirDevice` lookup), so `next` and the number of lookups cannot grow past the cap; the separate "dirs read" counter is gone.
   - RED: `test_relinkWalk_one_huge_folder_does_not_queue_more_subfolders_than_the_folder_cap` -> `AssertionError: expected 41 to be less than or equal to 5`; `test_relinkWalk_entries_loop_stops_when_the_deadline_passes` -> `AssertionError: expected 41 to be less than or equal to 5`.
   - GREEN: unit exit 0.
4. Depth cap reported (Low)
   - Change: `WalkStats.stoppedBy` gains `'depth'`, set (`??=`, never overriding another reason) when a subfolder is skipped for depth; the service's "stopped early" log now fires for it (counts only).
   - RED: `test_relinkWalk_depth_cap_reports_stoppedBy_depth` -> `AssertionError: expected null to be 'depth'`. GREEN: unit exit 0.

### Notes
- `relink-service.ts` is 194 lines (limit 200), `relink-walk.ts` 82. `relink-service.test.ts` is 498 lines (tests, not split).
- Behaviour kept from round 1: `JOB_RUNNING` before the root is taken; a refused or timed-out search never leaves the flag set.

### Unresolved questions
1. The backstop timer equals the soft deadline (120 s). A search that is legitimately finishing a hash at that moment is cut off with partial results (same shape as the soft deadline).
   - Khuyến nghị: keep (one number, one meaning).
   - Hệ quả nếu chọn sai: a user sees a few more "Chưa tìm thấy" on a slow disk; a separate longer backstop would only delay the answer for a hung mount.
   - Độ tin cậy: medium.
2. After a hung search is abandoned, the thread it pins stays until the OS call returns.
   - Khuyến nghị: accept for MVP; if it shows up in practice, add a hint in the UI ("restart if the network folder stays unreachable") rather than another mechanism.
   - Hệ quả nếu chọn sai: repeated picks of the same dead mount could pin up to 4 libuv threads and slow other file I/O until the mount answers.
   - Độ tin cậy: medium.
