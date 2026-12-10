## Summary
- Report: /Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/reports/fullstack-developer-261209-t077-phase-14a.md
- Phase: phase-14a-design-tokens-dark-theme-system-font-controls (T-077) · Plan: plans/20261111-2311-video-editor-mvp · Status: completed (one review step left to `ui-ux-designer`, see Deferred)
- Tasks: steps 1-11 of the phase file: done. UI-01, UI-02, UI-03, UI-12, AC-039, UI-11 (golden) evidence below.
- Files changed (all within OWNED: yes; no git here, so checked by listing and by `find -newer`):
  - created: `src/renderer/app/tokens.css` (33 lines), `tests/unit/renderer/app/design-tokens.test.ts` (157), `tests/e2e/app/ui-theme-font.spec.ts` (42)
  - modified: `src/renderer/index.html` (`data-theme="dark"`), `src/renderer/main.tsx` (import tokens.css before app.css), `src/renderer/app/app.css` (rewritten, 50 lines), `features/{timeline,text,project,media-bin,relink,export,about,preview}/*.css`, `features/export/ExportProgress.tsx:27` (class `export-done`), `features/timeline/ClipWaveform.tsx:48` (`--wave`), `src/main/window/create-main-window.ts:24` (`#121110`), `tests/e2e/subtitles/cue-list-editing.spec.ts:70-71` (`rgb(255, 162, 148)`)
- Typecheck: `npm run typecheck` exit 0 · Lint: `npm run lint` exit 0 · Tests: `npm run test:unit` exit 0, 220 files, 1839 passed, 0 failed
- E2E: `npm run e2e:locked -- tests/e2e/app/ui-theme-font.spec.ts` exit 0, 2 passed · `... tests/e2e/export tests/e2e/subtitles tests/e2e/security/web-preferences.spec.ts tests/e2e/app` exit 0, 40 passed · full `npm run e2e:locked` (run because CSS changed everywhere) exit 0, 164 passed (3.7m)
- Golden: `node scripts/build-tools/with-out-lock.mjs -- npm run test:golden -- tests/golden/text-subtitles.spec.ts` exit 0, 9 passed; `DEFAULT_MIN_SSIM = 0.95` unchanged (`tests/golden/golden-harness.ts:20`). (`test:golden` has no `:locked` variant, so the wrapper is the phase's own command, not a double wrap.)
- Gate: `npm run gate:release` exit 0 (`no test hooks in out`), run last
- Colour literals: `rg -c -o '#[0-9a-fA-F]{3,8}\b|rgba?\(' src/renderer --glob '*.css'` → only `app/tokens.css:56`; outside tokens.css: 0 (was 101 in 9 files). `rg -n "Be Vietnam Pro" src/renderer/app/app.css` and `rg -n 'data-theme="light"' src/renderer`: no output.
- RED evidence:
  - Unit: first run `design-tokens.test.ts` 8 failed / 0 passed (colour test listed 73 offending lines, e.g. `app/app.css:3`; no `tokens.css`). After `tokens.css` + `data-theme` + `main.tsx`: 4 failed (colour, duration, reduced-motion, font), as the phase predicted. After the CSS work: 8 passed.
  - E2E: with `data-theme` removed and the old font line put back in `app.css` (restored right after, byte-identical from scratchpad backups): both specs failed (`Expected "dark"  Received undefined`; `Expected substring "-apple-system"  Received "\"Be Vietnam Pro\", \"Noto Sans\", system-ui, sans-serif"`). With the real code: 2 passed.
- Contract: `src/renderer/app/tokens.css`, one `[data-theme="dark"]` block, every name in the phase's Interfaces list (colours, `--r-*`, `--dur-*`, `--ease-out`, `--gutter`, `--font-ui`), values copied by script from the demo, not retyped. Classes `.btn-ghost .btn-pri .btn-ico`, `.export-done`. One extra token `--trim-handle` (see Rulings).
- Rulings:
  - Unit test reads CSS with `node:fs`, not the `import.meta.glob(...?raw)` the phase names · because vitest returns `""` for every CSS `?raw`/`?inline` import (probed: 9 files, length 0), so the first RED run was vacuous for the colour/duration tests; `node:fs` is declared by the existing `tests/unit/renderer/text/node-shim.d.ts` (same way as `about-licences.test.ts`) · cost if wrong: none; if vitest config later enables css processing, either way works.
  - `button[aria-pressed="true"]` (not bare `[aria-pressed]`) · because timeline clips are `<div role="button" aria-pressed>` (`TimelineItemView.tsx:55-57`) and a bare attribute rule would recolour selected clips · cost if wrong: a pressed non-button control would miss the accent look.
  - Added token `--trim-handle: rgba(255, 255, 255, .12)` with a comment (old trim-handle colour had no demo role; phase step 3 allows this) · cost if wrong: one token to drop in 14d/14f.
  - Radii outside the three the phase names also moved to the scale (cards/notices 6px → `--r-md`, badges/clip 4px → `--r-sm`, progress 3px → `--r-sm`) · because UI-12 says radii come only from tokens; no test measures them (rg `border-radius` in tests: 0) · cost if wrong: 1-2 px shape difference.
  - Clip colours by kind: video `--v-*`, `textOverlay` `--t-*`, `subtitleCue` `--s-*`, audio (`:has(.timeline-wave)`) `--a-*`; `.timeline-item-label` got `color: var(--item-tx)`; label `text-shadow` uses `--video-black` · because T-075 has those roles; no token for the shadow · cost if wrong: swap one var.
  - `.timeline-flag[aria-pressed='true']` kept, now `--accent-soft`/`--accent-line` (14b owns that selector) · cost if wrong: 14b deletes it.
  - `ClipWaveform` sets `fillStyle` to the trimmed `--wave` with no literal fallback · because a fallback colour would be a literal outside tokens; an empty value only leaves the canvas default · cost if wrong: invisible wave if tokens.css fails to load (it is bundled, so not realistic).
  - Dialog keyframe selector is `[role="dialog"][aria-modal="true"]` as the phase says, so `alertdialog` (recovery, close guard) does not animate · cost if wrong: add the second selector.
- Needs outside OWNED: none.
- Unblocks: 14b, 14e, 14g (need tokens); 14c/14d/14f via the `app.css`/`timeline.css` chain. 14d still has to apply `--gutter`/`--r-lg`/`--shadow-panel` to `.workspace`/`.panel` (grid gap is still 1px `--line`).
- Deferred / known gaps:
  - `ui-ux-designer` review of the 4 dialog screenshots against `design/refresh/screenshots/{export,about,welcome}-dark.png` (phase Risk) not done; no screenshots taken.
  - Scratch note: while debugging I briefly created `tests/unit/renderer/app/tmp-probe.test.ts`; I moved it (not deleted) to the scratchpad as `.../scratchpad/tmp-probe.test.ts.txt`, so the repo has no leftover. Backups `index.html.bak`, `app.css.bak` are also in the scratchpad.
  - Existing `docs/` not touched (out of OWNED); `docs-manager` will write `design-guidelines.md` after 14d per the index.

## Open questions
1. `button:disabled` keeps `opacity: 0.45` for `.btn-pri` too, so a disabled "Xuất video" is a dimmed amber button, while the demo draws it flat `--s3`/`--tx3`. Keep?
   - Khuyến nghị: keep 0.45 for all (phase and `toolbar-busy.spec.ts:44` require it); revisit in 14c when the primary button is placed.
   - Hệ quả nếu chọn sai: disabled primary looks brighter than the demo; fix is one rule in 14c.
   - Độ tin cậy: cao.
2. Should the global `:focus-visible` rule also cover `[role="alertdialog"]` entry animation and the `.timeline-item` ring (clips keep their own `.timeline-item:focus-visible`, no offset)?
   - Khuyến nghị: leave as is for 14a; check the clip ring in 14d (selected + focus both visible, UI-06).
   - Hệ quả nếu chọn sai: clip focus ring may look different from other controls; visual only.
   - Độ tin cậy: trung bình.

## Fix round 1 (from code-reviewer-261209-t077-phase-14a-review.md; 0 Critical, 1 High)
- Status: completed. Edits only in 14a blocks of `app.css` (Edit tool, file re-read first) plus my own tests. `media-bin.css` not changed (the `!important` in the reduced-motion block covers it).
- H1 (reduced motion lost on specificity): `app.css` reduced-motion block is now `transition: none !important; animation: none !important;`.
  - RED: new `tests/e2e/app/ui-controls-states.spec.ts::test_reducedMotion_reduce_turns_off_button_dialog_and_progress_motion` failed on the old block: `Expected "0s"  Received "0.12s, 0.12s, 0.12s, 0.12s"` (the probes first assert 0.12s / `dialog-in` / 0.18s without reduce, so the test cannot pass for lack of a rule). GREEN after the fix. The unit grep test now also requires `!important` (it still cannot prove behaviour; the e2e does).
- M1 (invalid border dead): selector is now `input[aria-invalid='true'], select[...], textarea[...]` (`app.css:39-40`).
  - RED: `test_field_aria_invalid_text_input_without_tx_field_wrapper_gets_danger_border` failed `Expected "rgb(255, 162, 148)"  Received "rgb(110, 105, 97)"`. GREEN after.
- M2 (`--wave` unpinned): `tests/e2e/app/ui-wave-token.spec.ts::test_clipWaveform_audio_clip_is_drawn_with_the_wave_token_colour` (imports `sine-1khz-10s.wav`, drops on A1, reads the first fully opaque canvas pixel = `134,211,176`).
  - RED: with `ClipWaveform.tsx` temporarily reading `--wave-misspelt` (restored from scratchpad backup, `rg` confirms `'--wave'` is back): `Expected "134,211,176"  Received "0,0,0"`. GREEN with the real code. Ruling: the first draft matched any pixel with alpha > 0 and got `133,211,175` (blended edge pixel), so it now takes the first alpha 255 pixel; the RED run above used the earlier alpha > 0 predicate, which gives black for a missing token as well.
- Q1: dialog pop-in selector now `[role="dialog"][aria-modal="true"], [role="alertdialog"][aria-modal="true"]`.
  - RED: `test_dialog_alertdialog_with_aria_modal_pops_in_like_dialog` failed `Expected "dialog-in"  Received "none"`. GREEN after.
- Lows L1-L5: no change, as ruled. Disabled `.btn-pri` 0.45 kept.
- Evidence after the fixes:
  - `npm run e2e:locked -- tests/e2e/app/ui-controls-states.spec.ts` exit 1 before (3 failed) → after, together with `tests/e2e/{app,subtitles,export,about,project,relink,text}`: 69 passed + the wave spec re-run alone exit 0, 1 passed (the first combined run had 1 failure, the alpha-edge predicate above).
  - `npm run test:unit` exit 0, 223 files, 1858 passed, 0 failed.
  - `npm run typecheck` exit 0 (at this moment; the 14b/14g files now exist).
  - `npm run lint` exit 1, one error, not mine: `src/renderer/lib/use-modal-focus.ts:88` `react-hooks/refs` (14g file). `npx eslint` on my files (`tests/e2e/app`, `design-tokens.test.ts`, `ClipWaveform.tsx`): exit 0.
  - `gate:release` not run (per instruction, after 14d).
- Files added this round: `tests/e2e/app/ui-controls-states.spec.ts` (3 tests), `tests/e2e/app/ui-wave-token.spec.ts` (1 test). Modified: `app.css` (3 lines), `design-tokens.test.ts` (reduced-motion test).
- Needs outside OWNED: tell the 14g dev about the `use-modal-focus.ts:88` lint error (ref written during render).
