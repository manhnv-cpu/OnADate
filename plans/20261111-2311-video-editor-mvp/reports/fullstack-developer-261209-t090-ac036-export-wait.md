## Summary
- Report: /Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/reports/fullstack-developer-261209-t090-ac036-export-wait.md
- Phase: T-090 (AC-036 export wait) · Plan: plans/20261111-2311-video-editor-mvp · Status: completed
- Files changed (all within OWNED): tests/integration/export/export-harness.ts (run gets optional 3rd arg waitTimeoutMs, passed to wait), tests/integration/export/av-sync.test.ts (60-min test uses 3_500_000 ms, prints evidence line). No git run, so no diff stat.
- Typecheck: npm run typecheck exit 0 · Lint: npm run lint exit 0 · Tests: long run exit 0, 2 passed / 0 failed; short run (no BETO_LONG) exit 0, 1 passed / 1 skipped
- RED: typecheck exit 2 `av-sync.test.ts(48,96): error TS2554: Expected 1-2 arguments, but got 3` after the test change and before the harness change; exit 0 after.
- Numbers (long run, 710.6 s total): export_wall_s=568.0, events=360, maxAbsOffsetFrames=0.9000000000060027
- Contract: ExportHarness.run(project, o?, waitTimeoutMs?) in export-harness.ts; default stays 600_000 via wait().
- Rulings: evidence printed with process.stdout.write (eslint no-console is error) before the assertions, so it also shows on failure · cost if wrong: none, test-only.
- Needs outside OWNED: none · Unblocks: T-088 AC-036 evidence
- Deferred: none

## Đã thay đổi
- Harness: `run(project, opts, waitTimeoutMs)` forwards to `wait`; other callers unchanged.
- av-sync test: `LONG_EXPORT_WAIT_MS = 3_500_000` only in the 60-min test; test timeout stays 3_600_000. It records wall time and measured offset in the line `[AC-036] export_wall_s=… events=… maxAbsOffsetFrames=…`. Assertions `events == 360` and `maxAbsOffsetFrames <= 1` are unchanged, except that `m` is now optional-chained because the measure is skipped when the export failed. That case is still caught by `expect(outcome).toMatchObject({ done: true })`.

## Đã kiểm chứng
- Commands run and exit codes are listed in the Summary above. The long run was `BETO_LONG=1 BETO_LONG_FIXTURE_DIR=<scratchpad>/t088/fixtures-long npm run test:integration -- tests/integration/export/av-sync.test.ts`.
- Its output is in /private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/a35a284b-90fc-4f6b-9017-f8601f1bc72c/scratchpad/t090/long-run.txt. The vitest summary there reads `Test Files 1 passed (1) · Tests 2 passed (2) · Duration 710.58s`.
- The 5-min VFR test also passes in the long run.

## Chưa kiểm chứng
- Export wall 568 s is below the old 600 s cap, so this run does not prove the new timeout is what lets a slow run pass. The tester's earlier run hit 600 s. The change only raises the deadline, so no new behaviour is shown.
- The full integration suite was not run, only av-sync.test.ts. Other `h.run` callers compile (typecheck exit 0) but were not executed.

## Còn lại
- Nothing in scope. T-088 can cite export_wall_s=568.0, maxAbsOffsetFrames=0.9.

## Open questions
- Export time varies (568 s here vs more than 600 s for the tester); should the harness default wait also be raised?
  - Khuyến nghị: no, keep 600 s for the short tests so hangs fail fast.
  - Hệ quả nếu chọn sai: the short tests become slow to fail, or other long tests hit the 600 s cap.
  - Độ tin cậy: medium.
