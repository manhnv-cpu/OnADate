#!/bin/bash
# usage: time-export.sh <name>   runs out/<name>.cmd.sh under /usr/bin/time -l, log -> out/<name>.time.log
D=$(cd "$(dirname "$0")" && pwd)/out
/usr/bin/time -l bash "$D/$1.cmd.sh" > "$D/$1.time.log" 2>&1; rc=$?
echo "exit=$rc"; tail -n 25 "$D/$1.time.log" | awk '/ real |maximum resident|Lsize|Conversion failed/'
exit $rc
