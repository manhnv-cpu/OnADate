## Verdict
- Critical issues: 0
- Risk: high
- Secret scan: clean (pack scanner, 16 files, 0 findings)
- Typecheck: pass (`npm run typecheck` exit 0)
- Lint: pass (`npm run lint` exit 0, 0 errors)
- Build: not run (told not to; PM runs it. NOTE: `test:e2e` itself runs `BETO_TEST_HOOKS=1 electron-vite build`, so `out/` now holds a TEST-HOOKS build; PM's final `rm -rf out && npm run build` + `check:test-hooks` must replace it)
- Tests: unit 190/190 (exit 0) · e2e 36/36 (`env -u ELECTRON_RUN_AS_NODE npm run test:e2e`, exit 0)
- Handoffs: security-auditor (path-guard grants from picked paths; brief's audit `security-auditor-261113-p01-trust-boundary.md` covers P01, not T-020)
- Plan tasks: 4/4 (contract v2, `.beto.json`, docs, verify), missing: none

## Scope
- Files reviewed: `src/shared/ipc-contract.ts`, `src/preload/index.ts`, `src/main/dialog/{dialog-ipc,allowed-extensions,save-target,vet-media-paths}.ts`, `src/main/security/path-guard.ts` (read for context), tests `tests/unit/main/{vet-media-paths,allowed-extensions,save-target,ipc-dispatch}.test.ts`, `tests/unit/shared/ipc-contract.test.ts`, `tests/e2e/security/{dialog-skipped-paths,project-dialog-extension,save-dialog-grants,web-preferences}.spec.ts`, `tests/e2e/support/window-api.d.ts`, `docs/API_CONTRACT.md`, `database/DATABASE_DESIGN.md`, phase-03 text.
- Base..Head: no git range (not a repo, no commits); files listed by the caller and dev report. Probe script in scratchpad (`.../scratchpad/probe/probe.test.ts`), outside the repo.

## Critical
none

## High

**H1. `dialog:openProject` still grants a read on the symlink TARGET (the S-02 hole closed for media, left open here). Review-lessons S3 (asymmetric branches), S2 (comment false).**
`src/main/dialog/dialog-ipc.ts:59-63`
```ts
if (!hasExtension(chosen, PROJECT_EXTENSIONS)) { ... return ok({ path: null }); }
return ok({ path: allowRead(chosen) });
```
The extension is tested on the string the panel returned; `allowRead` then canonicalises and grants the target. A picked `evil.beto.json -> ~/.ssh/id_rsa` (or any file) gets a READ grant on the target, and the canonical target is returned to the renderer. `vetMediaPaths` fixes exactly this for media (ruling 3) but project open does not use it: no canonical-extension check, no `isFile` check. Related: the comment at `dialog-ipc.ts:69-70` ("a project path always ends in .beto.json and so can never equal a media input") is false through a symlink (`proj.beto.json -> clip.mp4`: save grants WRITE on `clip.mp4` with `rejectInputs=false`, panel "Replace?" confirmed for the link name only).
Fix: vet the project pick like media: `canonicalPath(chosen)`, require `hasExtension(canonical, PROJECT_EXTENSIONS)` and a regular file, grant the canonical path; or reject any symlink. Add an e2e/unit test: `link.beto.json -> secret.txt` returns `{ path: null }` and `resolveAllowed(secret.txt)` is null. Rule on canonical-extension vs refuse-symlink in Q1.

## Medium

**M1. `logSkipped` logs full paths despite "never names" (S2).** `src/main/dialog/dialog-ipc.ts:32`
```ts
const extensions = [...new Set(skipped.map((p) => p.slice(p.lastIndexOf('.') + 1).toLowerCase()))]
```
No dot in the name gives `lastIndexOf = -1`, so `slice(0)` is the whole path; a dot in a directory gives the tail of the path. Probe output: `/Users/x/secret-notes -> /users/x/secret-notes`, `/Users/john.doe/Documents/README -> doe/documents/readme`. `log.warn` writes to `logs/main.log` (logger.ts:30-37), so user paths persist, against the comment on line 29 and the logger header ("Never log user text"). Also the extension string is unbounded. No test asserts log content. Fix: take the basename first and require a dot after position 0, else log `''` or `'(none)'`; cap length (e.g. 16). Add a unit test with an extensionless name and a dotted dir.

**M2. Case-insensitive APFS: grants are keyed on case-sensitive strings, `is-input` guard can be sidestepped by case. Pre-existing in `path-guard.ts` (not caused by T-020), surfaced by the new vet path.** Probe: picking `Clip.MP4` and `clip.mp4` (same file on APFS) both pass `vetMediaPaths` and produce two different grant strings. `isReadInput('/d/CLIP.MP4')` is false when only `/d/clip.mp4` is granted, so `dialog:saveExport` to the source under another case passes the `is-input` check (the panel's "Replace?" does fire, so it needs a user confirm). Fix belongs in the path guard (case-fold on case-insensitive volumes, or compare by `dev:ino`). Hand to security-auditor; not blocking T-020.

**M3. `paths` can hold duplicates.** Probe: `[Clip.MP4, alias.mov -> Clip.MP4, Clip.MP4, realdir/../Clip.MP4]` gives the same canonical 4 times. Contract (API_CONTRACT lines 130-ish) is silent. Renderer will import the same file repeatedly on a multi-select that includes a link and its target. Fix: de-duplicate in `vetMediaPaths` (Set on canonical) and say so in the doc, or state "not de-duplicated" and pin it with a test (T5).

**M4. `ensureExtension` edge cases are unpinned and some output is odd (T5).** Probe (`ext = 'beto.json'`):
- `a.beto.json.json` gives `a.beto.json.beto.json`
- `.beto.json` gives `.beto.beto.json`
- `v.beto.json.` gives `v.beto.json..beto.json`; `v.beto.json ` gives `v.beto.json .beto.json`
- `A.BETO.JSON` kept as is (fine); `v.JSON` gives `v.beto.json` (fine, case kept via length slice)
All still go through the N-01 `exists()` re-check (`path !== panelPath`), so none overwrites silently; this is naming only. The tests (`allowed-extensions.test.ts:35-42`) cover only the happy forms. Fix: either add tests that state the chosen behaviour for these inputs, or special-case (strip trailing dot/space; do not convert when the name before the last segment already ends in `.beto`).

**M5. Missing tests for new branches.**
- `vet-media-paths.test.ts`: no symlink-to-directory (`dirlink.mp4 -> dir`), no mixed-case extension (`Clip.MP4`) case, no duplicate input. All fixtures are ASCII, one directory, T1.
- `project-dialog-extension.spec.ts`: no symlink pick for openProject (the H1 hole is untested).
- No test for a path in `skipped` equal to a `paths` entry beyond the one batch in the unit test (fine, this is only reachable via a race).

## Low

**L1. TOCTOU between vet and grant is small and fail-closed in effect.** `vet-media-paths.ts:26-27`: `grant(canonical)` re-runs `canonicalPath`, so if `canonical` is swapped for a symlink between `isRegularFile` and `allowRead`, the grant lands on the new target (extension/type unchecked). Later reads re-canonicalise, so a swap AFTER the grant is denied (good). Window needs local fs write on the user's own files, renderer cannot reach it. Cheap hardening: `const g = grant(canonical); if (g !== canonical) { skipped.push(p); continue; }` (the grant already returns the canonical string).
**L2. `statSync` follows links on an already-canonical path**, so a swap to a link to a dir/file after canonicalisation is accepted by `isFile`; same window as L1, same fix class (`lstatSync` then `isFile()`).
**L3. Sync fs in main for up to 1000 dropped paths** (`ipc-schemas.ts:44` caps at 1000, G5 satisfied). On a slow or network volume this blocks the main thread; acceptable for MVP.
**L4. Type-scan HIGH is a false positive**: `web-preferences.spec.ts:32` `Object.keys(window.api)` is not an `Object` type. The two LOW `as HTMLInputElement` casts in tests match the pre-existing pattern.

## Checklist walk (12 items)
1 Correctness: H1, M4. 2 Atomicity: only L1/L2 windows; N-01 re-check after rename verified (`save-target.ts:27`, lstat so a dangling link counts). 3 Error handling: `statSync` catch returns false (deliberate, skipped is the visible signal); `callMain` catch returns typed `INTERNAL`. Clean. 4 Data: none. 5 Type safety/lint: clean; no external input cast. 6 Tests: M5; teeth below. 7 Integration: preload, contract, window-api.d.ts, docs agree (below). 8 Observability: M1. 9 Quality: files 31/91/26/32 lines, under cap. 10 Completeness: 4/4; no TODO/FIXME in scope. 11 Security: H1, M2; scanner 0. 12 Performance: L3.

## Focus-point answers
1. vet-media-paths: symlink to dir skipped (probe), `..` collapsed by `resolve()`, symlink to non-media skipped without leaking the target (test + e2e), canonical returned, mixed-case ext accepted (probe). Overlap of `paths` and `skipped` is impossible without a race. See M2/M3/L1/L2.
2. `.beto.json`: plain `.json` open refused with no grant (e2e `test_dialog_openProject_plain_json_is_refused_without_grant`); save conversion and bare-name append both hit the `exists()` re-check and an unrelated `vlog.json` is never granted. But symlink pick not handled (H1); edge names M4.
3. Contract: `IPC_CONTRACT_VERSION = 2` (ipc-contract.ts:10), doc line 12 says 2, Changelog row 2026-11-14 present (API_CONTRACT.md:139), doc test pins doc vs constant vs Changelog. `PickedPaths` matches handler returns (`ok(vetted)` has `paths`, `skipped`), preload returns `ok({ paths: [], skipped: [] })`, `WindowApi.registerDroppedFiles` typed `Result<PickedPaths>`. Renderer cannot call `dialog:registerDropped`: preload `INTERNAL_CHANNELS` (index.ts:29), e2e `test_preload_invoke_internal_channel_registerDropped_is_not_callable_from_renderer` asserts `VALIDATION_ERROR` and no grant. Holds. `dialog:openProject` response is unchanged (`PathResult`), a rejected pick looks like cancel (dev's own Q, acceptable).
4. Tests: names follow `test_[system]_[situation]_[expected]` (a few use `describe` plus a prefix, consistent). Unit tests import `node:fs`, `vitest` and src modules only; no `electron` top-level import in the three unit files I read. Teeth by reading: removing `isRegularFile` reds the directory test; removing canonicalisation reds the symlink tests (unit + e2e); removing `ensureExtension` conversion reds the vlog.json tests; removing the `exists()` re-check reds the N-01 tests; removing the `hasExtension` guard in openProject reds the plain-json e2e. Negative controls for these were not re-run by me (no mutation run); the dev report records RED runs before implementation (11 unit, 14 e2e failures). Gaps: M5.

## Tech debt
- `src/main/security/path-guard.ts`: case-insensitive volume handling (M2). Suggested: compare by `dev:ino` or case-fold on APFS.
- `tests/unit/renderer/state/project-store.test.ts:14,35,104`: still uses `.vproj.json` strings (harmless opaque values). Rename later for consistency.

## Declined to judge
- Real NSOpenPanel/NSSavePanel behaviour with the `json` filter and whether macOS appends `.json` to a bare name: dialogs are stubbed in e2e, I cannot run a real panel here.
- `project:open` / `project:save` read/write semantics (P03 scope, not in this diff).
- Whether `skipped` should carry reasons (spec chose no reasons, so the leak surface stays small).

## Positive observations
- Single vet function shared by the dialog and drop channels; check and use on the same canonical string.
- `PROJECT_PANEL_FILTER_EXTENSIONS` separates "what the panel can filter" from "what main enforces", with the measurement dated in the comment.
- Contract test pins doc version, constant and Changelog row together; types check `skipped` at compile time.

## Recommended actions
1. Fix H1: vet `dialog:openProject` picks on the canonical path (extension + regular file), add the symlink test.
2. Fix M1: stop logging path fragments; add a unit test for `logSkipped` input.
3. Decide M3 (dedupe) and M4 (odd `ensureExtension` outputs), then pin with tests.
4. Add M5 tests (symlink-to-dir, mixed-case, duplicates).
5. security-auditor: M2 (case-insensitive guard) and a look at L1/L2 hardening; re-check H1 fix.
6. PM: rebuild `out/` without test hooks and run `check:test-hooks` (e2e left a test-hooks build).

## Questions for the user
1. Should `dialog:openProject` refuse any symlink pick, or accept it only when the canonical target is a regular `.beto.json`?
   Khuyến nghị: accept only when the canonical target ends `.beto.json` and is a regular file (same rule as media, consistent, still allows a user-made alias to a real project).
   Hệ quả nếu chọn sai: if too loose, a shared folder with `x.beto.json -> secret` still gives the renderer a read on the secret; if "refuse all links", users who keep projects behind an alias see "nothing happened".
   Độ tin cậy: cao (file and line cited: `dialog-ipc.ts:59-63` vs `vet-media-paths.ts:26-27`).
2. Should `paths` be de-duplicated by canonical path?
   Khuyến nghị: yes, de-duplicate in `vetMediaPaths` and add a sentence to API_CONTRACT.
   Hệ quả nếu chọn sai: P04 imports the same file twice on a multi-select that includes a link and its target (duplicate assets/jobs).
   Độ tin cậy: trung bình (probe shows 4 identical entries; no spec text either way).
3. Is the case-insensitive path guard (M2) in scope for a follow-up task before P03/P08 ship export to user-chosen paths?
   Khuyến nghị: yes, a small task for the path guard, since P08 export writes to chosen paths and relies on `is-input`.
   Hệ quả nếu chọn sai: an export can target the source media under a different case and destroy it after a user confirm.
   Độ tin cậy: trung bình (logic traced and probe shows distinct grant strings; the `is-input` bypass was not exercised end to end on an APFS volume).

---

# Re-review 1 (after Fix round 1)

## Verdict
- Critical issues: 0
- Risk: medium (H1 closed; open: R1 Medium, M2 deferred to T-021)
- Secret scan: clean (first-round scan; changed files are small pure functions and contain no secrets, read in full; scanner not re-run)
- Typecheck: pass (`npm run typecheck` exit 0)
- Lint: pass (`npm run lint` exit 0)
- Build: not run (told not to). `out/` again holds the TEST-HOOKS build left by `test:e2e`; PM must run `rm -rf out && npm run build && npm run check:test-hooks`.
- Tests: unit 202/202 (22 files, exit 0) · e2e 39/39 (`env -u ELECTRON_RUN_AS_NODE npm run test:e2e`, exit 0)
- Handoffs: security-auditor (M2 in T-021, plus R1)
- Plan tasks: 4/4, missing: none

## Fix verification (probe `.../scratchpad/probe/probe.test.ts`, re-run on the new code)
- **H1 closed.** `vetPaths([evil.beto.json -> secret.txt], PROJECT_EXTENSIONS, grant)` gives `paths: []`, `skipped: [evil.beto.json]`, grant called 0 times. `ok.beto.json -> real.beto.json` gives the canonical `real.beto.json`. `dialog-ipc.ts:57` uses `vetPaths` on the first pick only. Tests: e2e `..._symlink_to_non_project_is_refused_without_grant`, `..._symlink_to_a_real_beto_json_is_accepted_...`.
- **M1 closed.** `summarizeSkipped` on `/Users/john.doe/Documents/README`, `/Users/x/secret-notes`, `/a/b.c/d`, `/a/.hidden`, a 20-char extension and `p.TXT` gives `{"count":6,"extensions":["(none)","txt"]}`: no path fragment, long/odd extensions collapse to `(none)`. Residual: no test pins that `logSkipped` calls `summarizeSkipped` (wiring is a one-liner, `dialog-ipc.ts:32`); Low.
- **M3 closed.** link, target, `..` spelling and repeat of `Clip.MP4` give `paths: [Clip.MP4]` once; `dirlink.mp4` stays in `skipped`. Doc sentence added (API_CONTRACT.md:130). Repeats are not in `skipped`, as documented.
- **M4 closed, behaviour now sane.** `a.beto.json.json` gives `a.beto.json`; `.beto.json` unchanged; `A.BETO.JSON` unchanged; `v.beto.json.` / `v.beto.json ` / `v.` / `v. .` give `v.beto.json`; `v.JSON` gives `v.beto.json`; `...` gives `....beto.json`. All of them differ from the panel name, so the N-01 `exists()` re-check still runs (unit tests cover `v.`, `v `, `v.beto.json.json`). Quirk, Low: `.json` gives `.beto.json` (and `.beto.json` has no stem, so `hasExtension` refuses to reopen it); dev already flagged this edge (their Q2), leave as is.
- **M5 closed.** Added tests for symlink to directory, mixed-case extension, duplicates, grant mismatch, project symlinks, summarizer. All use `vetPaths`, which is pure (no electron import in the unit files).
- **L1/L2 closed.** `lstatSync(canonical).isFile()` (vet-media-paths.ts:16) and `granted !== canonical` goes to `skipped` (line 38). Covered by `test_vetMediaPaths_grant_that_returns_another_path_than_the_vetted_one_is_skipped`.
- **M2 not touched**, deferred to T-021 as agreed (case-insensitive path guard). Still open, still not blocking.

## Ruling check: saveProject rejects a read-granted non-`.beto.json` canonical target
`dialog-ipc.ts:67`: `(canonical) => !hasExtension(canonical, PROJECT_EXTENSIONS) && isReadInput(canonical)`.
- Correct for the reported case: `proj.beto.json -> clip.mp4` (clip imported, read-granted) gives `EXPORT_OUTPUT_EXISTS`, `reason 'is-input'`; e2e `test_dialog_saveProject_link_named_beto_json_pointing_at_an_imported_media_file_is_refused` was RED before the fix and green now.
- Normal Ctrl+S over an opened project is unaffected (its canonical name ends `.beto.json`, so it is not treated as an input).
- It is also a narrow rule: it only protects targets that are read-granted. See R1.

## New finding

**R1 (Medium). A link named `*.beto.json` pointing at a non-input file still gets a WRITE grant on the target.** `save-target.ts:28-31` canonicalises and only asks `isInput`.
Probe: `x.beto.json -> notes.txt` (not read-granted): `checkSaveTarget(x.beto.json, 'beto.json', {isInput: () => false})` returns `{ ok: true, path: <d>/x.beto.json }`, and `isInput` was called with `<d>/notes.txt`, so `allowWrite` (`dialog-ipc.ts:39`, which canonicalises) grants write on `notes.txt` and returns that path; P03 writes whatever string the grant returns.
- Needs the user's own link and the panel's "Replace?" for the link name, so it is not remote. It is the write-side mirror of H1 (the extension is checked on the name, the grant lands on the target) and the dev's own open question 1.
- The same holds for `dialog:saveExport` (`out.mp4 -> anything`), which this task did not change, so it is not a regression.
- Fix (small, in `checkSaveTarget`): after `canonicalPath(path)`, if `canonical` differs from `path` only through a link at the final component, require `hasExtension(canonical, [ext])`; else return a refusal (reuse `reason: 'is-input'` or add `'not-target-type'`, which means a contract doc line for `details.reason`). This also makes the `is-input` special case in `dialog-ipc.ts:67` unnecessary.
- Severity Medium (user-made link plus confirm). Does not block T-020 under the gate "Critical = 0", but I would take it with T-021 so export (`ext = mp4/srt`) gets the same rule before P08.

## Questions for the user
1. Add the canonical-extension rule to `checkSaveTarget` (R1) now, as a final T-020 fix, or in T-021 with the path-guard work?
   Khuyến nghị: now. It is a ~4-line change plus 2 tests, and it makes the media-link `is-input` special case redundant.
   Hệ quả nếu chọn sai: if deferred past P03, a user-made link `x.beto.json -> notes.txt` lets project save overwrite `notes.txt` after a Replace confirm; if done now with a new `details.reason`, the contract doc needs one more line (no version bump needed, error-details only).
   Độ tin cậy: cao (probe output above; `save-target.ts:28-31`).
2. Should a stemless `.beto.json` (output of `.json` or `.beto.json` names) be reopenable?
   Khuyến nghị: leave as is.
   Hệ quả nếu chọn sai: one hidden-name project the dialog refuses to reopen.
   Độ tin cậy: cao.

---

# Re-review 2 (after Fix round 2, R1)

## Verdict
- Critical issues: 0
- Risk: low (R1 closed; only Low doc items left; M2/S-03 stay in T-021 as agreed, not re-raised)
- Secret scan: clean (earlier scans clean; this round's change is `save-target.ts` + one `dialog-ipc.ts` branch, read in full, no secrets)
- Typecheck: pass (`npm run typecheck` exit 0)
- Lint: pass (`npm run lint` exit 0)
- Build: not run (told not to). `out/` holds the TEST-HOOKS build left by `test:e2e`; PM must run `rm -rf out && npm run build && npm run check:test-hooks`.
- Tests: unit 207/207 (22 files, exit 0) · e2e 41/41 (`env -u ELECTRON_RUN_AS_NODE npm run test:e2e`, exit 0)
- Handoffs: security-auditor (T-021 path guard only; nothing new from this round)
- Plan tasks: 4/4, missing: none

## R1 probe on the new code (`checkSaveTarget`, `isInput: () => false`)
| Case | Result |
|---|---|
| `x.beto.json -> notes.txt` | refused, `extension-mismatch` |
| `out.mp4 -> notes.txt` | refused, `extension-mismatch` |
| dangling `dang.beto.json -> nowhere.txt` | refused, `extension-mismatch` |
| `proj.beto.json -> clip.mp4` (no `isInput`) | refused, `extension-mismatch` |
| `alias.beto.json -> real.beto.json` | ok (legit alias) |
| `real.beto.json`, `exp.mp4 -> Real.MP4` | ok (case-insensitive match) |
| `linkdir/new` (link to dir) | ok, `linkdir/new.beto.json` (the link is in the parent, name kept) |
| `.beto.json`, `.json` (stemless) | refused, `extension-mismatch`; save now matches open (the dev's earlier Q2 closes itself) |
| `x` while `x.beto.json` link exists | `exists` (N-01 check runs first, correct) |
The check order is unresolvable, extension-mismatch, is-input (`save-target.ts:29-32`); the N-01 `exists()` re-check still runs before all of them.

## Removed special case in `dialog-ipc.ts`: fully covered
- `saveProject` now passes `() => false` (`dialog-ipc.ts:67`). The case it handled (`proj.beto.json -> clip.mp4`) is refused by the canonical-extension rule alone, pinned at unit level (`test_saveTarget_link_to_a_media_input_named_beto_json_is_refused_by_the_extension_rule_alone`, no `isInput` passed) and e2e (`..._pointing_at_an_imported_media_file_is_refused`, asserts `IO_PERMISSION_DENIED` plus `extension-mismatch` plus no write grant on `clip.mp4`).
- Why this is complete rather than just equivalent: a project target must now canonicalise to `*.beto.json`, and `*.beto.json` is not in `MEDIA_EXTENSIONS`, so a project save can no longer land on a media input by any route (link, relative name, `..`).
- Export keeps `isReadInput` (`test_dialog_saveExport_target_equal_to_read_granted_input_is_refused` still green), and now also needs a canonical `.mp4`/`.srt`.

## Ctrl+S over an opened project
Still works: e2e `test_dialog_saveProject_may_overwrite_the_project_that_was_opened` opens `p.beto.json` through `dialog:openProject` (read grant), then saves to the same path and gets `{ ok: true, path }`. Alias case (`alias.beto.json -> real.beto.json`) is accepted in unit and in my probe. Stays green in this run.

## Error-code choice: `IO_PERMISSION_DENIED` + `details.reason = 'extension-mismatch'`
Acceptable; I would keep it.
- `VALIDATION_ERROR` is wrong: the request payload is valid and the doc defines it as "Payload sai schema". `EXPORT_OUTPUT_EXISTS` is wrong: nothing exists at issue ("File đích đã có"). A new code is not worth a contract change.
- It mirrors the `unresolvable` branch (same family: "main will not use this location"), `retryable: false` matches ("cannot retry the same choice").
- Stretch: the error table defines it as `EACCES` (API_CONTRACT.md:123), so the meaning is slightly wider now. Low doc item below.

## Findings
**Low (docs, no code):**
- L-a. `docs/API_CONTRACT.md:123`: `IO_PERMISSION_DENIED` is defined as `EACCES` only. Add "hoặc vị trí lưu bị main từ chối (xem `details.reason`)" so the table matches behaviour.
- L-b. `docs/API_CONTRACT.md:35`: the `dialog:saveExport` row lists errors as `—`, but the handler returns `EXPORT_OUTPUT_EXISTS` and `IO_PERMISSION_DENIED` (this was already true after round 1; the new behaviour note names both channels, so the row now contradicts it). Fix the row to `EXPORT_OUTPUT_EXISTS`, `IO_PERMISSION_DENIED`.
- L-c. The 2026-11-14 Changelog row does not mention the new `details.reason` value `extension-mismatch`. No version bump needed (the note at line 131 documents it); optional.

Nothing else new. Earlier items (H1, M1, M3, M4, M5, L1/L2, R1) are closed; M2 stays in T-021.

## Questions for the user
1. Fix the two doc rows (L-a, L-b) in this task, or leave to docs-manager at delivery?
   Khuyến nghị: fix now, they are one-line edits in `docs/API_CONTRACT.md` and a doc test already reads that file.
   Hệ quả nếu chọn sai: P03 builds its save-error handling from a table that says `saveExport` cannot fail and `IO_PERMISSION_DENIED` means only EACCES, so the "location cannot be used" message may be missing or wrong.
   Độ tin cậy: cao (`API_CONTRACT.md:35`, `:123` vs `dialog-ipc.ts:36-43`).
2. Should P03 show its own message for `IO_PERMISSION_DENIED` + `extension-mismatch` ("the file is a link to another file type")? (dev's open question)
   Khuyến nghị: yes, one i18n string in the save flow.
   Hệ quả nếu chọn sai: the user sees the generic "cannot use this location" text.
   Độ tin cậy: trung bình.
