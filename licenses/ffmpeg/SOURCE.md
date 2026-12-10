# FFmpeg 9.0.2 — nguồn, cấu hình, cách build lại (nghĩa vụ LGPL-2.1+)

BETO đóng gói `ffmpeg` và `ffprobe` (FFmpeg 9.0.2) **liên kết động** với `libav*.dylib`/`libsw*.dylib`, build **không** có `--enable-gpl` và **không** có `--enable-nonfree` (ADR-002, NFR-009). Người dùng có thể thay các `.dylib` trong `Resources/lib/` bằng bản tự build từ cùng nguồn. Văn bản giấy phép: [`LGPL-2.1.txt`](LGPL-2.1.txt) (bản `COPYING.LGPLv2.1` trong tarball nguồn).

## Nguồn

| Mục | Giá trị |
|---|---|
| Phiên bản | FFmpeg 9.0.2 (`ffmpeg-9.0.2.tar.xz`), không vá |
| Upstream | https://ffmpeg.org/releases/ffmpeg-9.0.2.tar.xz |
| sha256 | `8c3850283eb25fa026482078a04051e0be17347b09ef81a0849bec15a96e002e` (ghim trong `scripts/ffmpeg/ffmpeg-9.0.2.sha256`, script build kiểm mỗi lần chạy) |
| Chữ ký `.asc` | Chưa kiểm bằng `gpg --verify` (máy dev không có `gpg`, không cài thêm). Hai lần tải độc lập từ ffmpeg.org (spike P00 và P02) cho cùng sha256. Việc cần làm: một lần `gpg --verify` trên máy có `gpg` trước phát hành. |
| Bản sao nguồn | Không có: BETO không phát hành (dùng cá nhân, chủ sản phẩm 2026-12-06); nguồn là tarball upstream ở dòng trên, khớp sha256 |

## Dòng configure (nguồn duy nhất: `scripts/ffmpeg/configure-flags.txt`)

```
./configure --prefix=<out> --enable-shared --disable-static --enable-videotoolbox --enable-audiotoolbox --disable-ffplay --disable-doc --disable-network --disable-autodetect --enable-zlib --disable-demuxers --enable-demuxer=mov,mp3,aac,wav,image2,concat,rawvideo --disable-protocols --enable-protocol=file,pipe --disable-indevs --enable-indev=lavfi --disable-outdevs --disable-filters --enable-filter=setpts --enable-filter=fps --enable-filter=scale --enable-filter=pad --enable-filter=format --enable-filter=setsar --enable-filter=trim --enable-filter=concat --enable-filter=color --enable-filter=overlay --enable-filter=null --enable-filter=anull --enable-filter=xfade --enable-filter=fade --enable-filter=lutyuv --enable-filter=hue --enable-filter=transpose --enable-filter=hflip --enable-filter=vflip --enable-filter=rotate --enable-filter=crop --enable-filter=tile --enable-filter=asetpts --enable-filter=atrim --enable-filter=aresample --enable-filter=aformat --enable-filter=volume --enable-filter=afade --enable-filter=adelay --enable-filter=amix --enable-filter=apad --enable-filter=silencedetect --enable-filter=volumedetect --enable-filter=ssim --enable-filter=aevalsrc --enable-filter=sine --enable-filter=testsrc2 --enable-filter=pan --enable-filter=settb --disable-filter=movie,amovie,lut3d,haldclut,sendcmd,asendcmd,sofalizer,curves,arnndn,fieldhint,psnr,vmafmotion,metadata,ametadata --install-name-dir=@rpath --extra-ldflags=-Wl,-rpath,@executable_path/../lib --extra-cflags=-mmacosx-version-min=13.0 --extra-ldflags=-mmacosx-version-min=13.0
```

Bản build thật ghi dòng đã dùng vào `vendor/ffmpeg/ffmpeg-configure.txt`; `ffmpeg -hide_banner -buildconf` in lại cùng cấu hình.

- Không có libx264, libx265, libfdk-aac, libass, freetype. Encoder dùng: `h264_videotoolbox`, `hevc_videotoolbox`, `aac` (AAC native), `png`.
- Filter `eq` chỉ có ở bản GPL: chỉnh màu dùng `lutyuv` + `hue` (OQ-016).
- Giấy phép: chỉ LGPL 2.1 (`--enable-version3`, `--enable-gpl`, `--enable-nonfree` bị cổng chặn). Build chạy với `MACOSX_DEPLOYMENT_TARGET=13.0` (macOS 13 trở lên). `--disable-autodetect`: không nhặt thư viện từ máy build.
- Giảm bề mặt tấn công: chỉ demuxer `mov mp3 aac wav image2 concat rawvideo` + thiết bị `lavfi`, chỉ giao thức `file` và `pipe`, và filter theo allow-list (`--disable-filters` + `--enable-filter=` từng tên, 43 filter kể cả 4 filter `buffer*` luôn có): không có `movie`, `amovie`, `lut3d`, `haldclut`, `sendcmd`, `asendcmd`, `sofalizer`, `curves`, `arnndn`, `fieldhint`, `psnr`, `vmafmotion`, `metadata`, `ametadata` (đọc/ghi file theo tên option). `ssim` còn lại cho golden test (`stats_file` ghi file, app không đặt). `check-ffmpeg-buildconf.mjs` coi `configure-flags.txt` là allow-list và so `ffmpeg -filters` với nó.
- Bố cục bundle: `Resources/bin/{ffmpeg,ffprobe}` + `Resources/lib/*.dylib`; mọi dylib có install name `@rpath/...`, binary có `LC_RPATH @executable_path/../lib`.

## Build lại

Yêu cầu: macOS arm64, Xcode Command Line Tools, `curl`, `shasum`.

```bash
bash scripts/ffmpeg/build-ffmpeg-lgpl.sh                 # tải tarball, kiểm sha256, configure, make, install -> vendor/ffmpeg
node scripts/ffmpeg/check-ffmpeg-buildconf.mjs vendor/ffmpeg/bin/ffmpeg   # cổng giấy phép: exit 0 = LGPL sạch
```

Biến `BETO_FFMPEG_TARBALL=<đường dẫn>` dùng tarball có sẵn (vẫn kiểm sha256). Kết quả: `vendor/ffmpeg/{bin,lib,licenses}`, `ffmpeg-configure.txt`, `build.log`.
