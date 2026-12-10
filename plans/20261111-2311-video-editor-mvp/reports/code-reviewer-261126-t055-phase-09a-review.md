## Verdict
- Critical issues: 0
- Risk: medium
- Secret scan: clean
- Typecheck: pass (`npm run typecheck` rc 0)
- Lint: pass (`npm run lint` rc 0)
- Build: not run (`out/` is shared with the tester's Electron lock; build would rewrite it)
- Tests: unit 1183/1183 (140 files, `npm run test:unit` rc 0) · integration `tests/integration/media/still-frame.test.ts` 3/3 · e2e and perf not run (Electron lock, tester running)
- Handoffs: security-auditor (already running in parallel; only a first-pass check here)
- Plan tasks: 12/13, missing: step 11 (golden; `tests/golden/**` does not exist, P09 steps 1-3 not coded)

## Scope
- Files reviewed: the 29 files in the brief (src 16, docs 2, tests 11). Read in full: clip-source-chain, still-frame-pass, video-clip-chain, still-frame-service, run-process, media-ipc, still-frames, frame-renderer, layers, preview-engine, engine-types, use-preview-engine, gl-compositor, gl-textures (neighbour), capture-retry and playback-controller (neighbours), all new tests. Skimmed: ipc-contract/ipc-schemas rows, docs rows.
- Base..Head: no git range. RANGE = the 29 files changed 2026-11-26 after 21:30. Old code is not recoverable (no git; `out/main/index.js` was rebuilt 22:52 and already contains the new code), so NFR3 was judged by reading plus a mutation check, not by a diff against the old file.
- Scans: security scanner 29 files, 0 findings. Type-safety scanner 26 files, 1 high, 20 low. The high is `src/shared/ipc-schemas.ts:28` `Object.keys(properties)`, pre-existing (the dev says the same), not in this diff's lines. The lows are `as` casts, mostly in tests; `still-frame-service.ts:102` `(err as NodeJS.ErrnoException).code` is a normal errno read.
- Mutation checks: 29 mutant runs (27 distinct mutants; M8 and M8b were ineffective, see below) applied in a scratch copy at `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/6c661fcb-553b-43b3-8a57-7474f4d37557/scratchpad/rv/w` (scripts `mut.py`, `mut2.py`, `mut3.py` next to it). Repo untouched by me: `find . -newer <stamp>` (excluding node_modules, out, test-results) lists only `.git/FETCH_HEAD`, which I did not touch (someone else ran a fetch). The scratch copy lacks `scripts/`, so 2 `filter-policy` tests fail there regardless of the mutant; I ignored those two.

## Critical
none

## High
none

## Medium

1. NFR3: the `-t` argv of the export is not pinned, so the `durationUs` ruling has no guard. `src/shared/export-compiler/video-clip-chain.ts:61` `clipSourceChain({ inUs: p.inUs, frames: p.f1 - p.f0, fps, width, height, pix, durationUs })`; `clip-source-chain.ts:28` `const durationUs = p.durationUs ?? frameToUs(p.frames, p.fps);`. The ruling is correct and the case is real: at 30 fps, 2660 of 11 940 (f0,f1) pairs I enumerated have `frameToUs(f1)-frameToUs(f0) != frameToUs(f1-f0)` (for example f0=1,f1=2 gives 33334 vs 33333). But the pin test `clip-source-chain.test.ts:28` asserts only `segments[0].filterGraph`, never `inputs[].preArgs`. Mutant M1 (drop `durationUs` from the call, so the export would emit a different `-t` for those clips) stays green in all 90 real tests. NFR3 says "no argv change", and nothing proves it for `-t`. Fix: add to the pin test an export of a clip that starts on an odd frame (f1-f0 where the two differ) and assert `segments[0].inputs[*].preArgs` equals the pre-refactor strings (`['-ss', ..., '-t', ...]`). Also pin the second track's preArgs in the existing two-track test (`-ss 0.483334` etc.).

2. F1 "capture never falls back to proxy": the mechanism is untested. `src/renderer/preview-engine/layers.ts:67` `const proxy = !still && !stills?.only && entry && isDrawable(entry.el, entry.frames) ? entry : null;`. Mutant M2 (delete `!stills?.only`) is green in all 126 renderer tests. The capture tests never put a drawable proxy into `lastActive`, so a missing still would silently be drawn from the proxy and no test notices (review-lessons T2/T1: fixtures all share one shape). It matters for the clip that `stillRequestsAt` skips at the edge tolerance: the export would not draw it, capture with a lost `only` would. Fix: in `frame-renderer.test.ts` or `layers.test.ts` build layers with a drawable proxy entry, `only: true` and no still; expect the layer is absent. Also add the edge-tolerance case.

3. Main service: the "replaced before it started" branch has no test. `src/main/media/still-frame-service.ts:104` `if (mine !== ticket) return superseded();` and `:131` `ticket += 1;` in `cancelAll`. Mutant M6 (delete line 104) and M28 (delete the bump) are green. This is the common path (a `want` fetch followed at once by a capture, or three quick requests): without line 104 two requests that waited on the same `stop(A)` both pass `access()` and both spawn, so two ffmpeg run (breaks F4/NFR2) and the first one is no longer `current`, so `cancelAll` on quit cannot kill it. The code is right; the test is missing. Fix: a test that fires R1 (hang), then R2 and R3 back-to-back; expect `runs() === 2` (R1 and R3), R2 returns `JOB_CANCELLED`. Same file: mapping of `timeout` to `JOB_STALLED` (M29 green), `missing`/`unreadable`, `binPath()` throwing to `FFMPEG_NOT_FOUND`, and `signal`/`exit`/`spawn-error` mappings have no test.

4. Capture reads the cache after an `await`, so a layer can be dropped silently. `frame-renderer.ts:101-103`:
   `await stills?.ensure(wants.map((w) => w.req));`
   `const overlays = await overlayBitmapsAt(...);`
   `return gl.renderToDataUrl(buildLayers(..., stillsOf(wants, true)), ...)`
   `ensure` resolves, then `overlayBitmapsAt` yields. A second `captureFrame` queued behind the first starts its `ensure` immediately; its `store()` evicts by LRU with a `protect` set that holds only its own keys (`still-frames.ts:42-51`). With more than `cap` live pictures (3-4 layers, or paused stills still cached) the first capture's bitmap can be evicted and closed before `buildLayers` runs. `stills.get` then returns undefined and, with `only: true`, the layer is skipped: a PNG missing a layer with no error, against F1. Probability is low (needs overlapping captures and more than 4 pictures) but golden captures are the use. Fix: after `ensure`, resolve every want once (`stills.get`) and throw `PREVIEW_STILL_FAILED` if any is undefined, or have `ensure` return the bitmaps it just secured and build layers from those. Add a test with two overlapping captures and cap 2.

5. `stillKey` and the cache policy are not pinned (T1: every test uses one asset, one size). Mutants green: M13 (drop `width x height` from the key, so a capture at 1280x720 could be served the 1920x1080 picture from a paused still), M14 (drop `fingerprint.headTailSha256`, so a relinked file shows the old picture), M15 (ignore `protect`, so a picture the current layer set needs is closed), M19 (same-keys early return), M20 (`want` ignores `ensuring`), M22 (`dispose` does not close bitmaps), M26 (re-store of a key does not close the old bitmap), M27 (`ensure` does not stop a pending `want`). All in `src/renderer/preview-engine/still-frames.ts` (`:30`, `:42-51`, `:91`, `:96`, `:118`, `:141`). Fix: add tests per mutant: two sizes at the same time, two fingerprints, cap 2 with 3 protected requests, dispose closes, ensure while a want is pending fetches once and the want never fires. The code reads correct for each; the gap is only that a later edit could break one with no red test.

6. Quit-kills-a-live-still is wired but nothing kills one in a test (agrees with the dev's open question 4). `src/main/media/media-ipc.ts:34` `installCancelOnQuit(app, stills, log);`. Deleting it passes unit, integration and `quit-kills-children.spec.ts` (which covers the job runner only). The service-level `cancelAll` is tested (`still-frame-service.test.ts:99`), the wiring is not. Fix: a small e2e with the shim ffmpeg like `quit-kills-children`, or at least a unit test of `registerMediaIpc` that `app.emit('will-quit')` reaches `stills.cancelAll`.

## Low

1. `src/renderer/preview-engine/gl-compositor.ts` is 203 lines, over the 200-line cap (review-lessons V2; `development-rules.md`). The dev disclosed it. The next edit will make it worse. Suggest moving `upload` and `drawQuad` (lines 104-135) into `gl-upload.ts`.

2. `still-frames.ts:91-94`: after a failed decode `waiting` stays set (`still-frames.ts:36`), so a later `want` at the same position with the same keys returns early (`if (waiting?.keys === keys && missing.length > 0)`) and never retries until the position changes or `cancel()`. The comment says "the same picture set is already on its way", which is false after a failure. This may be intended (avoids a retry loop on every refresh) but it is not stated or tested (T5, S2). Fix: pin it with a test and fix the comment, or clear `waiting` in the failure path and accept a retry per refresh.

3. `still-frame-service.test.ts:68`: `it.each([[1919, 1080], [1920, 1081], ...])('..._size_%j_...')` puts only the first value in the name (`size_1920` for the row whose bad value is the height 1081). Names are unique so nothing is hidden, but the name misleads. Use `'%j x %j'`-style via `%s` for both values or a `for` loop (T6).

4. M10: `still-frame-service.ts:112` sets `-v error` (audit S-02: metadata of the input must not reach stderr/log), but the test at `still-frame-service.test.ts:52` uses `arrayContaining` without `'-v','error'`; deleting it stays green. Add it to the expected list.

5. `use-preview-engine.ts:24` checks `rgba.byteLength !== width * height * 4` but not that `width`/`height` equal what was asked; a mismatching reply would build a bitmap of the wrong size and still be drawn full-frame. Cheap to add. Main already guarantees this today.

6. `tests/e2e/preview/still-frame.spec.ts:23` `... .stillErrors ?? 0` and `engine-types.ts:46` `stillErrors?: number`: if the engine ever stopped setting the field the `toBe(0)` asserts at `:42` and `:59` would pass vacuously (T4/S1). The dev already proposed making it required in `engine-debug.ts`; do that in the phase that owns the file.

7. Observability: `still-frame-service.ts:71-81` logs the outcome kind and redacted stderr tail but not which asset or `sourceUs` (consistent with "log only codes", S-01). When a user reports a missing sharp frame there is nothing to match to a request. Low; an opaque `assetId` (a uuid, not a path) would be safe to add.

8. `gl-textures.ts:60-76` (neighbour, behaviour changed by this diff): stills now share the overlay LRU (cap 8). The Map keeps a strong reference to a closed `ImageBitmap` until it is evicted. Harmless (a closed bitmap holds no pixels) but the comment at `gl-textures.ts:4-5` still says the bitmap "stays the producer's (phase 10 closes it)"; stills are also owned by `still-frames.ts`. Update the comment.

## Tech debt
- `src/renderer/preview-engine/engine-types.ts:46` and `src/renderer/preview-engine/preview-engine.ts:99`: optional `stillErrors` plus spread, to be removed once `engine-debug.ts` returns it (dev's proposed diff is correct).
- `src/shared/ipc-schemas.ts:28` `Object.keys(properties)`: pre-existing type-scan high, not in this diff.
- Cache cap 4 can be exceeded by design for more than 4 layers (`still-frames.ts:42-51`); the real limit is "layers on screen", not 4.

## Declined to judge
- Colour shift proxy to still ("sharpen on pause") and sources without colour tags: needs eyes on the screen; the dev did not look either. Owner decision.
- IPC boundary (renderer-driven read of original media, resource use of repeated requests, size bounds beyond the 1080p-pixel cap): `security-auditor` is auditing; my first pass found path from `resolveAllowed` only, graph from numbers through `validateFilterScript`, argv through `buildInputArgs`, bytes capped at `w*h*4`, schema `additionalProperties` false (test exists), nothing more.
- Golden/NFR-004 and M1 8 GB numbers (latency, RSS, SSIM): outside this seat (step 11 and T-025).
- `npm run gate:release`, `npm run build`, e2e and perf results: I did not run them (Electron lock and tester in parallel); I rely on the dev's report for those and say so. Not a finding.
- Whether `STILL_DEBOUNCE_MS` 250 is right on M1: needs measurement.

## Positive observations
- `clipSourceChain` is a clean single source of truth; export and still both call it, and the still test compares the filter strings character by character against the export graph.
- Real-ffmpeg integration test is strong: frame-code equality 20/20 against a real export plus SSIM, and a control test proving the code comparison sees a one-frame shift. I re-ran it: 3/3, 1080p p50 33.7 ms / p95 39.2 ms, 4K HEVC p50 113.3 / p95 131.4 ms, SSIM min 0.9889 (matches the dev's table).
- Mutation results that did bite: cancel/late-result/eviction close (M3, M4, M5), cap in `runProcess` (M7), capture throws `PREVIEW_STILL_FAILED` (M9), grant path (M11), long-output mapping (M12), last-frame rule (M16), GL still draws a full-frame quad without premultiply (M17, M18), play drops pending stills (M24, M8c/d: both guards in `draw` are covered).
- No `fetchStill` means no `stills` object and every `stills?.` path is inert, so the old behaviour is preserved and the P07 tests still pass (126/126 renderer preview tests).
- `ticket` plus `stop()` gives "one ffmpeg, a newer request cancels and awaits the old one" without a lock; the code is right (finding 3 is only about its test).
- Over-cap binary stdout is bounded (`run-process.ts:82-85`), not buffered without limit.

## Recommended actions
1. Pin `-t` (preArgs) in the export pin test with an odd-frame clip (Medium 1).
2. Add the `only: true` + drawable proxy test (Medium 2).
3. Add the superseded-before-spawn test and the outcome-mapping tests to `still-frame-service.test.ts` (Medium 3).
4. Make capture fail loudly when a wanted picture is missing after `ensure` (Medium 4), with a two-overlapping-captures test.
5. Add the `stillKey` / protect / dispose / ensure-vs-want tests (Medium 5).
6. Add a will-quit test for the still decode (Medium 6).
7. Split `gl-compositor.ts` under 200 lines (Low 1); fix the comment and decide the retry policy (Low 2); small test and naming fixes (Low 3, 4).

## Questions for the user
1. Should a still that failed once be retried when the user stays on the same position and the view is redrawn (Low 2)? Khuyến nghị: no retry on redraw, but pin it with a test and fix the comment; the user retries by moving the playhead. Hệ quả nếu chọn sai: if retry-on-redraw is wanted, a decode that fails every time re-spawns ffmpeg on each resize or refresh; if no retry is wanted but the code is later "fixed", a failing file hammers main. Độ tin cậy: trung bình.
2. Should the capture check for a missing still (Medium 4) throw, or may a layer without a still be left out? Khuyến nghị: throw `PREVIEW_STILL_FAILED`, as F1 already says "lỗi ⇒ throw, không lùi". Hệ quả nếu chọn sai: a golden PNG missing a layer would be compared and fail with a confusing SSIM drop instead of a clear error. Độ tin cậy: cao (F1 in `phase-09a-preview-still-frame-from-source.md`).
3. Is it acceptable to close this phase with Medium 1-3 and 5 open as test-only follow-ups? Khuyến nghị: fix Medium 1, 2, 3 and 4 before closing (small, all in files this phase owns); defer 5 and 6 to the next phase that touches the cache and quit wiring. Hệ quả nếu chọn sai: an edit to the argv `-t`, the capture guard or the supersede branch later passes every test; a second ffmpeg per request or a changed export argv would only show up as a golden or leak symptom. Độ tin cậy: cao (each is a mutant that I ran green).

## Đã thay đổi
Only this report. No code, test, doc or plan file edited. Scratch copy and scripts under `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/6c661fcb-553b-43b3-8a57-7474f4d37557/scratchpad/rv/`.

## Đã kiểm chứng
- `npm run typecheck` rc 0; `npm run lint` rc 0; `npm run test:unit` rc 0, 1183 passed, 140 files; targeted run of export-compiler, run-process, still-frame-service, renderer/preview, ipc-contract: 31 files, 243 passed.
- `npm run test:integration -- tests/integration/media/still-frame.test.ts` rc 0, 3 passed (real ffmpeg, no Electron); numbers above.
- Security scanner clean; type-safety scanner: 1 pre-existing high, 20 low (confirmed by reading).
- 29 mutant runs in the scratch copy: 13 red (good tests), 14 green gap mutants (the gaps above: M1, M2, M6, M10, M13, M14, M15, M19, M20, M22, M26, M27, M28, M29; M8 and M8b were ineffective because the second guard in `draw` remained, redone as M8c/M8d which are red).
- gl-compositor.ts line count 203 (`wc -l`). Test names follow `test_<system>_<scenario>_<expected>`; the only `it.each` uses `%j`.
- Reading checks: capture never calls the proxy when stills exist and a fetch fails (throws, `frame-renderer.test.ts` covers it, M9 red); no-`fetchStill` path inert; late result after play closed (M5 red); eviction closes (M4 red).

## Chưa kiểm chứng
- NFR3 byte-identical argv/graph: no old code to diff. Graph is pinned by one test; `-ss`/`-t` of the export are not (Medium 1). From reading, lines 26-38 of `clip-source-chain.ts` match the comments and the pinned string, but that is not a proof.
- `npm run build`, `npm run gate:release`, `npm run test:scripts`, e2e (`tests/e2e/preview`, `quit-kills-children`), perf: not run by me; the dev's numbers are quoted, not mine.
- Behaviour with 4 or more video layers at one frame and overlapping captures (Medium 4 is from reading, not reproduced).
- Real-device concerns: colour shift, M1 latency, golden.

## Còn lại
- Medium 1-6 and Low 1-8 above; none blocks the contract. Caller gate: Critical = 0 and Risk medium (not high), so the phase can proceed, with Medium 1-4 recommended before closing.
- Dispatch `security-auditor` result (running) before status goes to DONE.
- `project-manager`: plan Todo list in `phase-09a-preview-still-frame-from-source.md:78` is still all unchecked; evidence supports steps 0-10 and 12 (step 12 per the dev's run), step 11 not done.
- P09 step 5 needs `stillFrameCount` subtracted (dev note), P09 owner.
- `.git/FETCH_HEAD` changed during the review by another actor (not me); mention only so nobody blames this review.
