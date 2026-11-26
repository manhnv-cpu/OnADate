# docs-manager report: P08 segment-export docs (2026-11-24)

## Summary
- Report: /Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/reports/docs-manager-261124-p08-segment-docs.md
- Mode: update (targeted) · Repo: /Users/nguyenvanmanh/AI-Workspace/src/OnADate
- Docs changed:
  - docs/TECHNICAL_DESIGN.md "Export" (lines 70-102): new status line ("planned in P08, not in `src/`"), sequence diagram rewritten (blocker start, mkdtemp, ExportPlan `{audio, segments[], mux, extraFiles, durationUs}`, audio once, segments, concat mux, link+unlink, cleanup), bullets for one-job/many-processes + aggregated progress, `planSegments` rule, audio once / no-audio video-only, concat mux, mkdtemp `export-tmp/export-XXXXXX` cleanup + cancel, powerSaveBlocker, spike numbers (E4 162,6 s vs 75,5 s, 0,89 GB; E6 7,2 GB at 100 clips, 200 clips stalled). Old "chưa đo (OQ-010)" sentence removed. Inline-graph bullet and per-clip/subtitle/audio filter bullets kept; per-clip graph bullet now says "trong cửa sổ đoạn" and `enable` in segment-local time.
  - docs/ARCHITECTURE_DECISIONS.md:47 (ADR-001 exit criterion 6): measured numbers + conclusion segments.
  - docs/ARCHITECTURE_DECISIONS.md:77-78 (ADR-004): :78 unmeasured wording replaced by decided + numbers + "planned in P08, not in `src/`". :77 also fixed ("ghi ra file" → inline `-filter_complex`, plus segments/audio once/concat `-c copy`): it contradicted the spawn policy and the ADR-002 text fixed in pass 1. Slightly outside the brief's line list, same ADR.
  - requirements/OPEN_QUESTIONS.md:77-81 (OQ-010 block): rewritten as DECIDED 2026-11-24 with design, evidence, consequence, confidence. No "CHƯA XÁC MINH".
- Verified against:
  - `rg -l "compileExport|clipOnFrameGrid|planSegments|runJobSteps|JobStep" src tests` = no file (rc 1); `src/shared/export-compiler/` absent; `src/main/export/` holds only `export-ipc.ts` (empty stub); `rg steps src/main/jobs/job-types.ts` empty. So all wording says "planned in P08".
  - src/main/ffmpeg/ffmpeg-spawn-policy.ts:85-86 (inline graph rule).
  - phase-08-segment-export.md and phase-08-export-pipeline-core.md (design, cleanup, blocker, progress, no-audio), planner-261124-p08-refresh.md Round 2, PROJECT_STATUS.md:119-125 (owner decisions), spike report fullstack-developer-261112-spike-wave2-export.md:69-94 (all numbers; machine M2).
  - `rg -n "chưa đo" docs/ requirements/OPEN_QUESTIONS.md`: only `requirements/OPEN_QUESTIONS.md:35` remains (a different OQ, not OQ-010). `rg -n "TODO|CÒN TREO|CHƯA phát hành|⏳|chờ chốt"` on the 3 edited files = 0 hits. Header "DRAFT v0.1" untouched. Referenced plan/report paths exist (`test -e`).
- Gaps:
  - The design statements come from the approved plan files, not from code (none exists). They must be re-checked against `src/` when P08 merges.
  - Mermaid diagram not rendered/validated (no tool run).
  - No changelog/roadmap rows written (project-manager's).
- Stale found, not fixed (outside writable scope or brief):
  - PROJECT_STATUS.md:47 still has `-/filter_complex <file>` (PM).
  - plan.md:74 still lists segment export as out of MVP; plan.md P08 owned-files row and `test:perf`/`test:e2e` names (plan.md:37,44,45) (planner/PM).
  - phase-10 `addTextOverlays` needs the 4th param `w: SegmentWindow`; phase-12 note (planner round 2, not mine).
  - docs/TECHNICAL_DESIGN.md "Snap…" section and docs/SYSTEM_ARCHITECTURE.md:79 not re-read this pass beyond grep; SYSTEM_ARCHITECTURE `export-tmp/` line is still correct.
- Needs decision: see below.

## Unresolved questions
1. Mark the Export section "implemented" once P08 merges?
   - Khuyến nghị: yes, in the docs pass after P08 merge: replace "lên kế hoạch" with code paths (`src/shared/export-compiler/segment-plan.ts`, `src/main/jobs/run-job-steps.ts`) and drop the status line.
   - Hệ quả nếu chọn sai: left as is, readers think segment export is not built; flipped early, readers rely on code that does not exist.
   - Độ tin cậy: cao.
2. ADR-004 stays Proposed while its text now carries the segment decision (header DRAFT v0.1 kept per brief).
   - Khuyến nghị: owner accepts ADR-004..006 with the refresh so the "Proposed" label and the approved P08 design agree.
   - Hệ quả nếu chọn sai: CLAUDE.md §6 says nothing may depend on a Proposed ADR in code, yet P08 is being coded against it; a reader may think the work is unauthorised.
   - Độ tin cậy: trung bình.
