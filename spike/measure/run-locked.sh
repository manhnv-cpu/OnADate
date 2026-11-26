#!/bin/bash
# Run a timed measurement under the shared spike measurement lock.
# usage: bash spike/measure/run-locked.sh <command...>
# - acquires `mkdir spike/.measure-lock` (retry every 30 s, up to 60 min)
# - waits (holding the lock, max 10 min) until no process named `ffmpeg` is running
# - prints uptime before/after, always removes the lock on exit
SPIKE=/Users/nguyenvanmanh/AI-Workspace/src/OnADate/spike
LOCK=$SPIKE/.measure-lock
got=0
for i in $(seq 1 120); do
  if mkdir "$LOCK" 2>/dev/null; then got=1; break; fi
  echo "[lock] busy ($(cat "$LOCK/owner" 2>/dev/null | head -1)); retry in 30 s ($i/120)"
  sleep 30
done
[ "$got" = 1 ] || { echo "[lock] could not acquire within 60 min"; exit 3; }
trap 'rm -rf "$LOCK"' EXIT INT TERM
echo "fullstack-developer wave2-preview $(date '+%F %T') cmd: $*" > "$LOCK/owner"
for i in $(seq 1 60); do
  pgrep -x ffmpeg >/dev/null || break
  echo "[lock] ffmpeg running, waiting 10 s ($i/60)"; sleep 10
done
pgrep -x ffmpeg >/dev/null && { echo "[lock] ffmpeg still running after 10 min, aborting"; exit 4; }
echo "[lock] acquired $(date '+%T'); uptime: $(uptime | sed 's/.*load averages*: //') (load avg 1/5/15 min)"
"$@"
rc=$?
echo "[lock] done rc=$rc $(date '+%T'); uptime: $(uptime | sed 's/.*load averages*: //')"
exit $rc
