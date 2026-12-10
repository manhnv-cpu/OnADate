## Summary
- Report: /Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/reports/docs-manager-261209-t101-verify-switches-docs.md
- Mode: update · Repo: /Users/nguyenvanmanh/AI-Workspace/src/OnADate
- Task: T-101 (document `verify:switches`, T-098)
- Docs changed: `docs/DEVELOPMENT_GUIDELINES.md`: new bullet + 4 sub-bullets after the `verify:dist` bullet in "Release build, verify and local install" (inserted at lines 52-56, before the `install-local-app.mjs` bullet).
- Verified against: `scripts/release/probe-startup-switches.mjs`, `scripts/release/probe-startup-switches-cases.mjs`, `package.json:37` and `:18`, `scripts/release/probe-startup-switches-runner.test.mjs:2`, T-098 report (incl. Fix round 1), T-098 review (L2-L5), `plans/20261111-2311-video-editor-mvp/phase-13b-adhoc-signed-app-build-verify-install.md:92`.
- Gaps: no separate release checklist file exists; the "Release build, verify and local install" section is the only place (no pointer added elsewhere).
- Stale found, not fixed: none seen in the touched section.
- Needs decision: see questions.

Note on a path: the brief cites `reports/phase-13b-...md:93`; the file is `plans/20261111-2311-video-editor-mvp/phase-13b-adhoc-signed-app-build-verify-install.md` (not under `reports/`). The S-02 decision is at line 92 of it, not 93.

## Đã thay đổi
- `docs/DEVELOPMENT_GUIDELINES.md` only. No code, tests, config, other docs.
- Pointers in `SYSTEM_ARCHITECTURE.md:24`, `ARCHITECTURE_DECISIONS.md:122`, `API_CONTRACT.md:101` not added: the first two already point to the Guidelines for verify details or list only the diagram edge, and the brief allowed a pointer only if needed.

## Statement sources (all read this run)
- Required manual step after `verify:dist`, re-run after Electron upgrade: T-098 report Q1 recommendation (owner brief for T-101); upgrade trigger also in phase-13b file line 92 ("nâng Electron (cổng T-098)") and `probe-startup-switches-cases.mjs:4` ("new effect after an Electron upgrade fails the probe").
- Not called by install-local-app: `install-local-app.mjs:122` calls only `verifyDist`; no reference to the probe in that file (`rg verify:switches scripts/release/install-local-app.mjs` has no hit).
- 8 launches: `SWITCH_CASES` has 8 entries (`cases.mjs:41-66`). "About 15 s": T-098 report Q1 (measured: 8 x ~0.2 s plus `graceMs` 1.5 s per case, `probe-startup-switches.mjs:22,104`). Free `127.0.0.1` port: `freePort` `:51-55`.
- Switch list and temp dir per case: `cases.mjs:42-65`, `probe-startup-switches.mjs:133`. Binary `Contents/MacOS/BETO`: `:124`. Output `[<case>] exit <n>`: `:142`.
- Pass conditions: exit 1 `cases.mjs:93-94`; guard line naming the switch `:95-100`; port connect and `DevTools listening` `:101-105`; fd4 bytes `:106`; marker/no-effect `:16-25`, `:38-44`.
- Residual: `cases.mjs:48-64` (log.txt 0 bytes, existing.txt truncated to 0, dirs `udd`, `udd/a`, `udd/a/b`); owner decision A 2026-12-09: phase-13b file line 92.
- Vanished residual is info: `cases.mjs:32,58` (`known residual not observed`).
- Exit codes: 0/1 `probe-startup-switches.mjs:146`; 2 for not-executable `:125`, temp root missing `:127`, whitespace `:129`, argument count `:151`.
- Failure output: stderr excerpt capped at 5 lines `cases.mjs:68-77`, printed `probe-startup-switches.mjs:139`; `kept <dir>` `:143`; only passing dirs removed `:144`.
- Known limits: denylist `:46`; direct exec only (spawn of the binary `:68`; T-098 report "Chưa kiểm chứng"); poll `:94-99` and review L4; only gpu-launcher has a positive control `cases.mjs:38-40`; outside-dir effects not snapshotted (T-098 report, review L3).
- test:scripts uses a fake app: `package.json:18` glob, `probe-startup-switches-runner.test.mjs:2`.

## Đã kiểm chứng
- Every statement above against the files named; the Edit applied without error.
- Section structure: the new bullet sits between the `verify:dist` and `install-local-app.mjs` bullets, same sub-bullet style as the install bullet.

## Chưa kiểm chứng
- I did not run `npm run verify:switches` (no packaged app launch in this task; hard rules). The "about 15 s" is from the T-098 report, not measured by me.
- The brief says "no marker/port/pipe effect"; the doc says "no marker file, no connection to the debug port (nor a `DevTools listening` line), no byte on the debug pipe", which matches code. The existing-file case also fails on content change beyond truncation (`cases.mjs:55-59`); not spelled out in the doc ("Any other change fails" covers it).

## Còn lại
- project-manager: record T-101 and the release-checklist mention; changelog/roadmap rows are not mine.
- Optional: README/other docs mention nothing about `verify:switches`; no further doc needed.

## Open questions
- Q1: Should the other `verify:dist` mentions (`SYSTEM_ARCHITECTURE.md:24` diagram edge, `ARCHITECTURE_DECISIONS.md:122` ADR-007 line) also name `verify:switches`? Khuyến nghị: no for now; the Guidelines are the single checklist and the ADR line points there. Add one clause to the ADR-007 line if the owner wants S-02 traceable from the ADR. Hệ quả nếu chọn sai: a reader of only the ADR or the diagram may skip the manual step. Độ tin cậy: trung bình.
