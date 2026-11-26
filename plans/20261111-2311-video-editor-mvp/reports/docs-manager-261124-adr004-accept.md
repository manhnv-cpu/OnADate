# docs-manager report: ADR-004 acceptance (2026-11-24)

## Summary
- Report: /Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/reports/docs-manager-261124-adr004-accept.md
- Mode: update (targeted) · Repo: /Users/nguyenvanmanh/AI-Workspace/src/OnADate
- Docs changed:
  - docs/ARCHITECTURE_DECISIONS.md:74 ADR-004 Status -> "Accepted 2026-11-24 (owner)".
  - docs/ARCHITECTURE_DECISIONS.md:80-85 new "Amendment 2026-11-24" bullet block after "Related requirements" (5 points as briefed).
  - docs/ARCHITECTURE_DECISIONS.md:5 status list: ADR-004 Accepted 2026-11-24; ADR-005, ADR-006 stay Proposed.
- Verified against: src/main/ffmpeg/ffmpeg-spawn-policy.ts:80-84 (`validateFfmpegArgs` rejects `-/` and `-filter_complex_script|-filter_script`); phase-08-segment-export.md (25 s target, [20,30] s, frame-index boundaries, forbidden zones for overlay/subtitle/transition/fade, concat list with relative names, no `-safe 0`, `concat,mov` whitelist); spike report fullstack-developer-261112-spike-wave2-export.md:72,87,92 (0,89 GB segment, 7,16 GB at 100 clips, 200 clips stalled).
- Untouched: ADR-005, ADR-006, "DRAFT v0.1" header (line 3), all other files.

## Verification output
```
rg -n "ADR-004" docs/ARCHITECTURE_DECISIONS.md
5:ADR-001 **Accepted** ngày 2026-11-13 ... ADR-004 **Accepted** ngày 2026-11-24 (chủ sản phẩm duyệt, kèm Amendment 2026-11-24). ADR-005, ADR-006 vẫn **Proposed**: ...
29:  1. Xem lại ADR-004/005 trước P07/P08. ...
47:  6. Benchmark filter graph ... Kết luận: export theo đoạn (ADR-004), chủ sản phẩm duyệt 2026-11-24.
48:  - Không đạt 1-2: xét engine native cho preview hoặc C. Không đạt 3: xem lại ADR-004/5 ...
73:### ADR-004: Preview bằng proxy CFR + `<video>` Chromium + WebGL; export bằng `filter_complex` sinh từ hàm TS thuần
```
(lines 29, 48 abbreviated; they are unchanged cross-references.) `rg -n "Status:\*\*"` shows line 74 Accepted, lines 88 and 96 (ADR-005/006) Proposed.

## Gaps
- The Amendment's design (segments, concat) is from the approved plan files; `src/` has no export segment code yet (rg earlier pass: none). Re-check when P08 merges.
- ADR-004 line 78 still says "Thiết kế đoạn được lên kế hoạch trong P08, chưa có trong `src/`": correct today, update after P08 merge.
- Amendment cites 100-clip 7,2 GB as "graph đơn" (spike table: 7,16 GB, rounded as elsewhere in the doc).

## Stale found, not fixed
- Line 3 owner/status header still says "DRAFT v0.1 — 2026-11-11" (kept per brief).
- Earlier-reported items (PROJECT_STATUS.md:47, plan.md:74 and others) still outside my scope.

## Unresolved questions
1. Should the header "DRAFT v0.1" be dropped now that ADR-001..004 are Accepted?
   - Khuyến nghị: change to "v0.2" or similar once ADR-005/006 are decided, not before.
   - Hệ quả nếu chọn sai: dropped early, readers may treat Proposed ADR-005/006 as settled; kept too long, the file looks unreviewed.
   - Độ tin cậy: trung bình.
