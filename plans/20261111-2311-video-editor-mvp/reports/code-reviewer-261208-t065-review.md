# Code review T-065: export audio leading-gap fix (F1) + audio guard

Date 2026-12-08 · code-reviewer · no git in this tree: scope is the file list from the brief (no base..head).
Scratch: `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/a35a284b-90fc-4f6b-9017-f8601f1bc72c/scratchpad/review-t065/` (logs, `copy/`, `mut.sh`, `run1.sh`, `run2.sh`, `sha-before.txt`).

## Verdict
- Critical issues: 0
- Risk: high (H-1, already raised by security-auditor S-01; the F1 code under review still has it)
- Secret scan: clean (pack scanner, 4 src files, 0 findings)
- Typecheck: fail, 1 error, NOT from this diff: `tests/unit/renderer/about/load-about-info.test.ts(5,31): TS2307 Cannot find module '.../renderer/features/about/load-about-info'` (the About feature is being written by another developer; the test reads none of the T-065 files). No error in any T-065 file.
- Lint: pass (`npm run lint` rc 0)
- Build: not run (not requested; tester owns Electron build and gate:release)
- Tests: unit `tests/unit/shared/export-compiler` + `tests/unit/main/export` 324/324 (34 files); integration `audio-offset-off-keyframe.test.ts` 2/2 (real ffmpeg, real guard)
- Handoffs: security-auditor (already ran: `security-auditor-261208-t065-aresample-schema.md`, open S-01..S-04), qa-reviewer (real camera GOP > 1 s, audio-only and VFR sources, not covered by fixtures)
- Plan tasks: 4/8, missing: auditor S-01 (RAM of leading gap), S-02 (audio clip after last video not clamped), S-03 (`osr` enum), S-04 (hostile list), docs `TECHNICAL_DESIGN.md:110` + `API_CONTRACT.md:162`

## Scope
- Files reviewed: `src/shared/export-compiler/audio-chain.ts` (44 lines), `src/shared/export-compiler/filter-option-schema.ts` (41), `src/main/export/export-audio-guard.ts` (53, new), `src/main/export/export-service.ts` (156); tests `tests/unit/shared/export-compiler/{audio-chain-first-pts,validate-filter-script-aresample,compile-export,audio-gain-stage,validate-filter-script}.test.ts`, `tests/integration/export/audio-offset-off-keyframe.test.ts`, `tests/unit/main/export/{export-audio-guard,export-service-audio-guard}.test.ts`.
- Range: none (not a git repo). Inputs: debugger + fullstack-developer reports of 2026-12-07, PROJECT_STATUS T-065 row.
- Real tree untouched: sha256 of the 4 src files taken before mutants, identical after (`REAL-TREE-UNCHANGED`). All mutants ran in `copy/` (symlinked `node_modules`, `vendor`). One stray `sha256sum` with no stdin of mine hung 10 min and was killed by its own pid (50734); no other pid touched.

## Critical
none

## High
**H-1. Leading gap is buffered whole in RAM (open, = auditor S-01 + S-02).**
`src/shared/export-compiler/audio-chain.ts:32` `` `aresample=async=1:first_pts=-${samplesOf(at.startUs)}` ``
swr injects all N samples of silence into one frame, so memory grows with the clip's start time. Auditor measured 2.88 GB RSS for one clip at 60 min (adelay: 6.8 MB), and no clamp exists for an audio clip placed past the visual end (S-02: `timelineStartUs = 1e14` gives `first_pts=-4800000000000000`). I did not re-measure; I rely on the auditor's numbers and read line 32 myself: nothing bounds N. Correctness of F1 is fine (below); the availability cost is what blocks release. Owner chose option A (spike `asetpts=PTS-STARTPTS` + `adelay`): if that lands, line 32 and the schema entry change again and the guard + integration tests here stay valid as written. Fix: per owner decision A; then re-run the 255..675 @217 test and add the 8-clip RSS test the auditor proposed.

## Medium
**M-1. Stale doc.** `docs/TECHNICAL_DESIGN.md:110` still says `[gain/fade: P11, hiện rỗng] → adelay theo timelineStartUs → amix …`. The dev report only asked to add a line near 99 and the `API_CONTRACT.md:162` clause for `audio-offset`; line 110 describes the removed filter. Fix: docs-manager rewrites 110 to the final chain (whatever H-1 settles on).

**M-2. Guard runs after every video segment is encoded.** `src/main/export/export-service.ts:122` `await guardAudioPass(plan.audio, {...})` inside `onSuccess`. Correct and safe (see "Guard" below), but a wrong audio pass is reported after minutes of video work. Declared by the dev, deferred by PM; recorded, not a defect.

**M-3. Typecheck is red in the working tree (pre-existing relative to T-065).** Proof used: the one error is in `tests/unit/renderer/about/load-about-info.test.ts` importing a module that does not exist yet; that file reads none of the T-065 sources. The dev saw the same class earlier (`update-ipc.ts`). The caller must re-run typecheck when the About work settles; do not treat this review's "fail" as T-065's.

## Low
- **L-1 (T6)** `tests/unit/main/export/export-audio-guard.test.ts:52,61` `it.each([...])('test_guardAudioPass_%s_is_within_tolerance', ...)`. `vitest list` shows the literal `%s` names; 8 cases hide behind two titles, and T6 says interpolated `it.each` names truncate on 4.1.x. Use a `for` loop calling `it(...)`. Same two blocks have no Arrange/Act/Assert comments (everything else in the 5 new files has them).
- **L-2** `tests/unit/shared/export-compiler/validate-filter-script.test.ts` is 199 lines (V2: next edit breaks the 200 cap). The dev already split off the new file; the old one needs a split before anyone adds a row.
- **L-3 (observability)** `export-audio-guard.ts:51` `log.error('export audio pass is not on the timeline', { expectedUs, startUs, durationUs })` has no job id. `onSuccess` is created before the job id exists, so tracing needs the runner's own `job:failed` log next to it. Acceptable; note only.
- **L-4** `export-audio-guard.ts:52` one reason `audio-offset` for both "ffprobe could not run / printed nothing" and "audio is off". Fail-closed on purpose (test pins it), but a missing ffprobe would be reported as an offset. Fine for IPC v4 (free string); if support needs to tell them apart, split the reason later.
- **L-5 (T1)** The only real-ffmpeg fixture is beepflash with a keyframe every 1 s, 48 kHz stereo AAC. No integration for: a detached audio clip (11b) off-keyframe, a clip with fade/gain plus gap (order is pinned only by a string test, M3place below), GOP > 1 s, audio-only source. `detach-av-sync.test.ts` (150 @217) exists and the dev says it is green; I did not run it (outside the named files). Covered by the planned real-clip run in tester #2.
- **L-6** `export-audio-guard.ts:34` `JSON.parse(outcome.stdout) as { streams?: ... }`: a cast on external input, but every field is re-validated through `seconds(unknown)` and a `null` document throws inside the `try` and returns null. No action.
- **L-7** The guard probes `audio.m4a`, not the audio stream of the muxed file. The mux is `-c copy`, so it only proves the intermediate. Fine for T-065 (that is where the bug lived); a mux-level regression would not be seen here.

## F1 correctness (items asked)
- **N and sign:** `samplesOf = Math.round(us * 48000 / 1e6)` (`audio-chain.ts:15`); `first_pts=-N`. Mutants: sign flip red (unit 6 fail, integration 2/2 fail), `floor` red in unit (2 fail) though integration stays green (347199.98 vs 347200 is one sample), 44.1 kHz red (6 fail).
- **Placement after gain/fade:** `audioGainFilters(...)` at line 31, then the gap filter at line 32. Pinned by `test_compileExport_audio_first_pts_filter_comes_after_the_gain_and_fade_stage_of_the_clip`; mutant "gap before gain" red (2 fail). (My first "M3" removed the filter instead of moving it; M3place is the real placement mutant.)
- **N = 0 omits the filter:** `samplesOf(at.startUs) > 0` guard; mutant `>= 0` red (1 fail, `…at_timeline_start_has_no_leading_gap_filter`). Clip at 0 is therefore the old, proven chain.
- **`asetpts=PTS-STARTPTS` after `amix`:** line 35, before `apad,atrim`. Mutant without it: unit 2 fail, integration 2/2 fail.
- **Multiple clips / gaps:** each clip gets its own N from its own `at.startUs`; two-clip unit test (`-48000`, `-480000`) and the two-clip integration (gap of 3.5 s between clip A end and clip B start, both beeps on their flashes) pass with real ffmpeg.
- **Detached audio tracks (11b):** `idx.audioLane.items` + `grid.get(clip.id)` give the same `at.startUs`; unit test uses an audio-track clip (`makeTrack('audio')`). Correct by reading; no new real-ffmpeg case (L-5).
- **255..675 @217 is a normal test:** `it('test_export_audio_clip_trimmed_off_keyframe_at_nonzero_start_av_offset_le_1_frame', ...)` at integration line 36. `rg 'it\.fails|it\.skip|\.only|TODO|FIXME'` on all new/changed files: no hit. Negative control: dev's red run showed 7.2116 s and 0.9787 s deviation on the old code; my sign-flip and no-`asetpts` mutants turn the same two tests red, so they are real regression guards.
- **Schema / `adelay` removal:** `rg adelay src tests scripts docs`: remaining hits are (a) comments/negative assertions in the new tests, (b) `scripts/ffmpeg/configure-flags.txt:75` and `check-ffmpeg-filter-allow-list.test.mjs:94,121` (build allow-list; filter still compiled in, correct to leave: removing it needs an ffmpeg rebuild), (c) `docs/TECHNICAL_DESIGN.md:110` (M-1). Nothing in `src` references it. Schema line 34 `aresample: { osr: 'number', async: ['1'], first_pts: 'number' }` uses existing kinds only; `NUMBER = /^-?\d+(\.\d+)?$/` (`validate-filter-script.ts:12`) accepts the negative; hostile rows (`async=2`, `first_pts=n`, `-1e3`, `min_comp`) rejected in test. Mutant `async: ['1','2']` red (1 fail). Auditor S-03/S-04 (`osr` enum, thin hostile list) remain open and are in the PM queue.

## Guard
- **Tolerance:** `frameUs + 21_334` (1 frame of the project + AAC priming 1024 samples). Edge rows at exactly the tolerance pass and 1 us past fail, both sides, both fields. Mutants: `<` instead of `<=` red, no frame term red (3 fail), no `Math.abs` red, start check removed red (2 fail), duration check removed red (4 fail).
- **Fail closed:** `facts === null` makes `onTime` false (`:48`) and throws; mutant fail-open red (1 fail: `…unreadable_probe_fails_closed`). `seconds()` returns null for `N/A`, empty or non-decimal text; `resolveFfmpegPaths` not ok, non-`ok` outcome and bad JSON all return null.
- **Runs before publish:** `export-service.ts:122` precedes `finalizeExportOutput` at `:123`; mutant swapping the order red (1 fail, "publishes nothing"). The spec carries `partPath` only (no `outputPath`), so `finalizeSuccess` does not rename before `onSuccess`; nothing exists at the output name when the guard refuses.
- **No temp leaks:** a thrown `JobResultError` goes `finalizeSuccess` (catch, `job-finalize.ts:21`) then `cleanup(j, error !== null)` (`job-runner.ts:73`), which removes `tempPaths` (includes `audio.m4a`, `export-job-spec.ts:36-37`: every pass output except the last, plus inputs under the temp dir) and the `.part`, then `onSettled` removes the dir. A throw from the probe itself would also land in that catch (INTERNAL, still fail-closed). I read this path; the stub-runner unit test does not exercise the real runner's cleanup (existing temp-file tests do for other failures), so this is by reading, not a new test.
- **Error shape:** `new JobResultError(appError('FFMPEG_EXIT_NONZERO', 'ffmpeg could not process this media', 'audio-offset'))`: existing code, fixed text, reason is a free string, so IPC v4 is unchanged; test asserts no digits (3+) and no path in the serialised error, and that the log holds numbers only.
- **Service wiring:** `probeAudio` optional dep, production default is ffprobe (`probeAudioPass`), so the integration harness runs the real guard (the 2 integration tests prove a good file passes it). Tolerance follows project fps (30 vs 60 test).
- **Test mutant M6 (service never calls guard)** per dev: 3 red; not repeated by me, but my order mutant covers the wiring.

## Mutants run by me (scratch copy; unit = the 6 changed/new test files, 51 tests)
| Mutant | Result |
|---|---|
| control (no change) | 51/51 pass |
| first_pts sign `+N` | 6 fail (unit); 2/2 fail (integration) |
| N=0 emits filter (`>= 0`) | 1 fail |
| gap filter removed | 6 fail |
| gap filter before gain/fade | 2 fail |
| no `asetpts` after `amix` | 2 fail (unit); 2/2 fail (integration) |
| `floor` instead of `round` | 2 fail (unit); integration stays green (1 sample, not audible) |
| 44.1 kHz | 6 fail |
| guard fail-open on null | 1 fail |
| guard without duration check / without start check | 4 / 2 fail |
| guard `<` instead of `<=` | 1 fail |
| guard tolerance without 1 frame | 3 fail |
| guard without `Math.abs` | 1 fail |
| guard after publish | 1 fail |
| schema `async` accepts `2` | 1 fail |
All 15 red, no survivor in the guard/compiler logic.

## Review-lessons walk
T1 (L-5), T2 (negative control done, red on mutants), T3 (unit and integration paths are in `vitest.config.mts` projects, run by `test:unit` / `test:integration`; CI file not inspected), T4 (`it.each` tables are non-empty literals), T5 (fail-closed and tolerance edges pinned), T6 (L-1), S1 (null probe becomes refusal, not a default: good), S2 (header comments match code), G6 (fail-closed stated in the guard header and tested), V2 (L-2), V4 (M-1), C1-C4/G1-G5/S3-S6/V1/V3/V5-V8 n/a.

## Tech debt
- `export-service.ts:122`: guard after all segments; deferred move to a `verifyAudio` step in `run-job-steps.ts` (needs OWNED outside `src/main/export`).
- `filter-option-schema.ts:39` `apad: {}` (pre-existing type-scan HIGH, empty object type).

## Declined to judge
- Preview vs export of the audio gap beyond the debugger's code-read (no Electron run): out of the files given.
- Whether `async=1` stays correct on real camera files with discontinuous audio pts: no fixture; needs the tester run on `~/BETO-media/real-clips` (read only).
- Security posture of the `aresample` entry: the auditor's report is the authority; I only confirmed line 32 has no bound.

## Positive observations
- Gap length computed in samples, not ms (removes the 33 ms vs 1600-sample rounding error).
- Guard is pure (probe injected), fails closed, logs numbers only, uses the project's own frame as tolerance.
- Regression test is a normal test, with two cases (one clip, two clips with a gap), and reds under both sign and `asetpts` mutants.

## Recommended actions
1. Resolve H-1 via owner decision A (spike `asetpts` + `adelay`) plus auditor S-02 clamp, S-03, S-04; then re-run this integration test, the two guard unit files and the RSS test.
2. docs-manager: `TECHNICAL_DESIGN.md:110` (and 99) and `API_CONTRACT.md:162` after H-1 settles.
3. Convert the two `it.each` blocks to loops (L-1); split `validate-filter-script.test.ts` before the next row (L-2).
4. Tester run #2: real-camera clip (GOP > 1 s), detached-audio off-keyframe, `gate:release`; re-run typecheck once the About work is in (M-3).
5. project-manager: T-065 stays IN_REVIEW until H-1 closes.

## Questions for the user
1. If owner option A fails the spike, ship F1 with a compile-time budget on the gap (auditor's interim `audio-gap-budget`) or wait for the ffmpeg rebuild with `anullsrc`?
   Khuyến nghị: budget first (the 60-min cap already exists for video), rebuild only if a real project needs a longer gap.
   Hệ quả nếu chọn sai: budget too tight refuses legit projects; waiting for the rebuild delays P13 and leaves a 2.88 GB crash path.
   Độ tin cậy: trung bình (numbers are the auditor's, spike result unknown).

## Re-review (2026-12-09)

Scope: fix round 1 (A3 chain per clip, auditor S-02..S-04, review Lows). Files: `src/shared/export-compiler/{audio-chain,filter-option-schema,validate-filter-script,export-limits,compile-export}.ts`, `src/main/export/{export-audio-guard,export-service}.ts`, the unit tests of the dev report, `tests/integration/export/{audio-pass-render.ts,audio-offset-long-timeline,audio-pass-memory,audio-offset-off-keyframe}`. No git range (not a git tree for this task). Scratch: `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/a35a284b-90fc-4f6b-9017-f8601f1bc72c/scratchpad/t065-rereview/` (`copy/`, `mut.py`, `sha-before.txt`). Not duplicated: the validator injection audit (security-auditor); I only read `ADELAY_SAMPLES` and the hostile rows.

### Verdict
- Critical issues: 0
- Risk: low (H-1 closed; one Medium left, docs outside the dev's OWNED set)
- Secret scan: clean (pack scanner, 10 files, 0 findings)
- Typecheck: pass (`npm run typecheck`, both tsc projects, no error output; the About error of the first review is gone) / Lint: pass (`npm run lint`, no output) / Build: not run (tester owns `gate:release`)
- Tests: unit `tests/unit/shared/export-compiler` + `tests/unit/main/export` 36 files, 364/364; integration `audio-offset-long-timeline` + `audio-pass-memory` + `audio-offset-off-keyframe` 3 files, 5/5 (real ffmpeg). Full unit/integration/golden/gate:release not run by me (instruction); the dev's table is not independent evidence.
- Handoffs: security-auditor (already running on the `adelay-samples` kind), qa-reviewer (real camera GOP > 1 s, VFR, audio-only: still no fixture)
- Plan tasks: code items of T-065 all done; missing: docs `TECHNICAL_DESIGN.md:110` + `API_CONTRACT.md:162` (M-1, docs-manager), tester run #2 with real clips, `gate:release` by tester

### Earlier findings
| Id | State | Evidence |
|---|---|---|
| H-1 (RAM of the gap, S-01/S-02) | closed | `audio-chain.ts:46` streaming `adelay=delays=<N>S:all=1` + `asetpts=expr=N/SR/TB`; `audio-pass-memory.test.ts` passes (limit 100 MB, dev measured 26 MB vs 1.1 GB on the old chain); 50-min test passes |
| M-1 stale docs | OPEN | `docs/TECHNICAL_DESIGN.md:110` still `[gain/fade: P11, hiện rỗng] → adelay theo timelineStartUs → amix`; `rg "audio-offset|audio-gap-too-long|audio-probe-failed" docs` = 0 hits, so `API_CONTRACT.md` lists none of the three reasons. The dev put the replacement text in his report |
| M-2 guard after all segments | unchanged, deferred | `export-service.ts:123`; tech debt |
| M-3 typecheck red | closed | typecheck clean now |
| L-1 `it.each` in guard test | closed there, repeated elsewhere | `export-audio-guard.test.ts` has no `it.each`; see L-N2 |
| L-2 file at 199 lines | closed | `validate-filter-script.test.ts` 119, `-lutyuv.test.ts` 90 |
| L-3 no job id in log | closed | `export-audio-guard.ts:45,52-54`, `export-service.ts:117,123` |
| L-4 one reason for two causes | closed | `export-audio-guard.ts:55` `audio-probe-failed` vs `audio-offset` |
| L-5 fixture shape | partly closed | gain -6 dB + fade-in at 10 s, bit-identical to the clip at 0 and a silent gap (`audio-offset-long-timeline.test.ts:48-60`). Still open: GOP > 1 s, VFR, audio-only (qa-reviewer / tester run #2) |
| Auditor S-02 | closed | `audio-chain.ts:29-35` drop `startUs >= totalUs`, clamp `-t`, refuse above 172 800 000 samples |
| Auditor S-03 / S-04 | closed | `filter-option-schema.ts:34` `osr: ['48000']` only; `:36` `adelay`, `:33` `asetpts`; `validate-filter-script-audio-gap.test.ts:28-33` 23 hostile rows (the `U+2028` row holds the real character, checked with `od`) |

### New findings
**Critical / High:** none.

**Medium**
- M-N1 = M-1 above (docs). Needs docs-manager: 110 rewritten to the A3 chain and the S-02 rules, `API_CONTRACT.md:162` + the three reasons.

**Low**
- L-N1 (S2) `audio-chain.ts:1-2` and `:13-14` are the same two comment lines twice (header paste). Lines 5-6 say the ms form "in FFmpeg 9.0.2, lost the silence entirely"; the spike (A2, A3ms) shows the cause was the unset pts, not the unit, and A3ms is correct for short gaps. Delete the duplicate; reword the sentence to "ms rounds the gap by up to 16 samples".
- L-N2 (T6) `validate-filter-script-audio-gap.test.ts:21,32` `it.each(...)('..._%s_accepted' / '..._hostile_%s_rejected')`. `vitest list` prints the literal `%s` names, so 5 + 23 cases sit behind 2 titles. Same fix as the earlier L-1 (a `for` loop calling `it`).
- L-N3 (T1/T2) Rounding direction is pinned against `floor` only. Mutant `Math.ceil` in `samplesOf` survives unit (364/364). Effect is at most one sample (21 us), inaudible, so this is a test gap, not a defect.
- L-N4 (S1, nit) `audio-chain.ts:31` `!at || ...` drops a clip with no grid entry silently. Unreachable today (`compile-export.ts:29-35` fills the grid for every audio-lane clip); a `throw` would be the visible form.
- L-N5 (DRY, nit) `export-limits.ts:8` `60 * 60 * 48_000` repeats `MAX_TIMELINE_US` (`project-types.ts:6`) times the sample rate. Fine as is; note only.

### A3 correctness
- Samples: `samplesOf = Math.round(us * 48000 / 1e6)` (`audio-chain.ts:26`), same N as F1. Frame 217 @30 fps = 7 233 333 us = 347 199.98 -> 347 200 (unit test + the 50-min integration to the sample). Direction is `round`; `floor` red (2 unit), `ceil` survives (L-N3).
- Order per clip (`:42-46`): `asetpts PTS-STARTPTS` -> `aresample osr=48000` -> `aformat` -> gain/fade -> `adelay` -> `asetpts N/SR/TB`. `N/SR/TB` is correct only after `adelay` (spike trace); `adelay` and `asetpts` swapped: 6 unit red. `asetpts` removed after `adelay` (scratch): integration 3 red, two of them as `export audio pass is not on the timeline` from the real guard (sound 7.2 s of 21.2 s), so the guard also catches it. Gap-before-gain was shown red by the dev; the string test at `audio-chain-leading-gap.test.ts:36-44` pins it.
- After `amix` (`:49`) unchanged: `asetpts PTS-STARTPTS,apad,atrim=end=<total>`.
- N = 0 adds nothing (`:46` `gap > 0`); the validator would refuse `0S`.
- 48 kHz is fixed by `aresample=osr=48000` and the `osr` enum; the `S` suffix is the only unit that is exact (spike: ms form off by up to 16 samples).

### Rulings of the dev
- Fade keeps the clip's full grid duration while `-t` is clamped: ACCEPT. The fade belongs to the clip's own end; clamping it would pull the fade into the audible part. Pinned (`audio-chain-timeline-end.test.ts:42-52`); mutants `audioGainFilters(..., heardUs)` and `-t at.durUs` both red (1 each).
- All audio dropped => `audio: null`: ACCEPT. It is the existing "no audible clip" rule; mux without audio is pinned (`compile-export-segments` `..._no_audible_clip_audio_null_mux_video_only`: mux always-map mutants red 1 each, `return fail` mutant red 16). Cost: a project whose only sound lies past the picture exports silent; `atrim` would have cut it anyway. If the owner wants a warning in the UI, that is a new feature, not this fix.
- `jobId` from `started.jobId`: ACCEPT. `enqueueExportJob` returns synchronously and `onSuccess` runs after the job's steps, so the value is set; it is only in a log line, and a missing id would still log. A comment at `export-service.ts:117` states it.
- RSS sampled by `ps` every 20 ms: ACCEPT. `ps -o rss=` works on macOS and Linux; the limit is 4x the measured peak and the old chain held 1.1-1.5 GB for the whole run, so a miss between samples cannot hide it. `toBeGreaterThan(1)` proves `ps` saw the process (no false green from a failed `ps`). Weak point only if a future change spikes briefly: not this case.

### Other checks
- `buildAudioPass` returns `Result<ExportPass | null>`: one caller, `compile-export.ts:41-43` returns the refusal and keeps `audio` nullable; `:46` `audio?.inputs.length ?? 0`, `:48-49` `pass?.filterGraph`, `:56,58` mux built with and without audio; `export-service.ts:113` `plan.audio, ...` flat-mapped with `?.`; `guardAudioPass(null)` returns. Mutants on each null path red.
- Sizes: `audio-chain.ts` 58, `filter-option-schema.ts` 43, `validate-filter-script.ts` 100, `export-limits.ts` 8, `compile-export.ts` 65, `export-audio-guard.ts` 56, `export-service.ts` 158; tests max 127 (guard), integration max 66. All < 200.
- `IPC_CONTRACT_VERSION = 4` (`ipc-contract.ts:10`); new reasons are free strings. `DEFAULT_MIN_SSIM = 0.95` (`tests/golden/golden-harness.ts:20`), nothing in this change touches golden.
- Type scan (6 files): 1 HIGH `apad: {}` (`filter-option-schema.ts:41`, pre-existing), 3 low `as` casts in `export-service.ts` (pre-existing). No new `any`/`@ts-ignore`.
- No `it.skip/.only/it.fails/TODO` in the new tests.

### Mutants run by me (scratch copy `copy/`, real tree untouched)
| Mutant | Result |
|---|---|
| `Math.floor` | 2 unit red |
| `Math.ceil` | survives (L-N3) |
| fade over `heardUs` | 1 red |
| `-t` not clamped | 1 red |
| gap limit `>=` | 1 red (`..._exactly_60_minutes_..._allowed`) |
| `asetpts` before `adelay` | 6 red |
| `asetpts` removed after `adelay` (integration, real ffmpeg) | 3 red (two by the real guard) |
| mux `-map 1:a:0` always / audio input always | 1 red each |
| empty audio list returns an error instead of null | 16 red |
Real tree sha256 of the 7 source files before and after: identical (`shasum -c` 7 OK; `copy/audio-chain.ts` restored). Nothing was removed or killed; no git used.

### Review-lessons walk
T1 (L-5 open for real cameras), T2 (negative controls above), T3 (new files under `tests/unit` and `tests/integration`, both in vitest projects; CI file not inspected), T4 (hostile table and mutation-checked non-empty), T5 (all-dropped, probe failed, gap limit boundary pinned), T6 (L-N2), S1 (L-N4), S2 (L-N1), G6 (fail-closed kept, `never` tail intact at `validate-filter-script.ts:73`), V2 ok, V4 (M-1), the rest n/a.

### Tech debt
- Guard after all segments (`export-service.ts:123`), unchanged.
- `filter-option-schema.ts:41` `apad: {}`.

### Declined to judge
- Injection safety of `ADELAY_SAMPLES` and the enum rows beyond what I read: the security-auditor report is the authority.
- Real camera files, VFR, audio-only sources with the A3 chain (no `async=1` gap compensation any more): no fixture in my range; tester run #2.
- 32 x 59 min audio: spike measured 23.9 MB; I did not run it.

### Recommended actions
1. docs-manager: `TECHNICAL_DESIGN.md:110` and `API_CONTRACT.md:162` (M-1); project-manager may then move T-065 forward.
2. Dev (cheap, any time): delete the duplicate header lines and fix the ms sentence (L-N1); two `it.each` to loops (L-N2); optionally one test with a start whose fraction is below .5 to pin `round` against `ceil` (L-N3).
3. Tester run #2: real clip (GOP > 1 s), detached audio off-keyframe, VFR, `gate:release`.

### Questions for the user
1. Close T-065 with M-1 and the Lows still open, or wait for the docs-manager first?
   Khuyến nghị: let docs-manager do M-1 first (one small pass) and take the Lows into the next touch of those files.
   Hệ quả nếu chọn sai: closing early leaves the contract doc without the two new reasons (a support or renderer author would not find them); waiting costs one short docs round.
   Độ tin cậy: cao.
2. Is a silent export (audio clip only past the end of the picture) acceptable, or should the UI warn?
   Khuyến nghị: acceptable now; the picture end is the product's own definition and `atrim` cut it before this fix too. Revisit with a UI note only if testers report it.
   Hệ quả nếu chọn sai: a user who places sound after the last picture clip gets no sound and no message; adding a warning later touches the renderer and the plan.
   Độ tin cậy: trung bình.
