# Design Guidelines

> Scope: the renderer UI (`src/renderer/`). Written from the code after P14 (P14d, updated after T-089, 2026-12-09). "Code" rules are what the files below do; "Guidance" rules come from the design reports `plans/20261111-2311-video-editor-mvp/reports/ui-ux-designer-261209-t075-icon-ui-refresh-demo.md` (T-075) and `ui-ux-designer-261207-t067-editor-ui-demo.md` (T-067 §4) and are not enforced by a test.

## Rules in one list
- Dark theme only. The single theme is `[data-theme="dark"]` in `src/renderer/app/tokens.css`, switched on by `<html data-theme="dark">` (`src/renderer/index.html`). There is no theme switch; a light theme is in the backlog. `tests/unit/renderer/app/design-tokens.test.ts` fails if `tokens.css` contains `[data-theme="light"]`.
- No colour literals (`#rrggbb`, `rgb(`, `rgba(`) in any renderer `.css` file except `tokens.css`; use `var(--token)`. Same test scans every `.css` under `src/renderer/`.
- No duration literals in `transition`/`animation` declarations outside `tokens.css`; use `--dur-fast`, `--dur-mid`, `--ease-out`. Same test.
- Contrast (checked by the same test on token pairs): text pairs >= 4.5:1, UI borders, focus ring and playhead >= 3:1 (pairs listed under "Contrast").
- UI font is the system stack `--font-ui`. Be Vietnam Pro is only for text drawn onto the video (`src/renderer/text-rasterizer/font-registry.ts`); the test fails if `app.css` names it.
- Icons: use `Icon` / `IconName` from `src/renderer/app/icons.tsx`; no emoji, no ad-hoc inline SVG.

## Tokens (`src/renderer/app/tokens.css`)
Add a token here, never a literal elsewhere. The test `REQUIRED_TOKENS` list requires every token below except `--lane-alt`, `--primary-hi`, `--glow`, `--stage-surround` and `--deck-tx2`.

### Surfaces and lines
| Token | Value | Use (from the CSS that reads it) |
|---|---|---|
| `--bg` | `#121110` | window and frame behind the floating panels (`app.css` `html, body, #root`, `.workspace`) |
| `--s1` | `#1C1B19` | panel, toolbar group, dialog, track header |
| `--s2` | `#252321` | button and field background |
| `--s3` | `#2F2C29` | hover |
| `--s-press` | `#3A3733` | `button:active` |
| `--lane`, `--lane-alt` | `#171615`, `#1A1918` | timeline lane background (`--lane` used in `timeline.css`; `--lane-alt` declared, no `.css` rule reads it yet) |
| `--line` | `#2E2B28` | dividers, toolbar and status bar edges |
| `--line-strong` | `#6E6961` | field border (needs >= 3:1) |
| `--panel-edge` | `rgba(255, 255, 255, .05)` | 1 px border of panels and toolbar groups |
| `--scrim` | `rgba(6, 5, 5, .62)` | modal overlay |
| `--glow` | `rgba(242, 181, 68, .10)` | declared; no `.css` rule reads it yet |

### Text
| Token | Value | Use |
|---|---|---|
| `--tx` | `#F2EFE9` | primary text |
| `--tx2` | `#BDB6AC` | secondary text, ghost button, panel `h2` |
| `--tx3` | `#A09A90` | `.muted` |

### Accent
| Token | Value | Use |
|---|---|---|
| `--primary` | `#F2B544` | `.btn-pri` background, range accent |
| `--primary-hi` | `#F8CB6E` | declared; no `.css` rule reads it yet |
| `--primary-hover` | `#F7C664` | `.btn-pri` hover |
| `--primary-press` | `#DFA136` | `.btn-pri` border and active |
| `--on-primary` | `#1E1606` | text on `--primary` |
| `--accent-tx` | `#F2B544` | amber as text (pressed toggle) |
| `--accent-soft` | `rgba(242, 181, 68, .14)` | pressed toggle background |
| `--accent-line` | `#8C6A2C` | pressed toggle border |
| `--select` | `#F2B544` | selected clip border and halo |
| `--playhead` | `#FF5B4F` | playhead line (>= 3:1 on `--bg`) |
| `--focus` | `#8AB4FF` | focus ring (>= 3:1 on `--s1`) |

### States
| Token | Value | Use |
|---|---|---|
| `--danger`, `--danger-bg`, `--danger-line` | `#FFA294`, `#3A1F1C`, `#6E3A33` | errors, invalid field border, invalid clip |
| `--warn`, `--warn-bg`, `--warn-line` | `#F5CF7A`, `#33291A`, `#6A5427` | warnings (export overwrite, relink mismatch) |
| `--ok`, `--ok-bg` | `#7FD1A8`, `#1B3329` | success (export done), info notice text |

### Clip kinds (timeline) and deck
| Token | Value | Use in `timeline.css` / `preview.css` |
|---|---|---|
| `--v-body`, `--v-edge` | `#2A4560`, `#6AA3D6` | video clip (default `.timeline-item`) |
| `--a-body`, `--a-edge` | `#1E4A3C`, `#52B892` | audio clip (`:has(.timeline-wave)`) |
| `--t-body`, `--t-edge` | `#553C26`, `#E09A5A` | text overlay (`.kind-textOverlay`) |
| `--s-body`, `--s-edge` | `#3F3566`, `#A892E6` | subtitle cue (`.kind-subtitleCue`) |
| `--item-tx`, `--wave`, `--gain-line` | `#F2EFE9`, `#86D3B0`, `#F2B544` | clip label (CSS) / waveform colour, read with `getComputedStyle` in `ClipWaveform.tsx` / gain line (no use found) |
| `--trim-handle` | `var(--select)` | the 3 px bar of a trim handle (`.timeline-trim::after`, see "Timeline canvas") |
| `--deck-bg`, `--deck-tx`, `--deck-tx2` | `#0E0D0C`, `#F2B544`, `#A09A90` | timecode display (`.preview-timecode` reads `--deck-bg`, `--deck-tx`; `--deck-tx2` unused) |
| `--video-black` | `#000000` | preview stage and canvas; also the clip-label shadow |
| `--stage-surround` | `#0B0A0A` | declared; no `.css` rule reads it yet |

Clip state (`timeline.css`): selected = `--select` border + 1 px halo; keyboard focus = 2 px `--focus` outline; both show at once. Locked = `cursor: not-allowed`, opacity 0.7. Invalid (`data-invalid`) = `--danger` border, opacity 0.8.

### Shadows
`--shadow-panel` (panel, toolbar group), `--shadow-pop` (dialogs: export, relink, project, about).

### Shape, motion, spacing, font
| Token | Value | Use |
|---|---|---|
| `--r-sm` / `--r-md` / `--r-lg` / `--r-xl` | `5px` / `7px` / `12px` / `16px` | field and clip / button and lane / panel / dialogs (export, relink, project, about) |
| `--dur-fast` | `120ms` | colour, border, shadow transitions on buttons and fields |
| `--dur-mid` | `180ms` | dialog pop-in |
| `--ease-out` | `cubic-bezier(.2, .8, .2, 1)` | all easing |
| `--gutter` | `8px` | gap between floating panels and from the window edge |
| `--font-ui` | `-apple-system, BlinkMacSystemFont, "SF Pro Text", "Helvetica Neue", "Noto Sans", sans-serif` | all UI text |

### Contrast pairs the test enforces
Text >= 4.5:1: `--tx`, `--tx2`, `--tx3` on `--s1` and `--s2` (`--tx` also in the list on both); `--on-primary` on `--primary`; `--accent-tx` on `--s1`; `--danger` on `--danger-bg`; `--warn` on `--warn-bg`; `--ok` on `--ok-bg`; `--deck-tx` on `--deck-bg`. UI >= 3:1: `--line-strong` on `--s1`, `--focus` on `--s1`, `--playhead` on `--bg`. A new colour pair used for text must be added to the test list.

## Controls (`src/renderer/app/app.css`)
- Default `button`: `--s2` background, `--line` border, `--r-md`, padding 4px 10px, text `--tx`. Disabled: opacity 0.45.
- `.btn-ghost`: transparent background and border, text `--tx2`. The default for toolbar and timeline buttons (`Toolbar.tsx`).
- `.btn-pri`: `--primary` background, `--primary-press` border, `--on-primary` text, weight 600. One per toolbar (see Toolbar).
- `.btn-ico`: 28 x 28 px square, no padding. The element must carry an `aria-label`; `Toolbar.tsx` always sets `aria-label` and a `title` (with the shortcut when the action has one).
- Hover applies only under `@media (hover: hover) and (pointer: fine)`: `--s3` (ghost text becomes `--tx`; primary becomes `--primary-hover`). Active: `--s-press` (primary: `--primary-press`).
- Toggle: native `button[aria-pressed="true"]` gets `--accent-soft` background, `--accent-line` border, `--accent-tx` text. Clips are `role="button"` divs with their own selected look, so they are excluded.
- Fields (`input` text and number, `select`, `textarea`): `--s2` background, `--line-strong` border, `--r-sm`. `input[type='range']` uses `--primary` as `accent-color`.
- Invalid state: set `aria-invalid="true"`; the border becomes `--danger`. The selector list matches the field rule's specificity on purpose.
- Focus: `:focus-visible` draws a 2 px `--focus` outline, offset 2 px; fields use offset 1 px. Do not remove it.
- Transitions: background, border, colour and box-shadow in `--dur-fast` with `--ease-out` on `button, input, select, textarea`. Guidance (T-067 §4): no `transition: all`.
- Dialogs (`role="dialog"` or `alertdialog` with `aria-modal="true"`): `dialog-in` animation, 180 ms (`--dur-mid`), opacity 0 to 1 and scale .97 to 1.
- Reduced motion: under `prefers-reduced-motion: reduce`, `*, *::before, *::after` get `transition: none !important; animation: none !important`. The `!important` is needed because control and dialog rules are more specific than `*`; the behaviour is checked in `tests/e2e/app/ui-controls-states.spec.ts`.

## Icons (`src/renderer/app/icons.tsx`)
- Render with `<Icon name={...} />`; the type `IconName` lists the 36 shapes (among them `settings`, the gear of the Settings button, and `film`, `music`, `text`, `cc`, the add-track buttons' icons below 1280 px) and `ICON_PATHS` holds their drawings. A new icon is a new `IconName` member plus an `ICON_PATHS` entry (the test `tests/unit/renderer/app/icons.test.ts` requires a non-empty path for each name and no fill colour literal in the paths).
- Grid: `viewBox="0 0 16 16"`, size prop `16` (default) or `20`, `currentColor` so the button's text colour tints the icon.
- Stroked by default: `fill="none"`, 1.5 px stroke, round caps and joins. Filled only the transport shapes in the `FILLED` set: `play`, `pause`, `back`, `fwd` (`fill="currentColor"`, no stroke). Everything else is a line drawing.
- Decorative: the SVG is `aria-hidden`; the button holding it owns the accessible name. `data-icon` carries the name (e2e reads it).
- Inline SVG, so the CSP needs no change. Drawings come from `design/refresh/editor-ui-refresh-demo.html` (T-075).
- `Toolbar.tsx` (`visibleLabel`) drops a leading "+" from the visible label of every action; the accessible name and tooltip keep it. The four add-track actions (`timeline/toolbar-actions.ts`) use `film` (video), `music` (audio), `text`, `cc` (subtitle) with `iconOnly: 'narrow'`: below 1280 px only the icon shows (28 px button), from 1280 px the label "Track video" etc. shows too.

## Layout
### Window frame (`app.css`)
`.app-shell` is a 3-row grid: toolbar (auto), workspace (1fr), status bar (auto).

### Floating panels (P14d)
- `.workspace` sits on `--bg`; panels are `.panel` blocks (`--s1`, 1 px `--panel-edge`, `--r-lg`, `--shadow-panel`, padding 0 12px 8px) `--gutter` (8 px) apart and from the window edge (padding 0 8px 8px under the toolbar).
- Columns: `clamp(224px, 19vw, 288px)` (media bin) / `1fr` (preview) / `clamp(280px, 22vw, 336px)` (inspector). Rows: `1fr` / `clamp(236px, 38vh, 344px)` (timeline, spans all columns).
- Panel `h2`: 36 px high, 15 px, weight 600, `--tx2`.
- Status bar: 28 px, 12 px text, data only: it holds lasting state (the project name with its "chưa lưu" mark, the autosave-failed text in `project/index.tsx`), not one-shot errors (those are toasts, see "Settings dialog and toasts"). Its `.panel` children lose background, border and shadow, and their `h2` is hidden; the region name stays as `aria-label` on each `<section>` (`Panel.tsx`).
- Timeline track header: 160 px (`HEADER_WIDTH_PX` in `src/renderer/features/timeline/timeline-view-model.ts`); header flag buttons are 24 px. Track heights (`TRACK_HEIGHT_PX`): video 64, audio 48, text 36, subtitle 36.
- Check: `tests/e2e/app/workspace-layout.spec.ts`.

### Toolbar (P14c, `app.css`, `Toolbar.tsx`, `toolbar-registry.ts`)
- One row, 48 px high, `flex-wrap: nowrap`, 8 px gap. Title first, then groups.
- Groups are "islands": `.toolbar-group` (`role="group"`, `aria-label` from `toolbar.group.<name>`), `--s1`, `--panel-edge` border, 10 px radius, 3 px padding, 2 px gap; buttons inside are 28 px high.
- Group order, left to right (`GROUP_ORDER`): `project`, `edit`, `insert`, `srt`, `export`. A group with no action is not rendered. The `export` group is pushed to the right end (`margin-left: auto`).
- Actions are contributed as `ToolbarAction` objects (`toolbar-action-types.ts`): a feature adds `src/renderer/features/<name>/toolbar-actions.ts` with a default-exported array; there is no central button list. `placement: 'timeline'` puts the action on the timeline control bar, flat, outside the toolbar (split, delete and "+ track" are there).
- Primary button rule: `variant: 'primary'` renders `.btn-pri`; the only such action is `export.open` ("Xuất video"), so the toolbar has exactly one `.btn-pri`, in the export group. Everything else is `.btn-ghost`. Check: `test_toolbar_has_exactly_one_primary_button_export` in `tests/e2e/text/toolbar-layout.spec.ts`.
- `iconOnly: 'always'` renders a `.btn-ico` with no label (undo, redo). `iconOnly: 'narrow'` hides `.btn-label` below 1280 px (`max-width: 1279px`) and keeps `aria-label` and `title`.
- A busy action stays focusable: `aria-disabled` + `aria-busy`, opacity 0.45, click does nothing (not `disabled`, which would drop keyboard focus).

### Timeline canvas (`src/renderer/features/timeline/timeline.css`, T-089)
- Z-order inside the canvas, low to high: selected or keyboard-focused clip 1 < trim handle 2 = playhead 2 < crossfade X 3 < sticky track header 4. The header (`.timeline-header`, `position: sticky`) must stay above anything scrolled under it.
- A `.timeline-lane` has no `z-index`, so it is not a stacking context. Reason (comment in `timeline.css`): a clip dragged onto another track keeps z 1 and must paint above that track's clips; a lane with its own context would put it below them. Check: `tests/e2e/timeline/timeline-paint-order.spec.ts` (clip dragged onto another track's clip is topmost; the header is above a scrolled X).
- Trim handle (`.timeline-trim`): an 8 px hit area, `opacity: 0` at rest. It shows (`opacity: 1`) when the clip is selected, or on hover under `(hover: hover) and (pointer: fine)`. Visible form: a 3 px `--select` bar (`::after`, 40 % of the clip height). Contrast of `--select` on the clip body tokens `--v-body`, `--a-body`, `--t-body`, `--s-body` is 5.41, 5.46, 5.57, 6.0 (computed 2026-12-09; not in `design-tokens.test.ts`), above the 3:1 bar for UI.
- Crossfade X (`CrossfadeMarker.tsx`, `.timeline-xfade`): a `<button>` of the lane, not a child of a clip (a clip clips its overflow, so the focus ring would be cut). `TrackRow.tsx` renders it right before the clip it fades into (clip B), so Tab order is A, X, B. `left` = B's start, width = the overlap but never wider than B, at least 12 px (`min-width`). Video tracks only (`addFades` in `timeline-view-model.ts` sets `crossfadeIn` only when `kind === 'video'`).
- The X exists only while the crossfade is in force: the two clips on one track overlap by exactly the crossfade duration (store rule D5, `crossfadeInForce` in `src/shared/transition-geometry.ts`). Once an edit breaks that (for example moving B), the crossfade is stale and the X disappears; undo brings it back. Check: `tests/e2e/timeline/crossfade-marker-edits.spec.ts`.
- Timeline controls stay on one row (`flex-wrap: nowrap`; they wrap only while a refused-edit notice shows). Zoom is two icon buttons (`zin`, `zout`).

### Settings dialog and toasts (`features/settings/`, `features/notifications/`, T-085, T-089)
- Settings dialog (`SettingsDialog.tsx`): `role="dialog"`, `aria-modal="true"`, opened by the icon-only gear button of the toolbar's project group. Fields: language (select, vi / en), cache limit in GB (text input, `inputMode="decimal"`) with the usage line and a "Clear cache" button, autosave interval in seconds (text input, whole number), default export quality (select). Every change is saved at once through `settings:set`; text fields commit on Enter or blur.
- Limits: cache limit 1 to 1024 GB (`MIN_CACHE_LIMIT_GB`, `MAX_CACHE_LIMIT_GB`), autosave 1 to 30 s (`settings-model.ts`). The 1 GB floor is a UI rule only: main still accepts 0, and a stored value below 1 GB is shown as is.
- Each text field has its own draft and invalid flag. Saving one field resets only that field's draft; another field's invalid draft stays as typed and flagged.
- Invalid value: `aria-invalid="true"`, nothing is sent, and a sentence with a `warn` icon (`.settings-error`, `--danger`, `role="alert"`) appears under the field. The input's `aria-describedby` lists the error id first, then the hint id. A red border alone is not enough (colour only).
- One-shot errors go to a toast (`pushError(code)` from `notifications/notify-store`), not to the status bar; the status bar holds lasting state only. Failures of opening a project (path or dialog), saving, save as and recovery use it (`openProjectPath`, `openProjectFromDialog`, `saveProjectAs`, `recoverProject` in `project/project-actions.ts`). A failed settings save puts the stored value back and raises a toast.
- Toast rules (`notify-store.ts`, `ErrorToast.tsx`): at most 3 (the oldest is dropped); the same error code is deduped, showing one toast and restarting its timer; 8 s (`TOAST_MS`); the timer pauses while the pointer is over the toast or focus is inside it and then runs for the time it had left; text is looked up from the code, so a language switch re-renders it.
- Toast markup: a `role="region"` stack labelled `notify.region`, each toast `role="alert"`, with a named close button. Not modal. When a toast that held focus goes away, focus returns to the element focused before it, else to the first enabled button of `[role="toolbar"]`, never `<body>`.
- Checks: `tests/e2e/settings/settings-drafts-and-errors.spec.ts`, `tests/e2e/app/toast-pause-and-focus.spec.ts`, `tests/unit/renderer/notifications/notify-store.test.ts`.

### Export dialog buttons (`ExportDialog.tsx`)
Button order is "Đóng" (`export.close`), then the primary "Xuất" (`export.start`, `.btn-pri`). The overwrite confirmation (yes / no, `role="alertdialog"`) is a separate block rendered before them.

## Typography and spacing (guidance, T-067 §4)
Not enforced; the code mostly follows it.
- Root font size is 13 px (`:root` in `app.css`). Type scale 11 (meta, clip label, ruler tick text `.timeline-tick`) / 12 (labels, small buttons) / 13 (body) / 15 (panel headings) / 22 weight 500 (timecode, `.preview-timecode`). Nothing below 11 px. Numbers that change use `font-variant-numeric: tabular-nums`. `line-height: 1.4` (`app.css`) keeps Vietnamese stacked diacritics from clipping.
- Spacing steps 4 / 8 / 12 / 16 / 24 / 32 px. Only `--gutter` (8 px) is a token.
- Sizes: button 28 px, small button 24 px, panel header 36 px, toolbar 48 px, status bar 28 px.
- Invalid fields change the border colour and keep the focus ring.
- Motion: colour, border and text only, 120 ms; no animation for repeated daily actions. The playhead moves in real time because it is content.
- Keyboard shortcuts shown in tooltips are those in each action's `shortcut` field (for example `⌘S` in `project/toolbar-actions.ts`).
- Transport buttons are the exception: their tooltips come from the `preview.playTitle`/`pauseTitle`/`stepBackTitle`/`stepForwardTitle` locale keys (Space, ←, →, matching `preview/transport-model.ts`); `aria-label` keeps the plain label.

## Not covered
- Light theme: not implemented (backlog). T-075 §3 holds proposed light values; they are not in code.
- Tokens declared but unused by any `.css` rule: `--lane-alt`, `--primary-hi`, `--glow`, `--stage-surround`, `--deck-tx2`, `--gain-line` (`rg` over all of `src/` outside `tokens.css` finds no use, 2026-12-09).
