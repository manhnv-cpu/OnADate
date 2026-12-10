# Review T-068 / Phase 13a (About + app:getInfo + update stubs)

Reviewer: code-reviewer, 2026-12-08. Range: none (WS is not a git repo); the file list in the brief was reviewed as it stands on disk.

## Verdict
- Critical issues: 0
- Risk: medium
- Secret scan: clean
- Typecheck: pass (`npm run typecheck`, exit 0)
- Lint: pass (`npm run lint`, exit 0, 0 errors)
- Build: not run (brief: no Electron/gate:release)
- Tests: 11/11 unit for the 3 13a unit files (verbose run) + 1/1 integration `tests/integration/app` (real ffmpeg 9.0.2). e2e `about.spec.ts` (2 tests): not run (brief forbids Electron). Wider suite not run (T-065 churn out of scope).
- Handoffs: none
- Plan tasks: 6/6 plan steps delivered in code (Todo checklist in the phase file is still unticked, `project-manager` to update); e2e step 7/8 and gate:release step 9 not verified by me; missing: none in code

## Scope
- Files reviewed: `src/main/app/{app-info-service.ts,app-ipc.ts}`, `src/main/update/{update-service.ts,update-ipc.ts}`, `src/renderer/features/about/{index.tsx,AboutDialog.tsx,about-licences.ts,about.css,locales/en.json,locales/vi.json}`, `licenses/ffmpeg/SOURCE.md:13`, the 5 test files, plus the consumers `src/renderer/app/AppShell.tsx`, `src/main/ipc/register-all-handlers.ts`, `src/main/ffmpeg/{run-process,spawn-ffmpeg,ffmpeg-paths}.ts`.
- Base..Head: n/a (no VCS). The "real tree untouched" claim for my mutants: 723 files under `src tests licenses scripts/ffmpeg package.json vitest.config.mts tsconfig*.json` hashed with `shasum -a 256` before and after: `diff` empty. Hash lists: `<scratchpad>/real-before.sha`, `real-after.sha`; scratch copy at `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/a35a284b-90fc-4f6b-9017-f8601f1bc72c/scratchpad/review-13a/pristine`. (No T-065 file changed in the window either.)
- Scanners: security-scanner 11 files, 0 findings; type-safety-check 7 `.ts/.tsx` files, 0 findings.

## Specific checks asked for
1. **Wiring is real.** `AppShell.tsx:1,25` imports and renders `<AboutPanel />` inside `<footer className="statusbar">`; `register-all-handlers.ts:3,12,18,26` calls `registerAppIpc()` and `registerUpdateIpc()` before the "not implemented yet" fallback loop, so the real handlers win. The dev's "no file outside OWNED changed" claim is consistent: AppShell and the registry already pointed at the stub files. `ffmpeg-paths` context is configured in `jobs-ipc.ts:15`; `app-ipc.ts` calls `resolveFfmpegPaths()` lazily, so the registration order does not matter. Confirmed.
2. **IPC contract.** `IPC_CONTRACT_VERSION = 4` (`src/shared/ipc-contract.ts:10`). `ipc-contract.ts` / `ipc-schemas.ts` mtime 11-27, older than every 13a file (12-08): not touched by 13a. (mtime evidence, there is no git.) The unit test also pins `ipcContractVersion: 4`; mutant M14 turned it red.
3. **Spawning ffmpeg.** `runProcess` -> `spawnFfmpeg`: argv array, `shell:false`, minimal env, `-nostdin`, args pass `validateFfmpegArgs`. Args are the constants `['-version']`/`['-buildconf']`; the test asserts exactly those two calls (M13 red). Timeout `PROBE_TIMEOUT_MS` = 30 s, stdout capped 256 KB. Error path maps every non-ok kind, `unparsable` and a missing binary to `FFMPEG_NOT_FOUND` with `details.reason`. Safe. See M-2 for the untested branch.
4. **No network in `src/main/update`.** `rg "fetch\(|net\.request|electron-updater|https?://"` over `src/main/update` and `src/main/app` prints nothing. Clean.
5. **XSS.** No `dangerouslySetInnerHTML` or `innerHTML` in the About folder (rg). ffmpeg output is rendered as React text children inside `<pre>`/`<dd>`. Safe. The i18n `about.error` string interpolates `error.code` (a fixed enum), rendered as text.
6. **Licence test power (mutants on scratch copy, 14).** Red: M1 react MIT->ISC; M2 drop immer row; M3 drop Noto Serif row; M4 constant sha char changed; M6 new runtime dep without a row; M8 wrong licence file path; M9 FFmpeg row -> GPL; M10 SOURCE.md sha drift; M11 electron licence; M13, M14 (service). Green (survived): **M5** an extra stale row (`left-pad`) is not caught; **M7** a version bump in `package.json` is not caught (the table has no version column, so there is nothing to drift; the brief's "version" cannot be tested); **M12** deleting the `-buildconf` failure check (`app-info-service.ts:34`) is not caught. Findings below.
7. **Test names / AAA.** All names follow `test_[system]_[situation]_[expected]` (the `describe` strings are fine). AAA is present; three tests use a combined `Arrange + Act` / `Act + Assert` comment (acceptable); `test_appInfo_parseFfmpegVersion_reads_the_first_line_token_or_null` has no AAA comments (3 asserts, tiny, Low).

## Critical
none

## High
none

## Medium
- **M-1. Keyboard shortcuts act on the project behind the open About modal.** `AboutDialog.tsx:70` focuses the Close button (`autoFocus`) and the dialog is `aria-modal` but nothing blocks the global handlers. `use-timeline-keys.ts:12` computes `editing = isEditableTarget(...)`; a focused BUTTON is not editable (`timeline-keymap.ts:15-19`), so `resolveTimelineKey` (`timeline-keymap.ts:28`) returns `'delete'` for Delete/Backspace, `'split'` for S, undo/redo for Cmd+Z: the selected clip is deleted or split while the user is looking at the About box. Same for `use-project-shortcuts.ts` (Cmd+N/O/S open native dialogs behind it). The pattern pre-exists in `ExportDialog`/`RelinkDialog`, so it is not specific to 13a, but 13a adds another modal reachable from the idle status bar and the report says nothing about it. Fix: stop keydown propagation at the dialog (`onKeyDown={(e) => e.stopPropagation()}` on `.about-dialog`, React handler runs before the window listener? No: window listeners run after React root; use a capture listener or make the global hooks ignore events inside `[aria-modal="true"]`), or give the hooks one shared "modal open" guard. Needs a decision, see Question 1.
- **M-2. Test gap: second ffmpeg call failure and timeout/spawn-error kinds.** `app-info-service.ts:34` `if (buildconf.kind !== 'ok') return fail('FFMPEG_NOT_FOUND', NOT_FOUND, { reason: buildconf.kind });` has no test (mutant M12 survived). The only error-path tests use `exit` and `unparsable`; `timeout` and `spawn-error` (the realistic failures per the plan's "timeout" requirement) are never fed in. If line 34 were removed, `buildconf.stdout` would be read from a failed outcome (type narrowing would reject it at compile time, so the risk is low, but the plan lists "timeout" explicitly). Add: `outputs: [okOut(VERSION_OUT), { kind: 'timeout' }]` -> `details {reason:'timeout'}`; and `{kind:'spawn-error'}` on the first call. (review-lessons T5: policy not pinned.)

## Low
- **L-1. Licence table accepts stale rows (M5).** `about-licences.test.ts:19-27` only checks "every dependency has a row" and "row licence equals node_modules licence" for `JS_PACKAGES`. A row for a package removed from `package.json` stays green. Fix: for every non-FFmpeg/non-font row, assert the name is in `JS_PACKAGES` (3 lines). (T1/T4 shape: test only walks one direction.)
- **L-2. No version in the table or in the test.** AC-034/NFR-009 do not require versions, and the plan scopes name+licence only, so this is not a defect; but a reader of "package/version/licence drift" should know a dependency version change is invisible to the test (M7). Say so or add a version column later (13b/14).
- **L-3. Transitive runtime packages are not listed.** `ajv` pulls `fast-uri` (BSD-3-Clause), `fast-deep-equal`, `json-schema-traverse`, `require-from-string` (MIT) into the packaged main process. Plan scope is "every package in `dependencies`" and BETO is not distributed (owner 2026-12-06), so within the plan; BSD-3 does require the notice if it is ever shared. See Question 2.
- **L-4. Misleading error text on the second call.** `app-info-service.ts:34` reuses `NOT_FOUND` ("The bundled ffmpeg did not report its version") when only `-buildconf` failed. The `reason` detail disambiguates; message only.
- **L-5. Dialog can sit on "Reading..." for up to 60 s** (two sequential 30 s probes) and each open re-spawns two ffmpeg processes; no caching, no `.catch` on `api.invoke(...).then` (`AboutDialog.tsx:20`). `api.invoke` returns a `Result` by contract, so the missing catch only matters if the preload throws. Acceptable for a rarely opened dialog; a `useRef` cache would be a one-liner.
- **L-6. Focus is not restored** to the "Version & licences" button after the dialog closes (portal unmount), and there is no focus trap (Tab leaves the modal). Minor a11y.
- **L-7. `AboutDialog.tsx:34` effect depends on `onClose`**, which is a new arrow each render (`index.tsx:15`), so the key listener is re-registered on every render. Harmless.
- **L-8. Hardcoded `9.0.2` in two constants** (`about-licences.ts:11-12`) and `SOURCE.md` and the sha file; covered by the test (M4/M10 red), and the integration test pins the binary at 9.0.2. Fine; a bump of ffmpeg must touch all four. No action.

## Tech debt
- `AboutDialog.tsx` modal focus/propagation handling duplicates what Export/Relink dialogs lack too: one shared `Modal` wrapper (Escape, focus trap, key isolation) would fix M-1/L-6 for all three. Not for 13a.
- Packaged `licensesDir` (`app-ipc.ts:13`, `<resourcesPath>/licenses`) assumes 13b copies `licenses/` into `Resources`; nothing in 13a verifies this (13b scope, AC-034 bundle row).

## Declined to judge
- e2e `tests/e2e/about/about.spec.ts` correctness at runtime (dialog name "Giới thiệu BETO" matches `vi.json about.title`; `section.about` matches `Panel className`; both statically consistent) - not run, brief forbids Electron.
- Whether `-buildconf` leaking the build machine's `--prefix` (user name) is acceptable: the plan accepts it for personal use (Risk Assessment).
- T-065 files under `src/main/export/**`, `src/shared/export-compiler/**`: out of scope, no failure seen in what I ran.

## Positive observations
- Service is Electron-free with injected deps (fake in unit tests, real in integration); handler file is 18 lines.
- Spawn goes through the single spawn gate (`spawn-ffmpeg.ts`), so the policy test keeps holding.
- Licence test reads the repo's own sources (`package.json`, `node_modules/*/package.json`, `SOURCES.md`, `.sha256`), and 10 of 14 mutants went red; locales have identical key and placeholder sets (checked by script).
- Contract untouched, no new deps, files 8-98 lines (cap 200), kebab-case / PascalCase-component naming follows the repo.

## Recommended actions
1. Decide M-1 (Question 1); the cheapest correct fix is a "modal open" guard in the two global key hooks.
2. Add the two error-path unit tests for M-2 (about 10 lines).
3. Add the reverse check for L-1 in `about-licences.test.ts`.
4. `project-manager`: tick the phase-13a Todo list after tester's run; e2e/gate:release results still come from the dev report, not from me.

## Questions for the user
1. Should the About dialog block the global timeline/project shortcuts (Delete, S, Cmd+Z, Cmd+N/O/S) while open, fixed once in the shared key hooks so Export/Relink get it too, or only inside 13a?
   - Khuyến nghị: a shared "modal open" guard in `use-timeline-keys.ts` / `use-project-shortcuts.ts` / `use-transport-keys.ts`, as a separate small task (touches files outside 13a OWNED).
   - Hệ quả nếu chọn sai: leaving it, a stray Delete press with the About box open silently deletes the selected clip (undo restores it); fixing only About leaves the same hole in Export and Relink.
   - Độ tin cậy: cao (`timeline-keymap.ts:15-29`, `AboutDialog.tsx:70`; I did not run the app to press the key).
2. Should the licence table also list transitive runtime packages (`fast-uri` BSD-3-Clause, `fast-deep-equal`, `json-schema-traverse`, `require-from-string`)?
   - Khuyến nghị: no for 13a (BETO is not distributed, plan scope is direct `dependencies`); revisit if the app is ever shared.
   - Hệ quả nếu chọn sai: if the app is shared later without them, the BSD-3 notice requirement for `fast-uri` is not met.
   - Độ tin cậy: trung bình (licences read from `node_modules/*/package.json`; whether the packaged asar bundles them depends on 13b's electron-builder config, which I did not read).

## Re-review fix round 1 (2026-12-08)

Scope: the 6 files named by the PM. Not a git repo as far as the brief says; I ran one read-only `git status` by mistake (no other git use, nothing changed). M-1 and L-6 are T-070 (out of scope); L-2, L-3, L-8 skipped by PM.

### Checks run (outputs in /private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/a35a284b-90fc-4f6b-9017-f8601f1bc72c/scratchpad/rereview-13a)
- `npm run typecheck`: exit 0. `npm run lint`: exit 0.
- `npx vitest run --project unit tests/unit/main/app tests/unit/renderer/about`: 5 files, 48/48 pass (was 11 in the first pass for the 3 old files; new tests add the rest).
- Build, integration, e2e, gate:release: not run (brief).

### Findings closed
| Id | Verdict | Evidence |
|---|---|---|
| M-2 | closed | `app-info-service.test.ts`: first-call timeout and spawn-error tests (reason `timeout` / `spawn-error`, `run` called once) and a 3-case loop for a failing `-buildconf` (timeout, exit, spawn-error; asserts reason, message and 2 calls). Mutant M12 (line `buildconf.kind !== 'ok'` deleted) on the scratch copy: 3 tests red (was: survived). |
| L-1 | closed | `about-licences.test.ts` now asserts every row other than FFmpeg and the 3 font families is in `JS_PACKAGES`. Mutant M5 (extra `mit('left-pad')` row): red, "stale licence row: left-pad". The font set comes from SOURCES.md and is size-checked (=3), so the exclusion list is not empty by accident (T4 ok). |
| L-4 | closed | `BUILDCONF_FAILED` = "...did not report its build configuration" on the second call (`app-info-service.ts:35`); the 3-case test asserts `message` contains "build configuration". |
| L-5 | closed for the catch; cache not done | `load-about-info.ts` wraps the invoke in try/catch and maps a rejection to `{ok:false, code:'INTERNAL'}`; test `rejected_invoke_returns_INTERNAL_error_state`. Mutant: remove the try/catch: that test red. Re-spawn per open and the up-to-60 s "Reading..." remain; I rated that acceptable in round 1, so it stays a note. |
| L-7 | closed (by reading, no unit test) | `AboutDialog.tsx`: key listener effect has `[]` deps, added once and removed in the cleanup; `onCloseRef` is refreshed by a dependency-less effect each render, so Escape always calls the latest `onClose`. No listener leak: one add, one remove per mount. Dev's ruling (no DOM in the unit project, covered by e2e `about_dialog_escape_closes`) accepted; I did not run that e2e. |
| AAA nit | closed | `parseFfmpegVersion` test now has Arrange / Act / Assert blocks. |

### Specific checks
- Loader swallowed errors: `catch {` drops the thrown value. It is the intended policy (a visible error state with a code, not "Reading..." forever) and it is pinned by a test (T5 ok). The cause is not logged anywhere, so a support person sees only `INTERNAL`. Low, optional: log the error in the renderer logger if one exists.
- AboutDialog fetch effect: `live` flag guards setState after unmount; no abort needed. No listener leak found.
- Stale-state check on the loader: it returns the same shape the dialog already rendered; `info.ok`/`info.code` branches unchanged.
- Files: all under 200 lines (largest `AboutDialog.tsx` 101). `it.each` names are short fixed strings, full names printed (T6 ok).

### New findings
None above Low. One Low: the `INTERNAL` cause is not logged (see above).

### Mutants and real-tree proof
Scratch copy: /private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/a35a284b-90fc-4f6b-9017-f8601f1bc72c/scratchpad/rereview-13a/copy (node_modules symlinked). Base 48 pass; M12 red 3; M5 red 1; no-try/catch red 1; restored 48 pass. Real tree: 729 files under `src tests licenses scripts/ffmpeg package.json vitest.config.mts tsconfig*.json` hashed with `shasum -a 256` before and after (`real-before.sha`, `real-after.sha` in the scratch dir); `diff` empty. (The dev counted 726 files earlier; the count moved by 3 since, from other agents' work outside this window; nothing changed during my run.)

### Re-review Verdict
- Critical issues: 0
- Risk: low
- Secret scan: not re-run (changes are small test/UI/loader edits; first-pass scan was clean)
- Typecheck: pass. Lint: pass. Build: not run (brief). Tests: 48/48 unit in the 13a dirs; integration/e2e not run (brief).
- Handoffs: none
- Plan tasks: unchanged from the first pass; M-2, L-1, L-4, L-5, L-7 closed.
