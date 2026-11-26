# docs-manager T-052: MEDIA_NOT_FOUND reasons in API_CONTRACT (2026-11-26)

## Summary
- Report: /Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/reports/docs-manager-261126-t052-media-not-found.md
- Mode: update · Repo: /Users/nguyenvanmanh/AI-Workspace/src/OnADate
- Docs changed: `docs/API_CONTRACT.md` Error-codes row :117 (MEDIA_NOT_FOUND part only; MEDIA_PROBE_FAILED/MEDIA_UNSUPPORTED text untouched). 165 lines, unchanged count. No signature, `IPC_CONTRACT_VERSION` or Changelog change.
- Verified against: rg of `MEDIA_NOT_FOUND` in src/tests/docs; read `src/main/media/probe.ts`, `media-import-service.ts`, `relink-service.ts`, `derived-service.ts`, `src/main/export/export-service.ts`, `src/main/ffmpeg/ffmpeg-spawn-policy.ts`.
- Gaps: none.
- Stale found, not fixed: row :59 (`media:relinkCheck`) and :56 do not list reasons (fine, no claim made). Note at :148 says `MEDIA_NOT_FOUND` has `details.reason='no-such-file'` for relinkCheck; true for path/stat/fingerprint cases, but `permission-denied` can also arrive when bytes match and ffprobe reports Permission denied (`relink-service.ts:70-71`, `probe.ts:48`). Left as is (outside the row).
- Needs decision: see Questions.

## Every place MEDIA_NOT_FOUND is returned in src (src/shared only lists the code, ipc-error-codes.ts:8)
| reason | file:line | channel | export? |
|---|---|---|---|
| `no-such-file` | `src/main/media/media-import-service.ts:22` (helper `notFound`; used :29 not granted or cache file, :31 not a regular file, :39 fingerprint failure after probe, :58 fallback) | `media:import` (per file in `failed[]`) | no |
| `no-such-file` | `src/main/media/relink-service.ts:50` (helper; used :59 not granted/cache, :61 not a file, :67 fingerprint failure) | `media:relinkCheck` | no |
| `no-such-file` | `src/main/media/probe.ts:20` (path not absolute, `assertAbsoluteInputPath`) | via `probeFile`: import, relinkCheck, ensureDerived (skipped, only logged, `derived-service.ts:62`), relinkSearch (candidate skipped, `relink-service.ts:133-136`) | no |
| `no-such-file` / `permission-denied` | `src/main/media/probe.ts:48` (ffprobe exit, reason from `ffmpeg-spawn-policy.ts:9-10,41-42`) | `media:import`; `media:relinkCheck` only when bytes match (`relink-service.ts:70-71`) | no |
| `not-granted` | `src/main/export/export-service.ts:52` | `export:start` | yes |
| `unreadable` (`EACCES`) / `missing` (any other access error) | `src/main/export/export-service.ts:56` | `export:start` | yes |

Renderer-only (not returned by main): `src/renderer/features/relink/relink-flow.ts:98` falls back to code `MEDIA_NOT_FOUND` with no reason when no failure is available.

## Edit
Row :117 now lists the reasons above with citations, marks the three export-only ones, and says `no-such-file` covers missing, not granted, cache folder, non-regular file, fingerprint failure, relative path and ffprobe "No such file". Replaces the old text that said only `no-such-file`.

## Not run
No tests or doc build. Edit via Edit tool; row re-checked with rg.

## Questions
1. Fix the note at :148 so it also mentions `permission-denied` for relinkCheck?
   - Khuyến nghị: yes, small follow-up; it is now contradicted by the row (row is correct per `probe.ts:48`, `relink-service.ts:70-71`).
   - Hệ quả nếu chọn sai: a reader of the note alone assumes only `no-such-file` from relinkCheck.
   - Độ tin cậy: cao.
2. Is `permission-denied` reachable in practice, given path guard grants read first?
   - Khuyến nghị: keep documented; code returns it (`probe.ts:48`) whenever ffprobe stderr matches "Permission denied". I did not run ffprobe on an unreadable file.
   - Hệ quả nếu chọn sai: at worst the doc lists a rare reason; no consumer breaks.
   - Độ tin cậy: trung bình.
