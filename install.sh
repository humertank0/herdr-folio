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

if { [ -e "$DST_MOD" ] || [ -L "$DST_MOD" ]; } && { [ -L "$DST_MOD" ] || [ ! -f "$MARKER" ]; } && [ "$FORCE" -ne 1 ]; then
  echo "Error: Refusing to overwrite existing '$DST_MOD' (symlink or missing .herdr-folio marker). Re-run with --force to overwrite." >&2
  exit 1
fi

mkdir -p "$DST_MOD"

cleanup_mod_tmps() {
  rm -f \
    "$DST_MOD/.mod.json.tmp.$$" \
    "$DST_MOD/.main.js.tmp.$$" \
    "$DST_MOD/.mermaid.js.tmp.$$" \
    "$DST_MOD/.math.js.tmp.$$" \
    "$DST_MOD/..herdr-folio.tmp.$$"
}
trap cleanup_mod_tmps EXIT INT TERM

for fname in mod.json main.js mermaid.js math.js .herdr-folio; do
  tmp="$DST_MOD/.$fname.tmp.$$"
  cp "$HERE/mods/folio/$fname" "$tmp"
  mv -f "$tmp" "$DST_MOD/$fname"
done

KEYS_FILE="$HOME_DIR/keys.json"
if command -v python3 >/dev/null 2>&1; then
  python3 - "$KEYS_FILE" <<'PY'
import errno, json, os, stat, subprocess, sys

p = sys.argv[1]
target_p = os.path.realpath(p) if os.path.islink(p) else p
parent_dir = os.path.dirname(target_p) or "."
os.makedirs(parent_dir, exist_ok=True)

UNSUPPORTED_XATTR_ERRNOS = {
    errno.ENOTSUP,
    getattr(errno, "EOPNOTSUPP", errno.ENOTSUP),
    getattr(errno, "ENOSYS", errno.ENOTSUP),
}
MISSING_XATTR_ERRNOS = UNSUPPORTED_XATTR_ERRNOS | {
    getattr(errno, "ENODATA", 61),
    getattr(errno, "ENOATTR", getattr(errno, "ENODATA", 61)),
}

existed = os.path.exists(target_p)
orig_mode = 0o600
orig_xattrs = {}
data = {"global": {}}

if existed:
    st = os.stat(target_p)
    orig_mode = stat.S_IMODE(st.st_mode)
    if hasattr(os, "listxattr") and hasattr(os, "getxattr"):
        names = set()
        try:
            names.update(os.listxattr(target_p))
        except OSError as exc:
            if exc.errno not in UNSUPPORTED_XATTR_ERRNOS:
                raise
        names.add("system.posix_acl_access")
        for attr in sorted(names):
            try:
                orig_xattrs[attr] = os.getxattr(target_p, attr)
            except OSError as exc:
                if exc.errno not in MISSING_XATTR_ERRNOS:
                    raise
    with open(target_p, "r", encoding="utf-8") as fp:
        raw = fp.read().strip()
        if raw:
            data = json.loads(raw)

if not isinstance(data, dict):
    raise SystemExit(f"Unexpected root JSON structure in {p}")

g = data.setdefault("global", {})
if not isinstance(g, dict):
    raise SystemExit(f"Expected 'global' in {p} to be a JSON object")

changed = not existed
for k, v in [("alt-`", "mod.open:folio"), ("ctrl-shift-y", "mod.open:folio"), ("cmd-shift-y", "mod.open:folio")]:
    if k not in g:
        g[k] = v
        changed = True
        print(f"Bound {k} -> {v}")
    else:
        print(f"Kept existing binding for {k}: {g[k]}")

if existed and not changed:
    sys.exit(0)

tmp = os.path.join(parent_dir, f".{os.path.basename(target_p)}.tmp.{os.getpid()}")
try:
    # Create tmp exclusively as 0600 first so it is never world-readable even momentarily
    init_fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    os.close(init_fd)

    # Clone platform permissions & ACLs (POSIX/NFSv4 on Linux, extended ACLs on macOS); fail closed on error
    if existed:
        subprocess.run(["cp", "-p", target_p, tmp], check=True)

    fd = os.open(tmp, os.O_WRONLY | os.O_TRUNC)
    os.fchmod(fd, orig_mode)
    with os.fdopen(fd, "w", encoding="utf-8") as fp:
        json.dump(data, fp, indent=2, ensure_ascii=False)
        fp.write("\n")
        fp.flush()
        os.fsync(fp.fileno())

    # Restore extended attributes (including system.posix_acl_access after fchmod so ACL mask stays intact);
    # skip non-ACL kernel-managed attributes (e.g. SELinux security.*) if unprivileged user lacks permission
    if orig_xattrs:
        for attr, val in orig_xattrs.items():
            try:
                os.setxattr(tmp, attr, val)
            except OSError as exc:
                if attr.startswith("security.") and exc.errno in (errno.EPERM, errno.EACCES, *UNSUPPORTED_XATTR_ERRNOS):
                    continue
                raise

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
