# Code review: P03 project persistence / autosave / recent (T-022)

## Verdict
- Critical issues: 0
- Risk: high
- Secret scan: clean
- Typecheck: pass (`npx tsc -p tsconfig.node.json --noEmit` exit 0, `npx tsc -p tsconfig.web.json --noEmit` exit 0; no errors anywhere, P04 files included, at the time of the run)
- Lint: pass (0 errors; `npx eslint` on all P03 src, tests/unit, tests/e2e paths, exit 0)
- Build: not run (told not to run `npm run build`; e2e used the existing `out/`)
- Tests: unit 111/111 (`npx vitest run tests/unit/main/project tests/unit/renderer/project tests/unit/shared/project-migrations.test.ts`: 10 files) + e2e 13/13 (`env -u ELECTRON_RUN_AS_NODE npx playwright test tests/e2e/project --project=e2e`)
- Handoffs: security-auditor
- Plan tasks: 8/8, missing: none (two deviations noted: AC-001 canvas check not done, `tests/fixtures/projects/v1-basic.json` not created; see Low)

Risk is `high` because of one High finding (H1, a trust-boundary bypass I reproduced). It is not Critical: it is bounded to files with a media extension and needs a compromised renderer. The caller should rule on H1 before treating P03 as closed.

## Scope
- Files reviewed: `src/main/project/*` (7), `src/main/settings/*` (4), `src/shared/project-migrations/index.ts`, `src/renderer/features/project/*` (all .ts/.tsx/.json/.css), modified stubs `src/main/project/project-ipc.ts`, `src/main/settings/settings-ipc.ts`, `src/renderer/features/project/index.tsx`; context read: `src/main/security/path-guard.ts`, `file-identity.ts`, `src/main/dialog/{dialog-ipc,save-target,allowed-extensions,vet-media-paths}.ts`, `src/main/ipc/*`, `src/renderer/state/project-store.ts`, `docs/API_CONTRACT.md`. Tests: `tests/unit/main/project/*`, `tests/unit/renderer/project/*`, `tests/unit/shared/project-migrations.test.ts`, `tests/e2e/project/*`.
- Base..Head: none, the directory is not a git repo. Reviewed the files as they are on disk (2026-11-14 14:2x-14:4x).
- Scanners: security-scanner 45 files, 0 findings. type-safety-check 1 high + 2 low, all false positives (`settings-store.ts:28` is an empty object literal `{}`, not the `{}` type; the two `as` casts at `recent-projects.ts:19` and `project-helpers.ts:18` narrow already-checked `unknown`).
- Negative controls (my own, in a copy under the session scratchpad, not in the repo): 9 mutations of the P03 security code, each run against `tests/unit/main/project` + migrations (90 tests, green at baseline). All 9 were killed by at least one test:
  - M1 recover grants write without `recent.has` -> 1 red
  - M2 save without the `.beto.json` check -> 2 red
  - M3 read without O_NOFOLLOW -> 1 red
  - M4 `exclusive` ignored -> 2 red
  - M5 no `clearGrants` -> 2 red
  - M6 write grant before validation -> 1 red
  - M7 no O_EXCL on the temp file -> 1 red
  - M8 autosave stores the raw `originalPath` -> 1 red
  - M9 save over a newer schema allowed -> 1 red
  The tests have teeth for everything the dev listed. They have none for H1 below, because the dev did not consider that route.

## Critical
None.

## High

### H1. The renderer can issue itself read grants on any media-extension file (autosave then recover). Reproduced.
- `src/main/project/project-commands.ts:83-86` (`autosave` stores the renderer's project as is), `:92-96` (`recover` -> `readAutosave` -> `resolveAssets` -> `switchProject(found)` -> `guard.allowRead`), `src/main/project/asset-resolver.ts:19` (`vetMediaPaths([asset.originalPath], grant)`), `src/main/project/autosave-service.ts:47` (`JSON.stringify({ originalPath, savedAt, project })`).
- The dev's ruling says "the autosave file is main-owned and later feeds a grant decision". Only `originalPath` is main-filtered. The `project.assets[].originalPath` values inside the record come straight from the renderer, and the IPC schema only checks that they are strings (`project-schema-defs.ts:68`, `originalPath: str`).
- PoC (a vitest file in the scratchpad copy, deleted from nothing, repo untouched): `commands.autosave({ project: p, originalPath: null })` with `p.assets[0].originalPath = <private-holiday.mp4>`, then `commands.recover({ projectId: p.id })`. Afterwards `guard.resolveAllowed(<private-holiday.mp4>, 'read')` is non-null (my assertion that it stays `null` failed). Before the two calls it was `null`. No dialog, no recent entry, no user action.
- Why it matters: the P01 audit scenario is a compromised renderer (`security-auditor-261113-p01-trust-boundary.md:22`). A read grant is what `beto-media://` (`media-protocol-handler.ts:63`), `media:import` (`media-import-service.ts:27`) and `derived-service.ts:115` check. So the renderer can probe and read any `.mp4 .mov .m4v .mp3 .m4a .aac .wav` file the user can read. That is exactly the "only dialog picks give read" rule the path guard exists for. Network exfiltration is blocked by CSP today, but the data can go into a saved project.
- Second route, not fixable the same way: `project:save` to the currently open (write-granted) project with forged `assets`, then `project:open` on it (the path is in recent, so open is trusted). Opening a project that names media paths is the normal feature, so a project-file-based grant cannot be removed without a signature or a per-asset user confirmation.
- Fix for the autosave route (cheap): at `project:autosave` time main knows which asset paths are really granted. Store in the record a main-computed `grantedMedia: string[]` (canonical paths for which `guard.resolveAllowed(p, 'read') !== null` at write time), and in `recover` grant only assets whose canonical path is in that list (plus the `relativePath` fallback result if its target is in the list). A forged asset path is filtered when the record is written, because it is not granted then. Add a test: autosave with an ungranted media path, recover, assert no grant.
- For the save-then-open route: accept and document as a known residual, or ask `security-auditor` for a design (see question 4). Hand-off required (file paths built from input, grants).

## Medium

### M1. `markSaved` after an await marks edits made during the save as saved (silent loss).
- `src/renderer/features/project/project-actions.ts:99-104` and `:75-78`:
  ```ts
  const { project, path } = projectStore.getState();
  ...
  const r = await api.invoke('project:save', { path, project });
  if (r.ok) { projectStore.markSaved(path); ...
  ```
  `project-store.ts:133-136` sets `savedCursor = cursor()`, which is the cursor at the time of the reply, not at the snapshot.
- An edit applied between the request and the reply is counted as saved: `dirty` turns false, the autosave timer is cancelled (`autosave-scheduler.ts:55-58`), the close guard does not ask (`needs-save.ts:5`). The window is the fsync-ed write duration, so it is small, but the result is silent loss of user work.
- Fix: compare `projectStore.getState().project === project` after the await and, if it differs, do not mark clean (needs a store API that takes the saved cursor, for example `markSaved(path, savedProject)`; the store is P01 code, so ask its owner). Unit-test with an edit injected between the two.

### M2. Autosave can be recreated after a manual save removed it (stale recovery offer that carries older content).
- `project-commands.ts:76-79` (`saveProjectFile` then `discardAutosave`) versus `:83-86` (`writeAutosave`). Handlers are not serialised per project id. If an autosave is mid-write when Ctrl+S completes, the autosave rename lands after `discardAutosave`. Next launch offers recovery of the older state of a project that is already saved. If the user clicks Restore and then Ctrl+S, the older state overwrites the saved file (Q1 rule: the original is in recent, so write is granted).
- Fix: a small per-project-id promise queue in main shared by `autosave`, `save` and `discardRecovery` (the same `createSerialQueue` from `settings/json-file.ts` keyed by id). Test: start an autosave, call save before it resolves, assert the autosave dir is empty.

### M3. Closing the project by "Bỏ" deletes the autosave before the follow-up action can fail or be cancelled.
- `project-actions.ts:44` (`project:discardRecovery` inside `guardUnsaved`), then `:49` (`startNewProject` opens a dialog the user can cancel) and `:59-64` (`openProjectPath` can fail, for example a missing file).
- After "Bỏ" + cancel/failed open the old project is still open and dirty, its autosave file is gone, and `use-autosave.ts:21` (`s.project !== lastSaved`) says nothing is pending, so no new autosave is written until the next edit. A crash in that period loses everything since the last real save. Fix: run the discard only after the replacement succeeded (return a "discard pending" flag from `guardUnsaved` and apply it in `createProject`/`loaded`), or re-arm autosave on cancel.

### M4. `recent.load()` hides read errors and `add()` then overwrites the whole list.
- `src/main/settings/recent-projects.ts:35-42`:
  ```ts
  } catch { return []; }
  ```
  `readJsonFile` throws on EACCES/EIO (`json-file.ts:22`). `add` (`:51`) does `(await load()).filter(...)` then `save([new, ...rest])`, so one transient read error replaces up to 20 entries with 1, and nothing is logged (checklist 3). The list is also the trust list for `project:open` after a restart (`has`), so wiping it denies reopening.
- Fix: let `add`/`remove` propagate the error (the callers already catch and `log.warn` in `remember`), and log in `load`. Keep `[]` only for `missing` and `corrupt`.

### M5. No cap or age limit on autosave records, and `listRecovery` reads every file in full on every start.
- `autosave-service.ts:64-80`: `readdir` all, then `readRecord` (up to 64 MiB, sequential) for every name, then `slice(0, 50)`. Records are removed only by manual save or explicit discard (`:110`). Autosaves of projects that were never saved or recovered accumulate forever (checklist 4, G5).
- Impact grows over months: startup latency and disk. Fix: read only the first N newest by `mtime` (stat first), and delete records older than a TTL (for example 30 days) at startup. Not urgent for the MVP; do it before P14.

### M6. Missing tests for renderer decision logic.
- `project-actions.ts` (129 lines, the Ctrl+S / Save As fallback, `guardUnsaved` Save/Discard/Cancel, recover) has no unit test. `close-guard.spec.ts` covers only "clean closes" and "dirty + cancel" (35 lines); the Save and Discard branches, the `saveProject` -> `denied` -> Save As fallback for a recovered project, and M1/M3 above are unexercised. (review-lessons T5: the policy is chosen but not pinned.)
- Add: `project-actions.test.ts` with `api` and `projectStore` stubs for the five branches; e2e for "recover a project whose original is not in recent, press Ctrl+S, get the Save As dialog".

## Low

- **L1. Extension check runs after the recent-path grant.** `project-commands.ts:45-50` (`authorizeRead`) calls `guard.allowRead(canonical)` for a recent hit; `:62` checks `.beto.json` afterwards. Today the recent list only holds `.beto.json` paths because main wrote it, so it is defence in depth: a tampered `recent-projects.json` entry (needs a local write to userData) would get a read grant on a non-project file before the refusal. Move the extension check before the grant.
- **L2. `readRegularFile` can block or exceed its cap.** `project-file-service.ts:38` opens with `O_RDONLY | O_NOFOLLOW` but not `O_NONBLOCK`: a FIFO swapped in at a trusted path blocks a libuv thread. `:42-43` checks `stat.size` and then `handle.readFile()` reads to EOF, so a file that grows after the stat passes the 64 MiB cap. Add `O_NONBLOCK` (harmless for regular files) and read at most `maxBytes + 1`.
- **L3. `writeFileAtomic` reports failure after a successful rename.** `atomic-write.ts:70-76`: if `fs.syncDir` throws after `rename`/`link` succeeded, the catch reports an error and tries to unlink a temp that no longer exists, while the new content is already in place. Same for `unlink(tmp)` after the exclusive link. The user sees "save failed" for a saved file. Treat a directory-sync failure as a logged warning (the data is already published) or document it. Also: rename drops the old file's mode and xattrs (`0o644` fixed at `:57`); minor.
- **L4. `link(2)` backups fail on volumes without hard links** (exFAT, some SMB shares): `project-file-service.ts:120` throws a non-EEXIST error, so the first save after a migration fails on such a volume. Dead path today (only v1 exists); add a copy fallback when the first real migration lands (log in Tech debt).
- **L5. I/O failures are not logged in main.** `io-errors.ts:14-19` maps and returns; `project-commands.ts` logs only the recent-list failure (`:40`). A user report "save failed" has no log line with the channel and errno (checklist 8). Add `log.warn('project io failed', { channel, reason })` (no paths, per the file's own rule).
- **L6. API contract drift.** `docs/API_CONTRACT.md:47` lists `PROJECT_SCHEMA_INVALID, DISK_FULL, IO_PERMISSION_DENIED` for `project:save`; the code can also return `PROJECT_SCHEMA_UNSUPPORTED` (`project-file-service.ts:117`) and `INTERNAL`. `project:open` of a missing file returns `IO_PERMISSION_DENIED` (ruling 1), also not in the doc's reason list (`:123`). `docs-manager` should add both.
- **L7. Recovery of a project whose autosave holds constraint violations is listed but never loads** (`autosave:IPC schema` accepts it, `listRecovery` does not validate). It stays in the prompt until the user clicks Bỏ. Acceptable; note only.
- **L8. Autosave interval of 30 s plus the `settings:get` round trip is slightly above 30 s** (`autosave-scheduler.ts:35`, timer armed after `intervalMs()` resolves). Default is 20 s, so AC-004 holds in practice; either cap the settings at 29 or arm the timer before the settings read.
- **L9. Plan deviations.** AC-001 "preview canvas is vertical" is replaced by a JSON/`getProject` check (no canvas until P07); `tests/fixtures/projects/v1-basic.json` listed in the plan was not created (ruling 3). Both acknowledged by the dev; add the canvas assertion in the P07 e2e.
- **L10. File size.** All P03 code files are under 200 lines (largest `project-file-service.ts` 129, `project-actions.ts` 129). `tests/unit/main/project/project-file-service.test.ts` is 229 lines; split the open and save groups.
- **L11. `needsSave` takes `path` in its Pick but never reads it** (`needs-save.ts:4`). Trivial.

## Tech debt
- `atomic-write.ts`: orphan `.part` files after a hard crash have no sweep (dev gap 5). Suggested fix: at startup remove `*.part` older than 1 h in the autosave dir; for project folders leave it (user directory).
- `link(2)` backup fallback (L4).
- `project-ui-store.ts` and `project-actions.ts` keep recovery and recent state in module globals; fine for one window, revisit if multi-window arrives.

## Declined to judge
- Whether a project file that names media paths should be allowed to grant reads at all after the user opens it (design of the project format, ADR-003 territory); H1's second route depends on it. Owner decision, see question 4.
- Native macOS close flow (red button / Cmd+Q) with `beforeunload`: tested only by dispatching the event (dev gap 3). I did not drive it; Electron's behaviour is documented but unproven here.
- Windows/Linux behaviour of `O_NOFOLLOW`/`link`: macOS arm64 only per the brief.
- Relink (P06) and media probing (P04): out of scope.

## Checklist walk (twelve items)
1. Correctness: M1 (cursor), L8 (30 s boundary). Rest clean: migrations loop, `>` comparisons for newer schema, recent cap, settings 1..30.
2. Atomicity and races: M2 (autosave vs save). Recent and settings writes are serialised and tested (`test_recent_concurrent_adds_all_land`, `test_settings_concurrent_writes_both_land`). Single-instance assumed (C2).
3. Error handling: M4, L3, L5. Cause chain kept in migrations only as `details.cause` text; fine.
4. Data and side effects: M5, L4. Backup uses `link(2)` and never replaces a first backup.
5. Type safety: boundary values enter as `unknown` (`asRecord`, `parseItems`, `fromDisk`). No `any`. Clean.
6. Tests: M6, L9; mutation controls all killed (see Scope). AAA and `test_[system]_[scenario]_[expected]` naming followed. No `electron` import in unit tests (`rg "from 'electron'"` over the P03 unit tests: no hit). Fixtures: `memoryRecent` keeps raw strings and every temp dir is `realpathSync`-ed, so no test feeds a non-canonical recent or autosave path to `recover` (T1; the alias case is covered only for `open`).
7. Integration: contract unchanged; L6 doc drift. P01 stubs replaced cleanly; `registerAllHandlers` still registers fallbacks for unowned channels.
8. Observability: L5.
9. Code quality: small, single-purpose modules, comments state policy and match the code (S2 checked on `project-commands.ts` header, `atomic-write.ts` header: both match). One duplicate of the 4-line `isObject` guard in three files; fine.
10. Task completeness: 8/8 todo items delivered; AC-001/002/003/004/041 each have a passing test (see Evidence below). No `TODO`/`FIXME` left (`rg "TODO|FIXME"` over the P03 paths: none).
11. First-pass security: H1, L1, L2. Scanner clean.
12. First-pass performance: M5. `open` 200 clips measured at 23 ms by the dev's test (my run: within the 1000 ms assertion).

## review-lessons
- T1 (one fixture shape): see item 6, canonical-only paths.
- T2 (negative control): done by me, 9/9 killed; dev also showed RED for M9. E2E specs for AC-001 had no real RED (written after the UI; dev restored a placeholder once), acceptable.
- T3 (CI path): `vitest.config.mts` includes `tests/unit/**/*.test.ts(x)`; the e2e ran under the playwright `e2e` project. `command-fixtures.ts` and `project-helpers.ts` are not collected as tests, correct.
- T4/T6: no `it.each`, no empty-collection loops.
- T5 (policy not pinned): recovered-project Ctrl+S policy has a unit test for the grant (`..._recover_grants_write_on_originalPath_only_when_it_is_in_the_recent_list`) but not for the renderer fallback to Save As (M6).
- S1/S3: `resolveAssets` returns the asset unchanged when missing (visible via `missingAssetIds`, good). `open` and `recover` apply the same extension rule, but `open` checks it after granting (L1).
- C1 (fixed temp name): satisfied, random 12-hex suffix with O_EXCL retry.
- C2 (read-modify-write): serial queue for recent and settings; autosave/save is the gap (M2).
- G6 (fail-open vs closed): path decisions fail closed (`canonicalPath` null -> denied, test `..._without_any_grant_or_recent_entry_is_denied`). The recent-list read fails open to `[]` (M4).
- V2: see L10. V3/V4/V5: not applicable (no git, no pack change).

## Evidence for the requested checks
1. Trust boundary, item by item:
   - Every project I/O goes through `resolveAllowed` and uses the returned canonical path: `project-commands.ts:46,73,84` yes. Recent-trusted open uses `canonicalPath` + `recent.has` (`:48-49`).
   - O_NOFOLLOW + `isFile` + 64 MiB cap on reads: `project-file-service.ts:37-47`, also used for autosave and settings (`json-file.ts:16`, 1 MiB). Gaps: L2.
   - Temp file `<name>.<rand>.part` with O_EXCL|O_NOFOLLOW then rename: `atomic-write.ts:46,55-57,70`; planted-symlink test is red without O_EXCL (M7).
   - Backups via link(2): `atomic-write.ts:69-71`, test red without it (M4).
   - M9: write grant only after validation (`project-commands.ts:64-67`); failed or newer-schema open: no write grant, no recent entry (unit + e2e). It does leave a READ grant on a recent-trusted path (L1 ordering, harmless today).
   - N-01: save target canonical `.beto.json` (`:75`), red when removed (M2 mutation). The dialog layer's "exists after appending extension" rule is separate (`save-target.ts:28`) and untouched.
   - Recent list is main-owned with canonical paths: `add` only after a successful open/save (`:68,79`); the renderer can only `recent:remove`.
   - After a restart, `project:open` is trusted only for recent paths: unit + e2e (`..._open_path_never_granted_nor_in_recent_is_denied`).
   - `clearGrants()` ordering: after successful validation, before the new grants (`:53-56`); a failed open keeps the current grants (test). `recover` the same (`:96`).
   - Recover grants write on the autosave `originalPath` only if in recent and `.beto.json` (`:98-99`); a tampered record cannot reach another path. But see H1 for read grants.
2. T-021 interaction: P03 never calls `isReadInput`. `dialog:saveProject` passes `() => false` (`dialog-ipc.ts:68`) and relies on the canonical-extension rule. I traced the three ways a project save could hit an imported media file: (a) symlink named `*.beto.json` to media: canonical path has the media extension, refused in `dialog:saveProject` (`save-target.ts:31`) and again in `project:save` (`project-commands.ts:75`; test `..._N01`); (b) hard link of a media file named `*.beto.json`: `writeFileAtomic` renames a new inode over the name, the media inode and content stay (rename replaces the directory entry); `inspectExisting` only reads it (64 MiB cap) and finds non-JSON, so no backup either; (c) backup name `<stem>.v<N>.bak.json` cannot have a media extension. Ctrl+S save-back works (e2e `test_project_open_after_dialog_pick_grants_write_on_exactly_that_file_M9` saves through the real IPC). Conclusion: nothing in P03 lets a project save overwrite an imported media file. The project file is never read-granted after `switchProject`, so it is never an `isReadInput` either.
3. Atomic write, autosave, recovery, migrations: atomic order is write, fsync file, close, rename or link, fsync dir (`atomic-write.ts:62-72`); temp is removed on any failure; `exclusive` publishes with `link` then unlinks the temp and EEXIST is treated as "first backup kept" (`project-file-service.ts:120-122`). Autosave is `<id>.json` with a validated uuid in the app-owned dir; clock starts at the first unsaved edit, 1..30 s clamp (`autosave-scheduler.ts:8-9,27`), e2e AC-004 with SIGKILL passes. Migrations: runner is pure, does not mutate its input (`structuredClone`), newer version returns `PROJECT_SCHEMA_UNSUPPORTED` before any step, a missing step or a throwing step returns `PROJECT_MIGRATION_FAILED`; save refuses to overwrite a newer on-disk version (`:116`). Deficits: M1-M3, L3, L8.
4. Rulings of the dev: all 14 are reasonable. I disagree with none. I add that the ruling "autosave is main-owned" is true for the file's location and `originalPath`, not for its project content (H1). Ruling "migration `current` parameter" is test-only API in production code; fine, it is documented.

## Positive observations
- Security rules are implemented where the plan put them, and each has a test that fails when the rule is removed (9/9 mutations killed).
- `RecentLike` and `Guard = Pick<...>` make the command layer Electron-free and testable with a private path guard.
- Autosave scheduler is pure with injected timers, and is tested for starvation, retry, sleep and dispose.
- Errors never echo file content or paths (`parseJson`, `mapIoError` forward only errno or schema paths).

## Recommended actions
1. H1: stamp `grantedMedia` in the autosave record and grant only those on recover; add the test. Decide the save-then-open residual (question 4) with `security-auditor`.
2. M1 and M2: they are small and both lose or resurrect user data; fix before P05 builds editing on top of the store.
3. M3, M4: fix in the same pass (a few lines each).
4. M6: add `project-actions.test.ts` and the Save/Discard close-guard e2e.
5. Low items L1-L6 in one cleanup commit; L9 tracked for P07.
6. `project-manager`: mark phase-03 todo 8/8 after the High is ruled on; add the two deviations to the plan.

## Questions for the user

1. Should a recovered project's Ctrl+S overwrite its original file?
   - Khuyến nghị: keep the dev's rule (overwrite only when the original is in the main-owned recent list, otherwise Save As), and add the renderer test for the fallback (M6). Pair it with M2, because a stale autosave plus silent overwrite is the one way this rule can destroy newer saved work.
   - Hệ quả nếu chọn sai: always-overwrite would make a tampered autosave able to name any `.beto.json` target without main's recent check (my mutation M1 shows the test catches it); always-Save-As costs one dialog per recovery.
   - Độ tin cậy: 75% (cite: `project-commands.ts:97-99`, test `..._recover_grants_write_on_originalPath_only_when_it_is_in_the_recent_list`).

2. Add `project:close` (contract v3) so New/Close call `clearGrants()` at once?
   - Khuyến nghị: yes, but fold it into the next contract bump (P05/P06 will want it for relink grants too); it is not a blocker for P03. The renderer already has `projectStore.close()` to call it from. Note that Save As and "reload the window" also leave old grants (write on the previous project file, media reads) until the next open, so `project:close` alone does not close the gap; also clear on Save As to a different path if you want strict one-project-at-a-time.
   - Hệ quả nếu chọn sai: without it, after Cmd+N the old project's media stay readable and its project file stays writable until the next open or window close. With a trusted renderer the impact is none; with a compromised one it widens H1 slightly.
   - Độ tin cậy: 70% (cite: `project-ipc.ts:2-3`, dev gap 2; I did not verify the window-reload case in Electron).

3. Should `project:save` refuse to overwrite an existing `.beto.json` that holds a different project id?
   - Khuyến nghị: not for the MVP (agree with the dev). The OS panel asks "Replace?" for the typed name and `checkSaveTarget` refuses the appended-extension case (N-01). If you want a cheap guard later, compare `id` only when the on-disk file is a valid v1 project and the target was NOT write-granted by `project:open` of that same file.
   - Hệ quả nếu chọn sai: a user can replace another project after confirming the OS prompt; that is normal editor behaviour and the old content is not recoverable (no backup for same-version files).
   - Độ tin cậy: 75% (cite: `save-target.ts:28`, `project-file-service.ts:109-125`).

4. H1 policy: is a project file (or autosave) allowed to make main grant read access to every media-extension path it names, with no proof that the user ever picked those files?
   - Khuyến nghị: close the autosave route now with a main-stamped `grantedMedia` list (action 1). For the save-then-open route, ask `security-auditor` for a decision; the realistic options are accept (the file is user-owned and the grant is limited to media extensions) or have main sign project files it writes. I recommend "accept and document" for the MVP, with the autosave fix applied.
   - Hệ quả nếu chọn sai: if you accept both routes without a fix, any renderer compromise can read the user's whole media library through `beto-media://` without a dialog. If you demand signing now, P03 slips and every moved or edited project file must be re-trusted by a dialog.
   - Độ tin cậy: 65% on the policy (it is a product and threat-model call); 95% on the facts (PoC run: autosave with an ungranted media path, then recover, produced a read grant; threat model at `security-auditor-261113-p01-trust-boundary.md:22`).


---

# Re-review 1 (fix round 1)

Date 2026-11-14 (second pass). Input: "## Fix round 1" in `fullstack-developer-261114-p03-project-persistence.md`, plus the owner decisions recorded in `PROJECT_STATUS.md`. The verdict of the first review above is superseded by the block below.

## Verdict
- Critical issues: 0
- Risk: medium
- Secret scan: clean (security-scanner, 48 files, 0 findings; type-safety-check 3 high + 3 low, all false positives: literal `{}` values, an `as` on already-checked `unknown`, and a comment line at `recent-projects.ts:40`)
- Typecheck: pass (`tsc -p tsconfig.node.json --noEmit` exit 0, `tsc -p tsconfig.web.json --noEmit` exit 0)
- Lint: pass (0 errors; `npx eslint` on all P03 src, unit and e2e paths, exit 0)
- Build: not run (told not to; e2e used the test-hooks build the dev left in `out/`)
- Tests: unit 139/139 (13 files, `npx vitest run tests/unit/main/project tests/unit/renderer/project tests/unit/shared/project-migrations.test.ts`) + e2e 17/17 (`env -u ELECTRON_RUN_AS_NODE npx playwright test tests/e2e/project --project=e2e`)
- Handoffs: none new (the earlier security-auditor handoff for H1 route 2 is closed by the owner's "accepted" decision; I still suggest the auditor glance at `grantedMedia` once)
- Plan tasks: 8/8, missing: none (AC-001 canvas assertion still deferred to P07; `v1-basic.json` still not created)

Risk is `medium`: no Critical, no High left. Two Medium and four Low items remain, none blocks P05.

## Scope
- Re-read in full: `src/main/project/project-commands.ts` (164 lines), `autosave-service.ts` (151), `atomic-write.ts` (79), `src/main/settings/recent-projects.ts` (92), `src/renderer/features/project/project-actions.ts` (161), `NewProjectDialog.tsx`, `use-close-guard.ts`, `src/renderer/state/project-store.ts` (P01, read only to judge the M1 proposal), and the new tests `project-commands-review-fixes.test.ts` (171), `project-actions.test.ts` (193), `project-file-service-errors.test.ts`, the extra e2e specs.
- Method: ran the scoped commands above, re-ran my H1 PoC against the current code, then made 20 mutations of the fixes in a fresh scratchpad copy (not in the repo) and ran the P03 unit suite after each.
- Not run: `npm run build`, full `lint`/`typecheck`/`test` (P04 is still editing; both tsc runs happened to be green at the time).

## Fix verification

| Finding | Verdict | Evidence |
|---|---|---|
| H1 route 1 | Fixed | My original PoC (autosave with an ungranted media path, then recover, assert no read grant) now passes: no grant is issued. `grantedMedia` is built only in `project-commands.ts:130` from `guard.resolveAllowed(a.originalPath, 'read')`, and `writeAutosave` stores it at top level of the record (`autosave-service.ts:54`). `asRecord` reads only the top-level key (`:44`); the `project:autosave` handler destructures `{ project, originalPath }` (`project-commands.ts:125`), so a `grantedMedia` key in the request or inside `project` never reaches the record. `readAutosave` re-grants only paths in the list (`:136-137`); a record without the field grants nothing. Mutations: stamp from project text (F1) -> 2 red; recover ignoring the list (F2) -> 2 red. |
| M1 | Fixed with a residual | See "M1 residual" below. Mutation: remove the marker (F6) -> 1 red. |
| M2 | Fixed | `serialFor` wraps save, autosave and discardRecovery per project id (`project-commands.ts:68-76,111-133,154-160`). Mutation: no queue (F3) -> the in-flight test goes red (`..._autosave_in_flight_then_manual_save_leaves_no_autosave_M2`). `recover` refuses the write grant when the original's mtime is later than the autosave (`:88-94,148`). Mutation: drop that check (F4) -> 1 red. The `autosaveWriter` seam is a constructor option with the real writer as default, no production caller passes it; acceptable. |
| M3 | Fixed | See "M3 lifecycle" below. Mutations: discard immediately (F5) -> 4 red; `dropPendingDiscard` as a no-op (F5b) -> 2 red; create without commit (F5c) -> 1 red. |
| M4 | Fixed | `load()` rethrows read errors and moves a corrupt file to `<file>.corrupt` (`recent-projects.ts:42-50`); `add`/`remove` propagate (callers log: `remember` in `project-commands.ts:40-46`; `recent:remove` surfaces INTERNAL through the dispatcher); `list`/`has` log and fail closed to empty (`:51-58`), which keeps the trust check fail-closed (G6). Mutations: swallow the read error (F7) -> 1 red; no `.corrupt` move (F8) -> 1 red. |
| M5 | Fixed, TTL not pinned | Stat first, prune, then read only survivors (`autosave-service.ts:77-111`); non-uuid names are skipped. Mutation: cap removed (F9b) -> 1 red. **Mutation: TTL removed (F9a) -> 0 red.** See R4. |
| M6 | Fixed | `project-actions.test.ts` (15 tests) and 3 new e2e specs. The M1 and M3 tests are real regression guards (red under mutation). The Ctrl+S-denied -> Save As tests describe existing behaviour (the dev says so), but they pin the policy (T5). |
| L1 | Fixed | Extension check precedes the recent-path grant (`project-commands.ts:53`). Mutation (F10) -> 1 red. |
| L3 | Fixed | Failures after publish are logged, not thrown (`atomic-write.ts:76-78`). Mutation: let `syncDir` throw (F11) -> 1 red. |
| L5 | Fixed | One `project io failed` line per failed result with channel, code and errno-like `reason`, no path (`project-commands.ts:79-86`). Mutation: no log (F12) -> 2 red. |
| L10, L11 | Fixed | `project-file-service.test.ts` 229 -> 188 lines; `needsSave` no longer takes `path`. All code files < 200 (largest 164). Largest test file 193 (`project-actions.test.ts`), near the cap. |
| L2, L4, L7, L8, L6 | Deferred as agreed | Backlog T-018; L6 fixed by the PM in `API_CONTRACT.md`. |

### H1: can the renderer influence `grantedMedia`?
Not by adding a path main has not granted. The only lever is the asset list: a path is stamped only if `resolveAllowed(path, 'read')` is true at autosave time. That check also accepts paths under a read-granted folder (relink search), the app cache dirs and write-granted files, so such a path can be stamped and later re-granted as a single file after `clearGrants()` has dropped the folder grant. Nothing becomes readable that was not readable when the record was written, and only media extensions pass `vetMediaPaths` at recover. I judge this acceptable (R5, Low). Records written by the previous build have no `grantedMedia`, so a recovery of such a record shows all media as missing; no release has shipped, so no action.

### M1 residual (R1, Medium, accepted until P05)
Confirmed with a scratch test (not in the repo): edit during the save, then `projectStore.undo()` once. The marker command is undone, the typed edit stays, and `dirty` reads `false` although the file lacks the typed edit. Close guard and autosave then stay silent. Two more effects: an extra history entry labelled "edited during save", and `markUnsaved` is a no-op if the timestamp equals the old `updatedAt` (same millisecond; negligible). The window needs an overlap with the save and exactly one Cmd+Z, so today it is rare. With P05 (drag, trim, typing while saving) the overlap becomes common, so I rate it Medium and ask for the store change before P05 edits land. The dev's diff is correct: `cursor()` is `past[last]?.id ?? baseId` (`project-store.ts:56`), `dirty` is `cursor() !== savedCursor` (`:66`). Passing the cursor read before `invoke` to `markSaved(path, cursor)` makes an overlapped edit dirty and an undo of it clean, with no marker entry. It also works across the `HISTORY_LIMIT` shift: an id that fell off the stack can no longer be reached, so the project simply stays dirty, which is the safe direction.

### M3 lifecycle (judged by reading every caller)
- Set in one place (`guardUnsaved` on "Bỏ", `project-actions.ts:64`). Consumed or dropped by each replacing path: New (dialog Cancel/Esc -> `cancelNewProject`; Create -> `commitDiscard`), Open (failure -> drop, success -> commit), Recover (failure -> drop, success -> commit), window close (cancel -> drop, leave -> commit before `window.close()`), Save decision (nothing pending).
- The old project's scheduler keeps autosaving while the New dialog is open, so crash protection is intact during the wait. A second question while one is open answers "cancel" and leaves the pending id as is.
- One theoretical hole: Recover of an item whose id equals the open dirty project's id would delete the record it just restored (`commitDiscard` after `loaded`); the scheduler writes it again within one interval because `markUnsaved('recover')` made it dirty. The prompt is only shown before a project is open, so I count this as unreachable (not a finding).

## New and remaining findings

### Medium
- **R1** M1 residual above (`project-actions.ts:106-108`, `project-store.ts:133`). Fix: store diff, then delete the marker.
- **R2** `savedAfter` makes recovered Ctrl+S fall back to Save As whenever the original's mtime is newer than the autosave (`project-commands.ts:88-94,148`). That is the safe direction, but a cloud-sync client or Spotlight touching the file after the last autosave will silently turn Ctrl+S into a Save As dialog. Accept for the MVP; mention it in the user-facing text of the Save As fallback if support tickets appear. (Listed Medium because it affects the AC-004 flow, not because it is unsafe.)

### Low
- **R3** `recent-projects.ts:44` accepts any valid JSON as the list and ignores `schemaVersion`. A list written by a newer app (`schemaVersion: 2`) is parsed as v1 and overwritten on the next `add`. Treat a non-1 version like corrupt (move aside).
- **R4** The 30-day TTL has no test with teeth (`project-commands-review-fixes.test.ts:144`): the 40-day record is also rank 56, so the cap deletes it and the test passes with the TTL branch removed (my F9a). Same test never plants a foreign `*.json` name, so "foreign files untouched" is proven only for `notes.txt`. Add a case with 3 records, one 40 days old (T2, T1).
- **R5** `grantedMedia` can include paths that were readable only through a folder grant, an app cache dir or a write grant (see above). Document next to `project-commands.ts:129`.
- **R6** `listRecovery` still reads every surviving record in full (up to 50 files of up to 64 MiB) at startup (dev residual). Fine for MVP sizes.

## Review-lessons re-walk
- T2: negative controls done on 11 of 12 fixes (all red) and the TTL is the exception (R4). T1: the M5 test uses one record shape and never a foreign `.json`. T5: the fallback-to-Save-As policy is now pinned. S2: new comments match the code (`switchProject` policy, `recover` newer-original rule). C1/C2: temp names random, per-id queue added, per-file queue for recent/settings. G6: path decisions fail closed; the recent read failure fails closed for `has`. V2: no code file over 200.

## Dev's open questions

1. Should the store owner add `getCursor()` and `markSaved(path, cursor)` now?
   - Khuyến nghị: yes, before P05 starts editing (about 6 lines in `project-store.ts` plus 3 store tests: overlapped edit stays dirty, undo of the overlapped edit reads clean, a saved cursor that fell off `HISTORY_LIMIT` stays dirty). Then delete `markUnsaved('edited during save')` in `writeTo` and its history entry.
   - Hệ quả nếu chọn sai: the workaround stays; once P05 makes edits common during a save, "undo once reads clean" can hide unsaved work from the close guard and from autosave. I reproduced that state in a scratch test.
   - Độ tin cậy: 85% (cite: `project-store.ts:56,66,133-136`; reproduced).

2. Is 30 days and 50 records the right autosave retention?
   - Khuyến nghị: keep both. Fix the test first (R4), because today a wrong TTL would not be noticed. Consider showing the count pruned in a log line at startup.
   - Hệ quả nếu chọn sai: a user away more than 30 days, or with more than 50 crashed sessions, loses the oldest recovery offers silently; raising the limits costs only disk space and a longer startup read (R6).
   - Độ tin cậy: 70% (product call; the code is correct for the stated numbers).

3. Should the recent list be backed up before every write?
   - Khuyến nghị: no. Read errors now propagate and a damaged file is kept as `.corrupt`; add only the cheap `schemaVersion` guard (R3).
   - Hệ quả nếu chọn sai: a bug that writes a valid but wrong list is not recoverable, and a downgrade overwrites a newer list. The list is a convenience, and each entry is re-created by the next open or save.
   - Độ tin cậy: 75% (cite: `recent-projects.ts:42-50`).

## Recommended actions
1. Store diff `getCursor()` / `markSaved(path, cursor)` before P05 (R1).
2. Strengthen the TTL test (R4) and add the schemaVersion guard for the recent list (R3); both are a few lines.
3. `project-manager`: phase 03 todo can go to 8/8 once the owner accepts R1 as "before P05"; record R2-R6 in T-018.


---

# Re-review 2 (P03 round 2) + T-024

Date 2026-11-14 (third pass). Input: "Fix round 2" + addendum in `fullstack-developer-261114-p03-project-persistence.md`, `fullstack-developer-261114-t024-store-cursor-derived-store.md`, audit S-01..S-05, owner decisions D1-D12 in `PROJECT_STATUS.md`. This block supersedes the two verdicts above. No git range (not a repo): files reviewed as they are on disk.

## Verdict
- Critical issues: 0
- Risk: medium
- Secret scan: clean (security-scanner, 30 files, 0 findings; type-safety-check 6 high + 9 low, all false positives: literal `{}` values, `raw as Record<string, unknown>` after an object check, a comment line, test non-null asserts)
- Typecheck: pass for web (`npx tsc -p tsconfig.web.json --noEmit` exit 0). `tsc -p tsconfig.node.json`: 2 errors, both in P04 (`src/main/media/derived-service.ts(81,46)` missing `durationUs`, `tests/unit/main/media/derived-service.test.ts(35,119)` `freeBytes`); none in P03/T-024 paths, out of scope as briefed
- Lint: pass (`npx eslint src/main/project src/main/settings src/renderer/state src/renderer/features/project tests/unit/main/project tests/unit/renderer` exit 0)
- Build: not run (told not to)
- Tests: 211/211 (`npx vitest run tests/unit/main/project tests/unit/main/settings tests/unit/renderer`, 23 files, exit 0; `tests/unit/main/settings/` does not exist, the settings tests live in `tests/unit/main/project/`)
- Handoffs: none
- Plan tasks: T-022 8/8 (every round-2 item verified below), T-024 3/3 (A cursor, B writeTo, C derived M8), missing: none

Risk is `medium`: no Critical or High. One Medium (R7, a close-guard gap on recover, reproduced) and a handful of Low test gaps. Nothing blocks P04/P05; fix R7 before P05 edits land.

## Scope
- Re-read in full: `src/main/project/{project-commands (173 lines),autosave-service (171),project-ipc (23)}.ts`, `src/main/settings/{recent-projects (123),settings-store (120),settings-ipc,json-file}.ts`, `src/main/security/path-guard.ts` (for `isReadInput`), `src/renderer/state/{project-store (181),derived-store (97)}.ts`, `src/renderer/features/project/project-actions.ts (163)`, `use-autosave.ts` (S-02 failure path). Tests read: `project-audit-fixes`, `settings-snapshot`, plus the new store/derived/save-race files via mutation. All code files < 200 lines.
- Method: ran the scoped commands, then 35 single-line mutations of the fixes in a scratch copy (`$SCRATCH/mut2`, not in the repo) with the P03 + renderer suites after each: 29 killed, 6 survived (below). Two scratch tests for R7 and an out-of-order `markSaved`.
- Out of scope, not judged: `src/main/jobs/**`, `src/main/media/**`. `media-ipc.ts:9,16` already consumes the settings interface; I only checked how it calls it.

## Fix verification

| Finding | Verdict | Evidence |
|---|---|---|
| S-01 folder grant -> write grant | Fixed | `authorizeRead` takes a grant only if `guard.isReadInput(granted)` or write-granted, else needs the recent list (`project-commands.ts:54-60`). Test `..._reachable_only_through_a_folder_grant_is_denied_and_not_remembered_S01` (`project-audit-fixes.test.ts:16`) asserts denied, no write grant, no recent add. Mutation: drop the `isReadInput` clause -> 1 red. The write-grant clause is not pinned (see L1). |
| S-02 autosave caps | Fixed | Size refused before any write (`autosave-service.ts:65`), new id at the cap evicts first (`:75-79`), rewrite of an existing id evicts nothing. Mutations: no size cap -> 1 red; no `makeRoom` -> 1 red; ignore-existing-id -> 1 red; off-by-one (`maxRecords` instead of `-1`) -> 1 red. The failure reaches the user: `use-autosave.ts:28-30` sets `autosaveFailed`. |
| S-03 paths in logs | Fixed | 3 sites log `{ reason: errnoCode(err) }` (`project-commands.ts:45,124`, `recent-projects.ts:111`). Tests spy `log.warn` with an error message that contains `/Users/jane-doe/...` and assert it is absent. Mutations: log `err` at either site -> 1 red each; `removeRecentResult` rethrows -> 1 red. The binding in `settings-ipc.ts:22` is not covered (L2). |
| S-04 huge recent name / `.corrupt` | Fixed | Name clamped to 256 code points on add (`recent-projects.ts:88`), first `.corrupt` copy kept (`:55`). Mutations: no clamp on add -> 1 red; always overwrite `.corrupt` -> 1 red. Read-side clamp (`:38`) not pinned (L3). |
| S-05 / R5 exact-file stamps only | Fixed | Stamp filter `isReadInput` (`project-commands.ts:137-139`), comment rewritten at the site (`:135-136`). Test uses a folder grant + `clearGrants()` + recover and asserts the file stays ungranted and is reported missing. Mutation: drop the filter -> 1 red. |
| R3 recent list version | Fixed | `parseList` (`recent-projects.ts:23-27`): v1 read, newer -> `<file>.v<N>.bak`, missing or invalid -> `.corrupt`; neither is overwritten by the next `add`. Mutations: newer treated as ok -> 1 red; missing version treated as ok -> 1 red. |
| R4 TTL test with teeth | Fixed | 3 records, one 40 days old, plus foreign `.json` and `.txt` (`project-audit-fixes.test.ts:132-151`). Mutations: remove the TTL branch -> 1 red; invert the TTL comparison -> 9 red. Foreign files asserted untouched. |
| Settings interface for P04 | Fixed, see "P04 interface" | 6 mutations, 5 killed. |

### T-024 judged
- **Ruling 1** (undo once reads clean after exactly one overlapped edit, dirty after two): correct. Ids come from the monotonic `seq` (`project-store.ts:123`), never reused after undo, so `{epoch,id}` names exactly one project state. The saved position is the cursor read before the write, so undoing the one overlapped edit equals the file. My R1 asked for "overlapped edit stays dirty and undo of it reads clean"; the brief's phrase "undo once must read dirty" was imprecise, the dev's reading is the right one. Agree.
- **Ruling 2** (capture the cursor in `saveProject`/`saveProjectAs` next to `project`, pass to `writeTo`): correct. `project` and cursor are read in the same tick (`project-actions.ts:118-120,132-135`), and Save As takes both before the dialog opens. Mutation: take the cursor after the dialog -> 3 red. Agree. `saveProject` falling back to `saveProjectAs` after "denied" re-reads both together, still consistent.
- **Ruling 3** (epoch in the token): needed for `load()` (`seq` restarts at 0; mutation without the bump on load -> 1 red). The bump on `close()` and the `epoch` term inside `sameCursor` are redundant: `markSaved` already returns on `!project`, and `savedCursor` is refreshed with the new epoch on every load/close, so both mutants survive (equivalent). Harmless belt and braces; keep or drop, no action needed.
- `HISTORY_LIMIT` interplay is right: a saved id equal to `baseId` stays reachable (undo to the bottom reads clean, and the state there really is the saved one); an older id is unreachable, so the project stays dirty (safe direction). Tests exist.
- **Derived store M8**: the original M8 items are all met: only `CACHE_MISS` clears (`derived-store.ts:65`), other errors keep the last good URLs and flag `error` (`:66`), `toMediaUrl`/`fingerprintKey`/rejected invoke are caught (`:69-71`), `known` is a 300-entry LRU (`:35-42`), `getDerived` is exposed. Mutations: any-error-clears -> 2 red; LRU without re-rank -> 1 red; no cap -> 2 red; success keeps old error -> 1 red; no catch -> 4 red. Residual: L5. Agree with the PM rulings (cap 300, badge in T-026).

### P04 interface (`getSettingsSnapshot` / `onSettingsChanged`)
Sound for the use in `media-ipc.ts:16` (`limitBytes: () => getSettingsSnapshot().cacheLimitBytes`, read live). Snapshot is loaded synchronously at `configureSettings` (`settings-store.ts:50`), replaced only after a successful write (`:75`), is a copy (`:60`), listeners fire after the write and a throwing one is logged, not propagated (`:76-82`), module-level listeners survive re-configure (`:95-106`). Order is right today: `registerSettingsIpc` (`register-all-handlers.ts:20`) runs before `registerMediaIpc` (`:21`). Gap: L4.

## New findings

### Medium
- **R7** Undoing the "recover" marker reads clean, so the close guard stays silent on a recovered project. `project-actions.ts:38-40` `markUnsaved` applies a history entry, and `:149` `markUnsaved('recover')`. Reproduced in a scratch test (`load`, `apply` marker, `undo`): `dirty` goes `true` -> `false`, although the recovered content was never written to the file. One Ctrl+Z right after Recover is enough. The autosave record stays on disk (offered again at next start, 30-day TTL), so data is not lost, but the close prompt and the autosave timer (`use-autosave.ts:24` skips when `!s.dirty`) both stop. T-024's cursor API makes the proper fix small: `load(p, path, { unsaved: true })` or a `markDirty()` that sets `savedCursor` to a token no cursor equals (for example `id: -1`), then delete `markUnsaved` and its history entry (same reason as the M1 marker). Add the test "recover -> undo -> still dirty" (T2: it fails on today's code). T-018-sized, before P05.
  Class: T5 (policy not pinned) and the same family as R1.

### Low (test gaps from the mutation run)
- **L1** S-01 write-grant clause is not pinned: `project-commands.ts:56` `... || guard.resolveAllowed(granted, 'write') !== null` can be deleted with 0 red. In practice the recent list covers the same files, so it only matters if `recent.add` failed (non-fatal, `remember`). Either add a test (project:open, then `recent.add` throws, then re-open the same path) or delete the clause (YAGNI). T2.
- **L2** `settings-ipc.ts:22` `removeRecentResult(recent, path)` can be replaced by `recent.remove(path).then(() => ok({}))` with 0 red: the S-03 third site is tested at the helper, not at the binding. A thin test with `appPaths` mocked, or accept. T2.
- **L3** S-04 read-side clamp (`recent-projects.ts:38` `clampName(name)` in `parseItems`) is untested: remove it, 0 red. It only matters for a file written by another build or by hand. Add one case or drop the read-side call.
- **L4** `getSettingsSnapshot` answers defaults silently before `configureSettings` (`settings-store.ts:109`), while `readSettings` throws "not configured" (`:116`). A consumer wired before registration would see 20 GiB as the cache limit with no signal (S1/S3). Order is correct today and untested; pin it with a one-line test on `registerAllHandlers` order, or make the snapshot throw until configured.
- **L5** Settings write ordering: moving `current = next` before `writeJsonFile` (`settings-store.ts:74-75`) leaves 211/211 green. Add "failed disk write leaves the snapshot and listeners untouched" (the existing "rejected write" test only covers validation).
- **L6** `derived-store.ts:62-68`: two `refreshOne` for one asset (proxy `job:done`, then thumbs `job:done`) have no ordering guard, so an older `media:getDerived` answer arriving later overwrites a newer one until the next `job:done`. Add a per-asset sequence number; low odds, easy fix.
- **L7** `recent-projects.ts:55` `await rename(...).catch(() => undefined)`: if the move-aside fails (dir not writable), `load` returns `[]` and the next `add` overwrites the damaged or newer-version file, the exact thing R3/S-04 prevent, with no log line. Log `{ reason: errnoCode(err) }` and, better, refuse the write when the move failed. T2: no test for it.
- **L8** `autosave-service.ts:75-79` `makeRoom` is serialised per project id only (`project-commands.ts:73-81`), so two NEW ids written at once at 49 records can both pass and leave 51. Self-heals at the next `listRecovery`. Accept; note it next to `MAX_AUTOSAVE_RECORDS`.

## Review-lessons re-walk
- T2: 29 of 35 mutants killed; the 6 survivors are L1, L2, L3, L5 and 2 equivalent (epoch terms). T1: autosave tests use records of one shape but the R4 test now plants foreign names. T4: no vacuous loops found. T5: R7 is the unpinned policy. S1: L4. S3: `store()` throws, `getSettingsSnapshot` does not (L4). C1/C2: temp names random, per-id queue and per-file queue unchanged. G6: S-01 fails closed (falls to the recent check, which fails closed on read error). V2: largest files 173/171/181 lines.

## Tech debt
- `project-actions.ts:38-40` `markUnsaved` history marker (R7), `project-store.ts:47,168` redundant epoch terms, `autosave-service.ts:75` unserialised `makeRoom` (L8).

## Declined to judge
- `cacheLimitBytes` has no upper bound (`settings-store.ts:21`, `Number.isInteger(1e300)` is true; `0` is accepted): the audit assigned the clamp to P04, which I did not review.
- Whether P04's startup eviction runs after `configureSettings`: P04 code is out of scope (only the call site `media-ipc.ts:16` was read).
- Schema `maxLength`/`maxItems`: deferred to contract v3 by the owner.

## Positive observations
- Every round-2 security fix has a named test that goes red under mutation; the R4 test now isolates the TTL.
- `markSaved(path, at)` with an opaque `{epoch, id}` token removes the synthetic marker entry cleanly and covers the history-limit edge.
- `getSettingsSnapshot`/`onSettingsChanged` is small, copy-safe, and isolates a throwing listener.

## Recommended actions
1. R7: replace the recover marker with a store-level "unsaved" (a token that no cursor equals) plus the test, before P05.
2. L7: log the failed move-aside and do not overwrite; L1/L5: one test each (or delete the L1 clause).
3. L2, L3, L4, L6: add when next in these files; none blocks P04.
4. Re-run the full gate after P04 lands (the 2 `tsc -p tsconfig.node.json` errors are P04's).
5. `project-manager`: T-022 and T-024 can go to done on the Plan tasks line; record R7 and L1-L8 in T-018.

## Questions for the user

1. Fix R7 (recover marker undoable) now or with T-018 before P05?
   - Khuyến nghị: now, in a small T-024 follow-up (about 6 lines in `project-store.ts` plus 1 test and deleting `markUnsaved`); P05 makes Ctrl+Z habitual.
   - Hệ quả nếu chọn sai: a user who recovers and presses Ctrl+Z can close with no prompt and autosave stops; the old record is offered again at next start, so only the convenience is lost unless the 30-day TTL or the 50-record cap evicts it first.
   - Độ tin cậy: 85% (reproduced; cite `project-actions.ts:38-40,149`, `project-store.ts:73,77`).
