# Phase 03 — Project: tạo, lưu/mở atomic, migration, autosave/khôi phục, settings, gần đây

## Context Links
- FR-001, FR-002, FR-029, FR-030 · NFR-008 · AC-001, AC-002, AC-003, AC-004, AC-041, AC-040 (phần mở)
- `docs/API_CONTRACT.md` Project + `settings:*`, `recent:*` · `database/DATABASE_DESIGN.md` · `database/MIGRATION_PLAN.md` · ADR-003
- `docs/TECHNICAL_DESIGN.md` "Open + relink", "Autosave + recovery" · phase-01 Interfaces

## Overview
- Priority P0 · Status pending · Effort M (1 dev, ~1,5 tuần). Song song P04, P05.
- Lát dọc: màn hình bắt đầu → tạo project (16:9/9:16, 30/60) → lưu/mở JSON atomic, validate, migrate → autosave + khôi phục → danh sách gần đây → settings.

## Key Insights
- Hiện chỉ có v1: chuỗi migrate là rỗng, nhưng cơ chế phải chạy được (registry tiêm vào test).
- `missingAssetIds` chỉ kiểm tồn tại file (`originalPath` → `relativePath`); fingerprint/relink là P06.
- File mới hơn app (`schemaVersion` > 1) không được ghi dưới bất kỳ đường nào (AC-003).

## Requirements
- Functional: `project:open/save/autosave/listRecovery/recover/discardRecovery`, `settings:get/set`, `recent:list/remove` đúng contract; backup `<tên>.v<N>.bak.json` trước lần ghi đầu sau migrate; autosave mỗi `autosaveIntervalSec` (mặc định 20, tối đa 30) khi `dirty`; lưu tay thành công → xoá autosave; recent ≤ 20 mục, `exists` thật.
- Non-functional: ghi atomic (tmp → `fsync` → rename); `ENOSPC` → `DISK_FULL`, `EACCES` → `IO_PERMISSION_DENIED`; mở project 200 clip (main) ≤ 1 s để còn ngân sách cho AC-040.

## Interfaces
Consumes (P01): `ProjectV1`, `CURRENT_SCHEMA_VERSION`, `validateProjectV1`, `checkProjectConstraints`, `registerHandler`, `ok`, `fail`, `isAllowedPath`, `allowPath`, `appPaths`, `log`, `projectStore`, `api`, `registerTestHook`, `makeProject`, `launchApp`, `stubDialog`.
Produces:
```ts
// src/main/project/project-file-service.ts
openProjectFile(path: string): Promise<Result<{ project: ProjectV1; migratedFrom?: number; missingAssetIds: string[] }>>
saveProjectFile(path: string, project: ProjectV1): Promise<Result<{ savedAt: string }>>
// src/main/project/atomic-write.ts
writeFileAtomic(path: string, data: string | Uint8Array): Promise<void>
// src/shared/project-migrations/index.ts
MIGRATIONS: Record<number, (doc: Record<string, unknown>) => Record<string, unknown>>   // key = version nguồn
migrateToCurrent(doc: unknown, registry?: typeof MIGRATIONS): Result<{ doc: unknown; from: number }>
// src/main/settings/settings-store.ts
readSettings(): Promise<AppSettings>; writeSettings(p: Partial<AppSettings>): Promise<AppSettings>
DEFAULT_SETTINGS = { schemaVersion: 1, locale: 'vi', cacheLimitBytes: 21474836480, autosaveIntervalSec: 20, defaultQuality: 1 }
// src/renderer/features/project/create-new-project.ts
createNewProject(o: { name: string; aspect: '16:9' | '9:16'; fps: 30 | 60 }): ProjectV1   // 2 video, 2 audio, 1 text, 1 subtitle track
// test hooks (renderer): 'loadProject'(p: ProjectV1), 'getProject'(), 'lastAutosaveAt'()
```

## Related Code Files
- Modify (stub P01): `src/main/project/project-ipc.ts`, `src/main/settings/settings-ipc.ts`, `src/renderer/features/project/index.tsx`.
- Create: `src/main/project/{project-file-service,atomic-write,asset-resolver,autosave-service}.ts`, `src/main/settings/{settings-store,recent-projects}.ts`, `src/shared/project-migrations/index.ts`, `src/renderer/features/project/{StartScreen.tsx,NewProjectDialog.tsx,RecoveryPrompt.tsx,RecentList.tsx,create-new-project.ts,project-actions.ts,use-autosave.ts,use-close-guard.ts,toolbar-actions.ts,locales/vi.json,locales/en.json}`, `tests/fixtures/projects/v1-basic.json`, `tests/unit/main/project/*.test.ts`, `tests/unit/shared/project-migrations.test.ts`, `tests/e2e/project/*.spec.ts`.

## Implementation Steps
Lệnh là script npm do P01 định nghĩa.
1. Test `tests/unit/main/project/atomic-write.test.ts`: `test_atomicWrite_crash_before_rename_keeps_old_file` (giả lập lỗi rename → file cũ nguyên), `test_atomicWrite_enospc_maps_DISK_FULL`. Chạy `npm run test:unit -- tests/unit/main/project/atomic-write.test.ts`. Expected: FAIL (chưa có module). Viết `atomic-write.ts`. Expected: PASS.
2. Test `project-migrations.test.ts`: `test_migrations_v1_fixture_validates_unchanged`, `test_migrations_injected_chain_v0_to_v1_applies_in_order`, `test_migrations_newer_version_returns_PROJECT_SCHEMA_UNSUPPORTED`, `test_migrations_step_throws_returns_PROJECT_MIGRATION_FAILED`. FAIL → viết `migrateToCurrent` → PASS.
3. Test `project-file-service.test.ts` (thư mục tạm): `test_projectService_save_then_open_10clips_3text_20cues_2transitions_deep_equal` (AC-002, dựng bằng `makeProject`), `test_projectService_open_newer_schema_returns_PROJECT_SCHEMA_UNSUPPORTED_file_bytes_unchanged` (AC-003, so sha256 trước/sau), `test_projectService_open_invalid_json_returns_PROJECT_PARSE_ERROR`, `test_projectService_open_moved_project_resolves_relativePath`, `test_projectService_open_missing_media_lists_missingAssetIds`, `test_projectService_first_save_after_migration_writes_bak`, `test_projectService_open_200clips_le_1000ms`. FAIL → viết `project-file-service.ts`, `asset-resolver.ts` → PASS.
4. Test `autosave-service.test.ts`: `test_autosave_write_then_listRecovery_returns_item`, `test_autosave_manual_save_discards_recovery`, `test_autosave_recover_runs_migration_chain`. FAIL → viết → PASS.
5. Test `settings-and-recent.test.ts`: `test_settings_corrupt_file_resets_defaults`, `test_settings_set_autosave_over_30_returns_VALIDATION_ERROR`, `test_recent_list_marks_deleted_file_exists_false` (AC-041), `test_recent_list_capped_20`. FAIL → viết `settings-store.ts`, `recent-projects.ts` → PASS.
6. Nối IPC trong `project-ipc.ts`, `settings-ipc.ts` (`isAllowedPath` cho `path`; mục recent và asset của project vừa mở được `allowPath`). Chạy `npm run test:unit`. Expected: PASS.
7. Renderer: `StartScreen` (Tạo mới / Mở / Gần đây), `NewProjectDialog`, `project-actions.ts` (`dialog:*` → `project:*` → `projectStore.load/markSaved`), phím Cmd+N/O/S/Shift+S, `use-autosave.ts`, `RecoveryPrompt` (khi `project:listRecovery` có mục lúc khởi động), `use-close-guard.ts` (dirty → modal Lưu/Bỏ/Huỷ), test hooks.
8. E2E `tests/e2e/project/new-save-open.spec.ts`: `test_newProject_9x16_30fps_saved_json_has_schemaVersion1_1080x1920_fps30` (AC-001; `stubDialog` cho save; đọc JSON trên đĩa; kiểm canvas preview dọc qua tỉ lệ khung `width < height`), `test_project_reopen_after_restart_deep_equal` (AC-002). Chạy `npm run test:e2e -- tests/e2e/project`. Expected: FAIL trước bước 7, PASS sau.
9. E2E `recovery.spec.ts`: `test_app_sigkill_after_autosave_offers_recovery_loses_le_30s` (AC-004: sửa → chờ `lastAutosaveAt` đổi → sửa thêm → `app.process().kill('SIGKILL')` → mở lại → chấp nhận khôi phục → project có sửa đổi thứ nhất; khoảng autosave đọc từ settings ≤ 30 s). Expected: PASS.
10. E2E `recent.spec.ts`: `test_recentScreen_3_projects_one_deleted_marked_not_found_and_removable` (AC-041). Expected: PASS.

## Todo List
- [ ] atomic write · [ ] migrations · [ ] open/save + asset resolve · [ ] autosave/recovery · [ ] settings/recent
- [ ] IPC · [ ] UI start/new/recovery/close guard · [ ] e2e AC-001/002/004/041

## Success Criteria
- `npm run test:unit -- tests/unit/main/project tests/unit/shared/project-migrations.test.ts` và `npm run test:e2e -- tests/e2e/project` PASS.
- AC-001, 002, 003, 004, 041 có test PASS; thời gian mở 200 clip (main) ≤ 1 s.

## Risk Assessment
- `fsync` thư mục bị bỏ → mất file khi mất điện; test bước 1 + review.
- `beforeunload` chặn đóng app khi test → e2e đặt project sạch trước khi đóng.
- Đồng hồ autosave lệch khi máy ngủ → tính theo thời điểm sửa cuối, không theo interval cố định.

## Security Considerations
- Đường dẫn project/autosave chỉ từ hộp thoại, recent, hoặc `appPaths().autosave` (`isAllowedPath`). Log không ghi nội dung chữ/phụ đề.
- Bổ sung (audit `reports/security-auditor-261113-p01-trust-boundary.md`, owner duyệt 2026-11-13): mọi I/O dùng `resolveAllowed(p, mode)` và đường dẫn nó TRẢ VỀ (không dùng input), mở `O_NOFOLLOW` + `fstat().isFile()`; ghi project/autosave bằng `.part` (`wx`) rồi rename. Gọi `clearGrants()` khi đóng project. Dialog trả đường dẫn chuẩn hoá (`/tmp` → `/private/tmp`) ⇒ relink/recent so theo fingerprint hoặc dạng chuẩn hoá, không so chuỗi thô.
- Bổ sung (code review P01 Re-review 2, M9): `dialog:openProject` hiện chỉ cấp quyền ĐỌC ⇒ `project:open` phải `allowWrite` đúng file project đã validate để Ctrl+S chạy; `recent:list`/mở từ recent: main chỉ cấp quyền cho path có trong danh sách recent do chính main lưu (không tin path từ renderer); file tạm atomic (`.tmp`/`.part`) do main tự suy từ path chuẩn hoá đã cấp quyền ghi, mở `O_EXCL|O_NOFOLLOW` — không cấp quyền rộng cho thư mục. Có test cho cả 3 luồng.
- Đuôi project là `.beto.json` (chủ sản phẩm duyệt 2026-11-14, IPC contract v2): panel macOS không lọc được đuôi nhiều đoạn nên `dialog:openProject`/`saveProject` đã hỏi panel `json` và main ép `.beto.json` (`PROJECT_EXTENSIONS`): mở file `.json` thường ⇒ `{ path: null }`, không cấp quyền; `suggestedName` luôn kết thúc `.beto.json`; panel tự thêm `.json` vào tên trần (`vlog` → `vlog.json`) thì main đổi thành `vlog.beto.json`. `project:open`/`project:save`/recent không được tự nới lại về `.json`.
- Lưu project (audit Re-audit 1, N-01): `ensureExtension` thêm hoặc đổi đuôi (`.json` → `.beto.json`) SAU hộp thoại lưu ⇒ nếu `<tên>.beto.json` đã tồn tại thì macOS không hỏi "Replace?". Handler phải từ chối khi đường dẫn sau khi thêm đuôi đã tồn tại (trừ khi người dùng xác nhận ghi đè), và từ chối đích ghi trùng với một input đang có quyền đọc. Ghi luôn qua `.part` mở `O_EXCL|O_NOFOLLOW` rồi rename (S-06: không giữ chuỗi path cũ rồi ghi theo symlink).

## Conflict Prevention
- Chỉ sửa stub `project-ipc.ts`, `settings-ipc.ts`, placeholder `features/project/index.tsx`; không đụng `src/shared/project/**` (P01) hay `src/main/media/**` (P04).

## Rollback
- Revert MR. File `.beto.json` tạo trong lúc dev là schemaVersion 1 chưa phát hành; không cần migrate ngược.
