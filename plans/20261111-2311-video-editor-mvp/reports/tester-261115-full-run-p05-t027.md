## Summary
- Mode: run · Repo: /Users/nguyenvanmanh/AI-Workspace/src/OnADate · Scope: all (+ steps 3-6 probes) · Range: none (not a git repo; classified against baseline tester-261114-full-run-t021-t024.md)
- Machine: Mac14,2, Apple M2, 17179869184 bytes (16 GiB), macOS arm64, Node v24.15.0, 2026-11-15
- Result: 0 failed, 0 flaky, 0 skipped in every suite · Verdict: **green**
- Failures: none. The only red seen is the intentional L6 revert-check (step 4), source restored.
- Not run: golden (`test:golden`, not requested). CI note: the CI integration job is `if: false`, so integration is local-only; this run covers it locally.
- Coverage: not requested

Output files are in /private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/2dd55e4c-74bb-406c-a792-b2192f513b8b/scratchpad/tester-261115/ (abbreviated `$D` below).

## Step 1 - static + unit + integration + scripts
| Command | rc | Result | output / sha256 (16) |
|---|---|---|---|
| `npm run lint` | 0 | 0 problems | $D/lint.txt 672a13c6cfa37005 |
| `npm run typecheck` | 0 | 0 errors (node + web) | $D/typecheck.txt 19eb51a1dc1b7487 |
| `npm run test:unit` | 0 | 83 files, 713/713 passed, 8.95 s | $D/unit.txt b29594d4cc04914b |
| `npm run test:integration` | 0 | 6 files, 52/52 passed | $D/integration.txt 065240cb6915e3d8 |
| `npm run test:scripts` | 0 | 111/111 passed, 0 skipped/todo | $D/scripts.txt 585c4b48ac245eee |

WARN lines in unit/integration output (damaged recent list, PROJECT_SCHEMA_UNSUPPORTED, IO_PERMISSION_DENIED, ffprobe time limit, ensureDerived skipped) come from error-path tests that pass; no FAIL/AssertionError in any file.

## Step 2 - full e2e twice
| Run | Command | rc | Result | duration | output / sha256 |
|---|---|---|---|---|---|
| 1 | `npm run test:e2e` | 0 | 84 passed | 1.3 m (80 s) | $D/e2e-1.txt 15de932f513f7a3c |
| 2 | `npm run test:e2e` | 0 | 84 passed | 1.3 m (77 s) | $D/e2e-2.txt ded799b5b555a22e |

Flaky: none in either run (config: retries 0, workers 1, fullyParallel false, so a flaky test would show as a failure). Count moved 73 -> 84: +10 timeline tests (tests/e2e/timeline/edit.spec.ts), +1 `test_permissions_main_window_session_denies_every_permission_request`.

## Step 3 - flake probe (P05 dev Q1)
- Fresh build: `BETO_TEST_HOOKS=1 npx electron-vite build` rc=0 ($D/flake-build.txt).
- `npx playwright test --project=e2e tests/e2e/timeline --repeat-each=10` rc=0, 100/100 passed in 1.0 m. $D/flake-probe.txt b9c254342f555208.
- `test_timeline_drag_clip_snaps_to_neighbor_edge`: 10/10 passed, no failure, no trace to report. It also passed in e2e runs 1 and 2 (3 x 10 + 2 = 32 passes total, 0 failures).
- Limit: 10 repeats on one machine bound the flake rate loosely; no sign of flakiness here.

## Step 4 - L6 revert-check
- `npx playwright test --project=e2e tests/e2e/security/permissions-denied.spec.ts` before edit: rc=0, 2/2 passed ($D/l6-green.txt).
- Registration found with rg: `src/main/security/web-contents-hardening.ts:31` (`ses.setPermissionRequestHandler(...)` inside `denyAllPermissions`, looped over defaultSession and betoSession). Only source hit in `src/`.
- Temporary edit: replaced line 31 with a comment; rebuilt with `BETO_TEST_HOOKS=1 npx electron-vite build` (rc=0), ran the spec (rc=1). Command was the e2e build + playwright pair scoped to this spec, not the full `npm run test:e2e`.
- RED confirmed: `test_permissions_main_window_session_denies_every_permission_request` failed on assertion at permissions-denied.spec.ts:39:
  ```
  Expected: { media: "NotAllowedError", notification: "denied" }
  Received: { media: "granted",        notification: "granted" }
  ```
  The sibling `..._denies_every_permission_check` stayed green (check handler untouched). Output: $D/l6-red.txt b0b0045d01c0429d.
- Restore: file copied back from a backup taken before the edit. sha256 before = after = `25660393f22770197c7bf5ec6ecb2cdef3c0335000543c5c7dd4ff116d819a36`; lines 29-33 re-read, handler present. The test can fail, so L6 guards the request handler.
- This was the only source change in the run. The reverted build in `out/` was overwritten by steps 5 and 6.

## Step 5 - perf (`npm run test:perf -- tests/perf/project-scale.spec.ts`)
rc=0, 2 passed, 27.3 s. $D/perf.txt 3b877d4a5f8bdab8. Machine: Mac14,2 (Apple M2), 16 GiB. **Not the M1 8 GB target: not verified for AC-040.**
| Test | pointermove->rAF p95 | pointermove->after-frame p95 | pointerup+commit->rAF p95 | pointerup+commit->after-frame p95 | threshold |
|---|---|---|---|---|---|
| 200 clips, 50 px/s | 0.3 ms (n=651) | 1.6 ms | 14.6 ms (n=50) | 15.0 ms | 100 ms |
| 200 clips, 2 px/s | 0.2 ms (n=650) | 2.3 ms | 14.8 ms (n=50) | 16.5 ms | 100 ms |

## Step 6 - final production build
`rm -rf out && npm run build` rc=0 ($D/final-build.txt faee5c9eb9b2598e); `npm run check:test-hooks` rc=0, prints "no test hooks in .../out" ($D/final-check.txt 9c932fdff21340ea). `out/` holds main, preload, renderer and is a production build (no BETO_TEST_HOOKS).

## Comparison with baseline (tester-261114-full-run-t021-t024.md)
| Suite | Baseline | Now |
|---|---|---|
| lint / typecheck | 0 / 0 | 0 / 0 |
| unit | 598/598 | 713/713 (+115) |
| integration | 52/52 | 52/52 |
| e2e | 73/73 x2 | 84/84 x2 (+11) |
| test:scripts | 111/111 | 111/111 |
| prod build + check:test-hooks | 0 | 0 |
No regression, no new failure, no pre-existing failure.

## Notes
- Report written inside REPO because the caller named this path; earlier reports live in the same directory.
- No git commands run. Nothing edited except the step-4 temporary edit (restored, hash equal). Left in the repo by the runs: `test-results/` (Playwright output) and `out/`.
- Secrets/personal data: none printed in outputs; nothing redacted.

## Unresolved questions
1. AC-040 (M1 8 GB perf target) stays unverified; the numbers above come from an M2 16 GiB machine, with ~85x headroom against the 100 ms threshold (worst p95 16.5 ms).
   - Khuyến nghị: run the same `npm run test:perf -- tests/perf/project-scale.spec.ts` on an M1 8 GB machine before closing AC-040.
   - Hệ quả nếu chọn sai: AC-040 marked done on M2 numbers could hide a miss on the real target (memory pressure at 8 GB is the likely difference).
   - Độ tin cậy: cao that the run passed here; trung bình that M1 8 GB passes.
2. Integration is `if: false` in CI, so a regression there is only caught by this local run.
   - Khuyến nghị: keep running `npm run test:integration` in every implement/fix loop until the CI job is re-enabled.
   - Hệ quả nếu chọn sai: an integration break can merge unnoticed.
   - Độ tin cậy: cao.
