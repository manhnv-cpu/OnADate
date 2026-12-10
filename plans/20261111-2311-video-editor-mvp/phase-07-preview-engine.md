# Phase 07 — Preview engine: pool `<video>` proxy, WebGL compositor, Web Audio clock, transport

## Context Links
- FR-013 · NFR-001, NFR-002 · AC-015, AC-016 · R-001, R-003 · ADR-004
- `docs/TECHNICAL_DESIGN.md` "Preview playback" · `database/INDEX_STRATEGY.md` (clip tại t) · báo cáo spike (cách đạt E1/E2, protocol Range)
- phase-01 Interfaces (`activeItemsAt`, stores, `useDerived`) · phase-04 (`beto-media://` proxy)

## Overview
- Priority P0 · Status pending · Effort L (1 dev, ~2 tuần). Song song P06, P08.
- Lát dọc: project có clip → bấm Play → khung ghép nhiều track trên canvas WebGL2 theo đồng hồ audio; seek/scrub; tiếng clip + nhạc trộn qua Web Audio. Tạo các file **pass stub** để P10/P11/P12 cắm hiệu ứng.

## Key Insights
- Đồng hồ chính = `AudioContext.currentTime`; `<video>` chỉ hiệu chỉnh khi lệch > 1 khung (TECHNICAL_DESIGN).
- Crossfade trong preview = 2 clip cùng active trong vùng chồng; stub `transitionStateAt` trả opacity 1 (cắt cứng) cho tới P12.
- Pool preroll clip kế tiếp 1 s trước để không giật ở điểm cắt.
- Golden test (P09) cần chụp khung **ở độ phân giải preset**, không phải kích thước canvas trên màn hình.

## Requirements
- Functional: play/pause/seek/scrub/bước 1 khung; vẽ track video theo `order` (trên phủ dưới), tôn trọng `hidden`; trộn audio clip + track audio; playhead đồng bộ `playbackStore`.
- Non-functional: ≥ 30 fps, rơi khung ≤ 5% (AC-015); seek p95 ≤ 200 ms (AC-016); không rò `<video>` (pool tối đa 2 × số track video + số track audio).

## Interfaces
Consumes (P01): `activeItemsAt`, `buildTimelineIndex`, `timelineDurationUs`, `projectStore`, `playbackStore`, `useDerived`, `registerTestHook`, `ProjectV1`, `Clip`, `Effect`, `TimelineIndex`. (P04): URL `beto-media://` trong `DerivedInfo.proxyUrl`.
Produces:
```ts
// src/renderer/preview-engine/preview-engine.ts
createPreviewEngine(canvas: HTMLCanvasElement): PreviewEngine
PreviewEngine = { setProject(p: ProjectV1, derived: Map<string, DerivedInfo>): void; play(): void; pause(): void;
  seek(us: number): Promise<void>; captureFrame(us: number, width: number, height: number): Promise<string /* PNG data URL */>;
  getStats(): { fps: number; presented: number; dropped: number }; dispose(): void }
// Stub — phase sau sở hữu và thay thân hàm, giữ nguyên chữ ký:
// src/renderer/preview-engine/passes/color-adjust-pass.ts         (P12)
COLOR_ADJUST_GLSL: string            // định nghĩa vec3 colorAdjust(vec3 rgb, vec3 bcs); stub = trả rgb
colorAdjustUniforms(effects: Effect[]): [number, number, number]   // stub = [0, 1, 1]
// src/renderer/preview-engine/passes/transition-pass.ts           (P12)
transitionStateAt(p: ProjectV1, idx: TimelineIndex, clip: Clip, tUs: number): { opacity: number; blackMix: number }  // stub {1, 0}
// src/renderer/preview-engine/passes/overlay-pass.ts              (P10)
OverlayBitmap = { bitmap: ImageBitmap; x: number; y: number; width: number; height: number }   // px theo khung đích
overlayBitmapsAt(p: ProjectV1, idx: TimelineIndex, tUs: number, frame: { width: number; height: number }): Promise<OverlayBitmap[]>  // stub []
// src/renderer/preview-engine/audio/audio-gain-plan.ts            (P11)
clipGainAt(p: ProjectV1, clip: Clip, tUs: number): number   // tuyến tính; stub = 1
// test hooks: 'capturePreviewFrame'(tUs, width, height) → PNG data URL; 'getPreviewStats'(); 'seekAndWait'(tUs) → ms tới khi khung đúng hiện
```

## Related Code Files
- Modify (placeholder P01): `src/renderer/features/preview/index.tsx`.
- Create: `src/renderer/preview-engine/{preview-engine,video-pool,gl-compositor,audio-engine,clock}.ts`, `src/renderer/preview-engine/passes/{color-adjust-pass,transition-pass,overlay-pass}.ts`, `src/renderer/preview-engine/audio/audio-gain-plan.ts`, `src/renderer/features/preview/{PreviewPanel.tsx,Transport.tsx,use-preview-engine.ts,locales/vi.json,locales/en.json}`, `tests/unit/renderer/preview/*.test.ts`, `tests/e2e/preview/*.spec.ts`, `tests/perf/preview-playback.spec.ts`.

## Implementation Steps
Lệnh là script npm do P01 định nghĩa; e2e/perf cần `npm run ffmpeg:build` + `npm run fixtures:gen`.
1. Test `tests/unit/renderer/preview/clock.test.ts`: `test_clock_drift_over_1_frame_requests_video_resync`, `test_clock_drift_under_1_frame_no_resync`. Chạy `npm run test:unit -- tests/unit/renderer/preview`. Expected: FAIL. Viết `clock.ts`. Expected: PASS.
2. Test `video-pool.test.ts` (element giả): `test_videoPool_preroll_next_clip_1s_before_cut`, `test_videoPool_releases_elements_outside_window`, `test_videoPool_source_time_equals_sourceIn_plus_offset`. FAIL → viết `video-pool.ts` → PASS.
3. Viết pass stub (chữ ký đúng mục Interfaces) + test `passes-stub.test.ts`: `test_passStubs_identity_values`. Expected: PASS.
4. `gl-compositor.ts` (WebGL2: texture từ `<video>`, shader gồm `COLOR_ADJUST_GLSL`, opacity + blackMix, vẽ `OverlayBitmap` trên cùng), `audio-engine.ts` (`MediaElementAudioSourceNode` → `GainNode` = `clipGainAt`), `preview-engine.ts` (vòng rAF: `activeItemsAt` → pool → compositor; `captureFrame` vẽ vào framebuffer offscreen kích thước yêu cầu rồi `toDataURL`).
5. UI: `PreviewPanel` (canvas giữ tỉ lệ project), `Transport` (play/pause, thời gian, thanh seek), phím Space / ← / →, nghe `playbackStore`; đăng ký test hooks.
6. E2E `tests/e2e/preview/playback.spec.ts`: `test_preview_seek_shows_frame_code_of_target_frame` (seek tới khung 150 của `coded-1080p30-h264-10s` đã import; chụp 1920×1080; giải mã bằng `decodeFrameCode` từ `scripts/fixtures/frame-code.mjs` = 150 ± 0), `test_preview_upper_track_covers_lower`, `test_preview_hidden_track_not_drawn`. Chạy `npm run test:e2e -- tests/e2e/preview`. Expected: FAIL trước bước 4-5, PASS sau.
7. Perf `tests/perf/preview-playback.spec.ts` (máy chuẩn M2 16 GB): `test_perf_preview_2tracks_1080p30_2audio_60s_fps_ge_28_5_drop_le_5pct` (AC-015, bản chưa có chữ — bản đủ 3 chữ chạy lại ở P14), `test_perf_preview_50_random_seeks_p95_le_200ms` (AC-016, hook `seekAndWait`). Chạy `npm run test:perf -- tests/perf/preview-playback.spec.ts`. Expected: in số đo; PASS theo ngưỡng.

## Todo List
- [ ] clock · [ ] video pool · [ ] pass stubs · [ ] compositor + audio engine + engine
- [ ] preview panel + transport + hooks · [ ] e2e mã khung · [ ] perf AC-015/016

## Success Criteria
- `npm run test:unit -- tests/unit/renderer/preview` và `npm run test:e2e -- tests/e2e/preview` PASS.
- Perf AC-015/016 đạt ngưỡng trên máy chuẩn M2 16 GB (chưa có chữ); số đo ghi cho P14.

## Risk Assessment
- Seek `<video>` không đúng khung (keyframe) → proxy GOP ngắn (P04); seek chờ `requestVideoFrameCallback` có `mediaTime` khớp.
- `MediaElementAudioSourceNode` chỉ tạo được 1 lần/element → pool giữ node theo element.
- WebGL context lost → bắt `webglcontextlost`, dựng lại compositor.

## Security Considerations
- Chỉ nạp URL `beto-media:`; CSP từ P01. `captureFrame` chỉ mở qua test hook (không có ở bản phát hành).

## Conflict Prevention
- Chỉ ghi `src/renderer/preview-engine/**`, `src/renderer/features/preview/**`, test preview. Không sửa store (P01) hay `features/export/**` (P08).

## Next Steps
- P09 dùng hook `capturePreviewFrame`. P10/P11/P12 thay thân các file stub trong `passes/` và `audio/`.
