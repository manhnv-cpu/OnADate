# Phase 13b — `.app` ký ad-hoc, `verify:dist`, cài/rollback cục bộ, luồng cập nhật = build lại

## Context Links
- Chỉ mục (D1-D9, AC, rủi ro Gatekeeper/TCC): `phase-13-packaging-signing-notarize-update.md`
- Audit `[A8 S-0x]`: `reports/security-auditor-261208-p13-hardened-runtime-off.md` · finding → bước: `reports/planner-261208-p13b-security-amend.md` · cert tự ký + phương án B: `phase-13c-optional-self-signed-cert-and-hardened-runtime-trial.md`
- Mẫu: `spike/sign/electron-builder.yml` · `scripts/ffmpeg/check-macho-bundle.mjs` · template entitlements: `spike/sign/node_modules/app-builder-lib/out/mac/MacTargetHelper.js:146-171`

## Overview
- Priority P0 · Status done 2026-12-09 (drill chủ sản phẩm; bằng chứng `PROJECT_STATUS.md` T-072) · Effort M (~2 ngày; bất định: TCC, symlink dylib, App Management). Phụ thuộc 13a. Lát dọc: build `.app` ad-hoc → `verify:dist` → cài → mở.

## Requirements
- Functional: build, `verify:dist`, cài/rollback (D3, D5, D6, D9, Q-B, AC-034 bundle, AC-035, AC-042); tag `[A8 S-0x]` nằm ở bước.
- Non-functional: bundle ID `vn.beto.editor`, `productName` BETO; `LSMinimumSystemVersion` 13.0 (NFR-014, D8); không feed update, không secret; version khớp `^\d+\.\d+\.\d+(-[0-9A-Za-z.]+)?$`.

## Related Code Files
- Modify: `package.json:34-35` (scripts), `package.json:37-60` (deps), `package-lock.json`.
- Create: `electron-builder.yml`, `build/entitlements.empty.plist`, `scripts/release/{verify-dist,install-local-app,run-electron-builder}.mjs` + 3 file `.test.mjs` cùng tên. Runbook cert + `build/entitlements.option-b.plist` thuộc 13c.
- Không đụng: `src/**`, `tests/**`, `.github/**`, `vendor/**`.

## Implementation Steps
Gốc repo, máy M2 (macOS 15.7.4); bắt đầu sau khi security-auditor xác nhận 0 Critical/High.
1. `npm install --save-dev --save-exact electron-builder@26.18.0 electron@45.3.0`. Expected: `npm ls electron electron-builder` exit 0; `node -p "require('./package.json').dependencies.electron"` in `undefined`.
2. Test `scripts/release/verify-dist.test.mjs` (chạy được trên Linux CI; tiền tố `test_verifyDist_`):
   - [A8 S-05] `fuse_wire_length_9_reads_first_8_by_index` (sentinel `dL7pKGdnNz796PbbjQWNKmHXBZaB9tsX`, version 1, độ dài 9, 9 byte `0x30`/`0x31`) · [R-06] `fuse_wire_version_not_1_is_a_violation` · `fuse_wire_length_below_8_is_a_violation` · `two_sentinels_is_a_violation` · `missing_sentinel_is_a_violation` · `runAsNode_enabled_is_a_violation` · `info_plist_without_asar_integrity_is_a_violation` · `resources_app_dir_or_default_app_asar_is_a_violation`
   - [A8 S-01] `entitlement_disable_library_validation_is_a_violation` (không cờ `runtime`) · `empty_entitlements_output_or_empty_dict_passes` · `runtime_flag_allows_only_jit_and_library_validation` (+ `get-task-allow` ⇒ vi phạm) · [R-05] `runtime_flag_with_builder_template_is_a_violation` (fixture = 3 key của `app-builder-lib/templates/entitlements.mac.plist`) · `entitlements_codesign_error_is_a_violation` (codesign exit ≠ 0, stdout rỗng)
   - chữ ký: `adhoc_signature_without_identity_env_passes` · `adhoc_signature_when_identity_expected_is_a_violation` · `identifier_other_than_vn_beto_editor_is_a_violation` · [A8 S-07] `identity_env_not_40_hex_exits_2` · `leaf_pin_requirement_uses_identity_hash` (argv có `-R=` + hash identity)
   - `quarantine_xattr_in_listing_is_a_violation` · `min_system_version_not_13_is_a_violation` · `bundle_checks_point_inside_app_not_vendor` (argv 2 checker trỏ `<app>/Contents/Resources`, không `vendor/`)
   `node --test scripts/release/verify-dist.test.mjs`. Expected: FAIL (module chưa có).
3. Viết `verify-dist.mjs`. Mỗi check in `[<tên>] exit <n>`; tổng 0 khi mọi check 0; sai cách dùng (kể cả `BETO_SIGN_IDENTITY` khác 40 hex) exit 2:
   - `codesign-verify` (`codesign --verify --deep --strict --verbose=2 <app>`) · `codesign-identity` (`codesign -dvv`: `Identifier=vn.beto.editor`; `Signature=adhoc` ⇔ `BETO_SIGN_IDENTITY` trống) · `codesign-leaf-pin` (không env ⇒ in `skip`; có ⇒ `codesign --verify --deep --strict -R='certificate leaf = H"<sha1>"' <app>`)
   - `nested-macho` (`codesign --verify --strict` từng file thật trong `Resources/{bin,lib}`; ≥ 7 `.dylib` thật)
   - `entitlements` [R-05]: duyệt bằng `lstat`, không theo symlink; file có 4 byte đầu `cffaedfe`/`cafebabe`/`cafebabf` (in `checked <n>`, n ≥ 23) ⇒ `codesign -d --entitlements - --xml <file>`; exit ≠ 0 ⇒ vi phạm. Không cờ `runtime` ⇒ 0 key; có ⇒ chỉ `cs.allow-jit`, `cs.disable-library-validation`.
   - `info-plist` (`plutil -convert json`: `CFBundleIdentifier` `vn.beto.editor`, `LSMinimumSystemVersion` `13.0`, `ElectronAsarIntegrity["Resources/app.asar"].algorithm` = `SHA256`) · `asar-layout` (có `Resources/app.asar`; không có `Resources/app/`, `Resources/default_app.asar`)
   - `fuses` (`Contents/Frameworks/Electron Framework.framework/Electron Framework`; sentinel đúng 1 lần, byte version = 1 [R-06], byte độ dài ≥ 8; vị trí 0-5, 7 khớp `electronFuses` bước 5)
   - `quarantine` (`xattr -r -l <app>` không chứa `com.apple.quarantine`) · `licence-files` (`Resources/licenses/{ffmpeg/{LGPL-2.1.txt,SOURCE.md,ffmpeg-configure.txt},fonts/OFL-1.1.txt}`) · `no-update-feed` (không `Resources/app-update.yml`) · `scripts/ffmpeg/check-ffmpeg-buildconf.mjs <app>/Contents/Resources/bin/ffmpeg` + `check-macho-bundle.mjs <app>/Contents/Resources` (env bỏ `DYLD_*`)
   Chạy lại lệnh bước 2. Expected: PASS.
4. Test `scripts/release/run-electron-builder.test.mjs` [A8 S-06, S-07; tiền tố `test_runElectronBuilder_`]: `empty_env_gives_adhoc_identity_dash` (argv `--mac dir --arm64 --publish never -c.mac.identity=-`) · `version_with_space_exits_2` (`0.1.1 -c.mac.identity=x`) · `identity_not_40_hex_exits_2` (`BETO Local Signing`). `node --test scripts/release/run-electron-builder.test.mjs`: FAIL (module chưa có). Viết: export `isSafeVersion(v): boolean`, `isSha1Identity(v): boolean`, `electronBuilderArgs(env): string[] | null` (version hợp lệ ⇒ thêm `-c.extraMetadata.version=<v>`); `main` spawn `electron-builder` với `shell: false`, `null` ⇒ exit 2. Sửa `package.json`: `npm run test:scripts`. Expected: exit 0.
```json
"dist": "node scripts/build-tools/with-out-lock.mjs -- npm run dist:unlocked",
"dist:unlocked": "node scripts/build-tools/clean-out.mjs && electron-vite build && npm run check:test-hooks && node scripts/release/run-electron-builder.mjs",
"verify:dist": "node scripts/release/verify-dist.mjs"
```
5. Tạo `build/entitlements.empty.plist` (plist XML, chỉ `<dict/>`): `plutil -convert json -o - <file>` in `{}`. Tạo `electron-builder.yml`:
```yaml
appId: vn.beto.editor
productName: BETO
directories: { output: dist }
electronVersion: 45.3.0
electronDist: node_modules/electron/dist
npmRebuild: false
asar: true
files: [out/**/*, package.json]
extraResources:
  - { from: vendor/ffmpeg/bin, to: bin }
  - { from: vendor/ffmpeg/lib, to: lib, filter: ["*.dylib"] }
  - { from: licenses, to: licenses }
  - { from: vendor/ffmpeg/ffmpeg-configure.txt, to: licenses/ffmpeg/ffmpeg-configure.txt }
mac: { target: [{ target: dir, arch: [arm64] }], category: public.app-category.video, identity: "-",
       hardenedRuntime: false, entitlements: build/entitlements.empty.plist,
       entitlementsInherit: build/entitlements.empty.plist,
       gatekeeperAssess: false, notarize: false, minimumSystemVersion: "13.0" }
publish: null
electronFuses: { runAsNode: false, enableCookieEncryption: true, enableNodeOptionsEnvironmentVariable: false,
                 enableNodeCliInspectArguments: false, enableEmbeddedAsarIntegrityValidation: true,
                 onlyLoadAppFromAsar: true, grantFileProtocolExtraPrivileges: false }
```
6. `npm run dist`. Expected: exit 0, có `dist/mac-arm64/BETO.app`, log có `identityName=-`. Ghi `du -sh` vào report (OQ-014).
7. `npm run verify:dist -- dist/mac-arm64/BETO.app`. Expected: 12 dòng `[...] exit 0` + `[codesign-leaf-pin] skip`. Bundle bị sửa: `T=$(mktemp -d) && ditto dist/mac-arm64/BETO.app "$T/BETO.app" && printf x >> "$T/BETO.app/Contents/Resources/licenses/ffmpeg/SOURCE.md" && npm run verify:dist -- "$T/BETO.app"`. Expected: exit ≠ 0, có `[codesign-verify] exit 1`.
8. Test `scripts/release/install-local-app.test.mjs` (tiền tố `test_installLocalApp_`; thư mục tạm, `copy` = `fs.cpSync`, `rename` = `fs.renameSync`, `isRunning`/`verifySource` giả):
   - `running_beto_refuses_and_changes_nothing` (exit 1) · `existing_app_moved_to_backup_named_by_version_then_new_installed` · `same_version_backup_is_replaced` · `reinstall_from_backup_of_same_version_keeps_source`
   - [A8 S-04] `stale_file_in_old_install_absent_after_install` (file thừa: hết ở `dest`, còn ở backup)
   - [A8 S-08] `source_failing_verify_exits_1_and_changes_nothing` · `rollback_source_failing_verify_exits_1` (`src` trong `backupDir`)
   - [A8 S-03] `eperm_on_dest_dir_exits_3_and_changes_nothing` (`copy`/`rename` bản cũ ném `EPERM`; không đổi gì, không còn staging)
   - [R-02] `leftover_staging_is_removed_before_copy` · `final_rename_failure_restores_old_app` (bản cũ về lại `dest`, exit 1) · [R-03] `dest_not_beto_bundle_exits_2_and_changes_nothing` (`dest` = `~/Applications` hoặc `BETO.app` id khác) · [R-04] `staging_failing_verify_exits_1_and_changes_nothing`
   - [A8 S-06] `version_with_slash_exits_2` (version `../../x`) · `source_without_info_plist_exits_2` · `readBundleVersion_reads_CFBundleShortVersionString`
   `node --test scripts/release/install-local-app.test.mjs`. Expected: FAIL (module chưa có).
   Viết `install-local-app.mjs`: export `readBundleVersion(xml): string | null` (`null` nếu `isSafeVersion` sai), `installApp({ src, dest, backupDir }, { isRunning, verifySource, copy, rename })`. Thứ tự: đang chạy ⇒ 1 · `basename(dest)` ≠ `BETO.app`, hoặc `dest` có mà `CFBundleIdentifier` ≠ `vn.beto.editor`, hoặc version sai ⇒ 2 · `verifySource(src)` sai ⇒ 1 · xoá staging `dest + '.installing'` còn sót · `copy(src, staging)` · `verifySource(staging)` sai ⇒ 1 · có `dest` ⇒ `rename(dest, <backupDir>/BETO-<version cũ>.app)` (trong `backupDir`; trùng `src` ⇒ bỏ bản đang cài) · `rename(staging, dest)`, lỗi ⇒ trả backup về `dest`. `EPERM`/`EACCES` ⇒ exit 3 (gợi ý `~/Applications/BETO.app`), lỗi khác ⇒ exit 1; cả hai xoá staging. `main`: `dest` mặc định `/Applications/BETO.app`, `backupDir=<repo>/dist/app-backup`, `isRunning` = `pgrep -x BETO`, `verifySource` = `codesign --verify --deep --strict` (+ `-R` ghim leaf khi có `BETO_SIGN_IDENTITY`) và `xattr -p com.apple.quarantine` exit ≠ 0 (in `[install-verify] exit <n>`), `copy` = `ditto`; in `[install] <version> -> <dest>; backup <đường dẫn|none>`. Expected: PASS.
9. Cài + smoke (AC-035, Q-B; chủ sản phẩm nhìn). `U="$HOME/Library/Application Support/BETO"`. `i() { node scripts/release/install-local-app.mjs "$@"; }`; `i dist/mac-arm64/BETO.app`; exit 3 ⇒ `mkdir -p ~/Applications && i dist/mac-arm64/BETO.app ~/Applications/BETO.app`. `DEST` = đường dẫn đã cài. Expected: `[install-verify] exit 0`; `npm run verify:dist -- "$DEST"` exit 0; `open "$DEST"`: không có hộp thoại Gatekeeper; `rg -F '"version":"0.1.0","packaged":true' "$U/logs/main.log"` ≥ 1 dòng; `rg -c "renderer failed to load|app protocol read failed" "$U/logs/main.log"` không in gì; About: 0.1.0, FFmpeg 9.0.2, bảng giấy phép. Cuối bước: App Management không bật cho terminal nào; report ghi `DEST` và điều này.
10. Cập nhật (AC-042): trong app 0.1.0 tạo project `ac042`, lưu `~/Movies/ac042.beto.json`, thoát; ghi `shasum -a 256 "$U/settings.json"`. `BETO_BUILD_VERSION=0.1.1 npm run dist && npm run verify:dist -- dist/mac-arm64/BETO.app && i dist/mac-arm64/BETO.app "$DEST"`. Expected: `[install-verify] exit 0`; `dist/app-backup/BETO-0.1.0.app` tồn tại; mở app → log `"version":"0.1.1","packaged":true`; `rg -c ac042.beto.json "$U/recent-projects.json"` ≥ 1; project mở được; sha256 `settings.json` không đổi. Rollback: thoát, `i dist/app-backup/BETO-0.1.0.app "$DEST"` → `[install-verify] exit 0` [A8 S-08], log `"version":"0.1.0","packaged":true`, project mở được. Máy kết thúc ở 0.1.0.
11. Cổng cuối: `npm run lint && npm run typecheck && npm run test:unit && npm run test:scripts && npm run gate:release`. Expected: exit 0.

## Todo List
- [x] bước 1-4 · [x] 5-7 build + verify · [x] 8 install · [x] 9 AC-035 · [x] 10 AC-042 (ghi chú: kiểm chiều 0.1.1→0.1.0, chiều nâng cấp suy từ schema chung) · [x] 11 cổng cuối (T-072, full run 8)

## Success Criteria
- Bước 1-8, 11 đạt Expected; AC-034 (bundle), AC-035, AC-042 đạt ngưỡng ở chỉ mục; report ghi kích thước, `DEST`, App Management.

## Risk Assessment
- **Gatekeeper/TCC/keychain:** xem chỉ mục.
- **App Management [A8 S-03]:** không cấp cho Terminal (postinstall npm sẽ ghi đè được mọi app); lỡ cấp ⇒ tắt ngay, ghi report.
- **D2 ([A8 S-00] Low chấp nhận):** DYLD/debugger ⇒ mượn quyền TCC của BETO; 13c thử B.
- **S-02 residual — chủ sản phẩm chấp nhận 2026-12-09 (phương án A: giữ guard JS-only T-084, không launcher native):** bản đóng gói `dist/drill-p14/BETO-0.1.0.app` (CDHash `df5780065b81e2082342c62e1d8530ae7b6bc8a8`) từ chối mọi switch đã thử, rc 1; `--gpu-launcher`, `--utility-cmd-prefix`, `--remote-debugging-port`, `--remote-debugging-pipe`, `--renderer-cmd-prefix` không có tác dụng. Còn tác dụng trước JS, theo quyền người dùng: `--enable-logging --log-file=<p>` tạo/cắt file về 0 byte, `--user-data-dir=<p>` tạo thư mục rỗng 0700. Lý do: đặt argv trên macOS cần quyền shell cục bộ. Xét lại (⇒ phương án B, launcher argv native) khi: dữ liệu không tin cậy vào argv, nâng Electron (cổng T-098), hoặc chính sách đòi 0 tác dụng phụ. Chưa thử: phần còn lại của danh sách switch Chromium. Bằng chứng: `reports/fullstack-developer-261209-t096-p14-drill-build-and-switch-marker-test.md` (T-096, T-097); quyết định: `reports/project-manager-261209-t099-s02-decision-record.md`.
- **S-02 Q2 — chủ sản phẩm chấp nhận 2026-12-09:** rủi ro còn lại qua biến môi trường, SIGUSR1, DYLD (guard argv không chặn) giữ trong S-01/S-02; cùng lý do và cùng điều kiện xét lại như phương án A.
- **asar thiếu `ajv`** ⇒ main không chạy: `npx --no-install asar list <app>/Contents/Resources/app.asar | rg -c "node_modules/ajv/"` ≥ 1.

## Security Considerations
- [A8 S-08] ad-hoc: `codesign --verify` chỉ bắt hỏng file; bắt giả mạo cần cert + ghim leaf (13c).

## Conflict Prevention
- Song song 11b/12b: chỉ ghi file ở Related Code Files; `dist` giữ khoá `out/`.

## Rollback
- Cấu hình: `npm uninstall electron-builder && npm install --save-prod --save-exact electron@45.3.0`; trả `package.json:34-35` về `"dist": "electron-vite build && npm run check:test-hooks && electron-builder --mac dmg zip --arm64 --publish never"`, `"verify:dist": "bash scripts/release/verify-dist-signing.sh"`, bỏ `dist:unlocked`; xoá `electron-builder.yml`, `build/entitlements.*.plist`, `scripts/release/**`.
- App: `node scripts/release/install-local-app.mjs dist/app-backup/BETO-<bản trước>.app "$DEST"` hoặc kéo `$DEST` vào Thùng rác. userData không bị chạm, `schemaVersion` 1 đọc chung; TCC cũ: `tccutil reset All vn.beto.editor`.
