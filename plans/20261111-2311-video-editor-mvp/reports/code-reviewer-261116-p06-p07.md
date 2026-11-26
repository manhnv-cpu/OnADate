## Verdict
- Critical issues: 0
- Risk: high (1 High, 6 Medium, Lows below)
- Secret scan: clean (security-scanner on 71 files, 0 findings; type-safety-check 4 "high" = `{}` object literals and 2 low = import alias / test cast, all false positives)
- Typecheck: pass (`npm run typecheck`, both tsconfigs, exit 0, run by me)
- Lint: pass (`npm run lint`, exit 0, run by me)
- Build: not run (told not to; tester owns `out/`). `check:test-hooks` not run for the same reason
- Tests: unit subset 388/388 (48 files: `tests/unit/main/media`, `tests/unit/main/logging`, `tests/unit/renderer`, which holds preview, timeline, relink-commands) + integration `tests/integration/relink` 22/22, all run by me. Full unit, e2e, perf, golden: not run (told not to, or out of the allowed set)
- Handoffs: security-auditor (P06 builds a walk from a user-picked folder and grants read to the files it finds)
- Plan tasks: 13/13 delivered per dev reports (P06 6/6, P07 7/7), missing: none. T-031 caveat: AC-015/AC-016 measured on M2 16 GB only, M1 8 GB not run. H1 below blocks calling P07 "done" in the reviewer sense

## Scope
- No git range (repo nearly uncommitted, told not to run git). Reviewed by file list as on disk 2026-11-16.
- P06: `src/main/media/{relink-service,relink-walk,relink-ipc}.ts`, `src/renderer/features/relink/**` (8 code files, 2 locales), `project-ui-store.ts` 54-57, tests listed in the brief (read names and the cases behind the focus items).
- P07: `src/renderer/preview-engine/**` (21 files, read all except `frame-stats` details), `src/renderer/features/preview/**` (12 files), `TimeRuler.tsx`, test names under `tests/unit/renderer/preview`, `tests/e2e/preview`, `tests/perf/preview-playback.spec.ts` (names only).
- P05 round 2 confirm: `drag-session.ts`, `use-timeline-drag.ts`, `timeline-actions.ts` 44-113, `TimeRuler.tsx`, `timeline-fix-round2.test.ts`, `drag-session.test.ts` (names).
- Context: plan phases 06/07, both dev reports, `code-reviewer-261115-p05-t027-review.md` (R1-1..R1-4), `src/shared/ipc-contract.ts:56`, `ipc-schemas.ts`, `path-guard.ts`, `fingerprint.ts`, `io-errors.ts`, `error-code.ts`.
- Negative control: a scratch vitest with a fake WebGL context (in the session scratchpad, not in the repo) for H1.
- Base..Head: n/a.

## Critical
none

## High

### H1. Texture is not re-uploaded when a pooled `<video>` is recycled for another clip (stale picture)
`src/renderer/preview-engine/gl-compositor.ts:89`:
```ts
if (rec.frameId === frameId && rec.w === w && rec.h === h) return false;
```
The texture record is keyed by the `<video>` element (`textureFor(ctx, layer.el, ...)`, line 118 area), but the `frameId` that decides "new picture" is `entry.frames` (`layers.ts:29`), and `entry.frames` restarts at 0 for every pool entry (`video-pool.ts:91`, `frames: 0`). The pool recycles elements LIFO (`free.pop()`). So: clip A on element E uploads at frameId 1; seek into clip C, A is released, E is handed to C, C's counter reaches 1 after its first seek, equal size (two 1080p proxies, the normal case) => `upload` returns false and the compositor draws A's old picture as C's frame. It stays until C presents another frame (a paused editor sees it until the next seek). The counter is only equal after few frames, so it hits mostly in paused scrub (the editing case), rarely in playback.
- Reproduced at compositor level: scratch test `render([layer(1)])` twice with the same element and `frameId: 1` returns uploads `1` then `0` (expected 1). Not reproduced end to end (e2e not allowed); the pool half is by reading (`acquire` resets `frames`, `release` does not touch the texture record).
- Why the suite is green (T1, T2): every preview e2e seek either starts from a fresh element or recycles nothing (the "cut" test 59 -> 150 uses a prerolled second element). The 50-seek perf run checks latency, not content.
- Fix: give `frameId` a pool-wide monotonic source (e.g. `frames` starts from a pool counter that never repeats), or reset `rec.frameId = -1` when the pool releases an element, or key textures by entry. Add a test: unit on the compositor with a stub context (as in my probe) plus an e2e that seeks clip 1, then clip 4 of a 6-clip track and decodes the frame code of 4.

## Medium

### M1. A seek that lands while `play()` is still starting leaves the engine "playing" with no clock
`preview-engine.ts:108-111`:
```ts
const wasRunning = clock.isRunning();
...
if (seq === seekSeq && wasRunning && playing && !disposed) { clock.start(posUs); ...
```
`play()` (line ~152) sets `playing = true` and starts the clock only after `audio.resume()` and `settle()` finish (up to tens of ms, 2 s worst case). Any `seek()` in that window bumps `seekSeq`, so the play chain aborts (`seq !== seekSeq`), and the seek itself does not restart because `clock.isRunning()` was false. Result: `playing === true`, transport shows pause icon, nothing advances. Triggers: `setProject` -> `void seek(posUs)` (called on every `derived` change, e.g. a thumbnail or waveform finishing during import), a `ResizeObserver` callback, a ruler click right after Space. Fix: use `playing` instead of `clock.isRunning()` to decide whether to restart after the seek, and add a unit test with a fake clock/pool that seeks between `play()` and the resume resolving.

### M2. `settle()` after `dispose()` can create video elements and a new `AudioContext` that nobody closes
`preview-engine.ts:160`: `.then(() => settle(posUs, seq))` runs even when `dispose()` happened while `audio.resume()` was pending (first play, context suspended). `settle` calls `renderer.sync` before checking `disposed` (lines 69-71). `pool.dispose()` emptied `all`/`free`, so `acquire` creates fresh `<video>` elements (src set to `beto-media:` URLs) and `audio.attach` calls `context()` which builds a new `AudioContext` (ctx is null after `audio.dispose`). Chromium caps live AudioContexts, and the elements keep loading. Window is narrow (switch project right after pressing play), but the lifecycle was a stated focus. Fix: `if (disposed) return false` first in `settle`, and in `renderer.sync` callers; add a test with a fake pool.

### M3. No error containment in the rAF loop
`preview-engine.ts:90-91`:
```ts
const res = renderer.sync(now, true);
void renderer.draw(now, res.active).then((fresh) => stats.tick(now, fresh));
```
A throw in `sync` (e.g. `createMediaElementSource` throwing inside `onCreate`, `fromMediaUrl`) exits `tick` before `schedule()`: the loop dies, `playing` stays true and the clock keeps running, with no log and no signal. A rejection from `draw` (`PREVIEW_GL_UNAVAILABLE` after dispose, or `overlayBitmapsAt` once P10 replaces the stub and its rasteriser fails) has no `.catch`, so it is an unhandled rejection at 30 per second. Same for `void seek(...)` / `void settle(...)` call sites. Fix: try/catch around sync, `.catch` on draw that logs a code (not a message) and counts it in `debug()`, and a defined behaviour (pause and notify, or skip the frame) with a test (checklist 3, G6).

### M4. `captureFrame` ignores that the frame never arrived
`preview-engine.ts:178-179`:
```ts
await settle(posUs, seq);
if (seq === seekSeq) return renderer.capture(renderUs(posUs), width, height);
```
`settle` returns false when a `<video>` did not present the sought frame within 2 s (or errored), but the result is dropped, so a golden capture (P09) silently contains the previous or a black frame, and a golden test would then pass or fail for the wrong reason (S1). Fix: when `settle` resolves false, retry once, then throw `PREVIEW_FRAME_TIMEOUT`.

### M5. GPU resources are never freed; the context-loss path is unexercised and fragile
- `gl-compositor.ts:40,81`: textures live in a `WeakMap`, but a `WebGLTexture` is not freed by GC of its key. Video textures are bounded by the pool cap, but overlay textures are created per `ImageBitmap` (line 136) and never `deleteTexture`d, and the compositor never calls `bitmap.close()`. P10 will feed a new bitmap whenever a text or cue changes, so this leaks GPU memory until the canvas dies. `dispose()` (line 160-166) deletes the program only; no `WEBGL_lose_context`, so each project switch (new canvas, `PreviewStage` keyed by id) leaves a live context behind until GC (Chromium warns at 16).
- `gl-compositor.ts:63-67`: `onRestored` calls `init()` with no try/catch; if shader build throws, `lost` stays true and the preview is black forever with no signal. The dev says a lost context "cannot be forced reliably": in Chromium it can, via `canvas.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext()` then `restoreContext()`; my probe also shows the compositor is testable with a stub context. The ADR/phase Risk Assessment lists context loss explicitly, and it has no test.
- Fix: delete the texture and close the bitmap after drawing overlays (define the ownership in `overlay-pass.ts` now, since P10 owns only the body), `loseContext()` in dispose, try/catch in `onRestored` with a `contextLost` signal, one test for lost, restored and draw-skipped-while-lost.

### M6. Undo of a relink brings back the old path but not the "missing" flag
`relink-flow.ts` `applyRelinks` calls `d.markFound(ids)`; nothing re-adds the ids after Undo (dev Deferred gap and Q1). After Undo the asset points at a file that is not there, the dialog does not reopen, preview and export hit a missing file with no prompt until the project is reopened. The command itself is correct (`relinkAssetsCommand`, id kept, one history step, covered by `test_relinkAssetsCommand_many_assets_is_one_undo_step`). Accept as an MVP gap only with a tracked follow-up (see Question 3).

## Low
- L1 `relink-walk.ts:27-45`: the 20,000 cap counts regular visible files only; the number of directories, hidden entries and `next` array size are unbounded (G5). A folder tree of millions of empty directories is walked completely. Add a directory cap (and a depth cap) next to `maxFiles`.
- L2 `relink-service.ts` search loop: `deps.grantRead(file.path)` calls `allowRead`, which throws when the file vanished between `lstat` and grant; the outer `catch` turns that into `mapIoError(err)` and discards every match already found. Catch per file and `continue`.
- L3 `relink-service.ts` asymmetry (S3): `checkRelinkCandidate` refuses `isDerivedPath(path)`, the walk does not test each file. Harmless today (a cache file cannot have the asset's fingerprint) but the two branches differ; also the unit suite has no `searchRelinkFolder` case for a cache folder (only `checkRelinkCandidate` has `a_cache_file`).
- L4 `relink-walk.ts`: `readdir` of a subfolder follows a symlink that replaced it after the parent listing (TOCTOU), and `fingerprintOf(file.path)` runs after `lstat` (fingerprint uses `O_NOFOLLOW`, good, but `grantRead(file.path)` canonicalises and would grant the target of a swapped link). Needs a local attacker with write access to the picked folder; note for the auditor, not a blocker.
- L5 `relink-service.test.ts:220`: `it.each([...])('test_relinkCheck_%s_is_MEDIA_NOT_FOUND')` uses an interpolated name (T6). Vitest here is 5.1.0, so likely fine; replace with a `for` loop to be safe.
- L6 `use-timeline-drag.ts` / `TimeRuler.tsx`: see P05 confirm. `TimeRuler.tsx:39` stops ANY active scrub on a new press, the comment says "same pointer"; the drag guard refuses a second pointer instead. Make them behave the same or fix the comment.
- L7 `clock.ts` `PlaybackClock.seek` is never called in production code (only `clock.test.ts:53`). YAGNI, remove or use.
- L8 `preview-engine.ts` is 199 lines, `video-pool.ts` 190 (V2): the next edit breaks the 200 cap. Split `captureFrame`/`play` into a small module.
- L9 `tests/support/assert-no-test-hooks.ts:9`: the release gate matches only `__beto(Main)?Test|__TEST_HOOKS__`, not `capturePreviewFrame`/`seekAndWait`. With `if (__TEST_HOOKS__)` removed the hook closures may stay in the bundle as call arguments; they are unreachable, but the gate would not notice a hook registered outside `registerTestHook`. Add the hook names to the marker. I could not verify a release bundle: `out/` currently holds the tester's hooks build (8 hits), and I was told not to build.
- L10 `relink-flow.ts` `acceptMismatchedFile`: `media:import` queues derived jobs under a throwaway asset id (dev ruling, disclosed); bin progress for that asset may not show. Fine for MVP; note it.
- L11 `RelinkDialog.tsx`: `aria-modal` without a focus trap, Tab leaves the dialog; `useTransportKeys` still handles arrow keys while the dialog is open.
- L12 Stale docs/comments noted by the dev: `docs/DEVELOPMENT_GUIDELINES.md:13`, `src/main/media/media-protocol.ts` comment, `docs/API_CONTRACT.md:59` (see ruling 1). Owners: docs-manager and the P03/P04 owner.
- L13 Two test files exceed 200 lines (`relink-service.test.ts` 246, `relink-flow.test.ts` 238); the rule targets code files, so only a note.

## Tech debt
- `gl-compositor.ts:40` texture lifetime (M5), carry into P10 task before overlays go live.
- `preview-engine.ts` has no top-level failure policy (M3); P10 and P12 add more async work to `draw`.
- `relink-walk.ts` directory/depth cap (L1).
- No ADR or doc yet for "relinkCheck returns an error, never `match:false`" (ruling 1).

## Declined to judge
- AC-015/AC-016 on M1 8 GB: not verifiable here; the M2 numbers (0.22% dropped, p95 32.1 ms) were not re-run by me.
- Audio quality and A/V sync by ear: the dev checked graph state only; I did not listen.
- `webglcontextlost` on real GPU hardware and the visual look of the shader: no test, no device.
- e2e/perf results: not run by me; I read test names and the dev's numbers only.
- Whether `check:test-hooks` passes on a clean release build: not run (told not to build).

## Judgement of the dev rulings
P06
1. `FINGERPRINT_MISMATCH` as an error with `details.candidateFingerprint`, success always `match: true`: ACCEPT. It is what the phase file says (`Result<{match: true; ...}>`) and `src/shared/ipc-contract.ts:56` still types `match: boolean`, so the `false` branch is never produced. Add one sentence to `docs/API_CONTRACT.md:59` (docs-manager); no contract bump.
2. `candidateFingerprint.durationUs` 0 when ffprobe cannot read: ACCEPT, the UI re-measures via `media:import`.
3. Same bytes but ffprobe fails => `MEDIA_PROBE_FAILED`: ACCEPT.
4. Exact `durationUs` equality: ACCEPT (same bytes => same probe value). Order is size -> `headTailSha256` -> `durationUs` as required; probe runs only after the hash matched in the search. In `checkRelinkCandidate` ffprobe also runs on a mismatching file (to fill `candidateFingerprint`); acceptable and disclosed.
5. One history step for a folder search: ACCEPT; the phase signature `relinkAssetCommand` is kept.
6. Symlinks skipped entirely, BFS in name order, cap counts visited regular visible files: ACCEPT for the Security Considerations line (`Dirent.isFile()/isDirectory()` are false for links, then `lstat` re-checks).
7. Guard names differ from the phase text: ACCEPT, matches `path-guard.ts` (`resolveAllowed(p,'read')`, `allowRead`, `allowReadDirectory` from `dialog:pickFolder`).
8. Cache-dir refusal for check and folder: ACCEPT (see L3 for the per-file gap).
9. "Vẫn dùng file này" through `media:import`: ACCEPT with L10.
10. Extra tests under `tests/integration/relink`: ACCEPT.
P07
1. Optional 2nd argument and extra handle methods: ACCEPT (additive; the `PreviewEngine` type equals the phase text).
2. 2 us lookahead: ACCEPT. `activeAt`: per lane the clip active at `t+2us` wins, else the one active now; `wantedClips` uses the same `at`. Tests sweep 33320..33350 us.
3. AC-015 threshold `fps >= 28.5` plus `dropped <= 5%`: ACCEPT as a reading, owner to confirm (Question 1).
4. `isDrawable` via rVFC frames: ACCEPT, but see H1: the same counter is reused as the texture version and that is wrong across recycled elements.
5-6. Pool per clip, un-awaited audio-only seeks: ACCEPT.
7. `captureFrame` retries 5 times: ACCEPT, but see M4.
8-9, 12-13. Probes, keyed stage, preset-size capture, extra `getPreviewDebug` hook: ACCEPT.
10. `clipGainAt` stub 1: ACCEPT.
11. TimeRuler scrub moved to window listeners: ACCEPT (see P05 confirm).

## P05 fix round 2 confirm
Confirmed closed, with notes. Read against R1-1..R1-4:
- R1-1 (`placeClipCommand` end-edge): pinned by `timeline-fix-round2.test.ts:26` (asset 133 334 us, neighbour at frame 53). Dev shows a one-line mutation red. OK.
- R1-2 source lock + trim lock: `timeline-actions.ts:86-95` `commitMove` checks both source (`trackOf(ref)`) and destination; `commitTrim` refuses on a locked track (lines 91-95). Tests at lines 46, 58, 66. OK.
- R1-3 (INTERNAL pin, 1 us tolerance): `timeline-actions.ts:62` `minUs = frameToUs(1, fps) - 1`; tests at lines 78, 91, 104. OK.
- R1-4 drag guard: `drag-session.ts` is sound. `finish` is idempotent; `up`/`cancel` filter by `pointerId`; Esc and `pointercancel` restore and commit nothing; `createDragGuard.tryStart` refuses another pointer, cancels a stale same-pointer drag, and `release` frees only its own entry (test at `drag-session.test.ts:111`). `use-timeline-drag.ts`: listeners on `window`, `ev.pointerId` filter, `ev.buttons === 0` -> `finish(true)`, guard taken before the style snapshot (so the stale drag restores first), `setPointerCapture` wrapped in try/catch so a vanished pointer does not hold the guard, and `session` is referenced before its `const` only inside a callback that runs later (no TDZ hit).
- Notes: (a) the DOM glue in `use-timeline-drag.ts` (the `buttons === 0` commit, capture failure) has no unit test; Esc is covered by `drag-cancel.spec.ts`, which the tester ran. (b) a drag whose item is deleted by undo mid-drag still commits on pointerup against a stale ref; the store refuses it, so no corruption. (c) 119 lines, under the cap.
TimeRuler reuses the pattern correctly: window `pointermove`/`pointerup`/`pointercancel`, `ev.pointerId` filter, final seek then stop when `buttons === 0`, re-press stops the previous scrub, `useEffect` cleanup stops on unmount. Differences: it stops any active scrub on a press (L6), and only the "ends on a move without buttons" case has an e2e (`transport.spec.ts:121`); "re-press cancels old" and "unmount stops" have no test.

## Positive observations
- Log hygiene in P06 is clean: every `log.*` call carries `errorCode(err)`, `probed.error.code` or counts; `mapIoError` details carry the errno only; the repo-wide source scan test passed in my run.
- P06 path guard is used correctly: folder must come from `resolveAllowed(...,'read')` of a `dialog:pickFolder` grant, cache dirs refused, `computeFingerprint` opens with `O_NOFOLLOW|O_NONBLOCK`, files that match get `allowRead`, request schemas cap `assets` at 5000.
- P06 policy edges are pinned by tests (hidden/.app/symlink skip, cap with unresolved ids, no grant, same size different content, same hash different duration, probe failure).
- P07 stub signatures match the phase file exactly; only `beto-media:` URLs reach `el.src` (validated by `fromMediaUrl` in `wantedClips`); hook registration sits behind `__TEST_HOOKS__`; `captureFrame` has no caller except the hook; pool is hard-capped with LIFO reuse; one `MediaElementAudioSourceNode` per element, detached on destroy; rAF has one pending id, cancelled in dispose.
- Clock: resync only when `abs(video - expected) > 1 frame` and at most once per 300 ms per element, no `playbackRate` nudging.

## Recommended actions
1. H1: fix the texture version (pool-wide counter or reset on release) with the compositor stub test and a recycle e2e. Blocks calling P07 done.
2. M1, M2, M3, M4: engine state-machine and failure policy fixes with unit tests using the existing fake pool; one round, small.
3. M5: texture/bitmap ownership and context-loss test before P10 starts (P10 inherits the leak).
4. Run `security-auditor` on the P06 folder walk and grants (L1-L4 as input).
5. `docs-manager`: one sentence for `media:relinkCheck` in `docs/API_CONTRACT.md:59`, plus the two stale lines from the dev report.
6. `project-manager`: P06 and P07 as delivered with the carried items above; carry L-items to T-018.

## Questions for the user
1. AC-015 reads "fps >= 30 and dropped <= 5%". The dev checks `fps >= 28.5` and `dropped <= 5%` because content is 30 fps CFR. Accept this reading?
   - Khuyến nghị: accept and reword AC-015 at P14 (same reading as the P00 E1 ruling).
   - Hệ quả nếu chọn sai: a literal 30.0 fails on every real run (29.92 measured), so a correct engine looks broken.
   - Độ tin cậy: trung bình (spike ruling and the 29.92 figure are in the dev report; the owner's intent is not written down).
2. Keep `media:relinkCheck` answering a different file with the error `FINGERPRINT_MISMATCH` (res `match` always true), or change contract `ipc-contract.ts:56` to drop `match`?
   - Khuyến nghị: keep the behaviour, add the doc sentence now, drop `match` from the type at the next contract bump (v3).
   - Hệ quả nếu chọn sai: a client that waits for `match:false` (as `docs/API_CONTRACT.md:59` suggests) never sees it and mis-handles mismatches.
   - Độ tin cậy: cao (phase-06 file, contract line and dev ruling all cited).
3. Undo of a relink does not re-flag the asset as missing. Fix in P06 now or leave to reopen?
   - Khuyến nghị: leave for MVP, but record it in T-018 with a `projectStore` subscription as the fix; a missing-file check on the preview side (proxy fetch fails) would also cover it.
   - Hệ quả nếu chọn sai: after Undo the user gets a black preview and a failed export with no relink prompt until the project is reopened.
   - Độ tin cậy: trung bình (behaviour is stated in the dev report; I did not run the UI path).
4. Run the preview perf on M1 8 GB before P09 builds on this engine, or only at P14?
   - Khuyến nghị: once before P09; H1 and M1 changes touch the render path, so rerun after fixing them anyway.
   - Hệ quả nếu chọn sai: a miss found at P14 costs a pool/seek redesign after P09-P12 have coupled to it.
   - Độ tin cậy: trung bình (M2 margins are large: 0.22% vs 5%, 32 ms vs 200 ms, but ADR-001 condition 6 names the M1).
5. Symlinks inside the picked folder are skipped even when they point inside it. Accept?
   - Khuyến nghị: accept; it is the strictest reading of "không theo symlink" and a user can pick the file by hand.
   - Hệ quả nếu chọn sai: users who organise media with symlinks see those assets as unresolved.
   - Độ tin cậy: trung bình (phase text is silent on links inside the folder).

---

# Re-review 1 (confirm-only, 2026-11-17)

Input: "Fix round 1" in `fullstack-developer-261116-p07-preview.md` (H1, M1-M5, L6) and in `fullstack-developer-261116-p06-relink.md` (security S-01..S-04, my L2), plus a later P06 edit. Scope: only my open items H1, M1-M5, L6, P06 L1-L4. M6 and L5, L7-L13 were not part of this round and are unchanged (M6 still open, see Question 3 of the first review).
Method: re-read every changed file; mutation checks run on a scratch copy of the project under the session scratchpad (`.../scratchpad/mut`, `node_modules` and `vendor` symlinked), one line changed, targeted unit run, file restored from the checkout. The checkout was not edited.
Snapshot: the P06 dev changed `relink-service.ts`, `relink-walk.ts`, `relink-cache-guard.ts` and two P06 tests at 08:02:45 while I was reviewing (a backstop timer for a hung filesystem call, a `queued` folder cap, and a cache guard that now lets a root that merely HOLDS the cache through, "re-audit 1, PM ruling"). I re-synced and redid the P06 mutations on that version; all P06 statements below are for the files as of 08:02:45. If they change again, this table is stale for P06.

## Verdict
- Critical issues: 0
- Risk: medium (0 High, 1 Medium new, Lows below)
- Secret scan: clean (security-scanner on 80 files, 0 findings; type-safety-check 5 "high" = `{}` literals, 7 low = casts in test fakes and one old `path-guard.ts:33`, all false positives)
- Typecheck: pass (`npm run typecheck`, exit 0, run by me, last run after the 08:02:45 edit)
- Lint: pass (`npm run lint`, exit 0, run by me, same)
- Build: not run (told not to; `out/` owned by another dev). `check:test-hooks` not run
- Tests: unit subset 347/347 (39 files: `tests/unit/renderer/preview`, `renderer/timeline`, `renderer/relink-commands`, `main/media`, `main/path-guard`, `main/logging`, `main/dialog`); integration `tests/integration/relink` 29/29 on the final run. One earlier run of the same folder in this round gave 27/28: `test_relink_project_5_assets_moved_folder_all_relinked_no_missing` failed with `jobs did not finish in time` after 943 s (the harness wait for derived jobs, `relink.test.ts:39`). It did not reproduce: that test alone 1/1 (4.5 s), the folder 28/28 (4.6 s), then 29/29. Cause unknown (load average 5 at the time; unrelated idle `fake-ffmpeg --mode=hang-silent` processes from another session's scratchpad were present and are not mine, so I did not touch them). e2e, perf, full unit/integration: not run
- Handoffs: none new (the security audit round that produced S-01..S-04 is already feeding P06)
- Plan tasks: 13/13 delivered, missing: none. P07 numbers (M2 only, not M1 8 GB) unchanged

## Status per item
| Item | Status | Where | Would its test fail if the fix were reverted? (my mutation, scratch copy) |
|---|---|---|---|
| H1 stale frame after recycle | closed (e2e-pinned wiring, see R-2) | `preview-engine.ts:41-44` `onRelease` -> `gl.releaseTexture(el)`; `gl-compositor.ts:~165` `releaseTexture: (el) => store.release(gl, el)`; `gl-textures.ts` `release()` deletes record and GPU texture | compositor `releaseTexture` made a no-op: 2 red (`..._recycled_element_uploads_again_after_releaseTexture`, `..._releaseTexture_deletes_the_gpu_texture_once`). `store.release` not deleting: 1 red. Removing the `gl.releaseTexture(el)` call in `preview-engine.ts:43`: 73/73 green, no unit test fails. Only the dev's e2e `pool-and-context.spec.ts` pins that call; its log `e2e-red-h1.log` shows the red before the fix (`Expected: 96 / Received: 225`, 2 failed) and `e2e-green.log` 13 passed. I did not run e2e |
| M1 seek during pending play | closed | `playback-controller.ts:120` `if (seq === seekSeq && playing && !disposed)`, stats `start` vs `discontinuity` | `playing` -> `wasRunning`: 1 red (`..._seek_while_play_is_waiting_for_audio_still_starts_the_clock_at_the_seek_target`) |
| M2 settle/capture/audio after dispose | closed | `playback-controller.ts:45` early return, `seek`/`play`/`refresh`/`captureFrame` guarded, `audio-engine.ts:34` `if (disposed) return null`, `dispose()` order in `preview-engine.ts` (controller first, pool before gl) | settle guard removed: 1 red (`..._dispose_while_audio_resumes_never_syncs_the_pool_afterwards`); audio guard removed: 1 red (`test_audioEngine_resume_and_attach_after_dispose_open_no_new_context`) |
| M3 rAF loop containment | closed | `playback-controller.ts:63-99` try/catch around `sync`, `.then(ok, err)` on `draw`, `settle` never rejects; `frame-failures.ts:4,20` streak of 120 | streak cap 120 -> 100000: 1 red (persistent failure test); streak reset removed: 1 red; `if (playing) schedule()` removed: 3 red |
| M4 capture ignores failed settle | closed | `capture-retry.ts:5,26` retry once then `PREVIEW_FRAME_TIMEOUT`; superseded retries kept | `MAX_WITHOUT_FRAME` 2 -> 1: 2 red; `if (ready)` dropped: 2 red |
| M5 GPU resources, context loss | closed, but see R-1 | `gl-textures.ts` (video texture freed on release, overlay LRU cap 8, `reset`, `disposeAll`); `gl-compositor.ts:80` `onRestoreFailed` in try/catch, `:138` closed bitmap skipped, `:172` `loseContext()` in dispose; ownership note in `passes/overlay-pass.ts` | `dispose` without `loseContext`: 1 red; without `disposeAll`: 1 red; restore try/catch turned into a throw: 1 red; cap 8 -> 800: 1 red; closed-bitmap skip removed: 1 red. Dropping the state reset inside `onLost` (`gl = null; program = null; store.reset()`): 73/73 green (redundant with `init()` and `lost`, untested, Low) |
| L6 TimeRuler comment | closed | `TimeRuler.tsx:39` comment now says a new press ends any active scrub, a second finger takes over | comment-only, no test needed; behaviour accepted by ruling |
| P06 L1 directory/depth caps | closed | `relink-walk.ts:44-62` (`queued` cap on queued folders, depth cap with `stoppedBy 'depth'`, device check, `expired()` inside the entries loop); `relink-service.ts:21` `RELINK_LIMITS` (50,000 folders, depth 32, 120 s); the flat-folder gap I left open (no deadline inside the entries loop) is closed too | queued cap removed: 2 red; depth cap removed: 2 red; device check removed: 2 red |
| P06 L2 vanished file loses all matches | closed | `relink-service.ts` `grantInside` (try/catch around `grantRead`, log by `errorCode`) | try/catch removed: 1 red (`..._one_file_that_vanishes_before_its_grant_leaves_the_other_matches`) |
| P06 L3 per-file cache check | closed | `relink-service.ts:120` `deps.isDerivedPath(file.path)`; root refused at `:103` only when the root is or lies inside a derived folder | per-file check removed: 1 red; root check removed: 1 red; guard put back to "also refuses a root that holds the cache": 3 red (so the new PM ruling is pinned) |
| P06 L4 TOCTOU | closed for the exposure | `grantInside` canonicalises with the guard's resolver and requires `isInside(root, canonical)` before granting; plus S-01 `allowSearchRoot`/`takeSearchRoot` (`path-guard.ts:110-121`, single use, not a read grant; `dialog-ipc.ts:80`) | inside-root check removed: 1 red (`..._match_resolving_outside_root_is_not_granted`); `delete` -> `has` in `takeSearchRoot`: 1 red in `tests/unit/main/path-guard.test.ts`; dialog wired back to `allowReadDirectory`: 1 red in `tests/integration/relink/pick-folder.test.ts`. Residual: through a directory swapped for a link after the listing the walk can still HASH a file outside the root; it is never matched or granted (CPU/IO only) |

Also checked in the P06 round: `searching` flag set before the search and cleared in `finally`, `JOB_RUNNING` returned before `takeSearchRoot` so a refused call keeps the picked root (flag removed: 1 red); the backstop `Promise.race([running, hung])` frees the flag and returns partial matches when a filesystem call never settles (race removed: 2 red), the abandoned search cannot grant after the cut (`progress.cancelled` is checked after the hash and after the probe, right before `grantInside`). Dropping the `progress.cancelled ||` term in `expired()` is not caught (120/120), the two explicit checks cover it: redundant, not a defect. The dev's second P06 ruling (a root that holds the cache is searched, cache files skipped one by one): accept; a cache file cannot carry an asset's fingerprint, the cost is walk budget spent inside the cache.

## New findings
### Medium
**R-1. `loseContext()` in `GlCompositor.dispose()` breaks the preview under React StrictMode (dev builds).**
`gl-compositor.ts:172`: `gl.getExtension('WEBGL_lose_context')?.loseContext();` and `src/renderer/main.tsx:19` renders inside `<StrictMode>`. In development React mounts an effect, runs its cleanup and mounts it again on the SAME canvas element: `use-preview-engine.ts` effect (`deps [canvasRef]`) calls `engine.dispose()` then `createPreviewEngine(canvas)` again. The second `canvas.getContext('webgl2', ...)` returns the same, now lost, context object (a canvas keeps its context; the first compositor's listeners were removed before the loss, so nothing calls `preventDefault` and it is never restored). `buildProgram` then gets `null` from `createShader` and `gl-program.ts:11` throws `PREVIEW_GL_UNAVAILABLE` inside the effect. There is no error boundary in `src/renderer` (rg found none), so `npm run dev` (`electron-vite dev`) loses the whole tree on the first project with a preview. Production builds do not double-run effects, and the same canvas is not reused after a project switch (`PreviewStage` is keyed by project id), so the e2e on the production bundle cannot see it. Evidence: by reading and the WebGL context rules; I did not start a dev build (not allowed) and the fake GL cannot model browser semantics, so not reproduced. Introduced by the M5 fix.
Fix: do not call `loseContext()` from `dispose()`; free textures and the program (already done) and let the canvas go with its element, or call `loseContext()` only when the canvas is being discarded (give the hook a fresh canvas per effect run), and add a note plus a test that creates, disposes and creates again on the same canvas stub.

### Low
- **R-2.** H1: the one line that closes the High finding in production, `preview-engine.ts:43`, has no unit test (mutation survives 73/73); only the e2e pins it. The engine glue is hard to build in node; either extract the pool `onRelease` wiring into a small function that a unit test can call, or keep the e2e in the CI `verify` job and say so in the plan.
- **R-3.** `playback-controller.ts` is 199 lines (V2), and `relink-service.ts` grew to 194. Both are one edit from the cap. Move `tick`/`frameFailed` out of the controller and `Progress`/`finish`/the backstop out of the service. Also two blank lines at `playback-controller.ts:24-25`.
- **R-4.** `report-code.ts:9`: `console.warn` is the only renderer console write (`no-console: error` has one `eslint-disable` with a reason), codes only, once per code per engine: acceptable, but nothing in the renderer forwards console output, so in a packaged app nobody sees `PREVIEW_RENDER_FAILED`. `createCodeReporter` takes `(code: string)`: a union type for the codes would stop a message being passed by mistake.
- **R-5.** The 120-failure ruling (`frame-failures.ts:4`, `playback-controller.ts:63-70`: `playing=false`, clock and stats stopped, position kept, `onEnded` then `onTime`): accept as an interim. It is the only way to reach the UI today. Two things to know: the user sees plain "paused" with no explanation, and the streak is not reset by stopping, so a second Play on a still-broken pipeline stops again on the first failed frame (reasonable). A GL context that stays lost (`PREVIEW_GL_RESTORE_FAILED`) does not count: `draw` returns false instead of rejecting, so playback keeps running over a black canvas with sound. See Question 1.
- **R-6.** `gl-compositor.ts:172` aside, the context-loss e2e covers the paused case only; recovery while playing is unit-level (`onRestored` -> `controller.refresh()` does nothing while the clock runs; the loop resumes drawing once `lost` clears). Dev disclosed it.
- **R-7.** Overlay LRU cap 8 (`gl-textures.ts:16`): more than 8 simultaneous overlays would re-upload every frame. Dev question 2; keep until P10 shows real counts.
- **R-8.** The integration flake above (943 s) is unexplained; if it returns, look at `tests/support` `h.idle()` (no upper bound shorter than the test timeout).

## Declined to judge
- e2e results of both devs (preview 13, relink 106) and the perf numbers: read from their logs only, not re-run by me.
- Whether `npm run dev` really breaks (R-1): not run.
- Release bundle content / `check:test-hooks`: not run (told not to build); L9 of the first review (gate matches markers, not hook names) is unchanged. The new test hooks `losePreviewContext` and `restorePreviewContext` follow the same `registerTestHook` path.

## Recommended actions
1. R-1: remove or move `loseContext()`; one test that disposes and re-creates on the same canvas. Small.
2. R-2/R-3: extract the `onRelease` wiring and split the two near-cap files at the next touch.
3. `project-manager`: H1, M1-M5, L6 and P06 L1-L4 closed on this evidence; M6 and the first review's other Lows stay carried in T-018; record R-1 as the one open Medium.

## Questions for the user
1. Give `PreviewEngineOptions` an optional `onError(code)` so the UI can say why playback stopped (R-5, dev question 1)?
   - Khuyến nghị: yes, in the next UI-touching phase; one optional callback and one toast string, keep `onEnded` only for real ends.
   - Hệ quả nếu chọn sai: after 120 failed frames the transport silently flips to paused; users retry and blame the app, and a broken GPU path looks like a flaky button.
   - Độ tin cậy: trung bình (behaviour read from `playback-controller.ts` and its unit test; no UI run).
2. Is `npm run dev` with StrictMode part of the team's daily workflow, so R-1 must be fixed before P08 builds on this panel?
   - Khuyến nghị: yes, fix it now; it is a few lines and the production e2e will never show it.
   - Hệ quả nếu chọn sai: every developer running the dev build sees the app tree vanish when a project with a preview opens, and the cause (a lost context) is not obvious.
   - Độ tin cậy: trung bình (WebGL behaviour known and the call site is cited, but I could not run a dev build).
3. Accept the PM ruling that a picked folder which merely holds the cache (home, `/`) is searched with per-file cache skipping, instead of being refused?
   - Khuyến nghị: accept; it is pinned by 3 unit tests and the per-file check, and refusing `/` or home would block the most common "I do not know where I moved it" search.
   - Hệ quả nếu chọn sai: if the owner wants cache-holding roots refused, a search of home walks the cache folders and spends the file/time budget there.
   - Độ tin cậy: cao (mutation of the guard turns 3 tests red, behaviour read in `relink-cache-guard.ts`).
