#!/bin/bash
# Copies the spike ffmpeg/ffprobe + the dylibs they load into a git-ignored staging dir and makes the COPY relocatable.
#   bin/*:   dep /abs/lib/libX.N.dylib -> @rpath/libX.N.dylib, + LC_RPATH @executable_path/../lib
#   lib/*:   id -> @rpath/libX.N.dylib, sibling deps -> @loader_path/libX.N.dylib
# install_name_tool invalidates the code signature (arm64 refuses to run unsigned Mach-O), so each file is re-signed
# AD-HOC (`codesign --sign -`, no identity, no keychain). The owner replaces this with the Developer ID signature.
# The original spike/ffmpeg/out is never modified.   usage: bash spike/sign/stage-ffmpeg.sh
set -euo pipefail
SPIKE=/Users/nguyenvanmanh/AI-Workspace/src/OnADate/spike
SRC=$SPIKE/ffmpeg/out
DST=$SPIKE/sign/staging/ffmpeg
rm -rf "$DST"; mkdir -p "$DST/bin" "$DST/lib"
cp "$SRC/bin/ffmpeg" "$SRC/bin/ffprobe" "$DST/bin/"
for l in "$SRC"/lib/lib*.[0-9]*.dylib; do
  case "$(basename "$l")" in lib*.*.*.*.dylib) continue ;; esac   # skip fully versioned names (symlink targets); cp -L below
  cp -L "$l" "$DST/lib/$(basename "$l")"
done
chmod u+w "$DST"/bin/* "$DST"/lib/*
rewrite() { # <file> <prefix for sibling deps>
  local f=$1 prefix=$2 dep
  while read -r dep; do
    case "$dep" in "$SRC"/lib/*) install_name_tool -change "$dep" "$prefix/$(basename "$dep")" "$f" ;; esac
  done < <(otool -L "$f" | tail -n +2 | awk '{print $1}')
}
for f in "$DST"/lib/*.dylib; do
  install_name_tool -id "@rpath/$(basename "$f")" "$f"
  rewrite "$f" "@loader_path"
done
for f in "$DST"/bin/*; do
  rewrite "$f" "@rpath"
  install_name_tool -add_rpath "@executable_path/../lib" "$f"
done
for f in "$DST"/lib/*.dylib "$DST"/bin/*; do codesign --force --sign - "$f" 2>/dev/null; done
echo "staged -> $DST ($(ls "$DST/lib" | wc -l | tr -d ' ') dylibs, $(du -sm "$DST" | cut -f1) MB)"
