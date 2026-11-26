## Verdict
- Critical issues: 0
- Risk: high (1 High, 4 Medium, Lows below)
- Secret scan: clean (security-scanner on 31 files, 0 findings; type-safety-check 3 low, all false positives: `raw as ...` after schema validation in ipc-dispatch, a test-hook-only `p as ProjectV1`, the `PointerEvent as ReactPointerEvent` import alias)
- Typecheck: pass (`npm run typecheck`, both tsconfigs, exit 0, run by me)
- Lint: pass (`npm run lint`, exit 0, run by me)
- Build: not run (told not to; tester is rebuilding `out/`). `check:test-hooks` therefore not run either
- Tests: unit 713/713 (83 files) and integration 52/52 (6 files), both run by me. e2e, perf, golden: not run (told not to)
- Handoffs: none
- Plan tasks: 7/7 delivered per the dev report (snap, geometry, commands, undo/redo, UI, e2e, perf); e2e and perf not re-run by me, AC-040 on M1/8 GB unverified; missing: none. T-027: L1, L2, L3, L5, L6 (e2e not run), L7, L7b delivered

## Scope
- Files reviewed (no git, no range: the files named in the two dev reports, as on disk 2026-11-15):
  - P05: all of `src/renderer/features/timeline/**` (27 code files, max 156 lines, 2 locale files), `tests/unit/renderer/timeline/*` read for the claims below, `tests/e2e/timeline/edit.spec.ts` (grep only), `src/renderer/state/project-store.ts` and `src/shared/project/project-constraints.ts` and `src/shared/time.ts` (read to judge the commands).
  - T-027: `tests/unit/main/logging/log-call-scan.ts`, `log-meta-carries-codes-only.test.ts`, `src/main/security/url-log-fields.ts`, `web-contents-hardening.ts`, `src/main/ipc/ipc-router.ts:20-30`, `ipc-dispatch.ts`, `index.ts:28-29`, `jobs/error-code.ts`, `media/derived-plan.ts`, `cache/cache-sweep.ts`, `project/project-commands.ts`, `project/io-errors.ts`.
  - Confirm-only: P03 round 3 + R7 (`autosave-service.ts`, `recent-projects.ts`, `settings-store.ts`, `settings-ipc.ts`, `project-store.ts markDirty`, `derived-store.ts`), P04 R1-01..R1-04 (`media-protocol-handler.ts`, `settings-store.ts`).
- Method: ran typecheck, lint, unit, integration in the real tree (read-only). Everything else in a scratch copy of `src/` + `tests/unit` + `tests/integration` with `node_modules` symlinked. 3 probe tests (below) and 20 single-line mutations. The real tree was not edited and `out/` not touched.
- Scratch cleanup: `rm` is denied in this session, so the scratch copy was NOT deleted. It is at `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/2dd55e4c-74bb-406c-a792-b2192f513b8b/scratchpad/rv` (the `node_modules` symlink inside it was unlinked first, the real `node_modules` is intact). One stray file `/tmp/cs.bak` (copy of `cache-sweep.ts`) also remains. Both are safe to delete by hand.

## Critical
none

## High

### H1. End-edge snap hands the command a start that the command re-rounds, so the drag is refused (or lands 1 us off) in a measurable share of drags. Reproduced.
- `src/renderer/features/timeline/snap.ts:50` `if (endTarget !== null) return endTarget - durationUs;` returns an exact flush start (not an edge, not on the grid).
- `commands/timeline-items.ts:66` `return collectEdgesUs(p, exclude).includes(us) ? us : grid;` keeps only a start that equals an edge. `endTarget - durationUs` is not an edge, so `moveItemCommand` (`timeline-commands.ts:46`, `alignUs`) moves it to the grid.
- Probe (30 fps, neighbour starts at 233333 = frame 7, mover has length 33334 = `frameToUs(2)-frameToUs(1)`): `snapMoveStartUs` returns 199999 (end = 233333, flush). The command re-rounds to 200000 (end 233334) and the store answers `CLIP_OVERLAP`. The preview (`use-timeline-drag.ts:60`, `fitsOnTrack` with the raw 199999) says "valid", so the user sees a green preview and a "Clips cannot overlap" notice on drop.
- Reach: for a clip of whole-frame length N dragged so its end meets a neighbour start at frame k, `snapToFrame(frameToUs(k)-frameToUs(N))` differs from the exact start in 22% of (k, N) pairs at 30 fps (my count over 31 605 pairs). Roughly half of those overlap by 1 us and are refused; the other half leave a 1 us gap. Snap is stable, so the user cannot nudge out of it except by turning snap off.
- Why the tests did not see it: `timeline-fixtures.ts` uses 4 000 000 us clips at 0 / 4M / 8M (exactly 120 frames), where every sum is on the grid (review-lessons T1). The mutation the dev ran pins only the start-stick case.
- Fix: carry exactness through. Either let `alignUs` also keep `us` when `us + length` is an edge (needs the item length in `moveItemCommand`, which it has), or let the drag pass an `exact` flag. Add a test with a 33334 us clip and a neighbour at frame 7.

## Medium

### M1. `splitClipCommand` can create a 1 us clip when the clip end is off the grid. Reproduced.
- `timeline-commands.ts:68` `const at = alignUs(d, atUs, [{ kind: 'clip', id: clipId }]);` excludes the clip's own edges, and `timeline-actions.ts:50` `if (atUs <= item.startUs || atUs >= item.endUs) return refuse(...)` compares a grid playhead with an end that may be 1 us off-grid (the ruling the dev made on purpose).
- Probe: clip at 33334 (edge-stuck, +1 us), length 100000, so end 133334; playhead at frame 4 = 133333. Split is accepted and gives `[33334, in 0, out 99999]` and `[133333, in 99999, out 100000]`: a second clip of 1 us. The store only rejects length 0 (`project-constraints.ts:49`), and `trimItemCommand` was given a one-frame floor, so the invariant is inconsistent.
- Fix: in `splitClipCommand` (or in `splitSelectedAtPlayhead`) require `at - start >= minUs && end - at >= minUs`; add a test with an off-grid end.

### M2. Locked tracks can still receive a dragged item. 
- `drag-math.ts:48` `laneAtY(...)` and `use-timeline-drag.ts:19-28` (`measureLanes` reads kind but not `locked`) pick any same-kind lane under the pointer. The lock is only checked for the lane the drag starts on (`use-timeline-drag.ts:44` `|| track.locked`). Dragging a clip from unlocked V1 onto locked V2 commits, because `commitMove` (`timeline-actions.ts:67`) has no lock check.
- This answers focus item "locked track enforced only in timeline-actions, is that safe": it is safe for the entry points that have a check (split, delete, drop, drag start) but the move target is a hole, and no unit test touches `commitMove` with a locked destination. A later caller that bypasses `timeline-actions` (P10/P11/P12 commands) also bypasses the lock, as the dev ruling already says; the lock rule belongs in one helper (`isLocked(trackId)`) that `commitMove`/`commitTrim` call too.
- Fix: in `commitMove` refuse when the destination track is locked; make `laneAtY` skip locked lanes or show `data-invalid`; add a test.

### M3. Split next to the end of a clip with a fade-out is refused, and the notice shows a raw i18n key.
- `timeline-commands.ts:79-83`: the first half gets `fadeInUs = Math.min(first.fadeInUs, firstUs)` but the second half keeps the whole `fadeOutUs` (spread from `first`). If the second half is shorter than the fade-out the store rejects with `FADE_TOO_LONG` (`project-constraints.ts:52`). Asymmetric handling (review-lessons S3).
- `timeline-actions.ts:38` builds `timeline.notice.rejected.${code}`; `locales/en.json` and `vi.json` carry 5 of the 7 constraint codes. `FADE_TOO_LONG` and `TRANSITION_TOO_LONG` are missing, and `i18n.ts:48` renders a missing key as the key itself, so the user reads `timeline.notice.rejected.FADE_TOO_LONG`. Same for trimming a clip below its fade or transition length.
- Not reachable from the UI today (no fade or transition editor until P11/P12) but reachable from any loaded project that has them.
- Fix: clamp `second.fadeOutUs = Math.min(first.fadeOutUs, secondDuration)`; add the two keys in both locales; make `run` fall back to `timeline.notice.rejected` when the specific key is absent.

### M4. Drop from the bin: the end-stick uses the full asset duration, the placed clip is shorter, so the clip never lands flush.
- `timeline-actions.ts:84-85` `snapMoveStartUs(Math.max(0, rawStartUs), durationUs, ctx)` with `durationUs = asset.probe.durationUs`, but `placeClipCommand` places `wholeFramesUs(...)` (`timeline-commands.ts:21`). Probe: a 10.02 s asset, neighbour start at 20 s, 200 drops across the snap range: 200 of 200 end up not touching the neighbour (gap up to one frame), 0 refused. The same overlap risk as H1 applies when the regrid moves the start later.
- Fix: use the placed length (`wholeFramesUs`) for the snap, and fix it together with H1.

### M5. The log scan (L1) is a shape guard with false negatives; the structural fix is in the logger.
- Verified by running the detector on 17 shapes. Missed: `{ m: err?.message }`, `{ m: (err as Error).message }`, `{ ...err }`, `{ err: caught }`, `{ detail: err }`, a comment containing an apostrophe inside the call (it breaks the quote tracking in `balanced`, `log-call-scan.ts:21`), and any `path` / `filePath` member (the scan name lists errors and `url` only; `src/main` has no such call today, I checked every log call with a path-like word).
- The reason this matters: `src/main/logging/logger.ts:12` `serialise` turns any `Error` in the meta into `{ name, message, stack }`. One missed shape puts paths in `main.log`.
- Fix (small, outside T-027's OWNED): make `serialise` write only `name` and an errno `code` for an `Error`, and keep the scan as the early signal. Add `err?.message` and `(x as Error).message` to the detector tests as a cheap step.
- Review-lessons T2/T4: the allow-list test also asserts `files.length > 40`, so it is not vacuous.

## Low

- L-a. `src/main/project/project-commands.ts:87-88` allow-list entry. The string cannot carry a path today: every producer of `details.reason` is a fixed word (`'not-granted'`, `'extension'`, `'too-large'`, `'exists'`...) or `errnoCode(err)`. But `io-errors.ts:11-13` `errnoCode` returns ANY string `.code` of any thrown object, and `mapIoError` forwards it unfiltered in the INTERNAL branch (`io-errors.ts:18`). That is a convention, not a guarantee. Fix: in `errnoCode` return the code only when it matches `/^[A-Z][A-Z0-9_]{1,30}$/`.
- L-b. `TrackHeader.tsx:7-9` visible glyphs `M`, `L`, `H` are not localised (aria-label and title are). Vietnamese UI shows English initials.
- L-c. `src/renderer/features/timeline/commands/timeline-commands.ts:16` `DEFAULT_SUBTITLE_STYLE` duplicates `features/project/create-new-project.ts:12` `SUBTITLE_STYLE` (a non-exported const). Confirmed byte-equal today. Left as tech debt below.
- L-d. `url-log-fields.ts:9` logs `parsed.host` with no length cap. A hostile page can make every blocked navigation write a long host. Logs rotate (5 x 5 MB), so it is bounded; cap at 253 chars if wanted.
- L-e. `index.tsx:3` imports `./test-hooks` unconditionally. This is the same pattern as `features/project/index.tsx:17`; `registerTestHook` is a no-op without `__TEST_HOOKS__`, so only the hook names and inert closures remain in a production bundle, and `check:test-hooks` matches `__betoTest|__TEST_HOOKS__`, not those names. Not run (no build). Acceptable.

## Tech debt
- `timeline-commands.ts:16` vs `create-new-project.ts:12`: move the constant to `src/shared/project/` and import in both (needs P03-owned file and `src/shared`, so a separate task).
- `src/main/logging/logger.ts:12` `serialise` (see M5).
- `alignUs` and `collectEdgesUs` rebuild all items per command (`timeline-items.ts:55-67`); fine at 200 clips, revisit if P10-P12 call it in loops.
- P08 must round timeline positions to a frame when exporting (dev ruling: positions can be 1 us off-grid).

## Declined to judge
- Whether the plan intends "lock" to forbid receiving items (M2): plan says only "khoá track"; I judged it by the dev's own wording ("drag refused").
- AC-040 numbers (p95 ~14-16 ms on M2/16 GB): perf not run by me; the code path (DOM-only preview, one command on pointer up, memoised items) matches the claim.
- Real pixels of thumbnails and waveform (P09), the bin's own `dragstart`.
- L6 e2e (`permissions-denied.spec.ts`): not run, as told; the dev also did not run it and its revert-check is "not run".
- The 20 M-character timing test N-02 (50 ms bound): timing based; passed here in the full unit run.

## Checklist walk (12 items, short)
1. Correctness: H1, M1, M4. Snap/edge-exact rule is right for start-stick (mutation-checked by dev) and wrong for end-stick. Trim min one frame holds (`trim-command.ts:23,28,41`; both-bound clamp re-applied in the command, so a regrid cannot break it). Ripple delete: shift = sum of removed lengths ending at or before the start, other tracks untouched, gaps kept (`timeline-commands.ts:104-116`): correct. Split moves fade-out to the second half and rebinds `fromClipId` (`:84`), correct for fade-to-black and crossfade (overlap is unchanged); `toClipId` correctly stays on the first half.
2. Atomicity: all edits are one `projectStore.apply` (immer patches), one undo step. A no-op drag yields zero patches and no history entry (`project-store.ts:107`). Clean.
3. Error handling: refused commands set a notice and leave the project untouched (tests exist). M3 for the raw key.
4. Data: history is capped at 200 (P01). No new unbounded growth. Peak cache in `ClipWaveform.tsx:5` is capped at 24.
5. Type safety: no new casts beyond the validated one in `violationCode`; hook input cast is test-only.
6. Tests: undo/redo covers every command kind (placeClip, trim, split, move text, flags, addTrack, ripple delete, move cue); AC-007 test applies exactly 50 valid edits and checks `toEqual` both ways. T1 for H1. Locked-destination and off-grid-end paths untested (M1, M2). The drag hook itself (`use-timeline-drag.ts`, 111 lines) has no unit test; only e2e (not run by me) covers Esc/cancel/refusal restore. Reading it: `finish()` restores `left/width/transform` and `data-invalid` before committing, is guarded by `done`, removes all five listeners, and releases pointer capture; `lostpointercapture` and `pointercancel` both cancel. Correct by reading.
7. Integration: `ItemRef` re-exported from `timeline-commands.ts` as the phase asks; store untouched.
8. Observability: rejected edits show a notice and log nothing (dev ruling); acceptable for a renderer edit.
9. Code quality: all files < 200 lines (max 156 source, 173 e2e test). Logic kept out of React.
10. Task completeness: no TODO/FIXME in the P05 tree (rg). Deferred items (transition clean-up on delete, auto-scroll, multi-select, nudge) are named by the dev and match the plan's P12/out-of-scope.
11. Security: scan clean. Test hooks are gated by `__TEST_HOOKS__` (`register-test-hooks.ts:5`). Keymap: `isEditableTarget` treats INPUT text, TEXTAREA, SELECT, contentEditable as editing and checkbox/button inputs as not (`timeline-keymap.ts:14-20`), and `use-timeline-keys.ts:12` checks both the event target and `document.activeElement`. Meta+Z with Ctrl or Alt is ignored. Correct.
12. Performance: items are filtered by range and thumbnails/waveform by a 512 px quantised window; tracks all render (a few rows). A project commit re-renders every `TrackRow` because `buildTrackViews` makes new view objects each time (measured by dev at ~14 ms for 200 clips); fine.
- review-lessons: T1 (H1), T2 (dev's two P05 tests that were green first time are stated honestly), S3 (M3 asymmetry), S1 (none), G4/G5 (none), V2 (none over 200 in code).

## Electron Edit menu vs Cmd+Z / Cmd+Shift+Z (focus item 2)
- Verified: `src/main`, `src/preload` and `src/renderer` contain no `Menu`, `setApplicationMenu`, `accelerator`, `globalShortcut` or `before-input-event` (rg, 0 hits). Electron 45.3.0 (`node_modules/electron/package.json`).
- Verified in `node_modules/electron/electron.d.ts:10196-10197`: "The default menu will be created automatically if the app does not set one. It contains standard items such as File, Edit, View, and Window." The `role` list (`:10345-10355`) includes `undo`, `redo`, `editMenu`, and `registerAccelerator` is documented for linux/win32 only (`:10342-10343`), so it cannot turn the accelerator off on macOS.
- Verified in `electron.d.ts:17070-17075`: `before-input-event` "will prevent the page keydown/keyup events and the menu shortcuts", and `webContents.setIgnoreMenuShortcuts(ignore)` exists (`:19538`). Both confirm that menu shortcuts and page keydown are two separate paths.
- NOT verifiable from the package: whether the default Edit menu's `Undo` (Cmd+Z) and `Redo` (Shift+Cmd+Z) accelerators are consumed by the native menu before the renderer's keydown runs on macOS. The accelerator strings and the dispatch order live in the compiled Electron binary (I searched the Electron Framework binary for the accelerator text and found nothing). The dev's e2e cannot decide it either: Playwright `keyboard.press` goes through CDP and bypasses `NSMenu`. I did not launch a native app (not allowed to run e2e) and cannot send real key events.
- My reading, as inference only: a default `Edit > Undo` role item calls `webContents.undo()`, which acts on the focused editable field, and does nothing to the project store. If the native menu wins the key, the user's Cmd+Z never reaches `use-timeline-keys.ts:12`; if the renderer wins and `e.preventDefault()` (`:15`) is honoured, it works. Which one happens is exactly what the manual check must show.
- Recommendation: do the 30-second manual check on a real macOS build (drag a clip, Cmd+Z, Cmd+Shift+Z, and also Cmd+Z inside a text field). Independently of that result, set an explicit application menu in `src/main` with custom Undo/Redo items (accelerators `CmdOrCtrl+Z` and `Shift+CmdOrCtrl+Z`) that send an IPC event to the renderer to call `projectStore.undo/redo`, and keep `role: 'cut' | 'copy' | 'paste' | 'selectAll'` for text fields. That removes the guess, makes the menu text localisable, and is the place to drop `toggleDevTools` from a production menu (the default View menu normally includes it; not verified here).

## T-027 checks

| Item | Result |
|---|---|
| Tests fail on revert (scratch mutations) | L5 pre-`rm` re-check removed: 1 red. `urlLogFields` with pathname in host: 2 red. `urlLogFields` file: with pathname: 2 red. Router back to `url: sender.url`: 4 red (3 router tests + scan). Derived-plan try/catch around `followUps()` removed: 1 red. After restoring: `tests/unit/main` 438/438. All killed. |
| `{ reason }` allow-list `project-commands.ts:88` | Cannot carry a path with today's producers (list above); not guaranteed by type (L-a). The entry matches by `call.text.includes(...)` per file, so only that exact call is exempt. |
| `url-log-fields.ts` | Correct: credentials never in `URL.host`; file:/data:/app: log scheme only; unparseable text logs `invalid`; `ipc-router.ts:27` passes `sender.url ?? ''`. Cap on host length: L-d. |
| Derived-plan follow-up guard (`derived-plan.ts` proxy `onSuccess`) | Correct: proxy is already renamed and recorded, a refusal from `followUps()` is logged as a code and swallowed; a partial refusal keeps the refs queued; `queue` releases the cache hold and rethrows on failure (`:73-76`). Test is red without the try/catch. |
| Cache-sweep re-check (`cache-sweep.ts:19`) | Correct: `isBusy` asked per key, per file, and again after `sizeOf`; `freed` counts only deleted files. The remaining gap (between the check and the unlink syscall) is not closable from JS and the sweep runs before any job at startup. The test asserts `asked === 3`, which is coupled to the call count but the file-kept assertion is the behaviour. |
| L3 job-runner fail-open | Pin test only (green on current code by design); the dev's revert-check `.catch(() => false)` is the red. Not re-run by me. |
| L6 e2e | Not run by anyone (see Declined). |

## Confirm-only (owner ruling: no separate round)

All fixes below match their findings and have a pinning test that I turned red by a one-line mutation in the scratch copy.

| Finding | Fix verified in code | Pinning test, mutation result |
|---|---|---|
| P03 N-01 + L8 (autosave cap race) | `autosave-service.ts:56-77` per-directory serial queue around `makeRoom` + write | `project-round3-fixes.test.ts`, queue removed: 2 red |
| P03 N-02 (clampName) | `recent-projects.ts:30` slice before spread | `recent-round3.test.ts`, `[...name]` full spread: 1 red (timing test, 50 ms) |
| P03 L1 (S-01 write clause) | `project-commands.ts:56` | write clause removed: 1 red |
| P03 L2 (`recent:remove` binding) | `settings-ipc.ts:22` | `removeRecentResult` replaced by bare remove: 2 red |
| P03 L3 (read-side clamp) | `recent-projects.ts:39` | `clampName` dropped in `parseItems`: 1 red |
| P03 L5 (write order) | `settings-store.ts:76-77` | assign before write: 1 red |
| P03 L7 (move-aside failure) | `recent-projects.ts:64-73` logs a code and rethrows | `throw err` removed: 2 red |
| P03 L4 | pinned by the dev (literal compare plus `not.toBe`); not re-mutated by me | n/a |
| R7 (recover then undo reads clean) | `project-store.ts:163-167` `markDirty()` (saved cursor id -1, no history entry); `project-actions.ts:144` | `markDirty` using `cursor()`: 4 red across 2 files |
| T-024 L6 (out-of-order derived refresh) | `derived-store.ts` request sequence per asset | `stale()` always false: 1 red |
| P04 R1-01 (stream slot race) | `media-protocol-handler.ts:73-80` slot taken synchronously after the cap check, released on every non-stream exit and on stream close; I read every exit | reservation removed: 2 red (burst and abort tests) |
| P04 R1-03 (limit ceiling) | `settings-store.ts:13,36` `Math.min(..., MAX_CACHE_LIMIT_BYTES)` in `fromDisk` (read, write, snapshot) | `Math.min` removed: 2 red |
| P04 R1-02, R1-03 (free space at start), R1-04 | already killed by 45 mutations in `code-reviewer-261114-p04-media-jobs-cache.md` Re-review 2; code unchanged since (not re-mutated) | n/a |

Note: the P04 R1-01..R1-04 closure was already independently reviewed (Re-review 2, Risk low); the PM's evidence gap applies to the P03 round 3 and R7 items, now closed by the table above.

## Positive observations
- Pure logic (snap, geometry, commands, drag math, view model, keymap, actions) is split from React and unit-tested without a DOM; the drag writes the preview to the DOM and commits one command, with a correct restore on every exit path.
- `isEditableTarget` knows which `INPUT` types are not text, a bug the dev found through e2e and pinned.
- T-027 mutation discipline: every L-item has a revert-check list, and my 5 re-runs all went red.
- Honest "not red first" notes in the dev report for `undo-redo.test.ts` and `timeline-items.test.ts`.

## Recommended actions
1. H1 + M4: carry the exact end-stick start through to the command (and use the placed clip length when snapping a drop); add tests with a 33334 us clip and a 10.02 s asset. Fix before P09/P10 build on the timeline.
2. M1: enforce the one-frame minimum on both halves of a split.
3. M2: refuse a locked destination in `commitMove`; make `laneAtY` skip locked lanes.
4. M3: clamp the second half's fade-out on split; add `FADE_TOO_LONG` and `TRANSITION_TOO_LONG` keys (vi and en) and a fallback to the generic notice.
5. M5: make `logger.ts serialise` drop `message` and `stack`; add the `?.message` and cast shapes to the detector tests; constrain `errnoCode` (L-a).
6. Do the manual macOS Cmd+Z check (above) and decide on an explicit application menu before P13 packaging.
7. `project-manager`: P05 todo 7/7 after items 1-4; record M5, L-a..L-e and the duplicate style constant in T-018.

## Questions for the user

1. Does the native macOS default Edit menu eat Cmd+Z / Cmd+Shift+Z before the renderer sees them?
   - Khuyến nghị: test by hand once on a real build now; regardless, add an explicit app menu with custom Undo/Redo items in `src/main` (before P13).
   - Hệ quả nếu chọn sai: keyboard undo/redo does nothing in the real app while every automated test is green (they use CDP key events).
   - Độ tin cậy: thấp (about 50/50; I could cite only the docs that the default menu exists and that menu shortcuts are a separate path, not the dispatch order).

2. Should a locked track also refuse to receive a dragged item (M2)?
   - Khuyến nghị: yes; a lock that only protects what is already on the track is surprising, and the dev's own wording was "drag refused".
   - Hệ quả nếu chọn sai: users can modify a locked track by dropping onto it; if you choose "lock only protects its own items", the notice text and the tests must say so.
   - Độ tin cậy: trung bình (the plan says only "khoá track").

3. Is the "positions may be 1 us off the grid when stuck to an edge" ruling still wanted once H1 is fixed?
   - Khuyến nghị: keep it (the store rejects the alternative) but add a P08 task "round to a frame at export" and the M1 minimum-length guard.
   - Hệ quả nếu chọn sai: P08 may emit frame positions that differ by one frame between two clips that touch.
   - Độ tin cậy: cao (cite `snap.ts:3-5`, `timeline-items.ts:55-67`, the probes above).

4. The e2e flake (`test_timeline_drag_clip_snaps_to_neighbor_edge` failed once on the first run after a build): unexplained.
   - Khuyến nghị: tester runs `--repeat-each=10` on a second machine. If it recurs, my first suspect is `lostpointercapture` cancelling the drag when the handle element is remounted (the drag's `finish(false)` runs silently, `use-timeline-drag.ts:94`); add a visible-layout wait before the first drag.
   - Hệ quả nếu chọn sai: a random red CI, or a real "first drag after open is ignored" bug.
   - Độ tin cậy: thấp (I could not reproduce it by reading; the code path is a suspicion, not a finding).

---

## Re-review 1

Date 2026-11-15. Input: "## Fix round 1" in `fullstack-developer-261115-p05-timeline-editing.md`, "## Fix round 1 (review 261115)" (+ addendum) in `fullstack-developer-261115-t027-p04-low-followups.md`, owner decision M2. This block supersedes the Verdict above.

### Verdict
- Critical issues: 0
- Risk: medium (0 High; 1 Medium test gap; Lows only)
- Secret scan: not re-run on the whole set; the fix files add no network, shell, credential or path-building code (read)
- Typecheck: pass (`npm run typecheck`, exit 0, run by me)
- Lint: pass (`npm run lint`, exit 0, run by me; the mid-work `timeline-actions.ts:82` unused `source` error from the dev's addendum is gone: `source` is used in `commitMove`)
- Build: not run (told not to)
- Tests: unit 755/755 (88 files), integration 52/52 (6 files), both run by me. e2e and perf not run (told not to); the dev reports e2e 13/13, `--repeat-each=10` 130/130 and perf 2/2, not verified by me
- Handoffs: none
- Plan tasks: P05 7/7 (H1, M1-M4 closed; e2e/perf by dev report only; AC-040 on M1/8 GB still unverified), missing: none. T-027: M5, L-a, L-d, errorCode closed

### Scope
- Re-read: `use-timeline-drag.ts` (117 lines), `timeline-actions.ts`, `commands/timeline-commands.ts` (164), `commands/timeline-items.ts`, `drag-math.ts`, `TrackRow.tsx`, `TrackHeader.tsx`, both locale files, `snap.ts` (unchanged), `logger.ts`, `errno-shape.ts`, `jobs/error-code.ts`, `project/io-errors.ts`, `security/url-log-fields.ts`, `log-call-scan.ts`, the new tests (`snap-then-command-flush`, `timeline-fix-round1`, `timeline-locales`, e2e names).
- Method: 20 single-line mutations in a scratch copy (`rv2`), then the folder or `tests/unit/main` re-run; a 20-shape probe of the new detector. Real tree read-only, `out/` untouched.
- Scratch left behind (the `rm` for directories is denied): `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/2dd55e4c-74bb-406c-a792-b2192f513b8b/scratchpad/rv` and `.../scratchpad/rv2` (both with the `node_modules` symlink already unlinked; real `node_modules` intact), plus `/tmp/cs.bak`. Safe to delete by hand.

### Closure table (mutation = one line changed in the scratch copy, `tests/unit/renderer/timeline` = 101 tests)

| Finding | Closed? | Evidence |
|---|---|---|
| H1 move end-edge | Yes | `alignUs` end clause removed: 2 red (`snap-then-command-flush.test.ts`, 33334 us case and 300 seeded pairs). `moveItemCommand` path pinned |
| H1 same rule in `placeClipCommand` | Fix present, NOT pinned | `alignUs(d, o.startUs, [], lengthUs)` -> `alignUs(d, o.startUs, [])`: 101 passed, 0 red. See R1-1 |
| M4 drop length | Yes | `dropAsset` back to raw duration: 1 red |
| M1 split sliver | Yes | command check removed: 1 red; action check removed: 1 red |
| M2 destination lock | Yes | destination check removed: 1 red; `laneAtY` lock removed: 1 red |
| M2 source lock | Code present, NOT pinned | source check removed (destination kept): 101 passed, 0 red. See R1-2 |
| M3 fade clamp + keys | Yes | clamp removed: 1 red; fallback removed: 1 red; both locales carry all 7 constraint codes (`timeline-locales.test.ts`) |
| L-b glyphs | Partly | glyph rendered as the raw key (`{f.glyph}` instead of `{t(f.glyph)}`): 101 passed. The test checks the catalog only, not the component. See R1-5 |
| Q4 flake / pointer capture | Judged below | e2e `test_timeline_drag_survives_lost_pointer_capture_mid_drag` not run by me; no unit test for the hook |
| T-027 M5 logger | Yes | `serialise` writing message+stack again: 3 red; keeping any `code`: 1 red |
| T-027 M5 detector | Yes | probe: now flagged `{ ...err }`, `{ err: caught }`, `{ detail: err }`, `err?.message`, `(err as Error)?.message`, `e?.message`, path members, the apostrophe-comment case. Still missed (see R1-6): a bare `err` argument (the `Meta` type already blocks it), a string path under a non-path key (`input: inputPath`, `cwd`, `target: p`) |
| T-027 L-a | Yes | `errnoCode` returning any string: 7 red; regex loosened to a path-capable class: 7 red |
| T-027 `errorCode()` | Yes | trusting any `.code`: 2 red |
| T-027 L-d | Yes | host not capped: 1 red |
| allow-list `project-commands.ts` `{ reason }` | Still needed, now safe | entry removed: the scan goes red (1). Every producer is a fixed word or `errnoCode`, which now drops non-errno strings |

### Questions you asked

1. **M1: split refusal reaches the store as INTERNAL through a `throw new RangeError` (`timeline-commands.ts` split, the `firstUs < minUs || secondUs < minUs` check). Acceptable?**
   - Yes for now. The user never sees it: `splitSelectedAtPlayhead` pre-checks the same condition and refuses with `splitOutside`, and `run()` maps any non-validation failure to the generic notice. The state stays untouched (the test asserts `getState()` is the same object). `INTERNAL` already is how the store reports a command that throws (`project-store.ts` `apply`), and the cause text is `RangeError.message`, a fixed string with no path.
   - The cost: `INTERNAL` reads as "bug" in any caller that later logs or alerts on it (P10-P12 split callers, telemetry). The two checks (action and command) must stay in step. The test only pins `ok === false` plus unchanged state, not the code or the reason.
   - If you want it clean: give the store a typed "edit rejected" throw that `apply` maps to `VALIDATION_ERROR`. That is a store change (T-024 area), so not for this round. Severity Low (R1-3).
2. **Window-level pointer listeners (`use-timeline-drag.ts:57-117`): leaks, multi-pointer, Esc restore.**
   - Leaks: `pointermove`, `pointerup`, `pointercancel` and the capture-phase `keydown` are removed in one place, `finish()`, which is idempotent (`done`). `finish` runs on pointerup, pointercancel, Esc and a `buttons === 0` move. The one path with no guaranteed `finish` is "no pointerup and no later pointermove" (window loses the release outside the app and the mouse never moves again): the listeners then wait until the next event. They are bounded (one set) and harmless. `handle.isConnected` guard before `releasePointerCapture` is right (the item can unmount mid-drag).
   - Multi-pointer: filtered by `ev.pointerId` for move, up and cancel, so a second pointer cannot end or move the first drag. But nothing stops a second drag from starting for another pointer (touch plus mouse), and a mouse always has pointerId 1, so a stale drag (case above) would share events with a new one and both would commit on the next pointerup. Very unlikely on a macOS trackpad or mouse, so Low (R1-4). A module-level "active drag" that cancels the old one at the start closes it.
   - Esc: `onKey` (window, capture phase, `stopPropagation`) calls `finish(false)`, which restores `left/width/transform`, clears `data-invalid`, drops the listeners and releases capture, so the later `pointerup` is ignored. Correct by reading. No unit test and no e2e covers Esc (the e2e list has "lost capture", "refused springs back", lock tests, no Esc) (R1-4).
   - `buttons === 0` on a move commits the last target. After a release outside the app this commits where the pointer last was, not cancels. That matches "release = drop", so I accept it. A pen or touch contact reports `buttons` 1, so it is not hit.
   - Reproduced-by-dev cause of the flake is still unknown ("Chromium released capture mid-drag"). The fix does not need the cause: the drag no longer depends on capture. I agree with the dev's own limit: 130 passes do not prove the drop is gone, only that it no longer matters. The ruler scrub (`TimeRuler.tsx`) still depends on capture, as the dev notes; a lost capture there only stops the scrub.
3. **M2 source-lock refusal (`timeline-actions.ts` `commitMove`: `isLocked(trackId) || (source && isLocked(source.trackId))`).**
   - Correct and consistent with "a locked track neither gives up nor receives an item". The drag already cannot start on a locked track, so the source check guards other callers. It is not pinned: `test_actions_commit_move_within_locked_source_track_refused` moves within the locked track, so the destination check fires first; the mutant that removes only the source check survives. A move from locked V1 to unlocked V2 has no test (R1-2). `commitTrim` still has no lock check; trim can only start from an unlocked track via the UI, but my earlier advice was one `isLocked` helper for every commit (R1-2).

### New and remaining findings

#### Medium
- **R1-1. `placeClipCommand`'s end-edge alignment is unpinned.** `commands/timeline-commands.ts` `alignUs(d, o.startUs, [], lengthUs)` can be reverted (`[]` only) with 101/101 green, because the M4 test places a 300-frame asset whose placed start is already on the grid. H1 was the High finding and the same rule in the drop path has no regression test (T2, T1). Fix: add the `k = 53`, `N = 4` case to `snap-then-command-flush.test.ts` through `dropAsset` (asset of 133334 us = 4 whole frames, neighbour starting at `frameToUs(53)`), and assert the end equals the neighbour start.

#### Low
- **R1-2.** M2 source-lock refusal unpinned (above); add "move from locked V1 to unlocked V2 is refused", and call the lock check from `commitTrim` too.
- **R1-3.** M1 test pins only `ok === false`, not that the failure is INTERNAL or why; the INTERNAL-vs-VALIDATION choice is a ruling that nothing records. Also `splitSelectedAtPlayhead` refuses a half of `minUs - 1` us (a visually one-frame half of an off-grid clip, 33332 us against `minUs` 33333 us). Rare, same off-grid precondition as before; a tolerance of 1 us would remove it.
- **R1-4.** Drag: no module-level guard against two concurrent drags; no test for Esc or `pointercancel` restore (only e2e "lost capture" and "refused springs back").
- **R1-5.** L-b: the glyph test checks the catalog; the component is not rendered in tests (node environment), so `TrackHeader` using `t(f.glyph)` is unpinned.
- **R1-6.** Detector still misses a path string under a non-path key (`{ input: inputPath }`, `{ cwd }`, `{ target: p }`) and a bare `err` argument; the logger now bounds the damage for Error values only. Accept, as the dev says "type-aware detection not done".
- **R1-7.** `tests/e2e/timeline/edit.spec.ts` is 224 lines (the 200-line cap is for code files; V2 asks to report near-cap files).

### Review-lessons re-walk
T2: 12 of 15 mutants killed; the three survivors are R1-1, R1-2, R1-5. T1: R1-1 (seeded pairs exist for `moveItem`, not for place). T5: R1-3 (INTERNAL policy not stated by a test). G4: `serialise` is now deep (JSON replacer recurses), nested errors covered by the dev's test. S3: the split asymmetry from M3 is closed (clamp on both halves).

### Recommended actions
1. R1-1: one test through `dropAsset` for the placed-clip end-edge rule (likely 5 lines).
2. R1-2: one test for source-only lock, and `isLocked` in `commitTrim`.
3. Optional: active-drag guard and an Esc test (R1-4) before P07 reuses the pattern for scrubbing.
4. `project-manager`: P05 to 7/7 and T-027 done on the Plan tasks line; carry R1-1..R1-7 and the earlier open items (menu Cmd+Z manual check, `DEFAULT_SUBTITLE_STYLE`, M1/8 GB perf) in T-018.

### Questions for the user

1. Is `INTERNAL` acceptable for the "split half under one frame" refusal until the store gets a typed rejection?
   - Khuyến nghị: yes now; when the store is next touched, add a typed edit-rejected throw that `apply` maps to `VALIDATION_ERROR`, and pin the code in the M1 test.
   - Hệ quả nếu chọn sai: a later split caller (P10-P12) that treats `INTERNAL` as a bug raises a false alarm, or shows the generic notice instead of a specific one.
   - Độ tin cậy: cao (cite `project-store.ts` `apply`, `timeline-actions.ts` `splitSelectedAtPlayhead`, `timeline-commands.ts` split).
2. Should the macOS Cmd+Z manual check (Q1 of the first review) still be done before P13?
   - Khuyến nghị: yes, unchanged: one manual run on a real build, and an explicit app menu with custom Undo/Redo if the native menu wins.
   - Hệ quả nếu chọn sai: keyboard undo may do nothing in the real app while every automated test is green.
   - Độ tin cậy: thấp (the dispatch order is in the compiled Electron binary; not verifiable here).
