## Summary
- Scope: /Users/nguyenvanmanh/AI-Workspace/src/OnADate · paths (no git, per brief): `src/main/media/relink-{service,walk,ipc}.ts`, `src/main/security/path-guard.ts`, `src/main/dialog/dialog-ipc.ts`, `src/main/media/media-protocol*.ts`, `src/renderer/features/relink/**`, `src/shared/ipc-{contract,schemas}.ts` · surface: authz, upload (local file access), PII · env: Electron 45.3 macOS arm64, threat = compromised renderer → IPC → main
- Verdict: MERGE_WITH_FOLLOWUP (no floor applies: authorization exists, the user picked the folder; same ruling as P03 S-01)
- Findings: 0 Critical, 0 High, 1 Medium, 3 Low · scanner: 0 findings on 15 files (run inline, markdown output) · gitleaks: not run (not installed) · npm audit: not run (no lockfile in scope)
- Top finding: S-01. `dialog:pickFolder` gives a recursive read grant for the whole session. `media:import` / `ensureDerived` / `relinkCheck` all accept it, so it reaches far beyond the walk.
- Not assessed: P07 preview consumers of grants; e2e/packaged behaviour (brief forbids e2e/build); macOS TCC prompts for protected folders (needs a packaged app).

## Findings
### S-01 [Medium] The folder grant from `dialog:pickFolder` is wider and longer-lived than the relink search needs
- Boundary: renderer → `dialog:pickFolder` (one user click) → `readDirs` → every `resolveAllowed(p,'read')` consumer.
- Scenario (compromised renderer, user picks `~` or `~/Movies` after a "find missing media" prompt):
  - A. Content read: `media:import {paths:["~/Library/…/x.m4a"]}`, then `media:ensureDerived`, then the renderer fetches the proxy, thumbs and waveform through `beto-media:`. This works for any file under the folder that the `mov,mp3,aac,wav` demuxers decode, including hidden dirs, bundles, and files with a wrong or missing extension. The walk skips hidden entries, bundles and symlinks. This route skips nothing.
  - B. Oracle: `media:relinkCheck {candidatePath:"~/.ssh/id_ed25519", asset:<any>}` returns `FINGERPRINT_MISMATCH` with `details.candidateFingerprint = {sizeBytes, headTailSha256}`. That is existence, exact size, and the SHA-256 of the whole file when it is ≤ 2 MiB (`fingerprint.ts:29`). It confirms guessed content for any non-media file.
  - C. Lifetime: the grant stays after the search. It ends only at `clearGrants()` (`project-commands.ts:69` on the next project open, `create-main-window.ts:44`).
- Evidence:
  - `dialog-ipc.ts:79` `return ok({ path: chosen ? allowReadDirectory(chosen) : null });`
  - `path-guard.ts:114` `for (const dir of [...readDirs, ...appReadDirs]) if (inside(dir, target)) return target;`
  - `media-import-service.ts:28-31`: only `resolveAllowed` + `isFile`, no extension re-check.
  - `relink-service.ts:37-53`: fingerprint + `fail(..., { candidateFingerprint })`. `ipc-dispatch.ts:16` returns handler results unfiltered.
  - PoC (scratch copy of the real `path-guard.ts`): with `allowReadDirectory(picked)`, `resolveAllowed('picked/.ssh/id_x','read')` returns the path, and `isReadInput` returns false. Symlink and `..` escapes return `null`.
  - Not reported before: P04 S-04 closed the direct protocol route; the import → derived route and the relinkCheck oracle are new.
- Impact: the user's videos/audio under the picked folder (personal data), plus size/hash disclosure of any file there. Consent was "search my missing clips", not "let the app read this tree".
- Remediation:
  - Make the picked folder a search-root token, not a read grant. In `path-guard.ts`, add `allowSearchRoot(dir)` (a separate `searchRoots` set, cleared by `clearGrants`) and `takeSearchRoot(p): string | null` (canonicalise, exact match, delete, return canonical).
  - `dialog-ipc.ts:79` calls `allowSearchRoot`. `relink-service.ts:59` uses `deps.takeSearchRoot(folder)` in place of `resolveRead`.
  - Matches keep their exact `allowRead` (`:87`). Remove `readDirs` from `resolveAllowed`, or delete `allowReadDirectory` once it has no caller.
  - The renderer only uses the folder once (`relink-flow.ts:45-50`), so the UI does not change.
- Verify with:
  - `test_pathGuard_search_root_is_not_a_read_grant` in `tests/unit/main/path-guard.test.ts`. Arrange: `allowSearchRoot(d)`. Act: `resolveAllowed(d+'/a.mov','read')`. Assert: `null`.
  - `test_relinkCheck_file_under_picked_folder_is_MEDIA_NOT_FOUND` and `test_relinkSearch_second_call_with_same_root_is_refused` in `tests/integration/relink/relink-ipc.test.ts`.
- Confidence: high (code path + guard PoC). Reach A needs the file to decode with the whitelisted demuxers.

### S-02 [Low] A derived cache dir itself passes as a search root, and walked files are not checked against the cache
- Scenario: the renderer calls `media:relinkSearch {folder: "<Caches>/…/proxies", assets:[{fingerprint of a proxy it read via beto-media}]}`. `resolveAllowed` returns the dir (`appReadDirs`, `inside(dir,dir)`), and `isDerivedPath(root)` is false because the matcher needs `d + sep`. The proxy gets `allowRead` and becomes the asset's `originalPath`. Picking `~` also walks `~/Library/Caches/...` (not hidden).
- Evidence: `relink-service.ts:60` `if (root === null || deps.isDerivedPath(root))`; `derived-dirs.ts:17` `p.startsWith(d + sep)`. The loop at `relink-service.ts:69-87` has no per-file `isDerivedPath` (reviewer L3). PoC: `resolveAllowed(proxies)` is non-null and `derived=false`.
- Impact: integrity only. A low-res proxy can become a "source". No new read, since cache files are already readable.
- Remediation: in the loop, `if (deps.isDerivedPath(file.path)) continue;`. Refuse a root that equals a derived dir or contains one (`isDerivedPath(root + sep + 'x')` or an `isDerivedDirOrAncestor` helper). S-01 also removes `appReadDirs` from root resolution.
- Verify with: `test_relinkSearch_cache_dir_as_root_is_IO_PERMISSION_DENIED` and `test_relinkSearch_skips_files_under_derived_dirs` in `tests/unit/main/media/relink-service.test.ts`.
- Confidence: high.

### S-03 [Low] The walk has no bound on directories, depth, time, mounts or concurrent searches
- Scenario: the user picks `/` or `/Volumes`, or a compromised renderer fires N concurrent `relinkSearch` calls on a granted root. The walk enters other mounts. A stalled SMB/NFS `readdir` pins libuv threads (4 by default), so all main fs I/O stalls (autosave, protocol, logs). Empty-directory trees never count toward the 20,000 cap.
- Evidence: `relink-walk.ts:21-28` (no dir/depth counter, no `st_dev` check, `next` unbounded); `relink-ipc.ts:8` (no single-flight). The dir cap is reviewer L1; mount crossing and concurrency are new.
- Remediation: cap directories (e.g. 50,000) and depth (e.g. 32). Skip a subdir whose `lstat().dev !== rootDev`. Refuse a second search while one runs (`JOB_RUNNING`). Add an overall deadline that stops the walk and returns the partial `unresolved`.
- Verify with: `test_relinkWalk_stops_at_directory_cap` and `test_relinkSearch_concurrent_call_is_JOB_RUNNING`.
- Confidence: medium (stall needs a hung network mount; not reproduced).

### S-04 [Low] A dir → symlink swap after listing lets a walked file and its grant come from outside the root
- Scenario: a local same-user process swaps `root/sub` for a symlink between the parent `readdir` and `readdir(sub)`. `lstat(join(dir,name))` follows the intermediate link. `grantRead(file.path)` canonicalises to the outside target and grants it. The renderer cannot do this swap itself, and a grant needs a matching fingerprint plus a successful probe (reviewer L4).
- Evidence: `relink-walk.ts:26,39`; `relink-service.ts:87` `const granted = deps.grantRead(file.path);`.
- Remediation: before `grantRead`, canonicalise `file.path` and require `inside(root, canonical)`. Otherwise skip the file and log the code only.
- Verify with: `test_relinkSearch_match_resolving_outside_root_is_not_granted` (inject a `resolveRead`/`grantRead` that returns an outside path).
- Confidence: high on the mechanism, low on reach (outside the renderer threat model).

## Threat model
| Boundary | Threats considered | Controls found (path:line) | Gaps |
|---|---|---|---|
| renderer → `dialog:pickFolder` | forged folder, broad pick (`/`, `~`) | path comes from the OS dialog only (`dialog-ipc.ts:77-79`) | grant is recursive and session-long (S-01) |
| renderer → `media:relinkSearch` | forged folder, `..`, symlink, cache dir, DoS | `resolveAllowed` canonicalises (`path-guard.ts:15-55`), schema `absPath` (`ipc-schemas.ts:17,68`), symlinks/hidden/bundles skipped (`relink-walk.ts:26-28,39-40`), 20k file cap | cache root (S-02), unbounded dirs/mounts/concurrency (S-03), swap (S-04) |
| renderer → `media:relinkCheck` | arbitrary candidatePath | needs a grant; derived refused (`relink-service.ts:37-38`) | any file under a folder grant → size/hash oracle (S-01 B) |
| walk → `allowRead` | grant on non-media / project file | grant only after hash match + ffprobe success under the demuxer whitelist (`relink-service.ts:80-87`, `ffmpeg-spawn-policy.ts:27`) | S-04 |
| grant → `beto-media:` | originals served | derived-only (`media-protocol-handler.ts:73`) | none; reached indirectly via import (S-01 A) |
| logs | path leakage | codes/counts only (`relink-service.ts:45,77,84,100`; `relink-walk.ts:33`; `io-errors.ts:2,12`) | none |

## Checked, no finding
- `..` and symlink escape from the picked folder resolve to `null` (`path-guard.ts:17,24-27,39-52`; PoC).
- A folder grant never yields write (`path-guard.ts:111-112`; PoC `write on picked file: null`).
- A folder grant does not open or write-grant a project under it (`project-commands.ts:55-59`, P03 S-01 fix).
- `computeFingerprint` opens `O_NOFOLLOW|O_NONBLOCK` and refuses non-regular files (`fingerprint.ts:14-22`).
- Hard links: the renderer cannot create them. A pre-existing user hard link is the user's own data. No escalation.
- Search grants only exact files that matched; the renderer must already know size + head/tail hash + duration (`relink-service.ts:80-88`).
- Error codes are not paths: `notFound` and `IO_PERMISSION_DENIED` carry fixed reasons (`relink-service.ts:33,60,62`).
- Integration `tests/integration/relink`: 3 files, 22/22 passed (my run).

## Next steps
1. <owner: fullstack-developer> fix S-01 (search-root token), then S-02 and S-04 (a few lines in `relink-service.ts`); S-03 caps with reviewer L1/L2.
2. <owner: tester> add the tests above; keep the 22 relink integration tests green.
3. <owner: code-reviewer> re-review after the fixes; Risk for P06 can drop to low once S-01 is closed.

## Unresolved questions
1. Should picking a folder still allow `media:import` of files under it (the "accept a mismatched file from the folder" use case)?
   - Khuyến nghị: no. The current flow imports only from `dialog:openMedia` (`relink-flow.ts:67,95`), so S-01 removes nothing the UI uses.
   - Hệ quả nếu chọn sai: if the folder grant is kept, the S-01 reach stays (proxies of any decodable file under `~`). If removed and a future UI needs it, that UI must call `dialog:openMedia`, which is one more click.
   - Độ tin cậy: high.
2. Should `dialog:pickFolder` refuse `/`, the home folder itself, or `~/Library`?
   - Khuyến nghị: not needed after S-01, because a search root only lets main walk it and grant exact matches. Add only the S-03 caps.
   - Hệ quả nếu chọn sai: refusing home blocks a legitimate "search everything" relink. Allowing it without S-01 keeps the wide grant.
   - Độ tin cậy: medium.

## Re-audit 1 (2026-11-17, confirm-only, against "Fix round 1" in fullstack-developer-261116-p06-relink.md)
- Verdict: MERGE_WITH_FOLLOWUP (unchanged class). S-01, S-02 and S-04 are closed. S-03 is mostly fixed, with some Low gaps left. No Medium or higher remains.
- Runs (mine):
  - `npm run test:unit -- tests/unit/main/path-guard.test.ts tests/unit/main/media/relink-service.test.ts`: 2 files, 47/47 passed.
  - `npm run test:integration -- tests/integration/relink`: 4 files, 28/28 passed.
  - No e2e, no build, no git.
- PoC: scratch copies of the fixed `path-guard.ts`, `relink-walk.ts` and `relink-cache-guard.ts` (logger stubbed) in `scratchpad/p06r1/poc.ts`. Nothing was written to the repo.

| ID | Status | Evidence |
|---|---|---|
| S-01 | closed | `dialog-ipc.ts:80` `allowSearchRoot(chosen)`. `path-guard.ts:110-120` stores the root in a separate set, takes an exact canonical match and consumes it. `resolveAllowed` (`:128-136`) never reads `searchRoots`. PoC: hidden file, visible media and the folder itself under the picked root all give `resolveAllowed` = `null`, so `media:import` (`media-import-service.ts:28`) and `relinkCheck` (`relink-service.ts:52-53`) refuse them. Taking a subfolder gives `null`; a second take gives `null`. |
| S-01 oracle | limited to exact grants | `relinkCheck` resolves through `resolveAllowed`. What it can reach: `readFiles` and `writeFiles` (exact grants); `appReadDirs` (refused by `isDerivedPath` at `:53`, and a dir fails `isFile` at `:55`); `readDirs` (no production writer). Test `test_relinkCheck_file_under_picked_folder_is_MEDIA_NOT_FOUND` (`relink-ipc.test.ts:93`). |
| `allowReadDirectory` callers | none in `src` | `rg` finds only the definition (`path-guard.ts:100`) and the export (`:167`). Test-only callers: `tests/unit/main/path-guard.test.ts` (13 calls), `tests/unit/main/project/project-audit-fixes.test.ts:19,32,44`, `tests/integration/media/protocol-access.test.ts:19`. Removal is T-034. |
| S-02 | closed (side effect, Q1) | Root check: `relink-service.ts:86` `overlapsCache(root)`. Per-file skip: `:105`. `relink-cache-guard.ts:11-15` derives `proxies/thumbs/waveforms` from `derivedPaths` (the `dirname(dirname)` depth matches `cache-manager.ts:84`). PoC: `proxies`, `proxies/k`, the cache base and `~` all give `true`; the picked folder gives `false`. |
| S-03 | partly closed | Closed: caps at `relink-service.ts:21` and `relink-walk.ts:49-50,57,66-67`, plus the `st_dev` skip (`:57`). Single flight: `relink-service.ts:74-75` runs before `takeSearchRoot` (`:84`), and the flag is set synchronously before the first await, so a refused call keeps the root. Gaps, all Low: (a) R-1 below; (b) the entries loop (`relink-walk.ts:55-59`) calls `lstat` on every subdir of one huge directory and fills `next` past `maxDirs` without checking `expired()`; (c) the depth cap is silent. In the PoC a file at depth 41 was not yielded and `stoppedBy` stayed `null`, so the log at `relink-service.ts:134` is skipped. (b) and (c) need a tree the user picked; the renderer cannot create one. |
| S-04 | closed | `relink-service.ts:139-151` `grantInside`: canonicalise, `isInside(root, …)` (`relink-walk.ts:32-35`, excludes the root itself), then grant the canonical path. PoC: a file reached through `picked/lnk/` resolves outside, so `isInside` is false. Reviewer L2 is also closed (try/catch at `:145-150`). |

### R-1 [Low] A hung root holds the single-flight flag until restart
- Scenario: the user picks a folder on a stalled SMB/NFS mount. `readdir` or `lstat` never settles. The deadline is checked only between awaits (`relink-walk.ts:49,67`, `relink-service.ts:100`). `finally { searching = false }` (`relink-service.ts:78-79`) never runs, so every later `relinkSearch` returns `JOB_RUNNING` until the app restarts. One libuv thread stays pinned. Other main-process I/O keeps working, because this is one search, not N.
- Remediation (optional): keep the flag; add the hint "restart to search again" for `JOB_RUNNING` when the running search is older than `deadlineMs`. Do not release the flag early: that re-opens S-03 thread stacking.
- Confidence: medium (not reproduced; needs a hung network mount).

### Questions (Re-audit 1)
1. With S-02 as implemented, picking `~` (or `/`, or `~/Library`) is refused with `cache-folder`, because the cache lives in `~/Library/Caches/<app>` (`relink-cache-guard.ts:15`, the `isInside(root, dir)` branch). That contradicts the PM ruling "no refusal of `/`/home". The branch came from my own S-02 remediation wording, and it is redundant given the per-file skip at `relink-service.ts:105`.
   - Khuyến nghị: drop only the `isInside(root, dir)` ("contains") branch. Keep "is" and "inside" plus the per-file skip. Add `test_relinkSearch_root_that_holds_the_cache_skips_cache_files_and_finds_others`.
   - Hệ quả nếu chọn sai: keeping it means a user who picks home gets an unexplained "cannot use this folder" and must pick a narrower folder. Dropping it without the per-file skip would bring S-02 back (the skip exists today).
   - Độ tin cậy: high.
2. Report the depth cap as `stoppedBy: 'depth'` (S-03 gap c)?
   - Khuyến nghị: yes. It is a one-line flag in `relink-walk.ts:57`, so the "stopped early" log covers it. Low priority.
   - Hệ quả nếu chọn sai: none for security. Support loses the reason a deep clip was "Chưa tìm thấy".
   - Độ tin cậy: medium.
