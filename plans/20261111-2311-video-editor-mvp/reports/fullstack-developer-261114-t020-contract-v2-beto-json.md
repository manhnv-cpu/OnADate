## Summary
- Report: /Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/reports/fullstack-developer-261114-t020-contract-v2-beto-json.md
- Phase: T-020 (touches phase-01 contract, phase-03 text, phase-05 checked: no change needed) · Plan: plans/20261111-2311-video-editor-mvp · Status: completed
- Tasks: 1 contract v2 done · 2 `.beto.json` done · 3 docs done · 4 verify done
- Files changed (all within OWNED: yes; no git available/used, so listed from my edits):
  - src: `src/shared/ipc-contract.ts`, `src/preload/index.ts`, `src/main/dialog/{allowed-extensions,dialog-ipc}.ts` (edited), `src/main/dialog/vet-media-paths.ts` (new, 31 lines)
  - tests: `tests/unit/shared/ipc-contract.test.ts`, `tests/unit/main/{allowed-extensions,save-target,ipc-dispatch}.test.ts`, `tests/unit/main/vet-media-paths.test.ts` (new), `tests/e2e/security/{save-dialog-grants,web-preferences}.spec.ts`, `tests/e2e/security/{dialog-skipped-paths,project-dialog-extension}.spec.ts` (new), `tests/e2e/support/window-api.d.ts`
  - docs: `docs/API_CONTRACT.md`, `database/DATABASE_DESIGN.md`, `plans/20261111-2311-video-editor-mvp/phase-03-project-persistence-autosave-recent.md` (now 10.8 KB)
  - not touched: scripts/, .github/, vendor/, licenses/, PROJECT_STATUS.md, plan.md, phase-01, phase-05
- Typecheck: `npm run typecheck` exit 0 · Tests: `npm run test:unit` exit 0, 21 files / 190 passed, 0 failed; `env -u ELECTRON_RUN_AS_NODE npm run test:e2e` exit 0, 36 passed, 0 failed · Lint: `npm run lint` exit 0 · Final: `rm -rf out && npm run build` exit 0, `npm run check:test-hooks` exit 0 ("no test hooks in .../out")
- Not run: fixtures:gen, ffmpeg:build (forbidden), test:integration/golden/perf (not requested)
- RED evidence: unit run before impl: exit 1, 11 failed / 170 passed (vet-media-paths import missing; `PROJECT_PANEL_FILTER_EXTENSIONS` missing; ensureExtension('/a/vlog.json','beto.json') gave wrong name; version 1 != 2; doc rows lack `skipped: string[]`). E2E before impl: exit 1, 14 failed / 22 passed (e.g. `test_dialog_openMedia_reports_wrong_extension_directory_and_missing_in_skipped_without_grants`, `test_dialog_openProject_plain_json_is_refused_without_grant`, `test_dialog_saveProject_panel_added_json_becomes_beto_json_and_leaves_the_plain_json_alone`). All green after impl (counts above). Raw RED output kept in scratchpad `red-unit.txt` / `red-e2e.txt`.
- Contract: `IPC_CONTRACT_VERSION = 2`; new exported `PickedPaths = { paths: string[]; skipped: string[] }` in `src/shared/ipc-contract.ts` used by `dialog:openMedia`, `dialog:registerDropped`, `WindowApi.registerDroppedFiles`. Request shapes unchanged. `ipc-schemas.ts` unchanged on purpose: it holds request schemas only (responses are trusted main output, per its header), and no request changed.
- Rulings:
  1. macOS multi-dot filter: not usable. Evidence: Swift `UTType(filenameExtension: "beto.json")` returns nil on this Mac (scratchpad `uttest.swift`), so the panel is asked for `json` (`PROJECT_PANEL_FILTER_EXTENSIONS`) and main enforces `.beto.json`. Not verified in a real NSOpenPanel (e2e stubs dialogs). · cost if wrong: the panel may show non-beto `.json` files; main still refuses them, so only UX is affected.
  2. Save naming: a bare name gets `.beto.json` appended; a name the panel already suffixed with `.json` (macOS does this under a `json` filter) is converted `vlog.json` -> `vlog.beto.json`, not stacked to `vlog.json.beto.json`. Re-check after renaming: reuses `checkSaveTarget` (N-01), so if `vlog.beto.json` exists the call returns `EXPORT_OUTPUT_EXISTS` with `details.reason='exists'` and no write grant; an unrelated existing `vlog.json` is never granted. Panel confirmed exact `x.beto.json` that exists: granted (normal Save). · cost if wrong: a user who typed `vlog.json` on purpose gets `vlog.beto.json` (Replace prompt never covered it, so the refusal path protects data).
  3. `dialog:openMedia` now uses the same vetting as drops (`vet-media-paths.ts`): canonical target must be an existing regular file with media extension. Before, it checked the extension on the picked string only, so a `link.mp4` symlink to any file got a read grant. Existing e2e `test_dialog_openMedia_registers_chosen_paths_with_path_guard` used a non-existent `/tmp/beto-e2e-clip.mp4`; I changed it to create a real file. · cost if wrong: a dialog pick of a non-existent path is now `skipped` (cannot happen with a real panel).
  4. `skipped` reports the string as the user picked/dropped it (not the canonical path, not a symlink target) and cannot overlap `paths` (each input goes to exactly one list; unit-tested). Reasons stay in main (log only: count + extensions, never names).
  5. `dialog:openProject` for a non-`.beto.json` choice returns `{ path: null }` (no `skipped` field there; contract says `string | null`), logged via `logSkipped`.
  6. Files with no disk path (virtual `File`) are not reported in `skipped` (no path to report); documented in API_CONTRACT.
- Needs outside OWNED: none. Notes for others: `docs/SYSTEM_ARCHITECTURE.md` line 22 still says "Project .json" and `docs/ARCHITECTURE_DECISIONS.md` may mention the project extension (not in OWNED, not edited). Phase-04 (media import UI) and PROJECT_STATUS.md should pick up `skipped` / `.beto.json`. `tests/unit/renderer/state/project-store.test.ts` still uses `/tmp/a.vproj.json` as an opaque string (harmless, outside the dialog path).
- Unblocks: P03 (open/save UI on `.beto.json`), P04/P05 import UI (can show `skipped` toast).
- Deferred / known gaps: real macOS NSOpenPanel/NSSavePanel behaviour with the `json` filter not exercised (stubbed dialogs only); phase-05 had no project-extension or dialog-shape text, so unchanged; `app:getInfo.ipcContractVersion` now reports 2 (no test pins it).

## Details
Commands (all in /Users/nguyenvanmanh/AI-Workspace/src/OnADate, e2e with `env -u ELECTRON_RUN_AS_NODE`):
- `npm run lint` 0 · `npm run typecheck` 0 · `npm run test:unit` 0 (190 passed) · `npm run test:e2e` 0 (36 passed) · `rm -rf out && npm run build` 0 · `npm run check:test-hooks` 0.
- Type-safety scan on changed TS: initial 2 CRITICAL (`as unknown as` in my e2e recorder), fixed with a typed global in `tests/e2e/support/window-api.d.ts`; rescan 0 findings in that file; remaining LOW is a `getElementById(...) as HTMLInputElement` in the new drop spec (same pattern as the existing spec).
- File sizes: all new/edited src files < 200 lines (dialog-ipc 91, vet-media-paths 31, allowed-extensions 26).

## Unresolved questions
1. Should the renderer also learn about a rejected `dialog:openProject` pick (non-`.beto.json`), e.g. a `skipped` field there? Khuyến nghị: no for now; P03 shows a generic "not a BETO project" message when `path` is null after a non-cancelled dialog (needs a way to tell cancel from reject: add `skipped` in contract v3 only if the UI needs it). Hệ quả nếu chọn sai: user picks `settings.json` and sees nothing happen, same as cancel. Độ tin cậy: medium.
2. Should virtual/no-path dropped files be reported (e.g. by `File.name`)? Khuyến nghị: no; the type is a list of paths and mixing names would blur it. Hệ quả nếu chọn sai: dropping a non-file drag (e.g. from a browser) silently does nothing. Độ tin cậy: medium.
3. Should someone check the real panel on macOS once (open + save with the `json` filter) before P03 ships? Khuyến nghị: yes, a 2-minute manual check during P03 dogfood: bare name -> `vlog.beto.json`, existing `vlog.beto.json` -> error shown. Hệ quả nếu chọn sai: if macOS behaves differently from assumption 2 (e.g. does not append `.json`), the code still ends at `.beto.json` and still refuses overwrites; only the message flow could differ. Độ tin cậy: medium-high.

## Fix round 1 (review code-reviewer-261114-t020-contract-v2-beto-json.md)
Status: completed. Build not run (per instruction); `out/` currently holds the TEST-HOOKS build left by `test:e2e`, so PM must `rm -rf out && npm run build && npm run check:test-hooks`.

Verification: `npm run lint` exit 0 · `npm run typecheck` exit 0 · `npm run test:unit` exit 0 (22 files, 202 passed) · `env -u ELECTRON_RUN_AS_NODE npm run test:e2e` exit 0 (39 passed).

RED before fix (tests written first, src untouched):
- Unit: exit 1, 7 failed / 192 passed. Failing: `summarize-skipped.test.ts` (module missing), `test_allowedExtensions_ensureExtension_beto_json_edge_names_are_pinned`, `test_saveTarget_project_trimmed_name_hitting_an_existing_project_is_refused_N01`, `test_vetMediaPaths_same_file_spelled_several_ways_is_returned_and_granted_once`, `test_vetMediaPaths_grant_that_returns_another_path_than_the_vetted_one_is_skipped`, and 3 `vetPaths for project files` tests (export missing). Raw: scratchpad `red2-unit.txt`.
- E2E: exit 1, 2 failed / 37 passed: `test_dialog_openProject_symlink_to_non_project_is_refused_without_grant` (H1) and `test_dialog_saveProject_link_named_beto_json_pointing_at_an_imported_media_file_is_refused`. Raw: scratchpad `red2-e2e.txt`.
- Already green on first run (pinning tests, expected): symlink-to-directory skipped, mixed-case `Clip.MP4`, `test_dialog_openProject_symlink_to_a_real_beto_json_is_accepted_and_returns_the_canonical_path`.

Per finding:
- H1: `vet-media-paths.ts` now exports `vetPaths(picked, allowedExtensions, grant)`; `vetMediaPaths` is a wrapper. `dialog:openProject` calls `vetPaths([first pick], PROJECT_EXTENSIONS, allowRead)`: canonical target must be a regular `.beto.json`, grant and return the canonical path, else `{ path: null }`. False comment in `dialog-ipc.ts` replaced.
- M1: new `src/main/dialog/summarize-skipped.ts` (pure, no electron). Extension = basename only, dot after position 0, must match `/^[a-z0-9]{1,8}$/`, else `(none)`; max 10 distinct; log gets `{ channel, count, extensions }`. Unit test asserts the serialised summary contains none of the path/basename fragments (secret, doe, documents, readme, users, hidden, ...).
- M3: `paths` de-duplicated by canonical path, first wins; repeats are not put in `skipped`. API_CONTRACT sentence added.
- M4: `ensureExtension` pinned by tests: `a.beto.json.json`->`a.beto.json`; `.beto.json` unchanged; `A.BETO.JSON` unchanged; `v.`, `v `, `v. .`->`v.beto.json`; `v.beto.json.`->`v.beto.json`; `vlog.json`->`vlog.beto.json`; `vlog`->`vlog.beto.json`; `out.`->`out.mp4`. Trailing dots/spaces are trimmed first. N-01 `exists()` re-check still applies (unit test on `v.`, `v `, `v.beto.json.json` vs an existing `v.beto.json`).
- M5: tests added for symlink-to-directory, mixed-case extension, duplicates, grant-mismatch, project symlinks.
- L1: if `grant(canonical) !== canonical` the path goes to `skipped`. L2: `lstatSync(canonical).isFile()` replaces `statSync`.
- M2 not touched (T-021).

Rulings:
- Ruling: `dialog:saveProject` now treats a read-granted file as an input unless its canonical name ends `.beto.json` (was: no input check at all). · because the reviewer showed `proj.beto.json -> clip.mp4` would get a WRITE grant on the imported media; the old comment was false. Returns `EXPORT_OUTPUT_EXISTS` / `reason 'is-input'`. · cost if wrong: saving over an opened project is unaffected (it ends `.beto.json`); a read-granted non-project file can no longer be a save target.
- Ruling: `ensureExtension('/a/.beto.json','beto.json')` stays unchanged as requested, although `hasExtension` (open) needs a stem, so a project saved as `.beto.json` could not be reopened via the dialog. · cost if wrong: a hidden-name project the user can't reopen through the dialog; very unlikely.
- Not done (no request): save to a link named `*.beto.json` whose target is NOT a read-granted input and not `.beto.json` (e.g. a link to `notes.txt`) still gets a write grant on the target, after the panel's Replace prompt for the link name. See question 1.

Files touched in this round: `src/main/dialog/{vet-media-paths,dialog-ipc,allowed-extensions}.ts`, new `src/main/dialog/summarize-skipped.ts`; tests `tests/unit/main/{vet-media-paths,allowed-extensions,save-target}.test.ts`, new `tests/unit/main/summarize-skipped.test.ts`, `tests/e2e/security/project-dialog-extension.spec.ts`; `docs/API_CONTRACT.md`. All files < 200 lines. All within OWNED.

Open questions:
1. Should `dialog:saveProject` also refuse a save target whose canonical name does not end `.beto.json` (link to an arbitrary file)? Khuyến nghị: yes, small follow-up in `save-target.ts` (canonical extension check, new reason or reuse `is-input`), together with T-021 path-guard work. Hệ quả nếu chọn sai: a user-made link `x.beto.json -> notes.txt` lets a project save overwrite `notes.txt` (needs the user's own link and a Replace confirmation). Độ tin cậy: medium.
2. Should the unreachable `.beto.json` (no stem) case be made consistent (save refuses, or open accepts)? Khuyến nghị: leave as is, it is an edge nobody hits. Hệ quả nếu chọn sai: one unreopenable hidden project file. Độ tin cậy: high.

## Fix round 2 (Re-review 1, R1)
Status: completed. Build not run (per instruction); `out/` holds the test-hooks build from `test:e2e`, PM rebuilds.

Verification: `npm run lint` exit 0 · `npm run typecheck` exit 0 · `npm run test:unit` exit 0 (22 files, 207 passed) · `env -u ELECTRON_RUN_AS_NODE npm run test:e2e` exit 0 (41 passed).

RED before fix (src untouched):
- Unit exit 1, 4 failed / 203 passed: `test_saveTarget_project_link_to_non_project_file_is_refused`, `test_saveTarget_export_mp4_link_to_other_extension_is_refused`, `test_saveTarget_dangling_link_to_other_extension_is_refused`, `test_saveTarget_link_to_a_media_input_named_beto_json_is_refused_by_the_extension_rule_alone`. Raw: scratchpad `red3-unit.txt`.
- E2E exit 1, 3 failed / 38 passed: `test_dialog_saveProject_link_named_beto_json_pointing_at_a_non_project_file_is_refused_without_grant`, `test_dialog_saveExport_mp4_link_to_another_extension_is_refused_without_grant`, and the media-link project test (its expected reason changed from `is-input` to `extension-mismatch`). Raw: `red3-e2e.txt`.
- Regressions that stay green: `test_dialog_saveProject_may_overwrite_the_project_that_was_opened` (Ctrl+S over an opened project), `test_saveTarget_link_to_a_real_file_with_the_right_extension_is_accepted_for_the_link_name`, `test_dialog_saveExport_target_equal_to_read_granted_input_is_refused` (export is-input kept).

Changes:
- `save-target.ts`: after `canonicalPath`, `hasExtension(canonical, [ext])` else `{ ok: false, reason: 'extension-mismatch' }` (applies to project `beto.json` and export `mp4`/`srt`). Order: unresolvable, extension-mismatch, is-input.
- `dialog-ipc.ts`: `grantSaveTarget` maps `extension-mismatch` to `IO_PERMISSION_DENIED` (same as `unresolvable`). Ruling: not `VALIDATION_ERROR` (the request payload is valid; the location is the problem) and not `EXPORT_OUTPUT_EXISTS` (nothing exists at issue) · cost if wrong: renderer shows a "location cannot be used" message instead of an "exists" one; `details.reason` tells them apart. The project-specific media-link special case is removed (project save passes `() => false`); the new rule covers `proj.beto.json -> clip.mp4` (e2e still refuses it, grant null). Export keeps `isReadInput`.
- `docs/API_CONTRACT.md` behaviour note: canonical-extension rule and the list of `details.reason` values (`exists`, `is-input`, `unresolvable`, `extension-mismatch`); no version bump.
- Side effect: a stemless canonical target (`.beto.json`) is now refused on save too, which makes save consistent with open (earlier Q2 closes itself).

Files touched: `src/main/dialog/{save-target,dialog-ipc}.ts`, `tests/unit/main/save-target.test.ts`, `tests/e2e/security/{project-dialog-extension,save-dialog-grants}.spec.ts`, `docs/API_CONTRACT.md`. All < 200 lines, all within OWNED.

Open question: should P03 map `IO_PERMISSION_DENIED` + `details.reason='extension-mismatch'` to its own user message ("the file is a link to another file type")? Khuyến nghị: yes, one i18n string in P03 save flow. Hệ quả nếu chọn sai: the user sees the generic "cannot use this location" text and may not understand why. Độ tin cậy: medium.
