#!/bin/sh
set -eu

FORCE=0
for arg in "$@"; do
  case "$arg" in
    -f|--force)
      FORCE=1
      ;;
    -h|--help)
      echo "Usage: sh install.sh [--force]"
      exit 0
      ;;
    *)
      echo "Unknown option: $arg (use --force to overwrite an unmanaged mods/folio directory)" >&2
      exit 2
      ;;
  esac
done

HOME_DIR="${HERDR_APP_HOME:-$HOME/.config/herdr-app}"
HERE="$(cd "$(dirname "$0")" && pwd)"
DST_MOD="$HOME_DIR/mods/folio"
MARKER="$DST_MOD/.herdr-folio"

if [ -e "$DST_MOD" ] && [ ! -f "$MARKER" ] && [ "$FORCE" -ne 1 ]; then
  echo "Error: Refusing to overwrite existing '$DST_MOD' (missing .herdr-folio marker). Re-run with --force to overwrite." >&2
  exit 1
fi

mkdir -p "$DST_MOD"

cleanup_mod_tmps() {
  rm -f \
    "$DST_MOD/.mod.json.tmp.$$" \
    "$DST_MOD/.main.js.tmp.$$" \
    "$DST_MOD/..herdr-folio.tmp.$$"
}
trap cleanup_mod_tmps EXIT INT TERM

for fname in mod.json main.js .herdr-folio; do
  tmp="$DST_MOD/.$fname.tmp.$$"
  cp "$HERE/mods/folio/$fname" "$tmp"
  mv -f "$tmp" "$DST_MOD/$fname"
done

KEYS_FILE="$HOME_DIR/keys.json"
if command -v python3 >/dev/null 2>&1; then
  python3 - "$KEYS_FILE" <<'PY'
import json, os, stat, sys

p = sys.argv[1]
target_p = os.path.realpath(p) if os.path.islink(p) else p
parent_dir = os.path.dirname(target_p) or "."
os.makedirs(parent_dir, exist_ok=True)

orig_mode = 0o600
data = {"global": {}}
if os.path.exists(target_p):
    st = os.stat(target_p)
    orig_mode = stat.S_IMODE(st.st_mode)
    with open(target_p, "r", encoding="utf-8") as fp:
        raw = fp.read().strip()
        if raw:
            data = json.loads(raw)

if not isinstance(data, dict):
    raise SystemExit(f"Unexpected root JSON structure in {p}")

g = data.setdefault("global", {})
if not isinstance(g, dict):
    raise SystemExit(f"Expected 'global' in {p} to be a JSON object")

for k, v in [("alt-`", "mod.open:folio"), ("ctrl-shift-y", "mod.open:folio"), ("cmd-shift-y", "mod.open:folio")]:
    if k not in g:
        g[k] = v
        print(f"Bound {k} -> {v}")
    else:
        print(f"Kept existing binding for {k}: {g[k]}")

tmp = os.path.join(parent_dir, f".{os.path.basename(target_p)}.tmp.{os.getpid()}")
try:
    fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    os.fchmod(fd, orig_mode)
    with os.fdopen(fd, "w", encoding="utf-8") as fp:
        json.dump(data, fp, indent=2, ensure_ascii=False)
        fp.write("\n")
        fp.flush()
        os.fsync(fp.fileno())
    os.replace(tmp, target_p)
finally:
    if os.path.exists(tmp):
        try:
            os.remove(tmp)
        except OSError:
            pass
PY
fi

if command -v herdr-app >/dev/null 2>&1; then
  herdr-app check "$DST_MOD" || true
fi
echo "Installed herdr-folio into $DST_MOD"
