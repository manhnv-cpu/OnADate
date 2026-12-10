## T-059 Q3 (done first)

Golden artifacts moved out of Playwright's `outputDir` (`test-results/`, emptied at the start of each run).

- `tests/golden/golden-harness.ts:48-50`: `caseDir` now `join(REPO_ROOT, 'golden-artifacts', <case>)` (constant `GOLDEN_ARTIFACTS_DIR`). No `'test-results'` string left in the file (10c entry check `rg -n "'test-results'" tests/golden/golden-harness.ts` is empty).
- `.gitignore`: added `golden-artifacts/` (+ one comment line). File edit only.
- Verify (outputs in `<SCRATCH>/p10a/q3-*.txt`, `<SCRATCH>` = `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/6c661fcb-553b-43b3-8a57-7474f4d37557/scratchpad`):
  - `npm run typecheck` rc=0, `npm run lint` rc=0.
  - `node scripts/build-tools/with-out-lock.mjs -- npm run test:golden` twice: run 1 `3 passed (32.3s)` rc=0, run 2 `3 passed (32.0s)` rc=0.
  - Min SSIM unchanged both runs: baseline-cuts-1080p 0.991551, boundaries 0.991731, self-check-720p 0.983918.
  - Artifacts land in `golden-artifacts/{baseline-cuts-1080p,baseline-cuts-1080p-boundaries,self-check-720p}` (listed after each run; the second run did not wipe them from the first because they are no longer under `test-results/`).

## Summary
- Report: /Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/reports/fullstack-developer-261127-t060-phase-10a.md
- Phase: phase-10a-srt-ipc-shared-overlay-spans-export-burn-in · Plan: plans/20261111-2311-video-editor-mvp · Status: **partial** (step 3 contract part not applied in the repo: needs `docs/API_CONTRACT.md`, outside OWNED; ready patch verified in a scratch copy)
- Tasks: Q3 done · 0 (ADR-005 Accepted) done · A1 done · A2 done · **A3 partial** (only `SUBTITLE_EXTENSIONS` landed; channel, schema, version 4, dialog handler, the two A3 tests are in the patch) · B4 done · B5 done · B6 done · B7 done · B8 done · 9 done for the current repo state (rc 0), re-run needed after the A3 patch is applied
- Files changed (all within OWNED: yes; `git status --porcelain` also lists many files of other tasks, none touched by me):
  - Modified: `.gitignore` (+3), `tests/golden/golden-harness.ts` (+3/-1), `src/main/dialog/allowed-extensions.ts` (+1), `src/main/subtitle/subtitle-ipc.ts` (stub → 11 lines), `src/main/export/export-service.ts` (+10/-8; 150 lines), `src/shared/export-compiler/stages/overlay-stage.ts` (9 → 64 lines), `tests/integration/export/export-harness.ts` (+2/-2), `tests/unit/main/export/export-service-rasters.test.ts` (rewritten, 103 lines)
  - New: `src/shared/srt/srt.ts` (95), `src/shared/text-overlay/overlay-spans.ts` (80), `src/shared/text-overlay/overlay-geometry.ts` (25), `src/main/subtitle/subtitle-service.ts` (83), `src/main/export/export-raster-check.ts` (54), `tests/support/png-fixture.ts` (68), `tests/fixtures/srt/{100-cues-2-bad,utf16le-bom,windows-1258}.srt`, `tests/unit/shared/srt/srt.test.ts`, `tests/unit/main/subtitle/subtitle-service.test.ts`, `tests/unit/shared/text-overlay/{overlay-spans,overlay-geometry}.test.ts`, `tests/unit/shared/export-compiler/overlay-stage.test.ts`, `tests/unit/main/export/export-raster-check.test.ts`, `tests/integration/export/text-overlay-burn.test.ts`
  - Also written: `plans/.../reports/fullstack-developer-261127-t060-phase-10a-step3.patch` (the A3 patch, see below)
  - All code files < 200 lines (largest test 186).
- Typecheck: `npm run typecheck` exit 0 · Tests: unit exit 0 (154 files, 1309 passed), integration exit 0 (24 files, 150 passed, 1 skipped = the `BETO_LONG` 60-min test), `e2e:locked -- tests/e2e/export` exit 0 (5 passed; the phase lists no e2e, run as non-regression), golden x1 exit 0 (3 passed, min SSIM 0.991551 / 0.991731 / 0.983918 = unchanged) · Lint: `npm run lint` exit 0 · `npm run gate:release` (last) exit 0, "no test hooks in out" · Not run: nothing required.
- RED evidence: every step started with a failing run (`<SCRATCH>/p10a/red-step*.txt`); see per-step table. Mutation: 33 of 34 mutants red (details below).
- Contract: added `decodeSrtBytes/parseSrt/serializeSrt` (`src/shared/srt/srt.ts`), `OverlaySpan`, `overlaySpansIn`, `requiredRasterIds`, `hasVisibleText` (`overlay-spans.ts`), `SUBTITLE_POSITION`, `overlayOriginPx` (`overlay-geometry.ts`), `checkRasters` (`export-raster-check.ts`), `solidPng` (`tests/support/png-fixture.ts`): all with the names and signatures of the phase. `addTextOverlays` signature unchanged. IPC contract v3 → v4 NOT applied (see Needs outside OWNED).
- Rulings: see section "Rulings".
- Needs outside OWNED: `docs/API_CONTRACT.md` (3 edits) so the A3 patch can land: `plans/20261111-2311-video-editor-mvp/reports/fullstack-developer-261127-t060-phase-10a-step3.patch` (the last 26 lines are the docs hunks).
- Unblocks: 10b once the A3 patch is applied (it needs `dialog:openSubtitle`); `overlaySpansIn`, `overlayOriginPx`, `requiredRasterIds`, `hasVisibleText`, `SUBTITLE_POSITION` are ready now. 10c needs Q3 (done).
- Deferred / known gaps: A3 as above. `-loop 1` cost measured +0.8% (limit 10%): no PM escalation needed. Atomicity of SRT export (temp + rename) is by construction; tests prove cleanup on failure and replace-on-existing, not crash-atomicity.

## Why step 3 is not applied (stop-on-conflict, as instructed)
Phase step 3 says "kênh + schema + `IPC_CONTRACT_VERSION = 4` → PASS" for `npm run test:unit -- tests/unit/shared`. But `tests/unit/shared/ipc-contract.test.ts` reads `docs/API_CONTRACT.md` and compares it with the code:
- `test_ipcContract_channel_names_match_api_contract_doc`: the Endpoints tables must list every channel. The v4 plan section is after `### Events`, so it does not count.
- `test_ipcContract_version_*`: doc header must say `IPC_CONTRACT_VERSION = 4`.
- `test_ipcContract_changelog_has_a_row_for_the_current_version`: needs a row whose version cell is exactly `4` (today it is "4 (kế hoạch P10, chưa có trong code; ...)").
`docs/` is not in the phase OWNED list. Applying step 3 alone turns 3 unit tests red; editing the doc is outside ownership. So the repo stays at v3 and green, and the work is delivered as a patch verified in a scratch copy.

Scratch verification (copy of repo + patch, `<SCRATCH>/p10a/repo`): RED `red-step3.txt` (5 failed: `expected 3 to be 4`, `schema must be object or boolean`, `dialog:openSubtitle is not registered` x3) → GREEN `green-step3.txt` (17 passed); then typecheck rc=0, lint rc=0, full unit 155 files / 1313 passed rc=0 (`step3-scratch-*.txt`, `step3-scratch-unit2.txt`).
Apply (from repo root, after docs-manager or PM accepts the doc hunks): `patch -p1 < plans/20261111-2311-video-editor-mvp/reports/fullstack-developer-261127-t060-phase-10a-step3.patch`. Contents:
- `src/shared/ipc-contract.ts`: header "v4", `IPC_CONTRACT_VERSION = 4`, `'dialog:openSubtitle': { req: Empty; res: PathResult }`, name added to `IPC_CHANNEL_NAMES`.
- `src/shared/ipc-schemas.ts`: `'dialog:openSubtitle': empty`.
- `src/main/dialog/dialog-ipc.ts`: handler modelled on `dialog:openProject`: `showOpen({properties:['openFile'], filters:[{name:'SRT', extensions:['srt']}]})`, `vetPaths(first path, SUBTITLE_EXTENSIONS, allowRead)` (read grant only, canonical path, regular file, `.srt` re-checked), path `null` otherwise.
- `tests/unit/main/dialog/open-subtitle-dialog.test.ts` (3 tests incl. `test_dialogIpc_openSubtitle_grants_read_only_to_srt_file`), `tests/unit/shared/ipc-contract.test.ts` (old `..._version_3_lists_media_stillFrame` → `..._version_4_still_lists_media_stillFrame` expecting 4; new `test_ipcContract_version_is_4_and_openSubtitle_req_empty`).
- `docs/API_CONTRACT.md` (outside OWNED), 3 edits:
  1. line 12: `IPC_CONTRACT_VERSION = 3` → `4`.
  2. after the `dialog:openProject` row add: ``| `dialog:openSubtitle` | — | `{ path: string \| null }` (chỉ file `.srt`; file khác ⇒ `null`; chỉ cấp quyền đọc) | — |``.
  3. changelog row 2026-11-27: version cell `4 (kế hoạch P10, ...)` → `4`, text "Quyết định đã duyệt, chưa áp dụng: thêm" → "Thêm".
  docs-manager should also move the v4 plan table into the endpoint tables and drop the "kế hoạch" label, as the doc itself says; not needed for the tests.

## RED → GREEN per step
Commands: `npm run test:unit -- <path>` / `npm run test:integration -- <path>`; files in `<SCRATCH>/p10a/`.

| Step | RED (before code) | GREEN |
|---|---|---|
| A1 SRT | `red-step1.txt` rc=1: `Failed to resolve import "@shared/srt/srt"` (module missing, "no tests") | `green-step1.txt` rc=0, 14 passed (later 16 with end==start and zero-width cases) |
| A2 service | `red-step2.txt` rc=1: `subtitle-service` module missing | `green-step2.txt` rc=0, 13 passed; `green-step2b.txt` rc=0, 29 passed (srt + subtitle) |
| A3 | patch scratch only: `red-step3.txt` (5 failed) | `green-step3.txt` (17 passed) |
| B4 spans | `red-step4.txt` rc=1: module missing | `green-step4.txt` rc=0, 15 passed. Refactor (srt uses `hasVisibleText`): `red-step4b-srt-visible.txt` rc=1 (`expected [ {startUs...} ] to deeply equal []`) → `green-step4b-srt-visible.txt` rc=0, 28 passed |
| B5 geometry | `red-step5.txt` rc=1: module missing | `green-step5.txt` rc=0, 20 passed (spans + geometry) |
| B6 overlay stage | `red-step6.txt` rc=1: 9 failed / 1 passed (e.g. `expected [] to deeply equal [ {kind:'image'...} ]`, `expected [Function] to throw an error`) | `green-step6.txt` rc=0: whole `tests/unit/shared/export-compiler` 12 files, 108 passed (existing compiler tests untouched) |
| B7 raster check | `red-step7a.txt` rc=1: module missing. `red-step7b.txt` rc=1: 3 failed (old code: `rasters-unsupported`; missing picture gave `INTERNAL`; valid raster refused) | `green-step7a.txt` rc=0, 10 passed; `green-step7b.txt` rc=0, 4 passed; `green-step7c.txt` rc=0: `tests/unit/main/export` 11 files, 77 passed |
| B8 integration | see deviation 1 | `green-step8.txt`/`green-step8b.txt` rc=0, 3 passed (real ffmpeg) |
| 9 gate | – | typecheck 0, lint 0, unit 0 (`typecheck.txt`, `lint.txt`, `unit.txt`) |

`rg -n "rasters-unsupported" src` is empty (rc=1) → S-03 string gone from `src/`. (Still in `docs/API_CONTRACT.md:154`, `docs/TECHNICAL_DESIGN.md:71`: docs-manager.)

## Verification commands (all rc captured)
| Command | Result | File |
|---|---|---|
| `npm run typecheck` | rc=0 | `typecheck.txt` |
| `npm run lint` | rc=0 | `lint.txt` |
| `npm run test:unit` | rc=0, 154 files, 1309 passed | `unit.txt` |
| `npm run test:integration` | rc=0, 24 files, 150 passed, 1 skipped | `integration.txt` |
| `npm run e2e:locked -- tests/e2e/export` (non-regression; none listed in phase) | rc=0, 5 passed | `e2e-export.txt` |
| `node scripts/build-tools/with-out-lock.mjs -- npm run test:golden` | rc=0, 3 passed, min SSIM 0.991551 / 0.991731 / 0.983918 | `golden.txt` |
| `npm run gate:release` (last) | rc=0 | `gate-release.txt` |
| type-safety scan on all changed/untracked TS | 9 HIGH, all false positives in my files (`{ ok: true, data: {} }` expected values, `Object.keys`/`Object.fromEntries`); the scan covers the whole working tree vs HEAD (70 files) so it also lists other tasks' files | `type-safety-scan.txt` |

## `-loop 1` cost (step 8)
Scratch measurement, not in the repo (`<SCRATCH>/p10a/measure/cost.test.ts`, output `cost-run1.txt`): real ffmpeg + VideoToolbox, 60 s 1080p30 (6 coded clips, default segment rule = 3 segments), run alternately 3x each after a warm-up:
- no text: 12127 / 12133 / 12128 ms (median 12128)
- 3 text overlays (900x160 PNG) + 20 cues (1400x110 PNG): 12234 / 12229 / 12227 ms (median 12229)
- **+0.8%** (limit in the phase: 10%). Caveats: solid-colour PNGs (a text PNG decodes about as fast: same size, more compressible rows are the same decode path); at most ~10 looped inputs per segment, not the 63 ceiling; M2 reference-machine numbers belong to P14.

## Mutation checks (scratch copy only, `<SCRATCH>/p10a/repo`, script `mutate.py`, log `mutants-unit.txt`)
33 mutants red, 1 survived (equivalent). Each mutant = one replacement, one targeted run, file restored afterwards.
- SRT: NUL check removed (red: utf16-no-BOM test); ms→µs ×100 (red x3); end==start accepted (red); non-fatal UTF-8 decode (red: windows-1258 test).
- Spans: stack bottom wins instead of latest start (red x3); `Math.floor` edges (red x3); no clamp to window (red); text not sorted by track order (red); hidden-track text drawn (red); blank text visible (red x3).
- Geometry: no even rounding (red).
- Stage: pre-gap absolute not window-local (red); no `-loop 1` (red); cue at text position (red); missing raster skipped silently (red); stage passthrough (red, 9 unit; integration: 2 of 3 fail = `test_export_text_png_visible_only_inside_its_frames`, `test_export_cues_on_both_sides_of_a_segment_cut`); overlay x shifted by 400 px (integration red, same 2 tests).
- Raster check: IHDR mismatch unchecked, duplicate unchecked, total cap x2, preset size unchecked, missing ref unchecked (each red, one test).
- Export service: `checkRasters` not called (red x2); rasters written with `Promise.all` (red: `one_at_a_time`); file mode 0644 (red).
- Subtitle service: guard bypassed on import (red), export with read-only grant (red), import any extension (red), temp left after failed export (red), constant cue id (red).
- A3 patch: `openSubtitle` grants write too (red), skips extension vetting (red).
- **Survived: `info.size > MAX_SRT_BYTES * 100` (first size check).** Equivalent: the second check after the read (`total > MAX_SRT_BYTES`) still refuses; both guards are intentional (stat can be stale).

## Rulings
- Ruling: A3 contract part (channel, schema, v4, dialog handler) not applied in the repo; delivered as a verified patch · because 3 existing doc-coupled tests in `ipc-contract.test.ts` need `docs/API_CONTRACT.md` and docs/ is outside OWNED · cost if wrong: 10b waits one hand-off for `dialog:openSubtitle`.
- Ruling: `tests/support/png-fixture.ts` is pure TypeScript with STORED deflate blocks, not `node:zlib` as the phase says · because `tsconfig.web.json` includes `tests/support/**` without Node types and excludes only `assert-no-test-hooks.ts`/`av-sync.ts` by name; first version with `node:zlib` failed `npm run typecheck` (TS2591 x8); fix needs a tsconfig edit outside OWNED · cost if wrong: PNGs are uncompressed (1920x1080 solid = 8.3 MB, just under the 8 MiB cap); swap to `node:zlib` plus a `tsconfig.web.json` exclude if the owner prefers.
- Ruling: `subtitle:importSrt` also refuses a granted path that does not end in `.srt` (`IO_PERMISSION_DENIED`, `details.reason='extension-mismatch'`); same reason for `exportSrt` to a non-`.srt` write grant; other reasons `not-granted`, `not-a-file` · because a write grant also reads (`path-guard.resolveAllowed`) and a granted mp4 must not be decoded as subtitles; mirrors `dialog:openProject` · cost if wrong: one extra branch; the reasons are not in `API_CONTRACT.md` (docs follow-up).
- Ruling: `requiredRasterIds` = ids with at least one visible frame (derived from `overlaySpansIn` over the whole timeline), so a cue completely covered by a later cue, or an item shorter than half a frame, needs no PNG and its PNG is `raster-unknown-ref` · because export and `checkRasters` must agree on exactly what the compiler consumes; 10b must use this function to decide what to draw · cost if wrong: none for correctness, 10b draws fewer pictures.
- Ruling: warning `line` = line of the timestamp line of the bad cue (first line of the block if it has no `-->`) · because phase says "line" without defining it; fixture arithmetic 4 lines/cue gives 146 and 282 · cost if wrong: UI shows an off-by-one line.
- Ruling: `.srt` with 1-3 digit milliseconds: short fraction is a fraction ("1,5" = 1.5 s); cue text trimmed; blank lines inside a serialized cue dropped; LF line ends on export · because phase silent · cost if wrong: odd files read slightly differently.
- Ruling: stage uses a `WeakMap<ProjectV1, TimelineIndex>` cache because `addTextOverlays` has a fixed signature `(g, base, i, w)` and is called once per window (dozens for long projects) · cost if wrong: none (project objects are not mutated during a request).
- Ruling: the compile-time `Error('raster-missing')` thrown by the stage is not typed by `compileExport`; `checkRasters` makes it unreachable from `export:start` · because the phase test requires a throw · cost if wrong: an INTERNAL "could not be started" if a future caller skips `checkRasters`.

## Deviations
1. Step 8 order. The integration tests were written after the implementation of steps 6-7 (their unit tests were RED-first). First run: 2 of 3 failed (`red-step8.txt`) because my own expectation was wrong (I had picked mid-gray for cue B, and the clip is mid-gray luma ~125 at the frame centre; debug run showed the white picture exactly on frames 60-119: `dbg-step8.txt`). After fixing the colours the tests pass. Proof they catch the feature: mutants M16i (no overlay) and M17 (x shifted) go red.
2. "Written one at a time" was not separately RED before the sequential rewrite: `checkRasters` and the `for` loop were written together; proven by mutant M24 (`Promise.all` → red, writes in flight > 1).
3. Phase step 3 not applied (above); png-fixture not `node:zlib` (above).
4. Phase step 9 runs on the repo without the A3 patch (v3); after applying the patch, re-run `typecheck`, `lint`, `test:unit` (done in scratch: all rc 0).
5. Files outside OWNED that I left alone but the phase work touches in meaning: `docs/API_CONTRACT.md:154`, `docs/TECHNICAL_DESIGN.md:71` still describe `rasters-unsupported`.

## Needs outside OWNED
Proposed diff: `plans/20261111-2311-video-editor-mvp/reports/fullstack-developer-261127-t060-phase-10a-step3.patch` (docs hunks quoted in "Why step 3 is not applied").

## Unresolved questions
1. **Who applies the A3 patch and the `docs/API_CONTRACT.md` hunks?**
   - Khuyến nghị: docs-manager makes the 3 doc edits (and the follow-up wording about `rasters-unsupported`, the new `raster-*`/`srt-too-large` reasons, `extension-mismatch` on `subtitle:*`), then apply the patch (or re-dispatch me with `docs/API_CONTRACT.md` added to OWNED). 10b must not start the import button before this.
   - Hệ quả nếu chọn sai: if the patch is applied without the doc edits, 3 unit tests in `ipc-contract.test.ts` go red; if left undone, 10b has no `dialog:openSubtitle`.
   - Độ tin cậy: cao (verified in scratch: 1313 unit tests green with both).
2. **`tests/support/png-fixture.ts`: keep the pure-TS stored-deflate version, or use `node:zlib` and add `tests/support/png-fixture.ts` to the `exclude` of `tsconfig.web.json`?**
   - Khuyến nghị: keep pure TS (no edit outside OWNED; 10b/10c can also use it from jsdom-less unit tests).
   - Hệ quả nếu chọn sai: fixture PNGs are uncompressed, so a 1920x1080 test picture is 8.3 MB; very large pictures could hit the 8 MiB cap in a future test.
   - Độ tin cậy: trung bình-cao.
3. **Cap on the number of cues returned by `subtitle:importSrt`?** A 10 MiB file can hold about 250k cues, while `subtitle:exportSrt` accepts at most 20000 (`ipc-schemas.ts`), so an imported file could not be exported back. Phase and contract are silent.
   - Khuyến nghị: add a cap equal to 20000 with a typed `VALIDATION_ERROR` reason `srt-too-many-cues` in 10b/10a follow-up (needs a doc row).
   - Hệ quả nếu chọn sai: without it a huge file builds a very large project and hits `too-many-inputs` or UI slowness at export; with a cap a legitimate very long subtitle file is refused.
   - Độ tin cậy: trung bình.
4. **Is +0.8% `-loop 1` cost on solid PNGs enough to close the phase risk, or should P14 re-measure with real anti-aliased text PNGs on the M2 reference machine?**
   - Khuyến nghị: close now (limit 10%, measured 0.8% with a 60 s project, 23 pictures); re-measure once in 10c/P14 with real rasterizer output.
   - Hệ quả nếu chọn sai: if real PNGs were far heavier, export time could pass 10% on dense subtitles; the phase says to ask the owner about the FFmpeg `loop` filter only then.
   - Độ tin cậy: cao.

## Completion round (owner approval 2026-11-27: apply step-3 IPC v4 patch, add SRT cue cap)
Status after this round: **completed** for phase 10a. `<SCRATCH>` = `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/6c661fcb-553b-43b3-8a57-7474f4d37557/scratchpad`; outputs in `<SCRATCH>/p10a/fix-*.txt`, each ends `rc=`. No git command was run in this round.

### Changes
1. Applied `reports/fullstack-developer-261127-t060-phase-10a-step3.patch` in full with `patch -p1` (dry-run first, all 6 files clean):
   - `src/shared/ipc-contract.ts`: header v4, `IPC_CONTRACT_VERSION = 4`, `'dialog:openSubtitle'` channel + name list.
   - `src/shared/ipc-schemas.ts`: `'dialog:openSubtitle': empty`.
   - `src/main/dialog/dialog-ipc.ts`: handler (read grant only, `.srt` vetted); file 98 lines.
   - `tests/unit/main/dialog/open-subtitle-dialog.test.ts` (new, 3 tests), `tests/unit/shared/ipc-contract.test.ts` (version test renamed to `..._version_4_still_lists_media_stillFrame`, new `test_ipcContract_version_is_4_and_openSubtitle_req_empty`).
   - `docs/API_CONTRACT.md`, exactly the 3 hunks: `IPC_CONTRACT_VERSION = 4` (line 12), `dialog:openSubtitle` row, changelog 2026-11-27 version cell `4` (text "Thêm ..."). No other docs edit.
   - `rg -n "IPC_CONTRACT_VERSION = 4" src/shared/ipc-contract.ts` → 1 hit (line 10).
2. Cue cap (owner decision Q2): `MAX_SRT_CUES = 20000` in `src/main/subtitle/subtitle-service.ts`; more valid cues ⇒ `VALIDATION_ERROR` `details.reason = 'srt-too-many-cues'`. Warnings (bad cues) do not count. The contract test does not require the reason in the doc, so it is NOT added to `docs/API_CONTRACT.md`: **for docs-manager** at P10 merge, add `srt-too-many-cues` next to `srt-too-large` in the `subtitle:importSrt` v4 row.
3. Size/cue-limit tests moved to a new file `tests/unit/main/subtitle/subtitle-service-limits.test.ts` (81 lines) so `subtitle-service.test.ts` stays under 200 (167 lines; it had reached 218).
4. PM rulings noted: pure-TS `png-fixture` kept; `-loop 1` risk closed at +0.8%, re-measure with real text PNGs in 10c (no action).

### RED → GREEN
- A3 contract part: RED/GREEN as in the earlier table (scratch `red-step3.txt` → `green-step3.txt`); now in the repo, confirmed by `fix-unit.txt`.
- Cue cap: RED `fix-red-cap.txt` rc=1 (3 failed: `MAX_SRT_CUES` not exported, new tests could not run) → GREEN `fix-green-cap.txt` rc=0 (16 passed). Tests: `test_subtitleService_import_20001_cues_returns_srt_too_many_cues`, `test_subtitleService_import_exactly_20000_cues_is_read`, `test_subtitleService_import_cap_counts_valid_cues_only` (20000 good + 5 bad ⇒ 20000 cues, 5 warnings).

### Commands (final state, after the last edit)
| Command | Result | File |
|---|---|---|
| `npm run typecheck` | rc=0 | `fix-typecheck.txt` |
| `npm run lint` | rc=0 | `fix-lint.txt` |
| `npm run test:unit` | rc=0, 156 files, 1316 passed | `fix-unit.txt` |
| `npm run test:integration` | rc=0, 24 files, 150 passed, 1 skipped (`BETO_LONG`) | `fix-integration.txt` |
| `npm run e2e:locked -- tests/e2e/export` | rc=0, 5 passed | `fix-e2e-export.txt` |
| `node scripts/build-tools/with-out-lock.mjs -- npm run test:golden` | rc=0, 3 passed, min SSIM 0.991551 / 0.991731 / 0.983918 (unchanged) | `fix-golden.txt` |
| `npm run gate:release` (last) | rc=0 | `fix-gate-release.txt` |
Note: integration, e2e and golden ran before the test-file split (test-only move, no source change); typecheck, lint, unit and gate:release ran after it. `rg -n "rasters-unsupported" src` still empty.

### Mutants for the cue cap (scratch copy only, `fix-mutants-cap.txt`; 5 of 5 red)
- `>` → `>=` (off by one): red (exactly-20000 and cap-counts-valid tests).
- check removed: red (20001 test).
- limit 20001: red (3 tests).
- counts warnings too: red (cap-counts-valid test).
- wrong reason string: red (20001 test).

### Unresolved questions
1. Add `srt-too-many-cues` (and the `extension-mismatch`/`not-granted`/`not-a-file` reasons of `subtitle:*`) to `docs/API_CONTRACT.md`?
   - Khuyến nghị: docs-manager adds them at P10 merge together with the `raster-*` and `srt-too-large` reasons; not before, as instructed.
   - Hệ quả nếu chọn sai: until then the doc under-describes the code (no test checks it); 10b UI may not map the reason to a message.
   - Độ tin cậy: cao.
2. Should 10b show the cap as a typed message (e.g. "file has more than 20000 cues") instead of a generic error?
   - Khuyến nghị: yes, map `details.reason` `srt-too-many-cues` / `srt-too-large` to Vietnamese messages in 10b.
   - Hệ quả nếu chọn sai: the user sees a generic failure for a refused big file and cannot tell why.
   - Độ tin cậy: trung bình-cao.

## Fix round 1 (owner approved 2026-11-27)

Status: completed. No tie behaviour was wrong, so no STOP. Nothing outside OWNED changed; no contract or schema change.

### Changes
- M1: `MAX_SRT_WARNINGS = 200` exported from `src/shared/srt/srt.ts`; only the first 200 warnings are kept, silent truncation (option A). Cues are not affected.
- L1: `readCapped` in `src/main/subtitle/subtitle-service.ts` opens with `O_RDONLY|O_NOFOLLOW|O_NONBLOCK`; the fstat `isFile` check is kept. A FIFO is refused as `not-a-file` without blocking.
- L6: the `as Candidate` cast in `src/shared/text-overlay/overlay-spans.ts` is replaced by a narrowing `for` loop.
- New tests (all under 200 lines; largest touched file is srt.test.ts, 184):
  - `tests/unit/shared/srt/srt-warnings-cap.test.ts` (1000 junk blocks plus 1 cue gives ok, 200 warnings; exactly 200; literal pin)
  - `tests/unit/main/subtitle/subtitle-service-s03.test.ts` (dir named x.srt, symlink to ungranted file, `..` path, FIFO without hang, junk-heavy file)
  - `tests/unit/main/export/export-raster-check-limits.test.ts` (8 MiB and 256 MiB boundaries, width 1921, IHDR length and type)
  - `tests/unit/shared/text-overlay/overlay-spans-ties.test.ts` (1_149_999 / 1_150_000 / 1_150_001 us on cue start, text start, text end, cue end)
  - C6 pin added to `tests/unit/main/subtitle/subtitle-service-limits.test.ts`: `MAX_SRT_BYTES` is 10 MiB and `MAX_SRT_CUES` is 20000.

### RED to GREEN
- RED `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/6c661fcb-553b-43b3-8a57-7474f4d37557/scratchpad/p10a/fix2-red.txt` rc=1: 3 failed (warnings cap x2, FIFO hang 'hung' after 2016 ms). The other new tests passed on the old code because they pin behaviour that already held; the mutants below prove they bite.
- GREEN `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/6c661fcb-553b-43b3-8a57-7474f4d37557/scratchpad/p10a/fix2-green.txt` rc=0 (targeted, 32 files, 262 passed).

### Full verification (files in /private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/6c661fcb-553b-43b3-8a57-7474f4d37557/scratchpad/p10a, each ends with rc=)
- typecheck `fix2-typecheck.txt` rc=0
- lint `fix2-lint.txt` rc=0
- unit `fix2-unit.txt` rc=0, 160 files, 1342 passed
- integration `fix2-integration.txt` rc=0, 24 files, 150 passed, 1 skipped (BETO_LONG)
- e2e export `fix2-e2e-export.txt` rc=0, 5 passed
- golden x1 `fix2-golden.txt` rc=0, 3 passed
- gate:release `fix2-gate-release.txt` rc=0 (run last)

### Mutants (scratch copy only; `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/6c661fcb-553b-43b3-8a57-7474f4d37557/scratchpad/p10a/fix2-mutants.txt`): 16 of 16 red
R1 (>= per picture), R3 (>= total), R8 (width check removed), R9 (IHDR length), R10 (IHDR type), E3/P14 (cue start -1/+1 us), E4/P15 (text start -1/+1 us), P13/E5 (text end -1/+1 us), C6 (11 MiB), C15 (isFile check removed), W1 (warnings cap removed), W2 (cap off by one), L1 (O_NONBLOCK removed: FIFO test fails).

### Note for docs-manager
`subtitle:importSrt` can now return `ok` with at most 200 warnings (rest dropped silently). Refusal reasons in play: `not-granted`, `not-a-file`, `srt-too-large` (over 10 MiB), `srt-too-many-cues` (over 20000 valid cues), plus `SRT_PARSE_ERROR` / `SRT_ENCODING_UNSUPPORTED` for content. A symlink as the final path component is refused by the O_NOFOLLOW open.

### Unresolved questions
- Warnings are truncated with no marker. Khuyến nghị: keep as is (owner option A); add a "truncated" flag only if the UI needs it. Hệ quả nếu chọn sai: a user with a badly damaged file sees 200 warnings and may think there are no more. Độ tin cậy: cao.
- O_NOFOLLOW and O_NONBLOCK are POSIX flags; behaviour on Windows is untested here (macOS only). Khuyến nghị: check when a Windows build is planned. Hệ quả nếu chọn sai: on Windows the flags may be ignored, so the FIFO case becomes moot but the symlink refusal may differ. Độ tin cậy: trung bình.
- M3 (flaky recent-round3 test), L4 and L5 are left in T-059 backlog as instructed.
