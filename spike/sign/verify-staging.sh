#!/bin/bash
# Verifies a staged ffmpeg tree (<root>/bin/{ffmpeg,ffprobe}, <root>/lib/*.dylib) is relocatable:
#  1. no non-system dependency/id uses an absolute path (only @rpath/@loader_path/@executable_path, /usr/lib, /System)
#  2. every @-dependency resolves to a file in <root>/lib
#  3. `env -i <root>/bin/ffmpeg -version` and ffprobe run (no DYLD_* needed)
# usage: bash spike/sign/verify-staging.sh <root>      exit 0 = relocatable
ROOT=$1
[ -d "$ROOT/bin" ] || { echo "FAIL: $ROOT/bin missing"; exit 2; }
fail=0
check_file() {
  local f=$1
  while read -r dep; do
    case "$dep" in
      /usr/lib/*|/System/*) ;;
      @rpath/*|@loader_path/*) [ -e "$ROOT/lib/${dep##*/}" ] || { echo "FAIL: $f -> $dep not found in lib/"; fail=1; } ;;
      *) echo "FAIL: $f has non-relocatable reference: $dep"; fail=1 ;;
    esac
  done < <(otool -L "$f" | tail -n +2 | awk '{print $1}'; otool -D "$f" 2>/dev/null | tail -n +2)
}
for f in "$ROOT"/bin/* "$ROOT"/lib/*.dylib; do [ -e "$f" ] && check_file "$f"; done
for b in ffmpeg ffprobe; do
  out=$(env -i "$ROOT/bin/$b" -version 2>&1 | head -1) || { echo "FAIL: $b -version did not run"; fail=1; continue; }
  echo "$b: $out"
done
[ $fail = 0 ] && echo "OK: relocatable" || echo "NOT relocatable"
exit $fail
