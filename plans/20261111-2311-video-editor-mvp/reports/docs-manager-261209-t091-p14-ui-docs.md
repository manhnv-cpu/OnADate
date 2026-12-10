## Summary
- Report: /Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/reports/docs-manager-261209-t091-p14-ui-docs.md
- Mode: update · Repo: /Users/nguyenvanmanh/AI-Workspace/src/OnADate (no git run)
- Docs changed: docs/design-guidelines.md (145 -> 166 lines), docs/DEVELOPMENT_GUIDELINES.md (60 -> 61 lines)
- Gaps / stale: see "Còn lại"

## Đã thay đổi
docs/design-guidelines.md
- Tokens intro: REQUIRED_TOKENS exception list corrected (was "except `--trim-handle`"; now except `--lane-alt`, `--primary-hi`, `--glow`, `--stage-surround`, `--deck-tx2`).
- `--trim-handle` row: `var(--select)`, 3 px bar.
- Icons: "35 shapes" -> 36, with gear (`settings`) and `film`/`music`/`text`/`cc` for add-track buttons below 1280 px. The "+ is dropped only for `plus`" bullet rewritten: `visibleLabel` drops it for every action; add-track icons and the 1280 px rule.
- Layout/status bar: holds lasting state only, one-shot errors are toasts.
- Typography: root 13 px; ruler tick text 11 px.
- New section "Timeline canvas": z-order, lane without stacking context and why, trim handle, crossfade X (placement, video only, min 12 px, stale rule D5), controls one row, zoom icons.
- New section "Settings dialog and toasts": fields, limits (cache 1-1024 GB UI floor, autosave 1-30 s), per-field drafts, error text + aria-describedby, toast rules (max 3, dedupe, 8 s, hover/focus pause, focus return, role=region/alert).
- New section "Export dialog buttons": Đóng, then Xuất (`.btn-pri`).

docs/DEVELOPMENT_GUIDELINES.md
- Testing list: new rule: negative controls / mutants on scratch copies (unit) or behind an env flag (e2e), never an in-place edit of the real file in the shared checkout; reason: parallel builds may bundle the reverted code.

## Đã kiểm chứng
- Root 13 px: `src/renderer/app/app.css:2`. Ruler 11 px: `features/timeline/timeline.css:20` (`.timeline-tick`).
- Icons: `app/icons.tsx:4-7` `IconName` union, 36 members counted by script; `settings` in union; `timeline/toolbar-actions.ts:11-14` icons film/music/text/cc, `iconOnly: 'narrow'`; `timeline.css:7` and `app.css:13` narrow rule at max-width 1279px; `app/Toolbar.tsx:17-18` `visibleLabel` strips leading "+" for all actions.
- Z-order: `timeline.css:28` (selected z 1), `:32` (focus z 1), `:38` (trim z 2), `:46` (playhead z 2), `:58` (xfade z 3), `:13` (header z 4), comment `:47` (lane not a stacking context, why); no `z-index` on `.timeline-lane` (rg over the file).
- Trim: `timeline.css:38-43` (8 px, opacity 0, shown when selected or on hover under hover:hover); `:39` 3 px bar, 40 % height; `app/tokens.css:30` `--trim-handle: var(--select)`. Contrast computed by me with the WCAG formula: 5.41 / 5.46 / 5.57 / 6.0 on --v/--a/--t/--s-body. Not in `design-tokens.test.ts` (REQUIRED_TOKENS lines 26-37 only check presence).
- Crossfade X: `CrossfadeMarker.tsx` (button, left = B start, width = min(clip, overlap)); `TrackRow.tsx:57-58` rendered before the clip; `timeline.css:58` `min-width: 12px`; `timeline-view-model.ts:47` video only; `shared/transition-geometry.ts:18-20` `crossfadeInForce`, header comment D5. Stale-then-disappears and undo-returns: from fix-round-1 report (`crossfade-marker-edits.spec.ts` exists); I did not run it.
- Settings: `settings/SettingsDialog.tsx` (fields, `describedBy`, `FieldError` role=alert, per-field `save(patch, field)`, Escape, role=dialog aria-modal); `settings-model.ts:5-12` limits; `settings.css:9` `.settings-error`; `settings/toolbar-actions.ts:5` gear, project group, icon-only; `settings/locales/en.json` hint/error sentences.
- Toasts: `notifications/notify-store.ts` (MAX_TOASTS 3, TOAST_MS 8000, dedupe, hold/release, oldest dropped); `ErrorToast.tsx` (role region + alert, hover/focus hold, `restoreFocus` to previous or first `[role="toolbar"] button:not(:disabled)`); `project/project-actions.ts:78,89,101,111,132` `pushError`; `project/index.tsx:28-52` status bar shows name, unsaved mark, autosave-failed only.
- Export: `export/ExportDialog.tsx:84-100` close then `.btn-pri` start; `export/locales/vi.json:13-14` "Xuất" / "Đóng".
- Test files named in the doc exist (`ls`): settings-drafts-and-errors, toast-pause-and-focus, notify-store.test.ts, timeline-paint-order, crossfade-marker-edits.

## Chưa kiểm chứng
- No test or e2e run (docs-only task); the pass counts and the "undo brings the X back" behaviour rest on the T-089 fix-round-1 report.
- Only first 100 lines or so of each report were read in part (output was truncated once; the missing middle was re-read by section). Reviewer L4 text read via `rg` hits, not whole.
- Whether the Settings overlay/dialog uses `--shadow-pop`/`--r-xl` like the other dialogs: not checked, so the token table's "dialogs" lists are unchanged.

## Còn lại
- `docs/design-guidelines.md` line 3 still says "Written from the code after P14d"; not reworded (surgical rule). The "Not covered" list of unused tokens is unchanged; `--trim-handle` is now used and was never in it.
- Changelog/roadmap rows for P14 UI changes belong to project-manager.
- Low 13 (toast overlap, no ⌘, shortcut) and the English layout at 1100 px with 13 px root are not documented as they are unmeasured/not done.

## Open questions
1. Should the doc's "Not covered" section list the known gaps (English 1100 px layout unmeasured; ⌘, shortcut for Settings absent)?
   - Khuyến nghị: không, chờ đo/quyết định rồi mới ghi; hiện chỉ ghi điều code làm.
   - Hệ quả nếu chọn sai: người đọc có thể tưởng bố cục EN 1100 px đã được kiểm.
   - Độ tin cậy: trung bình (60%).
