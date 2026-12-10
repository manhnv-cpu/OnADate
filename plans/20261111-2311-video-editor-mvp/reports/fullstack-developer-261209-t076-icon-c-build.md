## Summary
- Report: /Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/reports/fullstack-developer-261209-t076-icon-c-build.md
- Phase: 13b (T-076 app icon C) · Plan: plans/20261111-2311-video-editor-mvp · Status: completed
- Tasks: T-076 step 1 RED+check: done · step 2 icns + mac.icon: done · step 3 GREEN: done · step 4 dist / verify:dist / gate:release: done
- Files changed (all within OWNED: yes): build/icon.icns (new, 641906 B); electron-builder.yml (+1: `mac.icon: build/icon.icns`); scripts/release/verify-dist-checks.mjs (+21, new `checkAppIcon`, `REFERENCE_ICON`); scripts/release/verify-dist.mjs (+3, new `app-icon` check, `io.iconReference` override for tests); scripts/release/verify-dist-wiring.test.mjs (good bundle has icon, `app-icon` in CHECKS, 2 new cases, `assertOnlyFails` takes an array); scripts/release/verify-dist-icon.test.mjs (new, 83 lines, 10 tests)
- Typecheck: n/a (.mjs) · Tests: `npm run test:scripts` exit 0, 246 pass / 0 fail (was 234) · Lint: `npm run lint` exit 0 (eslint covers scripts/**/*.mjs) · Not run: nothing skipped
- RED evidence: before impl, `node --test verify-dist-icon.test.mjs` died with `SyntaxError: ... './verify-dist-checks.mjs' does not provide an export named 'checkAppIcon'`; wiring suite 22/25 fail (`[app-icon] exit 0` missing). After `checkAppIcon`, only the asset test `test_buildIcon_repo_asset_...` stayed red (build/icon.icns absent) plus 2 wiring cases (plutil failure now also fails app-icon; test expectation widened). All green after icns + config.
- Contract: new verify-dist check `[app-icon]`: plutil (`/usr/bin/plutil`) reads CFBundleIconFile; must be a plain file name, `.icns` (bare name -> name.icns), exist in Contents/Resources, sha256 == build/icon.icns. Fails closed on plutil error, missing reference, path escape.
- Rulings: (1) bare CFBundleIconFile ("icon") resolves to icon.icns, as macOS does · because electron-builder may write either form · cost if wrong: a bare-name bundle would be rejected, easy to relax. (2) plutil failure/non-JSON now fails `info-plist` AND `app-icon` (both read the same plist) · because failing closed on each is correct · cost if wrong: none, two wiring tests updated to expect both. (3) reference path overridable via `io.iconReference` so wiring tests use a fixture, not the real asset · because tests stay independent of the real icon; a separate test pins the real file (icns magic, header length == size, `mac.icon` in yml).
- Needs outside OWNED: none
- Unblocks: T-076 visual acceptance of the packaged icon; install-local-app can now ship the icon
- Deferred / known gaps: icon rendering in Finder/Dock not eyeballed (no GUI check run). `gate:release` only does clean-out + electron-vite build + check:test-hooks; it does not touch dist/ or run verify:dist.

## Evidence
- `/usr/bin/iconutil -c icns plans/.../icon-c-final/AppIcon.iconset -o build/icon.icns` rc 0.
- Round trip `iconutil -c iconset build/icon.icns -o <scratchpad>/check.iconset` rc 0; sips sizes: 16x16, 32x32 (16@2x), 32x32, 64x64 (32@2x), 128, 256 (128@2x), 256, 512 (256@2x), 512, 1024 (512@2x) = all 10 exact. (PNG bytes differ from the source, iconutil re-encodes; sizes match.)
- sha256 build/icon.icns = `1153d0fd654e7e4d3d8f39628eb702d6cdb0d2f1ce6d91e48b3802677d4ad81e`
- `npm run dist` rc 0 (took the out/ lock itself). App: `/Users/nguyenvanmanh/AI-Workspace/src/OnADate/dist/mac-arm64/BETO.app`, version CFBundleShortVersionString 0.1.0, CFBundleVersion 0.1.0.
- CFBundleIconFile = `icon.icns`; `Contents/Resources/icon.icns` sha256 = `1153d0fd...ad81e` (identical to build/icon.icns, verified with shasum).
- `npm run verify:dist -- dist/mac-arm64/BETO.app` rc 0: 13 checks `exit 0` incl. `[app-icon] exit 0`; `[codesign-leaf-pin] skip` (ad-hoc, no identity).
- `npm run gate:release` rc 0 (last; ends with "no test hooks in .../out").
- dist/app-backup untouched; nothing outside OWNED + scratchpad written; no git, no install.

## Open questions
- Cần xem icon thật trên Finder/Dock (16/32 px variant) trước khi coi T-076 xong? Khuyến nghị: có, mở BETO.app từ dist một lần và nhìn Dock + Finder list view (owner/designer). Hệ quả nếu chọn sai: icon nhỏ có thể mờ/không đọc được mà vẫn qua verify:dist (chỉ chứng minh đúng byte, không chứng minh đẹp). Độ tin cậy: cao.
- Nên thêm `verify:dist` vào `gate:release`? Khuyến nghị: không đổi trong T-076 (ngoài OWNED, package.json cấm); đề xuất ticket riêng nếu muốn. Hệ quả nếu chọn sai: gate vẫn xanh dù dist thiếu icon, phải nhớ chạy verify:dist tay. Độ tin cậy: trung bình.

## T-076 step 5: frozen drill builds (follow-up)
| Copy | CFBundleShortVersionString (= CFBundleVersion) | Resources/icon.icns sha256 | CDHash (`codesign -dvvv`; `-dv` does not print it) |
|---|---|---|---|
| `dist/drill/BETO-0.1.0.app` | 0.1.0 | 1153d0fd654e7e4d3d8f39628eb702d6cdb0d2f1ce6d91e48b3802677d4ad81e | 8a015c4f0dbf74bbb64e69baddfe6207200d1b5e |
| `dist/drill/BETO-0.1.1.app` | 0.1.1 | 1153d0fd654e7e4d3d8f39628eb702d6cdb0d2f1ce6d91e48b3802677d4ad81e | b5c599231e6486483f21440a3e9f3f75df26a547 |
- Both: Identifier vn.beto.editor, Signature adhoc, TeamIdentifier not set. icon sha256 is the same in both and equals build/icon.icns.
- Commands, all rc 0: `ditto dist/mac-arm64/BETO.app dist/drill/BETO-0.1.0.app` (dist/drill did not exist; created with mkdir -p) · `npm run verify:dist -- dist/drill/BETO-0.1.0.app` (13 checks exit 0) · `BETO_BUILD_VERSION=0.1.1 npm run dist` · `npm run verify:dist -- dist/mac-arm64/BETO.app` (13 exit 0) · `ditto` to dist/drill/BETO-0.1.1.app · verify:dist on the copy (13 exit 0).
- dist/mac-arm64/BETO.app is now 0.1.1 (CDHash equals the 0.1.1 copy). The 0.1.0 build is preserved only in dist/drill/BETO-0.1.0.app.
- Not touched: dist/app-backup, /Applications, src/, tests/, package.json. No install-local-app run, no deletes, no git.

## Fix round 1 (review code-reviewer-261209-t076-icon-c-review.md; 0 Critical/High)
- M2: `checkAppIcon` now uses `lstatSync(file, { throwIfNoEntry: false })`; missing -> "missing", symlink or directory -> `Resources/<name> is not a regular file (symlink or directory)` (verify-dist-checks.mjs, 86 lines).
- L1: asset test renamed to `test_buildIcon_repo_asset_is_an_icns_with_matching_header_length_and_wired_in_mac_config`.
- L4: new `test_checkAppIcon_icon_with_same_length_and_one_flipped_byte_fails_on_sha256` (passed straight away, it pins existing behaviour).
- L5: 4 new tests for CFBundleIconFile absolute path, empty string, number, null (code already handled them; green straight away).
- New M2 tests: symlink to identical bytes, and a directory named icon.icns.
- RED: before the code change `node --test verify-dist-icon.test.mjs` = 17 tests, 15 pass, 2 fail: the symlink test (symlink to identical bytes was accepted) and the directory test (readFileSync EISDIR instead of a clear violation). Both green after the lstat change.
- Evidence: `npm run test:scripts` rc 0, 253 pass / 0 fail (was 246); `npm run lint` rc 0; `npm run verify:dist -- dist/drill/BETO-0.1.0.app` rc 0 (13 checks exit 0, `[app-icon] exit 0`, read-only).
- verify-dist-icon.test.mjs is 113 lines. M1 (docs/DEVELOPMENT_GUIDELINES.md) left to docs-manager. dist/**, build/, src/, docs/ untouched; no rebuild, no gate:release.
