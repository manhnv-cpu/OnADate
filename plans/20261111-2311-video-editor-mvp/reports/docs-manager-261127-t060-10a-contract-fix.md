## Summary
- Report: /Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/reports/docs-manager-261127-t060-10a-contract-fix.md
- Mode: update · Repo: /Users/nguyenvanmanh/AI-Workspace/src/OnADate
- Docs changed: docs/API_CONTRACT.md (only file)
  - M2 heading: now "v4 — P10a đã có trong code (2026-11-27); các mục chưa hợp nhất vào bảng".
  - M2 note: states `IPC_CONTRACT_VERSION` at `src/shared/ipc-contract.ts:10` is 4; new subtitle reasons will be listed at P10 merge. Old "still v3" wording removed, not quoted.
  - M2 P08 note (line 155): `rasters-unsupported` replaced by `raster-unknown-ref`, `raster-duplicate`, `raster-missing`, `raster-not-png`, `raster-size-mismatch`, `raster-too-large`. Refreshed the line refs in that sentence to current code: preset-aspect :76, project-invalid :77, checkRasters :79, not-granted :84, extension :85, not-writable :89.
  - L3: `raster-too-large` now covers a raster whose width/height exceeds the preset frame, in both the P08 note and the v4 table row.
  - v4 table: title cell "v4, P10a"; row label "`export:start`: các lý do `raster-*`"; changelog row 2026-11-27 text reworded (version cell `4` unchanged).
  - Untouched: line 12 `IPC_CONTRACT_VERSION = 4`, `dialog:openSubtitle` row (:34, :168), changelog version cell. New srt/subtitle reasons not added (owner deferral).
- Verified against: src/main/export/export-raster-check.ts:15-54 (reason strings, :51 preset check, caps), src/main/export/export-service.ts:76-89 (call order, line refs), src/shared/ipc-contract.ts:10 (= 4), review report findings M2/L3.
- Verification run:
  - `rg -n "rasters-unsupported|still v3|vẫn là v3|còn v3" docs/API_CONTRACT.md` returned nothing (rc 1).
  - `npm run test:unit -- tests/unit/shared/ipc-contract.test.ts`: 14/14 passed, rc 0.
- Gaps: srt-too-many-cues and `subtitle:*` / `not-a-file` reasons are not in the docs (deferred to the P10 merge by the owner). Changelog rows for project-manager: none added by me.
- Stale found, not fixed:
  - Other file:line refs in the P08 note outside the rewritten sentence (`compile-export.ts:23/25/31/44/48`, `export-service.ts:41,52,56,90,91,94,104,128,129,136`, etc.) were not re-checked; the `export-service.ts` ones likely shifted by about 4 lines after 10a.
  - Row :169 says `raster-not-png` is "sai chữ ký PNG"; code also returns it for a bad IHDR (length or type) or a PNG under 33 bytes. Not changed (outside the ask).
- Needs decision: see below.

## Questions
1. Should I re-verify and refresh all remaining `export-service.ts` / `compile-export.ts` line refs in the P08 note, and widen the `raster-not-png` description to include a bad IHDR?
   - Khuyến nghị: yes, do it in the P10 merge pass together with the new reasons, in one surgical update.
   - Hệ quả nếu chọn sai: if skipped, developers following the stale line numbers land on the wrong lines. If done now, it risks a second edit when P10 merges.
   - Độ tin cậy: cao (the shift is confirmed for :76-:89; the rest is not measured).
