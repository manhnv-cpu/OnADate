# docs-manager T-051: API_CONTRACT export error reasons (2026-11-26)

## Summary
- Report: /Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/reports/docs-manager-261126-t051-api-contract-reasons.md
- Mode: update · Repo: /Users/nguyenvanmanh/AI-Workspace/src/OnADate
- Docs changed: `docs/API_CONTRACT.md` only (165 lines, was 163). Signatures and `IPC_CONTRACT_VERSION` untouched; no Changelog row.
- Verified against: see table below; all paths under `src/`.
- Gaps: none for the three requested reason families.
- Stale found, not fixed: see below.
- Needs decision: none blocking (see Questions).

## Reason inventory (code, file:line)
VALIDATION_ERROR, export-only (`export:start`):
| reason | source |
|---|---|
| `preset-aspect` | `src/main/export/export-service.ts:72`; again `src/shared/export-compiler/compile-export.ts:23` |
| `project-invalid` | `export-service.ts:73` |
| `rasters-unsupported` | `export-service.ts:75` |
| `not-granted` | `export-service.ts:79` |
| `extension` | `export-service.ts:80` |
| `not-writable` | `export-service.ts:84` |
| `empty-timeline` | `compile-export.ts:25` |
| `asset-path-missing` | `compile-export.ts:31` |
| `too-many-inputs` | `compile-export.ts:44`, limits 64/256 at `export-limits.ts:4-5` |
| `clip-too-short` | `src/shared/export-compiler/frame-grid.ts:20` (called from `compile-export.ts:32`) |
| `label-not-allowed`, `filter-not-allowed`, `option-not-allowed`, `value-not-allowed` | `src/shared/export-compiler/validate-filter-script.ts:70,71,76,80,83,84` (type at :9); called `compile-export.ts:48` |

VALIDATION_ERROR, not export-only (not in the export list): schema failure `details.errors`, no reason (`src/main/ipc/ipc-dispatch.ts:13`); untrusted sender (`src/main/ipc/ipc-router.ts:28`). Added one sentence to the note about the schema case.

EXPORT_OUTPUT_EXISTS: `exists`, `is-input` at `export-service.ts:90,91,104` (start) and `src/main/export/export-publish.ts:69,76,78` (publish, delivered via `job:failed`; `job-finalize.ts:21`). `dialog:saveExport` also returns it (`src/main/dialog/dialog-ipc.ts:44`).

FFMPEG_EXIT_NONZERO: `segment-frame-count` (`src/main/jobs/job-errors.ts:51`); otherwise the classified reason (`job-errors.ts:67`) from the fixed set in `src/main/ffmpeg/ffmpeg-spawn-policy.ts:6-14`.

JOB_RUNNING: `export-service.ts:136` (second export, `starting` flag at :41); `cache-manager.ts:172` with `export-activity.ts:13-14` wired in `src/main/media/media-ipc.ts:17,23`. Cache clear touches only proxies/thumbs/waveforms (`cache-manager.ts:47,161`); export-tmp swept at startup (`src/main/index.ts:43`).

## Edits to docs/API_CONTRACT.md
- Row `cache:clear` (:75): `JOB_RUNNING` explained (job or export busy, including starting; never touches `export-tmp`).
- Row `JOB_RUNNING` (:122): added export busy for `cache:clear` and second `export:start`.
- Behaviour note P08 (:152-158): rewrote bullet 1 as a complete, ordered reason list with citations and "export-only" marker; split out `MEDIA_NOT_FOUND` / `DISK_FULL` / `INTERNAL` and `JOB_RUNNING` bullets; extended `EXPORT_OUTPUT_EXISTS` bullet (publish-time source); extended the `FFMPEG_EXIT_NONZERO` bullet (full reason set); rewrote the `cache:clear` bullet with sources.
- Beyond the brief, same objective: added `JOB_RUNNING` to the `export:start` row's error column (:71), because the note and code (`export-service.ts:136`) return it and the row omitted it. Revert if the PM wants the table frozen.

## Stale found, not fixed
- Error codes row `MEDIA_NOT_FOUND` (:117) says reason `no-such-file`; export returns `not-granted`/`unreadable`/`missing` (`export-service.ts:52,56`). Now stated in the P08 note, row left as is.
- `docs/TECHNICAL_DESIGN.md:71` cites `export-service.ts:75` for `rasters-unsupported`: still correct at this read.
- The `app:beforeQuit` and other rows: not re-checked (out of scope).
- Reason strings in `DISK_FULL`/`INTERNAL` from `export-publish.ts:90-92` (publish failure via `job:failed`) are not described in the doc; no `reason` field, so no contract impact.

## Not run
No tests or doc build run. Edits applied via a scripted exact-string replacement that asserted a single match per row; line numbers re-read after edit with `rg`.

## Questions
1. Keep the `JOB_RUNNING` addition in the `export:start` row (:71)?
   - Khuyến nghị: keep; it matches `export-service.ts:136` and the note.
   - Hệ quả nếu chọn sai: if removed, the table under-reports an error a renderer must handle (second export click).
   - Độ tin cậy: cao.
2. Should the `MEDIA_NOT_FOUND` row (:117) be generalised to list the export reasons?
   - Khuyến nghị: yes in a follow-up task; kept out here to stay on the three requested families.
   - Hệ quả nếu chọn sai: a reader of the Error codes table alone assumes `no-such-file` for export failures.
   - Độ tin cậy: trung bình.
3. `validateFilterScript` reasons are defence-in-depth: I did not verify whether a valid `ProjectV1` can reach them (the compiler never writes a non-matching graph per `validate-filter-script.ts:1-3` comment). They are documented as possible reasons, not as expected ones.
   - Khuyến nghị: keep listed; they are returned by code paths wired at `compile-export.ts:48`.
   - Hệ quả nếu chọn sai: if dropped, a renderer that switches on `reason` would meet an undocumented value.
   - Độ tin cậy: cao.
