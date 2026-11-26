## Summary
- Report: /Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/reports/fullstack-developer-261113-spike-wave3-e3-e5.md
- Phase: phase-00-spike-adr-001-gate, bước 13 (E3), 17 (E5 chuẩn bị), 18 (CI) · Plan: plans/20261111-2311-video-editor-mvp · Status: partial
- E3: **FAIL (trượt 1 khung)**. Cấu hình mặc định (proxy 720p): min 0,8198, mean 0,9150, 13/20 khung < 0,95. Sau 1 vòng sửa (proxy 1080p cho preview): min **0,9338** (t=9,9 s), mean 0,9685, **19/20 đạt**. Không đổi ngưỡng, không đổi metric.
- E5: **BLOCKED (chờ chủ ký)**. Máy này không có "Developer ID Application" (0). Đã chuẩn bị đủ: yml, entitlements, dylib relocatable, DMG chưa ký 130.540.245 B (124,5 MiB).
- Bước 18: **BLOCKED** (chủ chưa cho push `spike/adr-001`); không push gì.

## Đã thay đổi
Tất cả trong OWNED. `spike/` chưa được commit (`git status`: `?? spike/`), nên liệt kê file bằng `git ls-files -o --exclude-standard`.
- Mới: `spike/measure/ssim.spec.ts` (104 dòng), `spike/measure/make-1080p-proxies.sh`, `spike/measure/results/{e3.json, e3-before-fix.json, e3-after-fix-hq.json}`.
- Mới trong `spike/sign/`: `package.json` (+ lock; devDependency `electron-builder ^26.18.0`), `electron-builder.yml`, `entitlements.mac.plist`, `stage-ffmpeg.sh`, `verify-staging.sh`, `build-unsigned-dmg.sh`, `owner-signing-checklist.md`, `app/{package.json, main.js}` (stub BETO: spawn ffmpeg/ffprobe từ Resources rồi thoát).
- Sửa nhỏ trong `spike/app/` (chỉ để preview đọc proxy 1080p khi bật cờ, mặc định không đổi): `main.js` (+1 root `proxies-hq` → `spike/measure/out/proxies-1080`), `renderer/project.js` (`?proxy=hq` chọn root đó).
- `spike/.gitignore`: thêm `measure/out/`, `sign/staging/`, `sign/dist/`, `sign/node_modules/`.
- Sinh ra, bị ignore: `spike/measure/out/` (417 MB: PNG, proxy 1080p, `e3/`), `spike/sign/dist/` (420 MB), `spike/sign/staging/`, `spike/sign/node_modules/`. Kiểm: `git ls-files -o --exclude-standard spike | rg '\.(mp4|mov|png|dmg|m4a|jpg|wav|pcm)$'` → 0 dòng; `git check-ignore -v` xác nhận 5 đường dẫn mẫu bị ignore. `spike/.measure-lock` không tồn tại. Không chạm `src/`, `requirements/`, `docs/`, `database/`, `PROJECT_STATUS.md`, plan files.
- Không git add/commit/push/branch. `ELECTRON_RUN_AS_NODE` bỏ khỏi env (`launch-app.ts` xoá sẵn; shell của tôi `unset`).

## Đã kiểm chứng
Máy: Apple M2, 16 GB (`sysctl -n machdep.cpu.brand_string hw.memsize` → `Apple M2`, `17179869184`), macOS 15.7.4, Electron 45.3.0, Playwright 1.65.0, FFmpeg 9.0.2 LGPL (`spike/ffmpeg/out/bin/ffmpeg` duy nhất). Không xác nhận được "cắm sạc / không app nặng khác". `uptime` lúc chạy: lần 3 (mặc định) 1,60·2,37·2,50 trước khi chạy (1 phút vọt lên 8,43 khi export bắt đầu); lần 5 (hq) 3,71·3,89·3,26. E3 là đo độ giống, không phải đo thời gian nên tải máy không ảnh hưởng số SSIM (hai lần chạy hq cho số giống hệt đến 6 chữ số).

### E3 (bước 13)
Lệnh (cwd `spike/app`, `ELECTRON_RUN_AS_NODE` đã unset):
- Mặc định (proxy 720p): `npx playwright test measure/ssim.spec.ts` → **exit 1**, `1 failed`.
- Sau sửa (proxy 1080p): `bash ../measure/make-1080p-proxies.sh` (1 lần) rồi `E3_PROXY=hq npx playwright test measure/ssim.spec.ts` → **exit 1**, `1 failed` (hai lần, cùng số).
- Quy trình trong test: mở app (app ghi lại `spike/media/text/x{1,2,3}.png`) → chụp 20 PNG 1920×1080 (20 khung mất ~5 s) → `node build-graph.mjs project --repeat 1 --name e3-20s-real` (xác nhận stderr có `text PNGs: REAL`) + `bash out/e3-20s-real.cmd.sh` → trích khung bằng `ffmpeg -ss <k/30 − 0,001> -i out.mp4 -frames:v 1` → `ffmpeg -i a.png -i b.png -lavfi ssim -f null -`, lấy `All:`.
- 20 mốc (giây, khung k = t·30): 0, 1, 2,5, 4,5, 5,9, 6,5, 7,5, 8,9, 9,1, 9,3, 9,5, 9,7, 9,9, 11, 13,5, 15, 16,5, 17,5, 19, 19,9. Phủ: nền sạch, cửa sổ chữ x1/x2/x3, PiP c3 (4–16 s), crossfade 9–10 s (6 khung), khoảng không chữ.
- Khung chính xác: mọi khung `-ss` đều **bằng từng byte** với khung chọn theo chỉ số `select=eq(n,k)` (md5, cột `seek==index:true` 20/20). Quét lệch ±2 khung (t=1, 9,9, 11, 15) cho thấy n=k tốt nhất rõ rệt (vd t=1: n=29 → 0,528; n=30 → 0,896; n=31 → 0,532). **Loại trừ lệch timestamp.**
- Màu: proxy 720p/1080p và nguồn đều `yuv420p tv bt709` (ffprobe), export `yuv420p tv bt709` ⇒ **loại trừ lệch ma trận/range**. Chữ: SSIM khung 16,5–19,9 s (chỉ c2, PiP đã hết 16 s, chữ x3 có) = 0,985; không thấy lỗi chữ.

Số liệu 20 khung (All:):

| t (s) | Trước (720p) | Sau (1080p) |
|---|---|---|
| 0 | 0,887031 | 0,974465 |
| 1 | 0,895974 | 0,973621 |
| 2,5 | 0,930990 | 0,979284 |
| 4,5 | 0,904113 | 0,966711 |
| 5,9 | 0,854372 | 0,970474 |
| 6,5 | 0,888453 | 0,969410 |
| 7,5 | 0,850131 | 0,971576 |
| 8,9 | 0,819788 | 0,969294 |
| 9,1 | 0,820395 | 0,966151 |
| 9,3 | 0,837251 | 0,961801 |
| 9,5 | 0,892289 | 0,956768 |
| 9,7 | 0,904007 | 0,951252 |
| 9,9 | 0,948665 | **0,933800 (FAIL)** |
| 11 | 0,968765 | 0,957897 |
| 13,5 | 0,972417 | 0,963908 |
| 15 | 0,972700 | 0,964095 |
| 16,5 | 0,988285 | 0,985227 |
| 17,5 | 0,987825 | 0,985149 |
| 19 | 0,987842 | 0,984459 |
| 19,9 | 0,988430 | 0,984505 |
| **min / mean** | **0,819788 / 0,914986** | **0,933800 / 0,968492** |

Nhận xét: sau sửa, 13 khung đầu (c1 + c2 crossfade) tăng mạnh (+0,06 đến +0,15); các khung từ 9,9 s trở đi (c2 chủ đạo + PiP c3) **giảm nhẹ** 0,004 đến 0,015 so với 720p (xem mục "Chưa kiểm chứng").

Chẩn đoán (vì sao 720p trượt, đã kiểm):
1. IMG_8884 (c1) là 1920×1080, nhưng proxy là 1280×720 phóng lên 1,5× trên canvas (bilinear). Phép thử: lấy chính khung export, thu về 1280×720 rồi phóng lại 1920×1080 (bilinear) và SSIM với khung gốc: t=0 → 0,9187; t=1 → 0,9247; t=13,5 → 0,9510; t=19,9 → 0,9727. Gần bằng mức SSIM thật (0,887/0,896/0,972/0,988), nên giới hạn độ phân giải proxy giải thích phần lớn.
2. Vòng sửa duy nhất: proxy 1080 cao (dọc: rộng 1080), cùng công thức `make-proxy.sh` chỉ đổi scale, `h264_videotoolbox -q:v 75`: `bash spike/measure/make-1080p-proxies.sh`. Preview đọc qua `?proxy=hq`.
3. Còn lại ở t=9,9 (0,934): lệch không do thời điểm hay màu. Phần sai khác nằm ở khung c2 dọc (4K → 608×1080 trong export, proxy 1080×1920 → canvas ở preview) và PiP c3 (→ 400×711): SSIM riêng vùng PiP (crop 1440,80,400×711) chỉ 0,84 đến 0,87 trong khi n=k vẫn là khớp tốt nhất. Phép thử phụ (không phải bản sửa): khung proxy c3 thu về 400×711 bằng ffmpeg `flags=bilinear/bicubic/area` rồi so SSIM với vùng PiP của preview: 0,923 / 0,944 / 0,960; so với vùng PiP của export: 0,946 / 0,938 / 0,932. Tức preview và export co ảnh theo hai bộ lọc khác nhau (WebGL bilinear không mipmap vs swscale bicubic) và kèm nén proxy riêng. Đây là giả thuyết mạnh, chưa chứng minh là nguyên nhân duy nhất. Không làm vòng sửa thứ 2 theo quy định "tối đa 1 vòng".

### E5 (bước 17, chuẩn bị)
- `verify-staging.sh` RED trước: chạy trên `spike/ffmpeg/out` (bản gốc) → nhiều dòng `FAIL: .../ffmpeg/out/bin/ffmpeg has non-relocatable reference: /Users/.../libavdevice.63.dylib` (exit ≠ 0). GREEN sau: `bash spike/sign/stage-ffmpeg.sh && bash spike/sign/verify-staging.sh spike/sign/staging/ffmpeg` → `staged ... (7 dylibs, 21 MB)`, `ffmpeg version 9.0.2`, `ffprobe version 9.0.2`, `OK: relocatable`, exit 0.
- `otool -L staging/ffmpeg/bin/ffmpeg` → 7 dep `@rpath/libav*.dylib`; `otool -l` → `LC_RPATH @executable_path/../lib`; `otool -L lib/libavcodec.63.dylib` → id `@rpath/libavcodec.63.dylib`, dep anh em `@loader_path/libswresample.7.dylib`, `@loader_path/libavutil.61.dylib`. Chỉ còn đường dẫn hệ thống (`/System/...`, `/usr/lib/...`). Bản gốc `spike/ffmpeg/out` không bị sửa.
- Sau `install_name_tool` chữ ký bị mất; arm64 không chạy binary không chữ ký ⇒ script ký lại **ad-hoc** (`codesign --force --sign -`, không identity, không keychain). Chủ thay bằng chữ ký Developer ID ở bước 1 của checklist.
- Build chưa ký: `bash spike/sign/build-unsigned-dmg.sh` (≈25 s) → exit 0, log `skipped macOS code signing  reason=identity explicitly is set to null`. Lệnh cốt lõi bên trong: `CSC_IDENTITY_AUTO_DISCOVERY=false npx electron-builder --config electron-builder.yml --mac dmg --arm64 --publish never` (cwd `spike/sign`). Không tải Electron: `electronDist` trỏ `spike/app/node_modules/electron/dist`.
- **DMG: `spike/sign/dist/BETO-0.0.1-arm64.dmg` = 130.540.245 B = 130,5 MB (thập phân) = 124,5 MiB** (`stat -f %z`). BETO.app giải nén 292 MB (`du -sm`). Gồm Electron 45 + ffmpeg 21 MB.
- Kiểm bên trong: `dist/mac-arm64/BETO.app/Contents/MacOS/BETO` (stub) in `ffmpeg: ok ffmpeg version 9.0.2`, `ffprobe: ok ...` exit 0 (spawn từ Resources với `env: {}`); `verify-staging.sh` chạy trên `Contents/Resources/ffmpeg` → `OK: relocatable`. Gắn DMG (`hdiutil attach -readonly -nobrowse`, exit 0, có `BETO.app` + `Applications`): `env -i .../Resources/ffmpeg/bin/ffmpeg -version` chạy được; đã `detach` (exit 0).
- Chữ ký BETO.app: `Identifier=Electron ... flags=0x20002(adhoc,linker-signed)` (chưa ký thật, đúng kỳ vọng).
- `security find-identity -v -p codesigning` → exit 0. **"Developer ID Application": không (0 identity khớp).** Không in hash/team/tên. Không chạm keychain/.env/credentials, không notarytool/altool, không ký bằng identity thật.
- Checklist chủ: `spike/sign/owner-signing-checklist.md` (ký trong-ra-ngoài dylib → ffmpeg/ffprobe → framework Electron → helper → app; `notarytool submit --wait`; `stapler staple`; DMG ký + notarize + staple; trên VM macOS 13: quarantine, `spctl --assess --type execute -vv BETO.app`, `codesign --verify --deep --strict BETO.app`, stub, thử `h264_videotoolbox`; bảng xử lý lỗi). Các lệnh trong đó **chưa chạy** (không có identity).

### Bước 18
Không chạy. BLOCKED: chủ chưa cho phép push `spike/adr-001`. Không có `ffmpeg -f lavfi -i testsrc2=d=2 -c:v h264_videotoolbox` trên `macos-15` nào được ghi nhận.

## Chưa kiểm chứng
- E3 chưa đạt ngưỡng; nguyên nhân còn lại ở t=9,9 (bộ lọc co ảnh khác nhau + nén proxy) là giả thuyết, chưa thử sửa (hết lượt sửa).
- Cờ `?proxy=hq` chưa đo lại E1/E2/AC-040 (số wave 2 đo với proxy 720p). Preview 1080p có thể nặng hơn cho decoder; chưa biết. Proxy 1080p q75 rất lớn (41,9 / 114,7 / 143,2 MB cho 13,5 / 12+ / 25,6 s), không dùng cho sản phẩm khi chưa chọn q.
- Export dùng nguồn gốc 1080p; chưa thử export từ chính proxy (để tách "nén proxy" khỏi "bộ lọc co ảnh").
- Mọi bước E5 cần Developer ID: ký, hardened runtime thực chạy, notarize, staple, `spctl`/`codesign --verify` trên macOS 13 VM, thư viện validation với ffmpeg khi ký thật, kích thước DMG đã ký. Entitlements (`allow-jit`, `allow-unsigned-executable-memory`, không `disable-library-validation`) chưa được thử dưới hardened runtime thật.
- `electron-builder` có tự ký file trong `extraResources` hay không: chưa biết (không có identity); checklist dặn tự kiểm `codesign -dvv`.
- Không có VM macOS 13; không chạy trên M1 8 GB.
- Khung E3 chỉ 1 dự án 20 s, 1 lần export (nén `-q:v 60`); chưa đổi chất lượng export xem SSIM thay đổi thế nào.

## Còn lại
- Quyết định về E3 (xem câu hỏi 1, 2): một vòng sửa nữa (co ảnh của preview: mipmap/trilinear hoặc đổi `flags` của export) cần chủ cho phép vì vượt "tối đa 1 vòng".
- Chủ ký + notarize + chạy checklist trên VM macOS 13 để E5 thành PASS (hoặc ghi lại FAIL cụ thể).
- Chủ quyết định cho phép push `spike/adr-001` thì chạy bước 18.
- Rulings:
  - Ruling: trích khung export bằng `-ss (k/30 − 0,001)` và kiểm chéo bằng `select=eq(n,k)` · because `-ss` đúng khung phụ thuộc làm tròn pts, kiểm chéo 20/20 trùng byte · cost if wrong: không (đã chứng minh).
  - Ruling: coi "vòng sửa" duy nhất là đổi nguồn pixel preview sang proxy 1080p (mismatch có thật, đã định lượng) · because phép thử round-trip 720p giải thích phần lớn SSIM thấp · cost if wrong: nếu chủ coi preview phải dùng 720p proxy, E3 chưa phản ánh sản phẩm, còn FAIL min 0,82.
  - Ruling: giữ metric `ssim` nguyên văn của phase (không ép `format=`) · because yêu cầu không đổi metric · cost if wrong: chưa kiểm hai PNG (RGBA từ canvas, RGB từ export) có cùng pix_fmt hay ffmpeg tự chuyển; lệnh chạy không lỗi, số SSIM lặp lại giống hệt.
  - Ruling: ký lại ad-hoc bản sao ffmpeg/dylib sau `install_name_tool` · because arm64 không chạy Mach-O mất chữ ký · cost if wrong: không; chủ ký đè bằng Developer ID.
  - Ruling: dùng `identity: null` + `CSC_IDENTITY_AUTO_DISCOVERY=false`, `notarize: false`, `electronDist` cục bộ · because yêu cầu bản chưa ký, không gọi dịch vụ ngoài · cost if wrong: thấp; yml cần bật identity cho bản chủ.
  - Ruling: `npm install` dùng `--cache <scratchpad>/npm-cache` · because `~/.npm` có file root-owned (EACCES), không sửa quyền/không sudo · cost if wrong: không; người khác chạy `npm install` thường nếu cache của họ ổn.
- Lưu ý vận hành: tôi dùng `sed -i` (kèm file `.bak` xoá ngay) và một đoạn `python3 -I` để sửa 2 file của mình (`ssim.spec.ts`, `owner-signing-checklist.md`) qua Bash; mọi file khác tạo/sửa bằng Write/Edit. `rg` chỉ là shell function (không dùng trong script `.sh`). Kịch bản chẩn đoán tạm (`scan.sh`, `probe.sh`) nằm ở scratchpad, không vào repo.

## Câu hỏi chưa giải
1. Chấp nhận kết quả E3 = FAIL 19/20 (min 0,9338) hay cho thêm một vòng sửa nhắm vào bộ lọc co ảnh (PiP/c2)?
   - Khuyến nghị: cho thêm một vòng, vì đã có bằng chứng định lượng (lệch bộ lọc co ảnh) và chi phí nhỏ; trong preview bật mipmap/trilinear (hoặc vẽ ở độ phân giải đích) hoặc đổi `scale flags=bilinear` ở export, rồi chạy lại đúng lệnh cũ. Không đổi ngưỡng.
   - Hệ quả nếu chọn sai: nếu chấp nhận FAIL mà không sửa, ADR-001 (GO cần E3 PASS) bị chặn dù chỉ trượt 1 khung ở khung chuyển cảnh có PiP; nếu sửa sai hướng, mất thêm 1 ngày spike.
   - Độ tin cậy: trung bình (nguyên nhân đã thu hẹp nhưng chưa thử bản sửa).
2. Preview của sản phẩm sẽ dùng proxy 720p (như ADR/phase) hay proxy ≥1080p cho khung dừng (tạm dừng/scrub dừng)?
   - Khuyến nghị: giữ proxy 720p để phát/scrub; khi tạm dừng đọc khung từ nguồn hoặc proxy 1080p; đặt lại tiêu chí E3 theo đúng nguồn pixel đó.
   - Hệ quả nếu chọn sai: nếu chỉ dùng 720p, E3 mặc định min 0,82 không bao giờ qua 0,95 với clip 1080p; nếu luôn dùng 1080p, E1/E2 và dung lượng đĩa (proxy ~3 đến 5× lớn hơn) chưa được đo lại.
   - Độ tin cậy: cao về số liệu 720p, trung bình về tác động hiệu năng của 1080p.
3. Bản ký thật làm bởi ai/khi nào (máy này không có Developer ID)?
   - Khuyến nghị: chủ chạy `owner-signing-checklist.md` trên máy có chứng chỉ, gửi lại 5 dòng kết quả (mục 5 của checklist); cân nhắc E5 BLOCKED được chấp nhận cho GO theo luật của phase.
   - Hệ quả nếu chọn sai: nếu tin rằng build chưa ký đủ, rủi ro lớn nhất (ffmpeg + dylib bị Gatekeeper/library validation chặn sau khi ký) lộ ra muộn, ở P13.
   - Độ tin cậy: cao rằng cần chữ ký thật mới kết luận; trung bình rằng entitlements hiện tại đủ.
4. Kích thước DMG 124,5 MiB (130,5 MB) có chấp nhận cho OQ-014?
   - Khuyến nghị: chấp nhận làm mốc; bản này gồm Electron 45 (~270 MB giải nén) + ffmpeg 21 MB; bản đã ký sẽ lớn hơn một chút. Ghi lại số đo thật sau khi chủ ký.
   - Hệ quả nếu chọn sai: nếu ngưỡng OQ-014 thấp hơn, phải thu Electron (locale, bỏ `libvk_swiftshader`) hoặc dùng ffmpeg tối giản; cần quyết sớm cho P02/P13.
   - Độ tin cậy: cao cho số đo; thấp cho việc ngưỡng OQ-014 là bao nhiêu (chưa đọc).
