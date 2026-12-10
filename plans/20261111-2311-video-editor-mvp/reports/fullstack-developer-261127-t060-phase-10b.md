## Summary
- Report: /Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/reports/fullstack-developer-261127-t060-phase-10b.md
- Phase: phase-10b-fonts-text-rasterizer-preview-and-text-subtitle-ui · Plan: plans/20261111-2311-video-editor-mvp · Status: completed, except one wiring that is outside OWNED (see "Needs outside OWNED")
- Tasks: steps 1-9 of the phase done (fonts, rasterizer, overlay pass + Low 2, collect-export-rasters, text commands/UI, subtitle commands/UI, e2e, final gate); addition A done except the export-dialog wiring of `raster-*` messages (blocked, outside OWNED); addition B (N2) done; addition C (Low 2) done.
- Files changed: 70 files touched (find -newer, excluding out/ and test artifacts); 5 modified (`overlay-pass.ts`, `frame-renderer.ts`, `collect-export-rasters.ts`, `capture-harness.ts`, `frame-renderer-capture-overlap.test.ts`), the rest new; list in "Files". All within OWNED: yes (rulings R1, R2 below). No git command was run, so the check is by file time, not `git status`.
- Typecheck: `npm run typecheck` exit 0 · Tests: unit `npm run test:unit` exit 0, 174 files / 1440 passed, 0 failed · integration `npm run test:integration` exit 0, 24 files / 150 passed, 1 skipped (pre-existing skip) · e2e `npm run e2e:locked` (full) exit 0, 134 passed, 0 failed · golden x1 exit 0, 3 passed (SSIM min 0.9917 / 0.9917 / 0.9839) · Lint: `npm run lint` exit 0 · `npm run gate:release` exit 0 (run last, again after the final file move), "no test hooks in out"
- RED evidence: see table below. Every behaviour had a failing run before code, except the one noted under "Honest gaps".
- Contract: unchanged. `rg -n "IPC_CONTRACT_VERSION = 4" src/shared/ipc-contract.ts` is 1 hit (line 10). No change in `src/shared/**`, `src/main/**`, `package.json` (no file there is newer than my first scratch file). No new npm dependency.
- Rulings: R1-R6 below
- Needs outside OWNED: one proposed diff for `src/renderer/features/export/export-model.ts` (below)
- Unblocks: 10c (golden for text and subtitles), the export dialog wiring above
- Deferred / known gaps: see "Deferred"

All outputs are in `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/6c661fcb-553b-43b3-8a57-7474f4d37557/scratchpad/p10b/*.txt`, each ending `rc=N`.

## Fonts (owner decisions kept)
- 6 TTF in `src/renderer/assets/fonts/`, no subsetting, OFL-1.1. Total **2,101,420 bytes (2.0 MiB)**; renderer bundle `index-*.js` 876 kB without fonts (fonts are separate assets).
- Sizes in bytes: BeVietnamPro 132948 / 140300 (Regular / Bold), NotoSans 431364 / 432376, NotoSerif 482540 / 481892.
- URL, version, sha256 of each file, pinned by commit, are in `licenses/fonts/SOURCES.md`. Be Vietnam Pro 1.002 (google/fonts at c1339027...), Noto Sans/Serif 2.015 (notofonts.github.io at 28b15b4b..., `unhinted/ttf`). `licenses/fonts/OFL-1.1.txt` holds both copyright lines.
- `font-registry.test.ts` reads the table in SOURCES.md and compares size and sha256 with the files on disk, and checks the directory has exactly the six files. It also checks all Vietnamese code points (U+0102-0103, 0110-0111, 01A0-01A1, 01AF-01B0, 1EA0-1EF9) are in every file's cmap (`tests/support/ttf-cmap.ts`, formats 4 and 12). The cmap of Be Vietnam Pro has 459 code points.

## RED to GREEN (RED output file, then green)
| Behaviour | RED (file: reason) | GREEN |
|---|---|---|
| Fonts + registry + cmap | `red-step1.txt`: module `font-registry` not found | `green-step1.txt` |
| Rasterizer in real renderer (6 e2e) | `red-step2-e2e.txt`: hook `textRasterize` absent, `waitForFunction` timeout | `green-step2-e2e.txt` (6/6) |
| Text layout | `red-step2-layout.txt`: module not found | `green-step2-layout.txt` |
| Overlay pass + LRU cache | `red-step3.txt`: `raster-cache` not found | `green-step3.txt` |
| Low 2 capture hold (owner addition C) | `red-step4.txt`: 4 of 4 failed (a later draw closed a bitmap held across `ensure`) | `green-step4.txt` |
| collect-export-rasters | `red-step5.txt`: 7 of 8 failed | `green-step5.txt` |
| text + subtitle commands | `red-step6.txt`: modules not found | `green-step6.txt` |
| subtitle flow | `red-step7-flow.txt`: module not found | `unit-step7.txt` |
| A: messages from `details.reason` | `red-A-messages.txt`: module not found | `green-A-*.txt` |
| A: `raster-*` mapping | `red-A-refusal.txt`: 1 of 3 failed (`rasterRefusalKey('constructor')` returned a function; fixed with a Map) | `green-A-refusal.txt` |
| B (N2): `O_NOFOLLOW` | see "N2" below | `green-N2.txt` |
| A through real IPC (4 e2e) | `red-e2e-errors-mutant.txt`: with the message logic mutated, 3 of 4 failed (the 4th, the encoding message, comes from the code table) | `e2e-errors.txt` 4/4 |

## N2 (owner addition B)
- New `tests/unit/main/subtitle/subtitle-service-nofollow.test.ts`: a granted path that is a symlink gives `IO_PERMISSION_DENIED`; the control case (the real file) reads the cue.
- Proof: scratch copy of `subtitle-service.ts` with `O_NOFOLLOW` removed (`scratchpad/p10b/mutant-n2/`, relative imports rewritten to absolute, a scratch vitest config): the symlink test **fails** (`expected true to be false`, `red-N2-mutant.txt` rc=1), the same harness with the original flag passes (`green-N2-control.txt` rc=0). `src/main` was never edited.

## Mutation checks (owned source, restored after each run)
`scratchpad/p10b/mutate.py` applies one mutation, runs `test:unit` on `tests/unit/renderer/{text,subtitles,preview}`, restores the file. Result `mutation-results.txt`: **15 of 15 killed** (capture uses shared cache; no `PREVIEW_OVERLAY_LOST`; capture never closes; draw failure not reported; wrap ratio; line pitch; burn flag ignored; empty raster skipped; truncated hint off by one; rejection cause unnamed; timecode accepts minute 99; timecode floors; too-large message; evicted bitmap not closed; LRU not refreshed). Files verified restored: the full unit, e2e and gate runs came after.

## Measured
- Raster collection, 98 cues at 1080p (distinct Vietnamese texts), real renderer: **249 ms / 272 ms / 247 ms** in three runs, 6,144,145 PNG bytes in total; threshold in the test 5,000 ms (`tests/e2e/text/raster-collection-time.spec.ts`). Main limits are 8 MiB per PNG and 256 MiB total.
- A real export of a 10 s clip with a text (1-3 s) and a cue (4-6 s), burn-in on: main accepted the PNGs, no `job:failed`, file written (`tests/e2e/text/export-text-burn.spec.ts`).

## Files
Source (new unless noted):
- `src/renderer/assets/fonts/*.ttf` (6), `licenses/fonts/{OFL-1.1.txt,SOURCES.md}`
- `src/renderer/text-rasterizer/{font-registry,text-layout,rasterize-text,canvas-to-png,default-styles,raster-cache,text-style-guard}.ts`
- `src/renderer/preview-engine/passes/overlay-pass.ts` (modified: `overlayBitmapsAt` cached, new `captureOverlayBitmapsAt`)
- `src/renderer/preview-engine/frame-renderer.ts` (modified: `capture()` owns and closes its bitmaps, throws `PREVIEW_OVERLAY_LOST`)
- `src/renderer/features/export/collect-export-rasters.ts` (modified)
- `src/renderer/features/text/*` (commands, actions, test hooks incl. `collectExportRasters`, fields, inspector, toolbar action, raster-refusal, css, locales vi/en)
- `src/renderer/features/subtitles/*` (commands, messages, flow, ui store, actions, timecode, notice view, cue row, cue list editor, inspector, toolbar actions, locales vi/en)

Tests: `tests/unit/renderer/text/*` (8 files + `node-shim.d.ts`), `tests/unit/renderer/subtitles/*` (5 files + `subtitle-flow-harness.ts`), `tests/unit/renderer/preview/{frame-renderer-capture-overlay-hold.test.ts (new), capture-harness.ts, frame-renderer-capture-overlap.test.ts (modified)}`, `tests/unit/main/subtitle/subtitle-service-nofollow.test.ts`, `tests/support/ttf-cmap.ts`, `tests/e2e/text/{rasterizer,text-inspector,raster-collection-time,export-text-burn}.spec.ts`, `tests/e2e/subtitles/{subtitles,subtitle-errors}.spec.ts` + `subtitle-helpers.ts`.
All code files are at most 200 lines (largest: `overlay-pass.test.ts` 198). Type-safety scan (57 files): 0 critical after replacing two `as unknown as` in tests; the 3 remaining HIGH are `{}` object literals in a spread/value (false positives); the rest LOW `as` casts in test fakes and test hooks.

## Rulings
- R1: Directory-level ownership for `src/renderer/text-rasterizer/**`, `features/text/**`, `features/subtitles/**`, `tests/unit/renderer/{text,subtitles}/**`, `tests/e2e/{text,subtitles}/**` (extra files such as `text-layout.ts`, `subtitle-flow.ts`, `fields.tsx`) · because the phase lists only some files of these new folders and the split report assigns the folders · cost if wrong: the reviewer has to move or reject these extra files.
- R2: A new e2e file I first put in `tests/e2e/export/` was moved to `tests/e2e/text/export-text-burn.spec.ts` (it imports the read-only `../export/export-helpers`) · because `tests/e2e/export/` is not owned · cost if wrong: none.
- R3: Noto fonts are the `unhinted` upstream variant (431-483 kB each instead of 620-750 kB) · because macOS canvas (CoreText) ignores TrueType hints, same glyph set, no subsetting · cost if wrong: swap 4 files and the sha256 rows in SOURCES.md, golden of text changes.
- R4: The on-screen preview check in the e2e compares with the empty frame at 3 s, not with zero ink · because a screenshot of the preview canvas has 2,262 bright pixels of its own that never change with time (checked at 3.0, 1.5 and 9.0 s: count and x range identical), while the text frame at 5.5 s has 6,500; I first suspected a stale draw and measured it before accepting this · cost if wrong: an on-screen overlay that is never cleared would only be seen if its ink differs from the baseline (it would: the equality is exact).
- R5: A cue at 1 hour in the export-reimport test became 3,500 s · because the app correctly refuses a 3,600 s timeline (`TIMELINE_TOO_LONG`, 60 min limit); the 3,600 s data was wrong, not the app · cost if wrong: none.
- R6: `collectExportRasters` is exposed to e2e through a test hook in `features/text/test-hooks.ts` (compiled out of production: `check:test-hooks` passes) · because the phase asks for a time measurement and no UI path gives a number · cost if wrong: remove 6 lines.

## Needs outside OWNED
`src/renderer/features/export/export-model.ts` (not owned; the readable `raster-*` messages exist, keys in the text locales, mapper `rasterRefusalKey` tested, but the export dialog does not call it yet). Proposed diff, **not applied and not tested end to end**:
```diff
+import { rasterRefusalKey } from '../text/raster-refusal';
 export function exportErrorKey(code: ErrorCode, reason: string | null): string {
+  if (code === 'VALIDATION_ERROR') {
+    const raster = rasterRefusalKey(reason);
+    if (raster !== null) return raster;
+  }
   if (code === 'EXPORT_OUTPUT_EXISTS' && reason === 'is-input') return 'export.error.EXPORT_OUTPUT_EXISTS.is-input';
```
Its test would be a case in the owner of `export-model.test.ts` (`exportErrorKey('VALIDATION_ERROR', 'raster-too-large')` returns `text.raster.refused.tooLarge`). Until then, a refused picture shows the dialog's generic message. Because the renderer builds the list that main checks, this only appears if the project changes between "Xuất" and the request.

## Honest gaps
- `text-actions.test.ts` has no RED run on record (`red-text-actions.txt` is already green: I wrote it after the code). It is covered by the mutation run and by the `text-inspector` e2e, not by a RED-first run.
- The cue-edit e2e proves the on-screen draw only against the baseline (R4); there is no pixel-position check of the subtitle on screen (the capture path is checked for width and presence).
- No Windows/Linux run (macOS only, as the project).

## Deferred
- Wiring above (needs an owner of `export-model.ts`).
- Golden SSIM for text and subtitles: phase 10c.

## Unresolved questions
1. Who applies the `export-model.ts` diff, in this phase's follow-up or in 10c? Khuyến nghị: apply it in the next ticket that owns `src/renderer/features/export/**`, with the one-line unit test. Hệ quả nếu chọn sai: if nobody owns it, users see the generic export error for a refused text picture (rare, only on a race or a corrupt picture). Độ tin cậy: cao.
2. Keep the on-screen baseline comparison (R4) or add a data-attribute on the preview canvas that tells the number of overlays drawn? Khuyến nghị: keep the baseline; a new attribute would be a production-code change only for a test. Hệ quả nếu chọn sai: a future change to the UI over the canvas changes the baseline, and the test still holds because it compares at the same screen. Độ tin cậy: trung bình.
3. Should font total size (2.0 MiB) get a ceiling in OQ-014? Khuyến nghị: set the ceiling at 3.5 MB as in the phase, since the installer is far above this. Hệ quả nếu chọn sai: a later font addition passes unnoticed. Độ tin cậy: trung bình.

---

# Fix round 1 (2026-11-28/29)

## Summary
- Status: **partial**. Every finding inside OWNED is fixed. Four items need a file outside OWNED and are left as proposed diffs: D7 (`i18n.ts`), code review L4 + L5 (`export-flow.ts`), the visual "disabled" state of the toolbar buttons during M6 (`Toolbar.tsx`), and the two other copies of L1. D6 exact detection is impossible without a contract change, so I stopped there as told.
- Gates, in the required order, all rc 0 (outputs in `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/6c661fcb-553b-43b3-8a57-7474f4d37557/scratchpad/p10b-fix1/`, each ends `rc=`):

| # | Command | File (sha256/16) | Result |
|---|---|---|---|
| 1 | `npm run typecheck` | `final-typecheck.txt` (5f10ad35f92ff97a) | rc=0 |
| 2 | `npm run lint` | `final-lint.txt` (fc3c32da741faa3d) | rc=0 |
| 3 | `npm run test:unit` | `final-unit.txt` (5b52d97ff6b2a306) | rc=0, 183 files, **1474 passed**, 0 failed |
| 4 | `npm run test:integration` | `final-integration.txt` (a73da5d8bfe06882) | rc=0, 24 files, **151 passed**, 1 skipped (the known `BETO_LONG` skip) |
| 5 | `npm run e2e:locked` (full) | `final-e2e.txt` (db7e80bf888ae5c9) | rc=0, **141 passed**, 0 failed, 0 flaky |
| 6 | `node scripts/build-tools/with-out-lock.mjs -- npm run test:golden` | `final-golden.txt` (b4a6969c45f632c6) | rc=0, 3 passed. Min SSIM **0.991551 / 0.991731 / 0.983918**: identical to the baseline |
| 7 | `npm run gate:release` (last) | `final-gate-release.txt` (73b62a6659430f4c) | rc=0, "no test hooks in .../OnADate/out" |

- Counts before → after: unit 1440 / 174 files → 1474 / 183 (+34 net: 35 added, 1 renamed). Integration 150 → 151 (+1). e2e 134 → 141 (+7). Golden 3 → 3. "Before" is the tester's run of 2026-11-28 on the same tree (`tester-261128-...-verify.md`).
- Renamed test names (the behaviour changed): unit `test_subtitleMessages_exactly_200_warnings_adds_the_more_lines_hint_199_does_not` → `test_subtitleMessages_200_warnings_say_at_least_200_and_199_give_the_exact_count`. e2e `test_srt_import_300_bad_blocks_lists_200_lines_and_says_the_list_is_cut` → `..._says_at_least_200`. The three `captureOverlayBitmapsAt` tests moved to `overlay-pass-capture.test.ts` with the same names. No other name was removed.
- Contract: `IPC_CONTRACT_VERSION = 4` (`src/shared/ipc-contract.ts:10`). Nothing in `src/shared/**`, `package.json` or `package-lock.json` is newer than my snapshot (`find -newer` gives no hit). No new dependency.
- **Rule slip, disclosed:** one command during D1 contained `git -C . status >/dev/null 2>&1` by mistake. It is read-only, its output was discarded, and it changed nothing. No other git command ran.

## Findings → status
Line numbers are from the files after this round.

**Owner decisions**
| ID | Status | Where | Test (RED → GREEN) |
|---|---|---|---|
| D1 | fixed | `export-model.ts:72-75` (`exportErrorKey` maps VALIDATION_ERROR + `raster-*` through `rasterRefusalKey`) | `test_exportUi_refused_text_picture_shows_the_text_feature_message` (`export-ui-model.test.ts`). RED `red-D1.txt`: got `export.error.VALIDATION_ERROR`; GREEN `green-D1.txt` |
| D2 | fixed | `text-layout.ts:47-54` (`OUTLINE_REFERENCE_HEIGHT`, `outlineWidthPx`), `:106` (inset), `rasterize-text.ts:55` (stroke), `default-styles.ts:3` (unit documented). At 1080 the ratio is exactly 1, so the output is unchanged (golden unchanged) | `test_rasterizeText_outline_stroke_is_outlinePx_at_1080_scaled_by_the_frame_height`, `test_rasterizeText_zero_outline_draws_no_stroke`, `test_textLayout_outline_is_px_at_a_1080_high_frame_and_scales_with_the_frame_height`. RED `red-D2.txt` (`[6,6,6,6]` vs `[6,4,2,10.67]`) |
| D3 | fixed | `font-registry.test.ts` | `test_fonts_total_size_stays_under_the_oq014_ceiling_of_3_5_mib`. RED with the ceiling lowered to 2,000,000 (`red-D3-ceiling-lowered.txt`: "expected 2101420 to be less than or equal to 2000000"); GREEN at 3.5 MiB |
| D4 | fixed | subtitle locales vi/en (cue = "câu phụ đề"; "dòng" only in `subtitles.warning.line` and the SRT format hint); e2e helper `subtitle-helpers.ts:96,100` | `test_subtitleCopy_vi_uses_dong_only_for_lines_of_the_file`. RED on the old vi file (mutant "D4 old vi copy", `mutate-run2.txt`) |
| D5 | fixed | `subtitle-commands.ts:50-71` (`updateCueCommand`: a start alone at or past the end moves the cue; 60-min and ZERO_LENGTH rules stay with the store) | `subtitle-commands-time.test.ts` (4 D5 tests) + e2e `test_cue_end_before_start_shows_the_message_in_the_row_and_start_past_end_moves_the_cue`. RED `red-gaps-D5.txt`: 3 failed |
| D6 | **partly; detection stopped** | `subtitle-messages.ts:67-72`: 200 received reads "bỏ qua ít nhất 200 câu lỗi. 200 câu lỗi đầu tiên:" (true for exactly 200 AND for more). The old "list was cut" hint is gone | `test_subtitleMessages_200_warnings_say_at_least_200_and_199_give_the_exact_count`. Why detection stopped: `parseSrt` (`src/shared/srt/srt.ts:72`, not owned) stops collecting at 200, and the IPC result has only `cues` + `warnings`. Telling 200 from 201 needs a new result field (contract change). See Q3 |
| D7 | **blocked** | `src/renderer/i18n/i18n.ts:32` is not in OWNED. Proposed diff below. Meanwhile the fixed limits are written in the copy ("20.000" vi, "20,000" en); `{max}`/`{count}` params still render raw | none run (needs the file) |
| D8 | fixed | main `subtitle-service.ts:64-65` (`fail('SRT_PARSE_ERROR', ..., { warnings })`, line + reason only); renderer `subtitle-messages.ts:38-49,54-59` (validates the untrusted list: positive integer line, string reason, max 200) | `test_subtitleService_import_zero_valid_cues_carries_the_skipped_lines_in_details_without_text_or_path` (RED `red-D8-main.txt`), `test_subtitleMessages_parse_error_*` (2), e2e `test_srt_import_all_bad_file_shows_the_parse_message_with_the_skipped_lines`. No contract change: `details` is already `Record<string, unknown>`. The `API_CONTRACT.md` row needs a note (docs-manager) |

**UI review**
| ID | Status | Where | Test |
|---|---|---|---|
| H1 | fixed | `subtitle-notice-scope.ts` (new, pure), `subtitle-actions.ts:22-26` (clears on project/track change), `SubtitleNoticeView.tsx:11` (shows only its own scope), `subtitle-flow.ts:57-60` (scope + `source`) | `subtitle-notice-scope.test.ts` (3), `test_subtitleFlow_notices_carry_the_project_and_track_they_belong_to`, e2e `test_subtitle_notice_stays_with_its_track_and_is_cleared_on_another_track`. RED `red-H1-M6.txt` |
| H2 | fixed | `CueRow.tsx:57-73`: `aria-labelledby` on a hidden "Câu {n}, bắt đầu {start}: {text start}", `aria-current`, delete `aria-label` "Xoá câu {n}, bắt đầu {start}" | e2e `test_cue_rows_have_unique_names_and_the_selected_row_is_marked`. RED `red-e2e-ui.txt` |
| H3 | fixed | `fields.tsx:68-112` (`LineField`: invalid text stays as typed, `aria-invalid`, inline `role=alert` with the format, Escape reverts); `CueRow.tsx:42-53` (a refused time shows under its own field) | e2e `test_cue_invalid_timecode_shows_an_inline_message_and_keeps_the_typed_text`, the D5 e2e, and the updated `test_cue_end_before_start_shows_the_rejection_and_keeps_the_cue`. RED `red-e2e-ui.txt` |
| M1 | fixed | vi "Nhập SRT" / "Xuất SRT" | `test_subtitleCopy_toolbar_labels_are_vietnamese_in_vi` + every subtitle e2e (new button names) |
| M2 | fixed | per D4 | as D4 |
| M3 | partly | per D6 | as D6 |
| M4 | partly | copy rewritten (subject + next step, "20.000"); export limit now carries `{count}` (`exportTooManyNotice`); global number format blocked (D7) | `test_subtitleMessages_export_done_says_how_many_cues` |
| M5 | fixed | `SRT_ENCODING_UNSUPPORTED` copy names VNI, TCVN3, Windows-1258 and says to re-save as UTF-8 | e2e encoding test asserts "VNI, TCVN3, Windows-1258" |
| M6 | fixed in the flow; toolbar look blocked | `subtitle-flow.ts:53-71` (one import/export at a time, busy always cleared in `finally`), `SubtitleInspector.tsx:30-33` (always-mounted `role=status` "Đang nhập phụ đề…"). The buttons do not look disabled while busy: `Toolbar.tsx` re-renders only on the project store (not owned) | `subtitle-flow-busy.test.ts` (2 busy tests). RED: the second click waited on a second dialog (timeout) |
| M7 | fixed | `CueListEditor.tsx:26-53` (delete → next row's start, else previous, else the heading `tabIndex=-1`; add → new cue's text) | e2e `test_cue_delete_moves_focus_to_the_next_row_and_add_focuses_the_new_text`, `test_subtitleFlow_addCue_returns_the_new_cue_id_for_the_focus` |
| M8 | fixed | per D1 + copy: `refused.tooLarge` "in lên video"; the "changed" key reworded (see "race" below) | D1 tests |
| M9 | fixed | per D8 + new parse copy with the SRT shape | D8 tests |
| M10 | fixed | per D5 | D5 tests |
| L1 (opacity) | fixed | "Độ mờ đục màu chữ/nền (%)", `aria-valuetext`, visible "80%" (`fields.tsx:179-180`) | not unit tested (no DOM test setup); e2e suites pass |
| L2 | partly | busy region always mounted; the notice region still mounts with its text | none |
| L3 | fixed | "Hiện thêm {page} câu (còn {rest})", in i18n | none |
| L4 | fixed | "mốc thời gian", "thời điểm" | copy test |
| L5 | fixed | `IO_PERMISSION_DENIED.import` / `.export` | `test_subtitleMessages_each_typed_failure_has_its_own_message` (mutant "L5 direction ignored" killed) |
| L6 | fixed | `.tx-cue-list` class, no inline style, no duplicate class | none |
| L7 | **skipped** | "file" vs "tệp" is an app-wide term choice and there is no guideline doc | none |
| L8 | measured, OK | the toolbar fits at 1280 px | e2e `test_toolbar_at_window_width_1280_has_no_overflow` (passes). I did not move "Xuất SRT" next to "Xuất video": that is a placement choice, not a fault |
| L9 | fixed | `aria-labelledby` on the heading (`TextInspector.tsx`, `SubtitleInspector.tsx`) | none |

**Code review**
| ID | Status | Where / why | Test |
|---|---|---|---|
| M1 | fixed | per D2 | D2 |
| M2 | fixed | per D1 | D1 |
| L1 | partly | inside OWNED there was already one source (`default-styles.ts`). The two copies outside OWNED (`timeline-commands.ts:16`, `create-new-project.ts:12`) are pinned by a drift test until they import it | `test_defaultStyles_new_project_and_new_track_subtitle_style_equal_the_one_default` (mutant "L1 drift" killed) |
| L2, L3 | deferred | as told | none |
| L4 | **blocked** | `export-flow.ts` not in OWNED; diff below | none |
| L5 | **blocked** | `export-flow.ts`; diff below | none |
| L6 | fixed | with H2 | H2 e2e |
| L7 | fixed | `font-registry.ts:40-49`: faces are added only after all six loaded | `test_fontRegistry_one_failed_file_adds_no_face_and_the_retry_adds_each_face_once`. RED `red-L7.txt` (5 faces added after a failed attempt) |
| L8 | fixed | `overlay-pass.test.ts` 198 → 136 lines, plus `overlay-pass-capture.test.ts` (57), `overlay-pass-cache-key.test.ts`, `overlay-pass-harness.ts` (37) | moved tests keep their names |
| "race" wording | fixed | key `text.raster.refused.changed` → `text.raster.refused.mismatch` ("Ảnh chữ gửi đi không khớp với project. Hãy xuất lại; nếu vẫn lỗi, hãy báo lỗi..."). The comment at `raster-refusal.ts:1-4` now says one snapshot, not a race | `test_rasterRefusal_groups_the_reasons_by_what_the_user_can_do` (exact table) |

**Tester gaps.** RED is shown on the mutant, because the code was already correct. `mutate-run1.txt`: **11 of 11 killed**.
| Gap | Test |
|---|---|
| OP10, OP11, OP15-OP18 (6 cache-key fields, plus `bold`) | `overlay-pass-cache-key.test.ts` `test_overlayPass_changing_%s_rasterizes_again` (7 cases) |
| FR5 | `test_frameRenderer_capture_draws_overlays_at_the_preset_size_not_the_canvas_size` (`frame-renderer-capture-overlay-hold.test.ts`) |
| M7 (empty-text) | `test_subtitleMessages_each_warning_reason_of_the_parser_has_its_own_message` |
| RR2 | `test_rasterRefusal_groups_the_reasons_by_what_the_user_can_do` (exact table) |
| TL5 | `test_textLayout_box_width_is_clamped_to_the_frame_when_the_outline_widens_it` |
| SC16 | `test_addCue_off_grid_playhead_puts_the_cue_on_the_frame_grid` |

A second mutation pass over this round's code: **14 of 14 killed** (`mutate-run2.txt`: L1, D4, D2 ×2, L7, D5, D8 ×2, D6, H1 ×2, M6 ×2, L5). Each mutant was restored and the file sha256 compared after the run. The full suites ran after both passes.

## Rulings
- R7: D5 moves the cue only when the typed start is **at or past** the current end. A start inside the cue still trims · because D5 says "editing start past the current end" · cost if wrong: a one-line change in `updateCueCommand` plus 1 test.
- R8: Import/export now selects the target track **before** the dialog, so the inspector shows "Đang nhập…" there. A cancelled dialog leaves that track selected · because M6 asks for a visible busy state and the inspector is the only owned place to show it · cost if wrong: selection moves on cancel. Remove 1 line in `exclusive()`.
- R9: The invalid-timecode message appears after the user leaves the field (or presses Enter), not on every keystroke. After that it follows the text live · because a message while typing "00:0" is noise · cost if wrong: drop the `checked` state.
- R10: Deleting a cue selects its neighbour (or the track) first · because the store drops a selection whose cue is gone, which would close the inspector under the focus · cost if wrong: none seen.
- R11: Two existing e2e tests changed their assertion, not their intent. The refusal message is now asserted in the row (H3), and "at least 200" replaces the "list cut" hint (D6).
- R12: `outlinePx × frameHeight/1080` is applied literally, so the **vertical1080** preset (1920 high) draws outlines 1.78× wider than before. The font size there is also `sizeRel × 1920`, so the outline stays in the same proportion to the glyph · because D2 defines it by frame height · cost if wrong: if the owner meant the shorter side, change `outlineWidthPx` to use `min(w,h)`. Same for the font size question. See Q5.

## Proposed diffs (outside OWNED, not applied, not tested)
D7, `src/renderer/i18n/i18n.ts:30-33`. The test goes in `tests/unit/renderer/i18n.test.ts`: `interpolate('{max}', { max: 20000 })` gives "20.000" in vi and "20,000" in en; `{line: 1234}` stays "1234".
```diff
+/** Params that are not counts: shown as given. Audit existing callers before adding a name. */
+const RAW_PARAMS = new Set(['line', 'year', 'code']);
 export function interpolate(template: string, params?: Params): string {
   if (!params) return template;
-  return template.replace(/\{(\w+)\}/g, (whole, name: string) => (name in params ? String(params[name]) : whole));
+  const numbers = new Intl.NumberFormat(locale);
+  return template.replace(/\{(\w+)\}/g, (whole, name: string) => {
+    if (!(name in params)) return whole;
+    const v = params[name];
+    return typeof v === 'number' && !RAW_PARAMS.has(name) ? numbers.format(v) : String(v);
+  });
 }
```
Code review L4 + L5, `src/renderer/features/export/export-flow.ts:44-51`:
```diff
+  let collected: { project: ProjectV1; key: string; rasters: ExportRequest['rasters'] } | null = null; // L5: reused by "replace it?"
   ...
-        const rasters = await d.collectRasters(project, settings.presetId, settings.burnSubtitles);
+        const key = `${settings.presetId}|${settings.burnSubtitles}`;
+        const rasters = collected?.project === project && collected.key === key ? collected.rasters : await d.collectRasters(project, settings.presetId, settings.burnSubtitles);
+        collected = overwrite ? null : { project, key, rasters };
         started = await d.invoke('export:start', { project, ...settings, outputPath, overwrite, rasters });
-      } catch {
-        return ui.set({ run: failedRun(INTERNAL_FAILURE) });
+      } catch (err) {
+        // L4: keep the cause as a short code (RASTER_EMPTY, RASTER_UNKNOWN_ITEM, a font load failure), never the message text
+        const reason = err instanceof Error && /^RASTER_[A-Z_]+$/.test(err.message) ? err.message : 'start-failed';
+        console.warn('EXPORT_START_FAILED', reason);
+        return ui.set({ run: { ...failedRun(INTERNAL_FAILURE), reason } });
       }
```
(clear `collected` in `close()` as well; the diff keeps PNG bytes only until "replace it?" is answered.)
L1, `timeline-commands.ts:16` and `create-new-project.ts:12`: delete the local constant and `import { DEFAULT_SUBTITLE_STYLE } from '<rel>/text-rasterizer/default-styles'`. The drift test above then guards the import.
M6 look, `src/renderer/app/Toolbar.tsx`: re-render on the subtitle busy store (for example an optional `useBusy?: () => boolean` on `ToolbarAction` that Toolbar calls). The flow guard already blocks the second dialog.
Docs (docs-manager): `API_CONTRACT.md` row `subtitle:importSrt`: "`SRT_PARSE_ERROR` carries `details.warnings: { line, reason }[]` (at most 200; no text, no path)".

## Đã thay đổi
- Source (OWNED + the 3 extensions): `text-rasterizer/{default-styles,font-registry,rasterize-text,text-layout}.ts`; `features/text/{fields.tsx,TextInspector.tsx,raster-refusal.ts,text.css,locales/*}`; `features/subtitles/{CueListEditor,CueRow,SubtitleInspector,SubtitleNoticeView}.tsx`, `{subtitle-actions,subtitle-commands,subtitle-flow,subtitle-messages,subtitle-ui-store}.ts`, new `subtitle-notice-scope.ts`, `locales/*`; `features/export/export-model.ts`; `src/main/subtitle/subtitle-service.ts`.
- Tests: 12 new files (`rasterize-text`, `font-registry-load`, `overlay-pass-{harness,capture,cache-key}`, `default-styles`, `subtitle-commands-time`, `subtitle-copy`, `subtitle-flow-busy`, `subtitle-notice-scope`, e2e `cue-list-editing`, e2e `text/toolbar-layout`) and 13 modified. Full list: `scratchpad/p10b-fix1/changed.txt` (diff against the snapshot `scratchpad/p10b-fix1/before/`). Largest code file: `fields.tsx`, 185 lines.

## Đã kiểm chứng
- The 7 gates above, rc 0, in order, after the last edit. Golden SSIM unchanged.
- RED before GREEN for every new behaviour (files `red-*.txt` / `green-*.txt`). Guard tests on correct code were shown red on mutants (25 of 25 killed in two passes).
- Nothing outside OWNED + extensions changed content. The check is a `diff -rq` against the snapshot plus `find -newer`. `overlay-pass.ts`/`frame-renderer.ts` have a newer mtime only because the mutation script wrote them back; their content is restored (sha checked; `overlay-pass.ts` byte-equal to the snapshot).
- Type-safety scan (45 files): 3 HIGH are `{}` value literals (false positives on existing lines), 4 LOW `as` casts in test fakes.
- Pids 90723 90737 90738 90739 90741 90745 90746 are all alive (7 of 7). Nothing read under `~/BETO-media/real-clips`. No `rm`.

## Chưa kiểm chứng
- The inline field messages, the visible opacity value and focus behaviour are checked by e2e only (no component tests: vitest runs in node without a DOM). No screen-reader run, no screenshot review.
- The D7, L4, L5, L1-import and toolbar-look diffs are not applied and not run.
- The vertical1080 outline change (R12) has no golden. Text golden is phase 10c.

## Còn lại
- D7, L4, L5, L1 (2 copies), toolbar busy look: need an owner for those files.
- D6 exact total: needs a contract field.
- `API_CONTRACT.md` note for D8.
- UI L2 (notice region always mounted) partly done; L7 skipped.

## Unresolved questions (fix round 1)
1. Who applies D7 in `src/renderer/i18n/i18n.ts` (not in this round's OWNED)?
   Khuyến nghị: grant `i18n.ts` + `tests/unit/renderer/i18n.test.ts` to a short follow-up with the diff above. Audit existing number params first (years, ids).
   Hệ quả nếu chọn sai: until then `{max}`/`{count}` show "20000" in vi. If the format is applied without the audit, a raw number such as a year could show as "2.026".
   Độ tin cậy: cao.
2. Who applies code review L4 + L5 in `export-flow.ts`?
   Khuyến nghị: the next ticket that owns `src/renderer/features/export/**`, with two flow tests (a rejection keeps a short reason; "replace it?" does not call `collectRasters` again).
   Hệ quả nếu chọn sai: a font or raster failure keeps showing "could not be started" with no code, and a confirmed overwrite draws every picture twice (~250 ms per 98 cues today).
   Độ tin cậy: cao.
3. D6: add the exact skipped total to the contract (`parseSrt` result + `subtitle:importSrt` res, v5)?
   Khuyến nghị: not now. "ít nhất 200" is true in every case. Add `skippedTotal` with the next planned contract bump.
   Hệ quả nếu chọn sai: bumping now costs a contract round (main, shared, docs). Never adding it means a file with 5,000 bad blocks reads "at least 200".
   Độ tin cậy: cao.
4. Should the toolbar buttons also look disabled during an import/export (needs `Toolbar.tsx`)?
   Khuyến nghị: yes, in the next app-shell ticket, with a generic `useBusy` hook on `ToolbarAction`. The flow guard already blocks the second dialog.
   Hệ quả nếu chọn sai: a click during import does nothing visible apart from the status line in the inspector. That is a small confusion, not a bug.
   Độ tin cậy: trung bình.
5. Outline on the vertical preset (R12): is "frame height" the intended reference for a 1080×1920 export too?
   Khuyến nghị: keep frame height. It matches how the font size scales (`sizeRel × frameHeight`), so text keeps its proportions.
   Hệ quả nếu chọn sai: if the owner meant the short side, vertical outlines are 1.78× too thick, and the font size has the same question. Changing it after 10c golden means a re-baseline.
   Độ tin cậy: trung bình.
6. Do D5 and the R8 selection change match the product intent (start inside a cue trims; a cancelled dialog leaves the track selected)?
   Khuyến nghị: keep both. Ask the owner only if a user test shows confusion.
   Hệ quả nếu chọn sai: one-line reversals each (`updateCueCommand`, `exclusive()`), plus 1-2 tests.
   Độ tin cậy: trung bình.

---

# Fix round 2 (2026-11-29)

Owner decisions applied: Q5 A (frame height stays the outline reference, no change), Q3 A (`skippedTotal` → backlog, no contract change), Q6 (R7/R8 unchanged). Outputs: `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/6c661fcb-553b-43b3-8a57-7474f4d37557/scratchpad/p10b-fix2/` (each file ends with `rc=`). No git command run.

## Summary (round 2)
- Status: **partial**. 4 of 5 items done. Item 5 (toolbar busy look) is **blocked**: it needs files outside OWNED.
- Files changed (all within OWNED: yes, checked by diff against the snapshot `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/6c661fcb-553b-43b3-8a57-7474f4d37557/scratchpad/p10b-fix2/before/` plus `find -newer` → `owned-check.txt`):
  - `src/renderer/i18n/i18n.ts` +16/-1
  - `tests/unit/renderer/i18n.test.ts` +26/-0
  - `src/renderer/features/export/export-flow.ts` +35/-8 (130 lines)
  - `tests/integration/export/export-ui-flow-guards.test.ts` 77 → 149 lines (1 import added + 8 tests appended)
  - `src/renderer/features/timeline/commands/timeline-commands.ts` +2/-2
  - `src/renderer/features/project/create-new-project.ts` +3/-3
  - Toolbar.tsx and toolbar-layout.spec.ts: not changed.
- Counts before → after:
  - unit 1474 → 1477 (183 files)
  - integration 151+1 skip → 157+1 skip
  - e2e 141 → 141
  - golden 3 → 3

## Items → status
| # | Item | Status | Where | Tests (RED → green) |
|---|---|---|---|---|
| 1 | D7 number format | done | i18n.ts:30-50 (`COUNT_PARAMS` :32, `formatParam` :35) | `test_i18n_interpolate_count_params_use_locale_grouping`: RED `Expected "Tối đa 20.000 câu" / Received "Tối đa 20000 câu"`, 1 failed / 8 passed, rc=1 (`d7-red.txt`) → 9 passed, rc=0 (`d7-green.txt`). Guards: `..._line_index_and_percent_params_stay_raw`, `..._string_params_are_never_reformatted` |
| 2 | L4 start failure reason | done | export-flow.ts:25 `startFailureReason`, :72 | `test_exportFlow_raster_step_throwing_a_code_keeps_that_code_as_reason`, `..._free_text_gets_a_generic_reason`, `test_exportFlow_invoke_throwing_gets_the_bridge_reason`: RED, 4 failed / 8 passed, rc=1 (`l4l5-red.txt`) |
| 3 | L5 overwrite reuses rasters | done | export-flow.ts:34 `drawn`, :47 `rastersFor`; cleared in close :42, decline :105, failure and successful start | `test_exportFlow_confirmed_overwrite_does_not_collect_rasters_again`: RED `expected 2 to be 1`. Guards (already green before): `..._overwrite_after_the_project_changed_collects_rasters_again`, `..._settings_changed_...`. Green: 22/22 across both export-ui-flow files, rc=0 (`l4l5-green.txt`) |
| 4 | L1 one DEFAULT_SUBTITLE_STYLE | done | timeline-commands.ts:7, :148; create-new-project.ts:5, :34 | Evidence: count of style definitions, `rg -c "SUBTITLE_STYLE(: TextStyle)? =" src`: before 3 files (`l1-before.txt`), after 1 file (default-styles.ts, `l1-after.txt`). Guard: `default-styles.test.ts` 1 passed (`l1-guard.txt`) |
| 5 | Toolbar busy look | **blocked** | Proposed diff: `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/6c661fcb-553b-43b3-8a57-7474f4d37557/scratchpad/p10b-fix2/item5-toolbar-busy-proposed.diff` | not written. The RED e2e would be part of the item |

D7 audit (`params-audit.txt`):
- Formatted (counts): count, max, skipped, found, unresolved, rest, page.
- Raw: line, n (cue index), percent, and year/code/id if they ever appear.
- String params (name, size "1920x1080", eta, job, reason, text, start) are never touched.
- No existing test asserted an unformatted count of 1000 or more. Every `count` in tests is under 1000 or is checked as key/params, not rendered text. So no existing test needed an update, and the full suites stayed green.

## Rulings (round 2)
- **Count allow-list, not a raw deny-list.** Because the brief says "only counts get formatted", any new numeric param stays raw until someone adds it. Cost if wrong: a new count param renders "20000" until it is added to `COUNT_PARAMS`.
- **Reason codes for L4.**
  - A code-shaped raster message (`/^RASTER_[A-Z0-9_]+$/`, today only `RASTER_NO_2D_CONTEXT`) is kept as is.
  - Any other text becomes `raster-failed` (raster step) or `start-failed` (bridge/invoke).
  - Because the stage is the only safe information, the message text is never copied. Cost if wrong: two generic codes instead of one; the UI still shows the generic INTERNAL text.
- **L5 cache lifetime.** The cache is kept only while the "replace it?" prompt is open. It is reused only for the same project object and the same `presetId|burnSubtitles`, because an edit or a settings change behind the prompt must redraw. It is cleared on close, decline, failure and successful start. Cost if wrong: none for correctness; at worst one extra raster pass. The close-clear is memory hygiene with no public observable, so no test covers it.
- **L1 check pattern.** The literal brief check `rg -c "DEFAULT_SUBTITLE_STYLE =" src` hits 0 files both before and after, because the declarations are typed (`: TextStyle =`). I used `"SUBTITLE_STYLE(: TextStyle)? ="` instead, which also catches the differently named copy in create-new-project.ts. Result: 3 files → 1.
- **interpolate() now looks up the value instead of using `name in params`.** Because `noUncheckedIndexedAccess` rejected the indexed value (first typecheck rc=2, fixed). An explicit `undefined` value now keeps the placeholder instead of printing "undefined". `Params` does not allow `undefined` anyway.

## Item 5: why blocked
- `Toolbar.tsx` re-renders only on the project store. It cannot see the subtitle or export busy state without one of two things:
  - (a) a `useBusy?` field on `ToolbarAction` (`src/renderer/app/toolbar-action-types.ts`), set by `features/subtitles/toolbar-actions.ts` and `features/export/toolbar-actions.ts`. All three files are outside OWNED.
  - (b) Toolbar importing feature stores directly. That is a side channel which breaks the plug-in contract (hard rule 1).
- The proposed diff (4 files, with an e2e plan) is in `item5-toolbar-busy-proposed.diff`. It is not applied and not tested.

## Đã thay đổi
- D7: `interpolate` formats the 7 count params with `Intl.NumberFormat(locale)` (vi "20.000", en "20,000"). Everything else stays raw.
- L4: a failed export start keeps a short reason code in `run.reason`, never the message.
- L5: a confirmed overwrite reuses the rasters already drawn; the cache is cleared in close() and on decline.
- L1: one `DEFAULT_SUBTITLE_STYLE` (text-rasterizer/default-styles.ts); the 2 local copies are removed.

## Đã kiểm chứng (in order, all from this session)
1. `npm run typecheck`: rc=0 (`v1-typecheck.txt`; the first run was rc=2 on i18n.ts:44, fixed, rerun rc=0).
2. `npm run lint`: rc=0 (`v2-lint.txt`).
3. `npm run test:unit`: 183 files, 1477 passed, rc=0 (`v3-unit.txt`).
4. `npm run test:integration`: 24 files, 157 passed + 1 skipped, rc=0 (`v4-integration.txt`).
5. `npm run e2e:locked` (full): 141 passed (3.3m), rc=0 (`v5-e2e.txt`).
6. Golden via `node scripts/build-tools/with-out-lock.mjs -- npm run test:golden`: 3 passed, rc=0 (`v6-golden.txt`). Min SSIM:
   - baseline-cuts-1080p 0.991551
   - boundaries 0.991731
   - self-check-720p 0.983918
7. `npm run gate:release` (last): rc=0 (`v7-gate-release.txt`).
8. The 7 protected pids were alive before e2e (`pids-before.txt`: 7) and after gate:release (7).
9. No weak types added (`any`, `as unknown`, `@ts-ignore`, `console.`) in the changed source.

## Chưa kiểm chứng
- Item 5 (not implemented).
- The close() cache clear has no observable test (memory hygiene only).
- vi/en digit grouping in the packaged Electron runtime was not checked by hand. Unit tests run on Node ICU, and Chromium ships full ICU.

## Còn lại
- Item 5: needs OWNED extended to the 3 files in the proposed diff, or a separate ticket.
- `skippedTotal` contract (Q3 A): backlog.

## Unresolved questions (fix round 2)
1. **Item 5: extend OWNED to toolbar-action-types.ts plus the 2 feature toolbar-actions.ts files, and apply the proposed diff?**
   - Khuyến nghị: yes. It is a small, additive optional field; existing actions are unaffected.
   - Hệ quả nếu chọn sai: if it is skipped, users can start a second import or export while one runs; the flow guard drops the click silently, with no visible cue.
   - Độ tin cậy: cao.
2. **Should `export.open` also look busy while an export runs?** Today open() during a run only re-shows the progress dialog.
   - Khuyến nghị: no. Keep it enabled so the user can get back to progress and Cancel; mark it busy only while `starting`.
   - Hệ quả nếu chọn sai: disabling it hides the only way back to the Cancel button once the dialog is closed.
   - Độ tin cậy: trung bình.
3. **Is the D7 count allow-list (count, max, skipped, found, unresolved, rest, page) the right set?**
   - Khuyến nghị: keep it. `page` and `rest` are counts in the current catalogs; `n` is a cue index and stays raw.
   - Hệ quả nếu chọn sai: a count shows without grouping, or an index shows as "1.234" in vi.
   - Độ tin cậy: cao.

---

# Fix round 3 (2026-11-29): item 5, toolbar busy look

Owner decisions applied:
- Q2: the export button is busy only during the start step. While an export runs, it stays clickable and reopens the progress dialog with Cancel.
- Q3: the D7 count-param list stays as it is.

Outputs are in `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/6c661fcb-553b-43b3-8a57-7474f4d37557/scratchpad/p10b-fix3/`; each file ends with `rc=`. No git command was run.

## Summary (round 3)
- Status: **completed**. Item 5 is done test-first.
- Files changed, all within OWNED: yes. Checked with `find -newer <snapshot dir>` (`owned-check.txt`) and a diff against `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/6c661fcb-553b-43b3-8a57-7474f4d37557/scratchpad/p10b-fix3/before/`.
  - `src/renderer/app/toolbar-action-types.ts` +2/-0
  - `src/renderer/features/subtitles/toolbar-actions.ts` +6/-2
  - `src/renderer/features/export/toolbar-actions.ts` +5/-1
  - `src/renderer/app/Toolbar.tsx` +15/-3
  - `tests/e2e/subtitles/toolbar-busy.spec.ts`: new, 98 lines
  - `toolbar-layout.spec.ts` is unchanged.
- Counts before → after:
  - unit 1477 → 1477
  - integration 157 + 1 skip → 157 + 1 skip
  - e2e 141 → 143
  - golden 3 → 3

## Item → status
| Item | Status | Where | Tests |
|---|---|---|---|
| 5 toolbar busy | done | toolbar-action-types.ts:9-10 (optional `useBusy`); Toolbar.tsx:15-23 `ToolbarButton` (disabled + `aria-busy`); subtitles/toolbar-actions.ts:6, 10-11 (`busy !== null`, both SRT buttons); export/toolbar-actions.ts:6, 9 (`s.starting` only) | `test_toolbar_srt_import_running_disables_subtitle_buttons_then_reenables_them`, `test_toolbar_export_busy_only_while_starting_then_reopens_progress_with_cancel` |

RED and mutation evidence:
- **RED.** Both tests failed with `expect(locator).toBeDisabled() failed / Expected: disabled / Received: enabled`: 2 failed, rc=1 (`item5-red.txt`).
- **Green.** 2 passed, rc=0 (`item5-green.txt`).
- **Q2 mutation.** I changed the export hook to `starting || run.phase === 'running'`. The export test then failed at `expectIdle`: `Expected: enabled / Received: disabled`, rc=1 (`item5-mutation-q2.txt`). The file was restored and its sha256 matched.
- **How the tests hold the busy state.** The slow step is held in main and waits for a test flag: the open dialog for SRT import, and the `export:start` handler for export. No source test hook was added.
- **Other buttons are unaffected.** During an import, "Xuất video" and "Thêm chữ" stay enabled with no aria-busy. During the export start, "Nhập SRT" stays idle.

## Rulings (round 3)
- **One `ToolbarButton` component per action.** Because the action's `useBusy` hook must be called in a fixed order on every render. Cost if wrong: none; this is a render-structure choice.
- **Both SRT buttons look busy while either import or export runs.** Because `subtitle-flow.exclusive` drops any second operation, not just the same kind. Cost if wrong: "Xuất SRT" looks disabled during an import, which matches what it does.
- **The export test ends its held job before dispose.** It sends `job:failed` with `JOB_CANCELLED` to the window, and the test then asserts the cancelled state and an idle button. Reason: see "e2e interaction" below. Cost if wrong: none; this is test-only.

## e2e interaction found and fixed (test-side)
- **Symptom.** In full e2e runs, `text/raster-collection-time.spec.ts` (`page.evaluate` hung until the 60 s timeout) failed 3 of 3 times:
  - `v5-e2e.txt`
  - `v5d-e2e-full-rerun.txt`
  - `bisect4-full-with-spec-minus-2-others.txt` (same launch count)
- **These all passed:**
  - full suite without my export test: 142 passed (`bisect5-full-minus-export-busy.txt`)
  - full suite without the new spec: 141 passed (`bisect3-*`)
  - my spec followed by the raster spec alone (`bisect1-*`)
  - the subtitles and text folders together, 26 passed (`bisect2-*`)
  - a full run with a diagnostic test placed after my export test: 144 passed, 98 cues in 222 ms, no page errors (`diag3-full.txt`)
- **Not run against the code.** Shortly after the first failing full run, the raster spec also failed twice on its own (`v5a-*`, and a run whose file swap had silently not happened). It then passed on both the pre-round-3 sources and on mine (`v5b-*`, `v5c-*`, 257 ms). The renderer code is not the cause. The trigger was my first export test version, which left the app in a fake "running" export when it was SIGKILLed. The exact mechanism is **not proven**.
- **Fix.** The test now ends the held job before dispose. After that, the full suite ran green twice in a row: 143 passed (`v5e-e2e-full.txt`, `v5f-e2e-full-confirm.txt`), raster 256 ms.

## Đã thay đổi
- `ToolbarAction` has an optional `useBusy` hook. Toolbar renders each action through `ToolbarButton`, which sets disabled and `aria-busy` while the hook returns true.
- The subtitle buttons look busy during an SRT import or export.
- The export button looks busy only while `export:start` is pending (Q2).

## Đã kiểm chứng (in order, after the last edit)
1. typecheck rc=0 (`v1-typecheck.txt`; re-run after the spec edit: `spec-typecheck.txt` rc=0).
2. lint rc=0 (`v2-lint.txt`; re-run: `v2b-lint-after-spec-edit.txt` rc=0).
3. test:unit: 183 files, 1477 passed, rc=0 (`v3-unit.txt`).
4. test:integration: 157 passed + 1 skipped, rc=0 (`v4-integration.txt`).
5. e2e:locked full: 143 passed, rc=0, twice (`v5e-e2e-full.txt`, `v5f-e2e-full-confirm.txt`). The earlier full runs `v5` and `v5d` were rc=1 (see above).
6. Golden via with-out-lock: 3 passed, rc=0 (`v6-golden.txt`). Min SSIM:
   - 0.991551 (baseline-cuts-1080p)
   - 0.991731 (boundaries)
   - 0.983918 (self-check-720p)
7. gate:release, run last: rc=0 (`v7-gate-release.txt`).
8. The 7 protected pids were alive before (`pids-before.txt`) and after (`pids-after.txt`).

## Chưa kiểm chứng
- The exact cause of the raster-spec hang after a SIGKILL during a fake running export.
- I did not check `aria-busy` by hand with a screen reader.
- No unit test: the busy hooks are React hooks, and the unit project has no DOM. They are covered by e2e only.

## Còn lại
- `skippedTotal` contract: in backlog (Q3 of round 2).
- During diagnostics I swapped my 4 owned source files to the snapshot and back (verified by diff), and temporarily added test cases to my own new spec (restored, verified by diff). Leftovers in the scratchpad only: `mine/` (with a stray empty directory from a botched zsh swap), `mine2/`, and `*.keep` files.

## Unresolved questions (fix round 3)
1. **Should the raster-spec hang (an app SIGKILLed mid "running" export, then a later raster spec hangs) be investigated as its own ticket?**
   - Khuyến nghị: yes, at low priority, with `debugger`. The suite is green now, but other e2e tests that kill an app during a real export could hit it.
   - Hệ quả nếu chọn sai: if this is a real resource leak (GPU, process, font cache), it can come back as an intermittent CI failure that is hard to attribute.
   - Độ tin cậy: trung bình.
2. **While the dialog's save panel is open (before `starting`), should the export button also look busy?**
   - Khuyến nghị: no. The panel is modal, and Q2 limits busy to the start step.
   - Hệ quả nếu chọn sai: only a cosmetic difference; the toolbar cannot be clicked under a modal panel.
   - Độ tin cậy: cao.

---

# Fix round 4 (2026-11-30)

Inputs:
- the tester reverify (D7a, D7c-g, L4e, L5d, H1p)
- the UI recheck (N1, N2, N5, L8)
- the code review rereview (Low L1 log, Low L4 focus)

Outputs are in `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/6c661fcb-553b-43b3-8a57-7474f4d37557/scratchpad/p10b-fix4/`; each file ends with `rc=`. No git command was run. Guard tests on code that was already correct show RED on a mutant via `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/6c661fcb-553b-43b3-8a57-7474f4d37557/scratchpad/p10b-fix4/mutate.py`: it writes the mutant, runs the test, restores the bytes and checks sha256.

## Summary (round 4)
- Status: **partial**. Items 1-5, 7 and 8 are done.
  - Item 6 (N1): done for the toolbar. The export dialog's "Xuất" button needs `ExportDialog.tsx`, which is not owned.
  - Item 9 (L8): **stopped as instructed**. It fails at 1100 px. Measured widths are below.
- Counts:
  - unit 1477 → 1486
  - integration 157+1 → 160+1
  - e2e 143 → 148 passed, of which 3 are declared expected failures (`test.fail()`, the known gaps of items 6 and 9)
  - golden 3 → 3
- Ownership: all edits are within OWNED plus one new test file named after the file it tests (`subtitle-flow-add-cue.test.ts` for `subtitle-flow.ts`).
  - **Disclosed:** the mutant runs wrote to `src/renderer/i18n/i18n.ts` and `src/renderer/features/subtitles/subtitle-flow.ts` (not owned) and restored them. `restored_sha_match=True` in `mut-d7-*.txt` and `mut-h1p.txt`. `find -newer` lists them because of the mtime only (`owned-check.txt`).
- Lines changed:
  - Toolbar.tsx +16/-2
  - export-flow.ts +4/-1
  - fields.tsx +2/-1
  - text.css +2/-1
  - CueListEditor.tsx +4/-2
  - i18n.test.ts +11/-0
  - export-ui-flow-guards.test.ts +23/-4
  - cue-list-editing.spec.ts +21/-1
  - toolbar-busy.spec.ts +74/-18
  - toolbar-layout.spec.ts +78/-8
  - subtitle-flow-add-cue.test.ts new, 44 lines
  - Not changed: `subtitle-notice-scope.ts` and its test, `subtitle-actions.ts`, `ExportProgress.tsx`, `CueRow.tsx`.

## Items → status
| # | Item | Status | Where | Tests · evidence |
|---|---|---|---|---|
| 1 | D7a + D7c-g | done (guard) | i18n.test.ts:40 | `test_i18n_interpolate_count_param_%s_at_1234_is_grouped_per_locale` × 7 (vi "1.234", en "1,234"). Each of the 7 names removed alone kills its own case (`mut-d7-<name>.txt`, all rc=1) |
| 2 | L4e | done (guard) | guards.test.ts:82 | `test_exportFlow_raster_message_with_a_path_before_a_code_token_gets_a_generic_reason`. Mutant: `^` removed → killed (`mut-l4e.txt` rc=1) |
| 3 | L4 log | done | export-flow.ts:71-73 `console.warn('[export] start failed: INTERNAL <reason>')`, the same convention as `report-code.ts` | `test_exportFlow_start_failure_logs_the_reason_code_only` (guards.test.ts:94). RED: 1 failed, rc=1 (`i234-red.txt`) → green (`i234-green.txt`, 68 passed) |
| 4 | L5d | done (guard) | guards.test.ts:153-155 | `test_exportFlow_overwrite_after_preset_changed_collects_rasters_again`. Mutant: key without `presetId` → killed (`mut-l5d.txt` rc=1) |
| 5 | H1p | done; **no gap** | the scope is already set at subtitle-flow.ts addCue; no fix needed | `test_subtitleFlow_addCue_refusal_notice_is_scoped_to_its_track_and_project`, `..._stays_on_its_track_and_clears_on_another`. Mutant: scope removed → both killed (`mut-h1p.txt` rc=1) |
| 6 | N1 | toolbar done; dialog part blocked | Toolbar.tsx:14-35: a busy button uses `aria-disabled` + `aria-busy` + opacity .45, the click is a no-op, and `disabled` is kept only for `!isEnabled` | RED: both focus tests "Expected: focused / Received: inactive" (`n1-red.txt` rc=1). Green: `test_toolbar_srt_import_by_keyboard_keeps_focus_on_the_button_after_it_finishes` (also checks that a second Enter while busy opens no second dialog). Export: `test_export_start_by_keyboard_keeps_focus_on_the_start_button_after_the_start_step` stays `test.fail()` |
| 7 | N2 | done | fields.tsx:98 `aria-invalid={invalid && checked}`; text.css:24 border colour (solid, default width) instead of outline | `test_cue_timecode_is_marked_invalid_only_after_leaving_the_field_and_keeps_the_focus_ring`. RED "Expected: not true / Received: true" (`n2-red.txt`). CSS mutants: old outline rule → killed at border-colour (`mut-n2-css.txt`); red outline added → killed at outlineColor (`mut-n2-outline.txt`) |
| 8 | N5 | done | CueListEditor.tsx:11, 35, 54 (`selectAll` on the pending focus after an add) | `test_cue_delete_moves_focus_to_the_next_row_and_add_focuses_the_new_text` now types after the add. RED "Received: Xin chàoPhụ đề mới" (`n2n5-red.txt`) → green (`n2n5-green.txt`, 6 passed) |
| 9 | L8 | **stopped**, measured | toolbar-layout.spec.ts: 1100 px tests in vi and en | Both fail. They are kept as `test.fail()` so they turn red once the toolbar fits. The 1280 test now also checks page width ≤ window width |

**N1 outcome: focus was lost** in both places. For "Nhập SRT" (toolbar) it is fixed and now kept. For "Xuất" in the export dialog it is still lost: `ExportDialog.tsx` sets `disabled={running || …}`, and that file is outside OWNED. The proposed diff is `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/6c661fcb-553b-43b3-8a57-7474f4d37557/scratchpad/p10b-fix4/n1-export-dialog-proposed.diff` (aria-disabled + no-op click + dimmed style; then drop the `test.fail()`).

**L8 measurements** at a 1100 px window, from `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/6c661fcb-553b-43b3-8a57-7474f4d37557/scratchpad/p10b-fix4/l8-measurements.txt`:

vi:
- The page is 1199 px wide, so it scrolls 99 px sideways.
- 13 of 17 labels wrap.
- 2 lines: Tạo mới 48, Lưu thành… 76, Nhập media 66, Xuất video 61, Hoàn tác 60, Làm lại 53, Thêm chữ 63, Nhập SRT 61, Xuất SRT 55.
- 3 lines: + Track video 62, + Track chữ 62.
- 4 lines: + Track âm thanh 63, + Track phụ đề 62.
- 1 line: Mở 45, Lưu 49, Cắt 47, Xoá 50.

en:
- The page is 1280 px wide.
- 2 lines: Save as… 57, Import media 70, Add text 51, Import SRT 70, Export SRT 69.
- 3 lines: + Video track 64, + Audio track 63, + Text track 59, + Subtitle track 78.
- 1 line: the rest.

Width sweep in vi (`/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/6c661fcb-553b-43b3-8a57-7474f4d37557/scratchpad/p10b-fix4/l8-diag.txt`):
- 13 of 17 labels wrap at 1100, 1280 and 1600; none wrap at 1920.
- One-line labels need about 1,700 px (children's max-content 1538 + 17 gaps of 8 px + 24 px padding).
- Cause (`l8-diag2.txt`): `.toolbar` is `display:flex; flex-wrap:nowrap` with 18 items at `flex: 0 1 auto`. Any shortfall shrinks every item, so each multi-word label wraps.
- The old 1280 check passed only because the toolbar grows with the page.

en note: the app has no locale switch (`setLocale` has no caller). The en case therefore writes the en catalog labels into the real toolbar buttons and measures them with the same CSS.

## Rulings (round 4)
- **Toolbar busy style.** It is an inline `opacity: 0.45` in Toolbar.tsx, the same look as `button:disabled` in `app.css`, because `app.css` is not owned. Cost if wrong: the busy dim can drift from the disabled dim if app.css changes.
- **Known gaps as `test.fail()`.** For N1-dialog and L8 the tests are kept as declared expected failures rather than deleted. They run on every e2e pass and turn red when fixed. Cost if wrong: anyone reading only the e2e totals sees "passed" for a known gap. The comment in each test names the gap.
- **Cleanup in `finally`.** The expected-failure export test ends its held job in `finally`, so the app is never killed mid-"export" (the round-3 hang trigger). Cost if wrong: none.

## Đã thay đổi
- The 7 count params are pinned by tests.
- L4e and L5d are pinned by tests.
- The start-failure reason code is logged (code only).
- The H1p scope is pinned by tests.
- A busy toolbar button stays focusable (aria-disabled).
- The invalid mark waits for blur and uses a border colour.
- A new cue's text is selected.
- The L8 tests at 1100 px record the gap.

## Đã kiểm chứng (in order, after the last edit)
1. typecheck: rc=0 (`v1-typecheck.txt`).
2. lint: rc=0 (`v2-lint.txt`).
3. test:unit: 184 files, 1486 passed, rc=0 (`v3-unit.txt`).
4. test:integration: 160 passed + 1 skipped, rc=0 (`v4-integration.txt`).
5. e2e:locked full, run 1: 148 passed, rc=0 (`v5a-e2e-full-1.txt`). The 3 ✘ lines are the declared expected failures; raster 264 ms.
6. e2e:locked full, run 2: 148 passed, rc=0 (`v5b-e2e-full-2.txt`). Raster 263 ms.
7. Golden: 3 passed, min SSIM 0.991551 / 0.991731 / 0.983918, rc=0 (`v6-golden.txt`).
8. gate:release, last: rc=0 (`v7-gate-release.txt`).
9. The 7 protected pids were alive before and after (`pids-before.txt`, `pids-after.txt`).

## Chưa kiểm chứng
- The export dialog keeping focus on "Xuất" (blocked).
- The toolbar fitting at 1100 px (stopped).
- Screen-reader announcement of `aria-disabled` + `aria-busy`.
- Whether the en layout matches a real en session. The app cannot switch locale, so the labels were injected.

## Còn lại
- Apply `n1-export-dialog-proposed.diff` (needs `ExportDialog.tsx` in OWNED).
- An owner decision on the toolbar layout (L8).
- Backlog as given: L7, N3, N4, L2, H1f, D8f, the hang ticket.

## Unresolved questions (fix round 4)
1. **L8: how should the toolbar fit at the 1100 px minimum?** It needs about 1,700 px for one-line labels today.
   - Khuyến nghị: let the toolbar wrap onto a second row (`flex-wrap: wrap`) or group the four "+ Track …" buttons into one menu, and keep `white-space: nowrap` on labels. Raising the window minimum is the worst option.
   - Hệ quả nếu chọn sai: at the minimum window the page scrolls sideways by 99-180 px, and labels show on 2-4 lines.
   - Độ tin cậy: cao (measured).
2. **N1 dialog: may the next round own `ExportDialog.tsx` to apply the proposed diff?**
   - Khuyến nghị: yes. It is the same pattern as the toolbar, the flow already ignores a second start, and the `test.fail()` flips to a normal test.
   - Hệ quả nếu chọn sai: a keyboard user who starts an export with Enter loses their place to the page body.
   - Độ tin cậy: cao (measured "inactive" focus).
3. **Should the app get a locale switch (or start from the OS language) before en is reviewed?** Today en is unreachable.
   - Khuyến nghị: yes, as a backlog item for phase 14 (i18n).
   - Hệ quả nếu chọn sai: en strings and layout can only be checked by injection, never as a user sees them.
   - Độ tin cậy: cao (`setLocale` has no caller in src).

---

# Fix round 5 (2026-11-30, final)

Owner decisions applied:
- L8 = A: the toolbar wraps.
- N1 dialog = yes.
- Locale switch: backlog P14, not done.

Outputs are in `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/6c661fcb-553b-43b3-8a57-7474f4d37557/scratchpad/p10b-fix5/`; each file ends with `rc=`. No git command was run.

## Summary (round 5)
- Status: **completed**.
- Files changed, all within OWNED (`owned-check.txt` lists exactly the 4 files):
  - `app.css` +3/-1
  - `ExportDialog.tsx` +14/-1
  - `toolbar-layout.spec.ts` +49/-17
  - `toolbar-busy.spec.ts` +27/-15
- Counts before → after:
  - unit 1486 → 1486
  - integration 160+1 → 160+1
  - e2e 148 (3 of them expected failures) → **148 real passes, 0 expected failures**
  - golden 3 → 3
- `rg -c "test\.fail" tests/e2e` prints nothing, rc=1 (`testfail-check.txt`).

## Items → status
| # | Item | Status | Where | Tests · evidence |
|---|---|---|---|---|
| 1 | Remove the 3 `test.fail()` markers | done | toolbar-busy.spec.ts:143; toolbar-layout.spec.ts:97 (vi + en) | RED with the old sources: 4 failed, rc=1 (`red2.txt`). The dialog test got `aria-disabled` "" instead of "true". At 1280, labels wrap: 13 entries on more than one line. At 1100, page width 1199 (vi) and 1280 (en) > 1100. GREEN: 7 passed, rc=0 (`green.txt`) |
| 2 | L8: wrap + one-line labels | done | app.css:6 `flex-wrap: wrap`, app.css:7 `.toolbar button { white-space: nowrap }` | `test_toolbar_at_window_minimum_1100_in_{vi,en}_fits_and_every_label_is_one_line`: at 1100×700, page width ≤ window width, every label one line, workspace fits. `test_toolbar_at_window_width_1280_has_no_overflow`: the 1280 check is kept and now also checks one-line labels |
| 3 | N1 dialog | done | ExportDialog.tsx:12, 64-73: "Xuất" uses `aria-disabled` while starting or running, dimmed to opacity .45, with a no-op click; `disabled` only while the overwrite prompt is open | `test_export_start_by_keyboard_keeps_focus_on_the_start_button_after_the_start_step`: Enter starts the export. A second Enter while starting and a third while running reach `export:start` only once (counted in main). Focus stays on "Xuất". Cleanup `endHeldExport` (spec:77) runs in `finally` and releases the start first |
| 4 | Workspace fit and second-row cost | done | same 1100 tests | At 1100×700: page height 700 ≤ 700, status bar bottom 700 ≤ 700, workspace 588 px of 700 (84 %). At 1920×700 (one row) the workspace is 625 px |

Toolbar rows and height, from the `LAYOUT` lines in `green.txt`:

| Window | Rows | Toolbar height |
|---|---|---|
| 1100 (vi and en) | 2 | 79 px |
| 1280 | 2 | 79 px |
| 1920 | 1 | 42 px |

**The second row costs 37 px of height** (79 − 42), which is the 37 px the workspace loses (625 → 588).

## e2e hang (the backlog ticket), seen again and contained in my spec
- **Symptom.** With the new dialog test, the full suite failed in 2 of 3 runs: the raster spec `page.evaluate` hung until its 60 s timeout, right after `export-text-burn` (`v5a` rc=1, `v5b` rc=0, `v5c` rc=1). Without that test, the full suite passed (`bisect1-*`, rc=0).
- **Change.** `toolbar-busy.spec.ts` afterEach (:26) now quits the app normally (`app.close()`, then `closeApp`). It falls back to the kill (`dispose`) after 10 s. The project is never edited in this spec, so no close guard waits.
- **After the change:** 3 full runs, 3 × 148 passed, rc=0 (`v5d`, `v5e`, `v5f`), raster 262/259/262 ms.
- **The cause is still not proven.** The working theory: killing an app that ran the faked export leaves something behind that slows a later app's canvas work.

## Rulings (round 5)
- **Row count by vertical centre.** Items in a flex row with `align-items: center` share a centre, not a top, so counting distinct tops gave 2 rows for a single-row toolbar. Cost if wrong: only the reported number.
- **Fit check at 1100×700**, the window minimum in both dimensions, not 1100×800. That is the hardest real case.
- **Workspace threshold.** The workspace must keep more than 80 % of the window height and lose at most the extra toolbar rows. Cost if wrong: a future third row could fail the test. That is intended, since it is the moment to group the "+ Track" buttons (backlog).
- **Graceful quit in `toolbar-busy.spec.ts` only.** Other specs keep the kill. Cost if wrong: none for product code; at worst +10 s per test if a quit hangs.

## Đã thay đổi
- The toolbar wraps to a second row and its labels stay on one line.
- "Xuất" in the export dialog keeps keyboard focus while starting and running.
- The 3 expected failures are now normal passing tests.
- `toolbar-busy.spec.ts` quits its apps normally.

## Đã kiểm chứng
1. typecheck rc=0 (`v1-typecheck.txt`).
2. lint rc=0 (`v2-lint.txt`).
3. test:unit 1486 passed, rc=0 (`v3-unit.txt`).
4. test:integration 160 + 1 skipped, rc=0 (`v4-integration.txt`).
5. e2e full runs:
   - Before the afterEach change: `v5a` rc=1, `v5b` rc=0, `v5c` rc=1 (the hang above).
   - After the last edit: 3 × 148 passed, rc=0 (`v5d-e2e-full-after-quit-1.txt`, `v5e-…-2.txt`, `v5f-…-3.txt`).
6. Because the last edit came after step 4, I re-ran typecheck, lint, unit and integration after it, all rc=0 (`v1b`, `v2b`, `v3b`, `v4b`).
7. Golden: 3 passed, min SSIM 0.991551 / 0.991731 / 0.983918, rc=0 (`v6-golden.txt`).
8. gate:release, run last: rc=0 (`v7-gate-release.txt`).
9. The 7 protected pids were alive before and after (`pids-before.txt`, `pids-after.txt`).
10. `rg -c "test\.fail" tests/e2e`: no output (`testfail-check.txt`).

## Chưa kiểm chứng
- The en layout as a user sees it: en labels are injected, because there is no locale switch (P14).
- A screen reader on `aria-disabled` "Xuất".
- The root cause of the e2e hang.

## Còn lại
- Backlog as decided: grouping the "+ Track" buttons, the locale switch (P14), L7, N3, N4, L2, H1f, D8f, and the hang ticket (now with a bisect: a killed app that ran a held fake export).

## Unresolved questions (fix round 5)
1. **Should other e2e specs also quit apps normally instead of SIGKILL, or should the hang ticket find the real cause first?**
   - Khuyến nghị: keep the kill elsewhere for now and give the hang ticket to `debugger`, using the bisect data from rounds 3 and 5.
   - Hệ quả nếu chọn sai: the intermittent raster timeout can come back in CI whenever a new test kills an app after heavy IPC or dialog stubbing.
   - Độ tin cậy: trung bình (3/3 green after the change; mechanism unknown).
2. **Is a 37 px second toolbar row acceptable at 1100–1600 px windows?** One row needs about 1,700 px.
   - Khuyến nghị: yes for 10b; group the "+ Track" buttons in the backlog item so most windows fit one row.
   - Hệ quả nếu chọn sai: the workspace is 37 px shorter on common laptop widths.
   - Độ tin cậy: cao (measured).
