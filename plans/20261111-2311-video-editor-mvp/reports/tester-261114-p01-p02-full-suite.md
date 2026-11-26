## Summary
- Mode: run · Repo: /Users/nguyenvanmanh/AI-Workspace/src/OnADate · Scope: all (CI steps replicated locally, T-009 + T-010) · Range: none (no commits; failures would be `unclassified`/new-by-default; there were none)
- Env: macOS 15 Apple M2, Node v24.15.0, 2026-11-14. No git commands run. No source or tests edited.
- Logs: /private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/2dd55e4c-74bb-406c-a792-b2192f513b8b/scratchpad/tester/<name>.txt

| # | Command | rc | Result | Duration | sha256 (16) |
|---|---|---|---|---|---|
| 1 | `npm run lint` | 0 | eslint, no output | ~1s | lint 672a13c6cfa37005 |
| 2 | `npm run typecheck` | 0 | tsc node + web, 0 errors | ~2s | typecheck 19eb51a1dc1b7487 |
| 3 | `npm run test:unit` | 0 | 20 files, 170 passed, 0 failed, 0 skipped | 432ms | unit1 7f93dfd5d12f53cf |
| 4 | `npm run test:scripts` | 0 | 89 pass, 0 fail, 0 skipped, 0 todo | 3067ms | scripts 10d63e1eff9cb2c3 |
| 5 | `env -u ELECTRON_RUN_AS_NODE npm run test:e2e` | 0 | 25 passed (13.1s), 0 failed, 0 skipped | ~14s | e2e bb9ec6e692435db8 |
| 6 | `rm -rf out && npm run build` | 0 | built, 44 modules | <1s | build 9623ab057c7290d9 |
| 7 | `npm run check:test-hooks` | 0 | "no test hooks in .../out" | <1s | check-hooks 9c932fdff21340ea |
| 8 | `node scripts/ffmpeg/check-ffmpeg-buildconf.mjs vendor/ffmpeg/bin/ffmpeg` | 0 | `{"violations":[],"missing":[]}` | <1s | buildconf cc80749e3a2a5ffc |
| 9 | `node scripts/ffmpeg/check-macho-bundle.mjs vendor/ffmpeg` | 0 | `{"checked":9,"violations":[]}` | <1s | macho c757857d6a75a2b8 |
| 10 | `npm run test:unit` (2nd run, flakiness) | 0 | 20 files, 170 passed | 426ms | unit2 365025b9095a4275 |

- Typecheck: pass (0 errors) · Lint: pass
- Result: 170 unit + 89 scripts + 25 e2e = 284 passed, 0 failed, 0 skipped, 0 flaky · Verdict: **green**
- Failures: none
- Flakiness: unit run 1 vs run 2 both 20 files / 170 passed. Limit: default reporter prints counts only, so per-test results were compared by count, not by name. e2e and scripts ran once.
- Failures grep (`FAIL|✗|Error|AssertionError`) on unit1, unit2, e2e, scripts: 0 hits.
- Skip audit: `rg` for `.skip`, `.only`, `test.todo`, `it.todo`, `xit`, `xdescribe`, `.fixme` over tests/ and scripts/ (*.ts, *.tsx, *.mjs): 0 hits. Node test runner also reports skipped 0, todo 0.
- Extra (known/accepted until P09): `npm run test:golden` rc=1 and `npm run test:perf` rc=1, both "Error: No tests found" after a successful build (logs golden.txt sha 29cbe9e2e0791e62, perf.txt sha 60676276f69ea91a). Not counted as failures.
- Side effect: golden/perf rebuild `out/` with test hooks. I did `rm -rf out && npm run build` again afterwards; `check:test-hooks` passes on the final `out/` (clean production build).
- Not run: GitHub Actions (never ran); `integration` job and `ffmpeg-build.yml` `fixtures` job (disabled in CI); `npm ci`, FFmpeg rebuild and fixture regeneration (instructed to skip); `--long` fixture, mp3 import, macOS 13 / M1 (known accepted gaps).
- Coverage: not requested
- Durations under 1s come from `date +%s` truncation; vitest/node-test own timings are quoted where printed.
- Report location: written inside REPO's plan dir because the caller named that path. The rule "never inside REPO" would normally put it elsewhere; WS (/Users/nguyenvanmanh/AI-Workspace) has no `plans/` dir.
- Secrets: none seen in outputs.

## Open questions
- None.
