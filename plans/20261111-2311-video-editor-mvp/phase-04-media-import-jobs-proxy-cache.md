# Phase 04 — Media: job runner FFmpeg, import/probe/fingerprint, proxy CFR, thumbnail, waveform, cache, media bin

## Context Links
- FR-005, FR-006, FR-007 · NFR-007 · R-004 · AC-008, AC-009, AC-010, AC-033 (cơ chế), AC-037 (phần proxy CFR)
- `docs/API_CONTRACT.md` Media, `job:*`, `cache:*`, events · `docs/TECHNICAL_DESIGN.md` "Import + proxy", Error handling · `database/INDEX_STRATEGY.md` (khoá cache) · OQ-006, OQ-017
- phase-01 Interfaces · phase-02 Interfaces (fixture) · báo cáo spike (protocol Range, tham số proxy)

## Overview
- Priority P0 · Status pending · Effort L (1 dev, ~2 tuần). Song song P03, P05.
- Lát dọc: chọn file → `media:import` → ffprobe + fingerprint → asset vào bin ≤ 2 s → job proxy/thumbnail/waveform có tiến độ, huỷ được → cache LRU → renderer đọc qua `beto-media://`.

## Key Insights
- Job runner là lõi dùng lại cho export (P08): huỷ SIGTERM → 2 s → SIGKILL, watchdog 60 s, phân biệt `FFMPEG_EXIT_NONZERO` và `FFMPEG_CRASHED`.
- Proxy theo asset, không theo project: khoá `fingerprintKey` + profile `720p-cfr<fps>-v1`; cạnh ngắn 720, ffmpeg tự xoay theo metadata.
- Audio-only cũng có proxy AAC 48 kHz (`audio-48k.m4a`) để renderer chỉ đọc file trong cache (plan.md D5).

## Requirements
- Functional: lỗi từng file `MEDIA_PROBE_FAILED`/`MEDIA_UNSUPPORTED`/`MEDIA_NOT_FOUND`, file khác vẫn import (AC-009); proxy `fps=<projectFps>` CFR (AC-008, R-004); thumbnail sprite 1 ảnh/s cao 90 px; waveform 100 peak/s; `job:progress` ≥ 1 lần/s; lần mở sau đọc cache, không spawn FFmpeg (AC-010).
- Non-functional: tối đa 2 job derived chạy cùng lúc, export ưu tiên; cache mặc định 20 GB LRU; protocol chỉ phục vụ file dưới `appPaths().cache`, hỗ trợ Range.

## Interfaces
Consumes (P01): `registerHandler`, `sendToRenderer`, `isAllowedPath`, `appPaths`, `log`, `registerMainTestHook`, `MEDIA_SCHEME`, `fromMediaUrl`, `toMediaUrl`, `MediaAsset`, `Fingerprint`, `MediaProbe`, `derived-store` (gọi `media:getDerived`), `ASSET_DRAG_MIME`. (P02): `vendor/ffmpeg/bin`, fixture.
Produces:
```ts
// src/main/ffmpeg/ffmpeg-paths.ts
FfmpegPaths = { ffmpeg: string; ffprobe: string }
resolveFfmpegPaths(): Result<FfmpegPaths>   // packaged: process.resourcesPath/bin; dev: BETO_FFMPEG_DIR | <repo>/vendor/ffmpeg/bin
// src/main/ffmpeg/progress-parser.ts
parseProgressChunk(chunk: string, carry: string): { updates: { outTimeUs: number; speed?: number; done: boolean }[]; carry: string }
// src/main/jobs/job-runner.ts
JobSpec = { kind: JobKind; assetId?: string; bin: 'ffmpeg' | 'ffprobe'; args: string[]; durationUs: number; timeoutMs?: number;  // mặc định defaultJobTimeoutMs(durationUs)
  partPath?: string; outputPath?: string; tempPaths?: string[]; onSuccess?: () => Promise<{ outputPath?: string }> }
JobRunner = { enqueue(s: JobSpec): JobId; cancel(id: JobId): Result<{}>; list(): { jobId: JobId; kind: JobKind; assetId?: string; ratio: number }[]; cancelAll(): Promise<void> }
getJobRunner(): JobRunner
// src/main/media/fingerprint.ts
computeFingerprint(path: string, durationUs: number): Promise<Fingerprint>; fingerprintKey(fp: Fingerprint): string
// src/main/media/probe.ts
probeFile(path: string): Promise<Result<{ kind: 'video' | 'audio'; probe: MediaProbe }>>
// src/main/cache/cache-manager.ts
getCacheManager(): { derivedPaths(key: string, profile: string): { proxy: string; thumbs: string; waveform: string };
  lookup(key: string, profile: string): { proxyPath?: string; thumbsSpritePath?: string; waveformPath?: string } | null;
  record(key: string, bytes: number): void; usage(): { bytes: number; limitBytes: number }; evictToLimit(): Promise<number>; clear(scope: 'proxies' | 'all'): Promise<number> }
// src/main/ffmpeg/ffmpeg-spawn-policy.ts (audit T-014: S-01 rule 3, S-04)
FfmpegFailureReason = 'format-not-whitelisted' | 'invalid-data' | 'no-such-file' | 'permission-denied' | 'filter-graph-error' | 'encoder-error' | 'timeout' | 'unknown'
classifyFfmpegStderr(lines: string[]): FfmpegFailureReason
redactFfmpegStderrTail(lines: string[]): string[]   // ≤ 20 dòng cuối; path tuyệt đối và chuỗi từ ' tới ' kế tiếp (hoặc cuối dòng) → <redacted>
PROBE_TIMEOUT_MS = 30_000
defaultJobTimeoutMs(durationUs: number): number     // max(120_000, 4 * durationUs / 1000)
// main test hooks: 'jobPids'(), 'spawnCount'()
```

## Related Code Files
- Modify (stub P01): `src/main/media/media-ipc.ts`, `src/main/jobs/jobs-ipc.ts`, `src/main/media/media-protocol.ts`, `src/renderer/features/media-bin/index.tsx`.
- Create: `src/main/ffmpeg/{ffmpeg-paths,progress-parser,ffmpeg-spawn-policy}.ts`, `src/main/jobs/job-runner.ts`, `src/main/media/{fingerprint,probe,derived-jobs,media-import-service}.ts`, `src/main/cache/cache-manager.ts`, `src/renderer/features/media-bin/{MediaBin.tsx,MediaBinItem.tsx,import-actions.ts,toolbar-actions.ts,locales/vi.json,locales/en.json}`, `tests/unit/main/{jobs,media,cache}/*.test.ts`, `tests/integration/media/*.test.ts`, `tests/e2e/media/*.spec.ts`, `tests/perf/media-derived.spec.ts`.

## Implementation Steps
Lệnh là script npm do P01 định nghĩa. Integration cần `npm run ffmpeg:build` và `npm run fixtures:gen` trước.
1. Test `tests/unit/main/jobs/progress-parser.test.ts`: `test_progressParser_out_time_us_and_speed_parsed`, `test_progressParser_split_chunk_carries_partial_line`, `test_progressParser_progress_end_sets_done`. `npm run test:unit -- tests/unit/main/jobs`: FAIL → viết parser → PASS. Cùng lượt `tests/unit/main/jobs/ffmpeg-spawn-policy.test.ts` (S-01, S-04; stderr mẫu trong test): `test_ffmpegStderr_not_on_whitelist_classified_format_not_whitelisted`, `test_ffmpegStderr_tail_keeps_last_20_lines_only`, `test_ffmpegStderr_expression_and_abs_path_redacted` (dòng `Error when parsing the expression 'SECRET_LINE_1 top secret` và `/Users/u/a.mp4` ⇒ kết quả không chứa `SECRET_LINE_1` lẫn `/Users/`), `test_defaultJobTimeout_floor_120s_and_4x_duration`. FAIL → viết `ffmpeg-spawn-policy.ts` → PASS.
2. Test `job-runner.test.ts` (binary giả `tests/unit/main/jobs/fake-ffmpeg.mjs`): `test_jobRunner_cancel_ignoring_sigterm_killed_within_2_5s_and_part_deleted`, `test_jobRunner_signal_exit_reports_FFMPEG_CRASHED`, `test_jobRunner_nonzero_exit_error_has_reason_no_stderr_log_has_20_redacted_lines` (stderr: Security Considerations), `test_jobRunner_no_progress_60s_reports_JOB_STALLED` (đồng hồ giả), `test_jobRunner_wall_clock_timeout_sigterm_then_sigkill_reports_JOB_STALLED_timeout` (S-04: fake phát progress mỗi 500 ms, bỏ qua SIGTERM, `timeoutMs: 1000` ⇒ chết ≤ 3,5 s, `details.reason = 'timeout'`), `test_jobRunner_progress_emitted_at_least_every_1s`, `test_jobRunner_export_kind_runs_before_queued_proxy`. FAIL → viết `job-runner.ts` → PASS.
3. Test `fingerprint.test.ts`, `probe.test.ts`: `test_fingerprint_same_bytes_same_key`, `test_fingerprint_size_change_changes_key`, `test_probeParser_r_ne_avg_frame_rate_sets_isVfr`, `test_probeParser_displaymatrix_minus90_sets_rotation_90`, `test_probeParser_no_streams_returns_MEDIA_UNSUPPORTED` (JSON ffprobe mẫu trong test), `test_probeFile_hang_killed_after_30s_returns_MEDIA_PROBE_FAILED_timeout` (S-04; `BETO_FFMPEG_DIR` = thư mục tạm, `ffprobe` = shim gọi `fake-ffmpeg.mjs` treo; đồng hồ giả). FAIL → viết → PASS.
4. Test `derived-jobs.test.ts`: `test_proxyArgs_contains_fps_project_scale_short_side_720_cfr_videotoolbox`, `test_proxyArgs_audio_only_asset_outputs_aac_48k`, `test_waveformPeaks_100_per_second`, `test_derivedJobs_filter_args_named_numeric_no_slash_option_no_test_only_filter` (S-01 rule 4, C-1). FAIL → viết `derived-jobs.ts` → PASS.
5. Test `cache-manager.test.ts`: `test_cache_evicts_least_recently_used_until_under_limit`, `test_cache_clear_with_running_job_returns_JOB_RUNNING`. FAIL → viết → PASS.
6. `media-import-service.ts` + IPC (`media:import`, `media:ensureDerived`, `media:getDerived`, `job:cancel`, `job:list`, `cache:getUsage`, `cache:clear`) + `media-protocol.ts` (Range, từ chối đường ngoài cache root → 404).
7. Integration `tests/integration/media/import.test.ts`: `test_mediaImport_4k_hevc_vfr_proxy_is_cfr_at_project_fps` (AC-008: `ffprobe` proxy → `r_frame_rate == avg_frame_rate == 30/1`, codec h264), `test_mediaImport_corrupt_and_not_media_fail_individually_others_succeed` (AC-009), `test_derived_second_request_hits_cache_no_spawn` (AC-010 phần cache, hook `spawnCount`), `test_proxy_vfr_5min_av_offset_le_1_frame` (AC-037 phần proxy; đo bằng nháy/bíp, helper đơn giản trong test), `test_mediaImport_ffconcat_script_named_mp4_is_rejected` (S-05, xem Security Considerations). Chạy `npm run test:integration -- tests/integration/media`. Expected: FAIL trước bước 6, PASS sau.
8. Integration `protocol.test.ts`: `test_mediaProtocol_range_request_returns_206`, `test_mediaProtocol_path_outside_cache_returns_404`. Expected: PASS.
9. Renderer media bin: danh sách asset (tên, thời lượng, badge VFR/4K, tiến độ job, nút huỷ), nút Import (`dialog:openMedia` → `media:import` → thêm asset bằng `projectStore.apply`), kéo asset ra timeline bằng `ASSET_DRAG_MIME`, kéo-thả từ Finder dùng `registerDroppedFiles` nếu plan.md Q3 được duyệt, `refreshDerived` sau `job:done`.
10. E2E `tests/e2e/media/import.spec.ts`: `test_mediaBin_import_shows_asset_le_2s_with_progress` (AC-008 phần 2 s + có tiến độ), `test_mediaBin_import_corrupt_file_shows_error_app_responsive` (AC-009). Chạy `npm run test:e2e -- tests/e2e/media`. Expected: PASS.
11. Perf `tests/perf/media-derived.spec.ts` (M2 16 GB, clip thật `BETO_REAL_MEDIA_DIR`): `test_perf_proxy_4k_hevc_vfr_60s_le_target` (AC-008, ngưỡng từ báo cáo spike), `test_perf_thumbs_waveform_ready_le_5s` (AC-010). Chạy `npm run test:perf -- tests/perf/media-derived.spec.ts`. Expected: in số đo; PASS theo ngưỡng đã chốt.

## Todo List
- [ ] progress parser · [ ] job runner · [ ] fingerprint/probe · [ ] derived args · [ ] cache LRU
- [ ] import service + IPC + protocol · [ ] integration AC-008/009/010/037 · [ ] media bin UI · [ ] e2e · [ ] perf

## Success Criteria
- `npm run test:unit -- tests/unit/main`, `npm run test:integration -- tests/integration/media`, `npm run test:e2e -- tests/e2e/media` PASS.
- AC-008 (CFR + 2 s), AC-009, AC-010 (cache) PASS; số perf ghi lại cho P14.

## Risk Assessment
- `-fps_mode cfr` + `fps` nhân/bỏ khung làm lệch tiếng ở clip VFR dài → test AC-037 phần proxy ở bước 7.
- VideoToolbox bận khi 2 job + export → giới hạn 2 job, export ưu tiên.
- Tên file có ký tự đặc biệt → luôn spawn mảng args, không shell.

## Security Considerations
- Media không tin cậy chỉ được giải mã trong `ffprobe`/`ffmpeg` (NFR-011). Spawn mảng args, không shell. Protocol từ chối `..` và path ngoài cache; `media:import` từ chối path không qua `isAllowedPath`.
- Bổ sung (audit `reports/security-auditor-261113-p01-trust-boundary.md`, owner duyệt 2026-11-13):
  - `beto-media` handler: `fromMediaUrl` → `resolveAllowed(p,'read')` → mở `O_NOFOLLOW` + `fstat().isFile()`, sai ⇒ 404; chỉ GET/HEAD; đúng 1 byte range (206 + `Content-Range`, 416 `bytes */size`); `Content-Type` theo allow-list đuôi + `X-Content-Type-Options: nosniff`; ACAO `app://beto` + `Vary: Origin`, Origin lạ/`null` ⇒ 403, thiếu Origin ⇒ phục vụ (Electron 45 không gửi); ACAO KHÔNG là rào: handler `app`+`beto-media` chỉ trên session `persist:beto` của cửa sổ chính (audit T-023 S-01); `<video crossorigin="anonymous">`; huỷ stream khi request abort. Không bao giờ `ACAO: null` hay `*`.
  - Spawn ffprobe/ffmpeg: `spawn(absPath, args, {shell:false})`, env tối thiểu, `-nostdin`, mỗi input `-protocol_whitelist file,pipe -format_whitelist <danh sách P02>`, input là đường dẫn tuyệt đối chuẩn hoá, không tiền tố `file:`, timeout wall-clock + SIGTERM→SIGKILL (S-04, xem dưới), kill khi huỷ.
  - Cờ spawn CHÍNH XÁC theo build P02 (báo cáo `fullstack-developer-261113-p02-ffmpeg-lgpl-fixtures.md` Fix round 1): build chỉ có demuxer `mov,mp3,aac,wav,image2,concat,rawvideo` (+ `lavfi`), protocol `file,pipe`. Input media: `-protocol_whitelist file,pipe -format_whitelist mov,mp3,aac,wav`; PNG overlay: `-format_whitelist image2`; nối segment: `-f concat -safe 0 -protocol_whitelist file -format_whitelist concat,mov` (khớp phase-08; concat DEMUXER, không dùng concat protocol; `-safe 0` chỉ cho danh sách app ghi trong `mkdtemp`, không cho media người dùng — S-05). Thêm định dạng nhập = sửa `scripts/ffmpeg/configure-flags.txt` + build lại; gate theo file đó (configure bỏ qua im lặng tên component sai — chỉ danh sách `missing` của gate bắt được).
  - Test bắt buộc: `test_ffmpegArgs_input_named_dash_y_is_passed_as_path`, `test_mediaImport_hls_playlist_named_mp4_is_rejected`. mp3 chưa có fixture thật (LGPL không encode được mp3) ⇒ coi là chưa kiểm tới khi có mẫu.
  - Nợ từ P01 (code review M8): `derived-store` chỉ coi `CACHE_MISS` là rỗng, bọc lỗi `toMediaUrl`, giới hạn map `known`, có test với `api` giả.
- Bổ sung (audit `reports/security-auditor-261114-t014-filters-ssim-m2.md`, owner duyệt 2026-11-14):
  - S-04 (`while(1,1)` treo ffmpeg): MỌI spawn ffprobe/ffmpeg có timeout wall-clock, độc lập watchdog 60 s. Job: `timeoutMs ?? defaultJobTimeoutMs(durationUs)`; `probeFile`: `PROBE_TIMEOUT_MS`. Hết giờ ⇒ SIGTERM → 2 s → SIGKILL, xoá `.part`/tmp; `JOB_STALLED` / `MEDIA_PROBE_FAILED`, `reason='timeout'`. Trần job 6 h, `-fs`, nguồn > 24 h ⇒ `MEDIA_UNSUPPORTED` (owner 2026-11-14).
  - S-05 (ffconcat tên `.mp4` đọc file thư mục con): `test_mediaImport_ffconcat_script_named_mp4_is_rejected` (bước 7). Arrange: `holiday.mp4` = `ffconcat version 1.0\nfile private/secret.mp4` + clip fixture `private/secret.mp4`. Assert: `MEDIA_UNSUPPORTED`, `details.reason = 'format-not-whitelisted'`, args ffprobe có `-format_whitelist mov,mp3,aac,wav`, không asset nào trỏ `secret.mp4`.
  - S-01 rule 4: graph proxy/thumbnail/waveform là hằng trong `derived-jobs.ts`, chỉ chèn số; option luôn dạng `tên=giá trị`, tên khớp `^[a-z][a-z0-9_]*$` (không tiền tố `/`: `/opt=<file>` nạp giá trị từ file), không dùng filter test-only (C-1: `ssim`, `aevalsrc`, `sine`, `testsrc2`, `pan`). Test ở bước 4.
  - Chính sách stderr (S-01 rule 3): main log exit code + `classifyFfmpegStderr` + `redactFfmpegStderrTail` (≤ 20 dòng cuối đã che path tuyệt đối + chuỗi expression; test ở bước 1-2). stderr thô KHÔNG BAO GIỜ gửi renderer: AppError mọi lỗi ffmpeg/ffprobe/job chỉ mang `code`, `message` cố định, `retryable`, `details.reason: FfmpegFailureReason`. Thay quy tắc "50 dòng stderr".

## Conflict Prevention
- Không tạo `src/main/media/relink-*` (P06). Không sửa `derived-store.ts` (P01); chỉ hiện thực channel nó gọi.

## Rollback
- Revert MR; xoá `~/Library/Caches/BETO/` (hoặc `BETO_CACHE_DIR`) vì proxy cũ có thể sai profile. Project không bị đổi (BR-001).
