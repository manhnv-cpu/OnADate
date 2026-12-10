## Summary
- Report: /Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/reports/fullstack-developer-261209-t089-p14-ux-fix-round.md
- Phase: T-089 P14 UI review fix round · Plan: plans/20261111-2311-video-editor-mvp · Status: completed (Low 13 left open on purpose)
- Tasks: High 1 done · High 2 done · High 3 done · High 4 done · Medium 5 done · Medium 6 done · Medium 7 done · Medium 8 done · Medium 9 done · Medium 10 done · Low 11 done · Low 12 done · Low 13 not started (toast overlap, no ⌘, shortcut: not trivial) · zz spec gating done
- Files changed: see "Đã thay đổi" below, all within OWNED: yes (src/main, src/shared, scripts, package.json, dist, docs untouched; IPC_CONTRACT_VERSION still 4). I did not run git (rule of this task), so ownership is by the file list I edited, not `git status`.
- Typecheck: `npm run typecheck` exit 0 · Tests: `npx vitest run --project unit` exit 0, 232 files / 1973 passed, 0 failed · e2e: `npm run e2e:locked` (whole tests/e2e) exit 0, 256 passed, 4 skipped (the zz screenshot spec), 0 failed · Lint: `npm run lint` exit 0 · Not run: gate:release, golden, perf (no build config touched; golden/perf are T-088's)
- RED evidence: unit run before the code, 11 failed (`holdToast`/`releaseToast` missing, min 1 GB, toast on save error); e2e run before the code, 19 failed of 27 (`red-e2e.txt`), e.g. test_crossfadeMarker_focus_ring_is_not_clipped_by_any_ancestor, test_timelineControls_at_1100px_in_vi_are_one_row_with_nothing_cut, test_appCss_root_font_size_is_13px…, all 8 settings/toast ones → all pass after
- Contract: none crossing layers. `settings-model.ts` gains `MIN_CACHE_LIMIT_GB = 1` (UI only). `notify-store.ts` gains `holdToast/releaseToast(id, 'hover'|'focus')`. `ProjectUiState.error` removed (renderer-only).
- Rulings: see below
- Needs outside OWNED: docs/design-guidelines.md update (13 px root, trim bar = `--select`, status bar holds no one-shot errors, toast rules) → docs-manager
- Unblocks: T-088 tester re-run of renderer e2e; docs-manager
- Deferred / known gaps: Low 13; add-track buttons all show the same "+" icon below 1280 px (see questions)

## Đã thay đổi
Source (src/renderer):
- app/app.css: `:root` font-size 13 px; `.statusbar .panel.about { margin-left: auto }` (Low 12).
- app/tokens.css: `--trim-handle: var(--select)` (was white 12 %).
- timeline/timeline.css: controls `nowrap` (wrap only while a notice shows), narrow-window icon-only rule for `.timeline-controls`, lane is its own stacking context (`z-index: 0`, so the X cannot rise above the sticky header), ruler tick 11 px, trim = 8 px hit area + 3 px `::after` bar (30 %..70 % height) shown on hover/selected, `.timeline-xfade` top 24 px / height 32 px.
- timeline/CrossfadeMarker.tsx (new): the X, a lane button at B's start, same aria-label/testid, new `data-to-clip-id`. Only pointerdown is stopped.
- timeline/TrackRow.tsx: renders the marker right before the clip it fades into (Tab order A, X, B). FadeMarkers.tsx: wedges only. TimelineItemView.tsx: dropped the `e.target !== e.currentTarget` guard.
- timeline/TimelineControls.tsx: zoom = icon buttons (`zin`/`zout`, `btn-ghost btn-ico`, aria-label + title, testids kept). timeline/toolbar-actions.ts: 4 add-track actions `iconOnly: 'narrow'`.
- notifications/notify-store.ts: hold/release with remaining-time bookkeeping. notifications/ErrorToast.tsx: hover + focus hold, focus return (previous element, else first enabled toolbar button).
- project/project-actions.ts: every one-shot failure is `pushError(code)`; `describeError` and `projectUi.error` removed. project/index.tsx + project.css: name span (ellipsis) + non-shrinking amber-dot "chưa lưu" span. project/locales: `project.error.*` removed (toast uses `notify.error.*`).
- settings/SettingsDialog.tsx: `save(patch, field)` resets only that field's draft/flag; `FieldError` (icon + sentence, `role=alert`, in aria-describedby). settings-model.ts: min 1 GB. settings.css: `.settings-error`. settings/locales: hint "Từ {min} đến {max} GB" + two error sentences (vi/en).
- export/ExportDialog.tsx: buttons Đóng then Xuất, Xuất `btn-pri`.

Tests:
- New: tests/e2e/timeline/{crossfade-marker-placement,timeline-controls-layout}.spec.ts, tests/e2e/app/{ui-review-fixes,toast-pause-and-focus}.spec.ts, tests/e2e/settings/settings-drafts-and-errors.spec.ts.
- Unit extended: notifications/notify-store.test.ts (5 new), settings/settings-model.test.ts (min 1 GB), project/project-actions.test.ts (toast, 2 cases).
- Updated where structure/behaviour forces it: statusbar-overflow.spec.ts (project error test now asserts the toast; name-cut measured on `.project-name`; +2 tests), fade-markers.spec.ts (marker lookup, Tab from A), settings.spec.ts (marker lookup), settings-fields.spec.ts (mouse away before waiting for the toast to expire: a toast under the pointer now waits), modal-focus-trap-export.spec.ts (last stop is now export-start).
- zz-ui-review-screens.spec.ts: `test.skip` unless `BETO_UI_SCREENS=1` and `BETO_UI_SCREENS_DIR=<abs dir>`; no hard-coded path. Verified both ways: skipped in the full run, 4 passed when enabled (output in scratchpad/t089/screens).

## Đã kiểm chứng
- Commands (cwd REPO): `npm run typecheck` 0 · `npm run lint` 0 · `npx vitest run --project unit` 0 (1973 passed) · `npm run e2e:locked` 0 (256 passed, 4 skipped) · `BETO_UI_SCREENS=1 BETO_UI_SCREENS_DIR=…/scratchpad/t089/screens npm run e2e:locked -- tests/e2e/zz-ui-review-screens.spec.ts` 0 (4 passed). Logs: scratchpad/t089/{red-unit,red-e2e,green-e2e-full,zz-run,unit-4}.txt.
- Design-tokens guard (every token used, no colour literal outside tokens.css) passes in the unit run.
- Type-safety scan of the 14 changed TS/TSX source files: 0 findings.
- Screens 02-clips-selected-1100.png and 08-focus-xfade-lane.png (scratchpad/t089/screens): one control row, X below the label, full focus ring, amber trim bar.
- Contrast (computed): `--danger/--s1` 8.89 (error sentence), `--select/--v-body` 5.41 (trim bar), `--accent-tx/--bg` 10.30 (unsaved mark).

## Chưa kiểm chứng
- Hover resume after leave and the "restore focus" path when Chromium does fire `blur` on node removal: unit tests cover the timer maths; e2e covers focus hold 8.5 s + Enter + return, pointer hold 8.5 s. The case "user clicks empty space, toast later expires" was reasoned, not run.
- Window-blur pause (review suggested, PM did not ask): not done.
- gate:release, golden, perf: not run.
- Crossfade X while its clip B is being dragged: the preview moves only B, the X stays until commit (not tested, no regression test existed for it).
- Real-device 1x display of the gear icon, English layout at 1100 px with the new 13 px font: only VI measured.

## Còn lại
- Low 13: toast over track area / more toasts, and ⌘, shortcut for Settings: not done (not trivial, needs a shortcut decision).
- Below 1280 px the four "+ Track" buttons are four identical "+" icons (distinguished only by tooltip/name).
- docs-manager: design-guidelines.md items listed above.

## Rulings
- Ruling: toast restore target = element focused before the toast, else first enabled `[role=toolbar] button` · because PM Q3 says "previous focus or the toolbar" · cost if wrong: one-line change in `restoreFocus`.
- Ruling: the X keeps `left = B.start`, width = overlap (min 12 px), not centred as in the demo · because fade-markers.spec "12 px minimum" and the data model (X belongs to B's start) · cost if wrong: only CSS/inline style.
- Ruling: `.timeline-lane` gets `z-index: 0` · because a lane child with z-index 3 would otherwise paint over the sticky header (z 3, earlier in DOM) when scrolled · cost if wrong: if something relied on lane children rising above the playhead (z 2): the X now sits under the playhead line, which has pointer-events none.
- Ruling: status "chưa lưu" has no "—" and a space is the separator; title = `name chưa lưu` · because e2e compares textContent with title and flex children need no punctuation · cost if wrong: text tweak.
- Ruling: `.timeline-controls:has(.timeline-notice)` may wrap · because a refused-edit notice is long and nowrap would push zoom off screen · cost if wrong: notice row looks 2-line.
- Ruling: project-actions imports `pushError` from `notifications/notify-store`, not the index · because the index pulls ErrorToast.tsx (needs `window`) into node unit tests · cost if wrong: none.
- Ruling: toast pointer hold uses pointerenter/leave; a closed toast's replacement under a resting pointer waits until the pointer moves · because that is the stated behaviour (hover pauses) · cost if wrong: one e2e (settings-fields) already adapted.
- Ruling: cache-limit UI floor applies to typed values only; a stored value below 1 GB (e.g. set via IPC) still displays as is and is not rewritten · because Q4 says UI validation only · cost if wrong: user retyping the same sub-1 GB value gets the error sentence.

## Open questions
1. Four identical "+" icons for the add-track buttons below 1280 px: give each a distinct icon (video/audio/text/subtitle: `film`, `music`, `text`, `cc` already exist) or keep "+" with tooltip?
   - Khuyến nghị: dùng icon riêng (`plus` ghép loại track) trước bản 0.1.0; làm ở lượt nhỏ sau.
   - Hệ quả nếu chọn sai: giữ nguyên thì người dùng cửa sổ hẹp phải rê chuột mới biết nút nào thêm track gì; đổi icon thì tốn thêm 1 test layout.
   - Độ tin cậy: trung bình (chưa có phản hồi người dùng thật).
2. Pause the toast timer also when the window loses focus (review suggested; PM Q3 listed hover + focus only)?
   - Khuyến nghị: chưa làm; thêm khi có phản ánh, vì cần `window blur/focus` và test thêm.
   - Hệ quả nếu chọn sai: người chuyển cửa sổ khác có thể bỏ lỡ toast sau 8 s.
   - Độ tin cậy: trung bình.
3. The X marker stays put while clip B is dragged (preview only moves B). Accept until commit?
   - Khuyến nghị: chấp nhận; sau commit nó nhảy đúng vị trí, và crossfade có thể đổi/mất khi kéo.
   - Hệ quả nếu chọn sai: nếu muốn X đi theo, phải ghi thêm vào DOM trong `use-timeline-drag.ts` (code kéo, rủi ro cao hơn).
   - Độ tin cậy: trung bình-cao.

---

## Fix round 1 (review: code-reviewer-261209-t089-ux-fix-round-review.md)

### Summary
- Status: completed. M1, M2, L1, L2, L4, L5 and PM Q1 (distinct add-track icons) done. Not doing, per PM: L3 (accepted), L6 / window-blur pause, X moving only on drag commit.
- Typecheck `npm run typecheck` exit 0 · Lint `npm run lint` exit 0 · Unit `npx vitest run --project unit` exit 0, 232 files, 1976 passed, 0 failed · E2E `npm run e2e:locked` (whole tests/e2e) exit 0, 262 passed, 4 skipped (zz spec), 0 failed · zz with a relative `BETO_UI_SCREENS_DIR` (`relative-shots`): exit 0, 4 skipped, no folder created.
- Logs: scratchpad/t089/r1-*.txt. Same OWNED as before; no git run.

### Đã thay đổi
- M1: removed `.timeline-lane { z-index: 0 }`; `.timeline-header` is now z 4 (X z 3, trim z 2). A comment in timeline.css records the order and why a lane is not a stacking context.
- M2 e2e: new `tests/e2e/timeline/crossfade-marker-edits.spec.ts` (3 tests: ripple-delete shifts A and B together, X follows B by exactly 100 px, same width, and returns on undo; moving B 1 s breaks the overlap so the X disappears, undo brings it back at B's start; trimming A's IN edge leaves the X put, also after undo). Note: any single move of B breaks "overlap = duration", so the X vanishes by the stale rule, not by following; the ripple case is the one that proves "follows".
- M2 unit: `project-actions.test.ts` +3 cases (`dialog:openProject` failure, `dialog:saveProject` failure, `project:recover` failure) and the IO_PERMISSION_DENIED → Save As case now also asserts the toast.
- M1 e2e: new `tests/e2e/timeline/timeline-paint-order.spec.ts` (clip dragged onto another track's clip is topmost via `elementFromPoint` and has `data-invalid`; X scrolled under the sticky header: the header is on top).
- L1: hover test now waits 6 s after the pointer leaves and expects the toast still there, then gone within 3 s more (resume proven, 8 s upper bound). Test takes about 17 s.
- L2: `ErrorToast.tsx` clears `before.current` after restoring, and sets it to null when a toast is focused with no previous element. New e2e `test_toast_second_toast_focused_from_nowhere_does_not_send_focus_back_to_the_element_of_the_first_one`.
- L4: stale comment in `statusbar-overflow.spec.ts` now names `autosaveFailed`. L5: `zz-ui-review-screens.spec.ts` is enabled only when `BETO_UI_SCREENS_DIR` is absolute (`path.isAbsolute`); otherwise skipped with a reason.
- PM Q1: add-track actions use `film` / `music` / `text` / `cc`; aria-label, title and testid unchanged. `Toolbar.tsx` `visibleLabel` now always drops a leading "+" (the icon is the cue), so the visible text at ≥1280 px is "Track video" as before. Layout spec updated to assert one icon per kind below 1280 px and the label text at 1440 px.

### Đã kiểm chứng
- RED before the fix (scratchpad/t089/r1-red-e2e.txt): the drag paint-order test failed (topmost element was clip C, invalid false), the icon test failed. Step 1 (lane z-index removed, header still z 3): drag test green, header-vs-X test RED (r1-step1-e2e.txt). Step 2 (header z 4): both green.
- L2: RED shown by temporarily putting the old two lines back into ErrorToast.tsx (my own change; sha256 of the fixed file `9f28607c…8e36` before and after restoring is identical): test failed `Expected true, Received false` (r1-l2-red.txt), green after restore.
- Unit pins have teeth: on a scratch copy (scratchpad/t089/mut, node_modules symlinked), each of the 5 `pushError` calls in `project-actions.ts` was neutralised in turn; vitest exit 1 every time. The repo file sha256 `7fac79c5…652d` equals the scratch original and the scratch file after restore.
- Hover-resume, ripple/undo and trim e2e tests passed on the first run: they pin behaviour that was already right, so they were not RED (stated here, not claimed as RED).

### Chưa kiểm chứng
- Paint order was checked with `elementFromPoint` during a held drag between two video tracks only; the same-x invalid cue on audio/text tracks is not tested.
- Window blur ending the focus hold (L6) is unchanged by decision.
- English layout at 1100 px with 13 px root and the new icons: still only VI measured.
- gate:release, golden, perf: not run.

### Còn lại
- Low 13 (toast overlap, ⌘, shortcut) unchanged.
- L3 (toast fallback focus ignores an open modal): accepted by PM, not changed.
- docs-manager update of design-guidelines.md still open (now also: z-order trim 2 < X 3 < header 4; add-track icons).

### Rulings
- Ruling: `visibleLabel` strips a leading "+" for every action, not only the `plus` icon · because the four add-track actions no longer use that icon and the visible text must not change at ≥1280 px · cost if wrong: a future action whose label begins with "+" loses it in the visible text only.
- Ruling: L2 RED was produced by an in-place revert of my own two lines (sha256 proof), not a scratch e2e build · because e2e may run only through `npm run e2e:locked` on the repo · cost if wrong: none, file restored byte for byte.

### Open questions
1. After dragging clip B, the crossfade is stale and its X disappears at once (no "overlap changed" cue). Show a hint, or keep as is?
   - Khuyến nghị: giữ nguyên; đây là quy tắc D5 của store, không phải lỗi hiển thị.
   - Hệ quả nếu chọn sai: người dùng có thể không hiểu vì sao X biến mất; thêm gợi ý cần quyết định UX và một chuỗi i18n.
   - Độ tin cậy: trung bình-cao.
2. Distinct add-track icons (film/music/text/cc) lose the "add" meaning of "+". Add a small "+" badge later?
   - Khuyến nghị: chưa; tooltip và nhãn từ 1280 px đã nói "+ Track …".
   - Hệ quả nếu chọn sai: nút có thể bị đọc là "mở panel" thay vì "thêm"; thêm badge tốn một biến thể icon.
   - Độ tin cậy: trung bình.
