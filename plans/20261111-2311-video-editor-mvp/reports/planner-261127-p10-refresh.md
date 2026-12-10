# P10 refresh · planner · 2026-11-27

Plan: `/Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/`. Mode: direct (no SU). No code, docs, plan.md, git touched.

## Changed
- `phase-10-text-subtitles-shared-rasterizer.md` rewritten in place (15 285 B, under 15 360). No `plan-attestations` dir exists (checked WS and repo), so nothing to re-attest. Status-flag literal scan of the phase file: 0 hits.

## What the code says (read 2026-11-27)
- `addTextOverlays(_g, baseLabel, _i, _w: SegmentWindow): string` is a stub returning `baseLabel` (`src/shared/export-compiler/stages/overlay-stage.ts:7`), called once per window after layers (`video-clip-chain.ts:73`). Signature matches the old plan.
- `overlayBitmapsAt(p, idx, tUs, frame): Promise<OverlayBitmap[]>`, `OverlayBitmap {bitmap,x,y,width,height}` (`overlay-pass.ts:11-22`). Signature matches.
- `collectExportRasters(project, presetId, burnSubtitles): Promise<ExportRequest['rasters']>` returns `[]` (`collect-export-rasters.ts:6`). The IPC field is `{refId, png, width, height}`, no x/y (`ipc-contract.ts:31`).
- `ItemRef = {kind: 'clip'|'textOverlay'|'subtitleCue'; id}` (`timeline-items.ts:7-11`). Timeline move/trim already handle text and cues, so P10 adds no drag code.
- `planSegments` forbids a cut strictly inside a text overlay or cue (`segment-plan.ts:30-31`). Touching cues still allow a cut on their shared edge (`:47-56`).
- `TimelineIndex` already has `textLane` and `subtitleLane`, hidden tracks filtered (`timeline-index.ts:122-123`). `activeItemsAt` returns one cue, the latest-starting one (`:135`). It compares µs (`laneAt` `start <= t`), not frames.
- Fonts: the default subtitle style already names `fontId: 'be-vietnam-pro'` (`src/renderer/features/project/create-new-project.ts:12`, `tests/support/project-builder.ts:21`).

## Mismatches: old phase text vs code
1. `overlay=enable='between(t,a,b)'` cannot pass `validateFilterScript`. The `overlay` schema allows only `x`, `y` and `format=auto` (`filter-option-schema.ts:21`). Values must be a number, a size or an enum (`validate-filter-script.ts:61-65`). A quoted expression fails closed.
2. A subtitle ffconcat of PNGs cannot open. A `concat` input gets `-format_whitelist concat,mov` (`src/main/export/export-job-spec.ts:19`), and the nested PNG needs `image2`. `ALLOWED_FORMAT_WHITELISTS` has no `concat,image2` (`src/main/ffmpeg/ffmpeg-spawn-policy.ts:30`). The old plan flagged this as Q-R3-1, but it was never resolved.
3. `rasterizeText(): Promise<OverlayBitmap>` and `rasterToPng(..., fullFrame)` were replaced. The rasterizer now returns a canvas; x/y come from a shared `overlayOriginPx` (the IPC has no x/y).
4. `isAllowedPath` does not exist. The real API is `resolveAllowed(path, mode)` (`src/main/security/path-guard.ts:128,171`).
5. No dialog can pick a `.srt` file. Only `openMedia`, `openProject`, `saveProject`, `saveExport('mp4'|'srt')` and `pickFolder` exist (`ipc-contract.ts:36-41`). Import needs a new channel, contract v4.
6. `export-service.ts:74-75` refuses every raster (`rasters-unsupported`, audit S-03). The old plan did not own this file.
7. `assets/fonts/` at the repo root does not exist and is outside the Vite renderer root (`electron.vite.config.ts:34`). Fonts move to `src/renderer/assets/fonts/`.
8. Capture holds overlay bitmaps across `ensure` (`frame-renderer.ts:103-104`) and the compositor silently skips closed ones (`gl-compositor.ts:136`). The old plan had no task for this.
9. Commands: golden and e2e run Electron, so they must go through `with-out-lock` (`package.json` `e2e:locked`; golden via `node scripts/build-tools/with-out-lock.mjs -- npm run test:golden`). `plan.md:40-41` still shows bare commands.
10. `activeItemsAt` is µs-based, so preview and export disagree by one frame at off-grid SRT cue edges (export rounds with `usToFrame`). A shared frame-based `overlaySpansIn` replaces it for text.

## Decisions taken (owner approves via ADR-005 / Q1-Q3)
- **D1: burn-in mechanics.** (A) One PNG per item. Per window, each visible span is one `image2` input with `-loop 1 -framerate fps -t dur`. Timing comes from `concat` with `color=black@0` gaps, then `overlay=x:y`. (B) ffconcat per window: needs a `concat,image2` whitelist, a spawn-policy change and a security review. (C) `enable=between`: needs an expression value kind in S-01. **A recommended.** It changes no schema, whitelist or FFmpeg build, and it does not touch `filter-option-schema.ts`, which P12 edits in parallel. Cost: PNG decoded every frame (measured in step 8), and inputs count toward the 64-per-segment cap.
- **D2: capture overlay hold.** (A) Capture gets its own bitmaps (`captureOverlayBitmapsAt`), closes them in `finally`, and throws `PREVIEW_OVERLAY_LOST` on a closed bitmap. (B) A refcount/lease in the shared cache. **A recommended:** capture is rare, runs at preset size (a cache miss anyway), and the change stays local.
- **D3: visibility.** Frame-based `overlaySpansIn` is used by both sides. Stored times stay exact µs (AC-018).
- **D4: S-03 closure.** `checkRasters` checks: `refId` ∈ `requiredRasterIds`; no duplicates; none missing; PNG signature + IHDR equal the declared size; at most the preset size; ≤ 8 MiB per image (1920×1080×4 = 8.29 MB raw fits); ≤ 256 MiB total; writes sequential.
- **D5: cue placement.** `SUBTITLE_POSITION {x: 0.5, y: 0.9, anchor: 'center'}`; style = `track.subtitleStyle` (Q7).

## ADR-005: proposed text (for the owner to Accept; docs-manager writes it after approval)
Replace the ADR-005 block in `docs/ARCHITECTURE_DECISIONS.md:97-103` with the text below, and change `:5` to list ADR-005 as Accepted on the approval date.

> ### ADR-005: Một text rasterizer dùng chung cho preview và export
> - **Status:** Accepted <ngày>, chủ sản phẩm duyệt (Amendment 2026-11-27: cách đốt chữ theo đoạn)
> - **Context:** Chữ lệch vị trí/font giữa preview và export là nguồn sai khác chính (R-001). `drawtext` cần libfreetype + libharfbuzz, `subtitles` cần libass [RS Q4]. Export chạy theo đoạn (ADR-004 Amendment 2026-11-24). Khung tạm dừng/chụp đọc từ media gốc (Amendment 2026-11-26). Filter graph chỉ nhận số, kích thước hoặc enum (S-01, `src/shared/export-compiler/filter-option-schema.ts`). Input concat chỉ có whitelist `concat,mov`.
> - **Options considered:** (a) canvas trong renderer vẽ chữ → texture (preview) và PNG (export), với 3 cách đặt PNG vào thời gian: (a1) 1 chuỗi ảnh ffconcat mỗi đoạn (cần whitelist `concat,image2`); (a2) `overlay enable=between(t,…)` (cần kiểu giá trị biểu thức trong schema S-01); (a3) mỗi khoảng hiện của một item là 1 input `image2` `-loop 1`, đặt thời gian bằng `concat` với khoảng `color=black@0`. (b) `drawtext`. (c) `subtitles`/libass.
> - **Decision:** (a) với (a3). Font đóng gói: Be Vietnam Pro, Noto Sans, Noto Serif (OFL-1.1, Regular + Bold, ghim sha256), không dùng font hệ thống. Toạ độ chuẩn hoá 0..1 theo khung project. PNG cắt sát chữ, vẽ lại ở kích thước preset; gốc toạ độ (số chẵn) do một hàm dùng chung tính. Item hiện ở khung k khi `usToFrame(start) ≤ k < usToFrame(end)`; preview và export dùng cùng một hàm. Cue chồng nhau: hiện cue bắt đầu muộn nhất. Khung tạm dừng/chụp: chữ vẽ trên khung gốc. Khung chụp dùng bitmap riêng ở kích thước preset, đóng sau khi vẽ; nếu bitmap đã đóng thì báo lỗi `PREVIEW_OVERLAY_LOST`, không bỏ lớp im lặng.
> - **Consequences / trade-offs:** WYSIWYG chữ gần như tuyệt đối. Build FFmpeg, whitelist và schema filter không đổi. Renderer phải sống tới khi `export:start` trả `jobId`, vì mọi PNG đi trong request; sau đó export không cần renderer vẽ thêm. Main kiểm PNG: id thuộc danh sách cần vẽ, không trùng, không thiếu, chữ ký + IHDR khớp, ≤ kích thước preset, ≤ 8 MiB/ảnh, ≤ 256 MiB tổng; ghi tuần tự. Mỗi khoảng hiện trong một đoạn là 1 input, tính vào trần 64 input video/đoạn: phụ đề rất dày cộng nhiều clip có thể bị từ chối `too-many-inputs`. `-loop 1` giải mã lại PNG mỗi khung (PNG nhỏ, đo ở P10). Emoji/ký tự ngoài font lấy font hệ thống; preview = export trên cùng máy, máy khác có thể khác. Không có hiệu ứng chữ động trong MVP.
> - **Related requirements:** FR-014..FR-018, NFR-004, AC-017..AC-021; ADR-004 Amendments 2026-11-24, 2026-11-26.

Follow-ups after acceptance (docs-manager):
- `docs/TECHNICAL_DESIGN.md:65`: ownership rule. Capture owns its own bitmaps.
- `docs/TECHNICAL_DESIGN.md:109`: describes ffconcat, now wrong.
- `docs/API_CONTRACT.md`: v4 `dialog:openSubtitle`; the new `export:start` reasons replace `rasters-unsupported`; `srt-too-large`.

## Fonts (OQ-007, owner-chosen families Q6 `plan.md:66`)
| id | Family | License | Vietnamese | Files | Size |
|---|---|---|---|---|---|
| `be-vietnam-pro` | Be Vietnam Pro | OFL-1.1 | designed for Vietnamese | Regular, Bold TTF | not measured, estimate ~0.2 MB each |
| `noto-sans` | Noto Sans | OFL-1.1 | Latin Extended Additional | Regular, Bold TTF | not measured, estimate ~0.5-0.6 MB each |
| `noto-serif` | Noto Serif | OFL-1.1 | Latin Extended Additional | Regular, Bold TTF | not measured, estimate ~0.5-0.7 MB each |
- Total estimate ~2.5-3 MB in the app bundle. Measured in step 9 (`SOURCES.md` records bytes + sha256). OQ-014 (installer size) is still open with no cap.
- Coverage is not taken on trust: `test_fonts_cover_every_vietnamese_letter` reads each TTF cmap (U+0102-0103, 0110-0111, 01A0-01A1, 01AF-01B0, 1EA0-1EF9).
- No subsetting: avoids the OFL Reserved-Font-Name question and a new tool (fonttools).
- New assets: 6 TTF + `licenses/fonts/OFL-1.1.txt`. No new npm dependency; the cmap reader and PNG writer are test helpers using `node:zlib`.
- Packaging these licenses with the app is P13's job (no electron-builder config exists yet).

## T-059 (golden artifacts in Playwright `outputDir`)
- Not a blocker for P10 packages A-D. Only T-059 item Q3 should land before P10 step 17: `caseDir` in `tests/golden/golden-harness.ts:48` moves outside `test-results`, plus a `.gitignore` line.
- P10 does not edit the harness (owned by T-059/P09), so there is no file overlap. See Q5.

## plan.md edits for the PM (I did not touch plan.md)
- Row 22, P10 owned paths, add:
  - `src/renderer/preview-engine/frame-renderer.ts`
  - `src/main/export/{export-service,export-raster-check}.ts`
  - `src/shared/text-overlay/**`
  - `src/shared/{ipc-contract,ipc-schemas}.ts`
  - `src/main/dialog/{dialog-ipc,allowed-extensions}.ts`
  - `src/renderer/assets/fonts/**` (replaces `assets/fonts/**`)
  - `licenses/fonts/**`
  - test support: `tests/unit/renderer/preview/{capture-harness.ts,frame-renderer-capture-overlap.test.ts}`, `tests/integration/export/export-harness.ts`, `tests/unit/main/export/export-service-rasters.test.ts`, `tests/unit/shared/ipc-contract.test.ts`
- Row 22 rollback: add "contract v3".
- AC rows `:40-41`: golden command through `with-out-lock`; e2e via `npm run e2e:locked -- tests/e2e/subtitles`.
- Parallel P11/P12: no overlap found. P12 owns `color-adjust-*`, `transition-*` (`phase-12...md:69`); P11 owns `audio-gain-*` (`phase-11...md:65`).

## AC coverage
| AC | Phase step | Verification |
|---|---|---|
| AC-017 | 6, 8, 17 | golden `test_golden_vietnamese_text_1080p_20_frames_ssim_ge_095` ≥ 0.95; `..._text_only_inside_range_vs_no_text_export` |
| AC-018 | 1, 16 | `npm run test:unit -- tests/unit/shared/srt` (98 cues, 2 line warnings, ms×1000); e2e import |
| AC-019 | 14, 16 | unit undo test; e2e `test_cue_edit_text_and_shift_time_preview_shows_new_text_in_new_range_undo_restores` |
| AC-020 | 1, 16 | `test_srt_serialize_then_parse_same_cues`; e2e `test_srt_export_then_reimport_same_cue_list` |
| AC-021 | 6, 7, 18 | golden `..._burnin_on_cue_frames_across_segment_cut_ssim_ge_095`, `..._burnin_off_export_has_no_subtitles` |
| Carry-over (review Low 2) | 12 | RED then GREEN `test_frameRenderer_capture_overlay_survives_text_edits_during_ensure` |

## Self-review
- Placeholder scan (`TBD|TODO|appropriate|similar to|as needed`): 0 hits.
- Every cited existing path was checked with `test -e`/`rg`. Commands come from `package.json` and `with-out-lock.mjs`.
- Effort is L. That is more than one day per phase, so see Q6.

## Unresolved questions
1. Accept the ADR-005 delta above (D1 = a3, capture-owned bitmaps, renderer alive only until `jobId`)?
   - Khuyến nghị: Accept as written.
   - Hệ quả nếu chọn sai: a1 (ffconcat) needs a spawn-policy whitelist change plus a security review, and the nested PNG probe is untested. a2 (`enable`) opens S-01 to expressions. If ADR-005 stays Proposed, P10 cannot start (CLAUDE.md §6).
   - Độ tin cậy: cao for the blockers (read in code); trung bình for the `-loop 1` cost (not measured).
2. Approve 6 static TTF assets (Be Vietnam Pro, Noto Sans, Noto Serif; Regular + Bold; OFL-1.1; not subset; ~2.5-3 MB estimated)?
   - Khuyến nghị: yes. Measure the bytes in step 9 before commit.
   - Hệ quả nếu chọn sai: changing fonts after step 17 means new golden runs. Synthetic bold (no Bold files) looks worse. Subsetting adds fonttools and an OFL naming question.
   - Độ tin cậy: trung bình (sizes are estimates).
3. Approve IPC contract v4 with the new channel `dialog:openSubtitle {req: Empty; res: PathResult}`?
   - Khuyến nghị: yes. It follows the `dialog:openProject` pattern (read grant for one vetted `.srt`).
   - Hệ quả nếu chọn sai: without it SRT import has no path grant (AC-018 fails in the UI). Widening `dialog:openMedia` would mix media and subtitle vetting.
   - Độ tin cậy: cao.
4. Close OQ-012 as: UTF-8 ± BOM and UTF-16 LE/BE with BOM accepted; anything else → `SRT_ENCODING_UNSUPPORTED` (in code and contract), not `SRT_PARSE_ERROR` (OQ-012's text)?
   - Khuyến nghị: yes; keep the code.
   - Hệ quả nếu chọn sai: the user sees "parse error" for a Windows-1258 file and does not know to convert it.
   - Độ tin cậy: trung bình.
5. Do T-059 item Q3 (artifacts outside `outputDir`) before P10 step 17, and leave the rest of T-059 at P4?
   - Khuyến nghị: yes, only Q3, as a small T-059 change.
   - Hệ quả nếu chọn sai: a red P10 golden loses its failing pictures on the next run. Waiting for all of T-059 delays P10 for no gain.
   - Độ tin cậy: cao.
6. Split P10 into three phase files (10a = A+B, 10b = C+D, 10c = E) before coding?
   - Khuyến nghị: yes. PM asks the planner in a separate brief; the content is already sliced.
   - Hệ quả nếu chọn sai: one L-sized review and one big IN_REVIEW. Splitting costs one plan edit.
   - Độ tin cậy: trung bình.
7. Subtitles at a fixed position (centre, 90% height), no per-cue or per-track position in MVP?
   - Khuyến nghị: yes. Schema v1 has no cue position, so adding one is a schema change.
   - Hệ quả nếu chọn sai: if the owner wants top subtitles later, that needs a schema change plus new golden runs.
   - Độ tin cậy: trung bình.
8. Accept `too-many-inputs` for very dense SRT plus many clips in one 25 s window (64-input cap) in MVP?
   - Khuyến nghị: yes. Measure in P14 and raise the cap if needed.
   - Hệ quả nếu chọn sai: a user with dense karaoke-style subtitles cannot export until the cap is raised.
   - Độ tin cậy: trung bình.
