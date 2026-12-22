## Summary
- Mode: run · Repo: /Users/nguyenvanmanh/AI-Workspace/src/OnADate/.claude/worktrees/t111-p05 (branch feat/t111-images-p05, HEAD aa54da8, changes uncommitted) · Scope: all · Range: aa54da8..working tree
- Run: 2026-12-22 23:58 to 2026-12-23 00:25 (+07), macOS, Apple M2. Every command exited 0.
- Result: 0 failed, 0 flaky, 0 retries. No failure to classify (new 0, pre-existing 0, unclassified 0). No base checkout needed.
- Verdict: **READY_FOR_PR**

Raw outputs: `/private/tmp/claude-501/s/268136240296/scratchpad/p5-t*.txt`.

## Suites
| # | Suite | Command | rc | Pass / fail / skip | sha256 (16) |
|---|---|---|---|---|---|
| 1 | Fixtures | `npm run fixtures:gen` (about 4.4 min) | 0 | manifest 21 files, all `ok` (img-double-sof / jpegls-sof55 "no decoded frame", expected) | 202ab5b708bf84e5 |
| 2a | Typecheck | `npm run typecheck` | 0 | no errors | 19eb51a1dc1b7487 |
| 2b | Lint | `npm run lint` | 0 | no output after `eslint .` | 672a13c6cfa37005 |
| 3a | Unit | `npm run test:unit` | 0 | 266 files; 2118 passed, 0 failed (the one "skipped" match is a WARN log line) | df01a76af28fa1ad |
| 3b | Scripts | `npm run test:scripts` | 0 | 294 pass, 0 fail, 0 skipped | a7c17f2095ca5784 |
| 4 | Integration | `with-out-lock.mjs -- npm run test:integration` | 0 | 41 files; 232 passed, 1 skipped (233) | f4a302edde417907 |
| 5 | E2E (full) | `with-out-lock.mjs -- npm run test:e2e` | 0 | 277 passed, 0 failed, 4 skipped (6.2 min) | cbe01ed75a4f090d |
| 6 | Golden (full) | `with-out-lock.mjs -- run-awake.mjs -- npm run test:golden` | 0 | 26 passed, 0 failed, 0 skipped (3.0 min) | c9bf25a945fdc86a |
| 7a | Perf: image high-res, export-time, media-derived | `with-out-lock.mjs -- npm run test:perf -- <3 specs>` | 0 | 2 passed, 2 skipped | 6370dd41dc079995 |
| 7b | Perf: 100 clips | `with-out-lock.mjs -- npm run test:perf -- tests/perf/export-100-clips.spec.ts` | 0 | 1 passed | cd5f384004fdf7de |
| 7c | Perf: preview-playback (extra; phase 05 changes the preview engine) | same wrapper, `tests/perf/preview-playback.spec.ts` | 0 | 2 passed | 3d658ac086adb659 |
| 8 | Release gate (last, not wrapped) | `npm run gate:release` | 0 | "no test hooks in .../out" | b07e7f6429bf89ac |

Not run: `project-scale.spec.ts`, `project-scale-fades.spec.ts` (not in the phase 04 list; no change to project schema or load in this phase: `git diff --stat -- src/shared src/main src/preload` is empty per the review). `test:e2e:ci` variant (not asked).

Integration was run without a prior `npm run build` (phase 04 ran `npm run build &&` first). It passed with the same counts as phase 04 (232 + 1 skipped), so no effect.

## New phase 05 evidence (from the outputs)
- E2E `tests/e2e/media/import-images.spec.ts` (line 19): pass.
- E2E `tests/e2e/preview/preview-image-clips.spec.ts`, 4 tests pass:
  - three image cuts: 179 presented, dropped 0, 29.86 fps.
  - paused frame shows image, not black.
  - video-image-video: 239 presented, dropped 0, 29.89 fps (accepted bound was dropped <= 4).
  - paused on video + two pictures decodes all and shows the top picture.
- Golden `image-clips.spec.ts`, 4 tests pass: min SSIM 0.983208 at frame 90 (threshold 0.98). Sampled frames 5, 20, 41, 42, 55, 80, 83, 90, 100, 125; 84/85 not sampled (accepted R3). Export duration, EXIF6 red marker, and 1080x1920 size pass.
- Perf `export-images-high-res`: 5.646 s for a 15.466 s timeline, peak RSS 569 MB (phase 04: 6.152 s, 509 MB). Inside the 1x timeline and 2 GB limits. RSS is +60 MB vs phase 04; this phase does not touch export, so treat as run-to-run noise (suspicion, not verified).
- Perf `export-100-clips`: 62.047 s for 300 s timeline, RSS 365 MB. `export-time`: 58.737 s (limit 150 s).
- Perf `preview-playback`: AC-015 fps 29.92, dropped 4 of 1795 (0.22%, limit 5%); AC-016 seek p95 31.9 ms (limit 200 ms).

## Skips (all environment-gated, same as phase 04, none new)
- Integration 1: `tests/integration/export/av-sync.test.ts` (60-min test, needs `BETO_LONG=1`).
- E2E 4: `tests/e2e/zz-ui-review-screens.spec.ts` (`t087_*`, needs `BETO_UI_SCREENS=1`).
- Perf 2: `tests/perf/media-derived.spec.ts:110,122` (needs `BETO_REAL_MEDIA_DIR`).

## Comparison with phase 04 baseline
Unit 2090 to 2118 (+28, new image tests), e2e 272 to 277 (+5), golden 22 to 26 (+4), integration and scripts unchanged. No test that passed in phase 04 fails now.

## Failures
None. No T-123 JOB_STALLED seen (`rg JOB_STALLED` on the e2e output: 0 hits), so no re-run.

## Housekeeping
- No source, test, or fixture edits; no commit; no git writes. Only this report and scratchpad outputs written. `git status` outside `src/ tests/ plans/` is clean (`golden-artifacts/` is ignored).
- `gate:release` not wrapped. No process killed or touched.
- Review M1 (gate has no dispose; late request can cancel another engine's decode) and M2 (7 behaviours without a failing mutation) are in the code-reviewer report; no test here exercises them, so this run neither confirms nor refutes them.

## Unresolved questions
1. Review M1 (`gateStillFetches` issues a request after dispose or after a newer want) has no automated test and the suite passes with it present. Was it fixed in Fix round 1 or accepted?
   - Khuyến nghị: confirm with the dev report's Fix round 1; if not fixed, ticket it with T-127 and do not block this PR (rare window, needs a dispose during a wait).
   - Hệ quả nếu chọn sai: a project switch during a still fetch could leave a picture un-retried (black frame) in rare cases, unseen by CI.
   - Độ tin cậy: trung bình.
2. `project-scale` and `project-scale-fades` perf were not run.
   - Khuyến nghị: skip; no schema, load, or timeline-model change in this diff (review: `src/shared`, `src/main`, `src/preload` untouched).
   - Hệ quả nếu chọn sai: a timeline-render slowdown from the new image clip draw path at project scale would be unseen.
   - Độ tin cậy: trung bình-cao.
3. Env-gated skips (60-min av-sync, media-derived perf, UI screens) are not run here.
   - Khuyến nghị: keep them in the release checklist; this phase does not touch those paths.
   - Hệ quả nếu chọn sai: a long-run av-sync or real-media regression would pass unseen.
   - Độ tin cậy: cao.
