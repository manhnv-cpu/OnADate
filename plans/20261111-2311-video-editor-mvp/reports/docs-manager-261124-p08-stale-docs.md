# docs-manager report: P08 stale docs (2026-11-24)

## Summary
- Report: /Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/reports/docs-manager-261124-p08-stale-docs.md
- Mode: update (targeted) · Repo: /Users/nguyenvanmanh/AI-Workspace/src/OnADate
- Docs changed:
  - docs/ARCHITECTURE_DECISIONS.md:57 (ADR-002): graph is inline `-filter_complex <chuỗi>`; policy rejects `-/` and `*_script` options (cites ffmpeg-spawn-policy.ts:85-86).
  - docs/TECHNICAL_DESIGN.md:81 (sequence diagram): only the subtitle ffconcat goes to export-tmp/; filterGraph inline. Added one bullet (line 92) stating the inline rule with the same citation.
  - docs/TECHNICAL_DESIGN.md:123 (1 µs decision): P08 rounds to frames via `clipOnFrameGrid`; now in phase-08-export-pipeline-core.md (Lưới khung); `compileExport`/`clipOnFrameGrid` not yet in `src/`.
  - docs/API_CONTRACT.md:104: `app:beforeQuit` marked unused (native dialog in main, D1); name, payload and contract version unchanged.
  - requirements/OPEN_QUESTIONS.md:21: OQ-010 status `DECIDED 2026-11-24`, answer = segment export, concat demuxer `-c copy`, E4 162,6 s > 150 s, E6 100 clips 7,2 GB.
  - docs/DEVELOPMENT_GUIDELINES.md:24 (new bullet): `test:integration`/`test:e2e`/`test:perf` run under `scripts/build-tools/run-awake.mjs` (`caffeinate -i` on macOS, unchanged elsewhere); real commands are `<name>:run`.
- Verified against: src/main/ffmpeg/ffmpeg-spawn-policy.ts:80-90; src/shared/ipc-contract.ts:76,98; package.json:19-33; scripts/build-tools/run-awake.mjs:1-20; phase-08-export-pipeline-core.md:17-18,42-45; PROJECT_STATUS.md:119-124,195; `rg compileExport|clipOnFrameGrid src` = 0 files; `rg -n -- "-/filter_complex" docs/` = 0 hits after edit.
- Gaps:
  - D1 native dialog is not in code yet (`app:beforeQuit` still declared in ipc-contract.ts:76,98, no emitter/listener in src). The doc states the owner decision, not shipped behaviour.
  - API_CONTRACT does not describe the native quit dialog itself (no code to cite).
  - Changelog/roadmap rows: none written (project-manager's). No drift-flag literals added (checked against the checklist set).
  - `-q:v` QUALITY_MAP (P08 Q2) and S-03 link/unlink (Q4) not documented: not in the brief.
- Stale found, not fixed (outside the 5 items):
  - docs/TECHNICAL_DESIGN.md:92 "Hiệu năng 50-200 clip chưa đo (OQ-010)": now measured in spike E4/E6.
  - docs/ARCHITECTURE_DECISIONS.md:47 (step 6 benchmark OQ-010) and :78 (ADR-004 "Hiệu năng graph lớn chưa đo (OQ-010)"): same.
  - requirements/OPEN_QUESTIONS.md:77-80 (OQ-010 detail block) still reads as a pre-spike recommendation, with "Độ tin cậy: thấp (CHƯA XÁC MINH)".
  - PROJECT_STATUS.md:47 still has `-/filter_complex <file>` (not writable by me; PM).
  - plan.md rows 19/74/37/44/45 (planner report §4): not mine.
- Needs decision: see below.

## Unresolved questions
1. Rewrite the other "OQ-010 chưa đo" mentions (TECHNICAL_DESIGN:92, ADR:47, ADR:78, OPEN_QUESTIONS:77-80)?
   - Khuyến nghị: yes, in a follow-up docs pass once the segment-export plan is written, so wording matches it.
   - Hệ quả nếu chọn sai: if left, readers see "chưa đo" next to a DECIDED row and may re-run the benchmark.
   - Độ tin cậy: cao.
2. Should API_CONTRACT keep `app:beforeQuit` in the table, or remove it once D1 ships?
   - Khuyến nghị: keep (shape unchanged per brief); remove only with a contract version bump.
   - Hệ quả nếu chọn sai: removing early breaks the `IPC_EVENT_NAMES` parity with docs; keeping forever leaves a dead channel.
   - Độ tin cậy: trung bình.
