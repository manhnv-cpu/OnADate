#!/usr/bin/env bash
# THROWAWAY spike: build FFmpeg 9.0.2 LGPL (no GPL / nonfree / x264 / x265) into spike/ffmpeg/out
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
VER=9.0.2
TARBALL="$HERE/ffmpeg-$VER.tar.xz"
SRC="$HERE/src/ffmpeg-$VER"
OUT="$HERE/out"

if [ ! -f "$TARBALL" ]; then
  curl -fL --retry 3 -o "$TARBALL" "https://ffmpeg.org/releases/ffmpeg-$VER.tar.xz"
fi
shasum -a 256 "$TARBALL" | tee "$HERE/ffmpeg-$VER.tar.xz.sha256"

mkdir -p "$HERE/src"
rm -rf "$SRC" "$OUT"
tar -xf "$TARBALL" -C "$HERE/src"

cd "$SRC"
# Configure keys EXACTLY per phase-00 spec. Dylib install_names are absolute (<prefix>/lib), so no rpath/DYLD needed locally.
./configure \
  --prefix="$OUT" \
  --enable-shared --disable-static \
  --enable-videotoolbox --enable-audiotoolbox \
  --disable-ffplay --disable-doc --disable-network
make -j"$(sysctl -n hw.ncpu)"
make install
echo "BUILD_OK"
