## Summary
- Report: /Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/reports/fullstack-developer-261209-t081-phase-14c.md
- Phase: phase-14c-grouped-toolbar-primary-export-timeline-bar · Plan: plans/20261111-2311-video-editor-mvp · Status: completed (one caveat: typecheck is red now because of a file outside OWNED, see Typecheck)
- Tasks (T-081, phase todo list): `groupToolbarActions` + test: done · group/icon on the 7 action files: done · one-row toolbar + primary button: done · timeline bar (Cắt/Xoá/+Track, toggles, zoom level): done · layout/edit e2e fixes: done
- Files changed (all within OWNED: yes; no git here, so checked by my own edit list):
  - `src/renderer/app/toolbar-action-types.ts` (rewritten, 31 lines) · `toolbar-registry.ts` (+`groupToolbarActions`) · `Toolbar.tsx` (78 lines, `ToolbarActionButtons`) · `builtin-toolbar-actions.ts` · `app.css` (lines 6-8 replaced by a 9-line toolbar block) · `locales/{vi,en}.json` (+5 `toolbar.group.*`)
  - `src/renderer/features/{project,media-bin,export,text,subtitles,timeline}/toolbar-actions.ts` · `features/timeline/TimelineControls.tsx` (55 lines) · `timeline.css` (lines 2-3 replaced) · `features/timeline/locales/{vi,en}.json` (+`timeline.zoomLevel`, `timeline.actions`)
  - Tests: NEW `tests/unit/renderer/app/toolbar-groups.test.ts` (57) · `tests/unit/renderer/registries.test.ts:7` · `tests/e2e/text/toolbar-layout.spec.ts` (189 lines) · `tests/e2e/timeline/edit.spec.ts:99,148`
- Typecheck: `npm run typecheck` exit 0 at 08:50 (after all my source edits). A later run fails with 1 error in a file I do not own: `tests/e2e/shortcuts/modal-focus-trap.spec.ts(163,77) TS2551 'click' does not exist on type 'HTMLElement | SVGElement'` (file modified 08:53, i.e. by the parallel 14g work). Not touched by me. · Tests: `npm run test:unit` exit 0, 224 files / 1865 tests passed (after last edit) · Lint: `npm run lint` exit 0 (after last edit)
- E2E (`npm run e2e:locked`): `tests/e2e/text/toolbar-layout.spec.ts` 11 passed; then `tests/e2e/{timeline,subtitles,project,export,text,app,shortcuts}` 100 passed (2.2 min), exit 0. That run includes edit.spec, toolbar-busy.spec, ui-icons, ui-theme-font and modal-focus-trap. Not run: full e2e, gate:release, golden (tester after 14d).
- RED evidence: unit `toolbar-groups.test.ts` 4/4 failed ("TypeError: groupToolbarActions is not a function") → 4/4 pass. E2E `toolbar-layout.spec.ts` + `edit.spec.ts` before impl: 10 failed (6 one-row tests got `rows` 2, primary/narrow/timeline-bar/toggle tests failed on counts and attributes, `edit.spec.ts:96` ripple and `:142` add-track failed) → all pass after. (The retained `..._1280_has_no_overflow` test passed in RED because `.btn-label` did not exist yet; it is only meaningful after the change.)
- Measured (LAYOUT lines): rows 1, toolbarHeight 48, scrollWidth = clientWidth at 1100/1280/1440 in vi and en; en at 1100 fits without changing the Thêm group to `iconOnly`.
- Checks: colour literals outside `tokens.css` = 0 (`rg` over `src/renderer/**/*.css`); `rg "flex-wrap: wrap" app.css` prints nothing; type-safety scan: 0 new findings (1 LOW is an old `as` cast in toolbar-layout.spec.ts:27).
- Contract: `ToolbarGroup`, extended `ToolbarAction` (`group`, `icon`, `variant`, `placement`, `iconOnly`, plus optional `shortcut`) in `src/renderer/app/toolbar-action-types.ts`; `groupToolbarActions` in `toolbar-registry.ts`; `ToolbarActionButtons({placement})` in `Toolbar.tsx`. Locale keys: `toolbar.group.{project,edit,insert,srt,export}`, `timeline.zoomLevel` ("{n} px/giây" / "{n} px/s"), `timeline.actions` ("Thao tác dòng thời gian" / "Timeline actions").
- Rulings:
  - Added optional `shortcut?: string` to `ToolbarAction` (not in the phase interface) · because the tooltip must show ⌘N/⌘O/⌘S/⇧⌘S/⌘Z/⇧⌘Z and the owning feature should supply it, not a map of ids inside Toolbar.tsx · cost if wrong: 14h can ignore it; removing it means moving 8 strings.
  - Pending PM item from 14a: disabled `.btn-pri` keeps `opacity: 0.45` (`button:disabled`, app.css, unchanged); the busy state is still the inline `BUSY_STYLE` 0.45 on the button. I added nothing that overrides it; `toolbar-busy.spec.ts` (incl. `toHaveCSS('opacity','0.45')`) passes · cost if wrong: owner wanting a different disabled look for the primary button needs one CSS line.
  - Island radius is the literal `10px` from the phase/demo `:205`, not a token (the token scale is 5/7/12/16) · because the phase says 10 px · cost if wrong: swap to `var(--r-md)` or `var(--r-lg)`, 1 line.
  - Narrow icon-only is driven by `data-icon-only="narrow"` on the button (CSS hides `.btn-label` below 1280) instead of `[data-group=project|srt]` selectors · same result, data-driven from `iconOnly` · cost if wrong: none.
  - `iconOnly: 'always'` (Undo/Redo) renders no `.btn-label` span at all (`.btn-ico`); `title` is set when a shortcut or `iconOnly` exists, `aria-label` always = label.
  - Timeline placement renders buttons flat inside `TimelineControls`'s `role="group"` (no per-group islands there). "+ Track …" shows the `plus` icon and the text without the leading "+" (aria-label keeps "+ Track video"), to avoid a double plus.
  - Timeline groups: split/delete are `group: 'edit'`, addTrack are `'insert'` (phase did not name them; only used for ordering).
  - Zoom buttons stay text buttons ("Phóng to"/"Thu nhỏ"), only the level readout was added (phase does not ask for icons). Readout uses `formatNumber(..., getLocale())` from `i18n/number-format.ts` (1 decimal at most), testid `timeline-zoom-level`.
  - Row counting in the layout spec clusters row centres with a 2 px gap (plain `Math.round` split one row into two on 23.4999 vs 23.5).
  - `app.css:5` (`.app-shell`) left alone; I replaced lines 6-8 (comment, `.toolbar`, `.toolbar button`) only.
- Needs outside OWNED: 1) `tests/e2e/shortcuts/modal-focus-trap.spec.ts:163` type error (14g/owner of that file): `evaluate((b) => b.click())` needs `(b: HTMLElement)` or an `HTMLElement` locator type. Inline proposal: `.evaluate((b) => (b as HTMLElement).click())` or `.evaluate((b: HTMLElement) => b.click())`. 2) `features/preview/locales/*` untouched as instructed.
- Unblocks: 14d (lưới workspace/thanh trạng thái; `app.css:12-19`, `timeline-helpers.ts:9`), then 14f.
- Deferred / known gaps: `timeline-ui-store` zoom bounds not re-checked for the readout at the minimum (0.4 → "0,4 px/giây" in vi); no unit test for `ToolbarButton` itself (covered by e2e).

## Details
- Toolbar CSS (app.css 6-14): `.toolbar` flex nowrap, `height: 48px`, `padding: 0 12px`; `.toolbar-group` island (`--s1`, 1 px `--panel-edge`, `--shadow-panel`, 3 px padding, 2 px gap, radius 10 px, 36 px high); `[data-group="export"]` gets `margin-left: auto`; buttons 28 px high; `@media (max-width: 1279px)` hides labels of `data-icon-only="narrow"` and makes them 28 px square.
- timeline.css: `.timeline-controls` gap 8 px, new `.timeline-actions`, `.timeline-zoom-level`, and `button.btn-ghost` layout for the timeline buttons. The `label` rule was removed (no labels left).
- Snap/Ripple: `<button class="btn-ghost" aria-pressed>` with `magnet`/`ripple` icons, testids kept. The accent look comes from the existing `button[aria-pressed="true"]` rule (14a).
- Output logs (scratchpad): /private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/a35a284b-90fc-4f6b-9017-f8601f1bc72c/scratchpad/{red1,red2,green1,green2,green3,unit2,tc2}.txt

## Unresolved questions
1. Should the zoom buttons also become icon buttons (`zin`/`zout` exist in the icon set)?
   - Khuyến nghị: yes, in 14d or a small follow-up, since the bar now has a readout between them; not done here because the phase does not specify it.
   - Hệ quả nếu chọn sai: if kept as text, the bar is a little wider and less consistent; if changed and the e2e finds buttons by visible text, those tests need an update (names stay via aria-label).
   - Độ tin cậy: trung bình.
2. Island radius 10 px literal vs token scale (UI-12 says radii come from tokens).
   - Khuyến nghị: keep 10 px (phase and demo say so); add a token only if 14h wants a strict radius test.
   - Hệ quả nếu chọn sai: a future "no radius literal" test would flag one line in app.css.
   - Độ tin cậy: cao.
3. `modal-focus-trap.spec.ts:163` type error is blocking `npm run typecheck` for everyone.
   - Khuyến nghị: the owner of 14g fixes it before 14d starts so the gate is green.
   - Hệ quả nếu chọn sai: later phases will see a red typecheck they did not cause and may "fix" a file they do not own.
   - Độ tin cậy: cao.
