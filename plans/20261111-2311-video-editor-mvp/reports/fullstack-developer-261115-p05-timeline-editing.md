## Summary
- Report: /Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/reports/fullstack-developer-261115-p05-timeline-editing.md
- Phase: phase-05-timeline-editing (T-028) · Plan: plans/20261111-2311-video-editor-mvp · Status: completed (see "Not verified" for what this machine could not prove)
- Tasks: snap done · geometry done · commands (AC-011/013/014 state) done · undo/redo AC-007 done · UI timeline + drag + keys + toolbar done · e2e done · perf drag 200 clips done (measured on M2/16 GB, not M1/8 GB)
- Files changed: only under OWNED (list below), all within OWNED: yes. No git command run (no git here), so ownership was checked by listing the files I created (`find` of the 4 owned trees); I wrote nothing else.
- Typecheck: `npm run typecheck` exit 0 · Tests: `npm run test:unit -- tests/unit/renderer/timeline` exit 0 (11 files, 88 passed, 0 failed); `npm run test:unit` exit 0 (83 files, 713 passed, 0 failed); `npm run test:e2e -- tests/e2e/timeline` exit 0 (10 passed); `npm run test:perf -- tests/perf/project-scale.spec.ts` exit 0 (2 passed) · Lint: `npm run lint` exit 0
- Not run: `npm run test:integration`, `test:golden` (not in this task). Not verified: M1/8 GB perf; real macOS app-menu Cmd+Z; thumbnail/waveform pixels with real derived files (P09).
- RED evidence: see "RED / GREEN" below
- Contract: `ItemRef` (+ `TimelineItem`, `refKey`, `alignUs`, `collectEdgesUs`) in `commands/timeline-items.ts`, re-exported from `commands/timeline-commands.ts`. No change to P01 store or `src/shared`.
- Rulings: see below
- Needs outside OWNED: none (two optional follow-ups under questions)
- Unblocks: P09 (thumbnail/waveform check), P10/P11/P12 (use `ItemRef`, commands, `timelineUi`)
- Deferred / known gaps: transition clean-up on delete (P12); auto-scroll while dragging near the viewport edge; multi-select; keyboard nudge of items

## Files (all new unless noted)
- `src/renderer/features/timeline/`: `index.tsx` (replaced placeholder), `Timeline.tsx`, `TimelineControls.tsx`, `TimeRuler.tsx`, `TrackRow.tsx`, `TrackHeader.tsx`, `TimelineItemView.tsx`, `ClipThumbnails.tsx`, `ClipWaveform.tsx`, `Playhead.tsx`, `timeline-geometry.ts`, `snap.ts`, `drag-math.ts`, `timeline-view-model.ts`, `timeline-actions.ts`, `timeline-keymap.ts`, `timeline-ui-store.ts`, `use-timeline-drag.ts`, `use-timeline-keys.ts`, `toolbar-actions.ts`, `test-hooks.ts`, `timeline.css`, `locales/{vi,en}.json`, `commands/{timeline-commands,trim-command,timeline-items}.ts`. All < 200 lines (max 156).
- `tests/unit/renderer/timeline/`: `snap`, `timeline-geometry`, `timeline-commands-place-move`, `-trim-split`, `-delete-tracks`, `undo-redo`, `timeline-items`, `drag-math`, `timeline-view-model`, `timeline-keymap`, `timeline-actions` tests + `timeline-fixtures.ts`.
- `tests/e2e/timeline/edit.spec.ts`, `timeline-helpers.ts`; `tests/perf/project-scale.spec.ts`.
- Test hooks registered: `timelineLoadProject(p)`, `timelineSetZoom(pxPerSecond)`, `timelineGetUi()`.

## AC -> test
| AC | Test |
|---|---|
| AC-007 | `undo-redo.test.ts` test_timeline_50_edits_undo50_equals_initial_redo50_equals_final (50 valid edits of 7 kinds, exactly 50 undo steps, `toEqual` initial / final); e2e test_timeline_cmd_z_undoes_last_move |
| AC-011 | `snap.test.ts` test_snap_30fps_drop_anywhere_start_is_round_n_1e6_over_fps (1000 seeded), `..._within_8px_of_clip_edge_sticks_to_edge`, `..._9px_from_edge_uses_frame_grid`, `..._disabled_still_frame_aligned`; commands test_placeClip_sets_source_range_full_asset_and_snapped_start; e2e test_timeline_drag_clip_snaps_to_neighbor_edge, test_timeline_drop_asset_from_bin_places_clip_at_snapped_start |
| AC-012 (state) | test_trim_start_15_frames_end_10_frames_updates_source_in_out, test_trim_beyond_source_duration_clamped; e2e trim handle |
| AC-013 (state) | test_split_at_playhead_creates_two_clips_out1_equals_in2, test_split_at_clip_edge_rejected_no_zero_length; e2e test_timeline_split_key_S_creates_two_clips |
| AC-014 (state) | test_delete_B_with_ripple_C_starts_at_A_end, test_delete_without_ripple_leaves_gap; e2e test_timeline_delete_key_with_ripple_closes_the_gap |
| AC-040 (drag) | `tests/perf/project-scale.spec.ts` (numbers below) |

## RED / GREEN
- snap, geometry, commands, actions, keymap, drag-math, view-model: each test file was run first against a missing module (`Error: Cannot find module .../timeline/<module>`, "no tests"), then passed after the module was written.
- `undo-redo.test.ts` and `timeline-items.test.ts` passed on first run: the commands/helpers they exercise already existed from step 3. Not red-first; stated plainly.
- Mutation check on the exact-edge rule: making `alignUs` always re-round to the grid failed `test_moveItem_start_equal_to_neighbour_edge_kept_exact_not_regridded` (1 failed, 48 passed); restored, 49 passed.
- Keymap bug found by e2e (`Delete` ignored after ticking the Ripple checkbox because focus stayed on an `INPUT`): new unit test `test_keymap_is_editable_target_checkbox_radio_and_button_inputs_do_not_block_shortcuts` failed (`expected true to be false`), then `isEditableTarget` was fixed; green.
- e2e: UI was written before the e2e file (order slip). RED reproduced after the fact by putting the P01 placeholder `index.tsx` back: 10/10 failed (`TimeoutError: page.waitForFunction` for the missing `timelineLoadProject` hook, 30 s each). The real `index.tsx` was restored; first green run 8/10 (the 2 failures were the checkbox-focus bug above plus one first-test drag that did not commit, see questions); after the fix 10/10, then `--repeat-each=5` = 50 passed (30.3 s), then final run 10 passed.

## Perf (AC-040, drag), final run, this machine = Apple M2, 16 GB (NOT the M1 8 GB target)
200 clips, 4 tracks x 50, last clip ends at 3 545 s; 50 drags (right then left). p95 in ms, threshold 100:
| zoom | pointermove -> rAF (n=650) | pointermove -> after frame | pointerup+commit -> rAF (n=50) | pointerup+commit -> after frame |
|---|---|---|---|---|
| 50 px/s | 0.3 | 1.7 | 13.8 | 14.6 |
| 2 px/s | 0.3 | 2.2 | 14.3 | 16.3 |
Both tests pass. "Paint" readings are rAF callback and a `setTimeout 0` after it, not a compositor presentation timestamp. On M1/8 GB this is NOT verified; margin on M2 is ~6x on the commit.

## Rulings
- Ruling: commands put positions on the grid `round(n*1e6/fps)` unless the value is exactly another item's edge, then it stays exact (`alignUs`) · because a neighbour end can be 1 us off the grid after trims (`round(n*1e6/30)` is not additive) and a start re-rounded away from it overlaps or leaves a gap the store rejects; AC-011 itself says "dính mép" wins · cost if wrong: a snapped start can be off-grid by 1 us (P08 must round to a frame when exporting).
- Ruling: `placeClipCommand` uses whole frames of the asset (tail partial frame dropped) · because clip ends must stay on the grid for edge snapping · cost if wrong: up to 1 frame (33 ms) of an asset whose duration is not a frame multiple is not placed.
- Ruling: trim keeps at least one frame (`frameToUs(1, fps)`), stricter than "> 0" · because a 1 us clip is unusable · cost if wrong: min length 33 ms instead of 1 us.
- Ruling: snap, ripple and zoom are labelled controls in the timeline panel, not toolbar buttons · because `ToolbarAction` has a fixed label and no pressed state; toolbar has split, delete and 4 add-track actions · cost if wrong: phase text lists them under toolbar-actions.ts; moving them is a small change.
- Ruling: locked tracks are enforced in the UI/actions (drag refused, split/delete/drop refused with a notice), not inside the commands · because the store has no lock rule and commands stay pure · cost if wrong: a later caller that bypasses `timeline-actions` can edit a locked track.
- Ruling: `splitClipCommand` moves the fade-out and a transition's `fromClipId` to the second half · because otherwise the store rejects the split (REF/overlap) · cost if wrong: P12 may want other transition handling.
- Ruling: deleting a clip that a transition references is rejected by the store (REF_MISSING); the command does not remove the transition · because plan says P12 owns it · cost if wrong: users with transitions cannot delete those clips until P12.
- Ruling: tracks display grouped video, audio, text, subtitle, each by `order`; new tracks are named V3/A3/T2/S2 and get `order = max+1` · because project creation already uses V1..S1 and a new track should land at the end of its group · cost if wrong: layer-order display convention differs from NLEs that put the top layer first.
- Ruling: drag preview is written to the element's DOM style (transform/left/width) and ONE command is committed on pointer up; Esc/cancel/refusal restores the DOM · because no React render during pointermove (AC-040) · cost if wrong: thumbnails do not re-tile while trimming until the drop.
- Ruling: a drop onto the wrong track kind (video asset on audio track and vice versa) is refused with a notice · because the media bin drag only carries an asset id · cost if wrong: users cannot put a video's audio on an audio track by drag.
- Ruling: `DEFAULT_SUBTITLE_STYLE` is duplicated from `features/project/create-new-project.ts` · because I may not edit P03 files and `src/shared` is off limits · cost if wrong: two copies can drift.

## Contract / deviations from the phase text
- `ItemRef` lives in `commands/timeline-items.ts` and is re-exported from `timeline-commands.ts` (the phase says it is produced there); same import path works.
- Extra files not in the phase list (all inside OWNED): `trim-command.ts`, `timeline-items.ts`, `drag-math.ts`, `timeline-view-model.ts`, `timeline-actions.ts`, `timeline-keymap.ts`, `timeline-ui-store.ts`, `TimelineControls.tsx`, `test-hooks.ts`, `timeline.css`, `tests/e2e/timeline/timeline-helpers.ts`. Reason: files < 200 lines and logic kept out of React for unit tests.
- Command tests are split in 3 files (< 200 lines each) instead of one `timeline-commands.test.ts`.
- Perf spec has a second test (2 px/s) and a stricter "after frame" reading besides the plan's definition.
- Rejected edits show a localised notice (`timeline.notice.rejected.<CODE>`); nothing is logged.
- `npm run test:e2e` and `test:perf` rebuilt `out/` with `BETO_TEST_HOOKS=1`; a production rebuild is needed before `dist`/`check:test-hooks`.

## Not verified
- AC-040 on the M1 8 GB target.
- Real macOS menu behaviour for Cmd+Z: Playwright key events go through CDP, not the native menu. `src/main` has no custom menu (rg "Menu" found nothing), so Electron's default Edit menu applies.
- Thumbnail strip and waveform drawing with real derived files: e2e projects point at non-existent media, so only the "nothing drawn yet" path ran. `useDerived`/sprite maths follow `thumbnailGrid()` but the pixels are unchecked (P09, AC-010).
- Drag from the real media bin: e2e replays `dragover` + `drop` with a `DataTransfer` carrying `ASSET_DRAG_MIME`; the bin's own `dragstart` was not driven.

## Unresolved questions
1. Một lần chạy e2e đầu tiên (ngay sau build) `test_timeline_drag_clip_snaps_to_neighbor_edge` fail (B vẫn ở 10 s), sau đó 50 lần (repeat-each=5) và 2 lần chạy đầy đủ khác đều pass; chưa tìm ra nguyên nhân.
   Khuyến nghị: tester chạy `npx playwright test --project=e2e tests/e2e/timeline --repeat-each=10` trên máy khác; nếu tái hiện thì thêm `await expect(...)` chờ layout ổn định trước lần kéo đầu.
   Hệ quả nếu chọn sai: test flaky làm CI đỏ ngẫu nhiên, hoặc (ít khả năng) lỗi thật khi kéo ngay sau khi mở app.
   Độ tin cậy: 55% là flake môi trường (cửa sổ chưa lấy focus), 45% chưa rõ.
2. Cmd+Z thật trên macOS có bị menu mặc định của Electron nuốt không (e2e không kiểm được)?
   Khuyến nghị: người dùng/tester thử tay một lần (kéo clip, bấm Cmd+Z và Cmd+Shift+Z); nếu menu nuốt phím thì thêm menu Edit với accelerator gọi store ở `src/main` (ngoài phạm vi P05).
   Hệ quả nếu chọn sai: undo/redo bằng phím không chạy trên máy thật dù test xanh.
   Độ tin cậy: 70% chạy được (renderer nhận keydown trước menu), chưa kiểm.
3. Ngưỡng 100 ms trên M1 8 GB chưa đo (máy này M2 16 GB, p95 commit ~14-16 ms).
   Khuyến nghị: chạy `npm run test:perf -- tests/perf/project-scale.spec.ts` trên M1 8 GB ở P14 trước khi ghi AC-040 là đạt.
   Hệ quả nếu chọn sai: tuyên bố đạt AC-040 trên máy chưa đo.
   Độ tin cậy: 85% sẽ đạt (biên ~6x, không có render khi di chuyển), chưa kiểm.
4. Xoá clip có transition bị store từ chối (REF_MISSING), người dùng thấy thông báo "liên kết với mục khác".
   Khuyến nghị: P12 bọc `deleteItemsCommand` để xoá/điều chỉnh transition cùng lúc (cùng một bước undo).
   Hệ quả nếu chọn sai: không xoá được clip có chuyển cảnh sau khi P12 xong.
   Độ tin cậy: 90%.
5. `DEFAULT_SUBTITLE_STYLE` bị lặp với `create-new-project.ts`.
   Khuyến nghị: chuyển hằng số vào `src/shared/project/` (task ngoài phạm vi P05) rồi cả hai import chung.
   Hệ quả nếu chọn sai: style mặc định của track phụ đề thêm tay khác track tạo cùng dự án.
   Độ tin cậy: 80%.

## Fix round 1
Source: `reports/code-reviewer-261115-p05-t027-review.md` (H1, M1-M4, L-b, Q3, Q4). Owner approved. Same OWNED; `src/main`, `src/shared`, store and media-bin untouched. No git.

### Status
completed. lint exit 0 · typecheck exit 0 · `npm run test:unit` exit 0 (88 files, 755 passed, 0 failed; timeline folder 14 files, 101 tests) · `npm run test:e2e -- tests/e2e/timeline` exit 0 (13 passed), then `--repeat-each=10` 130 passed (1.4 m) · `npm run test:perf -- tests/perf/project-scale.spec.ts` exit 0 (2 passed). All files < 200 lines (max 164). `out/` was rebuilt with test hooks.

### Findings, RED first, revert-check
Each new unit test was run against the unfixed code first (13 failed, 88 passed in the timeline folder), then went green (101 passed). Revert-check = after the fix, the one-line mutation below was applied and the folder re-run, then restored (restored run: 101 passed).
| Finding | Fix | Test (RED on old code) | Revert-check |
|---|---|---|---|
| H1 | `alignUs(p, us, exclude, lengthUs?)` also keeps a start whose END equals another item's edge; `moveItemCommand` and `placeClipCommand` pass the item length | `snap-then-command-flush.test.ts`: 33 334 us clip before a frame-7 neighbour (old: `CLIP_OVERLAP`, 199 999 re-rounded to 200 000) and 300 seeded (frame k, length N) pairs (old: first miss `k=53 N=4`, expected 1633333 to be 1633334) | end-edge clause removed: 2 failed |
| M4 | `dropAsset` snaps with `wholeFramesUs(...)` (now exported) | `test_actions_drop_asset_not_whole_frames_lands_flush_with_neighbour_start` (10.02 s asset; old: end 19 966 667 not 20 000 000) | raw duration restored: 1 failed |
| M1 | `splitClipCommand` throws `RangeError` when a half is positive but < 1 frame (store reports INTERNAL, state unchanged); `splitSelectedAtPlayhead` refuses with `splitOutside` when either half < 1 frame | `timeline-fix-round1.test.ts`: clip 33 334..133 334, playhead 133 333 (command refused; action leaves 1 clip, no history, notice). One-frame-each-side split still accepted (guard test, green on old code too) | command check removed: 1 failed; action check removed: 1 failed |
| M2 | `LaneBox.locked`; `laneAtY` skips locked lanes; `measureLanes` reads new `data-track-locked`; `commitMove` refuses when destination OR source track is locked (notice `timeline.notice.locked`) | `drag-math.test.ts` locked lane; two `commitMove` tests; e2e `test_timeline_drag_onto_locked_track_stays_on_origin_track` and `test_timeline_drop_asset_on_locked_track_is_refused_with_notice` | `commitMove` check removed: 2 failed; `laneAtY` lock removed: 1 failed; both removed: e2e drag test failed (V1 clip ended on V2, `Expected length: 0, Received length: 1`), restored. The e2e drop-on-locked test was green on old code (`dropAsset` already checked the lock), so it is a guard, not a RED. |
| M3 | second half `fadeOutUs = min(first.fadeOutUs, secondDuration)`; vi/en keys `FADE_TOO_LONG`, `TRANSITION_TOO_LONG`; `rejectNoticeKey(details)` falls back to `timeline.notice.rejected` for unknown/missing codes or a key missing from either catalog | `test_split_second_half_shorter_than_fade_out_clamps_...` (old: rejected, `expected false to be true`); `timeline-locales.test.ts` (all 7 constraint codes have vi+en text: old `vi TRANSITION_TOO_LONG: expected undefined to be truthy`; fallback test: `rejectNoticeKey is not a function`) | clamp removed: 1 failed; fallback removed: 1 failed |
| L-b | glyphs come from `timeline.track.glyph.{muted,locked,hidden}`: en M/L/H, vi T/K/Ẩ | `test_trackHeader_glyphs_are_localised_short_labels_in_both_languages` (old: undefined) | not mutated (the old-code RED is the check) |

### Q4: flake and `lostpointercapture` (use-timeline-drag.ts)
- Reproduced: a probe spec (removed after use) ran the snap drag 60 times with a window-level event log. 1 of 60 failed (B stayed at 10 s, no notice). Event order of the failing run: `pointerdown`, `gotpointercapture`, 7 moves, `lostpointercapture`, 5 moves, `pointerup` targeted at the lane. A normal run has `lostpointercapture` only AFTER `pointerup` (checked in a separate probe). The earlier first-run flake and a failure of `test_timeline_cmd_z_undoes_last_move` in this round show the same symptom.
- Cause of the drop: Chromium released capture mid-drag; I did NOT find out why. Not caused by an element remount (the item key is stable) as far as I could check. A focus change from another process is my guess only, not shown.
- Effect in my code: the old handler treated `lostpointercapture` as a cancel, so the drag ended silently with nothing committed. That part is proven by the RED run below.
- Fix: move/up/cancel are now listened for on `window` (filtered by `pointerId`), `lostpointercapture` no longer cancels, and a move with `buttons === 0` commits (release outside the window). New e2e `test_timeline_drag_survives_lost_pointer_capture_mid_drag` releases the capture by hand mid-drag: RED before (`Expected: 4000000, Received: 10000000`), green after.
- Also added `stableBox()` (box equal on two reads 60 ms apart) before every drag in the e2e helper. It did not stop the failure by itself (the failure above happened with it), so the window listeners are the real fix.
- After the fix: 130/130 e2e passes in `--repeat-each=10` plus one clean full run. 130 passes do not prove the rare drop is gone, only that it no longer matters to the drag.

### Rulings (new)
- Ruling: a split half shorter than one frame throws (INTERNAL via the store) instead of failing a constraint, while a cut at or past an edge keeps failing by constraint (VALIDATION_ERROR) · because the store only rejects length <= 0 and changing the edge-case code would break the earlier tests/report; the UI pre-check gives the user the `splitOutside` notice either way · cost if wrong: a caller that reads error codes sees INTERNAL for the tiny-half case.
- Ruling: `commitMove` refuses a locked SOURCE track too, not only the destination · because a move out of a locked track is an edit of it · cost if wrong: a caller cannot pull an item off a locked track (the drag already could not start there).
- Ruling: `data-track-locked` was added to the lane element for the drag to read · because the lane boxes are measured from the DOM · cost if wrong: none beyond the extra attribute.

### Unresolved questions
1. Why Chromium drops pointer capture mid-drag (about 2 of 120 runs) is not explained.
   Khuyến nghị: giữ bản sửa (lắng nghe trên `window`), không điều tra thêm trừ khi lỗi tái hiện trên máy thật; nếu cần, chạy lại probe với log `document.hasFocus()` và `visibilitychange` quanh sự kiện mất capture.
   Hệ quả nếu chọn sai: một lỗi nền chưa rõ có thể lộ ở nơi khác dùng pointer capture (thước thời gian dùng `setPointerCapture` để kéo con trỏ phát, chưa được bảo vệ như kéo clip).
   Độ tin cậy: cao rằng kéo clip không còn bị ảnh hưởng (RED/GREEN có chủ đích); thấp về nguyên nhân gốc.
2. Kéo con trỏ phát trên thước (`TimeRuler.tsx`) vẫn phụ thuộc pointer capture; nếu capture bị mất giữa chừng thì chỉ dừng cập nhật, không hỏng dữ liệu.
   Khuyến nghị: để nguyên ở P05; chuyển sang `window` listener nếu P07 (preview) cần scrub mượt.
   Hệ quả nếu chọn sai: scrub dừng giữa chừng hiếm gặp, người dùng phải bấm lại.
   Độ tin cậy: trung bình.
3. Tách `DEFAULT_SUBTITLE_STYLE`, menu Edit của Electron cho Cmd+Z (review Q1) và đo trên M1 8 GB vẫn mở như câu 2, 3, 5 phía trên; không thay đổi trong round này.
   Khuyến nghị: giữ như đã ghi.
   Hệ quả nếu chọn sai: như đã ghi ở các câu đó.
   Độ tin cậy: như đã ghi.

## Fix round 2
Source: "## Re-review 1" in `reports/code-reviewer-261115-p05-t027-review.md` (R1-1 to R1-4; R1-5, R1-6, R1-7 left as is). Same OWNED; no `src/main`, `src/shared`, store or media-bin change. No git. Per instruction: **no e2e and no build were run** (another dev is building `out/`); `tests/e2e/timeline/drag-cancel.spec.ts` was written but is **not run**.

### Status
completed. `npm run lint` exit 0 · `npm run typecheck` exit 0 · `npm run test:unit` exit 0 on the final run (90 files, 773 passed, 0 failed; timeline folder 16 files, 119 tests, up from 101). The first full run of this round exited 1: `tests/unit/main/jobs/job-runner.test.ts > test_jobRunner_cancel_ignoring_sigterm_killed_within_2_5s_and_part_deleted` failed (`vi.waitFor` timeout at line 31) while another dev was running builds; the file alone passed (13 passed) and the full re-run passed. Not my area (`src/main`); I read it as a load-dependent timing flake but did not investigate it. All code files < 200 lines (max 165).

### Findings, RED first and revert-check
New unit tests were run before the code: 2 failed (trim lock, 1 us tolerance) and `drag-session.test.ts` failed to load (module missing). The R1-1 and source-lock tests pin behaviour that was already correct, so they were green on old code; their proof is the mutation. Revert-check = the one-line mutation, then the folder re-run, then restore (restored: 119 passed).
| Item | Change | Test | Revert-check |
|---|---|---|---|
| R1-1 | none to code (pin only) | `timeline-fix-round2.test.ts` test_actions_drop_asset_133334us_next_to_frame53_neighbour_lands_flush_exact: asset 133 334 us (4 whole frames, placed 133 333), neighbour at `frameToUs(53)`; placed start must be 1 633 334 (not 1 633 333) and end = neighbour start | `placeClipCommand` calls `alignUs(d, o.startUs, [])` without `lengthUs`: 1 failed |
| R1-2 source lock | none to code (pin only) | test_actions_commit_move_from_locked_source_to_unlocked_destination_refused (only V1 locked) | source check removed, destination kept: 1 failed |
| R1-2 trim lock | `commitTrim` refuses on a locked track (notice `timeline.notice.locked`), via a small `trackOf(ref)` helper shared with `commitMove` | test_actions_commit_trim_on_locked_track_refused_state_unchanged (RED on old code: `expected true to be false`) + guard for the unlocked case | lock check removed: 1 failed |
| R1-3 pin | none to code | test_split_sliver_refusal_is_INTERNAL_with_fixed_reason_and_state_unchanged: `error.code === 'INTERNAL'`, `details.cause === 'split leaves a part shorter than one frame'`, state object unchanged | message changed: 1 failed |
| R1-3 tolerance | `splitClipCommand` and `splitSelectedAtPlayhead` both use `minUs - 1` | test_split_half_one_microsecond_under_a_frame_accepted_by_command_and_action (clip at 1 us, cut at 33 333: halves 33 332 and 66 668; RED on old code: notice `splitOutside`) and test_split_half_two_microseconds_under_a_frame_still_refused | action bound reverted: 1 failed; command bound reverted: 1 failed |
| R1-4 | new `drag-session.ts`: `createDragSession` (idempotent finish; Esc / pointercancel restore and commit nothing; pointerup commits once after restore; other pointers ignored), `snapshotItemStyle`/`restoreItemStyle`, `createDragGuard`/`dragGuard`. `use-timeline-drag.ts` now builds on them (119 lines). Guard: a second pointer cannot start while a drag is active; the SAME pointer pressing again cancels the stale drag and starts the new one | `drag-session.test.ts` (12 tests, all in node): Esc, other key, pointercancel, pointerup once, pointerup without target, Esc then pointerup, other pointer ignored, style restore, guard second pointer, stale same pointer, release of a replaced drag | Esc commits instead: 2 failed; any pointer ends the drag: 1; restore skipped: 5; guard allows second pointer: 1; stale drag not cancelled: 1 |
Also: `setPointerCapture` is wrapped in try/catch (a vanished pointer would otherwise hold the guard), and the guard is taken BEFORE the style snapshot so a cancelled stale drag on the same element restores its preview first.

### Rulings (new)
- Ruling: the active-drag guard lets the SAME pointer id restart (cancelling the stale drag) instead of refusing · because a pointer cannot press twice without a release, so an active drag with the same id has lost its pointerup, and refusing would block all drags until reload · cost if wrong: a synthetic second press with the same id cancels a live drag.
- Ruling: the split tolerance is 1 us in both the action and the command · because the two checks must agree (otherwise the command throws INTERNAL after the action allowed it) · cost if wrong: a stored half can be `minUs - 1` long, 1 us below the trim floor.

### Not run
- `tests/e2e/timeline/drag-cancel.spec.ts` (new: Esc mid-drag leaves `transform` empty, B at 10 s, `canUndo` false) and the rest of the e2e and perf suites: not run this round (told not to). The last full e2e/perf results are those of fix round 1.
- The drag hook itself (DOM listeners) is still only covered by e2e; its rules are covered in node through `drag-session.ts`.

### Unresolved questions
1. The M1 refusal stays INTERNAL (PM ruling) and is now pinned (code and reason text).
   Khuyến nghị: khi store được sửa lần tới, thêm throw có kiểu "edit rejected" để `apply` trả `VALIDATION_ERROR`, rồi đổi test ghim mã.
   Hệ quả nếu chọn sai: caller P10-P12 coi INTERNAL là lỗi lập trình và báo động giả.
   Độ tin cậy: cao.
2. `job-runner.test.ts` (src/main) thất bại một lần khi máy đang tải bởi build song song, rồi qua khi chạy lại.
   Khuyến nghị: người sở hữu `src/main` chạy `npm run test:unit -- tests/unit/main/jobs/job-runner.test.ts --repeat`/nhiều lần khi máy rảnh; nếu còn flaky thì nới ngưỡng thời gian của `vi.waitFor`.
   Hệ quả nếu chọn sai: CI đỏ ngẫu nhiên không liên quan P05.
   Độ tin cậy: trung bình (chưa điều tra, chỉ thấy 1 lần fail / 2 lần pass).
3. Test e2e `drag-cancel.spec.ts` chưa chạy; nếu `page.keyboard.press('Escape')` giữa lúc giữ chuột hoạt động khác dự kiến trong Electron thì spec cần chỉnh.
   Khuyến nghị: tester chạy `npm run test:e2e -- tests/e2e/timeline` và báo kết quả; logic Esc đã được kiểm bằng unit test ở `drag-session.test.ts`.
   Hệ quả nếu chọn sai: một spec đỏ do cách giả lập phím, không phải lỗi sản phẩm.
   Độ tin cậy: trung bình-cao.
