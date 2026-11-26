# T-011 · option A proposal (preview vs export at ≥1080p) · planner · 2026-11-26

Plan: `/Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/` · mode: direct (no SU) · proposal only: no code, docs, status files or git touched.
Written: this report + draft phase `phase-09a-preview-still-frame-from-source.md` (15 323 B, status pending, marked DRAFT, waiting for owner approval).

Derived criteria for T-011 (from `PROJECT_STATUS.md:152` and ADR-001 condition 1, `docs/ARCHITECTURE_DECISIONS.md:29`):
- D-1 (derived): the paused/capture frame comes from a ≥1080p source. Check: e2e capture of a 4K clip shows the target frame code, taken from the source still (phase 09a step 9).
- D-2 (derived): preview and export downscale with the same filter. Check: `clipSourceChain` is used by both, and the export graph is unchanged (phase 09a steps 1-2).
- D-3 (derived): the E3 rerun reaches min SSIM ≥ 0.95 at 1080p. Check: P09 step 7 `baseline-cuts.spec.ts` rc 0, plus step 6 of 09a without Electron.
- D-4 (derived): the owner approves the ADR change. Check: a `PROJECT_STATUS.md` line.

## 1. What the code does today (read this run)
- Proxy short side is 720 (`src/main/media/derived-jobs.ts:12`). The profile name carries the size: `720p-cfr30-v1` (`:18`). Encoding is `h264_videotoolbox -q:v 60 -g 15` (`:62-64`).
- The proxy size cap is `dur_s × 1.5 MB + 50 MB` (`derived-jobs.ts:23-24`), because a proxy runs at about 0.5 MB/s. A run that ends at the cap counts as a failure (`reports/fullstack-developer-261114-p04-media-jobs-cache.md:120`).
- The cache limit defaults to 20 GiB (`src/main/cache/cache-manager.ts:20`). Thumbnails and the waveform are built from the proxy (`src/main/media/derived-plan.ts:83-99`).
- Capture path: `capturePreviewFrame` (`src/renderer/features/preview/test-hooks.ts:15`) → `controller.captureFrame` (`src/renderer/preview-engine/playback-controller.ts:152-166`) → `frameRenderer.capture` (`frame-renderer.ts:69-73`) → `gl.renderToDataUrl` (`gl-compositor.ts:167-174`). That last step draws the proxy `<video>` texture into a fitContain rect (`gl-compositor.ts:136-148`, `layout.ts:11-17`) at the preset size, sampled `LINEAR` with no mipmaps (`gl-textures.ts:33-34`).
- Export reads the original. Per clip it runs `-ss (inUs − ½ frame)`, then `fps … start_time`, `trim=end_frame`, `setpts`, `scale=w:h:force_original_aspect_ratio=decrease:force_divisible_by=2` (no `flags`, so swscale's default), `pad`, `format`, `setsar` (`src/shared/export-compiler/video-clip-chain.ts:66-75`). Decoding is software (no `-hwaccel` anywhere in `src/`).
- Presets are 1920×1080, 1280×720 and 1080×1920 (`src/shared/export-presets.ts:13-17`). A project is either 1920×1080 or 1080×1920 (`src/shared/project/project-types.ts:16-17`).
- `beto-media` serves only derived files (`src/main/media/media-protocol-handler.ts:73`). The filter schema allows `format` to be `yuv420p|yuva420p` only (`filter-option-schema.ts:16`). `runProcess` collects stdout as text only (`run-process.ts:76-78`).
- Spike E3 (M2, one 20 s project): with the 720p proxy, min 0.8198 and 13 of 20 frames below 0.95. With a 1080p proxy at q75, min 0.9338 and 19 of 20 pass; the miss was the PiP and vertical clip resampled by WebGL bilinear vs swscale bicubic (`reports/fullstack-developer-261113-spike-wave3-e3-e5.md:4,57-60`).
- P07 on M2: about 29.95 fps, drop 0.06-0.11 %, seek p95 about 32 ms (`PROJECT_STATUS.md:173`).

## 2. Option A1: 1080p proxies, used for playback and pause
**Change.**
- `derived-jobs.ts:12`: `PROXY_SHORT_SIDE` 720 → 1080. The profile string then becomes `1080p-cfr30-v1` on its own (`:18`). Old 720p proxies become orphans and the LRU evicts them.
- Raise `proxyOutputCap` (`:24`) and `needFree` (`derived-plan.ts:114`), probably also the q value (`:62`).
- No shader change for the 1:1 case.

**Disk.**
- 720p: about 0.5 MB/s (`derived-jobs.ts:23`).
- 1080p at q60: about 1.5-2.0 MB/s (estimate; 1080p q60 on real phone footage gave 12-16 Mbps, `reports/fullstack-developer-261112-spike-wave2-export.md:101`). That is 3-4× the disk.
- 1080p at q75 (the spike's fix): 3.1-5.6 MB/s (41.9 MB / 13.5 s; 143.2 MB / 25.6 s; wave3 `:78`). That is 6-11×.
- The 20 GiB cache then holds about 11.9 h of footage at 720p, about 3 h at 1080p q60, and about 1 h at q75.
- The current cap fails 1080p proxies longer than about 100 s at 2 MB/s, so it must change.

**Time.**
- AC-008 (60 s 4K HEVC → 720p) takes 10.7 s on M2 (`reports/fullstack-developer-261112-spike-wave2-preview.md:27`).
- 1080p estimate: 11-15 s on M2 and 15-21 s on M1 (×1.4 rule); the threshold is 30 s.
- Thumbnails from the proxy take 1.3 s today (`:29`); estimate 2-3 s from a 1080p proxy (AC-010 threshold 5 s).

**Preview.** Decode and upload carry 2.25× the pixels.
- E1 render cost p95 was 1.5 ms at 720p (wave2-preview `:24`); estimate about 3 ms.
- E1/E2 were never measured with 1080p proxies (wave3 `:78`).

**Does it meet "same filter"?** Only when the proxy draws 1:1: a landscape source in a 16:9 project at the 1080p preset.
- These cases still resample in WebGL bilinear vs export bicubic, which is exactly the spike's residual cause: a vertical clip in a 16:9 project (1080×1920 → 608×1080), the 720p preset (1080 → 720), and P09's 720p self-check (`phase-09-golden-ssim-harness-integration.md`, step 4). That self-check is 1:1 today and would get worse.
- The preview pixels also carry a second lossy encode (proxy q60 + export q60). At q60, SSIM vs source is 0.9751 (`reports/fullstack-developer-261112-spike-wave1-ffmpeg.md:96`), so two independent encodes leave thin margin over 0.95 (estimate).

**Re-runs:** E1, E2 (AC-015/016), E3, AC-008, AC-010 and cache-size numbers, on M2 and then M1.

**M1 8 GB.** Medium risk:
- 2 tracks of 1080p at 12-45 Mbps decoding, with textures at 2.25×.
- Disk fills 3-11× faster on small SSDs.

**Rollback.** Put the constant back. The profile string goes back to `720p-…`, so 720p proxies regenerate. 1080p proxies written in the meantime stay in the cache until LRU or `cache:clear` (scope `proxies`).

**Effort.** S for code, M-L for re-measurement, because everything is re-measured on M1.

## 3. Option A2 (recommended): paused/capture frame decoded from the original with the export's own chain
**Change** (full file list and steps in the phase file):
- Extract the export's per-clip source chain (`video-clip-chain.ts:66-75`) into `clipSourceChain` (shared, pure). Export and the new still builder both call it, so there is one source of truth for seek, fps, trim, scale and pad.
- New shared `stillSourceUs` (export frame grid via `clipOnFrameGrid`) and `buildStillFramePass` (output `-frames:v 1 -f rawvideo -pix_fmt rgba pipe:1`; the graph stays inside the filter schema).
- New IPC `media:stillFrame` (contract v2 → v3). In main, `still-frame-service`:
  - the path comes only from `resolveAllowed(asset.originalPath,'read')`, the export pattern at `src/main/export/export-service.ts:47-62`;
  - one process at a time, and a newer request cancels the older one;
  - killed on `will-quit` through `installCancelOnQuit`;
  - `runProcess` gains binary stdout collection.
- Renderer: the proxy frame still shows first (the P07 seek path is unchanged). After a debounce while paused, the frame is replaced by the source still at the project size. `captureFrame` always uses a still at the capture size, drawn 1:1, and throws `PREVIEW_STILL_FAILED` rather than falling back to the proxy.
- Without `fetchStill` wired in, behaviour is exactly today's.

**Disk.** 0. Stills live in RAM only.

**Time.** Not measured; estimates:
- Still latency 0.1-0.3 s for a 1080p H.264 source, 0.2-1 s for 4K HEVC (depends on the source GOP); M1 ×1.4.
- Golden adds about 20 samples × ≤2 layers × latency per case: 8-40 s (estimate) against the NFR budget of ≤3 min per case.
- Proxy generation, AC-008 and AC-010 do not change.

**Preview fps and seek.**
- Playback never requests stills, so E1/AC-015 should hold at 29.95 fps.
- AC-016 is still measured to the first correct-index frame, which is the proxy frame, so 32 ms should hold.
- The risk is CPU contention from still decodes right after a seek. The debounce means a seek every 32 ms in the perf spec triggers none.

**Same filter?** Yes, for every preset and aspect:
- Both sides run swscale from the same source frame to the same rect. WebGL only draws at 1:1 (capture) or downscales for on-screen display, which is not measured.
- The only remaining difference is the export's own encode loss: about 0.975 at q60 in wave1 (estimate for real footage).
- Preview YUV→RGB moves to swscale, the same path the golden frame extraction uses.

**Re-runs.**
- E3: as P09 step 7 (M2) and step 8 (M1), plus 09a step 6 without Electron.
- E1/E2: `tests/perf/preview-playback.spec.ts` on M2 (09a step 10), then on M1.
- New numbers to record: still latency p50/p95 and ffmpeg RSS.
- AC-008 and AC-010 do not need a rerun.

**M1 8 GB.** Low-medium risk:
- One ffmpeg at a time. A 4K HEVC decode RSS is estimated at 150-400 MB; for scale, the P08 export peak ffmpeg RSS was 361 MB (`docs/ARCHITECTURE_DECISIONS.md:78`).
- Renderer cache: at most 4 × 8.3 MB, plus 2 textures.
- If an export is running at the same time, this adds one process.

**Rollback.**
- Remove `fetchStill` at `use-preview-engine.ts:20` (one line) and preview is proxy-only again.
- Full revert: drop the 4 new files, revert the edits, and set `IPC_CONTRACT_VERSION` back to 2.
- No schema, cache or persistent data.

**Effort.** M-L: 3-4 dev days (estimate), plus a security-auditor look at the new IPC.

**Costs to accept:**
- A visible "sharpen" after about 0.2-1 s when paused.
- A possible slight colour shift when the still replaces the proxy frame (Chromium vs swscale YUV→RGB).
- A new IPC that reads originals on renderer request (bounded by path grants).
- More code than A1.

## 4. Recommendation: A2
1. It meets ADR-001 condition 1 for all three presets and both aspects. A1 meets it only for landscape sources at 1080p, and makes P09's 720p self-check worse.
2. Better SSIM margin: there is no proxy encode on the preview side. A1 compares two independent lossy encodes.
3. No disk growth (A1 is 3-11×, and the proxy cap must change) and no playback change, so AC-008/010/015 evidence stays valid. Only a cheap E2/E1 regression run plus the E3 rerun are needed.
4. Rollback is one line.

**Trade-off.** More code (main IPC, renderer still cache) and paused-frame latency that is not measured yet. If 09a step 6 shows SSIM < 0.95, A2's premise is wrong: stop there and fall back to A1 with q75 (the spike's 0.9338 case).

## 5. Draft ADR text (Status: Proposed; do not paste into `docs/` until the owner approves)

> ### ADR-004 Amendment 2026-11-26 (Proposed): khung tạm dừng/chụp đọc từ media gốc bằng chuỗi lọc của export
> - **Status:** Proposed (T-011, chủ chọn phương án A 2026-11-26; chờ duyệt bản cụ thể A2)
> - **Context:** Spike E3: proxy 720p phóng lên 1,5× cho min SSIM 0,8198; proxy 1080p q75 còn 0,9338 vì WebGL co ảnh bilinear còn export dùng swscale bicubic. ADR-001 điều kiện 1 yêu cầu khung tạm dừng ≥1080p và cùng bộ lọc co ảnh hai phía.
> - **Options considered:** (A1) proxy 1080p cho cả phát lại: tốn đĩa 3-11×, chỉ khớp bộ lọc khi vẽ 1:1, phải đo lại E1/E2/AC-008/AC-010. (A2) giữ proxy 720p để phát/scrub; khung tạm dừng và khung chụp giải mã từ media gốc bằng ffmpeg với đúng chuỗi seek/`fps`/`trim`/`scale`/`pad` của export (`clipSourceChain`), ở kích thước đích, WebGL vẽ 1:1.
> - **Decision:** (A2). Phát lại: không đổi (a) của ADR-004. Tạm dừng: hiện khung proxy ngay, sau debounce thay bằng khung gốc ở kích thước project. Chụp (`captureFrame`, golden): luôn dùng khung gốc ở kích thước preset; lỗi thì báo lỗi, không lùi về proxy. Kênh IPC mới `media:stillFrame` (`IPC_CONTRACT_VERSION` 3), đường dẫn chỉ lấy qua path guard, tối đa 1 tiến trình, huỷ khi thoát. AC-016 vẫn đo tới khung proxy đúng chỉ số; độ trễ khung gốc là số theo dõi, không phải AC.
> - **Consequences / trade-offs:** Preview và export co ảnh cùng swscale từ cùng khung nguồn; SSIM chỉ còn chịu mất mát do nén export. Không thêm đĩa, không đổi proxy. Khung tạm dừng "nét lên" sau ~0,2-1 s (ước lượng); có thể lệch màu nhẹ khi thay khung (YUV→RGB của Chromium khác swscale). Thêm một kênh main đọc media gốc theo yêu cầu renderer (cần security review). Đường lui: nếu SSIM khung gốc vs export < 0,95 thì xét A1 với q75.
> - **Related requirements:** NFR-004, AC-016, AC-017, AC-021, AC-026, AC-027; ADR-001 điều kiện 1.

The ADR-001 condition 1 line (`docs/ARCHITECTURE_DECISIONS.md:29`) becomes, after acceptance: "… done by the ADR-004 Amendment 2026-11-26; E3 re-measured in P09 step 7". ADR-005 does not change: text is still rasterised at capture size on both sides.

## 6. Task/phase sketch and interactions
**New phase file, not a task.** It spans shared + main + renderer, changes the IPC contract, needs a security look, runs 3-4 days, and the developer gets only one file.
- Draft: `phase-09a-preview-still-frame-from-source.md`, 13 test-first steps; OWNED list in the file.
- PM would add a dev ticket (for example T-055) pointing at it. T-011 stays the planner/ADR ticket and closes when the owner decides.

**Order.**
- Owner approves the ADR draft, then 09a steps 1-10 on M2.
- Step 11 (= P09 step 7) runs after P09 steps 1-3 exist.
- M1 numbers come in the M1 session (P09 step 8 / T-025).
- P10 and P12 start only after P09 step 7 is green.

**P09 steps 1-6** (they own `tests/golden/**`, `tests/unit/golden/**`, `tests/integration/golden/**`, `tests/e2e/integration/*`, `tsconfig.node.json`):
- No shared file with 09a, so the two can run in parallel. The shared `out/` build always goes through `with-out-lock.mjs`.
- 09a does not consume P09 code: its SSIM check in step 6 is self-contained. P09 does not consume 09a's interfaces; it only gets a better capture.
- One conflict: P09 step 5 asserts `spawnCount` after − before = 0 when the project is reopened (`src/main/jobs/jobs-ipc.ts:20`). After 09a, a paused preview spawns one ffmpeg per layer for the still, so that assertion turns red. Fix in P09's file (one line): compare `spawnCount − stillFrameCount`. The `stillFrameCount` hook comes from 09a. See question 2.
- `tests/e2e/media/quit-kills-children.spec.ts` counts shim ffmpeg pids. 09a step 9 reruns it, and 09a registers its process with `installCancelOnQuit`.

**T-025 (M1 runs).** T-025 can run its preview leg now, as P09's gate requires. 09a leaves playback alone, so T-025's AC-015 number stays valid.
- AC-016 should be rerun on M1 once 09a lands, in the same M1 session as P09 step 8, together with still latency, ffmpeg RSS and the golden min SSIM.
- One M1 session after 09a merges covers all of these. See question 3.

## Self-review
- **Criteria:** D-1 to D-4 each map to a step and a command (phase Success Criteria table).
- **Placeholder scan:** 0 hits in the phase file. The phase file is 15 323 B, under 15 360.
- **Names:** every name the phase produces is new and listed under Produces; everything it consumes exists (checked by `rg`/`test -e`: `clipOnFrameGrid`, `resolveAllowed`, `installCancelOnQuit`, `setupExportHarness`, `frameCodes`, `capture`, `decodeCapturedCode`, `fake-bin.ts`).
- **Commands** come from `package.json:15-33` (`test:unit`, `test:integration`, `e2e:locked`, `perf:locked`, `test:golden`, `gate:release`) and `scripts/build-tools/with-out-lock.mjs`.
- **Estimates** are labelled as estimates; every measured number cites its report.

## Questions for the user
1. Approve A2 (paused/capture still decoded from the original with the export's chain), not A1 (1080p proxies)?
   - Khuyến nghị: A2. It matches "same downscale filter" for every preset and aspect, adds no disk, and leaves playback evidence valid.
   - Hệ quả nếu chọn sai: A1 costs 3-11× cache disk, a proxy-cap change, and re-measuring E1/E2/AC-008/AC-010 on M1, and still misses for vertical clips and 720p. If A2 is wrong, 09a step 6 shows it after about 2 days, and we fall back to A1 at q75.
   - Độ tin cậy: trung bình-cao (the logic is grounded in code and spike data; still latency and real-footage SSIM are not measured).
2. Amend P09 step 5 by one line (`spawnCount − stillFrameCount`, after − before = 0) when 09a lands?
   - Khuyến nghị: yes. Write it into P09 now, conditional on the hook existing, so that whoever lands second does not hit a red test.
   - Hệ quả nếu chọn sai: if P09 is not amended, its AC-010 test goes red after 09a. If stills are suppressed on reopen to keep the counter, the code gets a test-shaped special case.
   - Độ tin cậy: cao.
3. Do the M1 measurements (T-025 AC-016 rerun, still latency/RSS, P09 step 8) in one M1 session after 09a merges?
   - Khuyến nghị: yes. Keep T-025's preview leg as it is now for the P09 gate, then batch every remaining M1 number into one session.
   - Hệ quả nếu chọn sai: measuring M1 before 09a means rerunning AC-016 and the golden later anyway. Waiting for 09a before any M1 run delays P09 steps 1-6.
   - Độ tin cậy: trung bình (depends on when the M1 machine is available).
4. Accept a paused-frame "sharpen" after about 0.2-1 s and a possible slight colour change as UX, with no on-screen indicator?
   - Khuyến nghị: yes for the MVP. Measure latency in 09a step 6 and revisit at P14 polish if p95 > 1 s.
   - Hệ quả nếu chọn sai: if the owner rejects it, the only alternative that hides the swap is A1, at A1's costs.
   - Độ tin cậy: trung bình.
