# Phase 06 — Relink media theo fingerprint

## Context Links
- FR-003 · AC-005, AC-006 · `docs/API_CONTRACT.md` `media:relinkCheck`, `media:relinkSearch`
- `docs/TECHNICAL_DESIGN.md` "Open + relink" · `database/INDEX_STRATEGY.md` (lọc theo `sizeBytes` trước khi hash)
- phase-03 Interfaces (`openProjectFile` → `missingAssetIds`) · phase-04 Interfaces (`computeFingerprint`, `fingerprintKey`, `probeFile`)

## Overview
- Priority P0 · Status pending · Effort S (1 dev, ~3 ngày). Chạy cùng nhóm P07, P08; sau đó dev chuyển sang P13.
- Lát dọc: mở project thiếu media → hộp thoại relink → chọn thư mục (tự khớp mọi asset) hoặc chọn file (khớp/không khớp) → cập nhật asset → `media:ensureDerived`.

## Requirements
- Functional: `media:relinkSearch` quét đệ quy thư mục chọn, lọc theo `sizeBytes`, rồi so `headTailSha256` + `durationUs` (AC-005); `media:relinkCheck` trả `FINGERPRINT_MISMATCH` (`retryable: false`, `details.candidateFingerprint`) khi khác; UI chỉ relink khi người dùng xác nhận lần 2 (AC-006); relink là `EditCommand` (undo được).
- Non-functional: bỏ qua file ẩn và bundle `.app`/`.photoslibrary`; dừng quét sau 20.000 file và báo `unresolved`.

## Interfaces
Consumes: `computeFingerprint`, `fingerprintKey`, `probeFile` (P04); `openProjectFile` (P03, qua `project:open`); `registerHandler`, `isAllowedPath`, `allowPath`, `allowDirectory`, `projectStore`, `EditCommand`, `MediaAsset`, `api`, `launchApp`, `stubDialog` (P01).
Produces:
```ts
// src/main/media/relink-service.ts
checkRelinkCandidate(asset: MediaAsset, candidatePath: string): Promise<Result<{ match: true; candidateFingerprint: Fingerprint }>>
searchRelinkFolder(folder: string, assets: MediaAsset[]): Promise<Result<{ matches: { assetId: string; path: string }[]; unresolved: string[] }>>
// src/renderer/features/relink/relink-commands.ts
relinkAssetCommand(assetId: string, newAsset: Pick<MediaAsset, 'originalPath' | 'relativePath' | 'fingerprint' | 'probe'>): EditCommand
```

## Related Code Files
- Modify (stub P01): `src/main/media/relink-ipc.ts`, `src/renderer/features/relink/index.tsx`.
- Create: `src/main/media/relink-service.ts`, `src/renderer/features/relink/{RelinkDialog.tsx,relink-commands.ts,locales/vi.json,locales/en.json}`, `tests/unit/main/media/relink-service.test.ts`, `tests/unit/renderer/relink-commands.test.ts`, `tests/integration/relink/relink.test.ts`, `tests/e2e/relink/relink.spec.ts`.

## Implementation Steps
Lệnh là script npm do P01 định nghĩa.
1. Test `tests/unit/main/media/relink-service.test.ts` (thư mục tạm, file byte ngẫu nhiên có seed): `test_relinkSearch_moved_5_files_all_matched`, `test_relinkSearch_same_size_different_content_unresolved`, `test_relinkCheck_different_content_returns_FINGERPRINT_MISMATCH_not_retryable`, `test_relinkSearch_skips_hidden_and_app_bundles`. Chạy `npm run test:unit -- tests/unit/main/media/relink-service.test.ts`. Expected: FAIL (chưa có module). Viết `relink-service.ts` (dùng `computeFingerprint`; `durationUs` lấy từ `probeFile` chỉ khi size + hash khớp). Expected: PASS.
2. Nối `relink-ipc.ts`: folder phải qua `isAllowedPath` (đến từ `dialog:pickFolder`); file khớp được `allowPath`.
3. Integration `tests/integration/relink/relink.test.ts` (fixture thật từ P02): `test_relink_project_5_assets_moved_folder_all_relinked_no_missing` (AC-005: lưu project → chuyển 5 file → `openProjectFile` có 5 missing → `searchRelinkFolder` → áp dụng → mở lại: `missingAssetIds` rỗng). Chạy `npm run test:integration -- tests/integration/relink`. Expected: PASS.
4. Test `relink-commands` trong `tests/unit/renderer/relink-commands.test.ts`: `test_relinkAssetCommand_updates_paths_keeps_asset_id_and_undo_restores`. FAIL → viết → PASS.
5. UI `RelinkDialog`: tự mở khi `project:open` trả `missingAssetIds` ≠ []; mỗi asset: "Chọn file", nút "Tìm trong thư mục"; khi `FINGERPRINT_MISMATCH` hiện cảnh báo + nút "Vẫn dùng file này" (lần 2) → `media:import` file đó để lấy probe/fingerprint mới → `relinkAssetCommand` → `media:ensureDerived`.
6. E2E `tests/e2e/relink/relink.spec.ts`: `test_relinkDialog_pick_folder_relinks_5_assets` (AC-005 qua UI, `stubDialog` cho pickFolder), `test_relinkDialog_mismatch_requires_second_confirmation` (AC-006: xác nhận 1 lần → asset vẫn thiếu; lần 2 → đã relink). Chạy `npm run test:e2e -- tests/e2e/relink`. Expected: FAIL trước bước 5, PASS sau.

## Todo List
- [ ] relink-service (test trước) · [ ] IPC · [ ] integration AC-005 · [ ] command + undo · [ ] dialog UI · [ ] e2e AC-005/006

## Success Criteria
- `npm run test:integration -- tests/integration/relink` và `npm run test:e2e -- tests/e2e/relink` PASS; AC-005, AC-006 PASS.

## Risk Assessment
- Thư mục rất lớn (cả ổ đĩa) → giới hạn 20.000 file + lọc size trước; báo tiến độ bằng spinner.
- Trùng fingerprint head/tail (file khác ở giữa) → so thêm `durationUs` (INDEX_STRATEGY Trade-offs).

## Security Considerations
- Chỉ quét thư mục do người dùng chọn qua hộp thoại; không theo symlink ra ngoài thư mục đó.

## Conflict Prevention
- Chỉ ghi `src/main/media/relink-*`, `src/renderer/features/relink/**`, test relink. Không sửa `media-ipc.ts` (P04) hay file của P07/P08.
