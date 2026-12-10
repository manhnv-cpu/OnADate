## Verdict
- Critical issues: 0
- Risk: medium
- Secret scan: clean (62 files, 0 findings)
- Typecheck: pass (`npm run typecheck` rc=0)
- Lint: pass (`npm run lint` rc=0, 0 errors)
- Build: not run (`out/` is shared with the e2e lock; the dev ran `gate:release`; I ran only `npm run check:test-hooks` on the existing `out/`: "no test hooks in out")
- Tests: 1440/1440 unit (174 files, `npm run test:unit` rc=0). Integration and e2e not run (Electron/`out/` lock, other pids alive); dev's numbers (150 passed / 134 e2e) not re-verified.
- Handoffs: none (no auth/payment/PII; main-side PNG checks unchanged and out of this diff)
- Plan tasks: 9/9 steps, missing: export-dialog wiring of `raster-*` messages (owner addition A, blocked on `export-model.ts`, see M2)

## Scope
- Files reviewed: the 5 modified files (`overlay-pass.ts`, `frame-renderer.ts`, `collect-export-rasters.ts`, `capture-harness.ts`, `frame-renderer-capture-overlap.test.ts`) and the new files under `src/renderer/text-rasterizer/**`, `src/renderer/features/{text,subtitles}/**`, `licenses/fonts/**`, plus the tests in the dev's list (62 code files in the scanner list, 6 TTF checked by sha256).
- Base..Head: no git range (hard rule: no git command). Review by the file list in `reports/fullstack-developer-261127-t060-phase-10b.md`. "Modified vs new" taken from the dev's report, not from git.
- Scanners: security-scanner 0 findings. type-safety-check: 3 HIGH (`{}` literals in a spread, `subtitle-messages.ts:38`, `subtitle-flow-harness.ts:9,21`) are false positives (object literals, not the `{}` type); 11 LOW `as` casts in test hooks/fakes, accepted.

## Critical
none

## High
none

## Medium

**M1. Outline width does not scale with the frame, so on-screen preview and export differ.** `src/renderer/text-rasterizer/rasterize-text.ts:54` `ctx.lineWidth = style.outlinePx * 2;` and `text-layout.ts:97` `Math.ceil(i.outlinePx)`. Font size is `sizeRel x frameHeight` (scales), the outline is a fixed pixel count. The preview canvas is `cssWidth x devicePixelRatio`, at most the project width (`preview-engine/canvas-size.ts:6`), so a 640 px wide preview draws a 3 px outline that is 3x thicker relative to the glyph than the 1920 px export. Default text style has `outlinePx: 3` (`default-styles.ts:5`). The capture path (preset size) matches export exactly, so 10c golden SSIM is not hit; the user's on-screen view is (ADR-005 aim: WYSIWYG). No doc defines the unit of `outlinePx` (rg in docs/plans: no hit). Fix needs an owner decision on the unit (see Q1); changing it changes PNG bytes, so decide before 10c.

**M2. The `export-model.ts` diff is correct, but the proposal has three inaccuracies and the gap is user-reachable.**
- Correct: main emits `VALIDATION_ERROR` + `details.reason` in the closed `raster-*` set (`src/main/export/export-raster-check.ts:15-16`); the flow already keeps `reason` (`export-flow.ts:19 failedRun`) and `ExportProgress.tsx:32` renders `t(exportErrorKey(run.error, run.reason))`; the three locale keys exist in vi and en (`features/text/locales/*.json:28-30`); `rasterRefusalKey` uses a `Map` (no prototype keys).
- Inaccurate 1: the test is not in `export-model.test.ts`; `exportErrorKey` is tested in `tests/integration/export/export-ui-model.test.ts:55`. Add the case there.
- Inaccurate 2: "only if the project changes between Xuất and the request". `begin()` sends `{ project, ...}` and `collectRasters(project, ...)` from the same snapshot (`export-flow.ts:48-50`), so there is no race; `raster-missing/unknown/duplicate` mean a bug, and the message `text.raster.refused.changed` ("changed while the export was being prepared") would then be misleading. `raster-too-large` is the one a user can reach (about 4,100 dense cues at the measured ~62 KB per 1080p PNG reach 256 MiB: 6,144,145 B / 98 cues). Today that user sees the generic message.
- Incomplete: place the guard before the `EXPORT_OUTPUT_EXISTS` line as proposed, plus the test, plus reword `refused.changed` (or leave it and accept the wording). Nothing else needs to change. `export-model.ts` -> `../text/raster-refusal` is a new feature-to-feature import; acceptable (pure function), or move the mapper under `features/export/`.

## Low

**L1. `DEFAULT_SUBTITLE_STYLE` exists three times.** `text-rasterizer/default-styles.ts:6`, `features/timeline/commands/timeline-commands.ts:16`, `features/project/create-new-project.ts:12` (same values today). A drift gives a track created with one look and a fallback drawn with another (S3). No test pins equality (T5). Not owned, so report only; suggest one source after 10b.

**L2. Raster cache is bounded by count, not bytes.** `raster-cache.ts:9` cap 32. A text with `sizeRel` 1 can be a full canvas bitmap (up to ~8 MB at 1920x1080 RGBA), so the worst case is ~265 MB of bitmaps plus the compositor's own texture LRU. Normal text is tiny. Accept for MVP; note for P14 measurement.

**L3. `collectExportRasters` has no early stop.** `collect-export-rasters.ts:14-29` keeps every PNG, then sends. 8 MiB per picture is unreachable (a full-frame PNG with a background is far below), 256 MiB total is reachable only with thousands of cues (`MAX_EXPORT_CUES` is 20,000, `subtitle-flow.ts:17`). Result is the main refusal after the cost is paid (CPU + RAM). Suggest a running total check against a shared constant (the limits live in `src/main`, outside OWNED), or at least a test that pins the behaviour (T5).

**L4. `begin()` swallows the cause of a raster failure.** `export-flow.ts:51` `catch { return ui.set({ run: failedRun(INTERNAL_FAILURE) }) }` (not in this diff). Since 10b the `try` now contains real failure modes (font load failure, `RASTER_EMPTY`); the user gets "could not be started" with no code and no log. Add a code report when export-flow gets an owner.

**L5. `begin()` collects rasters before the overwrite check.** `export-flow.ts:48` runs before `export:start` answers `exists`, and `confirmOverwrite` runs `begin` again: two full collections (about 250 ms per 98 cues, cheap now). Low.

**L6. Delete button name is the same in every row.** `CueRow.tsx:30` `{t('subtitles.cue.delete')}`. A screen-reader user hears 100 identical "Delete line" buttons. Add `aria-label` with the index or start time. Also `CueListEditor.tsx:27` repeats `className="tx-cues"` on both the `div` and the `ul`.

**L7. `ensureFontsLoaded` retry adds faces twice.** `font-registry.ts:41-47`: if one of six `load()` calls rejects, the other five were already `document.fonts.add`ed, and the next attempt adds them again. Harmless, but `loading` resets and re-adds all six. Add each face only after `Promise.all` succeeds.

**L8. `overlay-pass.test.ts` is 198 lines** (V2): the next edit breaks the 200 cap. Split by describe block when touched.

**L9. Preview drops an overlay for one frame when an entry is evicted while awaited.** `overlay-pass.ts:81-86` with `raster-cache.ts:36-41` (`closeLater` closes a bitmap another caller has already awaited). Only reachable with more than 32 distinct layers or overlapping draws; the compositor skips a width-0 bitmap (`gl-compositor.ts:136`) and the next frame draws it. Acceptable for the on-screen path; the capture path no longer shares it.

## Tech debt
- `default-styles.ts:6` vs `timeline-commands.ts:16` vs `create-new-project.ts:12`: one `DEFAULT_SUBTITLE_STYLE`, plus a test that the three agree (see L1).
- `features/text/test-hooks.ts:11-24`: hook names and closures stay in the production bundle (rg finds `textRasterize`/`collectExportRasters` in `out/renderer/assets/index-*.js`); inert because `registerTestHook` is a no-op without `__TEST_HOOKS__`, and the gate matches only the marker names. Same pattern as the other features' hooks; I did not diff against them.

## Declined to judge
- Import SRT appends to the track's existing cues instead of replacing them (`subtitle-commands.ts:25-34`): the plan says "assigns track and is one undo step" only.
- Pixel position of the subtitle on the on-screen preview (dev's honest gap): 10c golden covers the capture path.
- GL premultiplied-alpha path (capture) vs straight-alpha PNG (export) edge difference: belongs to the 10c SSIM measurement (dev's golden x1 SSIM 0.9839 to 0.9917 not re-run).
- Windows/Linux: macOS only.
- Packaging of `licenses/fonts/**` into the installer (electron-builder / DMG config): not in this phase's OWNED list, no config reviewed; see Q2.
- R4 and R5 (e2e baseline comparison, 3,500 s cue): test-data/test-design choices, no code defect seen; not re-run.

## Positive observations
- Lifetime (focus 1): `captureOverlayBitmapsAt` (`overlay-pass.ts:99-113`) shares nothing with the cache, closes what it made if one layer fails, and `frame-renderer.ts:103-118` puts the first `await` before the `try` with nothing that can throw in between, closes every bitmap in `finally` (success, `PREVIEW_STILL_FAILED`, ensure rejection). 09a Low 2 is closed: the hold test has `RASTER_CACHE_CAP + 1` edits during `ensure`, a closed-bitmap case that throws `PREVIEW_OVERLAY_LOST`, and two close-count tests (`frame-renderer-capture-overlay-hold.test.ts`). The `PREVIEW_OVERLAY_LOST` check is effectively unreachable in production (nobody else owns the bitmaps) and kept as the ADR requires; fine.
- Parity (focus 2) read-verified: one `rasterizeText` for preview, capture and export PNG; `layersAt` uses `overlaySpansIn` (same order bottom-to-top as the export stage) and `overlayOriginPx`/`SUBTITLE_POSITION` from `@shared`; the cue style fallback is the same constant in `overlay-pass.ts:51` and `collect-export-rasters.ts:23`; canvas size is clamped to the frame and even, which matches main's `size > frame` refusal (`export-raster-check.ts:51`). Only M1 breaks it, on screen.
- Limits (focus 3): canvas `width`/`height` are reported as the PNG's own, the same values main compares in IHDR (`export-raster-check.ts:50`); size is at most the preset; 98 cues at 1080p measured 6.1 MB total, far from 8 MiB per picture; 256 MiB is the only reachable limit (L3).
- Fonts (focus 4): faces load only from `?url` bundled assets (`font-registry.ts:5-10,43`), CSP `font-src 'self'` (`index.html:8`), no network or system-font path. I recomputed the sha256 and byte counts of all 6 files: they match `SOURCES.md` row by row (total 2,101,420). `OFL-1.1.txt` has both copyright lines and the full licence text (94 lines). URLs pinned by commit.
- Rasterizer and flow code is small and testable: `text-layout.ts` takes a `Measure` function so wrap/crop rules are unit tested without a canvas; `useDraft` flushes on blur/unmount so a sentence is a few undo steps.
- i18n (focus 7): vi and en key sets equal (text 29/29, subtitles 36/36), placeholders equal. a11y: `role=alert|status` on the notice, labels on every field, `aria-invalid` on timecodes, `aria-label` on the range input; gaps in L6.
- Hygiene (focus 8): no code file over 200 lines (largest `overlay-pass.test.ts` 198, `fields.tsx` 148); `IPC_CONTRACT_VERSION = 4` (`src/shared/ipc-contract.ts:10`); no import of a package outside `react`, `immer`, `vitest`, `@playwright/test`, `node:*`; no `TODO/FIXME/console.*` in source; user text is never logged.

## Rulings asked (focus 5)
- R1 directory-level ownership: acceptable. The folders are new, no other phase owns them (plan Conflict Prevention), and every extra file is inside them. Condition: the report lists them by folder (done); 10c must not edit `text-rasterizer/**`.
- R3 unhinted Noto: acceptable. Same glyph set and cmap test passes; sha pinned in `SOURCES.md`; replacing means 4 files plus 4 rows plus a golden re-run, all documented under "Cập nhật font". The premise "CoreText ignores TrueType hints" I did not verify myself; the dev's golden SSIM 0.9839 to 0.9917 is the evidence, not mine.
- R6 test hook: acceptable. Loaded from `toolbar-actions.ts`, no-op without `__TEST_HOOKS__`, `check:test-hooks` passes on the existing `out/` (I ran it). The hook never logs text. See the Tech debt line for what stays in the bundle.

## Recommended actions
1. Decide the unit of `outlinePx` (Q1) before 10c, then fix M1 (scale by `frameHeight` over a reference height, or define it as a fraction), with a unit test that a 360p and a 1080p draw have the same relative outline.
2. Apply the `export-model.ts` change (M2) in the next ticket that owns `src/renderer/features/export/**`; test goes in `tests/integration/export/export-ui-model.test.ts`; fix the "race" wording in the report and consider the `refused.changed` text.
3. L3 + L4: early total-size stop and a visible code when `collectRasters` rejects, in the same ticket as 2.
4. L1: one `DEFAULT_SUBTITLE_STYLE`, with an equality test, when the timeline/project files have an owner.
5. L6, L7, L8 in passing.

## Questions for the user
1. Is `outlinePx` pixels of the project frame at the preset height, or a fraction of the font size? Khuyến nghị: define it as pixels at 1080 px frame height and scale by `frameHeight / 1080` in the rasterizer, so a "3" looks the same in the preview and in the 1080p export, and keep the schema (minimum 0) and the UI range 0-50 unchanged. Hệ quả nếu chọn sai: if left as is, the on-screen outline looks 2-3x heavier than the export at a small panel (a visible WYSIWYG miss, R-001); if scaled after 10c golden, the outlined-text golden must be re-baselined (the 10c plan uses white text with a black outline, `phase-10c...md:57`). Độ tin cậy: trung bình (the arithmetic is cited, the product intent is not written anywhere).
2. Who ships `licenses/fonts/OFL-1.1.txt` inside the installer? Khuyến nghị: add `licenses/fonts/**` to the packaging config (and the About/credits screen if the product has one) in the phase that owns packaging (P14/ADR-006); OFL-1.1 condition 2 asks every redistributed copy to carry the copyright notice and licence text. Hệ quả nếu chọn sai: the app redistributes the fonts without the licence file, a licence breach; nothing in 10b catches it. Độ tin cậy: trung bình (I did not read any packaging config; the OFL requirement itself is standard).
3. The dev's open question 3: OQ-014 ceiling for the font total (2.0 MiB today, plan figure 3.5 MB). Khuyến nghị: yes, record 3.5 MB in OQ-014 and let `font-registry.test.ts` assert the sum, so a later font cannot pass unnoticed. Hệ quả nếu chọn sai: size drift goes unseen; low cost either way. Độ tin cậy: trung bình.
