## Summary
- Report: /Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/reports/fullstack-developer-261113-p02-ffmpeg-lgpl-fixtures.md
- Phase: phase-02-ffmpeg-lgpl-build-and-fixtures · Plan: plans/20261111-2311-video-editor-mvp · Status: completed (2 mục chưa chạy được ở đây: gpg verify, fixture 60 phút, workflow trên runner; xem "Chưa kiểm chứng")
- Tasks: configure-flags+sha256 done · checker (test trước) done · build script done · otool rpath done · frame-code (test trước) done · generate-fixtures+manifest done (trừ `--long` chưa chạy) · licenses done (SOURCE.md còn dòng URL chờ chủ) · workflow viết xong, chưa chạy
- Files changed (all within OWNED: yes): `scripts/ffmpeg/{build-ffmpeg-lgpl.sh,build-ffmpeg-lgpl.test.mjs,configure-flags.txt,ffmpeg-9.0.2.sha256,check-ffmpeg-buildconf.mjs,check-ffmpeg-buildconf.test.mjs}`, `scripts/fixtures/{generate-fixtures,fixture-specs,fixture-builders,fixture-ffmpeg,fixture-verify,frame-code}.mjs` + `{fixture-specs,fixture-builders,frame-code}.test.mjs`, `licenses/ffmpeg/{LGPL-2.1.txt,SOURCE.md}`, `.github/workflows/ffmpeg-build.yml`; output bị ignore: `vendor/ffmpeg/**`, `tests/fixtures/media/generated/**`. Mọi file < 160 dòng.
- Typecheck: n/a (.mjs thuần, không TS) · Tests: `node --test 'scripts/**/*.test.mjs'` exit 0, 33 pass / 0 fail · Lint: không có cấu hình lint cho scripts (P01 sở hữu eslint), không chạy
- RED evidence: xem mục 2 · Contract: `FRAME_CODE_BITS=16`, `encodeFrameCodeRgb`, `decodeFrameCode` (đúng Interfaces); thêm `bandHeight` (export, dùng nội bộ)
- Rulings: 5 dòng trong mục 4 · Needs outside OWNED: không có (xem "alias npm" ở mục Còn lại) · Unblocks: P04, P13 (cần `vendor/ffmpeg` + fixture), P08/P11/P12 (fixture)

## 1. Đã thay đổi
- `configure-flags.txt` (mỗi dòng một cờ, nguồn duy nhất): dòng spike W1 + `--install-name-dir=@rpath` + `--extra-ldflags=-Wl,-rpath,@executable_path/../lib`; script thêm `--prefix=<out>` và ghi `vendor/ffmpeg/ffmpeg-configure.txt`. Không có `--enable-gpl/nonfree/libx26*/libfdk`.
- `build-ffmpeg-lgpl.sh [--out DIR]`: `set -euo pipefail`, không `eval`; tải tarball (curl `--proto =https`), kiểm sha256 với `ffmpeg-9.0.2.sha256` TRƯỚC khi giải nén (lệch: exit 1, xoá file nếu do script tải, giữ nguyên file người dùng cấp qua `BETO_FFMPEG_TARBALL`); build trong `<out>/.work`, log `<out>/build.log`, chép `COPYING.LGPLv2.1` + `LICENSE.md` vào `<out>/licenses/`, dọn `.work`.
- `check-ffmpeg-buildconf.mjs <ffmpeg>` | `--from-stdin` (JSON `{version,buildconf,encoders,filters}`): exit 0 sạch / 1 + JSON `{violations[],missing[]}` / 2 dùng sai hoặc không chạy được binary. Vi phạm: `--enable-gpl`, `--enable-nonfree`, `libx264`, `libx265`, `libfdk` trong buildconf; encoder `libx264/libx265/libfdk_aac` có trong `-encoders`; version ≠ 9.0.2. Bắt buộc: encoder `h264_videotoolbox hevc_videotoolbox aac png`; filter `fps scale pad format setsar xfade fade overlay concat amix afade volume adelay aresample atrim apad ssim signalstats lutyuv hue` (không đòi `eq`, theo OQ-016).
- Fixture: `frame-code.mjs` (16 khối, dải trên 10% chiều cao, đọc theo độ sáng khối giữa, ngưỡng 126 dùng được cả dải 0-255 lẫn 16-235), `fixture-specs.mjs` (bảng tên cố định + `vfrPts`), `fixture-builders.mjs` (mảng args ffmpeg thuần), `fixture-ffmpeg.mjs` (spawn không shell, pump khung có backpressure), `fixture-verify.mjs` (tự kiểm), `generate-fixtures.mjs` (`--long`, `--out`, `BETO_FFMPEG_DIR`).
- `licenses/ffmpeg/LGPL-2.1.txt` (chép từ tarball), `SOURCE.md` (URL bản sao nguồn: "chờ chủ sản phẩm (plan.md Q4 static HTTPS bucket)", không bịa URL).
- `.github/workflows/ffmpeg-build.yml`: `macos-15`, trigger push/PR theo path + `workflow_dispatch`, cache key `ffmpeg-n9.0.2-${{ hashFiles('scripts/ffmpeg/**') }}` path `vendor/ffmpeg`, build khi cache trượt, gate, kiểm otool, `node --test`, sinh fixture. Chưa push/chạy.

## 2. Đã kiểm chứng (lệnh → exit code, chạy sau lần sửa cuối)
RED trước, GREEN sau (log trong scratchpad `.../scratchpad/red{1..7}.txt`, `green{1..7}.txt`):
| Test | RED (trước code) | GREEN |
|---|---|---|
| checker 10 test | 10/10 fail: module checker chưa có (`report null`, exit 1) | 10/10 pass |
| build script 3 test | 3/3 fail: `build-ffmpeg-lgpl.sh: No such file or directory` | 3/3 pass |
| frame-code 7 test | `ERR_MODULE_NOT_FOUND frame-code.mjs` | 7/7 pass (gồm roundtrip mẫu 0..65535 bước 257 + mọi bit đơn + 0x5555/0xaaaa/65535; scale 1080→720 bilinear + dải 16-235 exact) |
| fixture-specs 5 test | `ERR_MODULE_NOT_FOUND fixture-specs.mjs` | 5/5 pass |
| fixture-builders 8 test | `ERR_MODULE_NOT_FOUND`; sau đó 2 lần RED có chủ đích khi thêm regression (xem lỗi 1, 2 dưới) | 8/8 pass |

Hai lỗi thật tìm ra khi chạy generator, mỗi lỗi có test hồi quy đỏ trước:
1. VFR giả: `setpts` đúng nhưng ffmpeg làm tròn timestamp về timebase encoder 1/30 ⇒ ffprobe thấy `r_frame_rate=30/1`, `avg=30/1` (CFR). Sửa: thêm `-enc_time_base filter` (test `..._vfr_fixtures_use_setpts_expr_and_fps_mode_vfr...` RED 5 pass/1 fail → GREEN). Sau sửa 4K HEVC: `r_frame_rate=90000/1`, `avg_frame_rate=5400000/179963`.
2. Âm lượng: `aac -ac 2` upmix mono mất 3 dB (đo `max_volume -22.0 dB` thay vì -20). Sửa: stereo thật (biểu thức hai kênh; `pan=stereo|c0=c0|c1=c0` cho beepflash). Test `..._true_stereo_not_a_minus_3db_upmix` RED 6/2 fail → GREEN. Generator nay tự kiểm RMS −23,01 dBFS ±0,4 (đo thật: −23,0; peak AAC −19,1 do AAC overshoot ~1 dB, WAV peak −20,0).

Lệnh bắt buộc:
- `node --test 'scripts/**/*.test.mjs'` → exit 0 · `ℹ tests 33 · pass 33 · fail 0`. Cũng exit 0 với `node --test scripts/ffmpeg/*.test.mjs scripts/fixtures/*.test.mjs` (33/33).
- Nguyên văn `node --test scripts/ffmpeg/ scripts/fixtures/` → **exit 1** (`Cannot find module '.../scripts/ffmpeg'`): Node 24 coi đối số thư mục là module, không phải thư mục test. Xem Ruling 1.
- `bash scripts/ffmpeg/build-ffmpeg-lgpl.sh` → exit 0, `sha256 ok (8c3850…002e)`, `BUILD_OK`; tải thật từ ffmpeg.org (không dùng cache spike); 2 phút 20 giây (`time`: 410 s user). Cùng sha256 với lần tải của spike ⇒ hai lần tải độc lập khớp.
- `node scripts/ffmpeg/check-ffmpeg-buildconf.mjs vendor/ffmpeg/bin/ffmpeg` → exit 0, `{"violations":[],"missing":[]}`. Chạy thêm trên `--from-stdin` có `--enable-gpl` → exit 1.
- `otool -L vendor/ffmpeg/bin/ffmpeg | rg '@rpath/libavcodec'` → `@rpath/libavcodec.63.dylib`, rg exit 0.
- `otool -l vendor/ffmpeg/bin/ffmpeg | rg -A2 LC_RPATH | rg 'executable_path/../lib'` → `path @executable_path/../lib`, exit 0.
- Thêm: `otool -D libavcodec.63.dylib` = `@rpath/libavcodec.63.dylib`; mọi dylib/exe chỉ phụ thuộc `/usr/lib`, `/System`, `@rpath` (rg lọc ra 0 dòng); `codesign --verify vendor/ffmpeg/bin/ffmpeg` exit 0 (linker ad-hoc ký sẵn, không cần ký lại như spike); `env -i vendor/ffmpeg/bin/ffmpeg -version` chạy; log configure: `License: LGPL version 2.1 or later`.
- `node scripts/fixtures/generate-fixtures.mjs` (không `--long`) → exit 0, 11 file, 4 phút 24 giây. Chạy 2 lần liên tiếp từ thư mục sạch: `cmp manifest.json` **giống từng byte** (sha256 file và hash giải mã video/audio của cả 11 file trùng). Mỗi file có `verified: true` + `checks`.
- Tự kiểm (trong generator, bằng ffprobe/ffmpeg LGPL): mọi khung của 3 clip mã khung giải ra đúng 0..N-1 sau khi scale về 1280x720 trên file H.264/HEVC thật (kể cả 4K VFR); beepflash: đúng khung nháy ở 0, 300, 600…, đủ số khung; corrupt/not-media bị ffprobe từ chối; silent-video không có audio.
- Bước 8: `ffprobe -v error -show_entries stream=codec_name,r_frame_rate,avg_frame_rate -of json …/coded-2160p30-hevc-vfr-60s.mp4` → exit 0, `hevc`, `90000/1` ≠ `5400000/179963`.
- `ruby -ryaml -e 'YAML.load_file(".github/workflows/ffmpeg-build.yml")'` → exit 0 (python3 không có `yaml`, dùng ruby).
- Media ngoài git: `git check-ignore -v` cho `vendor/ffmpeg/bin/ffmpeg` và `tests/fixtures/media/generated/manifest.json` → khớp `.gitignore:12-13` (P01 đã thêm); `git status --short --untracked-files=all` không liệt kê file nào trong `vendor/ffmpeg` hay `tests/fixtures/media/generated`.
- Kích thước: `vendor/ffmpeg` 35 MB, `generated` 25 MB.

## 3. Chưa kiểm chứng
- `gpg --verify` trên `.asc`: máy không có `gpg`, không cài. Chỉ có sha256 (hai lần tải khớp, và khớp giá trị ghim). Ghi rõ trong `SOURCE.md`.
- `beepflash-1080p30-60min.mp4` (`--long`): chưa chạy. Ước lượng ~24 phút (5 phút VFR mất ~120 s ⇒ ~75 khung/s), vượt giới hạn 600 s của lệnh foreground. Builder dùng chung code với bản 30 s/5 phút; AC-036 cần chạy tay một lần trước P08.
- `ffmpeg-build.yml` chưa chạy trên GitHub (chỉ kiểm cú pháp YAML). Chưa thử "cố ý thêm `--enable-gpl` → job đỏ" ở CI; đã có test đơn vị + chạy tay exit 1.
- VideoToolbox trên runner `macos-15` ảo: chưa đo (spike bước 18 vẫn chờ). Bước sinh fixture trong workflow có khả năng đỏ trên runner ảo (phase Risk) ⇒ cần runner tự host.
- macOS 13 / M1 8 GB: chỉ build trên M2, macOS 15; chưa thử chạy binary trên macOS 13 (deployment target mặc định theo SDK, chưa đặt `MACOSX_DEPLOYMENT_TARGET`).
- Không có lint cho `scripts/**` (eslint là của P01).

## 4. Rulings
- Ruling 1: lệnh test dùng glob `node --test 'scripts/**/*.test.mjs'` thay cho `node --test scripts/ffmpeg/ scripts/fixtures/` · because Node 24.15 báo `Cannot find module '.../scripts/ffmpeg'` với đối số thư mục · cost if wrong: alias npm của P01 phải dùng glob; dùng dạng thư mục thì `npm test` đỏ.
- Ruling 2: `--extra-ldflags` (đúng phase) thay `--extra-ldexeflags` của spike, nên cả dylib cũng mang `LC_RPATH @executable_path/../lib` · because phase step 1 ghi rõ; chỉ có tác dụng khi dylib nạp bởi exe ở `Resources/bin` · cost if wrong: nếu host khác (Electron main) dlopen dylib thì rpath đó vô nghĩa nhưng vô hại.
- Ruling 3: `--from-stdin` nhận JSON bốn trường chứ không nhận chuỗi buildconf thô · because phase yêu cầu đưa "buildconf/encoder giả" và checker cần cả `-version`, `-encoders`, `-filters` · cost if wrong: sửa test + 5 dòng parse.
- Ruling 4: `h264_videotoolbox`/`hevc_videotoolbox` tạo fixture với `-b:v` cố định (6M/10M/12M, beepflash 2M) và `+bitexact`, `-map_metadata -1` · because LGPL không có libx264, VideoToolbox cho kết quả tất định trên máy này (đo 2 lần giống từng byte) · cost if wrong: nếu M1 hoặc runner tạo bitstream khác thì hash file đổi; hash giải mã khung vẫn nên giữ, nhưng chưa đo trên máy khác.
- Ruling 5: `vendor/ffmpeg` giữ cả `include/`, `share/`, `lib/pkgconfig` và `.cache/` (tarball, 11 MB) · because `make install` mặc định, tất cả bị ignore; P13 chỉ đóng `{bin,lib,licenses}` · cost if wrong: dư vài MB cache CI (cache key trỏ cả `vendor/ffmpeg`).

## 5. Còn lại / việc cho phase khác
- P01: alias npm `ffmpeg:build` → `bash scripts/ffmpeg/build-ffmpeg-lgpl.sh`; `ffmpeg:check-license` → `node scripts/ffmpeg/check-ffmpeg-buildconf.mjs vendor/ffmpeg/bin/ffmpeg`; `fixtures:gen` → `node scripts/fixtures/generate-fixtures.mjs`; test scripts dùng glob (Ruling 1). Cần dòng ignore thêm: không (đã có `vendor/ffmpeg/`, `tests/fixtures/media/generated/`).
- P04/P08/P11/P12: tên fixture và `manifest.json` (`params`, `sha256`, `streamSha256`) là hợp đồng. Mã khung đọc bằng `decodeFrameCode(gray, w, h)` từ `scripts/fixtures/frame-code.mjs`. Beepflash: nháy trắng đúng khung 0/300/600…, bíp 100 ms đầu mỗi 10 s; bản VFR lệch timestamp tối đa ±13 ms (`VFR_JITTER_TICKS`), thứ tự khung vẫn là chỉ số.
- P13: `vendor/ffmpeg/{bin,lib,licenses}` đã `@rpath`, không cần `install_name_tool` nữa (không phải ký lại do sửa). Chạy lại checker trên bundle.
- Chủ sản phẩm: chốt URL host nguồn (Q4) để điền `SOURCE.md`; gpg verify một lần; chạy `--long` một lần.

## Câu hỏi chưa chốt
1. Có cần runner tự host Apple silicon ngay cho `ffmpeg-build.yml`, hay chấp nhận bước sinh fixture đỏ/bỏ qua trên `macos-15` ảo?
   - Khuyến nghị: tách bước fixture thành job chạy trên runner tự host (hoặc bỏ khỏi runner ảo) khi bước 18 xong; job build + gate vẫn chạy trên `macos-15`.
   - Hệ quả nếu chọn sai: giữ nguyên thì workflow có thể đỏ liên tục vì không có VideoToolbox, ảnh hưởng tín hiệu gate giấy phép (AC-034); tách sớm thì tốn công đợi runner.
   - Độ tin cậy: trung bình (chưa đo VideoToolbox trên runner ảo).
2. Ai chạy `gpg --verify` cho `ffmpeg-9.0.2.tar.xz.asc`, và đưa vào script (bắt buộc) hay chỉ ghi trong SOURCE.md?
   - Khuyến nghị: chạy tay một lần trên máy có gpg, ghi kết quả vào `SOURCE.md`; không bắt buộc trong script (CI không giữ keyring).
   - Hệ quả nếu chọn sai: bỏ qua thì chỉ dựa sha256 (đã khớp qua hai lần tải HTTPS, nhưng cùng một nguồn); bắt buộc trong script thì build dev/CI cần quản lý khóa.
   - Độ tin cậy: cao.
3. Có chấp nhận bản fixture VFR lệch ±13 ms so với lưới 30 fps (bíp và nháy trên `beepflash-1080p30-vfr-5min.mp4` có thể lệch tới 13 ms)?
   - Khuyến nghị: chấp nhận; AC-037 kiểm AV sync ở mức khung (33 ms), ±13 ms nhỏ hơn nửa khung.
   - Hệ quả nếu chọn sai: nếu AC-037 đòi sai số < 10 ms thì phải giảm `VFR_JITTER_TICKS` (một hằng số) và sinh lại.
   - Độ tin cậy: trung bình (chưa đọc ngưỡng AV sync của AC-037 trong phase P08).

---
# Follow-up 1 (T-010, owner approved 2026-11-13)

## 1. Đã thay đổi
- `.github/workflows/ffmpeg-build.yml` tách hai job. `build` (macos-15): cache, build khi trượt, cổng giấy phép `check-ffmpeg-buildconf`, kiểm otool, `node --test 'scripts/**/*.test.mjs'`. `fixtures` (macos-15, `needs: build`, `if: false`): restore cache `actions/cache/restore@v4` cùng key `ffmpeg-n9.0.2-${{ hashFiles('scripts/ffmpeg/**') }}` với `fail-on-cache-miss: true`, rồi `node scripts/fixtures/generate-fixtures.mjs`. Comment trên job: "waiting for P00 step 18: VideoToolbox on virtual macos-15 unverified; owner has not allowed pushing spike/adr-001".
- Không sửa test, `package.json`, `ci-verify.yml`.

## 2. Đã kiểm chứng
- `ruby -ryaml -e 'YAML.load_file(".github/workflows/ffmpeg-build.yml")'` → exit 0; jobs `["build","fixtures"]`, `fixtures.if == false`, `fixtures.needs == "build"`.
- `node --test 'scripts/**/*.test.mjs'` → exit 0, 33 pass / 0 fail / 0 skipped.
- Mục 2 của yêu cầu: không test nào cần `vendor/ffmpeg` hay VideoToolbox lúc chạy. `rg` trong `*.test.mjs` chỉ thấy chuỗi "videotoolbox" dùng làm dữ liệu giả (checker nhận text qua stdin; build-script test chỉ dùng tarball giả cho nhánh sai sha256, `--bogus`, và đọc `configure-flags.txt`; frame-code, specs, builders là hàm thuần). Chứng minh bằng thực nghiệm: đổi tên tạm `vendor/ffmpeg` và `tests/fixtures/media/generated` (đã trả lại), chạy lại → exit 0, 33/33. Vì vậy KHÔNG thêm env guard; không test nào bị ảnh hưởng.

## 3. Chưa kiểm chứng
- Workflow chưa chạy trên GitHub (chưa push theo lệnh).
- `npm run test:scripts` trên ubuntu của P01 chưa chạy ở đây. 3 test của `build-ffmpeg-lgpl.test.mjs` gọi `bash`, `shasum`, `awk`; macOS có sẵn, ubuntu runner thường có `shasum` (gói perl) nhưng tôi không xác minh. Nếu thiếu, test sha256 sẽ đỏ (không phải im lặng).

## 4. Còn lại
- Bật job `fixtures`: bỏ `if: false` khi spike bước 18 xác nhận VideoToolbox trên `macos-15` hoặc đổi `runs-on` sang runner tự host M1.
- Câu hỏi 3 (độ lệch VFR ±13 ms) ĐÃ ĐÓNG: AC-037 cho phép lệch AV ≤ 1 khung (33 ms) ⇒ PM chấp nhận jitter ±13 ms (`VFR_JITTER_TICKS = 1200`), giữ nguyên.
- Còn mở: câu hỏi 1 (runner tự host cho fixture, nay đã xử lý bằng job tắt) và câu hỏi 2 (gpg verify một lần): Khuyến nghị: chạy tay một lần trên máy có gpg rồi ghi vào `SOURCE.md`; Hệ quả nếu chọn sai: chỉ dựa sha256, rủi ro thấp nhưng chưa có chữ ký; Độ tin cậy: cao.

---
# Fix round 1 (T-010, owner approved 2026-11-13): code-reviewer H1, M1-M7 and security S-05

## 1. Đã thay đổi (all within OWNED; no git, `package.json`/`ci-verify.yml` untouched)
- H1 + M1 + M2, gate is now an allow-list and is tested on the binary path:
  - `check-ffmpeg-buildconf.mjs` (CLI) + new `buildconf-rules.mjs` (pure rules) + new test helper `buildconf-test-fixtures.mjs`.
  - `-buildconf` flags must equal `configure-flags.txt` plus exactly one `--prefix`; missing or unexpected flag = violation. Empty buildconf = violation (was exit 0).
  - Explicit violations for `--enable-gpl`, `--enable-nonfree`, `--enable-version3` (LGPL 2.1 only), `--enable-static`, `libx264`, `libx265`, `libfdk`. `--enable-shared` and `--disable-static` come from the allow-list.
  - New `ffmpeg -L` check: must contain "GNU Lesser General Public" and "version 2.1".
  - stdin input is validated (all 7 fields must be strings, else exit 2 without a stack trace).
  - New test file `check-ffmpeg-binary-path.test.mjs` uses a stub executable in a temp dir.
- S-05 build + gate, in `configure-flags.txt`:
  - `--disable-demuxers --enable-demuxer=mov,mp3,aac,wav,image2,concat,rawvideo`
  - `--disable-protocols --enable-protocol=file,pipe`
  - `--disable-indevs --enable-indev=lavfi --disable-outdevs`
  - `--disable-filter=movie,amovie`
  - The checker derives the allowed demuxers/protocols from the same file (single source of truth). It fails on any listed demuxer or protocol outside the list (hls, dash, rtsp, matroska, http, https, tcp, rtmp all covered), on `movie`/`amovie` in `-filters`, and reports `missing` for an allowed demuxer that did not get built.
  - Import formats come from `src/main/dialog/dialog-ipc.ts` (`mp4 mov m4v mp3 m4a aac wav`); `requirements/FRD.md` does not enumerate formats. No matroska.
- M5 in `configure-flags.txt`: `--disable-autodetect --enable-zlib` (videotoolbox/audiotoolbox kept; appkit, avfoundation, coreimage, bzlib, iconv, securetransport dropped), `--extra-cflags=-mmacosx-version-min=13.0`, `--extra-ldflags=-mmacosx-version-min=13.0`. The script exports `MACOSX_DEPLOYMENT_TARGET=13.0` and records toolchain + SDK in `ffmpeg-configure.txt`.
- M3 + M4 in `build-ffmpeg-lgpl.sh`:
  - Download goes to `.part`, is sha256-verified, then `mv`. Bad bytes are never cached; our own bad cache is deleted, a user tarball is never deleted.
  - `--out` is refused (exit 2) if it is non-empty and lacks `.beto-ffmpeg-out`, which the script writes.
  - Build runs in `<out>/.work`, `make install DESTDIR=<stage>` (prefix still `<out>`), and is swapped in only on success. `ffmpeg-configure.txt` is written after success. An EXIT trap removes `.work` and prints the log tail.
- M6 in `fixture-ffmpeg.mjs`: `make()` errors now kill the child and reject `run()`. `run()` has `timeoutMs` (default 30 min), single-settle, and `fullStderr`. `generate-fixtures.mjs` passes `max(10 min, 2 s per media second)` for encodes.
- M7: new `fixture-audio-check.mjs` (`parseSilenceEvents`, `checkBeepPattern`, `checkBeepAudio`) wired into `verifyFixture` for beepflash: one beep per 10 s, silence starts at 10k+0.1 s, ends at 10(k+1) s, ±0.06 s.
- `licenses/ffmpeg/SOURCE.md` updated with the new configure line and the restrictions.
- Not touched, because not requested: M8 (manifest host info and delete-at-start), M9 (action SHA pins), the Low items. Still open.

## 2. Đã kiểm chứng (command → exit code)
RED then GREEN (scratchpad `fr-red1..3.txt`, `fr-green1..3.txt`):
| Area | RED | GREEN |
|---|---|---|
| gate rules + stub-binary tests | 34 tests, 16 pass / 18 fail (empty buildconf, version3, static, hls, http, movie, -L, missing flags, stdin validation, stub tests) | 34/34 |
| build script (marker, previous build kept, `.part`, deployment target) | 3 of 7 fail (the "no marker" test even started a real build of the temp dir, 94 s: the old script `rm -rf`'d `--out`) | 7/7 |
| `run()` stub-child tests | `make` throwing: hang (test cancelled at 5 s); never-exiting child: hang; `fullStderr`: fail | pass |
| beep audio check | `ERR_MODULE_NOT_FOUND` | pass |
- Total after all fixes: `node --test 'scripts/**/*.test.mjs'` → exit 0, `tests 72 · pass 72 · fail 0 · cancelled 0 · skipped 0`. All files < 200 lines.
- H1 mutations of the reviewer, re-run on scratch copies of `scripts/ffmpeg`, `check-ffmpeg-binary-path.test.mjs` only:
  - Mutation A (`buildconf: ''` in `collectFromBinary`): exit 1, pass 4 / fail 2.
  - Mutation B (`-buildconf` replaced by `-version`): exit 1, pass 4 / fail 2.
  - Both were green before the fix.
- Rebuild: `bash scripts/ffmpeg/build-ffmpeg-lgpl.sh` → exit 0, 1m37s, `sha256 ok`, `BUILD_OK`. It swapped over the previous build; `vendor/ffmpeg/.beto-ffmpeg-out` was created by hand once (the old build had no marker).
- Gate on the new build: `node scripts/ffmpeg/check-ffmpeg-buildconf.mjs vendor/ffmpeg/bin/ffmpeg` → exit 0, `{"violations":[],"missing":[]}`.
  - The gate caught a real mistake on the first rebuild (exit 1, `missing: ["demuxer:png_pipe"]`): configure silently ignores unknown component names in `--enable-demuxer=` (`png_pipe` is really `image_png_pipe`). I dropped it (PNG overlays are read as files through `image2`) and rebuilt.
- `vendor/ffmpeg/bin/ffmpeg -hide_banner -demuxers | rg -w hls` → empty, rg exit 1.
  - Demuxers listed: aac, concat, image2, lavfi, mov, mp3, rawvideo, wav. Protocols listed: file, pipe.
  - `movie`/`amovie` absent from `-filters`; `lutyuv`, `hue` present.
- `otool -l vendor/ffmpeg/bin/ffmpeg | rg -A4 LC_BUILD_VERSION` → `minos 13.0` (sdk 15.5), exit 0. ffprobe and all 7 dylibs: `minos 13.0` (8 files, 1 distinct value).
- Dependencies: `otool -L` of ffmpeg, ffprobe and every dylib → 0 paths outside `/usr/lib/`, `/System/`, `@rpath/` (rg exit 1).
- `otool -L … | rg '@rpath/libavcodec'` → exit 0; `LC_RPATH @executable_path/../lib` → exit 0; `codesign --verify` → exit 0.
- S-05 at runtime on the new build:
  - An HLS playlist named `.mp4` pointing to a local file: `moov atom not found`, exit 183.
  - A concat list with an `http://` entry: `Protocol not found`.
  - `-f lavfi -i movie=…`: filter parse error.
  - PNG overlay through `image2`, m4a/wav decode, concat demuxer with `-c copy`, and `-protocol_whitelist file,pipe -nostdin`: all exit 0.
- M4 failure semantics, experiment in scratchpad with a deliberately bad flag:
  - Build exits 1 and prints the log tail.
  - Previous `bin/ffmpeg` stays intact, `ffmpeg-configure.txt` unchanged, `.work` removed.
- Fixtures: `node scripts/fixtures/generate-fixtures.mjs` → exit 0, 11 files, 4m24s; second run exit 0 (4m30s) and `cmp manifest.json` identical (file sha256 and decoded-stream hashes), 11 × `verified: true`, 0 false.
  - Beepflash now also self-checks the audio (30 s and 5 min clips pass).
  - Negative controls of the beep check on real files:
    - `coded-1080p30` (continuous sine) → fails ("expected 1 beeps, got 0").
    - `sine-1khz-10s.wav` → fails.
    - `silent-video` (no audio) → fails.
    - `beepflash-30s` claimed as 300 s → fails ("expected 30 beeps, got 3").
- `ruby -ryaml -e 'YAML.load_file(".github/workflows/ffmpeg-build.yml")'` → exit 0 (workflow unchanged this round; cache key changes automatically because `scripts/ffmpeg/**` changed).
- `git status --short --untracked-files=all | rg 'tests/fixtures|vendor/ffmpeg'` → empty; `package.json` is P01's untracked file, untouched by me.

## 3. Chưa kiểm chứng
- `mp3` demuxer is enabled but not exercised: the LGPL build has no MP3 encoder, so there is no mp3 fixture. Raw `aac` (ADTS) demuxer likewise only enabled. AC-009 tests for unsupported formats (mkv, webm) are P04's job.
- Re-gating in CI and the `fixtures` job: workflow still not run on a runner; the `build` job step list is unchanged (it does not yet check `minos` or the dependency allow-list; the reviewer's Low items stay open).
- `--long` 60 min fixture: not run (about 24 min, over the 600 s limit); its audio now has a beep self-check that has only been run on the 30 s and 5 min clips. The M6 timeout for it is 2 h by formula.
- Other file-reading filters remain built: `lut3d`, `haldclut`, `sendcmd`, `asendcmd`, `sofalizer` read a file named in their options. Only `movie`/`amovie` were disabled as requested.
- macOS 13 execution itself: `minos 13.0` is verified, running on a macOS 13 machine is not.
- Side effect to disclose: I ran `pkill -f "node -e"` once to stop my own hung test children; it could also have killed another process on the machine whose command line contains `node -e`.

## 4. Còn lại, runtime flags for P04/P08 (PM: copy into phase files)
Build-time restrictions are done; these are the runtime defences S-05 asks for. All verified to exit 0 on the new build with a normal mp4 (`-protocol_whitelist file,pipe -nostdin`).
1. Every `ffmpeg`/`ffprobe` spawn: `spawn(absPath, args, { shell: false })`, `-nostdin -hide_banner`, canonical absolute paths only; pass `file:<abs path>` when a name could look like an option or protocol.
2. Every media input (`-i`): `-protocol_whitelist file,pipe -format_whitelist mov,mp3,aac,wav` (`mov` also matches the mp4/m4a aliases). PNG text overlays: `-format_whitelist image2`. Segment export concat list: `-f concat -safe 0 -protocol_whitelist file -format_whitelist concat` for the list, nested inputs keep `mov`. Use the concat demuxer, never the concat protocol (not built).
3. Output: explicit `-f mp4`, write `<name>.part` then rename, `-n` unless overwrite; kill on cancel and a wall-clock timeout.
4. Filtergraph from file via `-/filter_complex <file>`, built from numbers, indices and the filter-name allow-list only.
5. Adding an input format later = edit `scripts/ffmpeg/configure-flags.txt` (`--enable-demuxer=…`), rebuild; the gate follows the file automatically. Beware: configure silently ignores unknown demuxer names (the `png_pipe` case), the gate's `missing` list is the only check.
6. Tests to add in P04: `test_ffmpegArgs_input_named_dash_y_is_passed_as_path`, `test_mediaImport_hls_playlist_named_mp4_is_rejected` (the second now passes at the binary level: ffprobe rejects it with `moov atom not found`).

## Câu hỏi chưa chốt
1. Disable the other file-reading filters (`lut3d`, `haldclut`, `sendcmd`, `asendcmd`, `sofalizer`) too?
   - Khuyến nghị: yes for `sendcmd`/`asendcmd`/`lut3d`/`haldclut`/`sofalizer` unless P12 uses LUT files; it is one flag and the gate follows the file only for demuxers/protocols, so also add them to `FORBIDDEN_FILTERS` in `buildconf-rules.mjs`.
   - Hệ quả nếu chọn sai: if kept, a future string reaching a filter option can read local files; if disabled and P12 needs LUTs, P12 must re-enable one filter.
   - Độ tin cậy: trung bình (I did not read P12's color design beyond `lutyuv`/`hue`).
2. Should the `build` job also assert `minos 13.0` and the dependency allow-list (reviewer Low), and should M8/M9 be fixed in round 2?
   - Khuyến nghị: yes to both, small edits to `ffmpeg-build.yml` and `generate-fixtures.mjs`; do before the first CI run.
   - Hệ quả nếu chọn sai: a runner with Homebrew or a newer SDK could ship a binary that needs macOS 15 without CI noticing; unpinned actions can change under the licence gate.
   - Độ tin cậy: cao.
3. Is an `mp3` import test needed before P04 relies on it?
   - Khuyến nghị: add a tiny real MP3 sample to the fixture list only if the owner provides one (the LGPL build cannot encode it); until then treat mp3 as untested.
   - Hệ quả nếu chọn sai: an mp3 import bug is found late (P04/P11).
   - Độ tin cậy: trung bình.

---
# Fix round 2 (T-010, owner approved 2026-11-13): file-reading filters, Mach-O check, SHA pins, manifest provenance

## 1. Đã thay đổi (all within OWNED; no git, `package.json`/`ci-verify.yml` untouched)
- Filters: `--disable-filter=movie,amovie,lut3d,haldclut,sendcmd,asendcmd,sofalizer` in `scripts/ffmpeg/configure-flags.txt`; the same five new names plus the old two in `FORBIDDEN_FILTERS` (`buildconf-rules.mjs`). All required filters (incl. `lutyuv`, `hue`) untouched.
- New `scripts/ffmpeg/check-macho-bundle.mjs [bundle-dir]` (default `vendor/ffmpeg`, env `OTOOL` overrides the tool): for every real file in `bin/` and `lib/*.dylib` (symlinks skipped) it requires `minos 13.0`, every `otool -L` dependency in `/usr/lib/`, `/System/` or `@rpath/`, and `LC_RPATH @executable_path/../lib` on executables. Exit 0, 1 with `{checked, violations[]}`, 2 on usage or an unreadable bundle.
- `.github/workflows/ffmpeg-build.yml`:
  - The `build` job's old grep-based otool step is replaced by `node scripts/ffmpeg/check-macho-bundle.mjs vendor/ffmpeg` (it also covers the rpath).
  - All 6 `uses:` pinned to 40-char SHAs with a version comment: `actions/checkout@11d5960a…7262 # v4.4.0`, `actions/setup-node@49933ea5…0020 # v4.4.0`, `actions/cache@0057852b…0830 # v4.3.0` and `actions/cache/restore@0057852b…0830 # v4.3.0`. The SHAs came from `git ls-remote https://github.com/actions/<repo> refs/tags/<tag>`. The tags are lightweight (no peeled entry), so the listed SHA is the commit.
- M8: `generate-fixtures.mjs` deletes `manifest.json` right after parsing arguments (before locating ffmpeg), and the manifest (`schema: 2`) now records `host` (`os`, `kernel`, `arch`, `chip`), `ffmpeg`, `encoders` and a `notes` string. New `fixture-host.mjs` holds the pure parts. The header comment and `notes` say consumers rely on `params` + the self-checks, not on sha256 across machines.
- `licenses/ffmpeg/SOURCE.md` configure line and restrictions updated.

## 2. Đã kiểm chứng (command → exit code)
- RED then GREEN (`scratchpad/r2-red1.txt`, `r2-green1.txt`): first run 77 tests, 72 pass / 5 fail (new filter rule, flags contract, Mach-O module missing, host module missing, stale-manifest test). One extra red was my own test's wrong assumption (no argument means `./vendor/ffmpeg`), fixed by running that test from an empty temp cwd.
- `node --test 'scripts/**/*.test.mjs'` → exit 0, `tests 89 · pass 89 · fail 0 · cancelled 0 · skipped 0`. No file over 200 lines.
- `bash scripts/ffmpeg/build-ffmpeg-lgpl.sh` → exit 0, 1m59s, `sha256 ok`, `BUILD_OK`.
- `node scripts/ffmpeg/check-ffmpeg-buildconf.mjs vendor/ffmpeg/bin/ffmpeg` → exit 0, `{"violations":[],"missing":[]}`.
- `node scripts/ffmpeg/check-macho-bundle.mjs vendor/ffmpeg` → exit 0, `{"checked":9,"violations":[]}` (ffmpeg, ffprobe, 7 dylibs).
  - Negative control on the old spike build (`spike/ffmpeg/out`): exit 1, `minos 15.0 != 13.0` plus absolute `/Users/.../spike/ffmpeg/out/lib/...` dependencies.
- `vendor/ffmpeg/bin/ffmpeg -hide_banner -filters | rg -w 'lut3d|haldclut|sendcmd|asendcmd|sofalizer'` → empty, rg exit 1. `movie`/`amovie` also absent; `lutyuv`, `hue`, `xfade`, `signalstats` present (the gate passes on required filters).
- `ruby -ryaml -e 'YAML.load_file(".github/workflows/ffmpeg-build.yml")'` → exit 0. `rg "uses:"` shows 6 lines, every one matching `@<40 hex> # v4…`.
- Fixtures: `node scripts/fixtures/generate-fixtures.mjs` → exit 0, 11 files, 4m32s; second run exit 0 (4m31s), `cmp manifest.json` identical, 11 × `verified: true`, 0 false. Manifest now shows host `macOS 15.7.4 · darwin 24.6.0 · arm64 · Apple M2` and encoders `aac, h264_videotoolbox, hevc_videotoolbox, pcm_s16le`.
- `git status --short --untracked-files=all | rg 'tests/fixtures|vendor/ffmpeg'` → empty.

## 3. Chưa kiểm chứng
- The workflow has still never run on GitHub; the pinned SHAs were only looked up with `ls-remote`, not exercised.
- `sofalizer` needs libmysofa, which this build never had; its removal is by flag and by the gate's forbidden list, there was nothing to remove. `haldclut`, `lut3d`, `sendcmd`, `asendcmd` were present before and are now gone.
- Other filters that can read a file named in an option may exist beyond this list (the owner list was five names); not audited filter by filter.
- `--long` 60 min fixture, mp3/aac demuxers on real files, and a run on macOS 13: unchanged from round 1 (not run).
- Still open from the review, not requested: SOURCE.md written-offer wording and the `LICENSE.md` copy in `licenses/ffmpeg/`, cache key including test files, `gpg --verify`.

## 4. Còn lại
- P13: run `node scripts/ffmpeg/check-macho-bundle.mjs <Resources dir holding bin/ and lib/>` and the gate on the packaged bundle; note `minos` check will report any dylib that gets re-signed or rewritten wrongly.
- P04/P08 and later phases: read fixtures by name and `params`; treat `sha256`/`streamSha256` as machine-local (manifest `notes`).
- Owner/PM, no code needed: the `fixtures` job stays `if: false` until step 18.

## Câu hỏi chưa chốt
1. Should the cache key of the `build` job drop the test files and add `runner.os`/`runner.arch` (review Low), now that `scripts/ffmpeg/**` also holds more scripts?
   - Khuyến nghị: yes, hash only `build-ffmpeg-lgpl.sh`, `configure-flags.txt`, `ffmpeg-9.0.2.sha256` plus the runner. One-line change, but the phase text fixes the key as `hashFiles('scripts/ffmpeg/**')`, so the PM must update the phase.
   - Hệ quả nếu chọn sai: left as is, any test edit throws away a roughly 2 minute build, nothing worse.
   - Độ tin cậy: cao.
2. Audit the remaining filters that accept file paths (for example `subtitles`/`ass` are not built; `geq`, `haldclut`-like cousins) before P12 settles its effect list?
   - Khuyến nghị: do one pass with `ffmpeg -filters` and `ffmpeg -h filter=<name>` for options named `file`, `filename`, `textfile`, `lut` once P12's filter list is final; add what is not needed to `FORBIDDEN_FILTERS`.
   - Hệ quả nếu chọn sai: if skipped, a string reaching an exotic filter option could still read a local file; if P12 needs one of the filters, it must be removed from the forbidden list in the same PR.
   - Độ tin cậy: trung bình.
