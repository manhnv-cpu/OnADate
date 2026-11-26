#!/usr/bin/env bash
# Reproducible FFmpeg 9.0.2 LGPL build for macOS arm64 (ADR-002, NFR-009).
# usage: bash scripts/ffmpeg/build-ffmpeg-lgpl.sh [--out vendor/ffmpeg]
#   env BETO_FFMPEG_TARBALL=<path>  use/cache the tarball there instead of <out>/.cache (sha256 is ALWAYS verified)
# Output: <out>/{bin,lib,include,share,licenses}, <out>/ffmpeg-configure.txt, <out>/build.log, marker <out>/.beto-ffmpeg-out
# The build happens in <out>/.work and is swapped into <out> only on success; a failed run keeps the previous build.
set -euo pipefail

VER=9.0.2
HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$HERE/../.." && pwd)"
OUT="$ROOT/vendor/ffmpeg"
URL="https://ffmpeg.org/releases/ffmpeg-$VER.tar.xz"
MARKER=".beto-ffmpeg-out"
export MACOSX_DEPLOYMENT_TARGET=13.0 # ADR-001: macOS 13+ (flags file adds -mmacosx-version-min=13.0 too)

usage() { echo "usage: build-ffmpeg-lgpl.sh [--out <dir>]" >&2; exit "${1:-2}"; }
while [ $# -gt 0 ]; do
  case "$1" in
    --out) [ $# -ge 2 ] || usage; OUT="$2"; shift 2 ;;
    -h|--help) usage 0 ;;
    *) usage 2 ;;
  esac
done

# Guard: only ever write into a directory this script owns (empty, or carrying the marker).
if [ -e "$OUT" ] && { [ ! -d "$OUT" ] || { [ -n "$(ls -A "$OUT")" ] && [ ! -f "$OUT/$MARKER" ]; }; }; then
  echo "refusing --out $OUT: not empty and no $MARKER marker (not created by this script)" >&2
  exit 2
fi
mkdir -p "$OUT"
OUT="$(cd "$OUT" && pwd)"
printf 'beto ffmpeg build output: written by scripts/ffmpeg/build-ffmpeg-lgpl.sh, safe to replace\n' > "$OUT/$MARKER"
CACHE_TARBALL="$OUT/.cache/ffmpeg-$VER.tar.xz"
TARBALL="${BETO_FFMPEG_TARBALL:-$CACHE_TARBALL}"
WORK="$OUT/.work"
STAGE="$WORK/stage"
LOG="$OUT/build.log"
EXPECTED_SHA="$(awk '{print $1}' "$HERE/ffmpeg-$VER.sha256")"

on_exit() {
  local rc=$?
  rm -rf "$WORK"
  if [ "$rc" -ne 0 ] && [ -s "$LOG" ]; then echo "build failed (exit $rc), last log lines:" >&2; tail -n 25 "$LOG" >&2; fi
}
trap on_exit EXIT

sha_of() { shasum -a 256 "$1" | awk '{print $1}'; }

if [ ! -f "$TARBALL" ]; then
  mkdir -p "$(dirname "$TARBALL")"
  echo "downloading $URL"
  rm -f "$TARBALL.part"
  if ! curl -fsSL --retry 3 --proto '=https' --tlsv1.2 -o "$TARBALL.part" "$URL"; then
    rm -f "$TARBALL.part"
    echo "download failed" >&2
    exit 1
  fi
  if [ "$(sha_of "$TARBALL.part")" != "$EXPECTED_SHA" ]; then
    echo "sha256 mismatch for downloaded $URL: expected $EXPECTED_SHA, got $(sha_of "$TARBALL.part")" >&2
    rm -f "$TARBALL.part"
    exit 1
  fi
  mv "$TARBALL.part" "$TARBALL"
fi
ACTUAL_SHA="$(sha_of "$TARBALL")"
if [ "$ACTUAL_SHA" != "$EXPECTED_SHA" ]; then
  echo "sha256 mismatch for $TARBALL: expected $EXPECTED_SHA, got $ACTUAL_SHA" >&2
  [ "$TARBALL" = "$CACHE_TARBALL" ] && rm -f "$TARBALL" # our own cache is disposable; a user-supplied file is never deleted
  exit 1
fi
echo "sha256 ok ($ACTUAL_SHA)"

FLAGS=()
while IFS= read -r line; do
  line="${line%%#*}"; line="$(echo "$line" | tr -d '[:space:]')"
  [ -n "$line" ] && FLAGS+=("$line")
done < "$HERE/configure-flags.txt"

rm -rf "$WORK"
mkdir -p "$STAGE"
tar -xf "$TARBALL" -C "$WORK"
SRC="$WORK/ffmpeg-$VER"
: > "$LOG"
cd "$SRC"
{
  ./configure --prefix="$OUT" "${FLAGS[@]}"
  make -j"$(sysctl -n hw.ncpu)"
  make install DESTDIR="$STAGE" # prefix stays $OUT inside the binaries; files land in the staging dir first
} >> "$LOG" 2>&1

# Success: swap the staged build into $OUT.
[ -x "$STAGE$OUT/bin/ffmpeg" ] || { echo "staged build has no bin/ffmpeg" >&2; exit 1; }
rm -rf "$OUT/bin" "$OUT/lib" "$OUT/include" "$OUT/share" "$OUT/licenses"
for d in bin lib include share; do [ -d "$STAGE$OUT/$d" ] && mv "$STAGE$OUT/$d" "$OUT/$d"; done
mkdir -p "$OUT/licenses"
cp "$SRC/COPYING.LGPLv2.1" "$SRC/LICENSE.md" "$OUT/licenses/"
{
  echo "./configure --prefix=$OUT ${FLAGS[*]}"
  echo "# toolchain: $(cc --version 2>/dev/null | head -n 1 || echo unknown); SDK $(xcrun --show-sdk-version 2>/dev/null || echo unknown); MACOSX_DEPLOYMENT_TARGET=$MACOSX_DEPLOYMENT_TARGET"
} > "$OUT/ffmpeg-configure.txt"
cd "$ROOT"
echo "BUILD_OK -> $OUT (log: $LOG)"
