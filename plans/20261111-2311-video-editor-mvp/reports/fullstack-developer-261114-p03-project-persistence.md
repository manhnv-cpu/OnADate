## Summary
- Report: /Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/reports/fullstack-developer-261114-p03-project-persistence.md
- Phase: phase-03-project-persistence-autosave-recent · Plan: plans/20261111-2311-video-editor-mvp · Status: completed (see Deferred for 3 gaps, none block AC-001/002/003/004/041)
- Tasks (phase Todo list): atomic write: done · migrations: done · open/save + asset resolve: done · autosave/recovery: done · settings/recent: done · IPC: done · UI start/new/recovery/close guard: done · e2e AC-001/002/004/041: done
- Files changed: all within OWNED: yes. The repo is not a git repo, so there is no `git status`; I list paths from my own writes.
  - Modified (were P01 stubs): `src/main/project/project-ipc.ts`, `src/main/settings/settings-ipc.ts`, `src/renderer/features/project/index.tsx`.
  - New main: `src/main/project/{atomic-write,io-errors,asset-resolver,project-file-service,autosave-service,project-commands}.ts`, `src/main/settings/{json-file,settings-store,recent-projects}.ts`.
  - New shared: `src/shared/project-migrations/index.ts`.
  - New renderer: `src/renderer/features/project/` — `create-new-project`, `needs-save`, `autosave-scheduler`, `project-ui-store`, `project-actions`, `use-autosave`, `use-close-guard`, `use-project-shortcuts`, `toolbar-actions`, `test-hooks`, `StartScreen`, `NewProjectDialog`, `RecentList`, `RecoveryPrompt`, `CloseGuardDialog`, `project.css`, `locales/{vi,en}.json`.
  - New tests: `tests/unit/main/project/{atomic-write,project-file-service,autosave-service,settings-and-recent,project-commands-open,project-commands-save-recovery}.test.ts` plus `command-fixtures.ts`; `tests/unit/shared/project-migrations.test.ts`; `tests/unit/renderer/project/{create-new-project,autosave-scheduler,needs-save}.test.ts`; `tests/e2e/project/{new-save-open,recovery,recent,project-trust,close-guard}.spec.ts` plus `project-helpers.ts`.
  - All new code files are under 200 lines. Test files over 200: `project-file-service.test.ts` (229).
- Typecheck: `npm run typecheck` exit 2. Both errors are in P04 files that were mid-edit: `tests/unit/main/media/fingerprint.test.ts:48,50` (TS2532). My scope is clean: `tsc -p tsconfig.web.json` exit 0, and `tsc -p tsconfig.node.json` filtered to exclude `media/`, `ffmpeg/` and `integration/media` prints nothing.
- Lint: `npm run lint` exit 1. Both errors are P04 files: `src/main/ffmpeg/ffmpeg-spawn-policy.ts:54:47` (no-useless-escape) and `src/main/media/probe.ts:3:16` (unused `ok`). `eslint` on all my paths exits 0.
- Tests: `npm run test:unit` exit 0, 41 files, 428 passed, 0 failed. `env -u ELECTRON_RUN_AS_NODE npm run test:e2e` exit 0, 59 passed, 0 failed, including my 13 project specs (the build step ran as part of it).
- Not run: `npm run build`, `ffmpeg:build`, `fixtures:gen` (told not to). `test:integration` and `test:golden` are not in the requested verify list.
- RED evidence (all captured in this session):
  - Unit: every new test file was first run with the module missing and failed on import ("no tests", the import error): atomic-write, project-migrations, project-file-service, autosave-service, project-commands, settings-and-recent, create-new-project, autosave-scheduler, needs-save. Each then passed after its implementation.
  - Mutation check for M9: I removed `guard.allowWrite(canonical)` in `project-commands.ts` and 5 tests failed, including `test_projectCommands_open_dialog_picked_project_gets_write_grant_so_save_works_M9`. The code was restored (diffed identical), then 75/75 passed.
  - E2E: the specs were written after the UI, so there was no RED before step 7. To get one, I temporarily put the P01 placeholder back in `features/project/index.tsx`. `test_newProject_9x16_...` then failed at `waiting for getByRole('dialog', { name: 'Màn hình bắt đầu' })`, 1 failed. I restored the file and it passed. The first full e2e run also had 5 failures, all test-harness bugs fixed in the specs (save race, aria-label selector, `app.close()` blocked by the close guard).
- Contract: no change to `src/shared/ipc-contract.ts` or `ipc-schemas.ts`. New internal API only: `migrateToCurrent(doc, registry?, current?)`, `RecentLike`, `createProjectCommands`.
- Rulings: see below.
- Needs outside OWNED: none. No path-guard change was needed: I use only `allowRead/allowWrite/resolveAllowed/clearGrants/canonicalPath/createPathGuard`. I did not use `isReadInput`.
- New dependencies: none. `immer` and `ajv` were already in `package.json`.
- Unblocks: P06 (relink) can read `missingAssetIds` from `project:open`, and from `projectUi.get().missingAssetIds` in the renderer. P04 and P05 can call `readSettings()` after `registerSettingsIpc` has run.
- Deferred / known gaps: see the end of this file.

## Success criteria and AC to evidence

| Item | Evidence |
|---|---|
| Unit command from the phase: `test:unit -- tests/unit/main/project tests/unit/shared/project-migrations.test.ts` | PASS: 75 + 15 tests within the 428/0 full run |
| `test:e2e -- tests/e2e/project` | PASS: 13 passed in 16.1 s, then 59 passed in the full run |
| AC-001 new 9:16 30 fps project is saved with the right shape | e2e `test_newProject_9x16_30fps_saved_json_has_schemaVersion1_1080x1920_fps30` reads the JSON on disk: schemaVersion 1, 1080x1920, fps 30, tracks `video,video,audio,audio,text,subtitle`. Unit `test_createNewProject_*` (7). The preview-canvas check is replaced, see gap 1. |
| AC-002 save then open is deep-equal | Unit `test_projectService_save_then_open_10clips_3text_20cues_2transitions_deep_equal`. E2E `test_project_reopen_after_restart_deep_equal` (restart on the same userData, open via the start screen, `getProject` equals the pre-save project). |
| AC-003 newer schema is never written | Unit `test_projectService_open_newer_schema_returns_PROJECT_SCHEMA_UNSUPPORTED_file_bytes_unchanged` (sha256 before and after, no extra files). Unit `test_projectService_save_over_a_newer_schema_file_is_refused_bytes_unchanged`. E2E `test_project_open_newer_schema_is_refused_and_gets_no_write_grant`. |
| AC-004 SIGKILL after autosave offers recovery | E2E `test_app_sigkill_after_autosave_offers_recovery_loses_le_30s`. Edit 1, wait for `lastAutosaveAt`, edit 2, SIGKILL, relaunch, prompt appears, restore, name equals edit 1. It asserts the stored interval is <= 30 and edit-to-autosave <= 30 s. E2E `test_recovery_discard_removes_the_offer_for_good`. |
| AC-041 deleted recent is marked and removable | Unit `test_recent_list_marks_deleted_file_exists_false`. E2E `test_recentScreen_3_projects_one_deleted_marked_not_found_and_removable` (3 saved, 1 deleted, restart, flagged and open button disabled, removed, still removed after another restart). |
| AC-040 (open part): 200 clips in main <= 1 s | `test_projectService_open_200clips_le_1000ms` passes in 23 ms (200 assets, 100 of them present on disk). |
| Atomic write, ENOSPC and EACCES mapping | `atomic-write.test.ts` (7): crash before rename keeps the old file and leaves no `.part`; ENOSPC maps to DISK_FULL; a planted symlink at the temp name is not followed; a symlink target is replaced, not written through; `exclusive` never replaces an existing file. |
| Migration chain | `project-migrations.test.ts` (15): v1 fixture unchanged, injected chain applies in order, newer returns UNSUPPORTED, a throwing step returns MIGRATION_FAILED, a gap in the chain, the input is not mutated. |
| Backup `<name>.v<N>.bak.json` before the first write after migration | `test_projectService_first_save_after_migration_writes_bak`: the backup holds the original bytes, a second save does not overwrite it, and the live file becomes v1. |
| Autosave, manual save removes the record, recover runs migrations | `autosave-service.test.ts` (10). |
| Settings: autosave over 30 returns VALIDATION_ERROR, corrupt file resets defaults, recent capped at 20 | `settings-and-recent.test.ts` (22). |

## Security Considerations map

| Requirement | Where | Test |
|---|---|---|
| `resolveAllowed` and use only the returned path | `project-commands.ts` (`authorizeRead`, `save`, `autosave`) | `test_projectCommands_save_through_a_symlink_writes_the_canonical_file_not_the_link_name`; e2e trust specs |
| `O_NOFOLLOW` plus `fstat().isFile()` on every read | `readRegularFile` in `project-file-service.ts` | `test_projectService_open_a_symlink_is_refused_O_NOFOLLOW`; size cap with `test_projectService_open_file_over_the_size_cap_...` |
| Temp siblings opened `O_EXCL\|O_NOFOLLOW`, then rename; the temp name is derived by main | `atomic-write.ts` | `test_atomicWrite_planted_symlink_at_the_temp_name_is_not_followed` |
| N-01 overwrite rule | The dialog layer (`checkSaveTarget`, read-only, not mine) refuses an appended-extension collision. In `project:save` the canonical target must be write-granted AND end in `.beto.json` (`hasExtension`). | `test_projectCommands_save_refuses_a_target_that_is_a_symlink_to_a_non_project_file_N01`; `..._save_to_a_write_granted_non_project_extension_is_refused`; e2e `..._save_to_a_path_without_write_grant_is_denied_and_creates_nothing` |
| M9: `project:open` allows write on the validated file | `open` calls `allowWrite` only after validation succeeds | `test_projectCommands_open_dialog_picked_project_gets_write_grant_so_save_works_M9`; e2e `..._grants_write_on_exactly_that_file_M9`; no grant for a newer schema (unit and e2e) |
| Recent list trusted only from main | `RecentLike.has`; entries are added only after a successful open or save, with the canonical path; the renderer can only call `recent:remove` | `..._open_from_recent_list_is_allowed_only_for_a_path_main_stored`; e2e `..._open_path_never_granted_nor_in_recent_is_denied`; e2e `..._open_from_recent_after_restart_needs_no_dialog` |
| `clearGrants` on close | `project:open` and `project:recover` call `clearGrants` after validation, then grant the new project. A failed open keeps the current grants. The window `closed` handler (P01) already clears them. | `..._open_clears_the_previous_projects_grants_...`; `..._open_failure_keeps_the_current_projects_grants` |
| `.beto.json` only | `hasExtension(canonical, PROJECT_EXTENSIONS)` in open and save | `..._open_plain_json_is_refused_even_with_a_read_grant`; e2e `..._plain_json_is_refused_even_after_a_dialog_pick` |
| Canonical (not raw) comparison for recent | `recent.has(canonicalPath(p))`; `recent:remove` matches the raw or the canonical string | `..._recent_path_reached_through_a_symlink_is_granted_on_the_canonical_file_only` |
| Logs carry no text | No project text goes to `log.*`. JSON parse errors are not forwarded (the Node message quotes content). `details` holds errno codes and schema paths only. | `test_projectService_open_invalid_json_returns_PROJECT_PARSE_ERROR_without_echoing_content` |
| Asset entries cannot widen reads | Media found on open is granted only through `vetMediaPaths` (media extension, regular file, canonical) | `test_projectService_open_asset_with_non_media_extension_is_missing_and_never_granted` |

## Rulings
- Ruling: a missing, unreadable or non-project file on `project:open` maps to `IO_PERMISSION_DENIED` with `details.reason` set to the errno or a reason like `not-granted` or `extension` · because the contract names only `IO_*` and the sole such code is `IO_PERMISSION_DENIED` · cost if wrong: the UI shows the permission message for a missing file. The recent list marks missing files first, so this is rare.
- Ruling: `writeSettings(patch)` returns `Result<AppSettings>`, not `Promise<AppSettings>` as the phase interface says · because the phase tests need a typed `VALIDATION_ERROR` and the repo rule is no throw across IPC · cost if wrong: a P04/P05 caller that expected a bare value needs an `.ok` check.
- Ruling: `tests/fixtures/projects/v1-basic.json` was not created · because `tests/fixtures/**` is not in OWNED; `test_migrations_v1_fixture_validates_unchanged` builds a v1 document from `makeProject`/`makeAsset`/`makeTrack`/`makeClip` instead · cost if wrong: add the file and point the test at it.
- Ruling: the temp name is `<name>.<12 hex>.part`, not a fixed `.part` · because under `O_EXCL` a leftover from a crashed write would block every later save · cost if wrong: none seen. A crash can leave an orphan `.part`; no cleanup sweep exists.
- Ruling: the backup is decided at save time (the file on disk has `schemaVersion` below current), not tracked at open. It is named `<stem>.v<N>.bak.json` (stem without `.beto.json`) and published with `link(2)` so it never replaces an existing backup · because that is stateless, and "Save As" elsewhere correctly makes no backup · cost if wrong: a rename convention change.
- Ruling: `project:save` refuses to overwrite an on-disk project whose `schemaVersion` is above the app's (`PROJECT_SCHEMA_UNSUPPORTED`) · because AC-003 says a newer file is never written "under any path" · cost if wrong: the user cannot "Save As" over a v2 file they confirmed Replace on.
- Ruling: on `project:recover`, write is granted for the autosave's `originalPath` only if that canonical path is in the recent list. The renderer falls back to Save As on `IO_PERMISSION_DENIED`. A recovered project is marked unsaved by a `recover` command that refreshes `updatedAt`, because the store's `load()` always resets `dirty` and has no `markDirty` · cost if wrong: one extra undo entry named "recover".
- Ruling: `project:autosave` stores `originalPath` only when it is currently write-granted, else null · because the autosave file is main-owned and later feeds a grant decision · cost if wrong: a recovered project loses its link to the original file (it then goes through Save As).
- Ruling: asset lookup resolves `relativePath` against the project folder and rewrites `originalPath` to the found canonical path in memory only (the saved file changes on the next save) · cost if wrong: a saved file gains the new absolute path.
- Ruling: `needsSave` is `project !== null && dirty`, so a pristine new project does not prompt on Open or New · cost if wrong: the user loses an empty untitled project, which has nothing to lose.
- Ruling: `migrateToCurrent` has an optional third parameter `current` (default `CURRENT_SCHEMA_VERSION`), added so the multi-step chain test can run while v1 is the only version · cost if wrong: none.
- Ruling: the autosave clock starts at the first unsaved edit and is not postponed by later edits (Risk Assessment: do not use a fixed interval), with one save at a time and a retry at the next interval on failure · cost if wrong: none.
- Ruling: e2e `afterEach` kills the app (`disposeApp`) because a dirty project deliberately blocks `app.close()` through the close guard. A graceful close is used only where a restart needs a clean project · cost if wrong: none.
- Ruling: the e2e test hooks I added are `getProject`, `lastAutosaveAt` and `renameProject`. `loadProject` already existed in `main.tsx` (P01), so I did not re-register it · because e2e needs some edit to dirty a project and P03 has no editing UI.

## Deferred / known gaps
1. AC-001 canvas check: "preview canvas is vertical (`width < height`)" is not testable because `features/preview` is still the P01 placeholder with no canvas. The e2e asserts `getProject().settings.width < height` and the on-disk JSON instead.
2. Closing the project by `Cmd+N`: IPC contract v2 has no `project:close`, so the previous project's grants end only on the next `project:open`/`project:recover`, or when the window closes. Between `Cmd+N` and the next open the old media stay readable. This needs a contract change (not mine).
3. The real window-close flow through macOS (red button or Cmd+Q) is tested only by dispatching `beforeunload` in the page, plus the modal. It relies on Electron cancelling the close when `beforeunload` is prevented. The native flow was not driven in e2e.
4. A project with `missingAssetIds` shows no UI yet (P06 relink). The ids are stored in `projectUi.get().missingAssetIds`.
5. Not done: orphan `.part` cleanup after a hard crash; autosave of an invalid in-memory project retries each interval and shows "Autosave failed".

## Unresolved questions
1. Should a recovered project's Ctrl+S overwrite its original file, or always go through Save As?
   - Khuyến nghị: keep the current rule: overwrite only when the original is in the main-owned recent list, otherwise Save As.
   - Hệ quả nếu chọn sai: if you want always-overwrite, the autosave `originalPath` would be trusted without the recent check, and a tampered userData autosave could target any path with a `.beto.json` name. If you want always-Save-As, users lose one click on every recovery.
   - Độ tin cậy: 70%.
2. Add a `project:close` channel (contract v3) so New/Close can call `clearGrants()` at once (gap 2)?
   - Khuyến nghị: yes, a small `project:close {}` handled in `project-commands.ts` plus a renderer call in `createProject()`. The effort is under an hour once docs and the contract owner agree.
   - Hệ quả nếu chọn sai: without it, the grants of an abandoned project linger until the next open (read-only media grants and one write grant on that project file).
   - Độ tin cậy: 80%.
3. Should `project:save` also refuse an existing `.beto.json` whose `id` differs from the project being saved (guards a "Save As" Replace onto another project)?
   - Khuyến nghị: not for MVP, because the OS panel already asks "Replace?" for the typed name and the dialog layer covers the appended-extension case (N-01).
   - Hệ quả nếu chọn sai: a user could overwrite a different project after confirming the OS prompt. That is normal editor behaviour.
   - Độ tin cậy: 75%.

## Fix round 1
Source: `reports/code-reviewer-261114-p03-project-persistence.md`. Owner decisions of 2026-11-14 applied: H1 route 1 fixed; H1 route 2 accepted and documented; Q1 kept; Q2 not added; Q3 not added. All edits are inside the OWNED paths. I did not touch `src/main/{media,ffmpeg,jobs,cache}/**`, security, dialog, docs, plan files or the store.

### Verification (scoped, run after the last edit)
- `npx eslint <src/main/project, src/main/settings, src/renderer/features/project, src/shared/project-migrations, tests/unit/main/project, tests/unit/renderer/project, tests/unit/shared/project-migrations.test.ts, tests/e2e/project>`: exit 0.
- `npx tsc --noEmit -p tsconfig.web.json`: exit 0. `npx tsc --noEmit -p tsconfig.node.json`: exit 0. P04 happened to compile at this moment.
- `npx vitest run --project unit tests/unit/main/project tests/unit/renderer/project tests/unit/shared/project-migrations.test.ts`: exit 0, 13 files, 139 passed, 0 failed (was 111).
- `npm run test:unit` (full): exit 0, 46 files, 474 passed.
- `BETO_TEST_HOOKS=1 npx electron-vite build`: exit 0. `env -u ELECTRON_RUN_AS_NODE npx playwright test tests/e2e/project --project=e2e`: exit 0, 17 passed (was 13).
- **`out/` now holds a test-hooks build** (`BETO_TEST_HOOKS=1`). Do not package from it.
- Type-safety scan on my paths: 3 HIGH "empty object {}" hits, all literal `{}` values (for example `cond ? { reason } : {}`), not the type. No CRITICAL.
- New code files are under 200 lines. `project-file-service.test.ts` is now 188, with `project-file-service-errors.test.ts` (56) split off (L10).

### Findings
| Finding | Test (name) | RED before the fix | GREEN |
|---|---|---|---|
| H1 route 1 | `test_projectCommands_recover_does_not_grant_media_the_renderer_named_in_an_autosave_H1` (the reviewer's PoC); `..._does_not_trust_a_hand_written_grantedMedia_for_other_files_H1`; `test_autosave_record_stamps_only_media_main_had_granted_H1`; the existing recover-media test now autosaves through `commands.autosave` after `allowRead` | `expected '/private/var/folders/...' to be null` (the grant existed), `expected [] to deeply equal [Array(1)]`, `expected undefined to deeply equal [Array(1)]` | 139/139 scoped, exit 0 |
| M1 | `test_projectActions_edit_made_while_a_save_is_in_flight_stays_dirty_M1`; control `..._save_with_no_edit_during_the_call_marks_the_project_clean` | `expected false to be true` (dirty was false) | same run |
| M2 | `test_projectCommands_autosave_in_flight_then_manual_save_leaves_no_autosave_M2` (gated autosave writer through a new `autosaveWriter` seam, so a late write reproduces the race); `test_projectCommands_recover_does_not_grant_write_when_the_original_was_saved_after_the_autosave_M2` | the in-flight test failed with the seam and no queue (a stale record was left in the autosave dir); the recover test failed with `expected '/private/var/...' to be null` | same run |
| M3 | unit: `test_projectActions_guardUnsaved_discard_proceeds_but_defers_the_autosave_delete_M3`; `..._discard_then_new_project_dialog_cancelled_keeps_the_autosave_M3`; `..._discard_then_failed_open_keeps_the_autosave_M3`; `..._discard_then_recover_failure_keeps_the_autosave_M3`; controls `..._new_project_created_deletes_...` and `..._successful_open_deletes_...`. e2e: `test_closeGuard_discard_then_cancelled_new_project_keeps_the_autosave_M3` | 4 unit failed (`expected ['project:discardRecovery'] to deeply equal []`, `cancelNewProject is not a function`, ...). The e2e was added after the fix, with no RED run. | unit exit 0; e2e 17/17 |
| M4 | `test_recent_add_when_the_list_cannot_be_read_keeps_the_file_and_reports_the_error_M4` (chmod 000); `test_recent_corrupt_file_is_moved_aside_before_the_next_add_overwrites_it_M4` | both failed (the old code swallowed the error and overwrote the list; no `.corrupt` file) | same run |
| M5 | `test_autosave_listRecovery_prunes_records_older_than_ttl_and_beyond_the_count_cap_M5` | `expected [ …(50) ] to deeply equal ArrayContaining` (55 + 1 old records were all kept) | same run |
| M6 | New `tests/unit/renderer/project/project-actions.test.ts` (15 tests): Ctrl+S denied falls back to Save As; no path goes to Save As; a `DISK_FULL` save does not fall back; the five `guardUnsaved` branches. E2E in `close-guard.spec.ts`: `..._save_branch_writes_the_file_and_closes_the_window`, `..._discard_branch_closes_without_saving_and_deletes_the_autosave`; in `recovery.spec.ts`: `test_recovery_ctrl_s_on_a_project_whose_original_is_not_in_recent_asks_where_to_save` | The Save As fallback and most `guardUnsaved` tests describe existing behaviour and passed straight away. Only the M1/M3 ones were RED. The e2e specs were not run before the fix. | unit exit 0; e2e 17/17 |
| L1 | `test_projectCommands_open_recent_entry_with_a_non_project_extension_gets_no_read_grant_L1` | `expected '/private/var/...' to be null` | same run |
| L3 | `test_atomicWrite_directory_sync_failure_after_the_rename_does_not_report_the_write_as_failed_L3`; `..._exclusive_temp_unlink_failure_after_the_link_does_not_report_failure_L3` | both rejected with `EIO` although the file was already published | same run |
| L5 | `test_projectCommands_failed_save_logs_channel_and_errno_without_the_path_L5`; `..._failed_open_logs_channel_and_code_L5` | `expected "warn" to be called with arguments: ['project io failed', …]` | same run |
| L11 | `needsSave` now takes `Pick<ProjectState, 'project' | 'dirty'>`; `needs-save.test.ts` calls updated | compile-level (excess-property check), no behavioural RED | tsc web exit 0 |
| L10 | Split `project-file-service.test.ts` (229 to 188) | n/a | same run |

### What changed
- **H1**
  - `writeAutosave(dir, project, originalPath, grantedMedia = [])` stores `grantedMedia`.
  - `commands.autosave` fills it from `guard.resolveAllowed(asset.originalPath, 'read')`, so it is never taken from the project text.
  - `readAutosave` re-grants an asset only if its canonical path is in the record's list; other assets are reported missing, and a record without the field grants nothing.
  - The H1 route 2 policy comment is at `switchProject` in `project-commands.ts`.
- **M1**
  - `writeTo` calls `markSaved`, then, if `projectStore.getState().project !== savedProject`, applies a `markUnsaved` command (it refreshes `updatedAt`). The store is not mine, so this is a workaround.
  - **Residual:** undoing that one marker entry returns the cursor to the saved one, so the project reads "clean" although the during-save edits are not in the file. This is a rare sequence: edit during the save window, then undo exactly once.
  - Proposed store diff (P01 owner), which removes the workaround: `getCursor(): number` returns `cursor()`; `markSaved(filePath, savedCursor = cursor())` sets `savedCursor = savedCursor`; the renderer reads `getCursor()` before `invoke` and passes it to `markSaved`.
- **M2**
  - A per-project promise queue (`serialFor`) wraps `save`, `autosave` and `discardRecovery`.
  - `recover` grants write on the original only if it is in recent and its mtime is not later than the autosave's `savedAt`.
- **M3**
  - "Bỏ" sets `pendingDiscardId`. `commitDiscard()` runs after the replacement succeeds (project created, opened, recovered, or window close). `dropPendingDiscard()` runs on cancel or failure.
  - `createProject` is now async; `cancelNewProject()` is used by the dialog (Esc and Cancel).
- **M4**
  - `load()` rethrows read errors and moves a damaged file to `<file>.corrupt` before it can be overwritten. `list` and `has` log the error and fall back to empty; `add` and `remove` propagate it (the callers already log).
- **M5**
  - Retention is at most 50 records and none older than 30 days (`MAX_AUTOSAVE_RECORDS`, `AUTOSAVE_TTL_MS`). `listRecovery` stats each name, prunes, then reads only the survivors. Foreign files are never touched.
- **L1** The extension check now runs before the recent-path read grant.
- **L3** `writeFileAtomic` logs a `syncDir` or temp-unlink failure after publish instead of throwing.
- **L5** Every failed `project:*` result logs `project io failed` with `{ channel, code, reason? }`, no path.
- **Left alone as instructed:** L2, L4, L7, L8, and L6 (PM's doc change).

### Not covered / residuals
- The M1 workaround residual above.
- `listRecovery` still reads each surviving record in full. At most 50 records, but each can be large.
- The three new e2e specs (M3 cancel, close-guard Save and Discard, recovery Ctrl+S fallback) were added after the fix, with no RED run. Their RED counterparts are the unit tests.

### Unresolved questions
1. Should the store owner add `getCursor()` and `markSaved(path, cursor)` now to retire the M1 workaround?
   - Khuyến nghị: yes, in the next P01-owned change (about 6 lines plus one store test), and then delete `markUnsaved('edited during save')` in `writeTo`.
   - Hệ quả nếu chọn sai: the workaround stays. It costs one extra undo entry per overlapped save, plus the rare undo-once residual above.
   - Độ tin cậy: 80%.
2. Is the 30-day, 50-record autosave retention what you want?
   - Khuyến nghị: keep it; a recovery offer older than a month is more likely noise than work to rescue.
   - Hệ quả nếu chọn sai: a user who was away more than 30 days loses an unsaved session's offer. Raising the TTL costs only disk space.
   - Độ tin cậy: 70%.
3. Should the recent list also be backed up before every write, not only when it is damaged (M4)?
   - Khuyến nghị: no for the MVP; read errors now propagate and a damaged file is kept as `.corrupt`.
   - Hệ quả nếu chọn sai: a bug that writes a valid but wrong list is not recoverable. Low impact, since it is a convenience list.
   - Độ tin cậy: 75%.

## Fix round 2 (security audit S-01..S-05, re-review R3/R4/R5, settings interface for P04)

Status: completed. New tests: `tests/unit/main/project/{project-audit-fixes,recent-hardening,settings-snapshot}.test.ts` (all RED first: 20 failed, see below).

RED run (before any source edit): `npx vitest run --project unit <the 3 files>` -> 20 failed (S-01 `expected { ok: true } to match { ok: false }`, S-05 `expected [] to deeply equal [ Array(1) ]`, S-02 `expected [ ...(51) ] to have a length of 50`, S-03 `warn not called with { reason: 'EACCES' }`, S-04 `expected 1500422 to be less than 10000`, R3 `expected [ {...} ] to deeply equal []`, `removeRecentResult is not a function`, `snapshot/onChange is not a function`).

| Finding | Test (file) | Fix |
|---|---|---|
| S-01 | `test_projectCommands_open_project_reachable_only_through_a_folder_grant_is_denied_and_not_remembered_S01` (+ `..._folder_granted_project_that_main_remembers_still_opens_S01`) (project-audit-fixes) | `authorizeRead` accepts a grant only if `guard.isReadInput(granted)` or write-granted, else falls to the recent check. `isReadInput` added to `Guard` and to `project-ipc.ts` |
| S-05 / R5 | `test_projectCommands_autosave_does_not_stamp_media_readable_only_through_a_folder_grant_S05` | autosave stamps only `isReadInput` paths; R5 comment rewritten at the stamp site |
| S-02 | `..._record_over_the_size_cap_is_refused_and_nothing_is_written_S02`, `..._new_project_when_50_records_exist_evicts_the_oldest_at_write_time_S02` | `writeAutosave(..., limits?)`: > 64 MiB (same as read cap) -> `VALIDATION_ERROR` `{reason:'too-large'}`; a new id at 50 records evicts the oldest (+ TTL) first; rewrite of an existing id evicts nothing |
| S-03 | `..._recent_add_failure_logs_errno_without_a_path_S03`, `..._autosave_not_removed_after_save_logs_errno_without_a_path_S03`, `test_recent_removeRecentResult_maps_a_failure_to_a_typed_error_and_logs_errno_only_S03` | the 3 log sites log `{ reason: errnoCode(err) }`; `recent:remove` now goes through `removeRecentResult` (try/catch + `mapIoError`) |
| S-04 | `test_recent_add_truncates_a_huge_name_so_the_file_stays_under_the_read_cap_S04`, `test_recent_second_damaged_file_does_not_replace_the_first_moved_aside_copy_S04` | name clamped to 256 code points on add and on read; `.corrupt` copy is first-only |
| R3 | `test_recent_list_from_a_newer_version_is_kept_aside_not_overwritten_R3`, `..._without_a_schemaVersion_is_treated_as_unknown_and_kept_aside_R3` | `parseList`: version 1 read; newer -> `<file>.v<N>.bak`; missing/invalid -> `.corrupt` (never overwritten) |
| R4 | `test_autosave_listRecovery_deletes_a_record_older_than_the_ttl_even_when_far_below_the_cap_R4` | 3 records + foreign `.json` + `.txt`; mutation check: removing `o.now - r.mtime <= o.maxAgeMs` turns it RED (1 failed), restored afterwards. The old M5 test now covers only the count cap (`..._beyond_the_count_cap_at_startup_M5`, writes with `{maxRecords: 1000}` because write-time eviction now exists) |
| P04 interface | `settings-snapshot.test.ts` (8 tests) | `settings-store.ts`: `getSettingsSnapshot(): AppSettings` (sync copy; defaults before `configureSettings`; loaded synchronously from disk via new `readJsonFileSync` in `json-file.ts`; replaced after each successful write) and `onSettingsChanged(listener): () => void` (fires after each successful write only; a throwing listener is logged and ignored; module-level listeners survive `configureSettings`). Per-store `snapshot()` / `onChange()` back them. |

GREEN:
- `npx vitest run --project unit tests/unit/main/project tests/unit/renderer/project tests/unit/shared/project-migrations.test.ts` -> 17 files, 165 passed (exit code line not captured by my pipe, the summary line is the evidence).
- `npx eslint <my src + test paths>` exit 0. `tsc -p tsconfig.web.json` exit 0.
- `tsc -p tsconfig.node.json` exit 2: only 2 errors, both in P04's `tests/unit/main/jobs/{cancel-on-quit,job-runner-limits}.test.ts` (not mine, not touched). None in my paths.
- `npm run test:unit` exit 1: 528 passed, 1 failed + 1 file failed to load, both in `tests/unit/main/jobs/*` (P04 in progress). Everything else passes.
- `BETO_TEST_HOOKS=1 npx electron-vite build` exit 0 (out/ now holds a TEST-HOOKS build). `env -u ELECTRON_RUN_AS_NODE npx playwright test tests/e2e/project --project=e2e` exit 0, 17 passed.

Untouched as instructed: `markUnsaved('edited during save')` in `project-actions.ts`, `project-store.ts`, `derived-store.ts`, `src/main/security/**`, P04 paths. Files <= 200 lines (autosave-service 171, project-commands 173).

Behaviour notes:
- Ruling: S-01 also lets a write-granted file through `authorizeRead` · because a saved/opened project owns a write grant · cost if wrong: none observable, write grants only come from project:open / dialogs.
- Ruling: size cap = 64 MiB, same as the read cap · because anything written must be readable back · cost if wrong: a 30-64 MiB autosave stays large; lower it in one constant.
- Ruling: after S-05, media the user relinked through a folder is not restored by recovery after a restart (reported missing, relink again) · because owner decision D3 · cost if wrong: one extra relink after a crash.
- P04 can import `getSettingsSnapshot` / `onSettingsChanged` from `src/main/settings/settings-store.ts` now.

### Unresolved questions
1. Should `recent-projects.json` get a timestamped backup name instead of first-only `.corrupt`?
   - Khuyến nghị: keep first-only (nothing grows without bound).
   - Hệ quả nếu chọn sai: a user with two separate corruptions loses the second one's bytes (the list only holds convenience data).
   - Độ tin cậy: cao.
2. `npm run test:unit` and `tsc -p tsconfig.node.json` are red because of P04's in-progress jobs tests. Re-run the full gate after P04 lands.
   - Khuyến nghị: gate the merge on the full run once P04 is done.
   - Hệ quả nếu chọn sai: a regression from my change in another folder would hide behind the P04 failures (I saw none: the other 528 pass).
   - Độ tin cậy: cao.

### Fix round 2 addendum: T-024 change to project-actions.ts
Round 2 did not edit `src/renderer/features/project/project-actions.ts`. Read after the coordinator's note: `writeTo(path, project, at)` calls `projectStore.markSaved(path, at)` (line 109), no `markUnsaved('edited during save')` left. Checks: `npx vitest run --project unit tests/unit/renderer` exit 0, 12 files, 100 passed; `npx eslint src/renderer/features/project` exit 0; `tsc -p tsconfig.web.json` exit 0. M1 residual is closed by T-024.

## Fix round 3 (re-audit 1: N-01, N-02; re-review 2: L1-L5, L7, L8)

Status: completed. All Low. Touched only `src/main/project/autosave-service.ts`, `src/main/settings/{recent-projects,settings-store}.ts` and three new test files `tests/unit/main/project/{project-round3-fixes,recent-round3,settings-round3}.test.ts`. No renderer, jobs, media, cache, out/ change; no build.

RED run before any source edit: `npx vitest run --project unit <the 3 files>` -> 5 failed, 8 passed:
- N-01: `expected 69 to be less than or equal to 50`; L8: `expected 200 to be less than or equal to 50`
- N-02: `expected 155.163875 to be less than 50` (ms)
- L7 (add and remove): `promise resolved "undefined" instead of rejecting`
The other 8 test already-correct behaviour (L1, L2, L3, L4, L5, plus N-02 astral edge, rewrites of one id); each was proven by a single-line mutation instead (below).

| Item | Test | Fix / evidence |
|---|---|---|
| N-01 + L8 | `test_autosave_concurrent_new_ids_never_exceed_the_record_cap_N01` (50 on disk + 20 parallel), `test_autosave_200_parallel_new_ids_from_empty_never_exceed_the_record_cap_L8` (200 parallel), `test_autosave_parallel_rewrites_of_one_id_keep_a_single_record_and_evict_nothing_else` | `autosave-service.ts`: `queueFor(dir)` = one `createSerialQueue()` per directory; `makeRoom` + `writeFileAtomic` run inside it. RED 69 / 200 files -> GREEN <= 50 |
| N-02 | `test_recent_add_clamps_a_huge_name_without_spreading_it_N02` (20M chars, threshold 50 ms), `..._astral_names_to_256_code_points_and_drops_a_split_surrogate_N02` | `clampName` = `[...name.slice(0, 512)].slice(0, 256).join('')`. RED 155 ms -> GREEN |
| L3 | `test_recent_list_clamps_an_oversized_name_found_in_the_file_L3` | Mutation: drop `clampName` in `parseItems` -> 1 red |
| L1 | `test_projectCommands_open_write_granted_project_not_read_granted_not_in_recent_opens_L1` (save-panel style write grant, not read-input, not in recent) | Mutation: remove the `resolveAllowed(granted,'write')` clause in `authorizeRead` -> 1 red (this pins the S-01 ruling) |
| L2 | `test_settingsIpc_recent_remove_returns_a_typed_error_when_the_list_is_unreadable_L2` (EACCES via chmod 000), `..._removes_the_entry_and_returns_ok_L2` | Mocks `ipc-router` and `app-paths` with `vi.doMock`, calls the real `registerSettingsIpc`. Mutation: handler back to unwrapped `await recent.remove` -> 1 red |
| L4 | `test_settings_getSettingsSnapshot_before_configureSettings_returns_the_defaults_L4` | JSDoc on `getSettingsSnapshot` states: defaults before configure, always a copy, behaviour kept for early P04 callers. My first draft compared the result with `DEFAULT_SETTINGS` itself and survived the mutation "return DEFAULT_SETTINGS uncopied"; fixed to compare literals plus `not.toBe(DEFAULT_SETTINGS)`; the mutation now turns it red |
| L5 | `test_settings_write_that_fails_on_disk_keeps_the_snapshot_and_calls_no_listener_L5` (a directory sits where the file should be) | Code already assigned `current = next` after the disk write. Mutation: assign before the write -> 1 red |
| L7 | `test_recent_add_when_the_damaged_file_cannot_be_moved_aside_fails_and_keeps_the_file_L7`, `..._remove_..._L7` | `moveAside` now logs `{ reason: errno }` and rethrows (ENOENT = already gone is fine), so `add`/`remove` reject and the damaged file keeps its bytes; `list`/`has` fail closed. New test seam `createRecentProjects(file, { rename })` |

GREEN (after the last edit):
- `npx vitest run tests/unit/main/project` exit 0: 14 files, 124 passed, 0 failed.
- `npx eslint src/main/project src/main/settings tests/unit/main/project` exit 0.
- `npx tsc --noEmit -p tsconfig.node.json` exit 0 (P04's earlier errors are gone). I did not re-run tsc for the web config this round (no renderer file changed).
- Not run: e2e and the full `npm run test:unit` (not requested; no build per instructions).
- Files <= 200 lines (autosave-service 182, project-commands 173, recent-projects 140).

Rulings:
- Ruling: a failed move-aside makes `add`/`remove` reject instead of returning an empty list · because the coordinator asked that the file not be overwritten; callers already tolerate it (`remember` logs and continues, `recent:remove` maps the error, `list` returns `[]`) · cost if wrong: the recent list stays empty/unwritable until the cause (permissions, device) is fixed, never silent data loss.
- Ruling: the directory queue is keyed by directory in a module-level Map and is never freed · because there is a single autosave dir per process · cost if wrong: a few bytes per distinct dir in tests.
- Ruling: first-only `.corrupt` / `.v<N>.bak` stays (an existing target skips the move) · because Q1 of round 2 · cost if wrong: a second newer-version list is overwritten after the first copy was kept.

### Unresolved questions
1. The directory queue serialises every autosave write across all projects (one disk write at a time). Autosave runs every 1..30 s per window, so contention is low.
   - Khuyến nghị: keep it; if profiling ever shows delay, shard the queue by hash of the id and keep only the eviction step global.
   - Hệ quả nếu chọn sai: a very large autosave (tens of MiB) delays another project's autosave by one write.
   - Độ tin cậy: cao.
2. N-02's 50 ms threshold depends on the machine; the failing case measured 155 ms for 20M characters, the fixed case takes a few ms.
   - Khuyến nghị: keep 50 ms; raise the name length instead if CI proves slow rather than loosening the bound.
   - Hệ quả nếu chọn sai: a flaky timing test on a loaded runner.
   - Độ tin cậy: trung bình.
