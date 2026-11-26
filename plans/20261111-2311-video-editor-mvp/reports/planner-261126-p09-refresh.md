# P09 refresh · planner · 2026-11-26

Plan: `/Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/` · mode: direct (no SU) · no git, no code touched.

## Changed
- `phase-09-golden-ssim-harness-integration.md` rewritten (15 336 B, under 15 360).
- `plan.md` P09 row only: owns, depends (T-025 gate + owner OK; baseline needs T-011), rollback. 74 lines. Other rows untouched (rows P03-P08 still read `pending` while `progress.md` says done; PM's call).
- No `plan-attestations` dir exists, so there is nothing to re-attest.

## What the code says (read this run)
- **Baseline 1080p will fail on today's code.** Preview capture uses the 720p proxy (`src/main/media/derived-jobs.ts:12`) upscaled with `LINEAR` (`src/renderer/preview-engine/gl-textures.ts:33-34`); export scales the original with default bicubic (`src/shared/export-compiler/video-clip-chain.ts:72`). Spike E3, same setup: min 0.8198 (13/20 < 0.95); 1080p proxy: 0.9338. ADR-001 condition 1 (`docs/ARCHITECTURE_DECISIONS.md:29`) is not done: T-011 is still BACKLOG (`PROJECT_STATUS.md:152`).
- Hooks the old plan assumed exist: `capturePreviewFrame` (`src/renderer/features/preview/test-hooks.ts:15`, returns PNG data URL at the requested size), `seekAndWait`, `loadProject`, `spawnCount`. `test:golden` script and Playwright `golden` project exist (`package.json:23`, `playwright.config.ts:12`). `tests/golden/` does not exist yet.
- `tests/unit/golden/**` is not in `tsconfig.node.json` include → one include line added to P09's owned files.

## Plan changes vs the old P09
- Removed: CI step (job `integration` is `if: false`, no arm64 runner); "wait for `job:done`" (replaced by existing `importWithProxies`); ffprobe preset checks P08 already covers.
- Fixed: sample times are frame starts `frameToUs(k)`, not frame centres (`usToFrame` rounds); extraction `-ss` before `-i` at frame start − 1 ms, as the spike proved byte-equal to `select=eq(n,k)`.
- Interface: `GoldenCase.project` → `fixtures` + `build` (assets must be imported to get read grants); `exportPath` → `exportDurationUs` (P12 AC-027 needs it; the harness deletes the file); added `keepArtifacts`, `fps` on `extractFrame`, `parseSsimAll`, `probeDurationUs`. `runGoldenCase` and `evenSampleTimesUs` keep their names (P10/P12/P14 consume them).
- Added: 720p self-check (`harness-self-check.spec.ts`) that does not depend on T-011 (both sides downscale with swscale) and asserts frame codes match 20/20; real-FFmpeg integration test for `extractFrame`/`ssimOf`.
- AC-010: P09 e2e checks visibility + cache only; the ≤ 5 s timing belongs to T-025's `tests/perf/media/**` on M1.
- All Electron runs go through `scripts/build-tools/with-out-lock.mjs` (`golden:locked` does not exist, T-036).

## T-025 dependency (full table in the phase file)
- Gate for every step: AC-015/016 M1 numbers. A clear miss means ADR-001 "Không đạt 1-2", so P09 does not start. A small miss fixed in the preview engine: rerun T-025, P09 unchanged.
- Steps 3, 4, 7: M1 4K proxy time > 60 s → raise `test.setTimeout` in the spec and report NFR "≤ 3 min per case" as missed.
- Step 5: none (timing is T-025's).
- Step 8: M1 SSIM run. M2 passes but M1 < 0.95 → debugger.
- Steps 1, 2, 6: none.

## OWNED (P09 developer)
Create: `tests/golden/{golden-frames,golden-harness}.ts`, `tests/golden/{harness-self-check,baseline-cuts}.spec.ts`, `tests/unit/golden/golden-frames.test.ts`, `tests/integration/golden/golden-frames.test.ts`, `tests/e2e/integration/{thumbnails-waveform,import-place-export}.spec.ts`. Modify: `tsconfig.node.json` (1 include line). No overlap with the T-050/T-053 cleanup files, `src/main/index.ts` (T-049) or `tests/perf/**` (T-025). Shared runtime: `out/` → lock. Tester compares names after T-050 refreshes the baselines.

## Self-review
AC/criteria table: 8 rows, each with a command. Placeholder scan: 0 hits. Every cited existing path checked with `test -e`/`rg`. Commands come from `package.json` scripts and `with-out-lock.mjs`.

## Questions for the user
1. T-011: how should preview and export compare at 1080p? (A) Paused/capture frame from a ≥ 1080p source plus the same downscale filter on both sides (ADR-001 condition 1; a preview-engine/media task before P09 step 7). (B) Measure golden at proxy size (720p preset) only. (C) Keep 1080p as is.
   - Khuyến nghị: A, as the spike and ADR-001 condition 1 say; decide using numbers from P09 steps 4 and 7.
   - Hệ quả nếu chọn sai: B changes how AC-017/021/026/027 ("Export 1080p") are measured and hides the real 1080p gap. C leaves the baseline red (~0.82), so P10/P12 golden tests cannot pass. A costs bigger proxies or source decoding (disk use and E1/E2 not re-measured).
   - Độ tin cậy: trung bình (spike numbers are M2, from one project).
2. Can P09 steps 1-6 start after T-025 and owner approval, without waiting for T-011?
   - Khuyến nghị: yes. The harness is what T-011 needs to measure with; only step 7 waits.
   - Hệ quả nếu chọn sai: waiting delays P10/P12 by the T-011 lead time. Starting early risks nothing: steps 1-6 touch tests only.
   - Độ tin cậy: cao.
3. Close P09 as `partial` while step 7 (baseline ≥ 0.95) waits for T-011, rather than skipping or loosening the test?
   - Khuyến nghị: yes, `partial`. Keep the red test, no `skip`, no lower threshold.
   - Hệ quả nếu chọn sai: marking it done or skipping hides R-001 from P10/P12. Marking it blocked holds the two finished e2e tests.
   - Độ tin cậy: cao.
