#!/bin/bash
# usage: with-measure-lock.sh <label> <cmd...>   (atomic mkdir lock shared with the preview-fps agent)
LOCK=/Users/nguyenvanmanh/AI-Workspace/src/OnADate/spike/.measure-lock
n=0
until mkdir "$LOCK" 2>/dev/null; do n=$((n+1)); [ $n -ge 120 ] && { echo "LOCK TIMEOUT"; exit 99; }; sleep 30; done
echo "fullstack-developer wave2-export: $1 $(date '+%F %T')" > "$LOCK/owner"
trap 'rm -rf "$LOCK"' EXIT INT TERM
label=$1; shift
echo "[$label] uptime-before: $(uptime)"
"$@"; rc=$?
echo "[$label] rc=$rc uptime-after: $(uptime)"
exit $rc
