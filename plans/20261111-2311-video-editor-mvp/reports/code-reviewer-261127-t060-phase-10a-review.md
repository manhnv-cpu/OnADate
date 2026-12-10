## Verdict
- Critical issues: 0
- Risk: medium
- Secret scan: clean (pack scanner, 14 files, 0 findings)
- Typecheck: pass (`npm run typecheck`, rc 0)
- Lint: pass (`npm run lint`, rc 0)
- Build: pass (`npm run build`, rc 0)
- Tests: unit 1316/1316 (run 2; run 1 was 1315/1316, one pre-existing timing flake, see M3); integration 150 passed + 1 skipped (BETO_LONG) of 151. e2e, golden and gate:release not run (Electron; the brief allows only e2e:locked / with-out-lock and the developer already ran them; not re-run here)
- Handoffs: none (S-03 path guard and raster checks read in full; no auth/payment/PII; the file-path grant is the S-03 design already audited in `security-auditor-261124-p08-export-audit.md:56-64`)
- Plan tasks: 11/11, missing: none (Q3, 0, A1, A2, A3, B4, B5, B6, B7, B8, 9)

## Scope
- Files reviewed: `src/shared/srt/srt.ts`, `src/shared/text-overlay/{overlay-spans,overlay-geometry}.ts`, `src/main/subtitle/{subtitle-service,subtitle-ipc}.ts`, `src/main/export/{export-raster-check,export-service}.ts`, `src/shared/export-compiler/stages/overlay-stage.ts`, `src/main/dialog/{allowed-extensions,dialog-ipc,vet-media-paths}.ts`, `src/main/security/path-guard.ts` (context), `src/shared/{ipc-contract,ipc-schemas}.ts`, `docs/API_CONTRACT.md`, `tests/golden/golden-harness.ts`, `.gitignore`, `tests/support/png-fixture.ts`, test files by name and case list (not every assert).
- Base..Head: no git range (hard rule: no git command at all). Review is of the files in the developer report, read in their current state. Pack scripts were run with `--stdin-files` on the file list, not on a diff.

## Critical
None.

## High
None.

## Medium

**M1. `importSrt` returns an unbounded `warnings` array (review-lessons G5, checklist 4).**
`src/shared/srt/srt.ts:68` `else warnings.push(r.warning);` and `src/main/subtitle/subtitle-service.ts:65` `return ok({ cues: ..., warnings });`. The 20000-cue cap counts valid cues only (`subtitle-service.ts:63`, test `..._cap_counts_valid_cues_only` pins that), so the 10 MiB byte cap is the only bound on warnings. I bundled `parseSrt` with esbuild and fed it `'x\n\n'` repeated to 10 MiB: 3,495,253 warnings, +420 MB heap, 334 ms (scratch `rv` script, measured). With one real cue in the file the result is `ok` and those 3.5M objects are structured-cloned to the renderer. A hostile or corrupt file the user picked can freeze or OOM main and the renderer. Not a path-guard bypass; a resource cap that the cue cap was meant to give.
Fix: keep the first N (for example 200) warnings and add a count, or refuse above a threshold with a typed reason. If the shape changes (`warningsTotal`), that is a contract edit; a plain truncation is not. Add a test with 10 MiB of junk blocks plus one valid cue.

**M2. `docs/API_CONTRACT.md` now contradicts itself and the code.**
- `docs/API_CONTRACT.md:162` `## v4 — kế hoạch P10 (hợp đồng hiện tại trong code là v3)` and the note under it: "`IPC_CONTRACT_VERSION` ở `src/shared/ipc-contract.ts:10` vẫn là 3 ... các bảng ở trên mô tả v3". Line 12 says `= 4`, `ipc-contract.ts:10` says `= 4`, the changelog row at :180 says `4`.
- `docs/API_CONTRACT.md:154` still lists `rasters-unsupported (:75 ...)`; `rg "rasters-unsupported" src` is empty.
The owner deferral covers the new reason strings. It does not cover the sentence "code is still v3", which is false after the patch and misleads the 10b/10c developers who read this file. Fix (docs-manager, may stay inside the P10-merge pass but should not be forgotten): rewrite the heading and the first note line to "v4, applied in P10a; reasons below not yet merged into the tables", and mark :154 `rasters-unsupported` as replaced.

**M3. Pre-existing flaky test, not caused by this diff.**
`tests/unit/main/project/recent-round3.test.ts > test_recent_add_clamps_a_huge_name_without_spreading_it_N02` failed once in unit run 1: `expected 78.97275000000002 to be less than 50`. The same file alone passed (5/5), and a full unit rerun passed 1316/1316. Proof it is not this diff: the failure is a wall-clock bound in the recent-files store; the file imports only `node:fs/os/path`, vitest and `logging/logger` (checked with `rg`), none of the changed files. Medium, "pre-existing on base" (test-only timing assertion, will flake under load). Owner of the recent store should relax or measure it differently. Not blocking.

## Low

**L1. `readCapped` opens by path without `O_NOFOLLOW` / `O_NONBLOCK`.** `src/main/subtitle/subtitle-service.ts:30` `const file = await open(path, 'r');`. The path is canonical (`resolveAllowed`) and `fstat` on the fd is used for the size and `isFile` checks (good: no stat/read race on size). Remaining window: the granted file is replaced after the dialog by a symlink or a FIFO. A FIFO makes `open` block a libuv thread until a writer appears and the import never answers. Local, needs write access to the user's folder, same exposure as the other services. Fix: `open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)` then keep the `isFile` check.

**L2. Test gaps on the S-03 import path (review-lessons T5, T1).** `tests/unit/main/subtitle/subtitle-service.test.ts` has no case for: a directory named `x.srt` that is granted (`not-a-file`, `subtitle-service.ts:33`), a symlink `a.srt -> ungranted file` handed to `importSrt` (guard resolves it; only the dialog test covers symlinks, `open-subtitle-dialog.test.ts:60`), a `..` path. The guard has its own tests, so these pin the service's use of it, not new logic. Add three short cases.

**L3. `checkRasters` validates only the 33-byte header.** `src/main/export/export-raster-check.ts:23` `if (png.length < 33 || SIGNATURE.some(...) || IHDR.some(...)) return null;`. No CRC, IDAT, colour type or bit depth check; ffmpeg's PNG decoder gets the rest. This meets the plan ("PNG validation" = signature + IHDR vs declared size, <= preset frame, 8 MiB / 256 MiB caps) and the sizes are not renderer-trusted (declared `width/height` must equal IHDR, `:50`). Decode memory is bounded by frame size. Noted only so the next reviewer knows where the boundary stops. Also `:51` reuses `raster-too-large` for "dimensions above the preset"; the docs row should say so when docs-manager adds it.

**L4. `serializeSrt` does not skip blank-text cues.** `src/shared/srt/srt.ts:91` `.filter((l) => l.trim() !== '').join('\n')` gives an empty body for a whitespace-only cue and writes `N\ntime\n\n`. Re-import reports `empty-text` for it, so the round trip is lossy but visible. Low; filter with `hasVisibleText` if the renderer can hold such cues.

**L5. Export can write a file larger than import accepts.** `src/shared/ipc-schemas.ts:78` allows 20000 cues with unbounded `text`; import refuses above 10 MiB (`subtitle-service.ts:16`). Only reachable with very long text. Low.

**L6. Avoidable cast.** `src/shared/text-overlay/overlay-spans.ts:55` `stack.push(cues[next++] as Candidate)`. Read the element once into a const and narrow. Type scan: 1 HIGH (`ipc-schemas.ts:28` `Object.keys(properties)`, false positive: not the `Object` type), 5 LOW casts (4 in pre-existing `export-service.ts` / `golden-harness.ts` lines, not new).

## Checks of the review focus (all clean unless listed above)

1. **S-03 import path.** `importSrt` calls `resolveAllowed(path,'read')` and uses only the returned canonical string (`subtitle-service.ts:53-57`); `.srt` extension re-checked on the canonical path (`:55`, `hasExtension` requires a non-empty stem, case-insensitive). The only code that grants read on a `.srt` is `dialog:openSubtitle` (`dialog-ipc.ts:65-71`: `vetPaths` canonical + `lstat().isFile()` + `.srt` + `allowRead`, first path only, no write grant); `dialog:openMedia`, `registerDropped` and `openProject` cannot grant `.srt` (their extension lists exclude it). Write grants for `.srt` come only from `dialog:saveExport` (`ext` enum includes `srt`, `ipc-schemas.ts:49`). Symlink/`..` traversal is closed by `canonicalPath` (path-guard.ts:15-55). Size cap before the read: `fstat` size > 10 MiB refused (`:34`), buffer is `min(size, MAX)+1`, and a post-read check (`:42`) covers a growing file. 20000-cue cap: `:63`, counted on valid cues, tests at 20000 / 20001 / 20000+5 bad. Error `details` carry fixed reasons only; no path or text (checked in code; one test asserts the missing-file case). `exportSrt`: write grant required, extension re-checked, temp file `wx` mode 0644 in the same folder + rename, temp unlinked on failure. Open items: M1, L1, L2.
2. **`checkRasters`.** Order is ids first (unknown / duplicate / missing, from `requiredRasterIds`, so the same function the compiler uses), then 8 MiB per image and 256 MiB total, then signature + IHDR size equals declared size and <= preset frame. `export-service.ts:79` runs it before any write and before grants, and writes sequentially with `wx` and mode 0600 (`:66-70`); `refId` in the file name is a project id validated as uuid. Meets audit S-03 remediation (ids subset, byte cap, sequential). Request is deserialized before the cap runs (Electron IPC limitation; nothing in main can prevent it): declined to judge.
3. **a3 filtergraph.** `-loop 1 -framerate <30|60> -t <usToFfmpegTime>` are input options of image2 (kind `image`, whitelist `image2`, `export-job-spec.ts:19`), not the `loop` filter. Filters used (`color`, `format`, `setsar`, `trim`, `concat`, `overlay`, `setpts`) are all in `FILTER_OPTION_SCHEMA` with number / size / enum values; `x`/`y` are even integers from `overlayOriginPx` and `-0` is excluded (`overlay-geometry.ts:15`); width/height are IHDR-verified integers; position is schema-bounded 0..1; `validateFilterScript` runs on every pass (`compile-export.ts:47`). No select filter, no free string reaches the graph. Gaps are `color=c=black@0` cut with `trim=end_frame` (the 1 us over-count trap is handled, `overlay-stage.ts:33`). Input cap: `compile-export.ts:44` counts overlay inputs with clip inputs, `too-many-inputs`, as the owner accepted (phase file :5, :80). Not re-litigated.
4. **`overlaySpansIn`.** Rule `usToFrame(start) <= k < usToFrame(end)`, half-open; clip to window; hidden-track and blank text excluded via the timeline index and `hasVisibleText`; stack sweep gives latest-start-wins with fallback to the earlier cue and two spans when a cue reappears; ties follow list order (Array sort is stable) which matches `activeItemsAt` (`timeline-index.ts:134`). `requiredRasterIds` uses the same spans over `[0, durationFrames)`. I walked the stack cases by hand (nested, same-start, ended-middle) and found no wrong frame. Frame rounding differs from `activeItemsAt` at sub-frame offsets, but both preview (10b) and export call this function, which is the stated goal.
5. **Contract v4 code to docs.** Code: `IPC_CONTRACT_VERSION = 4` (`ipc-contract.ts:10`), channel `dialog:openSubtitle` req `Empty` res `PathResult` (:39), name list (:95), schema `empty` (`ipc-schemas.ts:47`). Docs: line 12 `= 4`, endpoint row :34, changelog :180. Consistent except M2. New reason strings (`srt-too-many-cues`, `extension-mismatch`, `not-granted`, `not-a-file`, `raster-*`) not in the tables: deferred by the owner, not flagged.
6. **Size and types.** All code files < 200 lines (largest `export-service.ts` 150, `dialog-ipc.ts` 98, `subtitle-service.ts` 86); tests < 200 (largest 184, `srt.test.ts`). No `any`, no `@ts-ignore` in reviewed files; external input is schema-validated at the boundary (`ipc-schemas.ts`). No TODO/FIXME in the new code.

Other checklist items: atomicity (item 2) clean (single export at a time via `starting` flag, temp files unique); error handling (3) clean (catch maps via `mapIoError`; `unlink` swallow is commented and only on the cleanup path); observability (8) clean (codes logged, no text/paths); first-pass performance (12): see tech debt. Golden harness: `golden-artifacts/` is outside `test-results`, wiped per case at `golden-harness.ts:130`, ignored in `.gitignore:11`.

## Tech debt
- `src/shared/text-overlay/overlay-spans.ts:45-65`: `cueSpans` filters and sorts the whole subtitle lane for every segment window (`addTextOverlays` calls `overlaySpansIn` per window). With 20000 cues and a long project that is windows x O(n log n). Not measured. Fix: binary-search the lane (`starts`, `maxEnd`) to the window first.
- `src/shared/export-compiler/stages/overlay-stage.ts:19` `WeakMap` index cache keyed by project object identity: fine today (requests are not mutated), breaks silently if a caller mutates the project between windows. Keep the comment.

## Declined to judge
- Pre-deserialization bound on `export:start.rasters` (20000 x any size is already in main memory before `checkRasters`): outside the plan, not fixable in main code.
- A stray SRT timestamp (up to 999 h) extends `timelineDurationUs` and so the export length (`timeline-index.ts:140` doc: cues count): belongs to 10b (what the renderer does with imported cues); no limit in 10a.
- Whether `tests/support/png-fixture.ts` stays pure TS, `-loop 1` cost, new reason strings in docs: owner decisions, not re-litigated.

## Positive observations
- Size check by `fstat` on the opened fd, with one extra byte read to detect "too big" (`subtitle-service.ts:28-47`).
- `requiredRasterIds` used by both `checkRasters` and the compiler, so what is validated is exactly what is drawn.
- One geometry function and one span function shared by preview and export.
- Negative controls: the report lists 33 of 34 mutants red, including path-guard bypass and `Promise.all` writes.

## Recommended actions
1. M1: bound the warnings returned by `importSrt` and add the junk-file test.
2. M2: correct `docs/API_CONTRACT.md:154` and `:162-165` (docs-manager, before 10b starts reading it).
3. L1 and L2: `O_NOFOLLOW|O_NONBLOCK` on open; three service-level S-03 tests.
4. M3: tell the owner of `recent-round3.test.ts` about the timing flake.

## Questions for the user
1. Should the warnings cap (M1) be a silent truncation (no contract change) or a count field in the response (`warningsTotal`, contract v5)?
   - Khuyến nghị: silent truncation to the first 200 warnings now; no contract change, UI already shows a list.
   - Hệ quả nếu chọn sai: with truncation the user cannot see how many cues were dropped on a very damaged file; with a count field the contract is bumped again right after v4.
   - Độ tin cậy: trung bình (the UI behaviour in 10b is not fixed yet).

---

## Re-review after fix round 1

Scope: owner-approved M1 (option A), M2/L3 (docs), L1, L2, L6, plus the new tests `srt-warnings-cap`, `subtitle-service-s03`, `export-raster-check-limits`, `overlay-spans-ties`. M3, L4, L5 deferred to T-059 (not re-checked). No git command used; files read in their current state.

### Verdict
- Critical issues: 0
- Risk: low
- Secret scan: clean (not re-run; the fix touched no secret-bearing file, only read)
- Typecheck: pass (`npm run typecheck`, rc 0)
- Lint: pass (`npm run lint`, rc 0)
- Build: not run (not required for this round; round 1 build passed, fix changed no build config)
- Tests: unit 1342/1342 (160 files), rc 0, this run. Integration, e2e, golden, gate:release not run (the fix is main/shared unit-level; developer reports rc 0 for all)
- Handoffs: none
- Plan tasks: 11/11, missing: none

### Results per item
- **M1 closed.** `src/shared/srt/srt.ts:18` `export const MAX_SRT_WARNINGS = 200;`, `:72` `else if (warnings.length < MAX_SRT_WARNINGS) warnings.push(r.warning);`. Cues are untouched, first warnings in file order are kept. Tests: literal-200 pin, first/last warning line numbers (1 and 399, matches the 2-lines-per-block arithmetic), exactly 200 returned, and a service-level case (5000 junk blocks + 1 cue gives ok, 1 cue, 200 warnings). Cost is now bounded at the 200-entry result; the parse itself still builds per-block arrays for a 10 MiB file (earlier measure: 334 ms for the parse loop), acceptable.
- **M2 / L3 closed.** `docs/API_CONTRACT.md:155` now lists `raster-*` and no `rasters-unsupported`; line refs `:76 :77 :79 :84 :85 :89` match `export-service.ts` (checked against my earlier read: preset-aspect 76, project-invalid 77, checkRasters 79, not-granted 84, extension 85, not-writable 89). `:164` heading and `:165` note say code is v4 (`ipc-contract.ts:10` = 4). `raster-too-large` covers over-frame dimensions in both :155 and the :169 row. One small leftover, see N1.
- **L1 closed, no false refusal.** `src/main/subtitle/subtitle-service.ts:32` `open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)`.
  - `readCapped` is only called with `granted`, the output of `resolveAllowed`, which is `canonicalPath(p)`. `canonicalPath` (`path-guard.ts:15-55`) replaces every symlink it meets by its target, component by component, and returns a path with no link in it; the only branch that keeps an unresolved tail is ENOENT (file missing, then `open` fails ENOENT anyway) and loops return null. So a final-component symlink can only appear if the file is swapped after resolution, which is exactly the case to refuse. Intermediate links (macOS `/tmp` to `/private/tmp`) are already resolved and `O_NOFOLLOW` only affects the last component.
  - `O_NONBLOCK` on a regular file: reads on regular files never return EAGAIN, so the positional `file.read` loop (`:38-42`) is unchanged. A FIFO opens without blocking and `fstat().isFile()` refuses it (`:35`).
  - A swapped-in symlink fails `open` with ELOOP, which `mapIoError` maps to `IO_PERMISSION_DENIED` (`io-errors.ts:8`, `NO_PERMISSION` set contains ELOOP): a typed refusal, no path in the message.
- **L2 closed.** `tests/unit/main/subtitle/subtitle-service-s03.test.ts` covers directory named `x.srt` (`not-a-file`), symlink to an ungranted file (`not-granted`), `sub/..` to granted vs ungranted file, FIFO without hang (2 s race, unblocks the opener so the test cannot leak), junk-heavy file. It uses the real path guard and real tmp files, same as the existing service tests.
- **L6 closed.** `src/shared/text-overlay/overlay-spans.ts:55-58` is a narrowing `for (let cue = cues[next]; cue !== undefined && cue.f0 <= edge; cue = cues[next])` loop, no cast; same push order as before. `overlay-spans-ties.test.ts` pins the half-frame tie at 1_149_999 / 1_150_000 / 1_150_001 us for cue start, cue end, text start, text end (premise test checks `usToFrame`), all green.
- **New tests** `export-raster-check-limits.test.ts` (8 MiB and 256 MiB exact/one-over, width 1920 vs 1921, IHDR length and type) bite on the right lines of `export-raster-check.ts`; the developer's 16 of 16 mutants were red (reported, not re-run by me). All files under 200 lines (limits 87, ties 59, s03 90, cap 29; touched `subtitle-service.ts` 88, `srt.ts` 98, `overlay-spans.ts` 83).

### New findings (none above Low)
- **N1 (Low, docs).** `docs/API_CONTRACT.md:169` (v4 table, `raster-not-png`) still says "sai chữ ký PNG", while :155 now says "sai chữ ký PNG hoặc IHDR" and the code (`export-raster-check.ts:23`) also returns it for a bad IHDR length/type or a file under 33 bytes. Same word fixed in one place only. docs-manager already listed this; take it in the P10 merge pass.
- **N2 (Low, tests, T2).** No test fails if `O_NOFOLLOW` is removed: the symlink test hands the service a link that the guard canonicalises away before `open`. The developer's mutants cover `O_NONBLOCK` and the `isFile` check only. Cheap pin: call `createSubtitleService({ resolveAllowed: () => linkPath })` (stub returns the link) and expect `IO_PERMISSION_DENIED`.
- **N3 (Low, tests, T6).** `overlay-spans-ties.test.ts:20,30,40,50` use `it.each` with `%d` interpolated names; review-lessons T6 says vitest 4.1.x truncates such names. All cases ran and passed (1342), only the printed names may be cut. Prefer a `for` loop calling `it(...)`.
- **N4 (Low, test cost).** `export-raster-check-limits.test.ts:48-54` builds 32 + 33 separate 8 MiB buffers (about 520 MiB allocated in one test). It passed here (unit run 14.7 s). Reusing one buffer across rasters would cut it without changing what is checked (the check reads `length` and the header only).
- Warnings are truncated without a marker: this is the owner's option A, not a finding; the docs-manager note covers the future doc row.
- O_NOFOLLOW / O_NONBLOCK are POSIX; Windows is out of scope here (macOS-only product per the plan); not judged.

### Recommended actions
1. N2 and N1 at the next convenient touch (one test, one doc word). N3 and N4 optional.
2. Nothing blocks 10a: Critical 0, Risk low.

### Questions for the user
None new. The developer's open questions (truncation marker, Windows flags) are answered by the owner's option A and the macOS-only scope; I agree with their recommendations.
