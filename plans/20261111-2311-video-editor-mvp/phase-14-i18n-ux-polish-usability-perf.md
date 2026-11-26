# Phase 14 — Settings, i18n VI/EN, thông báo lỗi, usability test, perf cuối trên M1

## Context Links
- NFR-001..NFR-003, NFR-012, NFR-013 · AC-038 · bản đầy đủ của AC-008, 010, 015, 016, 030, 036, 040 · OQ-015, OQ-017
- `requirements/BRD.md` OBJ-1 · `reports/brainstormer-261111-video-editor-stack-options.md` §1.4 ("bài dựng chuẩn": 3 clip, trim/split, 1 tiêu đề, SRT, nhạc nền, 1 crossfade, export 1080p) · UC-001
- Báo cáo spike (ngưỡng đã chốt) · `docs/API_CONTRACT.md` Error codes · plan.md AC coverage

## Overview
- Priority P0 · Status pending · Effort M (3 dev × ~4 ngày). Chạy sau P10, P11, P12, P13; không có phase song song.
- Gom phần hoàn thiện: settings, thông báo lỗi có dịch, kiểm i18n, rồi chạy perf đầy đủ (có chữ/cue) trên M1 8 GB, test AV sync 60 phút, và buổi usability 5 người (AC-038).

## Requirements
- Functional: hộp thoại Settings (ngôn ngữ VI/EN, giới hạn cache + dung lượng đang dùng + nút xoá cache, autosave ≤ 30 s, chất lượng export mặc định); mọi `ErrorCode` có câu thông báo VI + EN; cache manager đọc `cacheLimitBytes` từ settings.
- Non-functional: mọi ngưỡng perf đạt theo số đã chốt sau spike; ≥ 4/5 người dùng mới hoàn thành bài dựng chuẩn ≤ 10 phút không hướng dẫn (AC-038).

## Interfaces
Consumes: `readSettings`, `writeSettings` (P03); `getCacheManager` (P04); `t`, `setLocale`, `ErrorCode` (P01); mọi test perf đã có (P04, P05, P07, P08); `runGoldenCase` (P09).

## Related Code Files
- Create: `src/renderer/features/settings/{SettingsDialog.tsx,toolbar-actions.ts,locales/vi.json,locales/en.json}`, `src/renderer/features/notifications/{ErrorToast.tsx,error-messages.ts,locales/vi.json,locales/en.json}`, `tests/unit/renderer/i18n-coverage.test.ts`, `tests/unit/main/cache/cache-limit-from-settings.test.ts`, `tests/e2e/settings/settings.spec.ts`, `testing/usability/{standard-edit-task.md,session-results.md}`.
- Modify (phase trước đã xong, sửa tuần tự): `src/main/cache/cache-manager.ts` (đọc giới hạn từ settings), `src/renderer/app/AppShell.tsx` (gắn toast + settings), `tests/perf/preview-playback.spec.ts` (thêm 3 chữ), `tests/perf/export-time.spec.ts` (thêm 10 chữ + 50 cue), `tests/perf/project-scale.spec.ts` (thêm đo mở project).

## Implementation Steps
Lệnh là script npm do P01 định nghĩa. Perf chỉ trên MacBook Air M1 8 GB.
1. Test `tests/unit/renderer/i18n-coverage.test.ts`: `test_i18n_vi_and_en_key_sets_equal_for_every_feature`, `test_i18n_every_ErrorCode_has_vi_and_en_message`. Chạy `npm run test:unit -- tests/unit/renderer/i18n-coverage.test.ts`. Expected: FAIL (chưa có `error-messages`). Viết `error-messages.ts` + bổ sung key thiếu. Expected: PASS.
2. Test `tests/unit/main/cache/cache-limit-from-settings.test.ts`: `test_cache_evicts_to_settings_limit_after_change`. FAIL → sửa `cache-manager.ts` đọc `readSettings().cacheLimitBytes` khi evict → PASS.
3. UI Settings + ErrorToast; e2e `tests/e2e/settings/settings.spec.ts`: `test_settings_switch_to_en_updates_ui_without_restart`, `test_settings_clear_cache_shows_freed_bytes`. Chạy `npm run test:e2e -- tests/e2e/settings`. Expected: PASS.
4. Perf đầy đủ: thêm 3 text overlay vào `test_perf_preview_2tracks_1080p30_2audio_60s_fps_ge_28_5_drop_le_5pct` (AC-015 đúng mô tả), thêm 10 chữ + 50 cue vào `test_perf_export_5min_1080p30_2tracks_le_target` (AC-030), thêm `test_perf_project_open_200clips_60min_ready_le_3s` (AC-040 mở: từ `project:open` tới timeline vẽ xong). Chạy `npm run test:perf`. Expected: mọi test PASS theo ngưỡng chốt (AC-008, 010, 015, 016, 030, 040).
5. Chạy `BETO_LONG=1 npm run test:integration -- tests/integration/export/av-sync.test.ts` (AC-036) và `npm run test:golden` toàn bộ. Expected: PASS.
6. Kiểm tay: file xuất ở mức Thấp và Cao mở được trong QuickTime (AC-031 phần QuickTime); ghi vào `testing/TEST_REPORT.md`.
7. Viết `testing/usability/standard-edit-task.md` (kịch bản = bài dựng chuẩn ở §1.4 BS, tài nguyên mẫu, không hướng dẫn, đo thời gian từ mở app tới file MP4). Chạy buổi với 5 người chưa dùng app trên M1 8 GB; ghi `session-results.md` (thời gian, hoàn thành có/không, chỗ vướng). Expected: ≥ 4/5 hoàn thành ≤ 10 phút (AC-038). Không đạt → sửa UX theo chỗ vướng (trong phạm vi MVP) rồi chạy lại với 5 người mới.
8. Kiểm toàn bộ: `npm run lint && npm run typecheck && npm run test:unit && npm run test:integration && npm run test:e2e`. Expected: exit 0.

## Todo List
- [ ] i18n coverage + error messages · [ ] cache limit từ settings · [ ] Settings + toast + e2e
- [ ] perf đầy đủ M1 · [ ] AV sync 60 phút + golden · [ ] QuickTime tay · [ ] usability AC-038 · [ ] chạy toàn bộ suite

## Success Criteria
- Mọi AC trong bảng AC coverage của `plan.md` có kết quả PASS ghi trong `testing/TEST_REPORT.md` (tester ghi), kể cả AC-038 với ≥ 4/5 người.

## Risk Assessment
- Perf đầy đủ trượt sau khi có chữ/cue → `performance-engineer` đo nút thắt (raster cache, số `<video>`); sửa trong phase sở hữu file.
- Usability không đạt → vòng sửa UX + test lại tốn ~1 tuần; dùng tuần dự phòng 11-12.
- Tìm 5 người dùng mới đúng persona mất thời gian → PM tuyển từ tuần 8.

## Security Considerations
- Kết quả usability chỉ ghi mã người tham gia, không ghi tên/email; không ghi video màn hình nếu không có đồng ý.

## Rollback
- Revert MR. Settings mới có giá trị mặc định; file `settings.json` cũ đọc lỗi thì reset về mặc định (P03).
