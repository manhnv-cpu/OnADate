# docs-manager · ADR-005 Accepted 2026-11-27 · docs follow-ups

Mode: update · Repo: /Users/nguyenvanmanh/AI-Workspace/src/OnADate · Docs only. No git, no rm, no edits to src/tests/plans/PROJECT_STATUS/plan.md.
Read first: `.claude/workflows/documentation-drift-status-flag-checklist.md`. Literal scan (`TODO`, `CÒN TREO`, `CHƯA phát hành`, `⏳`, `chờ chốt`) over the 5 edited files: 0 hits. ADR-005 history rephrased, old status literal not kept anywhere (`rg -n "Proposed" docs/ARCHITECTURE_DECISIONS.md` hits only :10 template and :106 ADR-006).

## Docs changed
- `docs/ARCHITECTURE_DECISIONS.md`
  - :5 summary: ADR-005 Accepted 2026-11-27 (Amendment 2026-11-27, code lands in P10, not in `src/`); ADR-006 stays Proposed.
  - :97-103 ADR-005 block replaced with the planner's text. Status `Accepted 2026-11-27, chủ sản phẩm duyệt (Amendment 2026-11-27: cách đốt chữ theo đoạn)`. Two additions from the owner decisions: Q8 (`too-many-inputs` accepted, re-measure in P14) in Consequences, Q7 (fixed x 0,5 / y 0,9 / center, no per-cue position) at the end of Consequences.
- `docs/TECHNICAL_DESIGN.md`
  - :65 appended capture ownership rule (own bitmaps via `captureOverlayBitmapsAt`, closed in `finally`, `PREVIEW_OVERLAY_LOST`), labelled "kế hoạch P10, chưa có trong code" and noting what the code does now (`frame-renderer.ts` holds bitmaps across `ensure`).
  - :109 old ffconcat-of-images paragraph replaced by a3 mechanics (image2 `-loop 1` per visible span, `concat` + `color=black@0` gaps, `overlay=x:y`), marked "chưa cài"; states why ffconcat and `overlay enable=` are not used.
  - :194 font row: was "OFL, chưa chọn", now the 6 TTF decision (file lands P10). Not in the brief; a direct consequence of OQ-007.
- `docs/API_CONTRACT.md`
  - New section "v4 — kế hoạch P10 (hợp đồng hiện tại trong code là v3)" before `## Changelog` (:161). Contains `dialog:openSubtitle {Empty -> PathResult}`, `raster-*` reasons replacing `rasters-unsupported`, `srt-too-large`, `SRT_ENCODING_UNSUPPORTED` semantics. Changelog row 2026-11-27 labelled "4 (kế hoạch P10, chưa có trong code; code hiện là v3)". v3 tables and :12 `IPC_CONTRACT_VERSION = 3` untouched.
- `requirements/OPEN_QUESTIONS.md`
  - OQ-007 (:18, :63-64) and OQ-012 (:23, :89-90) set to `DECIDED 2026-11-27` with the decision; the old recommendation lines kept as "Khuyến nghị (lúc hỏi)". OQ-012 now names `SRT_ENCODING_UNSUPPORTED` instead of the `SRT_PARSE_ERROR` of the original text.
- `requirements/FRD.md`
  - Blockquote note after the FR-018 row (:50): fixed subtitle position (Q7), SRT encodings (OQ-012), `too-many-inputs` (Q8), marked P10 / not in code. FR-015 wording left as is.

## Verified against (read this run)
- `src/shared/ipc-contract.ts:10,15,16,37` (version 3, `Empty`, `PathResult`, `dialog:openProject` pattern)
- `src/shared/ipc-error-codes.ts:14` (`SRT_ENCODING_UNSUPPORTED` exists)
- `src/main/export/export-service.ts:72-75` (`rasters-unsupported` still the live behaviour)
- `src/shared/export-compiler/stages/overlay-stage.ts:7-9` (stub returns `baseLabel`)
- `src/renderer/preview-engine/frame-renderer.ts:99-106` (overlays held across `ensure`)
- `src/renderer/assets` absent (fonts not present); `src/shared/srt` absent
- Planner report sections ADR-005 / Q1-Q8; `phase-10-...md:16,36,90` for the raster reason names, `srt-too-large`, 10 MiB.

## Evidence
- `rg -n "ADR-005" docs/ARCHITECTURE_DECISIONS.md` -> :5, :61, :97
- `rg -n "v4|dialog:openSubtitle|srt-too-large|raster-" docs/API_CONTRACT.md` -> :161-170 section, last changelog row
- `rg -n "OQ-012|OQ-007" requirements/OPEN_QUESTIONS.md` -> :18, :23, :62-64, :88-90

## Gaps
- Reason names `raster-unknown-ref|duplicate|missing|not-png|size-mismatch|too-large` come from the phase-10 plan (:36), not from code (code does not exist). They are marked planned. The planner report's D4 lists checks but not names; the phase file is the only source.
- The "cue raster with burn-off refused" case (`phase-10:56`) has no separate reason name; I did not invent one.
- Changelog/roadmap rows: none written (project-manager owns them).

## Stale found, not fixed
- `plans/.../phase-10-text-subtitles-shared-rasterizer.md:16` still says "OQ-012 OPEN" (plans/ is out of my scope; editing phase files needs plan re-attest per checklist; none exists). PM/planner to refresh.
- `requirements/BRD.md:95` A-007 ("SRT nhập vào là UTF-8", risk "cần dò encoding (OQ-012)") and `FRD.md:45` FR-015 "(UTF-8)" now understate OQ-012; left alone as requirement text, covered by the FRD note.
- `docs/SYSTEM_ARCHITECTURE.md:100` "font OFL (OQ-007)" still correct but does not name the fonts; no change needed.
- `docs/ARCHITECTURE_DECISIONS.md:3` header says "DRAFT v0.1 — 2026-11-11"; untouched.
- `plan.md:40-41` bare golden/e2e commands (planner report mismatch 9): PM's file, not touched.

## Unresolved questions
1. Should FR-015 and BRD A-007 text be reworded (UTF-8 only -> UTF-8 + UTF-16 BOM) by the business-analyst rather than carried by a note?
   - Khuyến nghị: yes, a one-line BA edit of FR-015/A-007 at P10 merge; the note is a stopgap.
   - Hệ quả nếu chọn sai: FRD table and note disagree, a test author reading only FR-015 omits UTF-16 cases.
   - Độ tin cậy: trung bình.
2. Should the v4 section in `API_CONTRACT.md` be folded into the tables at P10 merge, with `raster-*` names confirmed from code?
   - Khuyến nghị: yes, docs-manager at P10 merge, after `export-raster-check.ts` exists; names may change in implementation.
   - Hệ quả nếu chọn sai: the contract keeps documenting planned names that code may not use.
   - Độ tin cậy: cao.
