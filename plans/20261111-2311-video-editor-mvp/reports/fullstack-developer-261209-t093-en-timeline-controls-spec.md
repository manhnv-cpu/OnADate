## Summary
- Report: /Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/reports/fullstack-developer-261209-t093-en-timeline-controls-spec.md
- Task: T-093 · Status: completed (EN fits; no source change needed)
- Files changed: tests/e2e/timeline/timeline-controls-layout.spec.ts (width tests now loop locale x width, plus `restartInEnglish`, +import of `relaunch`). Within OWNED. No git run, so no diff stat.

### Đã thay đổi
- 3 new tests `test_timelineControls_at_{1100,1280,1440}px_in_en_are_one_row_with_nothing_cut`. The 3 `_in_vi_` tests keep their names and assertions.
- Same assertions as vi: 1 row, bar height <= 36, scrollWidth <= clientWidth, zoom-in right edge <= bar right. Added for both locales: zoom-out and zoom-in visible, zoom-in accessible name ("Zoom in" / "Phóng to").
- Each case prints `LAYOUT timeline-controls-<locale>-<w>x760 {json}` to stdout.

### Đã kiểm chứng
- `npm run typecheck` exit 0 · `npm run lint` exit 0.
- `npm run e2e:locked -- tests/e2e/timeline/timeline-controls-layout.spec.ts` exit 0, 8 passed (6.0 s), run after the last edit.
- Negative control: temporarily changed the lastRight assertion to `<= 500` in the test file, ran `-g in_en`: exit 1, 3 failed (Expected <= 500, Received 640.4 / 964.9 / 964.9). File then restored from a copy; `rg NEGATIVE-CONTROL` finds nothing.
- Locale is real, not a label swap: `html[lang=en]` asserted after restart.

Measured (bar height 34 and rows 1 in every case; zoom readout vi "50 px/giây", en "50 px/s"):

| width | locale | clientWidth | zoom-out left | zoom-in right | bar right | slack |
|---|---|---|---|---|---|---|
| 1100 | vi | 1058 | 548.4 | 679.0 | 1079 | 400 |
| 1100 | en | 1058 | 515.5 | 640.4 | 1079 | 439 |
| 1280 | vi | 1238 | 894.3 | 1024.9 | 1259 | 234 |
| 1280 | en | 1238 | 840.0 | 964.9 | 1259 | 294 |
| 1440 | vi | 1398 | 894.3 | 1024.9 | 1419 | 394 |
| 1440 | en | 1398 | 840.0 | 964.9 | 1419 | 454 |

EN is 38-60 px narrower than VI at every width. Tightest case is 1280 vi (234 px slack). scrollWidth == clientWidth everywhere.

### Chưa kiểm chứng
- Only the project from `makeScene()` with no notice. A `.timeline-notice` switches the bar to flex-wrap (timeline.css line 3) and is allowed to take a second row; not covered.
- Only the 4 add-track buttons and toggles in the default state; nothing with a longer project name or other states.
- Other specs in the suite not run (only this file, as briefed). Screenshots not taken.

### Đã chốt (rulings)
- Ruling: EN is seeded via the real setting (`settings:set {locale:'en'}`, close, `relaunch`, same path as settings.spec `language_choice_is_applied_at_next_start`), not by rewriting `.btn-label` text as toolbar-layout does · because toolbar-layout's rewrite only touches `.btn-label`, so it would miss the zoom readout, accessible names and group label, and could pass while real EN fails · cost if wrong: ~0.5 s extra per EN test and a dependency on `relaunch` from `tests/e2e/project/project-helpers.ts` (read-only import).
- Ruling: extended the existing file rather than adding a sibling · because the assertions are identical and one loop avoids a drifting copy · cost if wrong: file is 107 lines (under 200), trivial to split.

### Còn lại
- Nothing blocking. Needs outside OWNED: none.

### Câu hỏi mở
1. Should the notice case (bar allowed to wrap to 2 rows when a notice shows) get its own EN/VI check? Khuyến nghị: not now; it is a deliberate design (timeline.css line 3), only worth a test if the notice is found to hide track rows. Hệ quả nếu chọn sai: an overlong EN notice could push the tracks down unnoticed. Độ tin cậy: 60%.
2. Should toolbar-layout's EN case move to the real-locale approach too? Khuyến nghị: yes, as a separate small ticket (not in my OWNED). Hệ quả nếu chọn sai: the toolbar EN check keeps depending on a catalog lookup that cannot catch non-label strings. Độ tin cậy: 70%.
