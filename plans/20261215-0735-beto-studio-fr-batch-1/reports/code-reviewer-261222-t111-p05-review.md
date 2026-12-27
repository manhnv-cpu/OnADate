# Code review: T-111 phase 05 (image clips on timeline + preview)

## Verdict
- Critical issues: 0
- Risk: medium
- Secret scan: clean
- Typecheck: pass (`npm run typecheck`, exit 0)
- Lint: pass (`npm run lint`, exit 0)
- Build: not run separately (the `test:e2e` script ran under the lock, exit 0)
- Tests: unit `tests/unit/renderer/{preview,timeline,media-bin}` 332/332; e2e `tests/e2e/preview` 22/22 (under `with-out-lock.mjs`, exit 0, 1.2 m, includes the 3 new image specs; the video-image-video run reported `dropped: 1`, inside the accepted R2 bound). Golden, `test:integration`, `gate:release`, `test:scripts`: not run (golden and gate are the developer's evidence; I did not repeat them).
- Handoffs: none (no auth, payment, PII or new file-path-from-input code in this diff)
- Plan tasks: 9/9 delivered per the diff and report (s1-s9), missing: none. Deviations already ruled by PM: R2 (`dropped <= 4`), R3 (frames 84/85), pre-fetch-on-play from the plan Risk section (T-127).

## Scope
- Base..Head: `aa54da8` (phase 04) .. working tree, `git diff aa54da8` plus untracked files (11 files).
- Source: `media-bin/MediaBinItem.tsx`, `media-bin/media-bin-model.ts`, `timeline/commands/timeline-commands.ts`, `timeline/timeline-actions.ts`, `preview-engine/{frame-plan,frame-renderer,layers,preview-engine}.ts`, new `preview-engine/image-stills.ts` (89 lines).
- Tests: `tests/e2e/preview/preview-helpers.ts` (+ new `preview-image-clips.spec.ts`, `tests/e2e/media/import-images.spec.ts`, `tests/golden/image-clips.spec.ts`, `tests/golden/image-clip-pixels.ts`, `tests/support/image-asset.ts`, 4 new unit tests).
- Pack scanners: security 0 findings on 19 files; type-safety 19 LOW (all `as`/`!` in new tests, none in `src`; `rg "as unknown as"` over every new or changed file: 0 hits).
- Contract: `git diff aa54da8 --stat -- src/shared src/main src/preload` is empty. `CURRENT_SCHEMA_VERSION = 3` untouched, no IPC file touched, so IPC v6 is unchanged. All new `src` files under 200 lines (largest touched `frame-renderer.ts` 135).
- Mutation controls ran in a scratch copy under the session scratchpad (`.../scratchpad/mut`), not in the worktree. The worktree is unmodified by me (only this report added).

## Critical
none

## High
none

## Medium

**M1. `gateStillFetches` issues a request after it has become stale (lost-retry class on project switch / unmount).** `src/renderer/preview-engine/image-stills.ts:79-84`
```ts
async (req) => {
  while (running[other].size > 0) await Promise.allSettled([...running[other]]);
  const call: Promise<ImageBitmap> = fetch(req).finally(...)
```
The staleness test in `still-frames.ts:106` (`stale() || !(await fetchInto(...))`) runs BEFORE `d.fetch(r)`. The gate then waits (up to one main decode, up to `STILL_TIMEOUT_MS`) and calls `fetch(req)` regardless. After `dispose()` or a newer `want`, the old request still goes to main. Main cancels the running decode for any newer request (`still-frame-service.ts:104`, `stop(current, 'newer')`). Chain: engine A is disposed while a picture waits behind a video decode, engine B (a project switch builds a fresh engine) asks for its picture, then A's late request lands AFTER B's and cancels it. B counts it as a failure (not stale), keeps `waiting`, and never retries (`still-frames.ts:91-95`). That is the exact failure R1 set out to prevent, just across engines instead of across caches. Rare (needs a dispose inside the wait window), but the gate has no `dispose` or abort at all, so nothing bounds it. Same-engine variant: a stale picture request spawns an ffmpeg that the next request immediately cancels (wasted spawn, no wrong result).
Fix: give the gate a `dispose()` (flag checked after the wait, called from `preview-engine.ts` dispose) or let `FetchStill` take an `isStale` callback checked after the wait.

**M2. Mutation controls: 7 of the new behaviours can be removed and the whole preview/timeline/media-bin unit set stays green (332/332), review-lessons T2.** Run in the scratch copy against `image-stills.test.ts` + `image-clip-draw.test.ts` (and the 3 folders for the last four):
| Mutation | Result |
|---|---|
| `gated('video', 'image')` -> `gated('video', 'video')` (`image-stills.ts:87`) | 11/11 pass (survives) |
| `follow`: `missing ? now : [...now, ...ahead]` -> always `[...now, ...ahead]` (`:63`) | survives |
| `missing = false` (never "current first") (`:61`) | survives |
| `slice(0, LOOKAHEAD_MAX)` -> `slice(0, 50)` (`:45`) | survives |
| `track.hidden` skip removed in `imageLookaheadAt` (`:38`) | survives |
| `from = tUs + EDGE_TOLERANCE_US` -> `tUs` (`:34`) | survives |
| remove `images?.dispose()` (`preview-engine.ts:109`) | survives |
Killed: removing the gate entirely (1 test red), dropping `!following` (an older test, `frame-renderer.test.ts`). The `follow` test `test_imageStills_lookahead_fetches_clips_starting_within_2s` (`image-stills.test.ts:92-115`) never asserts `onReady`, so "the picture on screen is shown before the lookahead decodes" (the reason `follow` has two branches, `image-stills.ts:55-57`) is unpinned: with the mutation a paused picture would appear only after up to 4 sequential decodes and no test notices. The gate test covers only the image-waits-for-video direction; the video-waits-for-image direction (the actual R1 scenario: video debounce ends while a picture decodes) is untested. There is also no test that a rejected fetch releases the gate (`.finally`), and none for fairness (see Positive observations).
Fix: add (a) `follow` test that `onReady` fires after the current picture only, with a lookahead still pending; (b) gate test with a picture in flight then `gate.video`; (c) gate test that a rejected video fetch lets a waiting picture start; (d) lookahead cases: 4 pictures ahead -> 3, hidden track excluded, clip at exactly `tUs` or inside edge tolerance excluded; (e) `dispose` closes cached bitmaps.

**M3. The R1 scenario itself has no e2e.** `tests/e2e/preview/preview-image-clips.spec.ts` never pauses on a position where a video still (debounce 250 ms) and a picture (debounce 0) are both wanted, which is the cross-cache cancel case the gate exists for. The existing `still-frame.spec.ts` covers video only. Without it a regression of the gate shows up only as a randomly black picture in the real app.

## Low

**L1. Per-frame work while playing, even with no image clip in the project.** `src/renderer/preview-engine/frame-renderer.ts:97-102`
```ts
const all = stills || images ? stillRequestsAt(...) : [];
...
images?.follow(imageWants, imageLookaheadAt(project, idx, t, width, height), ...)
```
Every draw (60 Hz) now runs `stillRequestsAt`, `imageLookaheadAt`, `map(stillKey).join` and `want([])`, and `want` ends in `stop()` (`gen += 1`, `clearTimeout`) each time (`still-frames.ts:98`). Cost is small but it is on the playback hot path for projects without pictures. Fix: skip when `project.assets` has no `kind === 'image'` (compute once per `setScene`).

**L2. Lookahead restarts discard in-flight decodes.** `follow` passes `[...now, ...ahead]`; when the 2 s window slides (a new picture enters, or a cut turns an `ahead` picture into `current`) the key set changes, `want` calls `stop()` and bumps `gen`, so the in-flight bitmap is closed when it answers (`still-frames.ts:56-59`) and main restarts the same decode (cancel-by-newer). With picture clips under ~1 s the lookahead can keep restarting; with `current` missing only `current` is fetched so on-screen correctness holds. Not measured, not blocking. Note for T-127 (play-start latency).

**L3. A picture request waits for a stale video decode.** The gate cannot cancel a decode that the video cache has already abandoned (`stop()` only bumps `gen`), so after a scrub the picture waits for the video still that nobody will use. R1 states this cost (0.2-1 s); mentioned only because M1's fix could also cover it.

**L4. Stale doc.** `docs/TECHNICAL_DESIGN.md:140` says `wholeFramesUs` lives in `commands/timeline-commands.ts`; it is now a private helper in `src/shared/project/asset-kinds.ts` behind `placedLengthUs`. For docs-manager.

**L5. Casts in new tests.** `image-clip-draw.test.ts:22,52`, `image-stills.test.ts:41` use `as ImageBitmap` / `as HTMLCanvasElement` / `as Fake` on partial objects (no `as unknown as`, in the style of the existing tests). `satisfies` would keep the shape checked.

**L6. e2e proves presence, not orientation, on the live draw path.** `preview-image-clips.spec.ts:21` checks the canvas centre is grey; the EXIF/size checks are in the golden, which goes through `capture`, not `draw`. Acceptable because draw and capture share `buildLayers`; noting it so nobody reads the golden as covering the playing path.

## Tech debt
- `src/renderer/preview-engine/image-stills.ts:79`: gate has no lifecycle (see M1). Suggested: `dispose` or stale callback.
- `src/renderer/preview-engine/frame-renderer.ts:97-102`: image lookahead computed per frame (L1). Suggested: cache "scene has images" in `setScene`.

## Declined to judge
- Black flash when pressing play on a position whose picture is not cached (plan Risk text promised "pre-fetch on play"): PM ruling, T-127.
- `IMAGE` badge and HEIC message not localised: PM ruling, T-129.
- Golden frames 84/85 not sampled and `dropped <= 4` in the video-image-video e2e: PM rulings R3 / R2. Code does not contradict them; the e2e comment and the golden comment state the measurement. (R2's bound does still catch a picture that fails to show: 60 slots.)
- Memory of the image cache (6 x 8.3 MB at 1080x1920, about 50 MB): matches the plan estimate; not measured here, no leak path found beyond M1.
- `placeClipCommand` sets `audioEnabled: true` for image clips (`timeline-commands.ts:33`) while the new tests use `audioEnabled: false`; harmless because audio use is gated by `probe.hasAudio` (`timeline-index.ts:106`), which I did not verify is false for images (phase 04 territory).

## Positive observations
- R1 verified, not only read. Plain-JS simulation of `gateStillFetches` (copy of the function; scratchpad `gate-sim.mjs`): an image chain I1..I4 of 100 ms fetches plus a video call at 30 ms ran I1, then V1, then I2, I3, I4. The video waits one picture decode, then the picture chain waits for the video: no deadlock, no starvation, alternation holds. Reasoning: `call` is removed from `running` in `.finally` before it settles, the waiter's `allSettled` continuation runs one microtask tick before the picture loop issues its next fetch. This fairness depends on microtask ordering, so it deserves the test in M2(b).
- No unhandled rejection: `call` is returned to the awaiting cache, the gate itself only uses `allSettled`; a synchronous throw from `fetch` rejects the async wrapper before anything is added to `running`; `call` is referenced inside its own `.finally` only after assignment (callback is async).
- R5: `wholeFramesUs` has no remaining caller. `rg wholeFramesUs` hits only `asset-kinds.ts` (private helper) and docs (L4). Both placement paths (`timeline-actions.ts:108-111`, `timeline-commands.ts:23`) use `placedLengthUs`, so snap length equals placed length for videos and images.
- Cache design: `sourceUs` forced to 0 for images at the only producer (`layers.ts:49`), own cache cap 6 with `protect` on the wanted keys, closing evicted bitmaps and late (stale) answers; `images.dispose()` is called in the engine dispose.
- `dropAsset` track rule is explicit (`timeline-actions.ts:106`) and tested for both the accept (video track) and refuse (audio track) side; the new `wantedClips` guard keeps pictures out of the `<video>` pool, tested with a wrong proxy URL.
- Test names follow `test_[system]_[case]_[expected]`; AAA comments present; no shared mutable state (fresh harness per test).

## Recommended actions
1. M1: add a dispose/stale check to `gateStillFetches` and test it (disposed or superseded request never reaches `fetch`).
2. M2: add the five missing assertions (follow `onReady`, video-waits-for-image, rejection releases gate, lookahead limits, dispose); re-run the mutation table, all seven should turn red.
3. M3: add one e2e: pause on a position with a video clip and a picture on different tracks, assert both the picture (centre grey) and the video still (`stillErrors` 0, frame code) arrive.
4. L1 before T-127 touches the same loop; L4 to docs-manager.
5. PM: Critical = 0, Risk medium: can proceed to the PR with M1-M3 recorded, or fix M1+M2 first (small, all in `image-stills.ts` and its test file).
