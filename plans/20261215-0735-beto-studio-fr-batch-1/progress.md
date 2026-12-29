# Progress ledger: BETO Studio FR batch 1 (T-109, T-110, T-111)

Append-only, newest entry last. Not hashed by the plan hooks. Evidence rules: a status needs a report with a command + exit code, or a merged sha. Reports are under `reports/`.

## 2026-12-27 23:40 · reconcile after merges #9 #10 #11 #12 #15 (origin/main ba118cd)
Merged PRs: #9 `a28172d` (P03) 2026-12-17 · #10 `85d2540` (P01) 2026-12-17 · #11 `3866eb5` (P04) 2026-12-25 · #12 `5f71881` (P02) 2026-12-27 00:36 · #15 `ba118cd` (P05) 2026-12-27 12:01. Feature commits: P01 `fcbb1b1` + `0415b9c`, P02 `d538b16`, P03 `7048177`, P04 `aa54da8`, P05 `b1f4fab`. Also on main, not part of this plan: #13 `2101bee` MIT license, #14 `5ea56d3` self-hosted e2e runner (CI only).
Diff `830307a..ba118cd -- src tests scripts`: 149 files, +7401 -144.

### Phase 01 (T-109 validate / import / capabilities): done
| Task / AC | Status | Evidence |
|---|---|---|
| A1-1 import = app import, `--aspect` | met | dev: `with-out-lock -- npm run test:integration -- tests/integration/cli/cli-import.test.ts` exit 0 (`reports/fullstack-developer-261215-t109-p01-cli-validate-import.md`); tester re-run: `tests/integration/cli` 57 passed, exit 0 (`reports/tester-261220-t109-p02-pre-pr.md`) |
| A1-2 validate exit 0 / JSON errors | met | dev `npm run test:unit -- tests/unit/main/cli` exit 0; tester full unit 2083 passed, exit 0 (same tester report) |
| A1-4 capabilities JSON | met | `tests/unit/main/cli/cli-capabilities.test.ts` inside the same green unit runs; smoke rc 0 in dev report |
| A1-5 no window, runs in terminal | met | launcher `node --test scripts/cli/beto-cli.test.mjs` 7 passed exit 0 (tester p02); golden `no_visible_window` passed (P02 row) |
| G1 recipe (P01 part: golden recipe builder) | met | `cli-validate-golden-recipe.test.ts` in green unit runs |
Review: `reports/code-reviewer-261215-t109-p01-review.md` 0 Critical (3 review rounds, fix rounds recorded in the dev report). Security-auditor: none required by plan (D-e).
Gap: no tester report written for P01 alone. Its ACs are covered by the P02 tester runs on the merged CLI (2026-12-20, 2026-12-25).

### Phase 02 (T-109 render, headless): done
| Task / AC | Status | Evidence |
|---|---|---|
| A1-3 render = in-app export, JSON-lines, exit code | met | `tests/integration/cli` 57 passed exit 0 (tester 2026-12-20); golden `cli-render-matches-app-export.spec.ts` 5 passed incl. `min_ssim_0_98`, exit 0; dev measured min SSIM 1.0000 over 20 frames (dev report, not re-measured by tester) |
| A1-5 no Electron window | met | golden `test_cliGolden_no_visible_window_for_any_command` passed (tester 2026-12-20, full golden 27 passed, exit 0) |
| A1-6 spawn policy / whitelist / path guard | met | `tests/integration/cli/cli-render-guards.test.ts` in the 57; `reports/security-auditor-261217-t109-p02-cli-render.md` MERGE_WITH_FOLLOWUP, 0 Critical/High; S-01 (Medium, temp left after 2nd signal) and S-03 (Low) fixed in dev fix round 1 with RED/mutant evidence; S-02 (FIFO in shared service) split to T-124 |
| G1 golden (SSIM >= 0.98) | met | same golden spec, exit 0 |
Full-suite evidence: `reports/tester-261220-t109-p02-pre-pr.md` (HEAD 85d2540 + tree: unit 2083, scripts 290, integration 261+1 skip, e2e 272+4 skip, golden 27, gate:release, all exit 0) and re-run after merging main with images, `reports/tester-261225-t109-p02-after-main-merge.md` (HEAD 6f34afd: unit 2125, scripts 297, integration 272+1 skip, e2e 272+4 skip, golden 27, gate exit 0, all exit 0).
Review: `reports/code-reviewer-261218-t109-p02-review.md` 0 Critical.
Deviations / accepted: `electron.vite.config.ts` pins `chunkFileNames: '[name]-[hash].js'` as a stop-gap (T-122). JOB_STALLED flake seen by dev in about 4 of 20 golden sequences, not seen in either tester full run (T-123).
Open follow-ups: T-122, T-123, T-124, T-125 (detached run), T-126 (raster-host failure paths untested), T-130 (no automated CLI test with an image clip).

### Phase 03 (T-110 aspect ratios): done
| Task / AC | Status | Evidence |
|---|---|---|
| A6-1 4:3 1440x1080, 1:1, 4:5 | met | dev: `project-aspects`, `project-schema-aspects`, `create-new-project-aspects` unit, e2e `new-project-aspects.spec.ts`; `npm run test:unit` exit 0, 2003 passed (`reports/fullstack-developer-261215-t110-p03-aspect-ratios.md`); tester full e2e 272 passed exit 0 (`reports/tester-261217-t111-p04-pre-pr.md`) |
| A6-2 4:3 presets, 3 qualities, ffprobe | met | `tests/integration/export/presets-aspects.test.ts` 7 passed (dev); full integration 232 passed exit 0 (tester p04) |
| A6-3 preview 4:3, text position | met | e2e `preview-aspect-ratios.spec.ts`; golden `aspect-4x3.spec.ts` 4 passed, ink centre x 0.1344 y 0.499 (dev); tester full golden 22 passed exit 0 |
| A6-4 64 inputs per segment | met | `compile-export-aspects.test.ts` (64 ok, 65 `too-many-inputs`), in tester unit 2090 passed |
| G6 golden FR-006 | met | golden min SSIM 0.9877 (dev), spec in tester full golden exit 0 |
Review: `reports/code-reviewer-261215-t110-p03-review.md` 0 Critical. Security-auditor: none required (D-e).
Gap: no tester report written for P03 alone. Dev quoted exit codes for every suite; the P04 tester's full runs (HEAD 85d2540, includes P03) re-verified them.
Notes: schema 1 to 2 and IPC v4 to v5 as planned (D-a). Flake T-118 / T-119 (not this phase) did not appear.

### Phase 04 (T-111 image import / export): done, with accepted deviation on HEIC
| Task / AC | Status | Evidence |
|---|---|---|
| A5-1 JPG/PNG import with size + EXIF | met | `probe-image.test.ts`, `image-import.test.ts` in tester p04 runs: unit 2090 passed, integration 232 passed + 1 skip, all exit 0 (`reports/tester-261217-t111-p04-pre-pr.md`). Decode spike: EXIF branch A, `reports/fullstack-developer-261217-t111-image-decode-spike.md` |
| A5-1 HEIC part ("if the build decodes it") | deviation, accepted | spike: ffmpeg 9.0.2 build lacks `xstack`; import answers `MEDIA_UNSUPPORTED` reason `heic-not-supported`. Owner ruling: HEIC off |
| A5-2 free length | met | `image-clip-placement.test.ts` (unit, green); P05 e2e adds the UI side |
| A5-3 11 x 1 406 000 us, A5-4 letterbox | met | `tests/integration/export/image-clips-export.test.ts` in the integration run, exit 0 |
| A5-6 4000x3000 within export limits | met at 12 MP | `perf/export-images-high-res.spec.ts`: 6.152 s for a 15.466 s timeline, 509 MB RSS (tester p04, exit 0); P05 re-run 5.646 s, 569 MB. Not proven at the 50 MP cap (T-121) |
Security: `reports/security-auditor-261217-t111-p04-image-import-export.md` MERGE_WITH_FOLLOWUP: 0 Critical/High/Medium open; S-01..S-03 closed; 1 Low open (R-01: a picture that passes the header check but cannot decode stalls about 20 s per still frame at export, about 60 s for video; accepted, ends as JOB_STALLED). Pre-existing probe pixel cap gap split to T-120.
Review: `reports/code-reviewer-261217-t111-p04-review.md` 0 Critical; M-1 (memory at 50 MP cap) accepted, T-121.
Env-gated skips not run: av-sync 60 min (`BETO_LONG`), media-derived perf (`BETO_REAL_MEDIA_DIR`), UI screens.

### Phase 05 (T-111 image timeline / preview): done, one CI item open
| Task / AC | Status | Evidence |
|---|---|---|
| A5-2 trim / extend / move in UI | met | e2e `import-images.spec.ts`, timeline specs; tester p05 e2e 277 passed exit 0 (`reports/tester-261222-t111-p05-pre-pr.md`) |
| A5-5 preview = export, no flicker | met with accepted deviation | golden `image-clips.spec.ts` 4 passed, min SSIM 0.983208 at frame 90 (threshold 0.98), frames 84/85 not sampled (84 scores 0.8823, 85 0.9756, accepted R3); e2e `preview-image-clips.spec.ts` 4 passed: three cuts dropped 0; video-image-video 239 presented, dropped 0 in tester run but the accepted bound is `dropped <= 4` (plan said `=== 0`; first slots after a cut can drop on the video path, T-128) |
| G5 golden FR-005 | met | same golden spec: export duration, EXIF 6 red marker, 1080x1920 pass (tester p05, golden 26 passed exit 0) |
Other tester p05 results, all exit 0: typecheck, lint, unit 2118 passed, scripts 294, integration 232 + 1 skip, perf `preview-playback` 29.92 fps / 4 of 1795 dropped / seek p95 31.9 ms, `gate:release`.
Review: `reports/code-reviewer-261222-t111-p05-review.md` 0 Critical, risk medium; M1 (gate has no dispose) and M2 (7 behaviours without a failing mutation) fixed in fix round 1 with RED / mutation table in the dev report; M3, L2, L3 recorded (T-127).
Open: the tester ran on `aa54da8` + tree. The merged tip `ba118cd` includes a merge of main (`9b5d7c5`, brings P02 CLI) and was not re-run by tester. CI e2e on `ba118cd` had one pointer-sensitive flake (toast hover) on the self-hosted runner; rerun pending. Recorded as open, not as a phase failure. Closing evidence: a green e2e job on `ba118cd` (or a later main sha), or a tester run on `ba118cd`.

Phase status: 01 done · 02 done · 03 done · 04 done · 05 done
AC verified: 17/19 met as written; 2 (A5-1 HEIC clause, A5-5 `dropped` bound) met under PM/owner rulings.
Deviations: HEIC off (owner; spike shows no `xstack`) · A5-5 video-image-video `dropped <= 4` instead of `=== 0` (PM; T-128) · golden frames 84/85 unsampled (PM; export 84 vs preview SSIM 0.8823) · R-01 undecodable picture stalls then JOB_STALLED (PM accepted) · `chunkFileNames` build pin (T-122)
Untracked / unreported: `reports/docs-manager-261227-fr-batch-1-docs.md` (this worktree, uncommitted, with docs/** and database/** edits by docs-manager); no source files untracked on main.
Blockers: none
Next: green e2e on main `ba118cd` (CI rerun or tester run, owner: tester); then PM flips T-109, T-110, T-111 rows in `PROJECT_STATUS.md`.
