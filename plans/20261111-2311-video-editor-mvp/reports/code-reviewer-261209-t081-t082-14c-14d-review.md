## Verdict
- Critical issues: 0
- Risk: medium
- Secret scan: clean
- Typecheck: not run (brief limits the reviewer to specific `vitest run` files; PM evidence rc 0, not re-run by me)
- Lint: not run (same reason; PM evidence rc 0)
- Build: not run (same reason; dist/out lock held by tester)
- Tests: 40/40 (6 files I ran: tests/unit/renderer/app/*, registries.test.ts, timeline/timeline-view-model.test.ts, i18n.test.ts via the `tests/unit/renderer/i18n` filter). Full `test:unit` 224 files / 1866 is PM evidence, not mine. E2E not run (tester holds out/).
- Handoffs: none
- Plan tasks: 14c 5/5 (T-081), missing: none · 14d 4/5 (T-082), missing: full `e2e:locked` run (assigned to `tester`, not run)

## Scope
- Files reviewed (no git, from the two dev reports' file lists, read in full): `src/renderer/app/{toolbar-action-types.ts, toolbar-registry.ts, Toolbar.tsx, builtin-toolbar-actions.ts, app.css}`, `src/renderer/features/{project,media-bin,export,text,subtitles,timeline}/toolbar-actions.ts`, `features/timeline/{TimelineControls.tsx, timeline.css, timeline-view-model.ts}`, locale keys, `tests/unit/renderer/app/toolbar-groups.test.ts`, `registries.test.ts`, `tests/e2e/text/toolbar-layout.spec.ts`, `tests/e2e/app/workspace-layout.spec.ts`, `tests/e2e/timeline/timeline-helpers.ts`. Neighbours opened to prove paths: `timeline-keymap.ts`, `use-project-shortcuts.ts`, `transport-model.ts`, `project/index.tsx`, `project.css`, `Panel.tsx`, `InspectorPanel.tsx`, `use-timeline-drag.ts`.
- Base..Head: no git; change set = the two dev reports. Scanners: security-scanner 18 files, 0 findings; type-safety-check 16 files, 2 LOW (old `as` casts, `toolbar-layout.spec.ts:27`, `timeline-helpers.ts:38`; neither is new code from 14c/14d; confirmed by reading).
- Mutants only in the scratchpad copy `.../scratchpad/mut/`; sha256 of `src/renderer/app/toolbar-registry.ts` unchanged after (`shasum -c` OK).

## Critical
none

## High
none

## Medium

**[14d] M1. Status bar `overflow: visible` removes the old containment for a long project name / error.**
`app.css:24` `.statusbar .panel { ... overflow: visible; }`, with `.statusbar` fixed `height: 28px` (`app.css:23`).
Content: `project/index.tsx:40-49` renders `{name}` (cap 200 chars, `project-actions.ts:23`) and the raw `{error}` string in plain spans; `project.css:1-2` adds no ellipsis or `min-width`.
By static reasoning (not rendered): a name with spaces wraps to 2 lines (2 x 16.8 px > 28 px) and spills below the bar, so the document gains a vertical scrollbar. A 200-char name with no spaces cannot wrap, so the flex item stays at its full width, the section overflows sideways and `documentElement.scrollWidth > innerWidth`, i.e. a page-wide horizontal scrollbar. Before 14d the panel's `overflow: auto` kept this inside the section. No test pins either case (T5): `test_statusbar_shows_no_panel_heading` only checks height with the short scene name.
Fix, in `app.css` (owned by 14d, so no cross-ownership): keep `overflow: visible` on the section (focus rings are the reason) and truncate the text items instead: `.statusbar .panel > span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }` plus a `.statusbar .panel { min-width: 0; flex: 0 1 auto }` check. Add one e2e with a 200-char name and a long error asserting `scrollWidth <= innerWidth` and `statusbar` height <= 28. A truncated error is less readable: `title` or moving errors to a dialog is a `ui-ux-designer` call (see Question 1).

**[14d] M2. The reason for `.timeline-row` on the clip-state selectors is untested (T1 shape blind spot).**
`timeline.css:21` `.timeline-row .timeline-item:has(.timeline-wave) { ... border-color: var(--a-edge); }` and `timeline.css:24` `.timeline-row .timeline-item.selected { border-color: var(--select); ... }`.
Both are specificity (0,3,0); `.selected` wins only because it is declared later (line 24 after 21). That is correct today, but order-dependent. The dev ruling says the prefix exists so audio clips get the state colours, yet `makeScene()` has only two video clips on `v1` (`timeline-helpers.ts:26-28`, the `a1` track is empty), and the e2e selects `clipA` (`workspace-layout.spec.ts:79`). Without the prefix `.timeline-item.selected` is (0,2,0), still beats the plain video rule (0,1,0), so the test passes with or without the audio fix: it would stay green if the audio branch broke (T2/T1). The same holds for `[data-invalid]` (`timeline.css:26`): its switch from `outline` to `border-color` has no test at all (`rg data-invalid tests` hits only the `drag-session` unit test).
Fix: add an audio clip (with waveform) to the layout spec scene, or a dedicated test, that asserts `border-top-color` amber when selected and red when `data-invalid` is set (also selected, where the later invalid rule wins; intended, say so in the comment).

## Low

**[14c] L1. Hover on a pressed toggle drops its accent fill (static specificity read, not rendered).**
`app.css:36` `.btn-ghost:not(:disabled):hover { background: var(--s3); color: var(--tx); }` is (0,3,0); `app.css:42` `button[aria-pressed="true"] { background: var(--accent-soft); ... color: var(--accent-tx); }` is (0,1,1). Snap/Ripple are now `btn-ghost` + `aria-pressed` (`TimelineControls.tsx:14`), so while hovered they show grey fill and white text with an accent border, and `:active` (0,2,1) overrides too. The same happens to the 14b flags (`timeline.css:13`, (0,2,0)). Fix: `.btn-ghost[aria-pressed="true"]:not(:disabled):hover` (and `.timeline-flag`) keep the accent colours. `app.css:42` is 14a's block, so route to the owner.

**[14c] L2. Mutant survives: order inside a group is not pinned.**
`toolbar-registry.ts:19` `here.filter((a) => a.group === group)`. Scratch mutant `.sort((x,y)=>x.id.localeCompare(y.id))` stays 4/4 green, because `test_groupToolbarActions_keeps_action_order_inside_a_group` feeds ids `a,b` already in id order and order 1,2 (T1). Use ids in non-alphabetical order, e.g. `z` order 1, `m` order 2. Killed mutants: default placement `?? 'timeline'` (4/4 red), keeping empty groups (1 red), group order swap (1 red).

**[14c] L3. `shortcut` strings are display-only copies of keymaps, nothing ties them.**
Verified no conflicts: `⌘N ⌘O ⌘S ⇧⌘S` (`use-project-shortcuts.ts:9-12`, bare meta, ignored while a modal is open), `⌘Z ⇧⌘Z S Delete` (`timeline-keymap.ts:23-30`; meta only handles `z`, bare `s`/Delete/Backspace need no meta or shift), transport uses Space/arrows with no modifiers (`transport-model.ts:38-42`). Drift risk (S4-like): changing a key in a hook leaves a wrong tooltip. Cheap guard: a unit test that feeds each declared `shortcut` to `resolveTimelineKey` / the project hook mapping. Not blocking.

**[14c] L4. `10px` island radius literal (`app.css:9`).** Dev flagged it; the token scale is 5/7/12/16. Acceptable per phase text; a future "no radius literal" test would flag one line.

**[14c] L5. Test hygiene.** `test_toolbar_at_window_width_1280_has_no_overflow` duplicates the `vi 1280` loop case (DRY). `toolbar-layout.spec.ts` is 189 lines (cap 200, V2). The en case swaps `.btn-label` text through a vi→en map built last-wins over all catalogs (`:31`); two vi labels with different en would silently pick one. Fine today (`missing` is asserted empty).

**[14d] L6. Test name vs measured size.** `test_workspace_at_1440x900_...` runs at about 805 px high on a 900 px display (`workspace-layout.spec.ts:20-25`, `:29-37`). Honest in the comment and the assertion is width only, so it is correct; but the plan's 38vh budget (342 px) is not what is measured. Rename to `..._at_1440_wide_...` or keep the note; ask `project-manager` to copy the 805 px note into the 14d phase file so the next reader of UI-06 sees it.

**[14d] L7. Trim handle stays hit target, and is hidden for keyboard-only users.** `timeline.css:34` `opacity: 0`; opacity does not affect hit-testing, proven by the `elementFromPoint` test (`workspace-layout.spec.ts:109-119`). Hover reveal is inside `(hover: hover) and (pointer: fine)` (`:36`), so touch has no reveal. Trimming is pointer-only today, so no keyboard regression, but AC-038 discoverability is left to 14h (dev's fallback 0.35).

## Tech debt
- `app.css:36-42` hover vs `aria-pressed` specificity (L1), owner 14a block.
- `timeline.css:21,24` equal-specificity pair resolved by source order; add the comment "keep after :has rule" or raise explicit specificity once M2's test exists.
- Zoom buttons stay text buttons (`TimelineControls.tsx:36-44`), inconsistent with the icon toggles; dev Q1 in 14c, `zin`/`zout` icons exist. Not a defect.

## Declined to judge
- Visual result of toolbar islands, toggles, selected+focused clip, trim reveal: no screenshot, no e2e run by me; the e2e computed-style assertions are the only evidence (read, not executed).
- Whether `en` layout is right in the real app: no locale switch exists, the en case is simulated by text swap.
- Keyboard-only trim discoverability (L7) and zoom buttons as icons: scope of 14h / follow-up, owner call.
- Export busy semantics (`aria-disabled` + inline 0.45, `Toolbar.tsx:39-41`): unchanged from an earlier task, matches `button:disabled` opacity 0.45, `toolbar-busy.spec` per dev passes; a busy button still gets hover/active background because those rules use `:not(:disabled)`; left as is.

## Checks against the focus list (clean items)
- `groupToolbarActions` (`toolbar-registry.ts:14-20`): groups in fixed order, empty dropped, within-group order = input order; `collectToolbarActions` sorts by `order` then `id` on a fresh array (`:11`), ids unique (throws on duplicate), so the result is stable. Global orders give project 1-4, insert 5/60, srt 61-62, export 6, edit 10/20 (toolbar) and 30/40 + 50-53 (timeline): correct left to right. A typo'd group would be dropped silently, but `group` is a TS union.
- Icon-only narrow (`app.css:13`, `Toolbar.tsx:25-37`): `aria-label` always = label; `title` = "label (shortcut)" when a shortcut exists, else label if `iconOnly`, else none (visible text is the name). `+ Track ...` keeps "+" in aria-label and drops it from visible text; accessible name still contains the visible text. Undo/Redo render no `.btn-label`. Narrow rule `(0,2,1)` equals `.toolbar button:not(.btn-ico)` `(0,2,1)` and wins by order (inside the media query, after): fine.
- Busy opacity: inline `opacity: 0.45` equals `button:disabled` 0.45; `aria-busy`/`aria-disabled`, click is a no-op while busy.
- Row-count e2e (`toolbar-layout.spec.ts:45-48`): centre clustering with a 2 px gap is robust to sub-pixel; under `flex-wrap: nowrap` rows is almost always 1, so the real guards are `scrollWidth <= clientWidth` and `toolbarHeight <= 48`; a wrap mutant would still split centres (fixed 48 px, stretched lines).
- Selected vs focus (`timeline.css:24,28`): selected = border + 1 px halo outside the border box; focus ring = outline 2 px with offset 2 px, so the halo sits in the 2 px gap and both show; the e2e pins both computed colours. `.timeline-item:focus-visible` equals the global `:focus-visible` (`app.css:49`).
- `.panel` padding `0 12px 8px` (`app.css:19`): every `.panel` consumer renders a 36 px `h2` (`Panel.tsx`, `InspectorPanel.tsx:16`), so no panel loses top spacing; `.statusbar .panel` (0,2,0) overrides to `padding: 0`; `preview.css`/`timeline.css` override only layout/overflow. Timeline scroll area is 24 px narrower; drag maths use element rects (phase `Non-functional`), not affected.
- Colour literals outside `tokens.css`: 0 in `src/renderer/**/*.css` (my `rg` over the colour regexes printed nothing). TS hits are rasterizer text-style data defaults (`default-styles.ts`, `rasterize-text.ts:56`, `TextStyleFields.tsx:9`), not UI colours, unchanged by 14c/14d.
- Files under 200 lines: largest in scope 189 (`toolbar-layout.spec.ts`), then 119, 78, 68, 60, 55, 39.
- `HEADER_WIDTH_PX = 160` and `HEADER_PX = 160` agree; unit test passes (ran).

## Positive observations
- RED evidence is real for 14d (148 vs 160; 6 of 7 e2e red on the old grid) and the dev says plainly which tests were guards, not RED.
- Pure `groupToolbarActions` split from the React part keeps the logic unit-testable; one component per action keeps `useBusy` hook order stable.
- Hit-target test uses `elementFromPoint`, not a CSS-value check.

## Recommended actions
1. Fix status bar overflow with ellipsis on the text spans plus a long-name/long-error e2e (M1); do not defer to 14h, it is a regression of containment.
2. Add an audio clip + `data-invalid` case to the layout e2e (M2) before 14f edits `timeline.css`.
3. Pin within-group order in the unit test (L2); fix hover vs pressed (L1).
4. `tester`: run the full `e2e:locked` as planned (not run by me).
5. `project-manager`: record the 805 px display note against UI-06 (L6).

## Questions for the user
1. A long project name or error in the 28 px status bar: ellipsis (dev Q1 proposed leaving it to the 14h review).
   - Khuyến nghị: truncate with ellipsis now (name: ellipsis + `title`); decide in the 14h `ui-ux-designer` review whether errors move out of the bar.
   - Hệ quả nếu chọn sai: if left, a 200-char name or a wrapped error adds a page scrollbar and can push Export/About off the bar; if truncated, a long error is cut and needs a hover to read.
   - Độ tin cậy: trung bình (static reasoning from `app.css:23-24`, `project/index.tsx:40-49`; not rendered).
2. Trim handle default opacity 0 vs 0.35 (dev Q2).
   - Khuyến nghị: keep 0 as the phase says; decide after the 14h usability session.
   - Hệ quả nếu chọn sai: new users miss the trim handles (AC-038); the fix is one CSS value.
   - Độ tin cậy: trung bình.
