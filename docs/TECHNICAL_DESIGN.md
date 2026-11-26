# Technical Design

> Owner: `solution-architect` · Status: DRAFT v0.1 — 2026-11-11

Bổ sung cho `docs/SYSTEM_ARCHITECTURE.md`. Kiểu dữ liệu: `database/DATABASE_DESIGN.md`. IPC: `docs/API_CONTRACT.md`. Quyết định: ADR-001..006 (Proposed).

## Summary (for the owner)
- Một mô hình dữ liệu (project JSON, µs nguyên) nuôi hai đường: preview realtime (renderer) và export (FFmpeg).
- Hai đường dùng chung: kiểu dữ liệu, hàm đổi thời gian, rasterizer chữ, công thức màu/chuyển cảnh. Mỗi hiệu ứng có golden test SSIM ≥ 0,95.
- Mọi việc nặng (probe, proxy, thumbnail, waveform, export) là **job** FFmpeg ở main process, có tiến độ và huỷ.

## Modules
| Module | Vị trí | Trách nhiệm | FR |
|---|---|---|---|
| `shared/project-schema` | shared | Types + JSON Schema project v1, validate | FR-001 |
| `shared/time` | shared | µs ↔ frame (`frameToUs(n,fps)=round(n·1e6/fps)`, `usToFrame`), µs → chuỗi giây 6 chữ số cho FFmpeg | BR-008 |
| `shared/export-compiler` | shared | Hàm thuần `compileExport(project, preset, quality, rasters) → ExportPlan` | FR-018, 024-027 |
| `shared/srt` | shared | Parse/serialize SRT ↔ `SubtitleCue[]`, báo lỗi theo dòng | FR-015, FR-017 |
| `shared/ipc-contract` | shared | Tên channel + types request/response/event | tất cả |
| `main/project-service` | main | Open (parse → validate → migrate), save atomic, autosave, recovery, recent | FR-001-003, 030 |
| `main/media-service` | main | Probe (`ffprobe -of json`), fingerprint, relink search | FR-003, FR-005 |
| `main/job-runner` | main | Hàng đợi job, spawn, parse `-progress pipe:1`, cancel (SIGTERM → 2 s → SIGKILL), dọn file dở | FR-006, 007, 028 |
| `main/cache-manager` | main | Khoá cache theo fingerprint, LRU theo dung lượng | FR-006, FR-007 |
| `main/updater` | main | Kiểm/tải/cài bản mới (OQ-008) | FR-031 |
| `renderer/timeline-store` | renderer | State bất biến + command pattern undo/redo (≥ 100 bước); hiện ở `src/renderer/state/project-store.ts` (xem "Renderer stores") | FR-004, 008-012 |
| `renderer/timeline-ui` | renderer | Track, clip, trim handle, snap, ảo hoá theo viewport; `src/renderer/features/timeline/` (xem "Timeline editing") | FR-008-012 |
| `renderer/preview-engine` | renderer | Pool `<video>` trên proxy, WebGL compositor (màu, crossfade, fade đen, overlay chữ), Web Audio (gain, fade, mute); mã ở `src/renderer/preview-engine/`, panel và transport ở `src/renderer/features/preview/` (xem "Preview playback"; màu, chuyển cảnh, chữ, gain hiện là stub cho P10-P12) | FR-013, 019-025 |
| `renderer/text-rasterizer` | renderer | Canvas vẽ `TextOverlay`/`SubtitleCue` → bitmap; preview dùng texture, export dùng PNG | FR-014, FR-018 |

## Key flows (sequence diagrams)

### Import + proxy
```mermaid
sequenceDiagram
  participant R as Renderer
  participant M as Main
  participant F as ffprobe/ffmpeg
  R->>M: media:import {paths}
  M->>F: ffprobe -of json
  F-->>M: streams, duration, fps, rotation
  M->>M: fingerprint (size + sha256 1 MiB đầu + 1 MiB cuối)
  M-->>R: {assets[], jobs[]}
  M->>F: proxy job: fps=projectFps, scale 720p, h264_videotoolbox GOP ngắn, aac
  F-->>M: -progress pipe:1
  M-->>R: job:progress / job:done {proxyPath}
  M->>F: thumbnail + waveform jobs
```
- Thumbnail và waveform tạo **từ proxy** (không từ nguồn 4K) và chỉ được xếp khi job proxy thành công. Hàng đợi: `export` trước, thumbnail/waveform sau, proxy cuối; tối đa 2 job dẫn xuất chạy cùng lúc (`src/main/jobs/job-runner.ts`).
- Sprite thumbnail: một PNG lưới, ô 160x90, một ô mỗi giây, tối đa 50 cột và 3600 ô (`src/shared/thumbnail-sprite.ts`, file `sprite-v2-160x90-1s.png`, ffmpeg `tile`). Hàm `thumbnailGrid(durationUs)` dùng chung cho main và renderer; chưa có consumer trong `src/renderer`.
- Waveform: 1 byte mỗi 10 ms (đỉnh |mẫu| 0..255) từ PCM mono 8 kHz ghi ra file tạm (`samplesPerPeak` = 80).
- Cache: khoá theo fingerprint, LRU theo `AppSettings.cacheLimitBytes` đọc live (đổi là áp dụng ngay, dọn cả lúc khởi động; trần 1 TiB do main chặn). `cache:clear` bị từ chối (`JOB_RUNNING`) khi có job chạy hoặc đang có export (kể cả lúc `export:start` chưa đưa job vào runner); `clear` không bao giờ động đến `export-tmp` (chỉ quét lúc khởi động, xem mục Export), nên `freedBytes` không gồm file tạm của export.

### Preview playback
- Playhead µs → `wantedClips(idx, derived, t)` (`frame-plan.ts`) → mỗi clip cần 1 `<video>` (proxy) đã seek tới `sourceInUs + (t − timelineStartUs)`. Clip đang chạy, cộng clip bắt đầu trong `PREROLL_US` = 1 s tới được nạp sẵn, tạm dừng ở khung đầu. Tra clip nhìn trước `EDGE_TOLERANCE_US` = 2 µs (cạnh dính mép từ P05 có thể lệch lưới 1 µs, không để hở hay chồng ở chỗ cắt). Chỉ URL `beto-media://local/...` qua `fromMediaUrl` mới được nạp.
- Đồng hồ chính = `AudioContext.currentTime` (`clock.ts`); `<video>` lệch > 1 khung thì bị seek cứng một lần, tối đa một lần mỗi 300 ms mỗi element (`RESYNC_COOLDOWN_MS`). Không chỉnh `playbackRate` (làm decoder rơi khung, spike P00). Âm thanh đi qua một `GainNode` cho mỗi element vào một bus master (`audio-engine.ts`); element không bao giờ bị mute.
- Mỗi khung: WebGL2 vẽ lớp dưới → trên (`gl-compositor.ts`). Shader màu, crossfade/fade đen và chữ là các điểm cắm ở `passes/`: hiện là **stub** (`colorAdjustUniforms` = không đổi, `transitionStateAt` = cắt cứng, `overlayBitmapsAt` = không có overlay, `clipGainAt` = 1, nên `gainDb` của track/clip chưa có tác dụng ở preview). P10 thay `overlay-pass.ts`, P11 thay `audio/audio-gain-plan.ts`, P12 thay `color-adjust-pass.ts` và `transition-pass.ts`; chữ ký giữ nguyên. Công thức màu phải khớp filter FFmpeg đã chọn (OQ-016).
- Module (`src/renderer/preview-engine/`): `playback-controller.ts` (trạng thái phát, seek huỷ seek cũ, vòng rAF, capture; không giữ DOM/GPU nên test bằng fake), `video-pool.ts` (xem dưới), `frame-renderer.ts` (đồng bộ pool + gain, dựng layer, vẽ), `gl-compositor.ts` + `gl-textures.ts`, `audio-engine.ts`, `frame-stats.ts`, `capture-retry.ts`, `report-code.ts`; `preview-engine.ts` ghép chúng và là `createPreviewEngine(canvas, opts?)` với `opts` = `onTime`, `onEnded`, `mediaHost`.
- Pool `<video>`: một element cho mỗi clip, tái chế, trần `maxPoolElements(project)` = 2 mỗi track video + 1 mỗi track audio; clip đang chạy được xếp trước clip sắp tới. Khi một element được trả về, texture GPU của nó bị xoá ngay (`onRelease` → `gl.releaseTexture(el)`, nối ở `pool-deps.ts`): nếu không, clip mới dùng lại element sẽ vẽ khung cũ của clip trước vì bộ đếm khung của element bắt đầu lại từ 0 (H1 của review P06/P07).
- Seek khi tạm dừng: đậu element 1 ms vào trong khung đích (`SEEK_BIAS_US`), chờ khung `requestVideoFrameCallback` có `mediaTime` trong nửa khung rồi mới vẽ (`frame-ready.ts`, quá 2 s thì coi là không có khung). Clip không vẽ (track audio, track ẩn) không được chờ vì element chỉ có tiếng không bắn callback. Một lớp vẽ được khi `readyState >= 2` hoặc callback đã giao khung (`isDrawable`): ngay sau seek Chromium vẫn có thể báo `seeking=true, readyState=1`.
- Canvas: backing store = chiều rộng CSS × `devicePixelRatio`, không quá chiều rộng project, đúng tỉ lệ project (`canvas-size.ts`). `captureFrame(us, w, h)` vẽ vào framebuffer riêng ở kích thước yêu cầu (preset), không phải kích thước canvas; tối đa 7 lần thử (`capture-retry.ts`): seek bị `setProject` chen ngang thì thử lại (hết lượt ⇒ `PREVIEW_SUPERSEDED`), khung không tới hai lần ⇒ `PREVIEW_FRAME_TIMEOUT`.
- Thống kê AC-015 (`frame-stats.ts`): lưới khung project chia thành slot `floor(t·fps)`. Một khung giải mã được tính vào slot của **thời gian nội dung** của nó (`mediaTime` mà `requestVideoFrameCallback` báo, quy ra timeline bằng `timelineStartUs + (mediaTime − sourceInUs)`, `contentTimelineUs` ở `layers.ts`), không phải vào số đọc của đồng hồ audio tại khung rAF (đồng hồ này nhảy bước 5,33 ms nên pha của video so với lưới slot từng quyết định "rơi khung": 15-25 % giả, `reports/debugger-261118-p07-ac015-frame-drops.md`). Hai lớp hoặc hai khung nguồn trong một slot tính một; slot không có nội dung là một khung rơi; khoảng trống timeline (`idle`) không có gì để rơi; seek bắt đầu đoạn đo mới. Slot đang diễn ra chưa được tính. Cách tính chưa nói hợp với nguồn khác fps project: clip 24 fps trong project 30 fps sẽ báo slot lặp là rơi.
- Số đếm độc lập từ decoder (`decoder-counts.ts`): tổng khung `requestVideoFrameCallback` đã giao và `getVideoPlaybackQuality().droppedVideoFrames` trên mọi clip mà element từng phục vụ (cộng dồn khi pool trả element vì trình duyệt đặt lại bộ đếm theo nguồn). Lấy qua hook `getPreviewDebug`.
- Lỗi khi phát: mỗi khung bọc try/catch; khung lỗi bị bỏ, vòng lặp vẫn chạy, `settle` không bao giờ reject. Sau **120 khung liên tiếp** lỗi hoặc mất context WebGL (`MAX_CONSECUTIVE_FRAME_FAILURES`, `frame-failures.ts`, khoảng 2 s ở 60 Hz) phát dừng gọn: `playing=false`, đồng hồ và thống kê dừng, giữ vị trí, gọi `onEnded` rồi `onTime`. Một khung vẽ được xoá chuỗi lỗi. Mã lỗi (chỉ mã, mỗi mã một lần mỗi engine, `console.warn` ở `report-code.ts`): `PREVIEW_FRAME_FAILED`, `PREVIEW_SETTLE_FAILED`, `PREVIEW_GL_LOST`, `PREVIEW_RENDER_FAILED` (dừng phát), `PREVIEW_GL_CONTEXT_LOST`, `PREVIEW_GL_RESTORE_FAILED`. Hiện chưa có `onError(code)`: người dùng chỉ thấy phát chuyển sang tạm dừng, mã chỉ có ở console (T-035). Khi context WebGL mất, compositor bỏ qua vẽ, pool và audio vẫn theo đồng hồ; khi `webglcontextrestored` thì dựng lại program và vẽ lại khung hiện tại nếu đang dừng (e2e chỉ phủ trường hợp đang dừng).
- Giải phóng và React StrictMode: `dispose()` xoá mọi texture và program, huỷ pool, audio và gỡ listener, nhưng **không** gọi `loseContext()`. StrictMode dev gắn effect, dọn, gắn lại trên cùng một canvas; `getContext('webgl2')` trả lại đúng context cũ, nên context đã bị `loseContext()` thì engine mới không dựng được shader (`PREVIEW_GL_UNAVAILABLE`/`PREVIEW_SHADER_COMPILE_FAILED`). Context đi cùng canvas khi canvas bị loại. `PreviewStage` có `key={project.id}` nên mở project khác là canvas, engine và pool mới. Sau `dispose()` mọi `seek`/`play`/`refresh` là no-op và `captureFrame` ném `PREVIEW_DISPOSED`; audio engine đã dispose không mở `AudioContext` mới.
- Quy tắc sở hữu bitmap overlay (cho P10, ghi ở `passes/overlay-pass.ts`): producer (P10) sở hữu `ImageBitmap` và tự `close()` khi thay; compositor chỉ sở hữu texture GPU tạo từ bitmap (LRU tối đa `OVERLAY_TEXTURE_CAP` = 8, xoá khi bị loại hoặc dispose) và bỏ qua bitmap đã đóng (width 0). Chỉ tạo `ImageBitmap` mới khi chữ đổi, không mỗi khung; hơn 8 overlay cùng lúc thì upload lại mỗi khung (rơi khung, không sai hình).
- Hook test (chỉ có khi build với `BETO_TEST_HOOKS=1`; build release không có, kiểm bằng `npm run check:test-hooks`, `tests/support/assert-no-test-hooks.ts`): `capturePreviewFrame(tUs, w, h)`, `getPreviewStats()`, `getPreviewDebug()`, `seekAndWait(tUs)` (ms đến khi vẽ đúng khung + 1 rAF), `losePreviewContext()`, `restorePreviewContext()` (`WEBGL_lose_context` thật), `remountPreviewEngine()` (dispose rồi tạo lại trên cùng canvas, như StrictMode); định nghĩa ở `src/renderer/features/preview/test-hooks.ts`. Cổng release chỉ khớp các chuỗi `__betoTest`/`__betoMainTest`/`__TEST_HOOKS__`, không khớp tên hook.
- Console: renderer không có logger nên `report-code.ts` là chỗ duy nhất của preview ghi `console.warn` (một dòng `eslint-disable no-console`); chỉ ghi mã, không message, path, URL hay dữ liệu project (`docs/DEVELOPMENT_GUIDELINES.md`).
- Đọc AC-015: nội dung là 30 fps CFR nên tốc độ chỉ giảm được qua khung rơi; "≥ 30 fps" được hiểu là **fps ≥ 28,5** (30 × 0,95) và **rơi khung ≤ 5 %** trên nội dung 30 fps (chủ sản phẩm chốt 2026-11-16, Q3; chữ của AC-015 sẽ sửa ở P14). `tests/perf/preview-playback.spec.ts` (`test_perf_preview_2tracks_1080p30_2audio_60s_fps_ge_28_5_drop_le_5pct`) kiểm: fps ≥ 28,5, rơi ≤ 5 % (`DROP_THRESHOLD`), và hai khẳng định từ decoder: số khung decoder mỗi track so với số slot lệch ≤ 5 % (`COUNTER_AGREEMENT`, "counter bug") và `droppedVideoFrames` / khung ≤ 5 % ("real loss"), cộng `playFailures === 0`. AC-016 (`test_perf_preview_50_random_seeks_p95_le_200ms`): p95 ≤ 200 ms cho 50 seek khi tạm dừng. Số đo mới nhất chỉ trên Apple M2 16 GB (fps 29,9-30,0, rơi 0,06-0,33 % trong 5 lần chạy; seek p95 32 ms); chưa chạy trên M1 8 GB nên AC-015 và AC-016 **chưa** được coi là đạt: chạy một lần trước P09 (chủ sản phẩm chốt 2026-11-16 Q4, cùng T-025) và bản có 3 lớp chữ ở P14.

### Export
Export theo đoạn (OQ-010 DECIDED, chủ sản phẩm duyệt 2026-11-24) **đã cài ở P08** (`plans/20261111-2311-video-editor-mvp/phase-08-export-pipeline-core.md`, `phase-08-segment-export.md`): `compileExport` (`src/shared/export-compiler/compile-export.ts`), `clipOnFrameGrid` (`frame-grid.ts`), `planSegments` (`segment-plan.ts`), `createExportService` (`src/main/export/export-service.ts`) và `registerExportIpc` (`export-ipc.ts`). Chưa có: chữ và phụ đề đốt vào hình (P10; `export:start` từ chối mọi `rasters` không rỗng bằng `VALIDATION_ERROR` `reason: 'rasters-unsupported'`, `export-service.ts:75`), gain/fade âm thanh (P11), chỉnh màu, fade clip và chuyển cảnh (P12): các stage trong `src/shared/export-compiler/stages/` là hàm rỗng (chuyển cảnh hiện là cắt cứng bằng `concat`). Số đo (tester, `plans/20261111-2311-video-editor-mvp/reports/tester-261124-t046-p08-verify.md`): AC-030 5 phút 1080p30 2 track 58,0 s (giới hạn 150 s, Apple M2; dự án đo là 30 + 10 clip của fixture, không phải file VFR 5 phút); 100 clip, timeline 300 s: 62,1 s, RSS đỉnh ffmpeg 361 MB; AC-036 60 phút beepflash đạt (667,5 s chạy test, `BETO_LONG=1`). Chưa đo: 200 clip, QuickTime bằng tay, thiết bị M1 (P14).
```mermaid
sequenceDiagram
  participant R as Renderer
  participant M as Main
  participant C as export-compiler
  participant F as ffmpeg
  R->>R: rasterize mọi TextOverlay/SubtitleCue → PNG (P10; hiện collectExportRasters trả [])
  R->>M: export:start {project, presetId, quality, burnSubtitles, rasters, outputPath}
  M->>M: chọn tên .part ẩn, mkdtemp export-tmp/export-XXXXXX
  M->>C: compileExport(...)
  C-->>M: ExportPlan {audio, segments[], mux, extraFiles, durationUs}
  M->>M: ghi danh sách concat (segments.ffconcat) vào thư mục tạm
  M->>M: powerSaveBlocker.start('prevent-app-suspension') khi enqueue
  Note over M,F: 1 job, nhiều tiến trình ffmpeg chạy tuần tự
  M->>F: bước 1: audio toàn thời lượng → audio.m4a
  M->>F: bước 2..N+1: từng đoạn video → seg-NNNN.mp4 (-an), sau mỗi đoạn ffprobe đếm nb_frames
  M->>F: bước cuối: concat demuxer -c copy + audio.m4a → .part ẩn
  F-->>M: progress từng bước
  M-->>R: job:progress {ratio, etaSec} (gộp mọi bước)
  M->>M: link(.part ẩn, outputPath) rồi unlink(.part ẩn)
  M->>M: xoá file tạm, rmdir thư mục tạm, powerSaveBlocker.stop
  M-->>R: job:done
```
- Một job export chạy nhiều tiến trình ffmpeg theo thứ tự `[audio, đoạn 0..N-1, mux]`: `JobSpec.steps` (mỗi bước một `runProcess`, có timeout và watchdog riêng), một jobId, một sự kiện `job:done`. Tiến độ gộp: tổng trọng số bước đã xong cộng trọng số bước hiện tại nhân tỉ lệ của nó, chia tổng trọng số; ratio và ETA tính một lần cho cả job.
- Chia đoạn (`planSegments`, `src/shared/export-compiler/segment-plan.ts`): đích ~25 s, khoảng [20, 30] s (`DEFAULT_SEGMENT_RULE`); biên cắt là chỉ số khung (mỗi đoạn là số khung nguyên, đoạn kề nhau không hở không chồng). Không cắt trong khoảng `TextOverlay`, `SubtitleCue`, vùng quanh `Transition` hay fade đầu/cuối clip (biên đúng mép vùng thì được). Timeline ≤ 30 s là một đoạn. Không có khung tự do trong [20, 30] s thì cắt ở khung tự do đầu tiên sau 30 s, hoặc đoạn cuối dài hơn nếu không còn khung tự do trước cuối timeline.
- Mỗi mảnh clip trong đoạn (`src/shared/export-compiler/video-clip-chain.ts`): input `-ss (điểm vào - nửa khung)` (kẹp ở 0) `-t <thời lượng>` rồi `fps=fps=<F>:start_time=<nửa khung>:eof_action=pass,trim=end_frame=<N>,setpts=expr=PTS-STARTPTS,scale…`. Seek sớm nửa khung vì `-ss` bỏ khung có dấu thời gian nhỏ hơn nó và nguồn VFR lệch lưới vài ms; `start_time` báo cho `fps` biết vị trí cắt để các khung sau làm tròn vào cùng ô lưới như khi render một mảnh (AC-037). `trim=end_frame` cắt đúng số khung (không có nó `fps` thêm một khung cuối; khoảng trống `color` có thể dư một khung khi hiệu hai giá trị đã làm tròn lệch 1 µs).
- Giới hạn input: mỗi đoạn video tối đa 64 input (`MAX_VIDEO_INPUTS_PER_SEGMENT`), pass audio tối đa 256 (`MAX_AUDIO_INPUTS`), `src/shared/export-compiler/export-limits.ts`. Vượt ⇒ `compileExport` trả `VALIDATION_ERROR` `reason: 'too-many-inputs'` trước khi chạy tiến trình nào. Đo đến 100 clip 3 s (S10); 200 clip chưa đo (P14).
- Kiểm số khung từng đoạn (fail-closed): sau mỗi bước đoạn, `runJobSteps` (`src/main/jobs/run-job-steps.ts`) chạy ffprobe đọc `nb_frames` của `seg-NNNN.mp4` và so với số khung đã lập kế hoạch (`ExportPass.expectFrames`). Khác, hoặc ffprobe không in số nguyên, hoặc bước có kiểm mà không có đường dẫn ffprobe ⇒ job thất bại: `FFMPEG_EXIT_NONZERO` với `details.reason = 'segment-frame-count'` (`src/main/jobs/job-errors.ts:49-51`), không có file output. Log chỉ ghi số: `step`, `expected`, `actual`. Không bù khung thiếu.
- Audio render **một lần, toàn thời lượng** (không chia đoạn): AAC theo đoạn dài thêm 21 ms mỗi đoạn trong spike E4, nên không khớp mẫu ở mối nối. Project không clip nào có tiếng: không có bước audio, mux ra MP4 chỉ có video (build LGPL không có `anullsrc`).
- Nối: `ffconcat` liệt kê `seg-NNNN.mp4` bằng tên tương đối (không `-safe 0`), `-f concat` với whitelist `concat,mov`, `-c copy`, `-movflags +faststart`, ghi vào file `.part` (`src/shared/export-compiler/compile-export.ts`, `src/main/export/export-job-spec.ts:19`: input concat dùng `-format_whitelist concat,mov`). Mux không mã hoá lại nên mối nối giữ nguyên khung.
- File `.part`: tên ẩn duy nhất `.<tên>.beto-<12 hex>.part.mp4` cạnh file đích (`uniquePartPath`, `src/main/export/export-publish.ts`): một tên đã tồn tại không bao giờ bị dùng lại hay xoá (kể cả clip nguồn tên `<tên>.part.mp4`); rút tối đa 16 tên rồi `INTERNAL`; phần tên gốc cắt còn 120 ký tự. Xuất bản (`finalizeExportOutput`): kiểm lại file đích có phải input không (`EXPORT_OUTPUT_EXISTS`, `details.reason = 'is-input'`), rồi `overwrite=false`: `link(.part, đích)` (không bao giờ ghi đè; `EEXIST` ⇒ `reason = 'exists'`) rồi `unlink(.part)`; `overwrite=true`: `rename`. Ổ không hỗ trợ hard link (`EPERM`, `ENOTSUP`, `EXDEV`, `ENOSYS`, `EOPNOTSUPP`): kiểm đích có tồn tại rồi `rename` (còn một khe hở nhỏ giữa kiểm và ghi trên các ổ đó). Từ chối hay lỗi nào cũng xoá `.part` và không đụng file đích; `EACCES`/`EPERM` ⇒ `IO_PERMISSION_DENIED`, `ENOSPC` ⇒ `DISK_FULL`, còn lại `INTERNAL`.
- Thư mục tạm `export-tmp/export-XXXXXX` tạo bằng `mkdtemp` (jobId chỉ có sau `enqueue`). Mọi file trong đó nằm trong `tempPaths` nên runner xoá trước khi gửi `job:failed`/`job:done`; `onSettled` `rmdir` thư mục rỗng. Huỷ dừng tiến trình hiện tại, không chạy bước sau, xoá file đoạn, thư mục tạm và `.part`; ffmpeg bị kill ở bất kỳ bước nào ⇒ `FFMPEG_CRASHED` và dọn như trên. `export:start` lần hai khi một export đang chạy (kể cả giai đoạn từ lúc bắt đầu đến khi job vào runner) ⇒ `JOB_RUNNING`.
- Dọn thư mục tạm khi crash: chỉ có quét lúc khởi động (`sweepExportTmp`, `src/main/export/export-tmp-sweep.ts`, gọi ở `src/main/index.ts:43` trước khi đăng ký handler): xoá mọi mục trong `export-tmp`, không đi theo symlink, mục không xoá được thì log mã lỗi và bỏ qua. `cache:clear` **không** động đến `export-tmp` (`src/main/cache/cache-manager.ts:154`) và bị từ chối bằng `JOB_RUNNING` khi có job hoặc export đang chạy (`src/main/export/export-activity.ts`), nên `freedBytes` không tính `export-tmp`. File `.part` ẩn bị bỏ lại khi crash hay Force Quit nằm trong thư mục của người dùng và không bị quét.
- Thoát khi đang export: `before-quit` bị chặn, hộp thoại native ở main hỏi "Tiếp tục xuất" / "Huỷ xuất và thoát"; chỉ lựa chọn thứ hai gọi lại `app.quit()` (`src/main/export/export-quit-guard.ts`; chủ sản phẩm duyệt D1, 2026-11-24). Hộp thoại cũng hiện trong khoảng `export:start` đang chạy mà job chưa vào runner.
- `powerSaveBlocker.start('prevent-app-suspension')` khi enqueue, `stop` một lần trong `onSettled` (một job cho cả export nên máy thức suốt mọi đoạn); enqueue ném lỗi thì nhả ngay.
- Graph truyền inline qua `-filter_complex <chuỗi>`, không ghi ra file: spawn policy từ chối `-/…` và `-filter_complex_script`/`-filter_script` (`src/main/ffmpeg/ffmpeg-spawn-policy.ts:85-86`).
- Graph mỗi đoạn video (đã cài, `video-clip-chain.ts`), đọc **file gốc**: mỗi mảnh clip: `fps` (ép CFR, R-004) → `trim=end_frame` → `setpts` → `scale` (`force_original_aspect_ratio=decrease:force_divisible_by=2`) + `pad` giữ tỉ lệ → `format` (`yuv420p`, track trên dùng `yuva420p`) → `setsar=1` → [filter màu, fade clip: P12, hiện rỗng]; khoảng trống là nguồn `color` đen (track trên: `black@0`); các mảnh của một track nối bằng `concat` (cắt cứng; `xfade`/`fadeblack` là P12), các track xếp chồng bằng `overlay`; bước chữ (P10) hiện không vẽ gì. Đầu ra `-an -r <fps> -fps_mode cfr -frames:v <số khung> -n`.
- Phụ đề (P10, chưa cài): 1 input ảnh dạng ffconcat (PNG từng cue + PNG trong suốt ở khoảng trống) → 1 `overlay`, tránh hàng trăm input. Chữ đốt vào hình cũng chưa có (xem trên).
- Audio (đã cài, `audio-chain.ts`): mỗi clip nghe được một input `-ss … -t …`: `asetpts` → `aresample=osr=48000` → `aformat` stereo → [gain/fade: P11, hiện rỗng] → `adelay` theo `timelineStartUs` → `amix` (`normalize=0`) → `apad` → `atrim` → AAC 192k. Một input cho mỗi clip nghe được, nên trần 256 input; giới hạn file mở của tiến trình audio chưa đo quá 100 clip (P14).
- `xfade` (P12) yêu cầu 2 input CFR cùng res/pix_fmt/timebase [RS Q5]; chi tiết filter cho P10-P12 vẫn là đề xuất.
- Lý do chọn đoạn (spike P00, `plans/20261111-2311-video-editor-mvp/reports/fullstack-developer-261112-spike-wave2-export.md`, M2): E4 export 5 phút 1080p30 bằng một graph mất 162,6 s (trượt AC-030 ≤ 150 s), cắt 15 đoạn rồi nối `-c copy` mất 75,5 s với RSS đỉnh 0,89 GB; E6 100 clip bằng một graph dùng 7,2 GB (swap), 200 clip dừng ở khung 189 và tiến trình bị kết thúc bất thường.

### Open + relink
- Parse JSON → validate schema → `schemaVersion` < hiện tại: migrate trong bộ nhớ (`database/MIGRATION_PLAN.md`); > hiện tại: lỗi `PROJECT_SCHEMA_UNSUPPORTED`.
- Kiểm từng asset: `originalPath` → `relativePath` (so với file project) → thiếu thì đưa vào `missingAssetIds`.
- Mở project có asset thiếu: `RelinkPanel` (thanh trạng thái, `src/renderer/features/relink/index.tsx`) tự mở `RelinkDialog` khi `missingAssetIds` không rỗng; "Để sau" đóng hộp thoại (nút "Còn N media thiếu" mở lại), hộp thoại tự đóng khi hết asset thiếu.
- Relink theo thư mục (AC-005): "Tìm trong thư mục" → `dialog:pickFolder` (main đăng ký thư mục làm search root dùng một lần, **không** cấp quyền đọc) → `media:relinkSearch` chỉ với các asset đang thiếu. Main duyệt thư mục (không theo symlink, trần file/thư mục/độ sâu/thời gian, bỏ thiết bị khác và file cache), lọc cùng `sizeBytes`, băm head/tail, ffprobe file trùng hash, so `durationUs`; chỉ file khớp đúng mới nhận `allowRead`. Renderer relink mọi khớp trong **một** bước lịch sử (`relinkAssetsCommand`, một Undo gỡ hết), rồi `media:ensureDerived`. Phần không khớp vào `unresolved` và hiện trong hộp thoại. Chi tiết và giới hạn: `docs/API_CONTRACT.md` (ghi chú 2026-11-20), `docs/SYSTEM_ARCHITECTURE.md` (path guard).
- Relink từng file (AC-006): "Chọn file" → `dialog:openMedia` → `media:relinkCheck`. Khớp thì relink ngay. File khác trả lỗi `FINGERPRINT_MISMATCH`: UI chỉ ghi nhớ file và cảnh báo, project không đổi; "Vẫn dùng file này" (xác nhận lần hai) gọi `media:import` để main đo file, asset giữ nguyên `id` và nhận path/fingerprint/probe mới. Store từ chối nếu file mới ngắn hơn khoảng nguồn của clip (`VALIDATION_ERROR`, hộp thoại báo lỗi).
- Undo relink trả path cũ nhưng **không** đánh dấu asset là thiếu lần nữa (`missingAssetIds` chỉ do `project:open`/`project:recover` đặt, `markAssetsFound` chỉ bớt); mở lại project mới phát hiện lại (chủ sản phẩm chốt 2026-11-16 Q1; mục T-018). Symlink trong thư mục tìm bị bỏ qua dù trỏ vào trong thư mục (Q2); alias Finder không phải symlink và cũng không khớp.

### Autosave + recovery
- Mỗi ≤ 30 s nếu state bẩn: renderer gửi `project:autosave` → main ghi atomic `autosave/<projectId>.json` kèm `originalPath`, `savedAt`, `grantedMedia` (media main đã cấp quyền đọc đúng từng file, do main đóng dấu).
- Giới hạn (`src/main/project/autosave-service.ts`): bản ghi ≤ 64 MiB (vượt ⇒ `VALIDATION_ERROR`, `reason='too-large'`, không ghi); giữ ≤ 50 bản, bản quá 30 ngày bị xoá. Dọn ở `project:listRecovery` và khi ghi project id mới; ghi vào cùng thư mục được xếp hàng tuần tự.
- Lưu thủ công thành công → xoá autosave. Khởi động thấy autosave mới hơn file gốc → đề nghị khôi phục (AC-004).
- Recover chạy cùng pipeline migrate + validate như mở file; chỉ media trong `grantedMedia` được cấp quyền lại, asset khác vào `missingAssetIds`. Project vừa recover được đánh dấu chưa lưu (`projectStore.markDirty()`), nên close guard và autosave vẫn chạy kể cả sau Undo.
- Bỏ bản khôi phục (nút "Bỏ") chỉ xoá autosave sau khi project thay thế đã mở xong; huỷ hoặc thất bại thì giữ (`pendingDiscardId`/`commitDiscard()` ở `src/renderer/features/project/project-actions.ts`).

## Renderer stores
- `project-store` (`src/renderer/state/project-store.ts`): lịch sử undo giới hạn `HISTORY_LIMIT` = 200. Trạng thái "đã lưu" là con trỏ `HistoryCursor { epoch, id }`: `getCursor()` đọc vị trí hiện tại, `markSaved(filePath, at?)` đặt vị trí đã lưu (mặc định vị trí hiện tại), `markDirty()` đặt vị trí đã lưu thành một giá trị không con trỏ nào bằng (Undo/Redo không thể đọc là sạch cho đến `markSaved` kế tiếp). Luồng lưu: đọc `getCursor()` cùng lúc với đọc `project`, ghi file, rồi `markSaved(path, cursor)`; sửa trong lúc ghi thì project vẫn bẩn. `epoch` tăng mỗi `load()`/`close()`: con trỏ của project đã bị thay bị bỏ qua. Con trỏ đã rơi khỏi `HISTORY_LIMIT` không bao giờ tới lại được, nên project luôn bẩn.
- `derived-store` (`src/renderer/state/derived-store.ts`): giữ URL `beto-media://` của proxy/sprite/waveform theo asset, nạp qua `media:getDerived`, làm mới khi có `job:done` (không phải `export`). Chỉ `CACHE_MISS` xoá mục của asset. Lỗi khác đặt `DerivedInfo.error { code, message }` và giữ URL của lần đọc tốt gần nhất; `toMediaUrl`, `fingerprintKey` hay `invoke` bị từ chối đều thành lỗi `INTERNAL`, `refreshOne` không bao giờ reject. Thành công thì xoá `error`. Câu trả lời của request cũ đến muộn hơn request mới của cùng asset bị bỏ. Danh sách asset nhận `job:done` là LRU giới hạn `KNOWN_ASSETS_LIMIT` = 300 (asset ngoài hạn mức không tự làm mới khi `job:done` cho tới lần `refreshDerived` kế tiếp). Chưa có UI đọc `DerivedInfo.error`.

## Timeline editing
Mã ở `src/renderer/features/timeline/`. Lệnh sửa (`commands/`) là hàm thuần trên draft; `projectStore.apply` kiểm ràng buộc và từ chối bằng `VALIDATION_ERROR`, state không đổi. Lệnh ném lỗi (không tìm thấy mục, `RangeError`) thì `apply` trả `INTERNAL` (`src/renderer/state/project-store.ts`).

### Snap và lưới khung hình
- Thời điểm của khung n = `round(n·1e6/fps)` µs (`frameToUs`, `src/shared/time.ts`). Cạnh clip lệch lưới 1 µs sau khi trim là bình thường vì `round(n·1e6/30)` không cộng được.
- `alignUs` (`commands/timeline-items.ts`): mọi lệnh đưa vị trí về lưới, **trừ** khi vị trí đúng bằng cạnh (start hoặc end) của mục khác hoặc điểm 0, hoặc khi truyền `lengthUs` và **điểm cuối** `us + lengthUs` đúng bằng một cạnh. Khi đó vị trí giữ nguyên, không làm tròn lại, để clip không để hở hay chồng 1 µs lên hàng xóm (H1 của review P05). Cạnh lấy từ mọi track (`collectEdgesUs`), trừ mục đang kéo. `moveItemCommand` và `placeClipCommand` truyền độ dài; `trimItemCommand` và `splitClipCommand` không truyền.
- Dính mép khi kéo (`snap.ts`): ngưỡng 8 px (`snapContext`, `timeline-actions.ts`), quy ra µs theo mức zoom. Đích gồm cạnh các mục khác, điểm 0 và khung của playhead; gần nhất thắng, cạnh thắng playhead khi hoà. Kéo clip: đầu **hoặc** cuối clip dính, cái nào gần hơn (`snapMoveStartUs`); không dính thì đầu clip về lưới. Có công tắc `snapEnabled`.
- Thả asset từ media bin (`dropAsset`): snap bằng độ dài sẽ được đặt, tức `wholeFramesUs` (số khung nguyên của asset, bỏ khung lẻ ở đuôi, `commands/timeline-commands.ts`), không phải `durationUs` thô; nếu không, asset có độ dài không chia hết cho khung không bao giờ dính sát hàng xóm (M4).
- Trim giữ lại ít nhất 1 khung (`frameToUs(1, fps)`, `commands/trim-command.ts`); khi kéo, UI kẹp vào hàng xóm trước khi commit (`trimBoundsUs`, `drag-math.ts`).
- Quyết định 1 µs: vị trí dính mép được phép lệch lưới 1 µs (PM, 2026-11-15). Export (P08) làm tròn về khung khi biên dịch: `clipOnFrameGrid` làm tròn đầu và cuối clip về chỉ số khung rồi lấy hiệu, nên clip kề nhau lệch 1 µs không hở không chồng. Đã cài ở P08: `clipOnFrameGrid` (`src/shared/export-compiler/frame-grid.ts`) do `compileExport` gọi; một clip ngắn hơn nửa khung bị từ chối bằng `VALIDATION_ERROR` `reason: 'clip-too-short'`. Kiểm bằng `test_export_clip_edges_1us_off_grid_codes_exact` (`tests/integration/export/frame-accuracy.test.ts`, tester đã chạy, đạt).

### Track bị khoá
- Track khoá không nhả mục đi, không nhận mục, không cho trim, không cho thả asset: `commitMove` từ chối khi track nguồn **hoặc** đích khoá; `commitTrim` từ chối khi track của mục khoá; `dropAsset`, `splitSelectedAtPlayhead` và `deleteSelected` cũng từ chối (`timeline-actions.ts`). Thông báo `timeline.notice.locked`.
- Kéo: `startItemDrag` không bắt đầu trên track khoá; `laneAtY` bỏ qua lane khoá nên mục ở lại track gốc (`drag-math.ts`). Lane đọc cờ từ `data-track-locked` (`TrackRow.tsx`).
- Việc khoá được áp ở lớp UI/`timeline-actions`, **không** ở trong lệnh hay store: store không có luật khoá, nên caller gọi thẳng lệnh vẫn sửa được track khoá.

### Cắt (split)
- `splitClipCommand`: `sourceOut(nửa đầu) = sourceIn(nửa sau)`, không lặp hay mất khung. Fade-out và transition đi ra (`fromClipId`) chuyển sang nửa sau; fade-out nửa sau bị kẹp `min(fadeOut cũ, độ dài nửa sau)` (M3), fade-in nửa đầu bị kẹp theo độ dài nửa đầu.
- Mỗi nửa phải dài ≥ 1 khung, dung sai 1 µs: ngưỡng là `minUs - 1` ở cả lệnh và `splitSelectedAtPlayhead` (hai chỗ phải khớp nhau; clip lệch lưới cho nửa `minUs - 1` vẫn trông như 1 khung).
- Cắt tại hoặc ngoài mép cho nửa dài 0 hoặc âm: lệnh không ném, store từ chối `VALIDATION_ERROR`. Nửa dương nhưng ngắn hơn ngưỡng: lệnh ném `RangeError('split leaves a part shorter than one frame')`, `apply` trả `INTERNAL` với `details.cause` là câu cố định này, state không đổi (pin ở `tests/unit/renderer/timeline/timeline-fix-round2.test.ts`). Người dùng không thấy `INTERNAL`: `splitSelectedAtPlayhead` kiểm trước và báo `timeline.notice.splitOutside`.
- Kế hoạch: khi store có kiểu lỗi "edit rejected" thì từ chối này đổi thành `VALIDATION_ERROR` (PM, 2026-11-15); chưa có trong code, đổi mã thì sửa test ghim.

### Thông báo khi bị từ chối
- `run()` (`timeline-actions.ts`): `VALIDATION_ERROR` → khoá `timeline.notice.rejected.<mã vi phạm đầu tiên>`; mọi mã lỗi khác → `timeline.notice.rejected`.
- `rejectNoticeKey` rơi về `timeline.notice.rejected` khi không có mã, mã không rõ, hoặc khoá thiếu ở một trong hai catalog `vi`/`en`. Cả 7 mã ràng buộc (`CLIP_OVERLAP`, `ZERO_LENGTH`, `SOURCE_RANGE_INVALID`, `REF_MISSING`, `TIMELINE_TOO_LONG`, `FADE_TOO_LONG`, `TRANSITION_TOO_LONG`; `src/shared/project/project-constraints.ts`) có khoá ở `locales/vi.json` và `locales/en.json`. Glyph nút track lấy từ `timeline.track.glyph.{muted,locked,hidden}`.

### Kéo (drag)
- Preview ghi thẳng vào style DOM (`transform`/`left`/`width`), không render React khi di chuột (AC-040); khi thả chỉ commit **một** lệnh (một bước undo). Chưa di quá 3 px thì chưa có đích, thả ra không commit.
- Quy tắc kết thúc nằm ở `drag-session.ts` (thuần, test bằng node): `finish` chạy một lần, gỡ listener, trả style (kể cả `data-invalid`), nhả capture rồi mới commit. Esc (phím bắt ở capture phase, `stopPropagation`) và `pointercancel` khôi phục và không commit; `pointerup` commit một lần nếu đã có đích; sự kiện của pointer khác bị bỏ qua.
- `use-timeline-drag.ts`: `pointermove`/`pointerup`/`pointercancel` nghe trên `window`, lọc theo `pointerId`. `lostpointercapture` không huỷ kéo: Chromium có lần nhả capture giữa lúc kéo (quan sát khoảng 1/60 lần chạy e2e; nguyên nhân chưa rõ). Một `pointermove` có `buttons === 0` (nhả chuột ngoài cửa sổ) thì commit đích cuối.
- Chỉ một kéo hoạt động tại một thời điểm (`dragGuard`): pointer khác không bắt đầu được; cùng `pointerId` bấm lại nghĩa là kéo cũ mất `pointerup`, nên kéo cũ bị huỷ (khôi phục style) rồi kéo mới bắt đầu. `setPointerCapture` bọc try/catch để pointer đã mất không giữ guard.
- `TimeRuler.tsx` (kéo playhead) đã chuyển sang cùng mẫu ở P07: lắng nghe `pointermove`/`pointerup`/`pointercancel` trên `window`, lọc theo `pointerId`, `pointermove` có `buttons === 0` thì seek tới đó rồi kết thúc scrub; listener gỡ khi `pointerup`, `pointercancel` hoặc unmount. Nhấn mới kết thúc scrub đang chạy (ngón thứ hai tiếp quản). Mỗi lần scrub kéo theo một seek preview nặng nên không được dựa vào pointer capture. Test: e2e `test_preview_ruler_scrub_follows_the_pointer_off_the_ruler_and_ends_on_a_move_without_buttons` (`tests/e2e/preview/transport.spec.ts`).
- Hook DOM chỉ có e2e (`tests/e2e/timeline/`, gồm `drag-cancel.spec.ts` cho Esc); luật kết thúc có unit test ở `tests/unit/renderer/timeline/drag-session.test.ts`.

## Authentication and authorization
- Không có tài khoản, đăng nhập hay server (BR-007). Không có quyền người dùng.
- Ranh giới tin cậy duy nhất: renderer (không tin) → main (tin). Main chỉ expose channel trong contract, validate payload và path (`docs/SYSTEM_ARCHITECTURE.md` mục bảo mật).
- MVP phân phối ngoài App Store nên không dùng security-scoped bookmark; nếu lên App Store phải thêm (ghi ở MIGRATION_PLAN).

## Error handling
- Lỗi trả qua IPC dạng `AppError {code, message, details?, retryable}`; danh sách mã ở `docs/API_CONTRACT.md`.
- FFmpeg: exit ≠ 0 → `FFMPEG_EXIT_NONZERO`. Main log exit code + lý do đã phân loại + tối đa 20 dòng stderr cuối, đã che path tuyệt đối và chuỗi expression. stderr thô không bao giờ gửi sang renderer: renderer chỉ nhận `AppError` với `details.reason`. Bị signal → `FFMPEG_CRASHED`; không tìm thấy binary → `FFMPEG_NOT_FOUND`. Job lỗi không đổi project (AC-033).
- Watchdog: job không có progress mới trong 60 s → coi là treo, kill, báo `JOB_STALLED` (`details.reason='unknown'`). Ngoài ra mọi lần spawn ffmpeg/ffprobe có thời gian tối đa (job: `timeoutMs ?? max(120 s, 4× thời lượng)`, không quá 6 h (`JOB_TIMEOUT_CAP_MS`); ffprobe 30 s): hết giờ → SIGTERM, sau 2 s SIGKILL, báo `JOB_STALLED` / `MEDIA_PROBE_FAILED` với `details.reason='timeout'` (S-04, phase-04).
- Chặn tài nguyên theo file không tin cậy (audit P04 S-03): nguồn dài hơn 24 h bị từ chối (`MEDIA_UNSUPPORTED`); output của proxy và waveform có trần `-fs` (số liệu ở `docs/API_CONTRACT.md`); job chạm trần là thất bại và file bị bỏ vì ffmpeg thoát 0 sau khi cắt; chỗ trống ổ cache được kiểm lúc xếp job proxy và lại lúc job nhận slot (thiếu ⇒ `DISK_FULL`, không spawn); tối đa 500 job chờ (vượt ⇒ `JOB_RUNNING`).
- Ghi file: luôn file tạm + rename; `ENOSPC` → `DISK_FULL`, `EACCES` → `IO_PERMISSION_DENIED`.
- Renderer: error boundary React; lỗi không bắt được ở renderer → reload cửa sổ, state lấy từ autosave.
- App thoát: `cancelAll()` ở sự kiện `will-quit` (không phải `before-quit`: close guard của renderer có thể huỷ việc thoát khi project chưa lưu, job phải sống tiếp); SIGTERM gửi đồng bộ, file `.part` bị xoá, job mới sau đó bị từ chối. Lúc khởi động main xoá `.part` và file PCM tạm do crash để lại (bỏ qua khoá cache đang có job).

## Configuration and secrets handling
- Runtime: `settings.json` (schema riêng, có giá trị mặc định); không biến môi trường bắt buộc; không secret.
- Build/release: chứng chỉ Developer ID, Apple ID/app-specific password hoặc API key notarize để trong keychain máy build hoặc biến bí mật CI; **không** commit vào repo.
- Đường dẫn FFmpeg: cố định trong bundle; chế độ dev cho phép override bằng biến môi trường chỉ khi `!app.isPackaged`.

## Integrations
| Thành phần | Phiên bản | Ghi chú | Nguồn |
|---|---|---|---|
| Electron | 45.3.0 (Chromium 156.0.8078.96), MIT | Ghim minor; nâng theo bản vá bảo mật | [RS Q6] |
| FFmpeg/ffprobe | 9.0.2 tự build LGPL 2.1+, `h264_videotoolbox`, AAC native, dynamic link | Không libx264/libx265, không `ffmpeg-static` (GPL-3.0, FFmpeg 6.1.1) | [RS Q1-Q2] |
| VideoToolbox | macOS | Encoder H.264 phần cứng, LGPL-safe | [RS Q1] |
| Apple notarization | Developer Program 99 USD/năm | Bắt buộc với Developer ID | [RS Q2] |
| Update feed | Chưa chọn | OQ-008 | — |
| Font | OFL, chưa chọn | OQ-007 | — |
