#!/usr/bin/env bash
# Kết nối phiên Claude của repo này (đội code BETO) với hộp thư của đội video BETO Studio.
# Gộp vào .claude/settings.local.json (riêng máy này, không commit; giữ nguyên nội dung đã có):
#   - additionalDirectories: ../beto-exchange (đọc/ghi phần đội BETO), ../beto-studio (chỉ đọc)
#   - deny: ghi vào beto-studio, ghi vào phần của đội video trong exchange (BOARD.md)
#   - hook SessionStart: báo FR/BR mới (NEW, REOPENED) khi mở phiên
# Dùng: scripts/video-team/bootstrap.sh [BETO_EXCHANGE_DIR] [BETO_STUDIO_DIR]. Chạy lại an toàn.
set -euo pipefail
REPO="$(cd "$(dirname "$0")/../.." && pwd)"
PARENT="$(dirname "$REPO")"
EXCH="$(cd "${1:-$PARENT/beto-exchange}" 2>/dev/null && pwd || true)"
STUDIO="$(cd "${2:-$PARENT/beto-studio}" 2>/dev/null && pwd || true)"
[ -n "$EXCH" ] || { echo "Không thấy beto-exchange cạnh repo này. Clone: git clone https://github.com/manhnv-cpu/beto-exchange.git $PARENT/beto-exchange"; exit 1; }
[ -n "$STUDIO" ] || { echo "Cảnh báo: không thấy beto-studio ở $PARENT/beto-studio (chỉ cần để đọc). Tiếp tục."; STUDIO="$PARENT/beto-studio"; }
mkdir -p "$REPO/.claude"
python3 - "$REPO" "$EXCH" "$STUDIO" <<'PY'
import json, sys
from pathlib import Path
repo, exch, studio = sys.argv[1:]
p = Path(repo, ".claude", "settings.local.json")
s = json.loads(p.read_text()) if p.exists() else {}
def add(lst, items):
    for i in items:
        if i not in lst:
            lst.append(i)
s.setdefault("env", {})["BETO_EXCHANGE_DIR"] = exch
perm = s.setdefault("permissions", {})
add(perm.setdefault("additionalDirectories", []), [exch, studio])
add(perm.setdefault("allow", []), [f"Read(/{exch}/**)", f"Read(/{studio}/**)"]
    + [f"{t}(/{exch}/{d}/**)" for t in ("Edit", "Write") for d in ("feature-requests", "bug-reports", "capabilities", "releases")])
add(perm.setdefault("deny", []), [f"{t}(/{studio}/**)" for t in ("Edit", "Write", "NotebookEdit")]
    + [f"{t}(/{exch}/BOARD.md)" for t in ("Edit", "Write")])
cmd = 'node "$CLAUDE_PROJECT_DIR/.claude/hooks/exchange-inbox.mjs" beto'
ss = s.setdefault("hooks", {}).setdefault("SessionStart", [])
if not any(h.get("command") == cmd for g in ss for h in g.get("hooks", [])):
    ss.append({"hooks": [{"type": "command", "command": cmd}]})
p.write_text(json.dumps(s, indent=2, ensure_ascii=False) + "\n")
print(f"Đã cập nhật {p}\n  exchange = {exch}\n  studio   = {studio} (chỉ đọc)")
PY
