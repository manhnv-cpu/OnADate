# Planner — T-069: sửa plan 13b theo security-auditor 2026-12-08 (chỉ sửa plan, không code)

Nguồn: `reports/security-auditor-261208-p13-hardened-runtime-off.md` (S-00..S-08, Q-A/Q-B/Q-C) · quyết định owner 2026-12-08 (chỉ mục P13, "Owner duyệt").
Đã kiểm trong code: template entitlements khi thiếu key `spike/sign/node_modules/app-builder-lib/out/mac/MacTargetHelper.js:146-171`; identity so chuỗi con `out/codeSign/macCodeSign.js:229`; template có `allow-jit`, `allow-unsigned-executable-memory`, `disable-library-validation` (`app-builder-lib/templates/entitlements.mac.plist`); app spike có 23 Mach-O (14 Electron + 2 bin + 7 dylib) ⇒ ngưỡng `checked n ≥ 23`.

## Finding → bước → lệnh kiểm
| Finding | Bước (file) | Test / lệnh | Ngưỡng |
|---|---|---|---|
| S-01 High | 13b/2, 3, 5, 7; D9 chỉ mục | `test_verifyDist_entitlement_disable_library_validation_is_a_violation`, `..._empty_entitlements_output_or_empty_dict_passes`, `..._runtime_flag_allows_only_jit_and_library_validation` (`node --test scripts/release/verify-dist.test.mjs`); `npm run verify:dist -- dist/mac-arm64/BETO.app` | `[entitlements] exit 0`, `checked n ≥ 23`; `codesign -d --entitlements - --xml "<Helper (Renderer).app>" \| rg -c "<key>"` không in gì |
| S-02 Medium | P14 bước 8 | `npm run test:unit -- tests/unit/main/startup-switch-guard.test.ts`; `open -a "$DEST" --args --remote-debugging-port=9222` | FAIL → PASS; sau 5 s `pgrep -x BETO` exit 1, `lsof -nP -iTCP:9222 -sTCP:LISTEN` rỗng |
| S-03 Medium | 13b/8, 9; Risk | `test_installLocalApp_eperm_on_dest_dir_exits_3_and_changes_nothing` | exit 3, không đổi gì; report ghi `DEST` + App Management không bật cho terminal |
| S-04 Medium | 13b/8 | `test_installLocalApp_stale_file_in_old_install_absent_after_install` | file thừa không còn ở `dest`, còn ở backup |
| S-05 Low | 13b/2, 3; D7 chỉ mục | `test_verifyDist_fuse_wire_length_9_reads_first_8_by_index`, `..._fuse_wire_length_below_8_...`, `..._two_sentinels_...`, `..._info_plist_without_asar_integrity_...`, `..._resources_app_dir_or_default_app_asar_...` | PASS; `[fuses]`, `[info-plist]`, `[asar-layout]` exit 0 |
| S-06 Low | 13b/4, 8; D6 | `test_runElectronBuilder_version_with_space_exits_2`, `test_installLocalApp_version_with_slash_exits_2` | exit 2; build gọi electron-builder bằng argv, không shell |
| S-07 Low | 13b/2, 3, 4; 13c/1; D6 | `test_verifyDist_identity_env_not_40_hex_exits_2`, `..._leaf_pin_requirement_uses_identity_hash`, `test_runElectronBuilder_identity_not_40_hex_exits_2`; `BETO_SIGN_IDENTITY=$H npm run verify:dist -- ...` | `[codesign-leaf-pin] exit 0`; trust chỉ Code Signing, cấm `.p12`/`security export` |
| S-08 Low | 13b/8, 9, 10 | `test_installLocalApp_source_failing_verify_exits_1_and_changes_nothing`, `..._rollback_source_failing_verify_exits_1` | `[install-verify] exit 0` ở cài, cập nhật, rollback |
| S-00 (Q-A) | 13c/2-3 (tuỳ chọn, ≤ 30 phút, sau AC-035) | `codesign -dvv dist/option-b/mac-arm64/BETO.app`; `npm run verify:dist -- dist/option-b/...`; mở + preview + export | có `runtime`; exit 0; ffprobe `codec_type=video`; trượt ⇒ giữ D2 |

## File đã sửa (dòng / byte)
- `phase-13b-adhoc-signed-app-build-verify-install.md`: 111 dòng / 20807 byte (trước: 106 / 15194).
- `phase-13-packaging-signing-notarize-update.md`: 57 dòng (D2, D3, D6, D7, D9, hàng 13b, AC-035 dùng `$DEST`, 1 dòng owner).
- `phase-14-i18n-ux-polish-usability-perf.md`: 50 dòng (bước 8 mới, bước cũ 8 → 9; thêm 2 file tạo + `src/main/index.ts` vào Related Code Files).
- `plan.md`: 79 dòng (hàng 13: OWNED 13b thêm `build/entitlements.empty.plist` (+ `option-b` nếu chuyển B), trạng thái).

## Lệch / việc cho phiên chính
- 13b vượt 15 KB (20,8 KB; dưới 200 dòng theo brief). Đã gọn hết phần lặp; phần còn lại là test/lệnh bắt buộc. Xem Q1.
- `plan.md` hàng AC-035 (dòng 52) và P14 bước 7 vẫn ghi `/Applications/BETO.app`; với Q-B có thể là `~/Applications/BETO.app`. Ngoài quyền sửa của lượt này.
- Thư mục plan này không có attestation trong `.claude/state/plan-attestations/` ⇒ không cần re-attest.

## Câu hỏi mở
- Q1 — Tách bước 11 (cert tự ký) + bước 13 (phương án B), cả hai tuỳ chọn, sang `phase-13c-optional-self-signed-cert-and-hardened-runtime-trial.md` để 13b về < 15 KB?
  Khuyến nghị: tách khi 13b bắt đầu (không đổi nội dung, chỉ dời); 13c phụ thuộc 13b bước 9.
  Hệ quả nếu chọn sai: không tách ⇒ dev đọc file 20 KB, dễ bỏ sót; tách ⇒ thêm 1 file + 1 hàng `plan.md`.
  Độ tin cậy: cao.
- Q2 — `-c.mac.hardenedRuntime=true` qua CLI có được electron-builder 26.18.0 hiểu là boolean không (bước 13)?
  Khuyến nghị: giữ; bước 13 kiểm bằng cờ `runtime` trong `codesign -dvv`, không có ⇒ dừng B, giữ D2.
  Hệ quả nếu chọn sai: mất ≤ 30 phút timebox, không ảnh hưởng AC.
  Độ tin cậy: trung bình (chưa chạy).
- Q3 — Guard S-02 chạy sau khi Chromium đã đọc `--remote-debugging-port`; cổng có thể mở trong vài trăm ms trước `app.exit(1)`?
  Khuyến nghị: chấp nhận; chưa có cửa sổ/preload nên không có đích để gắn; P14 bước 8 đo bằng `lsof` sau 5 s.
  Hệ quả nếu chọn sai: còn cửa sổ ngắn không có webContents — rủi ro thực tế không đáng kể.
  Độ tin cậy: trung bình.

## Split 13c (2026-12-08)
PM chốt: Q1 tách; Q2 giữ nguyên bước (cờ `runtime` là đường lùi); Q3 để chủ sản phẩm quyết ở P14, không đổi.
- `phase-13b-adhoc-signed-app-build-verify-install.md`: 103 dòng / 15319 byte (≤ 15360). Bỏ bước 11 (cert) và 13 (B); cổng cuối 12 → 11; gọn Context/Requirements/Risk/Security.
- `phase-13c-optional-self-signed-cert-and-hardened-runtime-trial.md` (mới): 46 dòng / 6690 byte. Bước 1 = cert tự ký (S-07, Q-C), bước 2-3 = thử + quyết định B (Q-A). Phụ thuộc 13b bước 9. Owns `scripts/release/self-signed-cert-runbook.md`, `build/entitlements.option-b.plist`, 3 key `mac.*` của `electron-builder.yml` chỉ khi chuyển B.
- Chỉ mục P13: thêm hàng 13c; tham chiếu "13b bước 11/13" → "13c bước 1 / 2-3".
- `plan.md`: thêm hàng 13c; hàng 13 bỏ `option-b` khỏi OWNED 13b; AC-035/AC-042 và AC-038 dùng `$DEST`. P14 bước 7 dùng `$DEST`.
- Bảng trên đã sửa số bước: S-07 → 13c/1, S-00 (Q-A) → 13c/2-3.
- Còn lại: `plan.md` giờ 80 dòng (giới hạn < 80) và dòng đồ thị phụ thuộc (dòng 33) chưa có `P13b → P13c`. Cả hai nằm ngoài các dòng được phép sửa.

## Fold R-02..R-07 (2026-12-08)
Nguồn: "## Re-check (2026-12-08)" trong `reports/security-auditor-261208-p13-hardened-runtime-off.md` (0 Critical/High). PM chốt Q-D: đưa ngay.
| Mục | Bước | Test / lệnh | Ngưỡng |
|---|---|---|---|
| R-02 | 13b/8 | `test_installLocalApp_leftover_staging_is_removed_before_copy`, `test_installLocalApp_final_rename_failure_restores_old_app` | staging cũ bị xoá trước `copy`; rename cuối lỗi ⇒ bản cũ về `dest`, exit 1 |
| R-03 | 13b/8 | `test_installLocalApp_dest_not_beto_bundle_exits_2_and_changes_nothing` | `basename(dest)` ≠ `BETO.app` hoặc id ≠ `vn.beto.editor` ⇒ exit 2, không đổi gì |
| R-04 | 13b/8 | `test_installLocalApp_staging_failing_verify_exits_1_and_changes_nothing` | `verifySource(staging)` trước 2 lần rename |
| R-05 | 13b/2, 3 | `test_verifyDist_entitlements_codesign_error_is_a_violation`, `test_verifyDist_runtime_flag_with_builder_template_is_a_violation` | codesign exit ≠ 0 = vi phạm; `lstat` không theo symlink; magic thêm `cafebabf` |
| R-06 | 13b/2, 3 | `test_verifyDist_fuse_wire_version_not_1_is_a_violation` | byte version = 1 |
| R-07 | 13c/1 | ghi hash 1 lần vào runbook + report; build bằng giá trị đã ghi | 1 dòng `find-identity`, 40 hex; 2 dòng ⇒ dừng |
| Info | 13c/2 | `npx --no-install electron-builder` | — |
| Q3 + R-01 | P14/8 | 2 điều kiện (đồng bộ ở đầu module trước `whenReady`/`await`; `app.exit(1)`); owner chốt Q-E: khi packaged từ chối mọi switch `-` trừ `-psn_*`; test `test_startupSwitchGuard_packaged_with_any_dash_switch_returns_it` (`--renderer-cmd-prefix=x`, `--utility-cmd-prefix=x`, `--gpu-launcher=x`, `--remote-debugging-port=9222`, `--foo`) + `..._psn_arg_is_allowed` (`-psn_0_123`); smoke `--renderer-cmd-prefix=/usr/bin/true` | `pgrep -x BETO` exit 1 sau 5 s |
- Thêm (theo bảng closure S-03 của re-check): test EPERM giờ gồm cả `rename` bản cũ; `installApp` nhận thêm dep `rename`.
- Đổi interface P14: `blockedStartupSwitches(isPackaged: boolean, argv: string[]): string[]` (thay `hasSwitch`), đầu vào `process.argv.slice(1)`.
- Kích thước: 13b 103 dòng / 15271 byte · 13c 46 dòng / 7121 byte · P14 50 dòng / 8072 byte. 13b gọn bằng cách: bỏ spot check Helper (đã có `[entitlements]`), rút Context/Risk/Security, dùng hàm shell `i()` cho lệnh cài ở bước 9-10.
