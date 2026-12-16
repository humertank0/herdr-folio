#!/bin/sh
set -eu

HOME_DIR="${HERDR_APP_HOME:-$HOME/.config/herdr-app}"
HERE="$(cd "$(dirname "$0")" && pwd)"
DST_MOD="$HOME_DIR/mods/folio"

mkdir -p "$DST_MOD"
cp "$HERE/mods/folio/mod.json" "$DST_MOD/mod.json"
cp "$HERE/mods/folio/main.js" "$DST_MOD/main.js"

KEYS_FILE="$HOME_DIR/keys.json"
if command -v python3 >/dev/null 2>&1; then
  python3 - "$KEYS_FILE" <<'PY'
import json, os, sys
p = sys.argv[1]
data = {"global": {}}
if os.path.exists(p):
    with open(p, "r", encoding="utf-8") as fp:
        data = json.load(fp)
g = data.setdefault("global", {})
for k, v in [("alt-`", "mod.open:folio"), ("ctrl-shift-y", "mod.open:folio"), ("cmd-shift-y", "mod.open:folio")]:
    if k not in g:
        g[k] = v
        print(f"Bound {k} -> {v}")
    else:
        print(f"Kept existing binding for {k}: {g[k]}")
with open(p, "w", encoding="utf-8") as fp:
    json.dump(data, fp, indent=2, ensure_ascii=False)
    fp.write("\n")
PY
fi

if command -v herdr-app >/dev/null 2>&1; then
  herdr-app check "$DST_MOD" || true
fi
echo "Installed herdr-folio into $DST_MOD"
