## Summary
- Mode: run · Repo: /Users/nguyenvanmanh/AI-Workspace/src/OnADate/.claude/worktrees/agent-a134035555a1e7ef3 (branch feat/t109-cli-p02, HEAD 6f34afd, clean except untracked `.avatar-session.lock`) · Scope: all · Range: 3866eb5..6f34afd
- Date 2026-12-25, macOS, Node v24.15.0. Baseline: `tester-261220-t109-p02-pre-pr.md` (HEAD 85d2540).
- Result: every suite exit 0, 0 failed, 0 flaky, no rerun needed. No temp worktree was created (no failure to classify).
- Verdict: **READY_FOR_PR** (test evidence only; gap in step 7 below).

## Suites

| # | Command | rc | Passed | Failed | Skipped | Output (sha256, 16) |
|---|---|---|---|---|---|---|
| 1 | `npm run fixtures:gen` | 0 | manifest.json lists 21 files, all `ok` (new: img-landscape, img-portrait x2, img-square-alpha, img-a%03d, img-too-large, not-image, double-sof, jpegls-sof55) | 0 | 0 | ca386361d54afdd7 |
| 2a | `npm run typecheck` | 0 | no errors | 0 | - | 19eb51a1dc1b7487 |
| 2b | `npm run lint` | 0 | clean | 0 | - | 672a13c6cfa37005 |
| 3a | `npm run test:unit` | 0 | 2125 (263 files) | 0 | 0 | 2996b08b0663bb7c |
| 3b | `npm run test:scripts` | 0 | 297 | 0 | 0 | 9e802edcf9b563f4 |
| 3c | `node --test scripts/cli/beto-cli.test.mjs` (as in baseline) | 0 | 7 | 0 | 0 | c7ace54c1ac45146 |
| 4 | `with-out-lock -- sh -c "npm run build && npm run test:integration"` (see deviation) | 0 | 272 (46 files) | 0 | 1 | 3780b1ed046c899c |
| 5 | `with-out-lock -- npm run test:e2e` (18:23-18:29, 6.1 min) | 0 | 272 | 0 | 4 | 1475b344c640a2a8 |
| 6 | `with-out-lock -- node scripts/build-tools/run-awake.mjs -- npm run test:golden` (18:29-18:32, 3.2 min) | 0 | 27 | 0 | 0 | 13b01ed1386f3e11 |
| 7 | semantic probe (manual, below) | 0 | see below | - | - | files in scratchpad `probe/` |
| 8 | `npm run gate:release` (unwrapped, last) | 0 | `no test hooks in .../out` | - | - | fd3caf0205107734 |

Output files: `/private/tmp/claude-501/s/268136240296/scratchpad/m01..m10-*.txt`.

Deviation, step 4: I ran `npm run build` inside the lock before the integration suite, as the baseline did. `out/` on disk was from 2026-12-20 12:12 (pre-merge release build), and `tests/integration/cli/*` execute `out/main/cli.js`. Running them against that stale build would have tested old code. After the rebuild `out/main` holds `app-protocol-Dtj_VG_t.js` (new hash, grew 164778 to 174792 bytes with main's image code), `cli.js`, `index.js`. The integration count of 272 includes `tests/integration/cli` (7 files; not counted separately this time).

Skips, same as baseline, by design: integration 1 = `av-sync.test.ts` (`BETO_LONG=1` only); e2e 4 = `zz-ui-review-screens.spec.ts` t087_* (`BETO_UI_SCREENS=1` only).

## Change vs baseline (main's additions arrived)
- unit 2083 to 2125 (+42, 253 to 263 files); scripts 290 to 297 (+7); integration 261 to 272 (+11, 44 to 46 files); e2e 272 unchanged; golden 27 unchanged; beto-cli node 7 unchanged.
- Golden `cli-render-matches-app-export.spec.ts` passed inside the 27 (no re-run needed).

## Failures
None. 0 failed, 0 flaky. T-123 JOB_STALLED did not appear in the one full golden run, so no re-run was done and there are no two outputs to compare.

## Step 7: CLI validate/render on a schema v3 project with an image clip
Existing test coverage: **none**. No test under `tests/integration/cli/`, `tests/golden/cli-render-matches-app-export.spec.ts` or `scripts/cli/` uses an image asset or clip (`rg -i image` in those: 0 hits). `src/main/cli/*.ts` has no asset-kind branching, so CLI behaviour rides entirely on the shared compiler. Nearest coverage:
- `tests/integration/cli/cli-import.test.ts:182` migrates the v1 fixture to current v3 (schema only, no image).
- `tests/integration/export/image-clips-export.test.ts` and `tests/integration/media/image-import.test.ts` cover image export/import through the app path, not the CLI.
This is a **test gap**, not a failure.

Manual probe (no source or test edited; throwaway files in `/private/tmp/claude-501/s/268136240296/scratchpad/probe/`), run with the built CLI of this HEAD:
1. Copied `tests/fixtures/projects/v2-4x3-basic.beto.json`; `beto-cli import tests/fixtures/media/generated/img-landscape-4000x3000.jpg --project ...` rc 0, `migratedFrom: 2`, backup `p.v2.bak.json`; project now `schemaVersion 3` with an asset `kind: "image"`.
2. Hand-built a 2 s image clip on V1 (transitions removed; my first attempt kept a transition pointing at deleted clips and `validate` correctly returned `REF_MISSING`, rc 1: my edit, not a product bug).
3. `beto-cli validate` rc 0 `{"ok":true,"errors":[]}`.
4. `beto-cli render ... --preset 1080p-4x3 --quality 0` rc 0, `done` event; ffprobe: h264, 1440x1080, duration 2.000000.
5. Same with the pattern-name asset `img-a%03d.jpg` (the `-pattern_type none` case): import rc 0, validate rc 0, render rc 0, h264 1440x1080, 2.000000 s. The `%03d` name did not get read as a sequence.
This is one manual run each, not a regression guard. Not tested: image plus video mix with transitions, portrait/EXIF-6 image, alpha PNG, the too-large and corrupt images through CLI `import`.

## Not run
- perf (`test:perf`), coverage: not requested. `BETO_LONG=1` and `BETO_UI_SCREENS` specs: env-gated.
- Packaged app (`electron-builder`), mutation experiments: not in scope.

## Unresolved questions
1. No automated test covers CLI render/validate with an image clip on schema v3 (manual probe passed). Add a CLI integration test (image clip incl. the `img-a%03d.jpg` name) in this PR or a follow-up ticket? Khuyến nghị: follow-up ticket, not a PR blocker (CLI has no kind-specific code and the compiler path is covered by `image-clips-export.test.ts`). Hệ quả nếu chọn sai: a future change in CLI import/validate or `-pattern_type none` handling can break image render in the CLI with CI staying green. Độ tin cậy: trung bình (one manual run per case; I read the CLI source only by search for kind branches).
2. Carried over from baseline: JOB_STALLED flake (T-123) did not show in one full golden run here either (2 clean full runs across two days). Is that enough? Khuyến nghị: yes, open the PR. Hệ quả nếu chọn sai: a stall in CI reads as a CLI bug. Độ tin cậy: trung bình.
