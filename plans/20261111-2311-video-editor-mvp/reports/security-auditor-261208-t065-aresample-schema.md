## Summary
- Scope: OnADate (not a git repo) · working-tree paths: `src/shared/export-compiler/{filter-option-schema,validate-filter-script,audio-chain}.ts` + 3 validator tests · surface: upload (untrusted project file) → FFmpeg filter graph · env: Electron 45.3 desktop, vendored FFmpeg 9.0.2 (`vendor/ffmpeg/bin/ffmpeg`), local PoC only
- Verdict: FIX_BEFORE_DEPLOY (one High, availability only; no verdict floor applies). Fix S-01 before the next release build.
- Findings: 0 Critical, 1 High, 1 Medium, 2 Low · scanner: 0 findings (4 files) · gitleaks: not run (not installed) · npm audit: not run (no lockfile in scope) · validator unit tests: 3 files, 98 passed, exit 0
- Top finding: S-01. `aresample=async=1:first_pts=-N` holds the whole leading gap in RAM at once. Measured 2.88 GB RSS for one clip at 60 min. It adds up across clips. The `adelay` it replaced used 6.8 MB.
- Injection answer: none. `number` cannot carry an option, expression, separator, exponent, NaN or Infinity. The fail-closed tail and the `async:['1']` enum both hold.
- Not assessed: FFmpeg C internals beyond the measurements below. The whole-app export path with a real hostile `.project` file (no harness run; reasoned from code). `scripts/ffmpeg/configure-flags.txt` still enables `adelay` (dev report line 89; not re-checked).
- Note: `test -d <WS>/.claude` is false for WS=OnADate. The report path was fixed by the caller, and the scanner was run from `/Users/nguyenvanmanh/AI-Workspace/.claude/skills/security-scanner/`.

## Findings
### S-01 [High] Memory exhaustion: the leading gap is buffered whole, and the cost grows with the clip's start time
- Boundary: project file (untrusted) → `compileExport` → one ffmpeg process for the audio pass.
- Scenario: a hostile project stays inside every constraint. It puts audio clips on many audio tracks, each starting near 59 min (overlap is checked per lane). `MAX_AUDIO_INPUTS = 256` (`export-limits.ts:5`) allows 256 of them. The user clicks Export. When each `aresample` gets its first frame, it injects N samples of silence into its swr input buffer, and `amix` pulls every input at once. Measured, with the exact chain from `audio-chain.ts:28-32`, `-f null`:
  - 1 clip at 0 / 100 s / 10 min / 60 min → 6.7 MB / 139 MB / 541 MB / **2.88 GB** RSS. It takes 0.87 s, which is too fast for the watchdog.
  - 4 clips at 10 min → 1.36 GB.
  - 8 clips at 1..8 min → **1.62 GB**, about 45 MB per minute of summed offset.
  - Extrapolated, not run: 256 clips × 59 min ≈ several hundred GB. A legit 60-min project with 50 clips spread evenly ≈ 60+ GB. Both swap or OOM a 16 GB Mac.
  - Baseline: `adelay=delays=200000000S` measured **6.8 MB** (`security-auditor-261114-t014-filters-ssim-m2.md:62`). This is a regression caused by T-065.
- Evidence: `audio-chain.ts:32` `` ...(samplesOf(at.startUs) > 0 ? [`aresample=async=1:first_pts=-${samplesOf(at.startUs)}`] : []), ``. There is no memory cap on the child process: `src/main/ffmpeg` has only a wall clock and a watchdog (`suspend-aware-timers.ts:1`).
- Impact: the user's machine freezes, swaps or kills processes. Other apps can lose unsaved work. Legit long projects hit the same limit, so this is a correctness issue too. No data or code-exec impact.
- Remediation: pad with a streaming source instead of swr injection. For example, `[silence][clip]concat=n=2:v=0:a=1`, where the silence is `anullsrc=r=48000:cl=stereo` cut by `atrim=end_sample=N`. That needs `anullsrc` enabled in configure-flags and added to the schema, with an enum or number for each option. Any equivalent that keeps memory flat is fine. Re-measure RSS. Interim, if the fix slips: refuse in `compileExport` when Σ N over audio clips exceeds a budget (reason `audio-gap-budget`). This breaks some legit projects, so it is a product call (Q1).
- Verify with: `test_export_audio_eight_clips_spread_over_8_min_peak_rss_below_300mb` in `tests/integration/export/`. Arrange: 8 clips at 1..8 min. Act: run the audio pass with `/usr/bin/time -l`. Assert: max RSS ≤ threshold (set the threshold after measuring the fix; today 1.62 GB).
- Confidence: high (measured on the vendored 9.0.2 binary). The multi-hundred-GB figures are extrapolated.

### S-02 [Medium] An audio clip past the end of the visuals escapes the 60-min bound
- Boundary: project file → `checkProjectConstraints` → `first_pts`.
- Scenario: the project has a 1 s video clip and an audio clip with `timelineStartUs = 1e14` (100 000 000 s). `timelineDurationUs` returns only the visual end, so TIMELINE_TOO_LONG never fires. `samplesOf` gives `first_pts=-4800000000000000`, which passes `NUMBER` and FFmpeg's int64 range. One clip would buffer roughly 38 TB of silence and grow until the process dies. Not run; the rate is extrapolated from S-01. The clip cannot even be heard, because `atrim=end=<visual end>` cuts it off.
- Evidence: `project-schema-defs.ts:7` `const timeUs: Schema = { type: 'integer', minimum: 0 };` (no maximum). `timeline-index.ts:154` `return visual > 0 ? visual : audioOnly;`. `project-constraints.ts:39` checks only that value. `audio-chain.ts:18-21` keeps every audible clip.
- Measured edges:
  - `first_pts=-1e19` makes FFmpeg refuse with "out of range", exit 222, 4.8 MB. This fails closed.
  - ≥ 1e21 µs is printed by JS as an exponent and rejected by `NUMBER`.
  - NaN skips the filter (`> 0` is false).
  - Infinity becomes `-Infinity` and is rejected.
  - So only the window 1.8e8 < N < 9.2e18 is dangerous.
- Impact: a single clip has an unbounded version of S-01. This was harmless with streaming `adelay` and became an amplifier with T-065.
- Remediation (pick both):
  - (a) In `buildAudioPass`, drop clips with `at.startUs >= totalUs` and clamp `durUs` to `totalUs - at.startUs`.
  - (b) In `checkProjectConstraints`, flag any clip or cue whose end exceeds `MAX_TIMELINE_US`, not only the visual end. This is a contract change, so the PM decides.
  - Defense in depth: add a compile-time assert `N <= MAX_TIMELINE_US * 48000 / 1e6` (172 800 000) that refuses with `VALIDATION_ERROR`.
- Verify with: `test_compileExport_audio_clip_starting_after_visual_end_has_no_input_and_no_first_pts` in `audio-chain-first-pts.test.ts`. Arrange: 1 s video + an audio clip at 1e14 µs. Act: `compileExport`. Assert: the graph does not contain `first_pts=-4800000000000000` (or the export is refused).
- Confidence: high (code path). The memory figure is medium because it is extrapolated.

### S-03 [Low] `osr` and `first_pts` accept more than the compiler writes
- Evidence: `filter-option-schema.ts:34` `aresample: { osr: 'number', async: ['1'], first_pts: 'number' }`. The compiler writes only `osr=48000` (`audio-chain.ts:29`) and a negative integer for `first_pts`. The validator would pass `osr=999999999`, `first_pts=5`, or `first_pts=-99999999999999999999`.
- Impact: none today. The graph text is built by the compiler, never taken from the file. This only weakens S-01's rule: "the literals the compiler writes itself."
- Remediation: change `osr` to `['48000']`. Keep `first_pts: 'number'` (a new closed-regex kind would need its own audit) and bound it at compile time as in S-02.
- Confidence: high.

### S-04 [Low] Hostile rows for `aresample` are thin
- Evidence: `validate-filter-script-aresample.test.ts:13-17` has 4 rows (`async=2`, `first_pts=n`, `-1e3`, `min_comp`). Generic `NUMBER` and separator rows exist in `validate-filter-script.test.ts:29,94`.
- Remediation: add rows to the aresample test that must be rejected: `first_pts='-1'`, `first_pts=-1\:x`, `first_pts=-Infinity`, `first_pts=-4.8e+21`, `first_pts=--1`, `async='1'`, `async=01`, `osr=48000.0` (once `osr` is an enum).
- Confidence: high.

## Threat model
| Boundary | Threats considered | Controls found (path:line) | Gaps |
|---|---|---|---|
| project → `first_pts` value text | option/expr/separator injection, exponent, NaN, Infinity, int64 overflow | `NUMBER` anchored ASCII `validate-filter-script.ts:12,64`; split before compare `:20-42,85`; `> 0` guard `audio-chain.ts:32`; FFmpeg range error (measured exit 222) | none |
| project → `async` | other modes (`async=1000`) | enum exact match `validate-filter-script.ts:67`; test row `aresample.test.ts:14` | none |
| project → ffmpeg memory | silence amplification | 256-input cap `export-limits.ts:5`; wall clock and watchdog only | S-01, S-02 |
| schema → new kind | an unhandled string kind accepted | `never` tail `validate-filter-script.ts:68-71`; runtime test `lutyuv-hostile.test.ts:60-70` | none |

## Checked, no finding
- The fail-closed tail is intact: `validate-filter-script.ts:68-71`, and its test passes.
- `adelay` was removed: `adelay=…` is rejected as `filter-not-allowed` (`aresample.test.ts:22`).
- An unknown option on `aresample` (`min_comp`) is rejected as `option-not-allowed` (`aresample.test.ts:17`).
- Prototype keys are blocked by `Object.hasOwn` on the filter and option lookup (`validate-filter-script.ts:82,89`).
- `samplesOf` is `Math.round` of a finite integer, so the output is always an integer or an exponent string. The exponent string is rejected.

## Next steps
1. Owner `fullstack-developer`: fix S-01 (streaming padding) and S-02 (drop or clamp clips past `totalUs`, compile-time bound). S-03 goes in the same change.
2. Owner `tester`: add the RSS test from S-01, the S-02 compile test, and the S-04 rows. Re-run the T-065 off-keyframe integration tests, because the new padding must not bring back the dropped-silence bug.
3. Owner `code-reviewer`: re-review after the fixes. The Risk line can drop to Low once S-01 and S-02 are closed.

## Unresolved questions
1. How should S-01 be closed: streaming padding (`anullsrc` + `concat`, which means adding a filter to configure-flags and the schema) or a Σ-gap budget that refuses some legit long projects?
   - Khuyến nghị: streaming padding. A budget refuses real 60-min projects with many clips, which is a product regression.
   - Hệ quả nếu chọn sai: with a budget only, users with long multi-clip projects cannot export. With no fix, both legit and hostile projects can freeze the machine.
   - Độ tin cậy: cao for the cause (measured). Trung bình that `anullsrc`+`concat` avoids the 9.0.2 pts bug (not tested).
2. Should S-02 change the contract (any clip end ≤ 60 min, enforced in `checkProjectConstraints`) or only drop the clip at compile time?
   - Khuyến nghị: drop or clamp at compile time now, with no contract change. Raise the contract change as a separate PM decision.
   - Hệ quả nếu chọn sai: a contract change can reject existing saved projects on load. Compile-only leaves the stored data odd but harmless.
   - Độ tin cậy: cao.
3. Should the verdict be BLOCK rather than FIX_BEFORE_DEPLOY? The agent rule reads "High on a path shipping to prod ⇒ BLOCK".
   - Khuyến nghị: FIX_BEFORE_DEPLOY. The impact is availability only, on a desktop app not yet released, so merge to the integration branch can continue as long as the release waits for S-01.
   - Hệ quả nếu chọn sai: if a release is cut before S-01 is fixed, users exporting long projects hit swap or OOM.
   - Độ tin cậy: trung bình.

## Re-check (2026-12-09)

### Summary
- Scope: OnADate working tree (not git), fix round 1 of T-065: `src/shared/export-compiler/{audio-chain,filter-option-schema,validate-filter-script,export-limits,compile-export}.ts`, `src/main/export/{export-audio-guard,export-service}.ts` · surface: upload (untrusted project file) → FFmpeg filter graph, logs · env: Electron desktop, vendored `vendor/ffmpeg/bin/ffmpeg`, local measurement only.
- Verdict: CLEAN. S-01..S-04 are closed. No new finding. No verdict floor applies.
- Findings: 0 Critical, 0 High, 0 Medium, 0 Low · scanner: 0 findings (7 files; `scratchpad/t065-audit2/scanner.md`) · gitleaks: not run (not installed) · npm audit: not run (no lockfile in scope) · unit tests: 7 files, 122 passed, rc 0 (`scratchpad/t065-audit2/vitest.log`).
- Top finding: none. The worst case at the input cap (256 clips, each with a 59 min gap) measured 210 MB RSS and 258 s of CPU. Before the fix, ONE clip at 60 min used 2.88 GB.
- Not assessed: real camera sources (GOP > 1 s, VFR, audio-only). The whole app with a hostile `.project` (reasoned from code; the audio pass alone was measured). AAC encoding cost (I used `-f null`; a legit 60 min project pays the same).
- Note: `test -d <WS>/.claude` is still false for WS=OnADate. The scanner was run from `/Users/nguyenvanmanh/AI-Workspace/.claude/skills/security-scanner/`.

### (1) Injection through the new kinds: none
- The graph text is still written only by the compiler. The only value from the project in the new filters is `gap = Math.round(startUs*48000/1e6)` (`audio-chain.ts:26,40`), written as `` `adelay=delays=${gap}S:all=1` `` (`:46`), and only when `gap > 0`. The other new literals are fixed: `all=1`, `asetpts=expr=N/SR/TB`, `aresample=osr=48000` (`:43,46`).
- Validator: `ADELAY_SAMPLES = /^[1-9]\d{0,8}S$/` (`validate-filter-script.ts:18`). It is anchored, has no `m` flag (in JS, `$` without `m` does not match before a trailing `\n`), and is ASCII `\d` only. Its alphabet is `0-9` and `S`, so no `,;[]:=\'`, `|`, space, sign, `.`, exponent or lower-case `s` (seconds to ffmpeg) can pass. It is checked at `:70`.
- Enums: `adelay.all: ['1']`, `asetpts.expr: ['PTS-STARTPTS','N/SR/TB']`, `aresample.osr: ['48000']` (`filter-option-schema.ts:33,34,36`). `N/SR/TB` is a fixed expression with no function call. `/` is not a filtergraph separator.
- The fail-closed tail is intact: `const unhandled: never = kind; … return false;` (`validate-filter-script.ts:72-75`). `Object.hasOwn` on the filter and option lookup is still there (`:86,93`).
- Edge values: NaN skips the filter (`gap > 0` is false). A value ≥ 1e21 becomes an exponent string; it is refused at compile time first (`audio-chain.ts:35`) and by the regex after. Negative values are impossible because of `gap > 0`.
- Hostile rows cover this: `validate-filter-script-audio-gap.test.ts:26-31` (23 rows, including `1S\n`, U+2028, fullwidth `１S`, `1S\:x`, `1S|2S`, `'1S'`, `1e3S`, `01S`, 10 digits), `:37-43` (`all=0/2`, an extra option, a positional value), `:45-52` (asetpts), and `:61-66` (the kind has exactly one user, `adelay.delays`).

### (2) Resource exhaustion after the S-02 drop/clamp: none found
- A far clip is dropped: `if (!at || at.startUs >= totalUs) return [];` (`audio-chain.ts:31`). The read is clamped: `heardUs: Math.min(at.durUs, totalUs - at.startUs)` goes to `-t` (`:32,38`). A gap above the limit is refused: `samplesOf(at.startUs) > MAX_AUDIO_GAP_SAMPLES` (`:35`, `export-limits.ts:8`, = 172 800 000).
- In production, `totalUs` is at most 60 min, because `checkProjectConstraints` runs before compile (`export-service.ts:82`, and `:110` is the only caller of `compileExport`). So every kept gap is below 172 800 000 samples, and the refusal is defence in depth only. The output is bounded by `atrim=end=<totalUs>` (`audio-chain.ts:49`), so the disk use is about 86 MB of AAC at most.
- Measured on the vendored ffmpeg, with the exact per-clip chain from `audio-chain.ts:42-46`. Each clip was 1 s of `sine-1khz-10s.wav` with `adelay=delays=169920000S` (59 min), timeline 3600 s, `-f null`, and `/usr/bin/time -l` (`scratchpad/t065-audit2/run-n.sh`, `run-*.log`):

  | clips | max RSS | wall time |
  |---|---|---|
  | 1 | 8.2 MB | 1.0 s |
  | 16 | 19.4 MB | 5.1 s |
  | 64 | 60.0 MB | 32.0 s |
  | 256 (`MAX_AUDIO_INPUTS`) | 209.8 MB | 257.8 s, single core |

- Memory stays flat per clip, about 0.8 MB per input. The time is CPU spent in amix and in the silence frames. The user can cancel it, and the progress watchdog keeps getting updates. The step timeout is max(120 s, 4 × duration), capped at 6 h (`ffmpeg-spawn-policy.ts:21,33-36`), so the attacker gets no hang. A legit 256-clip, 60 min project costs the same order. Not raised as a finding. `MAX_AUDIO_INPUTS` is still due for a re-tune at the P14 200-clip run (`export-limits.ts:3`).

### (3) Earlier findings, closed
- S-01 [High], closed: `audio-chain.ts:46` uses streaming `adelay=delays=<N>S:all=1,asetpts=expr=N/SR/TB`, and `aresample=async/first_pts` is gone from `src/` (an `rg 'first_pts|async='` over `src` finds nothing). RSS was measured above. There is also the dev's integration test `audio-pass-memory.test.ts` (26.1 MB for 8 clips; F1 gave 1.1 GB).
- S-02 [Medium], closed at compile time: `audio-chain.ts:31,32,35`. Tests: `audio-chain-timeline-end.test.ts:25-80` (a clip at 1e14 µs gives no audio pass, one exactly at the end is dropped, a clip past the end is cut to 1 s, the 172 800 000 limit is allowed and +1 s is refused). The load-time contract change (option b) stays a PM item; see the dev report, question 1.
- S-03 [Low], closed: `filter-option-schema.ts:34` `aresample: { osr: ['48000'] }`. `async` and `first_pts` are gone, and `first_pts`/`async` are refused as `option-not-allowed` (`validate-filter-script-audio-gap.test.ts:58`).
- S-04 [Low], closed: `validate-filter-script-audio-gap.test.ts:26-31,57-58`. It has every row asked for that still applies (`osr=48000.0`, `'48000'`, `async=1`, `first_pts=-347200`), plus 23 `adelay` rows.

### (4) New reasons, path and PII: no leak
- `audio-gap-too-long`: fixed text `'An audio clip starts too late for one export'` plus the reason only (`audio-chain.ts:35`). No number, no path.
- `audio-probe-failed` / `audio-offset`: the renderer gets the fixed `'ffmpeg could not process this media'` plus the reason (`export-audio-guard.ts:55`). The log gets only `jobId`, `expectedUs`, and the probed `startUs`/`durationUs` (`:52-54`). `probeAudioPass` returns `null` on any non-ok outcome and does not log the stderr tail (`:33`). ffprobe runs with `-v error` (`:20`) on the app's temp `audio.m4a`, and its stdout is capped at 4096 bytes (`:21,32`). `jobId` is a generated id (`export-service.ts:117,123,136`), not user data.

### Checked, no finding
- `adelay` is enabled in `scripts/ffmpeg/configure-flags.txt:75` (dev report; not re-read here).
- `buildInputArgs` still asserts an absolute path and adds the protocol and format whitelists (`ffmpeg-spawn-policy.ts:74-77`).
- Gain/fade values are still finite-checked numbers (`stages/audio-gain-stage.ts:10-19`). Using the clip's full `durUs` for the fade-out after the clamp only moves a number; it opens no new value kind.
- Cosmetic, not security: `audio-chain.ts:13-14` repeats the header of lines 1-2. For code-reviewer.

### Next steps
1. Owner `code-reviewer`: the Risk line can drop to Low for T-065 on the security side.
2. Owner `tester`: run one real-camera source through the audio pass before release (the dev report's question 2).

### Unresolved questions
1. Should `MAX_AUDIO_INPUTS = 256` be lowered now, given 258 s of single-core CPU at the cap with 59 min gaps?
   - Khuyến nghị: no. Keep it until the P14 200-clip run, as `export-limits.ts:3` already plans. Memory is flat, and the job can be cancelled and is time-bounded.
   - Hệ quả nếu chọn sai: lowering it now could refuse legit projects with many short clips. Never re-tuning it leaves exports of a few minutes on slow Macs, which is a UX cost, not a security one.
   - Độ tin cậy: cao (measured on the vendored binary; AAC cost not included).
