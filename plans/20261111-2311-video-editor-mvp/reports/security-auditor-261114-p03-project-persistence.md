## Summary
- Scope: /Users/nguyenvanmanh/AI-Workspace/src/OnADate · working tree (not a git repo, no RANGE) · P03 files: `src/main/project/*`, `src/main/settings/*`, `src/shared/project-migrations/index.ts`, `src/main/security/{path-guard,file-identity}.ts`, `src/main/dialog/{dialog-ipc,save-target,vet-media-paths,allowed-extensions}.ts`, `src/renderer/features/project/*` · surface: authz (renderer → main), PII (local user files, user name in paths), DoS · env: Electron 45.3.0, macOS arm64, Node v24.15.0, unit level only (no Electron run)
- Verdict: MERGE_WITH_FOLLOWUP. No Critical or High. The "authorization missing on a path to personal data" floor does not apply to S-01: authorization exists (the user picked the folder). The bug is that a READ grant on a folder turns into a WRITE grant, limited to `.beto.json` files that pass validation. Fix S-01 before P06 makes folder picks routine (relink).
- Findings: 0 Critical, 0 High, 1 Medium, 4 Low · scanner: 0 findings, 39 files (`$SCRATCH/audit/p03/scanner.md`) · gitleaks: not run (not installed) · npm audit: not run (no lockfile change in scope) · scoped unit `tests/unit/main/project tests/unit/renderer/project tests/unit/shared/project-migrations.test.ts`: 13 files, 139/139, exit 0
- Top finding: S-01. After any `dialog:pickFolder`, the renderer can call `project:open` on any `.beto.json` under that folder. That gives it a write grant and a persistent recent-list entry for a project the user never opened, so it can overwrite that project.
- Owner decisions ruled: H1 route 1 fix holds (PoC re-run: no grant). H1 route 2 acceptance holds: CSP has no network sink, and grants are limited to media-extension regular files. The recover Ctrl+S rule holds, but its trust input (the recent list) is reachable through S-01. Deferring `project:close` holds: the window-close `clearGrants` is still wired (`create-main-window.ts:38-41`).
- Not assessed: real Electron IPC (max message size, deep-nesting deserialisation; no Electron run). The `beto-media://` handler and P04 consumers of `cacheLimitBytes` (P04 is mid-edit, out of scope). Packaged build.

`$SCRATCH` = `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/2dd55e4c-74bb-406c-a792-b2192f513b8b/scratchpad`. PoCs are in `$SCRATCH/audit/p03/copy/tests/unit/main/project/audit-p03.test.ts` and `audit-deep.test.ts`, in a scratch copy of `src/` + `tests/`. Output: `$SCRATCH/audit/p03/poc-run.txt`. The repo was not modified.

## Findings

### S-01 [Medium] A folder READ grant becomes a WRITE grant plus recent-list trust for every project file inside it
- Boundary: renderer → `project:open` → `guard.allowWrite` → `project:save` (overwrite) / `recent.add` (trusted after restart).
- Scenario:
  1. A compromised renderer calls `dialog:pickFolder`, a live P01 channel, with a "find missing media" pretext. The user picks `~/Movies`, which grants recursive READ (`dialog-ipc.ts:79`).
  2. The renderer calls `project:open {path: "~/Movies/client-B.beto.json"}`, a project the user never opened. `authorizeRead` accepts it through the directory grant (`project-commands.ts:50-51`).
  3. After validation, `open` calls `guard.allowWrite(canonical)` (`:106`) and `remember(canonical)` (`:107`).
  4. `project:save` with a forged valid project overwrites `client-B.beto.json`. No `.bak` is written for a same-version file.
  5. The path stays in recent, so it is write-grantable again after a restart without any dialog (`authorizeRead` `:52-54`). It also counts as a trusted `originalPath` for recover.
  6. Opening the file also grants reads on its media (H1 route 2), but the owner already accepted that reach.
- Evidence:
  - `src/main/project/project-commands.ts:50` `const granted = guard.resolveAllowed(path, 'read');`. `resolveAllowed` returns true for anything under `readDirs` (`path-guard.ts:114`).
  - `:106` `guard.allowWrite(canonical); // M9`. M9 meant "the file the user picked in `dialog:openProject`", not any readable file.
  - PoC A1 (`audit-p03.test.ts`): `{opened: true, writable: '<tmp>/Movies/other-client.beto.json', saved: true, recentAdded: [same path ×2]}`. The file now has the renderer's `name`.
- Impact: integrity of the user's other projects under any picked folder, which can be `~`, and persistent trust for them through the recent list. Content is bounded to schema-valid projects, but the user's timeline and captions are lost. No backup exists for v1 files.
- Remediation (inside P03's OWNED paths, existing guard API): in `authorizeRead`, accept an existing grant only when it is an exact file grant, not a directory grant. Add `'isReadInput'` to the `Guard` Pick and use:
  ```ts
  const granted = guard.resolveAllowed(path, 'read');
  if (granted !== null && (guard.isReadInput(granted) || guard.resolveAllowed(granted, 'write') !== null)) return granted;
  ```
  This works because `dialog:openProject` and the recent route both use `allowRead`, which fills `readFiles`. Everything else falls through to the recent-list check. A cleaner long-term option is a `hasFileGrant(p)` in `path-guard.ts` (P01/T-021 owner).
- Verify with: `test_projectCommands_open_project_reachable_only_through_a_folder_grant_is_denied_and_not_remembered` in `tests/unit/main/project/project-commands-open.test.ts`. Arrange: `allowReadDirectory(dir)` and a valid `dir/x.beto.json`. Act: `open({path})`. Assert: `IO_PERMISSION_DENIED`, `resolveAllowed(x,'write') === null`, `recent.added` is empty.
- Confidence: high (reproduced). Reach depends on a renderer compromise plus one user folder pick.

### S-02 [Low] Autosave records are not size-capped when written, and the count is capped only at the next startup
- Boundary: renderer → `project:autosave` → `writeAutosave` → `userData/autosave/`.
- Scenario: a compromised renderer sends `project:autosave` with random uuids. Each `project` carries a huge `name` (the project schema has no `maxLength`/`maxItems`: `project-schema-defs.ts:8`, `arrayOf` at `:23`).
  - Every call succeeds and writes a file. 120 records in one session was measured, with no cap.
  - At the next start, `listRecovery` keeps the newest 50 by mtime regardless of size.
  - Records over 64 MiB are never listed, so the UI cannot discard them, and `recover` on them returns `INTERNAL`. They occupy disk invisibly for up to 30 days.
  - Records just under 64 MiB are read and parsed one after another at every start. One record took 143 ms to parse at 63.8 MiB in Node 24, so about 7 s plus I/O on the main thread for 50.
- Evidence:
  - `src/main/project/autosave-service.ts:54`: `writeFileAtomic(..., JSON.stringify({...project...}))`, with no size check against `MAX_RECORD_BYTES` (`:17`). The cap is applied only on read (`:63,125`).
  - `pruneRecords` `:77-92` runs only from `listRecovery`.
  - PoC A3: `{written: true, listed: ['small'], stillOnDisk: true, sizeMiB: '65.0', recover: 'INTERNAL'}`. PoC A3b: 120 records on disk before `listRecovery`.
- Impact: disk consumption and startup latency that outlive the compromise. A legitimate project over 64 MiB would also be "autosaved" successfully but be unrecoverable, a silent data-loss path, though very unlikely at real project sizes.
- Remediation:
  1. In `writeAutosave`, refuse when `Buffer.byteLength(json) > MAX_RECORD_BYTES` (return `VALIDATION_ERROR`, so the renderer shows "Autosave failed").
  2. Refuse a new id when 50 records already exist (or prune the oldest at write time).
  3. Optionally add `maxLength` to `name`/`text` in the project schema (contract owner).
- Verify with: `test_autosave_record_over_the_read_cap_is_refused_and_nothing_is_written` in `autosave-service.test.ts`.
- Confidence: high on the mechanism. Medium on the per-record ceiling: Electron's IPC message limit was not measured.

### S-03 [Low] L5 is incomplete: three log sites still write absolute paths, which include the macOS user name
- Evidence:
  - `src/main/project/project-commands.ts:44` `log.warn('recent list not updated', { err })`. `:119` `log.warn('autosave not removed after save', { err })`. The logger serialises `err.message` (`logger.ts:14`), and Node fs messages embed the path.
  - PoC A5 logged `EACCES: permission denied, open '/private/var/folders/.../userData/recent-projects.json.77b58a60eee4.part'`. In production that is `/Users/<name>/Library/Application Support/...`.
  - Third site: `settings-ipc.ts:22-25`. `recent.remove` propagates EACCES (M4 change), and `ipc-dispatch.ts:17` logs the full `err`.
  - No file content is logged. JSON parse errors are swallowed (`project-file-service.ts:49-54`).
- Impact: the user's account name, which is often their real name, ends up in `logs/main.log`, which users attach to bug reports. No project paths leak through these three sites.
- Remediation: log `{ reason: errnoCode(err) }` as `atomic-write.ts:77-78` and `recent-projects.ts:55` already do. In `settings-ipc.ts`, wrap `recent:remove` in try/catch and `mapIoError`, like `settings:get`.
- Verify with: `test_projectCommands_recent_add_failure_logs_errno_without_a_path_L5` (spy `log.warn`, chmod the userData dir to 0500, save, assert that no logged value contains `'/'`).
- Confidence: high.

### S-04 [Low] A project name over 1 MiB repeatedly wipes the recent list and destroys its `.corrupt` copy
- Scenario: the renderer saves a valid project whose `name` is 1.1 MB. `recent.add` writes `recent-projects.json` over the 1 MiB read cap (`json-file.ts:9`).
  - At the next read the file is treated as `corrupt` and renamed to `.corrupt` (`recent-projects.ts:45-47`), so the list shows as empty.
  - The next `add` rewrites the oversized entry, and the next read renames over the previous `.corrupt`, so the original entries are lost.
- Evidence: PoC A4: `{items: 0, corrupt: true, hasA: false}`.
- Impact: the convenience list and the after-restart trust list are lost, so the user has to re-pick files. No escalation.
- Remediation: truncate `name` in `recent.add` (for example 256 chars) or add `maxLength` to the schema's project `name`. Use a timestamped `.corrupt` name (`<file>.<ISO>.corrupt`) or keep only the first one (`link` with EEXIST tolerated, as backups do).
- Confidence: high.

### S-05 [Low] Autosave stamping turns a session folder grant into per-file grants that survive `clearGrants` and restarts
- Evidence: `project-commands.ts:130` stamps `guard.resolveAllowed(a.originalPath, 'read')`, which is true for any file under a `readDirs` entry. PoC A2: after `allowReadDirectory(Lib)`, an autosave, then `clearGrants()` and `recover`, `Lib/private.mov` is read-granted again.
- Impact: none beyond the accepted H1 route 2 (a saved-then-reopened forged project reaches the same files). Listed so P06 knows that folder grants are not session-scoped through autosave.
- Remediation (optional, same API as S-01): stamp only when `guard.isReadInput(canonical)` (exact file grants).
- Confidence: high.

## Owner decisions: rulings
| Decision | Ruling | Evidence |
|---|---|---|
| H1 route 1: main-stamped `grantedMedia` | Holds. A renderer-named path is filtered at write time (`project-commands.ts:130`) and again at recover (`autosave-service.ts:136-137`). A forged or old record grants nothing. The autosave dir is not addressable by renderer paths (`index.ts:37-39`; only proxies/thumbs/waveforms are app dirs), and `project:save` requires `.beto.json`, so the renderer cannot plant a `<uuid>.json` record. | Existing H1 tests pass (139/139). PoC A2 shows the only residual is S-05. |
| H1 route 2 accepted | Holds for MVP. Grants are limited to regular files whose canonical name has a media extension (`vet-media-paths.ts:33`). CSP `connect-src 'self' beto-media:`, `img-src 'self' data: blob: beto-media:` (`src/renderer/index.html:8`) gives no network sink. The remaining sinks are user-shared outputs (P08 export). The existence oracle (`missingAssetIds`) is limited to media-extension paths. | Read: `asset-resolver.ts:19-22`, CSP. |
| Recovered Ctrl+S overwrites only when the original is in recent | Holds. `originalPath` in the record is main-filtered to write-granted paths (`:128`), and recover re-checks the extension, recent and mtime (`:147-149`). Weak point: what counts as "in recent" is widened by S-01. | Read + existing tests. |
| `project:close` deferred | Holds. Grants also end on the next open/recover and on window close (`create-main-window.ts:38-41`). | Read. |

## Threat model
| Boundary | Threats considered | Controls found (path:line) | Gaps |
|---|---|---|---|
| `project:open` | ungranted path, alias/symlink, non-project file, FIFO, huge/deep JSON, newer schema, write grant on failure | `project-commands.ts:49-55,99-107`; `project-file-service.ts:37-47` (O_NOFOLLOW, isFile, 64 MiB); migrate before validate `:76-84`; deep nesting returns `INTERNAL` without crashing main (PoC: `structuredClone` RangeError caught by `ipc-dispatch.ts:16-18`) | S-01; FIFO block (reviewer L2, still open: no O_NONBLOCK) |
| `project:save` | write outside grant, symlink/hard link to media, newer-schema overwrite, temp-name plant, backup clobber | `:114-117`; `atomic-write.ts:47,56-71` (O_EXCL\|O_NOFOLLOW, rename); `project-file-service.ts:116-123` (newer refused, backup via link EEXIST) | none new |
| `project:autosave` | forged `originalPath`, forged asset paths, `projectId` with `../`/NUL/long, disk fill | `:128,130`; `ID_PATTERN` anchored, no `m` flag (`autosave-service.ts:16,50`); IPC `format: uuid` (`ipc-schemas.ts:18,62-63`) | S-02, S-05 |
| `project:recover`/`listRecovery`/`discardRecovery` | grant minting, deletion outside the dir, symlinked records, junk | `autosave-service.ts:81` (only uuid names), `:147` `unlink` removes a link, not its target; O_NOFOLLOW read `:125` | S-02 (invisible >64 MiB records) |
| `recent:*` | poisoning, path probing, corrupt handling | add only after a successful open/save (`:107,120`); `has` exact canonical (`recent-projects.ts:79-81`); renderer only removes | S-01 (poisoning via a folder grant), S-04 |
| `settings:*` | fields becoming paths, prototype keys, out-of-range values | no path field; `additionalProperties:false` plus per-field rules (`settings-store.ts:17-23,55-58`) | `cacheLimitBytes` has no upper bound (`:20`); P04 must clamp it (not a P03 defect) |
| Logs | file content, absolute paths | `traced` logs `{channel, code, reason}` (`project-commands.ts:79-86`); `io-errors.ts` details = errno only | S-03 |

## Checked, no finding
- Writes overwriting an imported media file (T-021). The `project:save` target must canonically end in `.beto.json` (`project-commands.ts:116`, `save-target.ts:31`). A hard link of media named `x.beto.json` is replaced by rename (new inode), and the media's own entry is untouched. Backups `<stem>.v0.bak.json` and temp `.part` files are exclusive and never carry a media extension. `dialog:saveProject`'s `() => false` (`dialog-ipc.ts:68`) is safe for that reason. Autosave, settings and recent write only main-named paths under userData.
- Autosave TTL/cap deletion stays in the autosave dir and touches only `<uuid>.json` names (`autosave-service.ts:80-81,145-147`). `stat` follows a planted symlink but `unlink` removes only the link.
- The `.corrupt` rename and settings/recent writes use main-owned paths only (`settings-ipc.ts:10-12`, `recent-projects.ts:90`). O_NOFOLLOW reads turn a symlinked file into `corrupt`, never a follow.
- `projectId` path characters: the IPC `uuid` format plus `ID_PATTERN` (`^...$`, no multiline) reject `../`, NUL, newlines and long strings before any path is built.
- `JSON.parse` of 10 MB of 5M-deep nesting completes (726 ms). `structuredClone` overflows and the dispatcher turns it into `INTERNAL` (`audit-deep.test.ts`: 218 ms, main survives).
- Renderer: no `dangerouslySetInnerHTML`/`innerHTML`/`window.open`/`eval` under `features/project` (rg: 0). Recent names and paths render as React text. Test hooks are gated by `__TEST_HOOKS__` (`register-test-hooks.ts:5`).
- Error responses carry no paths or content: `parseJson` drops the parser message (`project-file-service.ts:49-54`), and `mapIoError` returns errno only.

## Next steps
1. fullstack-developer (P03 owner): S-01 (the `authorizeRead` exact-grant rule plus its test), S-03, S-02, S-04. All are inside P03's OWNED paths. Optional: S-05 with the same `isReadInput` rule.
2. fullstack-developer (P04): clamp `cacheLimitBytes` where the cache reads it. Reviewer L2 (`O_NONBLOCK`, read at most `maxBytes+1`) is still open; S-01 widens its reach, because a FIFO named `.beto.json` in a picked folder can block libuv threads.
3. tester: add the named tests. Run the A1 PoC as a regression in the repo suite.
4. code-reviewer: re-review after the fixes. P03 risk can drop to Low once S-01 is closed.

## Unresolved questions
1. Should S-01 be fixed in P03 now, or deferred to P06 (relink), when folder picks become a real UI flow?
   - Khuyến nghị: fix now. It is about 3 lines plus 1 test inside P03's OWNED files and uses the existing `isReadInput` API. `dialog:pickFolder` is already callable today.
   - Hệ quả nếu chọn sai: if deferred, a renderer compromise after any folder pick can overwrite the user's other projects, and they become trusted through recent after restarts. Fixing now costs nothing in features: no legitimate flow opens a project through a folder grant.
   - Độ tin cậy: high (PoC A1 reproduced).
2. Should the project schema get `maxLength`/`maxItems` (contract change) to close S-02/S-04 at the source, or only main-side caps?
   - Khuyến nghị: main-side caps now (the autosave size cap and truncating `name` in recent). Schema bounds in the next contract bump (v3, with `project:close`).
   - Hệ quả nếu chọn sai: schema-only waits for v3 while DoS paths stay open. Main-only leaves other consumers (P05 timeline, P10 text) without bounds on giant strings.
   - Độ tin cậy: medium.
3. Should autosave grants be strictly session-scoped (S-05: stamp only exact file grants, not folder-derived ones)?
   - Khuyến nghị: yes, together with S-01, because it is the same API. It is not required by the route-2 acceptance.
   - Hệ quả nếu chọn sai: if folder-derived grants stay, a recovered project can read media that was reachable only through a past relink folder. That reach equals route 2, so the impact is low. Making it strict may report as missing some media the user relinked by folder but never re-picked, after a crash; P06 should then stamp relinked assets as file grants.
   - Độ tin cậy: medium.

## Re-audit 1 (fix round 2)

### Summary
- Scope: /Users/nguyenvanmanh/AI-Workspace/src/OnADate · working tree (not a git repo) · `src/main/project/{project-commands,autosave-service,project-ipc}.ts`, `src/main/settings/{recent-projects,settings-store,settings-ipc,json-file}.ts`, `src/main/security/{path-guard,file-identity}.ts` (context only), the 3 new tests in `tests/unit/main/project/` · surface: authz (renderer → main), PII (paths in logs), DoS · env: macOS arm64, Node v24.15.0, unit level only (no Electron run)
- Verdict: MERGE_WITH_FOLLOWUP. S-01..S-05 are closed. Each has a test that fails when its fix is reverted (10 of 10 mutants killed). Two new Lows, no Medium or higher.
- Findings: 0 Critical, 0 High, 0 Medium, 2 Low (new) · scanner: 0 findings, 10 files (`$SCRATCH/audit/p03/r1/scanner.md`) · gitleaks: not run (not installed) · npm audit: not run (no lockfile in scope) · `npx vitest run --project unit tests/unit/main/project tests/unit/main/settings` in the repo: 11 files, 111/111, exit 0. `tests/unit/main/settings` does not exist; the settings tests live in `tests/unit/main/project/`.
- Top finding: N-01. A burst of concurrent `project:autosave` calls with new ids bypasses the 50-record write cap (PoC: 249 records on disk). Startup prune restores the cap.
- Not assessed: Electron IPC maximum message size, which decides the real ceiling of N-01 and N-02. `src/main/jobs/**` and `src/main/media/**` (P04, out of scope; `cache/free-space.ts` and `media/derived-service.ts` changed in the repo during this audit).

`$SCRATCH` = `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/2dd55e4c-74bb-406c-a792-b2192f513b8b/scratchpad`. Mutations and PoCs ran only in a scratch copy (`$SCRATCH/audit/p03/r1/copy`, its `node_modules` symlinked to the repo's). After each run the mutated file was restored from the repo. `cmp` shows the 4 mutated files are byte-identical to the repo. The repo was not modified.

### Closure of S-01..S-05 (mutation check)
Script `$SCRATCH/audit/p03/r1/mutate.py`, output `mutation.txt`. Each line reverts one fix in the copy and runs `tests/unit/main/project`. Every run gives exit 1 with "1 failed | 110 passed".

| Finding | Fix (file:line) | Revert | Test that goes RED | Status |
|---|---|---|---|---|
| S-01 | `project-commands.ts:56`: exact grant (`isReadInput`) or write grant, else the recent check | `if (granted !== null) return granted;` | `..._reachable_only_through_a_folder_grant_is_denied_and_not_remembered_S01` | Closed |
| S-05 | `project-commands.ts:137-139`: stamp only `isReadInput` paths | drop `&& guard.isReadInput(p)` | `..._autosave_does_not_stamp_media_readable_only_through_a_folder_grant_S05` | Closed |
| S-02 size | `autosave-service.ts:65`: refuse a record over 64 MiB before `makeRoom` | remove the line | `..._record_over_the_size_cap_is_refused_and_nothing_is_written_S02` | Closed |
| S-02 count | `autosave-service.ts:66,75-79`: a new id evicts the oldest record | remove `makeRoom` | `..._50_records_exist_evicts_the_oldest_at_write_time_S02` | Closed for sequential calls; see N-01 for concurrent ones |
| S-03 (3 sites) | `project-commands.ts:45,124`, `recent-projects.ts:111` (+ `settings-ipc.ts:22` → `removeRecentResult`) | `{ err }` at each site | the 3 `..._S03` tests | Closed |
| S-04 clamp | `recent-projects.ts:29,38,88` | `clampName = name => name` | `test_recent_add_truncates_a_huge_name_..._S04` | Closed; see N-02 for its cost |
| S-04 first-only `.corrupt` | `recent-projects.ts:54-56` | unconditional `rename` | `test_recent_second_damaged_file_..._S04` | Closed |
| listener isolation | `settings-store.ts:76-82` | remove try/catch | `test_settings_onChange_..._a_throwing_listener_does_not_break_the_write` | Holds |

Dev rulings:
- "S-01 also accepts a write-granted file" holds. Write grants come only from user dialogs (`dialog-ipc.ts:39`; `saveExport` `ext` is an enum `mp4|srt` at `ipc-schemas.ts:42`, so it never yields a `.beto.json`), from `open` (after S-01), and from `recover` (requires `recent.has`, and recent is now fed only by exact grants). PoC: a save-panel grant on an existing file opens and is remembered, which is intended, because the user picked it.
- "Write cap 64 MiB" holds: it is the same constant as the read cap (`autosave-service.ts:18,83,145`). `limits` is only a test seam; `project-commands.ts:140` passes none.
- The D3 consequence holds: recovery does not restore media that was relinked through a folder. This is functional and matches D3.

### New findings
#### N-01 [Low] The autosave count cap is not atomic across concurrent new-id writes
- Boundary: renderer → `project:autosave` (many ids at once) → `makeRoom` → `writeFileAtomic`.
- Scenario: a compromised renderer fires 200 `project:autosave` calls with fresh uuids in one tick. `serialFor` serialises per id only (`project-commands.ts:74-81`). Every `makeRoom` calls `readdir` (`autosave-service.ts:76`) before any write lands, so every call sees fewer than 50 records and none evicts.
- Evidence: PoC `$SCRATCH/audit/p03/r1/copy/tests/unit/main/audit/r1-poc.test.ts` gave `{"okCount":200,"onDiskAfterBurst":249,"listed":50,"onDiskAfterStartupPrune":50}`.
- Impact: on-disk records reach 49 + burst size, each up to 64 MiB, until the next startup prune (`listRecovery`). This does not grow without bound: the next new-id write prunes back to 49. Main memory bounds the burst size first, because each record crosses IPC.
- Remediation: run `makeRoom` + `writeFileAtomic` for new ids through one directory-level queue, using `createSerialQueue()` from `json-file.ts:44`. Rewrites of an existing id can stay per id.
- Verify with: `test_autosave_concurrent_new_ids_never_exceed_the_record_cap_S02` in `project-audit-fixes.test.ts`. Arrange: 50 records. Act: `Promise.all` of 20 new-id autosaves. Assert: at most 50 `.json` files.
- Confidence: high (reproduced).

#### N-02 [Low] `clampName` materialises the whole name before truncating it
- Boundary: renderer → `project:save` / `project:open` → `remember` → `recent.add` → `clampName`.
- Scenario: the project schema has no `maxLength` (deferred to contract v3, D2). A renderer saves a project with a 60M-character `name` to its own write-granted file. `[...name]` (`recent-projects.ts:29`) builds a 60M-element array on the main thread. The same happens on every save and every open of that file.
- Evidence: `$SCRATCH/audit/p03/r1/clamp.mjs` on Node 24: 16M chars → 124 ms, +137 MiB heap; 60M chars → 1570 ms, +1460 MiB heap.
- Impact: the main process freezes about 1.5 s per save and takes a GiB-scale transient heap spike, with OOM risk if several large messages are queued. No integrity or confidentiality impact. The cost is new: before the fix the name was stored as-is.
- Remediation: bound the input before spreading it: `[...name.slice(0, MAX_NAME_CHARS * 2)].slice(0, MAX_NAME_CHARS).join('')`. 512 UTF-16 units always hold at least 256 code points, and a split surrogate can only fall past position 256, so it is dropped.
- Verify with: `test_recent_add_clamps_a_huge_name_without_spreading_it_S04`. Arrange: a 20M-character name. Act: `add`. Assert: the stored name length is 256 and the call takes under 50 ms.
- Confidence: medium (Electron's IPC message ceiling not measured).

### Probed, no new hole
- Grant escalation through `isReadInput`: a folder-reachable `.beto.json` passes only if it shares a `dev:ino` with a read-granted file (`path-guard.ts:128-130`). That needs a hard link the renderer cannot create. Media grants cannot match either: they are media-extension only (`vet-media-paths.ts:33`), and `authorizeRead` callers re-check `.beto.json` (`project-commands.ts:58,106`).
- Recent list as a path source: entries are written only by main with a canonical path after an exact-grant open or save (`project-commands.ts:112,125`). `has` is an exact match (`recent-projects.ts:99-101`). A read failure gives `[]`, so access fails closed (`:71-77`). `remove` takes a renderer string but only filters.
- Autosave records as a path source: `originalPath` and `grantedMedia` are main-stamped. Recover re-canonicalises the path and checks the extension, `recent.has` and mtime (`project-commands.ts:156-158`). The ids are uuid-anchored (`autosave-service.ts:16,60,142,165`).
- Size-cap bypass: renderer requests cannot reach `limits`. `grantedMedia` is sliced before measuring (`:62`). The refusal happens before eviction, so an oversized request deletes nothing.
- `onSettingsChanged`: a throwing synchronous listener is caught at both levels (`settings-store.ts:76-82,99-105`). A rejecting async listener reaches `process.on('unhandledRejection')` (`src/main/index.ts:28`), which logs `{ reason }`. That handler could log a path if P04's listener does fs work: a P04 note, not a P03 defect. Listeners cannot alter the store's snapshot (`:60,78`).
- `readJsonFileSync` (`json-file.ts:28-36`): it reads only a main-named path at startup, refuses non-regular files and files over 1 MiB, and never throws.
- Log sites in scope: every warn now logs `errnoCode` only (rg: `project-commands.ts:45,124`, `recent-projects.ts:75,111`, `atomic-write.ts:77-78`). `ipc-dispatch.ts:17` still logs `{ err }`, but P03 handlers no longer throw fs errors through it.

### Next steps
1. fullstack-developer (P03): N-01 (directory-level queue) and N-02 (slice before spread), with the 2 tests above. Neither blocks the merge.
2. fullstack-developer (P04): async `onSettingsChanged` listeners must catch their own errors; the global handler logs `reason` unredacted.
3. code-reviewer: P03 risk can stay Low.

### Unresolved questions
1. Should N-01 and N-02 be fixed before the T-022 merge, or in the next P03 touch?
   - Khuyến nghị: next P03 touch, or together with the full-suite gate after P04. Both are about 3 lines each, Low, and reachable only from a compromised renderer.
   - Hệ quả nếu chọn sai: if deferred too long, a compromised renderer can fill several GB of userData until the next restart, or freeze main about 1.5 s per save. If fixed now, the cost is a short extra review round and no feature impact.
   - Độ tin cậy: high (both reproduced; the only open variable is the IPC message ceiling).
