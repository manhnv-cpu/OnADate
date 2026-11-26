## Summary
- Report: /Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/reports/fullstack-developer-261114-t024-store-cursor-derived-store.md
- Phase: T-024 (P01 debt) · Plan: plans/20261111-2311-video-editor-mvp · Status: completed
- Tasks: A store cursor: done · B writeTo M1 workaround removed: done · C derived-store M8: done
- Files changed (not a git repo, so no diff stat; all within OWNED: yes):
  - src/renderer/state/project-store.ts (160 -> 181 lines)
  - src/renderer/state/derived-store.ts (62 -> 97)
  - src/renderer/features/project/project-actions.ts (161 -> 163; M1 lines plus the two cursor captures, see Ruling 2)
  - tests/unit/renderer/state/project-store-cursor.test.ts (new, 136)
  - tests/unit/renderer/state/derived-store.test.ts (new, 193)
  - tests/unit/renderer/project/project-actions-save-race.test.ts (new, 97)
  - tests/unit/renderer/project/project-actions.test.ts (193 -> 178; the M1 test moved to the new file)
- Typecheck: `npx tsc -p tsconfig.web.json --noEmit` exit 0 · Tests: `npx vitest run tests/unit/renderer` exit 0, 12 files, 100 passed, 0 failed · Lint: `npx eslint <the 3 src files> tests/unit/renderer/state tests/unit/renderer/project` exit 0 · Not run: `tsconfig.node.json`, full `npm test`, e2e (told scoped checks only; nothing under src/main touched)
- RED evidence: see per part below.
- Contract: `HistoryCursor { epoch, id }` and `store.getCursor()` / `store.markSaved(path, at?)` in project-store.ts; `DerivedInfo.error?`, `getDerived()`, `KNOWN_ASSETS_LIMIT = 300` in derived-store.ts.
- Rulings: 3 (below)
- Needs outside OWNED: none
- Unblocks: P03 retires M1 workaround (done in B); P05 edits during save.
- Deferred / known gaps: UI does not yet read `DerivedInfo.error` (no consumer changed, outside OWNED).

## Part A: store cursor
Files: project-store.ts, tests/unit/renderer/state/project-store-cursor.test.ts.
Design: `getCursor()` returns `{ epoch, id }` where `id` is the id of the top history entry (or `baseId` after trimming, as `cursor()` already did) and `epoch` bumps on every `load()`/`close()`. `markSaved(path, at = current)` sets `savedCursor = at`, so `dirty = !sameCursor(current, saved)` covers every case. An `at` whose id fell off HISTORY_LIMIT can never be reached again, so the project stays dirty. An `at` from a replaced or closed project (epoch differs) is ignored entirely (no path change). No history entry is added.

Tests (10, `test_projectStore_markSaved_*`): with_current_cursor_marks_clean_and_sets_path · after_edit_during_save_stays_dirty · after_edit_during_save_undo_to_saved_position_reads_clean_and_past_it_dirty · two_edits_during_save_undo_once_is_still_dirty · adds_no_history_entry · cursor_that_fell_off_history_limit_stays_dirty_through_undo · cursor_taken_after_trimming_still_tracks_the_saved_position · cursor_from_a_replaced_project_is_ignored · cursor_from_a_closed_project_is_ignored · without_cursor_still_marks_current_position_saved.

RED (before any store change, `npx vitest run tests/unit/renderer/state/project-store-cursor.test.ts`): `Tests 9 failed | 1 passed (10)`, each `TypeError: store.getCursor is not a function` (the 10th is the no-cursor test, which guards the old signature).
GREEN: `npx vitest run tests/unit/renderer/state` exit 0, 2 files, 23 passed (13 new+old store tests plus the rest).

## Part B: project-actions.ts writeTo
Re-read fresh before editing: mtime 17:31:19 and 161 lines, unchanged between my first read and the edit, so no conflict with the P03 dev. Changes: `writeTo(path, project, at: HistoryCursor)` calls `markSaved(path, at)`; the `markUnsaved('edited during save')` branch is deleted. `markUnsaved` stays for `recoverProject`.

Tests (new file `project-actions-save-race.test.ts`, 4): edit_made_while_a_save_is_in_flight_stays_dirty_M1 (moved unchanged in intent) · edit_during_save_then_undo_once_equals_the_file_and_reads_clean_without_marker_entry · two_edits_during_save_then_undo_once_still_reads_dirty · edit_while_the_save_as_dialog_is_open_stays_dirty. They live in a new file because the old file would have passed 200 lines; the M1 test was removed from `project-actions.test.ts`.

RED (against the old workaround, before editing project-actions.ts), `Tests 2 failed | 2 passed (4)`:
- `edit_during_save_then_undo_once...`: `AssertionError: expected 'typed during the save' to be 'edited'` (undo removed the synthetic marker, not the user's edit).
- `two_edits_during_save_then_undo_once_still_reads_dirty` (dirty asserted first): `AssertionError: expected false to be true` (the reviewer's R1: reads clean though the file lacks two edits).
The other two pass on old and new code; the Save As dialog one pins that capturing the cursor in the callers (Ruling 2) does not regress the dialog case the old `project !== project` check covered.
GREEN: `npx vitest run tests/unit/renderer` exit 0, 100 passed. Negative control: setting `markSaved(path, at)` back to `markSaved(path)` makes 3 tests red (vitest exit 1); restored (line 109).

## Part C: derived-store M8
Original M8 (code-reviewer-261113-p01-scaffold-contract-ci.md): only `CACHE_MISS` is empty, wrap `toMediaUrl`, `known` never shrinks, add a stubbed-`api` test.
Changes: only `CACHE_MISS` clears the entry; any other error code sets `{ ...previous, error: { code, message } }` (last good URLs kept, flagged); `toMediaUrl`, `fingerprintKey` or a rejected `invoke` are caught into an `INTERNAL` error state, so `refreshOne` never rejects (`void refreshOne` from `job:done` and `Promise.all` in `refreshDerived` are safe); success replaces the entry and clears the error; `known` is an LRU capped at `KNOWN_ASSETS_LIMIT = 300` (a `job:done` hit counts as use). Added `getDerived(assetId)` (read accessor, also used by `useDerived`), needed to test without React.

Tests (12, `test_derivedStore_*`): refresh_success_stores_media_urls_and_numbers · refresh_CACHE_MISS_means_no_derived_file_and_clears_a_previous_value · refresh_other_error_surfaces_an_error_state_and_keeps_the_previous_urls · refresh_error_without_previous_value_is_an_error_state_not_empty · refresh_success_after_error_clears_the_error · refresh_relative_path_from_main_becomes_an_error_state_without_rejecting · refresh_rejected_invoke_becomes_an_error_state_without_rejecting · one_failing_asset_does_not_block_the_others · job_done_refreshes_a_known_asset_but_not_exports_or_unknown_assets · job_done_with_a_failing_refresh_leaves_no_unhandled_rejection · known_assets_are_bounded_oldest_unused_is_forgotten · known_assets_job_done_counts_as_use_so_a_busy_asset_survives_eviction.

RED (after adding only the `getDerived` accessor and the unused constant as seams), `Tests 8 failed | 4 passed (12)`:
- `expected undefined to deeply equal { …(2) }` (other error cleared the entry instead of flagging it)
- `expected undefined to be 'VALIDATION_ERROR'`
- `promise rejected "Error: toMediaUrl needs an absolute path,…" instead of resolving`
- `promise rejected "Error: channel closed" instead of resolving`
- `expected [ …(2) ] to deeply equal [ Array(1) ]` (x2, LRU: evicted asset still refreshed)
- unhandled-rejection test failed on the old code (the rejected invoke escaped); `one_failing_asset...` failed with the `toMediaUrl` throw.
GREEN: `npx vitest run tests/unit/renderer/state/derived-store.test.ts` 12 passed; full renderer run exit 0.

## Rulings
1. Ruling: the brief's "edit during save, then undo once must read dirty" is implemented as: undo once reads clean only when exactly one edit was made during the save (the project then equals the file; asserted `name === 'edited'`); with two or more edits it reads dirty. Reading dirty after undoing the single overlapped edit would be a false "unsaved" prompt · because the saved position is the cursor read before the write, which the reviewer's own proposal and the P03 dev's diff use · cost if wrong: one extra Save prompt after undo; flip by making `markSaved` mark `at` as unreachable (not what the reviewer asked).
2. Ruling: the cursor is captured in `saveProject`/`saveProjectAs` in the same tick as `project` and passed to `writeTo`, not captured inside `writeTo`. In Save As the project is captured before the file dialog; capturing in `writeTo` would call an edit made in the dialog clean (the old `project !== project` check caught that) · cost if wrong: two extra lines outside the strict M1 lines; the P03 dev should keep `writeTo`'s third argument when merging.
3. Ruling: `HistoryCursor` carries an `epoch`; `markSaved` ignores a token from a replaced or closed project (and a no-cursor `markSaved` on a closed project is now a no-op instead of setting `path`) · because ids restart at 0 on `load()`, so a stale id could mark the new project's position saved and overwrite its path · cost if wrong: a caller that relied on `markSaved` after `close()` setting `path` (none found, `rg markSaved src tests`).
- Also: `derived` entries are not evicted with `known` (a few strings per asset); only the refresh registry is bounded.

## Unresolved questions
1. Should the UI show `DerivedInfo.error` (e.g. a badge in the media bin)?
   - Khuyến nghị: yes, small follow-up ticket in the media-bin owner's files; until then an INTERNAL error shows as "no proxy yet", same as before, but no longer erases the last good URLs.
   - Hệ quả nếu chọn sai: if never shown, a persistent main-side failure (bad cache path, IPC down) is invisible to the user.
   - Độ tin cậy: 70%
2. Is a cap of 300 on `known` right for the largest MVP project?
   - Khuyến nghị: keep 300 (more than the 200-clip target); raise only if a project can hold more distinct assets.
   - Hệ quả nếu chọn sai: assets beyond the cap stop auto-refreshing on `job:done` until the next `refreshDerived` (import or project open), so their proxy appears late.
   - Độ tin cậy: 75%
3. Does the P03 dev's parallel round touch `writeTo`/`saveProject*`?
   - Khuyến nghị: before merging, diff `project-actions.ts` lines 104-137 against this report; keep the `at` parameter.
   - Hệ quả nếu chọn sai: a merge that reverts to `markSaved(path)` brings back R1 (3 tests go red, so it is caught).
   - Độ tin cậy: 85%

## Fix round 1 (R7 Medium, L6 Low; re-review 2)
Status: completed. All edits inside OWNED; nothing under src/main, out/ or docs touched. `project-actions.ts` was re-read before editing (mtime 17:57:55, 163 lines = my own last write, so the P03 dev had not changed it).

### R7: recover -> undo read clean
- `project-store.ts` (181 -> 191 lines): new `markDirty()` sets `savedCursor = { epoch, id: -1 }`. History ids start at 1 and `baseId` at 0, so no cursor equals it; no history entry is added; no-op when no project is open. Undo/redo cannot read clean; the next `markSaved(path[, cursor])` does.
- `project-actions.ts` (163 -> 158): `recoverProject` calls `projectStore.markDirty()`; the `markUnsaved` helper and its history marker are deleted. `rg markUnsaved src tests` now returns nothing.
- Tests: store (4, in `project-store-cursor.test.ts`): `markDirty_reads_dirty_without_a_history_entry`, `markDirty_stays_dirty_through_edit_undo_redo`, `markDirty_then_markSaved_reads_clean`, `markDirty_on_a_closed_store_changes_nothing`. Actions (3, new `project-actions-recover.test.ts`): `recover_opens_dirty_with_nothing_to_undo`, `recover_then_undo_still_reads_dirty_R7`, `recover_then_save_reads_clean_and_stays_clean_until_an_edit`.
- RED (before any change): `Tests 6 failed | 11 passed (17)`. The 4 store tests: `TypeError: store.markDirty is not a function`. `recover_opens_dirty_with_nothing_to_undo`: `AssertionError: expected { project: …, …(6) } to match object { dirty: true, canUndo: false, …(1) }` (the marker entry made `canUndo` true). `recover_then_undo_still_reads_dirty_R7`: `AssertionError: expected false to be true` (the reviewer's R7 on the old marker).
- GREEN: see below.

### L6: out-of-order `media:getDerived` answers
- `derived-store.ts` (97 -> 108): a request number per asset (`latestRequest` map plus `requestSeq`); `refreshOne` drops its result, error state included, when a newer request for the same asset started. The map entry is deleted when the asset leaves the `known` LRU, so it stays bounded (an in-flight answer for an evicted asset is dropped).
- Test (1): `test_derivedStore_refresh_answer_arriving_late_from_an_older_request_is_dropped_L6`. Two requests for one asset (different fingerprint, as after a relink), the older answer held back and released after the newer one.
- RED: `AssertionError: expected { Object (proxyUrl) } to deeply equal { Object (proxyUrl) }`, received `beto-media://local/cache/old.mp4` instead of `.../new.mp4`. `Tests 1 failed | 12 passed (13)`.

### Verification (run after the last edit)
- `npx vitest run tests/unit/renderer` exit 0, 13 files, 108 passed, 0 failed
- `npx tsc -p tsconfig.web.json --noEmit` exit 0
- `npx eslint src/renderer/state/project-store.ts src/renderer/state/derived-store.ts src/renderer/features/project/project-actions.ts tests/unit/renderer/state tests/unit/renderer/project` exit 0
- Not run: build, `tsconfig.node.json`, e2e (`tests/e2e/project/recovery.spec.ts` asserts the recovered project counts as unsaved, which still holds, but I did not run it).

### Ruling
- Ruling: `markDirty()` as a store method rather than a `load(..., { unsaved })` option · because the reviewer offered either, and recover already calls `loaded()` first, so one extra call keeps `load`'s signature unchanged · cost if wrong: two commits (two listener wakeups) on recover instead of one, harmless.

### Note
- `tests/unit/renderer/state/derived-store.test.ts` is now 220 lines (project-store-cursor 173). The 200-line rule is for code files; split it (listener and ordering describes into their own file with the duplicated mock harness) if the reviewer wants test files under 200.

### Unresolved questions
1. Split `derived-store.test.ts` (220 lines) now?
   - Khuyến nghị: not now; it is one cohesive file and the rule targets code files. Split when the next test lands there.
   - Hệ quả nếu chọn sai: a reviewer flags the size again (a Low), or a split duplicates the ~25-line mock harness.
   - Độ tin cậy: 65%
2. Should the e2e `recovery.spec.ts` be re-run before P05?
   - Khuyến nghị: yes, once, by the tester (needs a test-hooks build; I was told not to build). The unit tests cover the store and the action, not the Electron close guard.
   - Hệ quả nếu chọn sai: a close-guard regression on recovered projects could pass unit tests unseen.
   - Độ tin cậy: 80%
