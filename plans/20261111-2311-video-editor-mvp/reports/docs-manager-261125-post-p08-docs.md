# T-046 follow-up: docs after P08 export · docs-manager

## Summary
- Report: /Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/reports/docs-manager-261125-post-p08-docs.md
- Mode: update · Repo: /Users/nguyenvanmanh/AI-Workspace/src/OnADate
- Docs changed (line numbers as of the end of this run):
  - `docs/ARCHITECTURE_DECISIONS.md:78`: "not in src/" replaced by "implemented in P08" + file paths + tester numbers. Header (`:3` DRAFT v0.1) and Accepted status / Amendment (`:80-86`) untouched.
  - `docs/TECHNICAL_DESIGN.md:51`: `cache:clear` also refused while an export is starting; `clear` never touches `export-tmp`.
  - `docs/TECHNICAL_DESIGN.md:71`: "planned, not in src/" paragraph replaced: what exists, what is still stub (P10 text/subtitles, P11 audio gain, P12 colour/fade/transitions), tester numbers.
  - `docs/TECHNICAL_DESIGN.md:78-92` (mermaid): rasterize step marked P10 (returns `[]`); hidden `.part`; blocker start moved to enqueue; ffprobe `nb_frames` check after each segment.
  - `docs/TECHNICAL_DESIGN.md:95-99`: segment-plan fallback rule, per-piece chain (`-ss` half frame early, `fps ... start_time ... eof_action=pass`, `trim=end_frame`), input caps 64/256 with `too-many-inputs`, fail-closed frame-count check.
  - `docs/TECHNICAL_DESIGN.md:101-105`: concat mux (`concat,mov` whitelist), unique hidden part file + link/unlink publish + rename fallback + failure mapping, `JOB_RUNNING` on second export, startup-sweep-only cleanup, quit dialog.
  - `docs/TECHNICAL_DESIGN.md:108-111`: graph, subtitle and audio bullets rewritten to the real chains; P10/P11/P12 parts marked not implemented.
  - `docs/TECHNICAL_DESIGN.md:142`: `clipOnFrameGrid` now implemented (was "not in src/").
  - `docs/SYSTEM_ARCHITECTURE.md:68`: compiler row now `compileExport(input) -> Result<ExportPlan>` (old signature `{inputs, filterGraph, args}` was wrong).
  - `docs/SYSTEM_ARCHITECTURE.md:79`: `export-tmp/` note (startup sweep only, `cache:clear` untouched).
  - `docs/API_CONTRACT.md` ExportRequest comment on `outputPath` (hidden part, link/rename) and a new behaviour note before `## Changelog` (`:152-156`): `VALIDATION_ERROR` reasons, `EXPORT_OUTPUT_EXISTS` reasons, `segment-frame-count`, `cache:clear`. Signatures and `IPC_CONTRACT_VERSION` not changed; no Changelog row added (contract unchanged).
- Not changed: README (no `README.md` in repo; `PROJECT_README.md` has no export statement per `rg`), roadmap, changelog, src, tests, plans.
- Verified against (read this run): `src/main/export/{export-service,export-publish,export-job-spec,export-tmp-sweep,export-power-blocker,export-quit-guard,export-ipc,export-activity}.ts`, `src/main/jobs/{run-job-steps,job-errors,job-types}.ts`, `src/main/index.ts:43`, `src/main/cache/cache-manager.ts:154`, `src/main/media/media-ipc.ts:17`, `src/main/ffmpeg/ffmpeg-spawn-policy.ts:85-86`, `src/shared/export-compiler/{compile-export,segment-plan,video-clip-chain,audio-chain,frame-grid,export-limits}.ts`, `stages/*`, `src/renderer/features/export/collect-export-rasters.ts`; the two reports named in the brief. Run: `rg -- -safe src/shared/export-compiler src/main/export` rc=1 (no `-safe`).
- Numbers cited (all tester): AC-030 58.0 s (tester run; 58.011 s), 100 clips 62.1 s / ffmpeg RSS 361 MB (brief said 361 MB), AC-036 667.5 s pass. Unmeasured items are labelled as such (200 clips, QuickTime, M1).
- Gaps: no automated link/example run; only the command-free doc text was changed (no examples added). Powersave/quit behaviour taken from code and unit-test names in the reports, not re-run.
- Stale found, not fixed:
  - `src/main/export/export-activity.ts:1` comment still says "cache:clear empties export-tmp" (src, out of scope; dev proposed replacement text in fix round 3).
  - `docs/API_CONTRACT.md:122` table row for `JOB_RUNNING` does not mention exports; covered only by the new note at `:152-156`.
  - `docs/API_CONTRACT.md:75` `cache:clear` row unchanged (note added instead).
  - Test title `test_cache_clear_proxies_scope_keeps_thumbs_and_all_scope_removes_everything` no longer true for export-tmp (tester Q3; not a doc).
  - Part files left by a crash stay in the user's folder and are not swept: now stated in TECHNICAL_DESIGN:104.
- Gaps for project-manager (changelog/roadmap not touched by me): row for T-046 P08 export delivered (segment export, startup sweep, `cache:clear` behaviour change: "clear all" no longer frees leftover export-tmp until next launch).

## Needs decision
1. Add a row to `docs/API_CONTRACT.md` Changelog for the 2026-11-25 behaviour note?
   - Khuyến nghị: no; the table records version/signature changes and none changed. The note carries the behaviour.
   - Hệ quả nếu chọn sai: a reader scanning only the Changelog misses the `cache:clear` and `segment-frame-count` behaviour; cheap to add a row later.
   - Độ tin cậy: medium.
2. `TECHNICAL_DESIGN.md:71` quotes AC-030 as 58,0 s and AC-036 as 667,5 s (tester) although the dev's first run said 58.05 s / 669.49 s. Keep tester numbers as the source?
   - Khuyến nghị: yes, the brief said cite tester-verified numbers only.
   - Hệ quả nếu chọn sai: a 0.5 s or 2 s discrepancy against the dev report; no functional effect.
   - Độ tin cậy: high.
3. The note in `API_CONTRACT.md:152-156` lists `VALIDATION_ERROR` reasons from `export-service.ts` and `compile-export.ts` only; `ExportRequest` schema-level validation (IPC router) may add reasons I did not read.
   - Khuyến nghị: planner/tester to confirm the list once against `src/shared/ipc-contract.ts` and the router before P09 reuses it.
   - Hệ quả nếu chọn sai: the list is incomplete, not wrong; a UI author may miss one reason code.
   - Độ tin cậy: medium.
