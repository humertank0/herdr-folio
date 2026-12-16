import { View, div } from "gpui-kit";
import { h_flex, v_flex, TextView } from "gpui-base";
import {
  agents,
  checking,
  closeOverlay,
  exec,
  focused,
  hc,
  machines,
  panes,
  props,
  run,
  settings,
  spaces,
  terminals,
  theme,
  window,
} from "herdr";

export const MAX_TURN_CHARS = 80000;
export const MAX_SEGMENTS = 60;
export const MAX_CODE_CARD_LINES = 400;
export const MAX_TOTAL_CODE_LINES = 800;
export const MAX_CODE_LINE_CHARS = 4000;

// Strict allowlist of recognized coding agents; never pass arbitrary terminal-reported strings to child processes
const KNOWN_AGENT_MAP = new Map([
  ["agy", "agy"],
  ["antigravity", "agy"],
  ["antigravity-cli", "agy"],
  ["claude", "claude"],
  ["claude-code", "claude"],
  ["codex", "codex"],
  ["openai-codex", "codex"],
  ["pi", "pi"],
  ["omp", "omp"],
  ["oh-my-pi", "omp"],
]);

const SAFE_SESSION_ID_RE = /^(?!\.\.?$)(?!.*\.\.)[A-Za-z0-9._-]{1,128}$/;

export function normalizeAgentKind(app, programKey) {
  for (const raw of [app, programKey]) {
    if (typeof raw !== "string") continue;
    const clean = raw.trim().toLowerCase();
    if (KNOWN_AGENT_MAP.has(clean)) return KNOWN_AGENT_MAP.get(clean);
  }
  return "";
}

export function normPathKey(raw) {
  if (typeof raw !== "string" || !raw.trim()) return "";
  let s = raw.trim().replace(/\\/g, "/").replace(/\/+$/, "");
  if (/^[a-zA-Z]:/.test(s)) s = s.toLowerCase();
  return s;
}

export function extractArgvSessionHint(argv) {
  if (!Array.isArray(argv)) return "";
  const flags = new Set([
    "--resume",
    "-r",
    "--session",
    "--session-id",
    "--conversation",
    "--conversation-id",
    "--restore",
  ]);
  const cleanToken = (val, allowJsonlPath = false) => {
    if (typeof val !== "string") return "";
    let v = val.trim();
    if (!v || v.startsWith("-") || v.includes("..")) return "";
    v = v.replace(/\\/g, "/");
    if (v.includes("/")) {
      if (!allowJsonlPath || !v.endsWith(".jsonl")) return "";
      v = v.split("/").pop() || "";
    }
    if (v.endsWith(".jsonl")) v = v.slice(0, -6);
    return SAFE_SESSION_ID_RE.test(v) ? v : "";
  };
  for (let i = 0; i < argv.length; i++) {
    const a = String(argv[i] ?? "").trim();
    if (!a) continue;
    const eq = a.indexOf("=");
    if (eq > 0) {
      const f = a.slice(0, eq);
      if (flags.has(f)) {
        const hit = cleanToken(a.slice(eq + 1), f === "--restore" || f === "--session");
        if (hit) return hit;
      }
    }
    if ((flags.has(a) || (i > 0 && a === "resume")) && i + 1 < argv.length) {
      const hit = cleanToken(argv[i + 1], a === "--restore" || a === "--session");
      if (hit) return hit;
    }
  }
  return "";
}

const I18N = {
  en: {
    title: "Folio",
    detecting: "Detecting…",
    syncing: "Syncing…",
    localWin: "This computer",
    full: "Full View",
    codes: (n) => `Code Only (${n})`,
    clip: "Clipboard",
    term: "Terminal",
    older: "◀ Prev",
    newer: "Next ▶",
    refresh: "Refresh",
    split: "◫ Split Right",
    copy: "Copy",
    copied: "✓ Copied",
    copyShown: "Copy shown",
    copiedShown: "✓ Shown copied",
    copyFull: (n) => `Copy all (${n} lines)`,
    copiedFull: "✓ All copied",
    copyOne: "Copy 1-line",
    copiedOne: "✓ 1-line",
    lines: (n) => `${n} ${n === 1 ? "line" : "lines"}`,
    blocksCount: (n) => `${n} code ${n === 1 ? "block" : "blocks"}`,
    clipSource: "Clipboard Markdown",
    clipEmpty: "Clipboard is empty. Copy Markdown (or run /copy in your agent) and click Refresh.",
    termClean: "screen",
    noTerm: "No active terminal found.",
    offline: (m) => `Machine "${m}" is currently unreachable. Switch to Clipboard mode or reconnect.`,
    notAgent: "The focused pane is not a supported coding agent (agy, claude, codex, pi, omp). Switch to Terminal or Clipboard mode.",
    noCwdMatch: (a) => `No ${a.toUpperCase()} transcript matched this pane's exact working folder. Switch to Terminal or Clipboard mode.`,
    ambiguousTitle: (a) => `Cannot verify ${a.toUpperCase()} session ID automatically. Pick the session for this terminal:`,
    switchSession: (shortId) => `#${shortId} ▾`,
    cancelPick: "Cancel",
    sessionBoundEmpty: (shortId) => `Bound to session #${shortId} — no assistant replies recorded in this session yet.`,
    readErr: (msg) => `Read error: ${msg}`,
    noCodeInTurn: "No fenced code blocks in this reply (use ◀ Prev to check earlier replies).",
    truncatedNotice: "\n\n*(Note: Very long output was truncated at 80,000 chars to keep rendering fast.)*",
    cardTruncBanner: (shown, total) => `⚠ Preview capped at ${shown} of ${total} lines (4,000 chars/line max) to keep UI responsive.`,
    cardFoldedBanner: (total) => `⚠ Page preview reached the 800-line limit; this ${total}-line block is folded to keep UI responsive.`,
    rawTruncBanner: "⚠ Input exceeded 80,000 characters and was truncated to keep UI responsive.",
    empty: "Nothing to show yet.",
    hint: "Click Copy (or press 1-9) to copy unwrapped code · [ / ] switches turns · r refreshes",
    langBtn: "中文",
  },
  zh: {
    title: "Folio 阅读",
    detecting: "检测中…",
    syncing: "同步中…",
    localWin: "本机",
    full: "完整排版",
    codes: (n) => `仅代码块 (${n})`,
    clip: "剪贴板",
    term: "终端清洗",
    older: "◀ 旧",
    newer: "新 ▶",
    refresh: "刷新",
    split: "◫ 右侧分屏",
    copy: "复制代码",
    copied: "✓ 已复制",
    copyShown: "复制当前预览",
    copiedShown: "✓ 已复制预览",
    copyFull: (n) => `复制全部 (${n} 行)`,
    copiedFull: "✓ 已复制全部",
    copyOne: "复制为单行",
    copiedOne: "✓ 已合并单行",
    lines: (n) => `${n} 行`,
    blocksCount: (n) => `共 ${n} 个代码块`,
    clipSource: "剪贴板 Markdown / 代码",
    clipEmpty: "剪贴板目前为空（可在 Agent 输入 /copy 后点此自动拆代码块）",
    termClean: "屏幕清洗",
    noTerm: "未找到活动终端",
    offline: (m) => `远端机器 "${m}" 当前未连接或不可达，可切换到「剪贴板」模式使用。`,
    notAgent: "当前焦点终端不是受支持的 Agent 会话（agy / claude / codex / pi / omp），已禁止跨会话读取；可切换到「终端清洗」或「剪贴板」模式。",
    noCwdMatch: (a) => `未找到与当前工作目录精确匹配的 ${a.toUpperCase()} 会话记录（绝不跨目录回退读取）；可切换到「终端清洗」或「剪贴板」模式。`,
    ambiguousTitle: (a) => `未能通过进程凭据自动确认当前终端的 ${a.toUpperCase()} 会话 ID，请点击选择要绑定的会话：`,
    switchSession: (shortId) => `#${shortId} ▾`,
    cancelPick: "取消切换",
    sessionBoundEmpty: (shortId) => `已精确绑定会话 #${shortId}，该会话目前尚无 AI 回复内容。`,
    readErr: (msg) => `读取失败: ${msg}`,
    noCodeInTurn: "当前这条回复里没有代码块（可点 ◀ 旧 查看上一条回复）。",
    truncatedNotice: "\n\n*(注：单条超长内容已按 80,000 字符截断以保证流畅渲染)*",
    cardTruncBanner: (shown, total) => `⚠ 为防大文本卡顿，当前仅渲染前 ${shown} / 共 ${total} 行（单行上限 4,000 字符）。`,
    cardFoldedBanner: (total) => `⚠ 整页代码预览已达 800 行上限，当前卡片（共 ${total} 行）已折叠以防界面卡顿。`,
    rawTruncBanner: "⚠ 输入内容超过 80,000 字符上限，已自动截断以防界面卡顿。",
    empty: "暂无内容。",
    hint: "点击右上角「复制代码」或按数字键 1-9 秒复制无折行纯净命令 · 按 [ / ] 切换历史回复 · r 刷新",
    langBtn: "EN",
  },
};

function detectDefaultLang() {
  try {
    const saved = localStorage.getItem("folio.lang");
    if (saved === "zh" || saved === "en") return saved;
  } catch {}
  try {
    const loc = Intl.DateTimeFormat().resolvedOptions().locale || "";
    if (loc.toLowerCase().startsWith("zh")) return "zh";
  } catch {}
  return "en";
}

export function withAlpha(color, alphaHex, fallback) {
  if (typeof color !== "string" || !color.startsWith("#")) return fallback;
  const hex = color.slice(1);
  if (/^[0-9a-fA-F]{6}$/.test(hex)) return `#${hex}${alphaHex}`;
  if (/^[0-9a-fA-F]{8}$/.test(hex)) return `#${hex.slice(0, 6)}${alphaHex}`;
  if (/^[0-9a-fA-F]{3}$/.test(hex)) {
    const r = hex[0] + hex[0];
    const g = hex[1] + hex[1];
    const b = hex[2] + hex[2];
    return `#${r}${g}${b}${alphaHex}`;
  }
  return fallback;
}

export function sanitizeText(raw) {
  return String(raw ?? "")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/\x1b\[[0-9;?]*[ -/]*[@-~]/g, "")
    .replace(/\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)/g, "")
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, "");
}

export function clampRawInput(raw) {
  const clean = sanitizeText(raw);
  if (clean.length > MAX_TURN_CHARS) {
    return { text: clean.slice(0, MAX_TURN_CHARS), truncated: true };
  }
  return { text: clean, truncated: false };
}

// Strict session-ID & workspace-bound Python extractor:
// Args after `--`: <kind> <cwd> <fg_pid> <argv_hint> <pinned_uid> <pinned_proc_inst>
export const PY_EXTRACTOR = `
import sys, os, re, glob, json, stat, hashlib, sqlite3, datetime, subprocess
from urllib.parse import unquote, urlparse

argv = sys.argv[2:] if (len(sys.argv) > 1 and sys.argv[1] == "--") else sys.argv[1:]
kind             = (argv[0] if len(argv) > 0 else "").strip()
cwd              = (argv[1] if len(argv) > 1 else "").strip()
fg_pid           = int(argv[2]) if (len(argv) > 2 and argv[2].isdigit()) else 0
argv_hint        = (argv[3] if len(argv) > 3 else "").strip()
pinned_uid       = (argv[4] if len(argv) > 4 else "").strip()
pinned_proc_inst = (argv[5] if len(argv) > 5 else "").strip()

ALLOWED = {"agy", "claude", "codex", "pi", "omp"}
UUID_RE = re.compile(r"^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$")
SAFE_ID_RE = re.compile(r"^(?!\\.\\.?$)(?!.*\\.\\.)[A-Za-z0-9._-]{1,128}$")
UID_RE = re.compile(r"^[0-9a-f]{24}$")

if kind not in ALLOWED or not cwd:
    print(json.dumps({"ok": False, "reason": "invalid", "turns": [], "candidates": [], "procInst": ""}))
    sys.exit(0)

is_win = (os.name == "nt")

def get_proc_inst(pid):
    if pid <= 0:
        return ""
    if is_win:
        try:
            import ctypes
            import ctypes.wintypes as wt
            h = ctypes.windll.kernel32.OpenProcess(0x1000, False, pid)
            if not h:
                return ""
            try:
                ct, et, kt, ut = wt.FILETIME(), wt.FILETIME(), wt.FILETIME(), wt.FILETIME()
                if ctypes.windll.kernel32.GetProcessTimes(h, ctypes.byref(ct), ctypes.byref(et), ctypes.byref(kt), ctypes.byref(ut)):
                    ft = (int(ct.dwHighDateTime) << 32) | int(ct.dwLowDateTime)
                    if ft > 0:
                        return f"win:{pid}:{ft}"
            finally:
                ctypes.windll.kernel32.CloseHandle(h)
        except Exception:
            return ""
        return ""
    stat_file = f"/proc/{pid}/stat"
    if os.path.isfile(stat_file):
        try:
            boot_id = ""
            if os.path.isfile("/proc/sys/kernel/random/boot_id"):
                with open("/proc/sys/kernel/random/boot_id", "r", encoding="utf-8", errors="ignore") as bfp:
                    boot_id = bfp.read().strip()
            with open(stat_file, "r", encoding="utf-8", errors="ignore") as sfp:
                sraw = sfp.read()
            rp = sraw.rfind(")")
            if rp > 0:
                fields = sraw[rp + 2:].split()
                if len(fields) > 19 and fields[19].isdigit():
                    return f"linux:{boot_id}:{pid}:{fields[19]}"
        except Exception:
            return ""
    try:
        out = subprocess.check_output(["ps", "-p", str(pid), "-o", "lstart="], text=True, timeout=2).strip()
        if out:
            return f"posix:{pid}:" + re.sub(r"\\s+", "_", out)
    except Exception:
        pass
    return ""

def norm_path(p):
    if not p or not isinstance(p, str):
        return ""
    s = p.strip()
    if s.startswith("file://"):
        u = urlparse(s)
        s = unquote(u.path or "")
        if len(s) >= 3 and s[0] == "/" and s[2] == ":":
            s = s[1:]
    s = s.replace("\\\\", "/").rstrip("/")
    if is_win or (len(s) >= 2 and s[1] == ":"):
        s = s.lower()
    return s

target_cwd = norm_path(cwd)
if not target_cwd:
    print(json.dumps({"ok": False, "reason": "invalid", "turns": [], "candidates": [], "procInst": ""}))
    sys.exit(0)

def is_reparse_or_link(p):
    try:
        if os.path.islink(p):
            return True
        isj = getattr(os.path, "isjunction", None)
        if callable(isj) and isj(p):
            return True
        lst = os.lstat(p)
        if stat.S_ISLNK(lst.st_mode):
            return True
        attrs = int(getattr(lst, "st_file_attributes", 0) or 0)
        if attrs & 0x400:  # FILE_ATTRIBUTE_REPARSE_POINT (catches NTFS junctions, symlinks, mount points)
            return True
        return False
    except Exception:
        return True

# Walks every intermediate component under realpath(root), rejects any symlink or NTFS junction/reparse point,
# and proves normcase(realpath(target)) == normcase(join(realpath(root), *rel_parts)).
def safe_subpath(root, rel_path, want_dir=False):
    try:
        if not os.path.isdir(root):
            return None
        real_root = os.path.realpath(root)
        raw_rel = rel_path.replace("\\\\", "/").strip("/")
        if not raw_rel:
            return None
        parts = [seg for seg in raw_rel.split("/") if seg]
        if not parts or any(seg in (".", "..") or ":" in seg for seg in parts):
            return None
        cur = real_root
        for seg in parts:
            cur = os.path.join(cur, seg)
            if not os.path.lexists(cur) or is_reparse_or_link(cur):
                return None
        real_cand = os.path.realpath(cur)
        expected = os.path.join(real_root, *parts)
        if os.path.normcase(real_cand) != os.path.normcase(expected):
            return None
        if want_dir:
            return real_cand if os.path.isdir(real_cand) else None
        return real_cand if os.path.isfile(real_cand) else None
    except Exception:
        return None

def safe_under_root(candidate, root):
    try:
        if not os.path.isdir(root):
            return None
        real_root = os.path.realpath(root)
        abs_cand = os.path.abspath(candidate)
        nr = os.path.normcase(real_root)
        nc = os.path.normcase(abs_cand)
        if nc == nr or os.path.commonpath([nr, nc]) != nr:
            return None
        rel = os.path.relpath(abs_cand, real_root)
        return safe_subpath(real_root, rel, want_dir=False)
    except Exception:
        return None

def read_bounded_json(path, max_bytes=16384):
    try:
        if is_reparse_or_link(path):
            return None
        lst = os.lstat(path)
        if not stat.S_ISREG(lst.st_mode):
            return None
        if lst.st_size <= 0 or lst.st_size > max_bytes:
            return None
        with open(path, "rb") as fp:
            raw = fp.read(max_bytes + 1)
        if len(raw) == 0 or len(raw) > max_bytes:
            return None
        return json.loads(raw.decode("utf-8", errors="ignore"))
    except Exception:
        return None

# Bounded byte-chunk header reader: never reads an unbounded multi-MB single line into memory
def head_lines(path, count=25, max_bytes=65536, max_line=65536):
    try:
        with open(path, "rb") as fp:
            raw = fp.read(max_bytes + 1)
        if not raw:
            return []
        chunk = raw[:max_bytes]
        lines = chunk.decode("utf-8", errors="ignore").splitlines()
        if len(raw) > max_bytes and not chunk.endswith((b"\\n", b"\\r")):
            lines = lines[:-1]
        return [l for l in lines[:count] if l and len(l) <= max_line]
    except Exception:
        return []

def tail_lines(path, max_bytes=1500000, max_line=524288):
    try:
        sz = os.path.getsize(path)
        start = max(0, sz - max_bytes)
        with open(path, "rb") as fp:
            if start > 0:
                fp.seek(start)
            raw = fp.read(sz - start)
        lines = raw.decode("utf-8", errors="ignore").splitlines()
        if start > 0 and lines:
            lines = lines[1:]
        return [l for l in lines if l and len(l) <= max_line]
    except Exception:
        return []

def make_turn(time_str, raw_text, limit=80000):
    s = raw_text.strip()
    if len(s) > limit:
        return {"time": time_str, "text": s[:limit], "rawTruncated": True}
    return {"time": time_str, "text": s, "rawTruncated": False}

def make_uid(key_path):
    return hashlib.sha256(os.path.normcase(key_path).encode("utf-8", errors="ignore")).hexdigest()[:24]

def fmt_mtime(ms):
    try:
        return datetime.datetime.fromtimestamp(ms / 1000.0).strftime("%m-%d %H:%M")
    except Exception:
        return ""

def parse_agy_turns(path):
    if not path:
        return []
    turns = []
    for line in tail_lines(path):
        if "PLANNER_RESPONSE" not in line:
            continue
        try:
            o = json.loads(line)
        except Exception:
            continue
        if o.get("type") == "PLANNER_RESPONSE":
            c = o.get("content")
            if isinstance(c, str) and c.strip():
                turns.append(make_turn(str(o.get("created_at") or ""), c))
    return turns[-10:]

def parse_codex_turns(path):
    if not path:
        return []
    turns = []
    for line in tail_lines(path):
        if "response_item" not in line:
            continue
        try:
            o = json.loads(line)
        except Exception:
            continue
        p = o.get("payload") or {}
        if o.get("type") == "response_item" and p.get("role") == "assistant":
            parts = []
            for item in (p.get("content") or []):
                if isinstance(item, dict) and item.get("type") in ("output_text", "text") and item.get("text"):
                    parts.append(str(item["text"]))
            txt = "\\n".join(parts).strip()
            if txt:
                turns.append(make_turn(str(o.get("timestamp") or ""), txt))
    return turns[-10:]

def parse_claude_turns(path):
    if not path:
        return []
    turns = []
    for line in tail_lines(path):
        if '"assistant"' not in line:
            continue
        try:
            o = json.loads(line)
        except Exception:
            continue
        if o.get("type") == "assistant":
            m = o.get("message") or {}
            parts = []
            content = m.get("content")
            if isinstance(content, str):
                parts.append(content)
            elif isinstance(content, list):
                for item in content:
                    if isinstance(item, dict) and item.get("type") == "text" and item.get("text"):
                        parts.append(str(item["text"]))
            txt = "\\n".join(parts).strip()
            if txt:
                turns.append(make_turn(str(o.get("timestamp") or ""), txt))
    return turns[-10:]

def parse_pi_turns(path):
    if not path:
        return []
    turns = []
    for line in tail_lines(path):
        if '"assistant"' not in line:
            continue
        try:
            o = json.loads(line)
        except Exception:
            continue
        m = o.get("message") or {}
        if o.get("type") == "message" and m.get("role") == "assistant":
            parts = []
            content = m.get("content")
            if isinstance(content, str):
                parts.append(content)
            elif isinstance(content, list):
                for item in content:
                    if isinstance(item, dict) and item.get("type") == "text" and item.get("text"):
                        parts.append(str(item["text"]))
            txt = "\\n".join(parts).strip()
            if txt:
                turns.append(make_turn(str(o.get("timestamp") or ""), txt))
    return turns[-10:]

home = os.path.expanduser("~")
live_proc_inst = get_proc_inst(fg_pid)
candidates = []

if kind == "agy":
    db_path = os.path.join(home, ".gemini", "antigravity-cli", "conversation_summaries.db")
    brain_root = os.path.join(home, ".gemini", "antigravity-cli", "brain")
    if os.path.isfile(db_path) and os.path.isdir(brain_root):
        real_brain = os.path.realpath(brain_root)
        try:
            con = sqlite3.connect(f"file:{db_path}?mode=ro", uri=True)
            rows = con.execute(
                "SELECT conversation_id, title, workspace_uris, step_count, not_fully_idle FROM conversation_summaries WHERE nesting_depth = 0 ORDER BY last_modified_time DESC LIMIT 60"
            ).fetchall()
            con.close()
            for cid, rtitle, ws_raw, step_count, active_flag in rows:
                if not isinstance(cid, str) or not UUID_RE.match(cid):
                    continue
                try:
                    uris = json.loads(ws_raw or "[]")
                except Exception:
                    uris = []
                norm_uris = [norm_path(u) for u in uris if u]
                if target_cwd not in norm_uris:
                    continue
                # Walk every component under real_brain (blocks NTFS junctions, symlinks, and intra-brain cross-session links)
                cdir = safe_subpath(real_brain, cid, want_dir=True)
                if not cdir:
                    continue
                raw_p1 = os.path.join(cdir, ".system_generated", "logs", "transcript_full.jsonl")
                raw_p2 = os.path.join(cdir, ".system_generated", "logs", "transcript.jsonl")
                f1 = safe_subpath(real_brain, f"{cid}/.system_generated/logs/transcript_full.jsonl", want_dir=False)
                f2 = safe_subpath(real_brain, f"{cid}/.system_generated/logs/transcript.jsonl", want_dir=False)
                if os.path.lexists(raw_p1) and not f1:
                    continue
                if os.path.lexists(raw_p2) and not f2:
                    continue
                # Also reject if intermediate .system_generated or logs is a reparse point / junction
                sg_raw = os.path.join(cdir, ".system_generated")
                if os.path.lexists(sg_raw) and not safe_subpath(real_brain, f"{cid}/.system_generated", want_dir=True):
                    continue
                lg_raw = os.path.join(sg_raw, "logs")
                if os.path.lexists(lg_raw) and not safe_subpath(real_brain, f"{cid}/.system_generated/logs", want_dir=True):
                    continue
                real_f = f1 or f2
                if not real_f and not bool(active_flag):
                    continue
                mtime_ms = int(os.path.getmtime(real_f or cdir) * 1000)
                lbl = (rtitle or "").strip() or f"Conversation {cid[:8]}"
                # Always derive Antigravity UID from verified conversation directory cdir so first reply creation never changes UID
                candidates.append({"uid": make_uid(cdir), "id": cid, "stem": cid, "file": real_f, "mtimeMs": mtime_ms, "label": lbl[:80]})
        except Exception:
            candidates = []
elif kind == "codex":
    codex_root = os.path.join(home, ".codex", "sessions")
    files = sorted(glob.glob(os.path.join(codex_root, "*/*/*/*.jsonl")), key=os.path.getmtime, reverse=True)
    for f in files[:40]:
        real_f = safe_under_root(f, codex_root)
        if not real_f:
            continue
        stem = os.path.splitext(os.path.basename(real_f))[0]
        sid = ""
        matched = False
        for line in head_lines(real_f, 10):
            try:
                o = json.loads(line)
            except Exception:
                continue
            if o.get("type") == "session_meta":
                pl = o.get("payload") or {}
                matched = (norm_path(pl.get("cwd") or "") == target_cwd)
                sid = str(pl.get("id") or stem).strip()
                break
        if matched and SAFE_ID_RE.match(sid):
            mtime_ms = int(os.path.getmtime(real_f) * 1000)
            candidates.append({"uid": make_uid(real_f), "id": sid, "stem": stem, "file": real_f, "mtimeMs": mtime_ms, "label": f"Codex {fmt_mtime(mtime_ms)}"})
elif kind == "claude":
    claude_root = os.path.join(home, ".claude", "projects")
    files = sorted(glob.glob(os.path.join(claude_root, "*/*.jsonl")), key=os.path.getmtime, reverse=True)
    for f in files[:40]:
        real_f = safe_under_root(f, claude_root)
        if not real_f:
            continue
        stem = os.path.splitext(os.path.basename(real_f))[0]
        matched = False
        seen_cwd = False
        sid = stem
        for line in head_lines(real_f, 30):
            if '"cwd"' not in line:
                continue
            try:
                o = json.loads(line)
            except Exception:
                continue
            raw_c = o.get("cwd")
            if isinstance(raw_c, str) and raw_c.strip():
                seen_cwd = True
                matched = (norm_path(raw_c) == target_cwd)
                if isinstance(o.get("sessionId"), str) and o["sessionId"].strip():
                    sid = o["sessionId"].strip()
                break
        if not seen_cwd:
            for line in tail_lines(real_f, 131072):
                if '"cwd"' not in line:
                    continue
                try:
                    o = json.loads(line)
                except Exception:
                    continue
                raw_c = o.get("cwd")
                if isinstance(raw_c, str) and raw_c.strip():
                    seen_cwd = True
                    matched = (norm_path(raw_c) == target_cwd)
                    if isinstance(o.get("sessionId"), str) and o["sessionId"].strip():
                        sid = o["sessionId"].strip()
                    break
        if matched and SAFE_ID_RE.match(sid):
            mtime_ms = int(os.path.getmtime(real_f) * 1000)
            candidates.append({"uid": make_uid(real_f), "id": sid, "stem": stem, "file": real_f, "mtimeMs": mtime_ms, "label": f"Claude {fmt_mtime(mtime_ms)}"})
elif kind in ("pi", "omp"):
    sub_dir = ".pi" if kind == "pi" else ".omp"
    pi_root = os.path.join(home, sub_dir, "agent", "sessions")
    files = sorted(glob.glob(os.path.join(pi_root, "*/*.jsonl")), key=os.path.getmtime, reverse=True)
    for f in files[:40]:
        real_f = safe_under_root(f, pi_root)
        if not real_f:
            continue
        stem = os.path.splitext(os.path.basename(real_f))[0]
        matched = False
        sid = stem
        for line in head_lines(real_f, 10):
            try:
                o = json.loads(line)
            except Exception:
                continue
            if o.get("type") == "session":
                matched = (norm_path(o.get("cwd") or "") == target_cwd)
                if isinstance(o.get("id"), str) and o["id"].strip():
                    sid = o["id"].strip()
                break
        if matched and SAFE_ID_RE.match(sid):
            mtime_ms = int(os.path.getmtime(real_f) * 1000)
            candidates.append({"uid": make_uid(real_f), "id": sid, "stem": stem, "file": real_f, "mtimeMs": mtime_ms, "label": f"{kind.upper()} {fmt_mtime(mtime_ms)}"})

candidates.sort(key=lambda c: c["mtimeMs"], reverse=True)
summary = [{"uid": c["uid"], "id": c["id"], "label": c["label"], "updated": fmt_mtime(c["mtimeMs"])} for c in candidates[:12]]

# Exact-ID priority + multi-match rejection (never picks newest on collision; no suffix matching)
def find_unique_cand(tok, allow_stem=True):
    if not tok or not SAFE_ID_RE.match(tok):
        return (None, False)
    exact = [c for c in candidates if c["id"] == tok]
    if len(exact) == 1:
        return (exact[0], False)
    if len(exact) > 1:
        return (None, True)
    if allow_stem:
        by_stem = [c for c in candidates if c["stem"] == tok]
        if len(by_stem) == 1:
            return (by_stem[0], False)
        if len(by_stem) > 1:
            return (None, True)
    return (None, False)

def resolve_by_pid(pid):
    if pid <= 0:
        return (None, False)
    hits = {}
    conflict = False
    if kind == "claude":
        sess_root = os.path.join(home, ".claude", "sessions")
        pfile = safe_subpath(sess_root, f"{pid}.json", want_dir=False) if os.path.isdir(sess_root) else None
        if pfile and os.path.basename(pfile) == f"{pid}.json":
            o = read_bounded_json(pfile, 16384)
            if isinstance(o, dict) and int(o.get("pid") or 0) == pid:
                raw_sid = str(o.get("sessionId") or "").strip()
                if raw_sid:
                    hit, collided = find_unique_cand(raw_sid, allow_stem=False)
                    if collided or not hit:
                        conflict = True
                    else:
                        hits[hit["uid"]] = hit
    if os.path.isdir(f"/proc/{pid}"):
        pids = [pid]
        try:
            for ch_file in glob.glob(f"/proc/{pid}/task/*/children"):
                with open(ch_file, "r", encoding="utf-8", errors="ignore") as fp:
                    for tok in fp.read().split():
                        if tok.isdigit() and len(pids) < 16:
                            pids.append(int(tok))
        except Exception:
            pass
        pres_root = os.path.realpath(os.path.join(home, ".gemini", "antigravity-cli", "presence"))
        codex_locks = os.path.realpath(os.path.join(home, ".codex", "thread-writer-locks"))
        file_map = {c["file"]: c for c in candidates if c["file"]}
        for p in pids:
            fd_dir = f"/proc/{p}/fd"
            if not os.path.isdir(fd_dir):
                continue
            try:
                names = os.listdir(fd_dir)[:128]
            except Exception:
                continue
            for n in names:
                try:
                    t_real = os.path.realpath(os.path.join(fd_dir, n))
                except Exception:
                    continue
                if t_real in file_map:
                    c = file_map[t_real]
                    hits[c["uid"]] = c
                    continue
                base = os.path.basename(t_real)
                if kind == "agy" and base.endswith(".lock") and os.path.dirname(t_real) == pres_root:
                    hit, collided = find_unique_cand(base[:-5], allow_stem=False)
                    if collided or not hit:
                        conflict = True
                    else:
                        hits[hit["uid"]] = hit
                if kind == "codex" and base.endswith(".lock") and os.path.dirname(t_real) == codex_locks:
                    hit, collided = find_unique_cand(base[:-5], allow_stem=False)
                    if collided or not hit:
                        conflict = True
                    else:
                        hits[hit["uid"]] = hit
    if conflict or len(hits) > 1:
        return (None, True)
    if len(hits) == 1:
        return (next(iter(hits.values())), False)
    return (None, False)

chosen = None
bound_by = ""
pin_invalidated = False

if pinned_uid:
    inst_ok = (fg_pid > 0 and bool(live_proc_inst) and pinned_proc_inst == live_proc_inst) or (
        not live_proc_inst and pinned_proc_inst == "__EPHEMERAL__"
    )
    if not inst_ok:
        pin_invalidated = True
    elif UID_RE.match(pinned_uid):
        uid_matches = [c for c in candidates if c["uid"] == pinned_uid]
        if len(uid_matches) == 1:
            chosen = uid_matches[0]
            bound_by = "user"
    if not chosen and not pin_invalidated:
        reason = "ambiguous" if candidates else "none"
        print(json.dumps({"ok": False, "reason": reason, "turns": [], "candidates": summary, "procInst": live_proc_inst, "pinInvalidated": True}, ensure_ascii=False))
        sys.exit(0)

if not chosen:
    argv_hit, argv_collided = find_unique_cand(argv_hint, allow_stem=True) if argv_hint else (None, False)
    pid_hit, pid_conflict = resolve_by_pid(fg_pid) if fg_pid > 0 else (None, False)
    if argv_collided or pid_conflict:
        chosen = None
    elif argv_hint and pid_hit:
        if argv_hit and argv_hit["uid"] == pid_hit["uid"]:
            chosen = pid_hit
            bound_by = "pid"
        else:
            chosen = None
    elif pid_hit:
        chosen = pid_hit
        bound_by = "pid"
    elif argv_hit:
        chosen = argv_hit
        bound_by = "argv"

if not chosen:
    reason = "ambiguous" if candidates else "none"
    print(json.dumps({
        "ok": False,
        "reason": reason,
        "turns": [],
        "candidates": summary if candidates else [],
        "procInst": live_proc_inst,
        "pinInvalidated": pin_invalidated,
    }, ensure_ascii=False))
    sys.exit(0)

if kind == "agy":
    turns = parse_agy_turns(chosen["file"])
elif kind == "codex":
    turns = parse_codex_turns(chosen["file"])
elif kind == "claude":
    turns = parse_claude_turns(chosen["file"])
else:
    turns = parse_pi_turns(chosen["file"])

print(json.dumps({
    "ok": True,
    "agent": kind,
    "sessionId": chosen["id"],
    "sessionUid": chosen["uid"],
    "sessionLabel": chosen["label"],
    "boundBy": bound_by,
    "procInst": live_proc_inst,
    "pinInvalidated": pin_invalidated,
    "turns": turns,
    "candidates": summary,
}, ensure_ascii=False))
`;

// Strict session-ID & workspace-bound Node.js extractor:
// Args after `--`: <kind> <cwd> <fg_pid> <argv_hint> <pinned_uid> <pinned_proc_inst>
export const NODE_EXTRACTOR = `
const fs = require("fs"), path = require("path"), os = require("os"), crypto = require("crypto");
const { execFileSync } = require("child_process");
const kind           = String(process.argv[1] || "").trim();
const cwd            = String(process.argv[2] || "").trim();
const fgPid          = /^\\d+$/.test(String(process.argv[3] || "")) ? Number(process.argv[3]) : 0;
const argvHint       = String(process.argv[4] || "").trim();
const pinnedUid      = String(process.argv[5] || "").trim();
const pinnedProcInst = String(process.argv[6] || "").trim();

const ALLOWED = new Set(["agy", "claude", "codex", "pi", "omp"]);
const UUID_RE = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;
const SAFE_ID_RE = /^(?!\\.\\.?$)(?!.*\\.\\.)[A-Za-z0-9._-]{1,128}$/;
const UID_RE = /^[0-9a-f]{24}$/;

if (!ALLOWED.has(kind) || !cwd) {
  process.stdout.write(JSON.stringify({ ok: false, reason: "invalid", turns: [], candidates: [], procInst: "" }));
  process.exit(0);
}

const isWin = process.platform === "win32";

function getProcInst(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return "";
  if (isWin) {
    const pyCode = "import ctypes,ctypes.wintypes as w,sys;h=ctypes.windll.kernel32.OpenProcess(0x1000,0,int(sys.argv[-1]));c,e,k,u=w.FILETIME(),w.FILETIME(),w.FILETIME(),w.FILETIME();ok=ctypes.windll.kernel32.GetProcessTimes(h,ctypes.byref(c),ctypes.byref(e),ctypes.byref(k),ctypes.byref(u)) if h else 0;ctypes.windll.kernel32.CloseHandle(h) if h else 0;print((c.dwHighDateTime<<32)|c.dwLowDateTime if ok else 0)";
    for (const pyCmd of ["python", "python3"]) {
      try {
        const out = execFileSync(pyCmd, ["-c", pyCode, "--", String(pid)], { encoding: "utf8", timeout: 1500, stdio: ["ignore", "pipe", "ignore"] }).trim();
        if (/^[1-9]\\d*$/.test(out)) return "win:" + pid + ":" + out;
      } catch {}
    }
    for (const psCmd of ["pwsh", "powershell.exe"]) {
      try {
        const out = execFileSync(psCmd, ["-NoProfile", "-Command", "(Get-Process -Id " + pid + " -ErrorAction Stop).StartTime.ToFileTimeUtc()"], { encoding: "utf8", timeout: 2500, stdio: ["ignore", "pipe", "ignore"] }).trim();
        if (/^[1-9]\\d*$/.test(out)) return "win:" + pid + ":" + out;
      } catch {}
    }
    return "";
  }
  const statFile = "/proc/" + pid + "/stat";
  if (fs.existsSync(statFile)) {
    try {
      let bootId = "";
      if (fs.existsSync("/proc/sys/kernel/random/boot_id")) {
        bootId = fs.readFileSync("/proc/sys/kernel/random/boot_id", "utf8").trim();
      }
      const sraw = fs.readFileSync(statFile, "utf8");
      const rp = sraw.lastIndexOf(")");
      if (rp > 0) {
        const fields = sraw.slice(rp + 2).trim().split(/\\s+/);
        if (fields.length > 19 && /^\\d+$/.test(fields[19])) {
          return "linux:" + bootId + ":" + pid + ":" + fields[19];
        }
      }
    } catch { return ""; }
  }
  try {
    const out = execFileSync("ps", ["-p", String(pid), "-o", "lstart="], { encoding: "utf8", timeout: 1500, stdio: ["ignore", "pipe", "ignore"] }).trim();
    if (out) return "posix:" + pid + ":" + out.replace(/\\s+/g, "_");
  } catch {}
  return "";
}

function normPath(p) {
  if (!p || typeof p !== "string") return "";
  let s = p.trim();
  if (s.startsWith("file://")) {
    try {
      const u = new URL(s);
      s = decodeURIComponent(u.pathname || "");
      if (/^\\/[a-zA-Z]:/.test(s)) s = s.slice(1);
    } catch { return ""; }
  }
  s = s.replace(/\\\\/g, "/").replace(/\\/+$/, "");
  if (isWin || /^[a-zA-Z]:/.test(s)) s = s.toLowerCase();
  return s;
}

const targetCwd = normPath(cwd);
if (!targetCwd) {
  process.stdout.write(JSON.stringify({ ok: false, reason: "invalid", turns: [], candidates: [], procInst: "" }));
  process.exit(0);
}

const cmpPath = (s) => (isWin ? s.toLowerCase() : s);

function safeSubpath(root, relSubpath, wantDir = false) {
  try {
    if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) return null;
    const realRoot = fs.realpathSync(root);
    const cleanRel = String(relSubpath || "").replace(/\\\\/g, "/").replace(/^\\/+|\\/+$/g, "");
    if (!cleanRel) return null;
    const parts = cleanRel.split("/").filter(Boolean);
    if (!parts.length || parts.some(seg => seg === "." || seg === ".." || seg.includes(":"))) return null;
    let cur = realRoot;
    for (const seg of parts) {
      cur = path.join(cur, seg);
      const lst = fs.lstatSync(cur);
      if (lst.isSymbolicLink()) return null;
    }
    const realCand = fs.realpathSync(cur);
    const expected = path.join(realRoot, ...parts);
    if (cmpPath(realCand) !== cmpPath(expected)) return null;
    const st = fs.statSync(realCand);
    if (wantDir ? !st.isDirectory() : !st.isFile()) return null;
    return realCand;
  } catch {
    return null;
  }
}

function safeUnderRoot(candidate, root) {
  try {
    if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) return null;
    const realRoot = fs.realpathSync(root);
    const absCand = path.resolve(candidate);
    const rel = path.relative(cmpPath(realRoot), cmpPath(absCand));
    if (!rel || rel === "." || /^\\.\\.(?:[\\\\/]|$)/.test(rel) || path.isAbsolute(rel)) return null;
    const realRel = path.relative(realRoot, absCand);
    return safeSubpath(realRoot, realRel, false);
  } catch {
    return null;
  }
}

function readBoundedJson(file, maxBytes = 16384) {
  let fd = null;
  try {
    const lst = fs.lstatSync(file);
    if (lst.isSymbolicLink() || !lst.isFile() || lst.size <= 0 || lst.size > maxBytes) return null;
    fd = fs.openSync(file, "r");
    const buf = Buffer.alloc(Math.min(lst.size, maxBytes));
    const got = fs.readSync(fd, buf, 0, buf.length, 0);
    if (got <= 0) return null;
    return JSON.parse(buf.subarray(0, got).toString("utf8"));
  } catch {
    return null;
  } finally {
    if (fd !== null) {
      try { fs.closeSync(fd); } catch {}
    }
  }
}

const home = os.homedir();

function walk(dir, depth, matchFn, out = []) {
  if (depth < 0 || out.length >= 400 || !fs.existsSync(dir)) return out;
  let entries = [];
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of entries) {
    if (out.length >= 400) break;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walk(full, depth - 1, matchFn, out);
    else if (matchFn(full, e.name)) {
      try { out.push({ full, mtime: fs.statSync(full).mtimeMs }); } catch {}
    }
  }
  return out;
}

function readHeadLines(file, maxBytes = 65536, maxLines = 25, maxLine = 65536) {
  let fd = null;
  try {
    const st = fs.statSync(file);
    const len = Math.min(st.size, maxBytes + 1);
    if (len <= 0) return [];
    fd = fs.openSync(file, "r");
    const buf = Buffer.alloc(len);
    fs.readSync(fd, buf, 0, len, 0);
    const chunk = buf.subarray(0, Math.min(len, maxBytes));
    let lines = chunk.toString("utf8").split(/\\r?\\n/);
    if (len > maxBytes && chunk[chunk.length - 1] !== 10 && chunk[chunk.length - 1] !== 13) {
      lines.pop();
    }
    return lines.slice(0, maxLines).filter(l => l.length > 0 && l.length <= maxLine);
  } catch { return []; }
  finally { if (fd !== null) { try { fs.closeSync(fd); } catch {} } }
}

function readTailLines(file, maxBytes = 1500000, maxLine = 524288) {
  let fd = null;
  try {
    const st = fs.statSync(file);
    const start = Math.max(0, st.size - maxBytes);
    const len = st.size - start;
    if (len <= 0) return [];
    fd = fs.openSync(file, "r");
    const buf = Buffer.alloc(len);
    fs.readSync(fd, buf, 0, len, start);
    const lines = buf.toString("utf8").split(/\\r?\\n/);
    if (start > 0) lines.shift();
    return lines.filter(l => l.length > 0 && l.length <= maxLine);
  } catch { return []; }
  finally { if (fd !== null) { try { fs.closeSync(fd); } catch {} } }
}

function makeTurn(timeStr, rawTxt, lim = 80000) {
  const t = String(rawTxt || "").trim();
  if (t.length > lim) return { time: timeStr, text: t.slice(0, lim), rawTruncated: true };
  return { time: timeStr, text: t, rawTruncated: false };
}

function makeUid(keyPath) {
  return crypto.createHash("sha256").update(cmpPath(String(keyPath))).digest("hex").slice(0, 24);
}

const pad2 = (n) => String(n).padStart(2, "0");
function fmtMtime(ms) {
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) return "";
  return pad2(d.getMonth() + 1) + "-" + pad2(d.getDate()) + " " + pad2(d.getHours()) + ":" + pad2(d.getMinutes());
}

function parseAgy(file) {
  if (!file) return [];
  const turns = [];
  for (const line of readTailLines(file)) {
    if (!line.includes("PLANNER_RESPONSE")) continue;
    try {
      const o = JSON.parse(line);
      if (o.type === "PLANNER_RESPONSE" && typeof o.content === "string" && o.content.trim()) {
        turns.push(makeTurn(String(o.created_at || ""), o.content));
      }
    } catch {}
  }
  return turns.slice(-10);
}

function parseCodex(file) {
  if (!file) return [];
  const turns = [];
  for (const line of readTailLines(file)) {
    if (!line.includes("response_item")) continue;
    try {
      const o = JSON.parse(line);
      const p = o.payload || {};
      if (o.type === "response_item" && p.role === "assistant" && Array.isArray(p.content)) {
        const txt = p.content.filter(x => x && (x.type === "output_text" || x.type === "text") && x.text).map(x => String(x.text)).join("\\n").trim();
        if (txt) turns.push(makeTurn(String(o.timestamp || ""), txt));
      }
    } catch {}
  }
  return turns.slice(-10);
}

function parseClaude(file) {
  if (!file) return [];
  const turns = [];
  for (const line of readTailLines(file)) {
    if (!line.includes('"assistant"')) continue;
    try {
      const o = JSON.parse(line);
      const m = o.message || {};
      if (o.type === "assistant") {
        const c = m.content;
        const txt = typeof c === "string" ? c.trim() : Array.isArray(c) ? c.filter(x => x && x.type === "text" && x.text).map(x => String(x.text)).join("\\n").trim() : "";
        if (txt) turns.push(makeTurn(String(o.timestamp || ""), txt));
      }
    } catch {}
  }
  return turns.slice(-10);
}

function parsePi(file) {
  if (!file) return [];
  const turns = [];
  for (const line of readTailLines(file)) {
    if (!line.includes('"assistant"')) continue;
    try {
      const o = JSON.parse(line);
      const m = o.message || {};
      if (o.type === "message" && m.role === "assistant") {
        const c = m.content;
        const txt = typeof c === "string" ? c.trim() : Array.isArray(c) ? c.filter(x => x && x.type === "text" && x.text).map(x => String(x.text)).join("\\n").trim() : "";
        if (txt) turns.push(makeTurn(String(o.timestamp || ""), txt));
      }
    } catch {}
  }
  return turns.slice(-10);
}

const liveProcInst = getProcInst(fgPid);
const candidates = [];

if (kind === "agy") {
  const dbPath = path.join(home, ".gemini", "antigravity-cli", "conversation_summaries.db");
  const brainDir = path.join(home, ".gemini", "antigravity-cli", "brain");
  if (fs.existsSync(dbPath) && fs.existsSync(brainDir)) {
    let DatabaseSync;
    try {
      ({ DatabaseSync } = require("node:sqlite"));
    } catch {
      process.exit(2);
    }
    try {
      const realBrain = fs.realpathSync(brainDir);
      const db = new DatabaseSync(dbPath, { readOnly: true });
      const rows = db.prepare(
        "SELECT conversation_id, title, workspace_uris, step_count, not_fully_idle FROM conversation_summaries WHERE nesting_depth = 0 ORDER BY last_modified_time DESC LIMIT 60"
      ).all();
      db.close();
      for (const r of rows) {
        const cid = String(r.conversation_id || "");
        if (!UUID_RE.test(cid)) continue;
        let uris = [];
        try { uris = JSON.parse(r.workspace_uris || "[]"); } catch {}
        const normUris = uris.map(normPath).filter(Boolean);
        if (!normUris.includes(targetCwd)) continue;
        const cdir = safeSubpath(realBrain, cid, true);
        if (!cdir) continue;
        const rawP1 = path.join(cdir, ".system_generated", "logs", "transcript_full.jsonl");
        const rawP2 = path.join(cdir, ".system_generated", "logs", "transcript.jsonl");
        let p1Exists = false, p2Exists = false, sgExists = false, lgExists = false;
        try { fs.lstatSync(rawP1); p1Exists = true; } catch {}
        try { fs.lstatSync(rawP2); p2Exists = true; } catch {}
        const sgRaw = path.join(cdir, ".system_generated");
        const lgRaw = path.join(sgRaw, "logs");
        try { fs.lstatSync(sgRaw); sgExists = true; } catch {}
        try { fs.lstatSync(lgRaw); lgExists = true; } catch {}
        if (sgExists && !safeSubpath(realBrain, cid + "/.system_generated", true)) continue;
        if (lgExists && !safeSubpath(realBrain, cid + "/.system_generated/logs", true)) continue;
        const f1 = p1Exists ? safeSubpath(realBrain, cid + "/.system_generated/logs/transcript_full.jsonl", false) : null;
        const f2 = p2Exists ? safeSubpath(realBrain, cid + "/.system_generated/logs/transcript.jsonl", false) : null;
        if ((p1Exists && !f1) || (p2Exists && !f2)) continue;
        const realF = f1 || f2;
        if (!realF && !Boolean(r.not_fully_idle)) continue;
        const mtimeMs = Math.trunc(fs.statSync(realF || cdir).mtimeMs);
        const lbl = String(r.title || "").trim() || ("Conversation " + cid.slice(0, 8));
        // Always derive Antigravity UID from verified conversation directory cdir so first reply creation never changes UID
        candidates.push({ uid: makeUid(cdir), id: cid, stem: cid, file: realF, mtimeMs, label: lbl.slice(0, 80) });
      }
    } catch {}
  }
} else if (kind === "codex") {
  const codexRoot = path.join(home, ".codex", "sessions");
  const files = walk(codexRoot, 4, (_, n) => n.endsWith(".jsonl")).sort((a, b) => b.mtime - a.mtime);
  for (const c of files.slice(0, 40)) {
    const realF = safeUnderRoot(c.full, codexRoot);
    if (!realF) continue;
    const stem = path.basename(realF, ".jsonl");
    let matched = false;
    let sid = "";
    for (const line of readHeadLines(realF, 65536, 10)) {
      try {
        const o = JSON.parse(line);
        if (o.type === "session_meta") {
          matched = (normPath(o.payload && o.payload.cwd) === targetCwd);
          sid = String((o.payload && o.payload.id) || stem).trim();
          break;
        }
      } catch {}
    }
    if (matched && SAFE_ID_RE.test(sid)) {
      const mtimeMs = Math.trunc(c.mtime);
      candidates.push({ uid: makeUid(realF), id: sid, stem, file: realF, mtimeMs, label: "Codex " + fmtMtime(mtimeMs) });
    }
  }
} else if (kind === "claude") {
  const claudeRoot = path.join(home, ".claude", "projects");
  const files = walk(claudeRoot, 2, (_, n) => n.endsWith(".jsonl")).sort((a, b) => b.mtime - a.mtime);
  for (const c of files.slice(0, 40)) {
    const realF = safeUnderRoot(c.full, claudeRoot);
    if (!realF) continue;
    const stem = path.basename(realF, ".jsonl");
    let matched = false;
    let seenCwd = false;
    let sid = stem;
    for (const line of readHeadLines(realF, 65536, 30)) {
      if (!line.includes('"cwd"')) continue;
      try {
        const o = JSON.parse(line);
        if (typeof o.cwd === "string" && o.cwd.trim()) {
          seenCwd = true;
          matched = (normPath(o.cwd) === targetCwd);
          if (typeof o.sessionId === "string" && o.sessionId.trim()) sid = o.sessionId.trim();
          break;
        }
      } catch {}
    }
    if (!seenCwd) {
      for (const line of readTailLines(realF, 131072)) {
        if (!line.includes('"cwd"')) continue;
        try {
          const o = JSON.parse(line);
          if (typeof o.cwd === "string" && o.cwd.trim()) {
            seenCwd = true;
            matched = (normPath(o.cwd) === targetCwd);
            if (typeof o.sessionId === "string" && o.sessionId.trim()) sid = o.sessionId.trim();
            break;
          }
        } catch {}
      }
    }
    if (matched && SAFE_ID_RE.test(sid)) {
      const mtimeMs = Math.trunc(c.mtime);
      candidates.push({ uid: makeUid(realF), id: sid, stem, file: realF, mtimeMs, label: "Claude " + fmtMtime(mtimeMs) });
    }
  }
} else if (kind === "pi" || kind === "omp") {
  const subDir = kind === "pi" ? ".pi" : ".omp";
  const piRoot = path.join(home, subDir, "agent", "sessions");
  const files = walk(piRoot, 2, (_, n) => n.endsWith(".jsonl")).sort((a, b) => b.mtime - a.mtime);
  for (const c of files.slice(0, 40)) {
    const realF = safeUnderRoot(c.full, piRoot);
    if (!realF) continue;
    const stem = path.basename(realF, ".jsonl");
    let matched = false;
    let sid = stem;
    for (const line of readHeadLines(realF, 65536, 10)) {
      try {
        const o = JSON.parse(line);
        if (o.type === "session") {
          matched = (normPath(o.cwd) === targetCwd);
          if (typeof o.id === "string" && o.id.trim()) sid = o.id.trim();
          break;
        }
      } catch {}
    }
    if (matched && SAFE_ID_RE.test(sid)) {
      const mtimeMs = Math.trunc(c.mtime);
      candidates.push({ uid: makeUid(realF), id: sid, stem, file: realF, mtimeMs, label: kind.toUpperCase() + " " + fmtMtime(mtimeMs) });
    }
  }
}

candidates.sort((a, b) => b.mtimeMs - a.mtimeMs);
const summary = candidates.slice(0, 12).map(c => ({ uid: c.uid, id: c.id, label: c.label, updated: fmtMtime(c.mtimeMs) }));

// Exact-ID priority + multi-match rejection (never picks newest on collision; no suffix matching)
function findUniqueCand(tok, allowStem = true) {
  if (!tok || !SAFE_ID_RE.test(tok)) return { hit: null, collided: false };
  const exact = candidates.filter(c => c.id === tok);
  if (exact.length === 1) return { hit: exact[0], collided: false };
  if (exact.length > 1) return { hit: null, collided: true };
  if (allowStem) {
    const byStem = candidates.filter(c => c.stem === tok);
    if (byStem.length === 1) return { hit: byStem[0], collided: false };
    if (byStem.length > 1) return { hit: null, collided: true };
  }
  return { hit: null, collided: false };
}

function resolveByPid(pid) {
  if (pid <= 0) return { hit: null, conflict: false };
  const hits = new Map();
  let conflict = false;
  if (kind === "claude") {
    const sessRoot = path.join(home, ".claude", "sessions");
    const expectedName = String(pid) + ".json";
    const pfile = safeSubpath(sessRoot, expectedName, false);
    if (pfile && path.basename(pfile) === expectedName) {
      const o = readBoundedJson(pfile, 16384);
      if (o && typeof o === "object" && Number(o.pid || 0) === pid) {
        const rawSid = String(o.sessionId || "").trim();
        if (rawSid) {
          const res = findUniqueCand(rawSid, false);
          if (res.collided || !res.hit) conflict = true;
          else hits.set(res.hit.uid, res.hit);
        }
      }
    }
  }
  if (!isWin && fs.existsSync("/proc/" + pid)) {
    const pids = [pid];
    try {
      const tasksDir = "/proc/" + pid + "/task";
      for (const tid of fs.readdirSync(tasksDir)) {
        const chFile = path.join(tasksDir, tid, "children");
        if (fs.existsSync(chFile)) {
          for (const tok of fs.readFileSync(chFile, "utf8").split(/\\s+/)) {
            if (/^\\d+$/.test(tok) && pids.length < 16) pids.push(Number(tok));
          }
        }
      }
    } catch {}
    let presRoot = "", codexLocks = "";
    try { presRoot = fs.realpathSync(path.join(home, ".gemini", "antigravity-cli", "presence")); } catch {}
    try { codexLocks = fs.realpathSync(path.join(home, ".codex", "thread-writer-locks")); } catch {}
    const fileMap = new Map(candidates.filter(c => c.file).map(c => [c.file, c]));
    for (const p of pids) {
      const fdDir = "/proc/" + p + "/fd";
      let fds = [];
      try { fds = fs.readdirSync(fdDir).slice(0, 128); } catch { continue; }
      for (const n of fds) {
        let tReal = "";
        try { tReal = fs.realpathSync(path.join(fdDir, n)); } catch { continue; }
        if (fileMap.has(tReal)) {
          const c = fileMap.get(tReal);
          hits.set(c.uid, c);
          continue;
        }
        const base = path.basename(tReal);
        if (kind === "agy" && presRoot && base.endsWith(".lock") && path.dirname(tReal) === presRoot) {
          const res = findUniqueCand(base.slice(0, -5), false);
          if (res.collided || !res.hit) conflict = true;
          else hits.set(res.hit.uid, res.hit);
        }
        if (kind === "codex" && codexLocks && base.endsWith(".lock") && path.dirname(tReal) === codexLocks) {
          const res = findUniqueCand(base.slice(0, -5), false);
          if (res.collided || !res.hit) conflict = true;
          else hits.set(res.hit.uid, res.hit);
        }
      }
    }
  }
  if (conflict || hits.size > 1) return { hit: null, conflict: true };
  if (hits.size === 1) return { hit: hits.values().next().value, conflict: false };
  return { hit: null, conflict: false };
}

let chosen = null;
let boundBy = "";
let pinInvalidated = false;

if (pinnedUid) {
  const instOk = (fgPid > 0 && Boolean(liveProcInst) && pinnedProcInst === liveProcInst) ||
                 (!liveProcInst && pinnedProcInst === "__EPHEMERAL__");
  if (!instOk) {
    pinInvalidated = true;
  } else if (UID_RE.test(pinnedUid)) {
    const uidMatches = candidates.filter(c => c.uid === pinnedUid);
    if (uidMatches.length === 1) {
      chosen = uidMatches[0];
      boundBy = "user";
    }
  }
  if (!chosen && !pinInvalidated) {
    process.stdout.write(JSON.stringify({
      ok: false,
      reason: candidates.length ? "ambiguous" : "none",
      turns: [],
      candidates: summary,
      procInst: liveProcInst,
      pinInvalidated: true,
    }));
    process.exit(0);
  }
}

if (!chosen) {
  const argvRes = argvHint ? findUniqueCand(argvHint, true) : { hit: null, collided: false };
  const pidRes = fgPid > 0 ? resolveByPid(fgPid) : { hit: null, conflict: false };
  if (argvRes.collided || pidRes.conflict) {
    chosen = null;
  } else if (argvHint && pidRes.hit) {
    if (argvRes.hit && argvRes.hit.uid === pidRes.hit.uid) {
      chosen = pidRes.hit;
      boundBy = "pid";
    } else {
      chosen = null;
    }
  } else if (pidRes.hit) {
    chosen = pidRes.hit;
    boundBy = "pid";
  } else if (argvRes.hit) {
    chosen = argvRes.hit;
    boundBy = "argv";
  }
}

if (!chosen) {
  const reason = candidates.length > 0 ? "ambiguous" : "none";
  process.stdout.write(JSON.stringify({
    ok: false,
    reason,
    turns: [],
    candidates: candidates.length > 0 ? summary : [],
    procInst: liveProcInst,
    pinInvalidated,
  }));
  process.exit(0);
}

const turns = kind === "agy"
  ? parseAgy(chosen.file)
  : kind === "codex"
  ? parseCodex(chosen.file)
  : kind === "claude"
  ? parseClaude(chosen.file)
  : parsePi(chosen.file);

process.stdout.write(JSON.stringify({
  ok: true,
  agent: kind,
  sessionId: chosen.id,
  sessionUid: chosen.uid,
  sessionLabel: chosen.label,
  boundBy,
  procInst: liveProcInst,
  pinInvalidated,
  turns,
  candidates: summary,
}));
`;

export function splitMarkdown(md, truncatedNotice = "", preTruncated = false) {
  let cleaned = sanitizeText(md);
  const wasTruncated = Boolean(preTruncated) || cleaned.length > MAX_TURN_CHARS;
  if (cleaned.length > MAX_TURN_CHARS) {
    cleaned = cleaned.slice(0, MAX_TURN_CHARS);
  }
  const lines = cleaned.split("\n");
  const segments = [];
  let prose = [];
  let inFence = false;
  let fenceChar = "";
  let fenceLen = 0;
  let fenceLang = "";
  let codeLines = [];
  let codeIndex = 0;

  const flushProse = () => {
    const txt = prose.join("\n").trim();
    if (txt) segments.push({ kind: "md", text: txt });
    prose = [];
  };

  for (const line of lines) {
    if (segments.length >= MAX_SEGMENTS) {
      prose.push(line);
      continue;
    }
    if (!inFence) {
      const m = /^(\s*)(`{3,}|~{3,})\s*([^\s`~]*).*$/.exec(line);
      if (m) {
        flushProse();
        inFence = true;
        fenceChar = m[2][0] === "~" ? "~" : "`";
        fenceLen = m[2].length;
        fenceLang = (m[3] || "text").replace(/[^a-zA-Z0-9_+#.-]/g, "") || "text";
        codeLines = [];
        continue;
      }
      prose.push(line);
    } else {
      const trimmed = line.trim();
      if (
        trimmed.length >= fenceLen &&
        trimmed[0] === fenceChar &&
        trimmed === fenceChar.repeat(trimmed.length)
      ) {
        codeIndex += 1;
        segments.push({
          kind: "code",
          index: codeIndex,
          lang: fenceLang,
          code: codeLines.join("\n"),
        });
        inFence = false;
        codeLines = [];
      } else {
        codeLines.push(line);
      }
    }
  }
  if (inFence) {
    codeIndex += 1;
    segments.push({
      kind: "code",
      index: codeIndex,
      lang: fenceLang,
      code: codeLines.join("\n"),
      rawTruncated: wasTruncated,
    });
  } else {
    flushProse();
  }
  if (wasTruncated && truncatedNotice && truncatedNotice.trim()) {
    segments.push({ kind: "md", text: truncatedNotice.trim() });
  }
  return segments;
}

export function planCodeCardPreview(rawCode, lineLimit, rawTruncated = false) {
  const cleanCode = sanitizeText(rawCode).replace(/\s+$/, "");
  const allLines = cleanCode ? cleanCode.split("\n") : [];
  const totalLines = allLines.length;
  const capLines = Math.max(0, Math.min(MAX_CODE_CARD_LINES, Math.trunc(Number(lineLimit) || 0)));

  let lineCharClipped = false;
  const shownLines = allLines.slice(0, capLines).map((line) => {
    if (line.length > MAX_CODE_LINE_CHARS) {
      lineCharClipped = true;
      return line.slice(0, MAX_CODE_LINE_CHARS);
    }
    return line;
  });
  const shownCode = shownLines.join("\n");
  const isFolded = totalLines > 0 && shownLines.length === 0;
  const isCardTruncated = isFolded || totalLines > shownLines.length || lineCharClipped || Boolean(rawTruncated);
  return {
    cleanCode,
    totalLines,
    shownLines,
    shownCode,
    usedLines: shownLines.length,
    lineCharClipped,
    isFolded,
    isCardTruncated,
  };
}

export function lookupPinnedSlot(persistable, slotKey, pinnedMap, ephemeralMap) {
  if (!slotKey) return { pinnedUid: "", pinnedProcInst: "" };
  if (persistable) {
    const saved = pinnedMap.get(slotKey);
    if (saved && saved.uid && saved.procInst) {
      return { pinnedUid: saved.uid, pinnedProcInst: saved.procInst };
    }
  }
  const ephemUid = ephemeralMap.get(slotKey) || "";
  if (ephemUid) {
    return { pinnedUid: ephemUid, pinnedProcInst: "__EPHEMERAL__" };
  }
  return { pinnedUid: "", pinnedProcInst: "" };
}

export function cleanTerminalText(raw) {
  const lines = sanitizeText(raw)
    .split("\n")
    .map((l) => l.replace(/^[\s│┃┆╎▏▎▍▌▋▊▉█]+/, "").replace(/[\s│┃┆╎▏▎▍▌▋▊▉█]+$/, ""));
  const cleaned = lines.filter((l, idx) => l.length > 0 || (idx > 0 && lines[idx - 1].length > 0));
  return cleaned.join("\n").trim();
}

export default class FolioReader extends View {
  init(_props, cx) {
    this.lang = detectDefaultLang();
    this.mode = "auto"; // "auto" | "codes" | "clipboard" | "terminal"
    this.turns = [];
    this.turnIdx = 0;
    this.sourceLabel = I18N[this.lang].detecting;
    this.loading = false;
    this.error = null;
    this.copiedKey = null;
    this.rev = 1;
    this.reqSeq = 0;
    this.closed = false;
    this.activePaneIdentity = "";
    this.activeProcSig = "";
    this.procWatchRunning = false;
    this.procWatchInFlight = false;
    this.lastTargetKey = "";
    this.pendingReactiveKey = "";
    this.currentBindSlot = "";
    this.currentBindPersistable = false;
    this.currentProcInst = "";
    this.sessionId = "";
    this.sessionUid = "";
    this.boundBy = "";
    this.sessionCandidates = [];
    this.pickingSession = false;
    this.pinnedSessions = this.loadPinnedSessions();
    this.ephemeralPins = new Map();
    this.handle = cx.focus_handle();

    if (checking()) return;

    if (props()?.overlay) {
      this.handle.focus();
    }
    this.refresh(cx, true);
    this.ensureProcessWatch(cx);
  }

  async close() {
    this.closed = true;
    this.reqSeq += 1;
  }

  loadPinnedSessions() {
    const map = new Map();
    try {
      localStorage.removeItem("folio.pinnedSessions");
      const raw = localStorage.getItem("folio.pinnedSessions.v2");
      if (raw) {
        const obj = JSON.parse(raw);
        if (obj && typeof obj === "object") {
          for (const [k, v] of Object.entries(obj)) {
            if (
              v &&
              typeof v === "object" &&
              typeof v.uid === "string" &&
              /^[0-9a-f]{24}$/.test(v.uid) &&
              typeof v.procInst === "string" &&
              v.procInst.length > 4 &&
              v.procInst.length <= 160
            ) {
              map.set(k, { uid: v.uid, procInst: v.procInst });
            }
          }
        }
      }
    } catch {}
    return map;
  }

  persistPinnedMap() {
    try {
      localStorage.setItem("folio.pinnedSessions.v2", JSON.stringify(Object.fromEntries(this.pinnedSessions)));
    } catch {}
  }

  savePinnedSession(slotKey, uid, procInst) {
    if (!slotKey || !/^[0-9a-f]{24}$/.test(uid) || !procInst || procInst === "__EPHEMERAL__") return;
    if (this.pinnedSessions.has(slotKey)) this.pinnedSessions.delete(slotKey);
    this.pinnedSessions.set(slotKey, { uid, procInst });
    while (this.pinnedSessions.size > 32) {
      const oldest = this.pinnedSessions.keys().next().value;
      this.pinnedSessions.delete(oldest);
    }
    this.persistPinnedMap();
  }

  deletePinnedSession(slotKey) {
    if (!slotKey) return;
    this.ephemeralPins.delete(slotKey);
    if (this.pinnedSessions.delete(slotKey)) {
      this.persistPinnedMap();
    }
  }

  L() {
    return I18N[this.lang] || I18N.en;
  }

  toggleLang(cx) {
    this.lang = this.lang === "zh" ? "en" : "zh";
    try {
      localStorage.setItem("folio.lang", this.lang);
    } catch {}
    this.rev += 1;
    cx.notify();
  }

  resolveTarget() {
    const f = focused();
    const allPanes = panes();
    const allSpaces = spaces();
    const allAgents = agents();
    const allTerms = terminals();
    const activeSpace = allSpaces.find((s) => s.active);
    let targetPane = null;

    if (f?.terminal) {
      targetPane = allPanes.find((p) => p.terminal === f.terminal) ?? null;
    }
    if (!targetPane && f?.tab) {
      const tabPanes = allPanes.filter((p) => p.tab === f.tab && p.terminal);
      targetPane = tabPanes.find((p) => p.program?.agent) ?? tabPanes[0] ?? null;
    }
    if (!targetPane && activeSpace) {
      const activeTab = activeSpace.tabs.find((tb) => tb.active) ?? activeSpace.tabs[0];
      if (activeTab) {
        const tabPanes = allPanes.filter((p) => p.tab === activeTab.id && p.terminal);
        targetPane = tabPanes.find((p) => p.program?.agent) ?? tabPanes[0] ?? null;
      }
    }

    const terminal = targetPane?.terminal ?? f?.terminal ?? null;
    const machineFromTerm = terminal && terminal.includes("/") ? terminal.split("/")[0] : null;
    const machine = machineFromTerm ?? activeSpace?.machine ?? null;
    const agentObj = terminal ? allAgents.find((a) => a.address === terminal) : null;
    const termObj = terminal ? allTerms.find((x) => x.address === terminal) : null;
    const agentKind = normalizeAgentKind(
      targetPane?.app ?? agentObj?.app ?? termObj?.agent,
      targetPane?.program?.key ?? agentObj?.program?.key ?? termObj?.program?.key
    );
    const cwd = targetPane?.cwd || termObj?.cwd || f?.cwd || "";
    const status = targetPane?.status || agentObj?.status || "";
    const seq = agentObj?.seq ?? termObj?.turn ?? 0;

    // Count concurrent live terminals of the same agent kind in the exact same folder on this machine
    let peerCount = 1;
    const normTargetCwd = normPathKey(cwd);
    if (agentKind && normTargetCwd) {
      const peerAddresses = new Set();
      for (const p of allPanes) {
        if (!p.terminal) continue;
        const pm = p.terminal.includes("/") ? p.terminal.split("/")[0] : null;
        if (pm !== machine) continue;
        const pk = normalizeAgentKind(p.app, p.program?.key);
        if (pk === agentKind && normPathKey(p.cwd) === normTargetCwd) {
          peerAddresses.add(p.terminal);
        }
      }
      for (const tm of allTerms) {
        if (!tm?.address || tm.state === "finished") continue;
        const tmMach = tm.address.includes("/") ? tm.address.split("/")[0] : null;
        if (tmMach !== machine) continue;
        const tk = normalizeAgentKind(tm.agent, tm.program?.key);
        if (tk === agentKind && normPathKey(tm.cwd) === normTargetCwd) {
          peerAddresses.add(tm.address);
        }
      }
      if (peerAddresses.size > 1) peerCount = peerAddresses.size;
    }

    return { terminal, machine, agentKind, cwd, status, seq, peerCount };
  }

  isMachineUnavailable(machineName) {
    if (!machineName) return false;
    const m = machines().find((x) => x.name === machineName);
    return Boolean(m && m.layout === "unavailable");
  }

  ensureProcessWatch(cx) {
    if (checking() || this.closed || this.procWatchRunning) return;
    this.procWatchRunning = true;
    const step = (cxTimer) => {
      if (this.closed || checking() || window()?.visible === false) {
        this.procWatchRunning = false;
        return;
      }
      cxTimer.timer.after(2000, (cxNext) => {
        if (this.closed || checking() || window()?.visible === false) {
          this.procWatchRunning = false;
          return;
        }
        if (
          !this.loading &&
          !this.procWatchInFlight &&
          this.mode !== "clipboard" &&
          this.mode !== "terminal"
        ) {
          const target = this.resolveTarget();
          if (target.terminal && target.agentKind && !this.isMachineUnavailable(target.machine)) {
            this.procWatchInFlight = true;
            cxNext.spawn(async (cxAsync) => {
              try {
                const pInfo = await this.inspectTerminalProcess(target.terminal);
                if (this.closed || this.loading) return;
                const sig = this.buildProcSig(target, pInfo);
                if (this.activeProcSig && sig !== this.activeProcSig) {
                  if (this.currentBindSlot) this.ephemeralPins.delete(this.currentBindSlot);
                  this.turns = [];
                  this.turnIdx = 0;
                  this.copiedKey = null;
                  this.sessionId = "";
                  this.sessionUid = "";
                  this.boundBy = "";
                  this.pickingSession = false;
                  this.currentProcInst = "";
                  this.activeProcSig = sig;
                  cxAsync.notify();
                  this.refresh(cxAsync, true);
                }
              } finally {
                this.procWatchInFlight = false;
              }
            });
          }
        }
        step(cxNext);
      });
    };
    step(cx);
  }

  buildProcSig(target, procInfo) {
    const effCwd = normPathKey(procInfo.fgCwd || target.cwd);
    return `${target.machine ?? "local"}|${target.terminal ?? ""}|fg:${procInfo.fgPid}:${procInfo.fgName}|root:${procInfo.rootPid}|c:${procInfo.termCreatedMs}|h:${procInfo.argvHint}|d:${effCwd}`;
  }

  async inspectTerminalProcess(terminalAddr) {
    if (!terminalAddr) {
      return { fgPid: 0, rootPid: 0, fgName: "", termCreatedMs: 0, argvHint: "", fgCwd: "" };
    }
    try {
      const r = await hc(["get", "--json", terminalAddr]);
      if (r?.code === 0 && r.stdout) {
        const info = JSON.parse(r.stdout);
        const fgPid = Number(info?.foreground?.pid || 0);
        const rootPid = Number(info?.pid || 0);
        const fgName = String(info?.foreground?.name || "");
        const termCreatedMs = Number(info?.created_ms || 0);
        const fgArgv = Array.isArray(info?.foreground?.argv)
          ? info.foreground.argv
          : Array.isArray(info?.argv)
          ? info.argv
          : [];
        const argvHint = extractArgvSessionHint(fgArgv);
        const fgCwd = String(info?.foreground?.cwd || info?.cwd || "");
        return {
          fgPid: Number.isFinite(fgPid) && fgPid > 0 ? Math.trunc(fgPid) : 0,
          rootPid: Number.isFinite(rootPid) && rootPid > 0 ? Math.trunc(rootPid) : 0,
          fgName,
          termCreatedMs: Number.isFinite(termCreatedMs) && termCreatedMs > 0 ? Math.trunc(termCreatedMs) : 0,
          argvHint,
          fgCwd,
        };
      }
    } catch {}
    return { fgPid: 0, rootPid: 0, fgName: "", termCreatedMs: 0, argvHint: "", fgCwd: "" };
  }

  async runExtractor(target, procInfo, pinnedUid, pinnedProcInst) {
    const kind = target.agentKind;
    const effectiveCwd = procInfo.fgCwd || target.cwd;
    if (!kind || !/^(agy|claude|codex|pi|omp)$/.test(kind) || !effectiveCwd) {
      return { ok: false, reason: "invalid", turns: [], candidates: [], procInst: "" };
    }
    const safeUid = pinnedUid && /^[0-9a-f]{24}$/.test(pinnedUid) ? pinnedUid : "";
    const safeInst = typeof pinnedProcInst === "string" && pinnedProcInst.length <= 160 ? pinnedProcInst : "";
    const safeHint = procInfo.argvHint && SAFE_SESSION_ID_RE.test(procInfo.argvHint) ? procInfo.argvHint : "";
    const effectivePid = procInfo.fgPid || procInfo.rootPid || 0;
    const posArgs = [kind, effectiveCwd, String(effectivePid), safeHint, safeUid, safeInst];

    const opts = target.machine ? { on: target.machine, timeout: 8000 } : { timeout: 8000 };
    const pyArgs = ["-c", PY_EXTRACTOR, "--", ...posArgs];
    const nodeArgs = ["--no-warnings", "-e", NODE_EXTRACTOR, "--", ...posArgs];

    const runners = target.machine
      ? [
          ["python3", pyArgs],
          ["node", nodeArgs],
          ["python", pyArgs],
        ]
      : [
          ["node", nodeArgs],
          ["python3", pyArgs],
          ["python", pyArgs],
        ];

    for (const [cmd, args] of runners) {
      if (this.closed) return { ok: false, reason: "closed", turns: [], candidates: [] };
      try {
        const res = await exec(cmd, args, opts);
        const out = (res?.stdout || "").trim();
        if (res?.code === 0 && out.startsWith("{")) {
          return JSON.parse(out);
        }
      } catch {}
    }
    return { ok: false, reason: "none", turns: [], candidates: [] };
  }

  clearStaleStateOnPaneSwitch(paneIdentity) {
    if (this.activePaneIdentity && this.activePaneIdentity !== paneIdentity) {
      this.turns = [];
      this.turnIdx = 0;
      this.copiedKey = null;
      this.error = null;
      this.sessionId = "";
      this.sessionUid = "";
      this.boundBy = "";
      this.sessionCandidates = [];
      this.pickingSession = false;
      this.currentBindSlot = "";
      this.currentBindPersistable = false;
      this.currentProcInst = "";
      this.activeProcSig = "";
    }
    this.activePaneIdentity = paneIdentity;
  }

  refresh(cx, manual = true) {
    if (checking() || this.closed) return;
    const L = this.L();
    const target = this.resolveTarget();
    const paneIdentity = `${target.machine ?? "local"}|${target.terminal ?? ""}|${target.agentKind}|${normPathKey(target.cwd)}`;
    const nextKey = `${paneIdentity}|${this.activeProcSig}|${target.status}|${target.seq}|${target.peerCount}`;
    this.lastTargetKey = nextKey;
    this.pendingReactiveKey = nextKey;

    const myReq = ++this.reqSeq;

    if (this.mode === "clipboard") {
      this.loading = false;
      this.copiedKey = null;
      this.pickingSession = false;
      this.sessionId = "";
      this.sessionCandidates = [];
      const clamped = clampRawInput(cx.read_from_clipboard() ?? "");
      this.sourceLabel = L.clipSource;
      this.error = clamped.text.trim() ? null : L.clipEmpty;
      this.turns = clamped.text.trim()
        ? [
            {
              time: "Clipboard",
              text: clamped.text,
              rawCodeOnly: !/(`{3,}|~{3,})/.test(clamped.text),
              rawTruncated: clamped.truncated,
            },
          ]
        : [];
      this.turnIdx = 0;
      this.rev += 1;
      cx.notify();
      return;
    }

    // Synchronously drop previous pane's turns so stale content is never visible or copyable while refreshing
    this.clearStaleStateOnPaneSwitch(paneIdentity);

    if (this.isMachineUnavailable(target.machine)) {
      this.loading = false;
      this.turns = [];
      this.sessionId = "";
      this.sessionCandidates = [];
      this.sourceLabel = target.machine;
      this.error = L.offline(target.machine);
      this.rev += 1;
      cx.notify();
      return;
    }

    if (this.mode !== "terminal" && !target.agentKind) {
      this.loading = false;
      this.turns = [];
      this.sessionId = "";
      this.sessionCandidates = [];
      this.sourceLabel = `${target.machine ?? L.localWin}`;
      this.error = L.notAgent;
      this.rev += 1;
      cx.notify();
      return;
    }

    this.loading = true;
    cx.notify();

    cx.spawn(async (cx2) => {
      try {
        const L2 = this.L();
        if (this.mode === "terminal") {
          if (!target.terminal) throw new Error(L2.noTerm);
          const r = await hc(["read", "--lines", "90", target.terminal]);
          if (this.closed || myReq !== this.reqSeq) return;
          const clamped = clampRawInput(cleanTerminalText(r?.stdout || ""));
          this.turns = clamped.text
            ? [{ time: "Terminal", text: clamped.text, rawCodeOnly: true, rawTruncated: clamped.truncated }]
            : [];
          this.turnIdx = 0;
          this.sessionId = "";
          this.sessionCandidates = [];
          this.pickingSession = false;
          this.sourceLabel = `${target.machine ?? L2.localWin} · ${target.terminal} ${L2.termClean}`;
          this.error = clamped.text ? null : L2.empty;
        } else {
          const procInfo = await this.inspectTerminalProcess(target.terminal);
          if (this.closed || myReq !== this.reqSeq) return;
          const procSig = this.buildProcSig(target, procInfo);
          if (this.activeProcSig && this.activeProcSig !== procSig) {
            if (this.currentBindSlot) this.ephemeralPins.delete(this.currentBindSlot);
            this.turns = [];
            this.turnIdx = 0;
            this.copiedKey = null;
            this.sessionId = "";
            this.boundBy = "";
            this.pickingSession = false;
          }
          this.activeProcSig = procSig;

          const effectiveCwd = procInfo.fgCwd || target.cwd;
          const effectivePid = procInfo.fgPid || procInfo.rootPid || 0;
          const persistable = effectivePid > 0;
          const bindSlot = persistable
            ? `${target.machine ?? "local"}|${target.terminal ?? ""}|pid:${effectivePid}|${target.agentKind}|${normPathKey(effectiveCwd)}`
            : `${target.machine ?? "local"}|${target.terminal ?? ""}|ephem:${procInfo.termCreatedMs}|${target.agentKind}|${normPathKey(effectiveCwd)}`;
          if (this.currentBindSlot && this.currentBindSlot !== bindSlot) {
            this.ephemeralPins.delete(this.currentBindSlot);
            this.turns = [];
            this.turnIdx = 0;
            this.sessionId = "";
            this.sessionUid = "";
            this.boundBy = "";
            this.pickingSession = false;
            this.currentProcInst = "";
          }
          this.currentBindSlot = bindSlot;
          this.currentBindPersistable = persistable;
          const { pinnedUid, pinnedProcInst } = lookupPinnedSlot(
            persistable,
            bindSlot,
            this.pinnedSessions,
            this.ephemeralPins
          );

          const syncKey = `${paneIdentity}|${this.activeProcSig}|${target.status}|${target.seq}|${target.peerCount}`;
          this.lastTargetKey = syncKey;
          this.pendingReactiveKey = syncKey;

          const parsed = await this.runExtractor(target, procInfo, pinnedUid, pinnedProcInst);
          if (this.closed || myReq !== this.reqSeq) return;

          this.currentProcInst = typeof parsed?.procInst === "string" ? parsed.procInst : "";
          if (parsed?.pinInvalidated) {
            this.deletePinnedSession(bindSlot);
          }

          this.sessionCandidates = Array.isArray(parsed?.candidates) ? parsed.candidates : [];
          this.sourceLabel = `${target.machine ?? L2.localWin} · ${String(parsed?.agent || target.agentKind).toUpperCase()}`;

          if (parsed?.ok) {
            this.sessionId = String(parsed.sessionId || "");
            this.sessionUid = String(parsed.sessionUid || "");
            this.boundBy = String(parsed.boundBy || "");
            this.pickingSession = false;
            const rawTurns = Array.isArray(parsed.turns) ? parsed.turns : [];
            this.turns = rawTurns.slice().reverse();
            if (manual) this.turnIdx = 0;
            else if (this.turnIdx >= this.turns.length) this.turnIdx = 0;
            this.error = this.turns.length > 0 ? null : L2.sessionBoundEmpty(this.shortSessionId(this.sessionId));
          } else if (parsed?.reason === "ambiguous" && this.sessionCandidates.length > 0) {
            this.turns = [];
            this.turnIdx = 0;
            this.sessionId = "";
            this.sessionUid = "";
            this.boundBy = "";
            this.pickingSession = true;
            this.error = null;
          } else {
            this.turns = [];
            this.turnIdx = 0;
            this.sessionId = "";
            this.sessionUid = "";
            this.boundBy = "";
            this.pickingSession = false;
            this.error = L2.noCwdMatch(target.agentKind);
          }
        }
      } catch (e) {
        if (this.closed || myReq !== this.reqSeq) return;
        this.turns = [];
        this.sessionId = "";
        this.error = this.L().readErr(String(e?.message || e));
      } finally {
        if (!this.closed && myReq === this.reqSeq) {
          this.loading = false;
          this.rev += 1;
          cx2.notify();
        }
      }
    });
  }

  shortSessionId(sid) {
    if (!sid) return "";
    const parts = sid.split("_");
    const tail = parts[parts.length - 1] || sid;
    return tail.slice(0, 8);
  }

  bindCandidateSession(cx, candUid) {
    if (!this.currentBindSlot || !/^[0-9a-f]{24}$/.test(candUid)) return;
    if (this.currentBindPersistable && this.currentProcInst) {
      this.ephemeralPins.delete(this.currentBindSlot);
      this.savePinnedSession(this.currentBindSlot, candUid, this.currentProcInst);
    } else {
      this.deletePinnedSession(this.currentBindSlot);
      this.ephemeralPins.set(this.currentBindSlot, candUid);
    }
    this.pickingSession = false;
    this.turns = [];
    this.turnIdx = 0;
    this.refresh(cx, true);
  }

  copyText(cx, key, text) {
    const clean = sanitizeText(text).replace(/\s+$/, "");
    cx.write_to_clipboard(clean);
    this.copiedKey = key;
    cx.notify();
    cx.timer.after(1800, (cx2) => {
      if (!this.closed && this.copiedKey === key) {
        this.copiedKey = null;
        cx2.notify();
      }
    });
  }

  pill(t, id, label, active, onClick) {
    return h_flex()
      .id(id)
      .h(25)
      .px(9)
      .rounded(6)
      .items_center()
      .cursor_pointer()
      .text_size(12)
      .when(active, (el) => el.bg(t.selected))
      .text_color(active ? t.foreground : t.muted)
      .hover((s) => s.bg(active ? t.selected : t.hover).text_color(t.foreground))
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
      .on_click(onClick)
      .child(label);
  }

  renderSessionPicker(t, agentLabel) {
    const L = this.L();
    return v_flex()
      .id("folio-session-picker")
      .w_full()
      .p(14)
      .gap(10)
      .rounded(8)
      .border(1)
      .border_color(t.accent)
      .bg(t.surface ?? t.chrome)
      .child(
        h_flex()
          .items_center()
          .justify_between()
          .child(
            div()
              .text_size(12.5)
              .font_semibold()
              .text_color(t.foreground)
              .child(L.ambiguousTitle(agentLabel || "Agent"))
          )
          .when(Boolean(this.sessionId), (el) =>
            el.child(
              this.pill(t, "btn-cancel-pick", L.cancelPick, false, (_e, cx) => {
                this.pickingSession = false;
                cx.notify();
              })
            )
          )
      )
      .children(
        this.sessionCandidates.map((cand, i) => {
          const active = this.sessionUid ? this.sessionUid === cand.uid : this.sessionId === cand.id;
          const shortId = this.shortSessionId(cand.id);
          return h_flex()
            .id(`cand-row-${i}`)
            .w_full()
            .px(10)
            .py(7)
            .gap(10)
            .rounded(6)
            .border(1)
            .border_color(active ? t.accent : t.border)
            .bg(active ? t.selected : t.background)
            .items_center()
            .justify_between()
            .cursor_pointer()
            .hover((s) => s.bg(t.hover))
            .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
            .on_click((_e, cx) => this.bindCandidateSession(cx, cand.uid))
            .child(
              h_flex()
                .gap(8)
                .items_center()
                .child(
                  div()
                    .px(6)
                    .py(1)
                    .rounded(4)
                    .bg(t.hover)
                    .text_size(11)
                    .font_semibold()
                    .text_color(t.accent)
                    .child(`#${shortId}`)
                )
                .child(
                  div()
                    .text_size(12.5)
                    .text_color(t.foreground)
                    .child(String(cand.label || cand.id))
                )
            )
            .child(
              div()
                .text_size(11)
                .text_color(t.dim)
                .child(String(cand.updated || ""))
            );
        })
      );
  }

  // Bounded pure plain-text WYSIWYG code card:
  // - Never creates more than `lineLimit` GPUI elements or renders >4,000 chars per line
  // - Primary Copy button ALWAYS copies the exact displayed string (`shownCode`)
  // - If truncated by UI safety caps, shows an explicit warning banner and a separate `Copy all` button
  renderCodeCard(t, seg, turnKey, monoFont, lineLimit) {
    const L = this.L();
    const keyMain = `${turnKey}-code-${seg.index}`;
    const keyFull = `${turnKey}-full-${seg.index}`;
    const keyOneLine = `${turnKey}-oneline-${seg.index}`;
    const copied = this.copiedKey === keyMain;
    const copiedFull = this.copiedKey === keyFull;
    const copiedOne = this.copiedKey === keyOneLine;

    const plan = planCodeCardPreview(seg.code, lineLimit, Boolean(seg.rawTruncated));
    const {
      cleanCode,
      totalLines,
      shownLines,
      shownCode,
      usedLines,
      lineCharClipped,
      isFolded,
      isCardTruncated,
    } = plan;

    const hasContinuation = !isCardTruncated && /\\\s*\n|`\s*\n/.test(shownCode);
    const doneTint = withAlpha(t.done, "28", t.selected);

    return {
      usedLines,
      shownCode,
      element: v_flex()
        .id(`card-${keyMain}`)
        .w_full()
        .rounded(8)
        .border(1)
        .border_color(copied || copiedFull ? t.done : t.border)
        .bg(t.background)
        .overflow_hidden()
        .child(
          h_flex()
            .h(32)
            .px(10)
            .items_center()
            .justify_between()
            .bg(t.surface ?? t.chrome)
            .border_b(1)
            .border_color(t.border)
            .child(
              h_flex()
                .gap(8)
                .items_center()
                .child(
                  div()
                    .px(5)
                    .py(1)
                    .rounded(4)
                    .bg(t.hover)
                    .text_size(11)
                    .text_color(t.accent)
                    .font_semibold()
                    .child(`#${seg.index}`)
                )
                .child(
                  div()
                    .text_size(11.5)
                    .font_semibold()
                    .text_color(t.muted)
                    .child((seg.lang || "code").toUpperCase())
                )
                .child(div().text_size(11).text_color(t.dim).child(L.lines(totalLines)))
            )
            .child(
              h_flex()
                .gap(6)
                .items_center()
                .when(hasContinuation, (el) =>
                  el.child(
                    h_flex()
                      .id(`btn-one-${keyMain}`)
                      .h(23)
                      .px(8)
                      .rounded(5)
                      .items_center()
                      .cursor_pointer()
                      .text_size(11.5)
                      .bg(copiedOne ? doneTint : t.hover)
                      .text_color(copiedOne ? t.done : t.muted)
                      .hover((s) => s.bg(t.selected).text_color(t.foreground))
                      .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
                      .on_click((_e, cx) => {
                        const one = shownCode.replace(/\s*[\\`]\s*\n\s*/g, " ").trim();
                        this.copyText(cx, keyOneLine, one);
                      })
                      .child(copiedOne ? L.copiedOne : L.copyOne)
                  )
                )
                .when(isCardTruncated && shownCode !== cleanCode, (el) =>
                  el.child(
                    h_flex()
                      .id(`btn-full-${keyMain}`)
                      .h(23)
                      .px(8)
                      .rounded(5)
                      .items_center()
                      .cursor_pointer()
                      .text_size(11.5)
                      .bg(copiedFull ? doneTint : t.hover)
                      .text_color(copiedFull ? t.done : t.muted)
                      .hover((s) => s.bg(t.selected).text_color(t.foreground))
                      .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
                      .on_click((_e, cx) => this.copyText(cx, keyFull, cleanCode))
                      .child(copiedFull ? L.copiedFull : L.copyFull(totalLines))
                  )
                )
                .when(!isFolded, (el) =>
                  el.child(
                    h_flex()
                      .id(`btn-copy-${keyMain}`)
                      .h(23)
                      .px(10)
                      .rounded(5)
                      .items_center()
                      .cursor_pointer()
                      .text_size(12)
                      .font_medium()
                      .bg(copied ? doneTint : t.hover)
                      .border(1)
                      .border_color(copied ? t.done : t.border)
                      .text_color(copied ? t.done : t.foreground)
                      .hover((s) => s.bg(t.selected))
                      .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
                      .on_click((_e, cx) => this.copyText(cx, keyMain, shownCode))
                      .child(
                        isCardTruncated
                          ? copied
                            ? L.copiedShown
                            : L.copyShown
                          : copied
                          ? L.copied
                          : L.copy
                      )
                  )
                )
            )
        )
        .when(!isFolded, (el) =>
          el.child(
            v_flex()
              .id(`code-body-${keyMain}`)
              .w_full()
              .overflow_x_scrollbar()
              .px(14)
              .py(10)
              .gap(2)
              .font_family(monoFont)
              .text_size(12.8)
              .text_color(t.foreground)
              .children(
                shownLines.map((line) =>
                  div()
                    .whitespace_nowrap()
                    .child(line.length > 0 ? line.replace(/\t/g, "    ") : " ")
                )
              )
          )
        )
        .when(isCardTruncated, (el) =>
          el.child(
            div()
              .px(12)
              .py(6)
              .bg(t.surface ?? t.chrome)
              .border_t(isFolded ? 0 : 1)
              .border_color(t.border)
              .text_size(11)
              .text_color(t.muted)
              .child(
                isFolded
                  ? L.cardFoldedBanner(totalLines)
                  : seg.rawTruncated && totalLines <= shownLines.length && !lineCharClipped
                  ? L.rawTruncBanner
                  : L.cardTruncBanner(shownLines.length, totalLines)
              )
          )
        ),
    };
  }

  render(cx) {
    const t = theme();
    const L = this.L();
    const monoFont = String(settings()?.font || "Cascadia Code");
    const ov = props()?.overlay;
    const isOverlay = Boolean(ov);

    let liveAgentKind = "";
    if (!checking() && !this.closed && window()?.visible !== false) {
      if (!this.procWatchRunning) {
        this.ensureProcessWatch(cx);
      }
      if (this.mode !== "clipboard") {
        const target = this.resolveTarget();
        liveAgentKind = target.agentKind;
        const paneId = `${target.machine ?? "local"}|${target.terminal ?? ""}|${target.agentKind}|${normPathKey(target.cwd)}`;
        if (this.activePaneIdentity && paneId !== this.activePaneIdentity) {
          this.turns = [];
          this.turnIdx = 0;
          this.copiedKey = null;
          this.error = null;
          this.sessionId = "";
          this.sessionCandidates = [];
          this.pickingSession = false;
          this.activeProcSig = "";
        }
        const liveKey = `${paneId}|${this.activeProcSig}|${target.status}|${target.seq}|${target.peerCount}`;
        if (this.lastTargetKey && liveKey !== this.lastTargetKey && liveKey !== this.pendingReactiveKey) {
          this.pendingReactiveKey = liveKey;
          const immediate = paneId !== this.activePaneIdentity;
          cx.timer.after(immediate ? 20 : 280, (cx2) => {
            if (!this.closed && this.pendingReactiveKey === liveKey && liveKey !== this.lastTargetKey) {
              this.refresh(cx2, immediate);
            }
          });
        }
      }
    }

    const current = this.turns[this.turnIdx] ?? null;
    const turnWasTruncated =
      Boolean(current?.rawTruncated) ||
      Boolean(current && sanitizeText(current.text).length > MAX_TURN_CHARS);
    const segments = current
      ? current.rawCodeOnly
        ? [{ kind: "code", index: 1, lang: "bash", code: current.text, rawTruncated: turnWasTruncated }]
        : splitMarkdown(current.text, L.truncatedNotice, turnWasTruncated)
      : [];
    const codeSegments = segments.filter((s) => s.kind === "code");
    const visibleSegments = this.mode === "codes" ? codeSegments : segments;
    const turnKey = `t${this.turnIdx}-r${this.rev}`;

    // Strict 800-line total budget across all rendered code cards (never exceeds MAX_TOTAL_CODE_LINES)
    let remainingLines = MAX_TOTAL_CODE_LINES;
    const hotkeyShownCodes = new Map();
    const renderedSegmentNodes = visibleSegments.map((seg, idx) => {
      if (seg.kind === "code") {
        const built = this.renderCodeCard(t, seg, turnKey, monoFont, remainingLines);
        remainingLines = Math.max(0, remainingLines - built.usedLines);
        if (built.usedLines > 0) {
          hotkeyShownCodes.set(seg.index, built.shownCode);
        }
        return built.element;
      }
      return div()
        .id(`prose-${turnKey}-${idx}`)
        .px(2)
        .child(
          TextView.markdown(`tv-md-${this.rev}-${turnKey}-${idx}`, seg.text)
            .selectable(true)
            .raw_html(false)
        );
    });

    const canSwitchSession =
      this.mode !== "clipboard" &&
      this.mode !== "terminal" &&
      Boolean(this.sessionId) &&
      (this.sessionCandidates.length > 1 || this.boundBy === "user");

    return v_flex()
      .id("folio-reader-root")
      .size_full()
      .min_h(0)
      .bg(t.canvas ?? t.background)
      .text_color(t.foreground)
      .track_focus(this.handle)
      .on_key_down((e, cx2) => {
        if (!e.modifiers.control && !e.modifiers.alt && !e.modifiers.platform) {
          if (/^[1-9]$/.test(e.key)) {
            const targetSeg = codeSegments[Number(e.key) - 1];
            if (targetSeg && hotkeyShownCodes.has(targetSeg.index)) {
              this.copyText(cx2, `${turnKey}-code-${targetSeg.index}`, hotkeyShownCodes.get(targetSeg.index));
              return;
            }
          }
          if (e.key === "r") {
            this.refresh(cx2, true);
            return;
          }
          if (e.key === "[" && this.turnIdx + 1 < this.turns.length) {
            this.turnIdx += 1;
            this.rev += 1;
            cx2.notify();
            return;
          }
          if (e.key === "]" && this.turnIdx > 0) {
            this.turnIdx -= 1;
            this.rev += 1;
            cx2.notify();
            return;
          }
        }
      })
      .child(
        h_flex()
          .h(42)
          .px(12)
          .gap(8)
          .flex_none()
          .items_center()
          .justify_between()
          .bg(t.chrome)
          .border_b(1)
          .border_color(t.border)
          .child(
            h_flex()
              .gap(6)
              .items_center()
              .child(div().text_size(13).font_semibold().child(L.title))
              .child(
                div()
                  .px(7)
                  .py(2)
                  .rounded(5)
                  .bg(t.hover)
                  .text_size(11)
                  .text_color(t.muted)
                  .child(this.loading ? L.syncing : this.sourceLabel)
              )
              .when(canSwitchSession, (el) =>
                el.child(
                  this.pill(
                    t,
                    "btn-session-switch",
                    L.switchSession(this.shortSessionId(this.sessionId)),
                    this.pickingSession,
                    (_e, cx2) => {
                      this.pickingSession = !this.pickingSession;
                      cx2.notify();
                    }
                  )
                )
              )
          )
          .child(
            h_flex()
              .gap(4)
              .items_center()
              .child(
                this.pill(t, "mode-auto", L.full, this.mode === "auto", (_e, cx2) => {
                  this.mode = "auto";
                  this.refresh(cx2, true);
                })
              )
              .child(
                this.pill(t, "mode-codes", L.codes(codeSegments.length), this.mode === "codes", (_e, cx2) => {
                  this.mode = "codes";
                  if (!this.turns.length && !this.pickingSession) this.refresh(cx2, true);
                  else cx2.notify();
                })
              )
              .child(
                this.pill(t, "mode-clip", L.clip, this.mode === "clipboard", (_e, cx2) => {
                  this.mode = "clipboard";
                  this.refresh(cx2, true);
                })
              )
              .child(
                this.pill(t, "mode-term", L.term, this.mode === "terminal", (_e, cx2) => {
                  this.mode = "terminal";
                  this.refresh(cx2, true);
                })
              )
          )
          .child(
            h_flex()
              .gap(4)
              .items_center()
              .when(this.turns.length > 1, (el) =>
                el
                  .child(
                    this.pill(t, "prev-turn", L.older, false, (_e, cx2) => {
                      if (this.turnIdx + 1 < this.turns.length) {
                        this.turnIdx += 1;
                        this.rev += 1;
                        cx2.notify();
                      }
                    })
                  )
                  .child(
                    div()
                      .text_size(11.5)
                      .text_color(t.dim)
                      .child(`${this.turnIdx + 1}/${this.turns.length}`)
                  )
                  .child(
                    this.pill(t, "next-turn", L.newer, false, (_e, cx2) => {
                      if (this.turnIdx > 0) {
                        this.turnIdx -= 1;
                        this.rev += 1;
                        cx2.notify();
                      }
                    })
                  )
              )
              .child(this.pill(t, "btn-refresh", L.refresh, false, (_e, cx2) => this.refresh(cx2, true)))
              .child(this.pill(t, "btn-lang", L.langBtn, false, (_e, cx2) => this.toggleLang(cx2)))
              .when(isOverlay, (el) =>
                el
                  .child(
                    this.pill(t, "btn-dock", L.split, false, () => {
                      if (ov) closeOverlay(ov);
                      if (focused()?.pane) {
                        run("pane.split", { direction: "right", mod: "folio" });
                      }
                    })
                  )
                  .child(
                    this.pill(t, "btn-close", "✕", false, () => {
                      if (ov) closeOverlay(ov);
                    })
                  )
              )
          )
      )
      .child(
        v_flex()
          .id("folio-reader-scroll")
          .flex_1()
          .min_h(0)
          .overflow_y_scrollbar()
          .px(18)
          .py(14)
          .gap(12)
          .when(this.pickingSession && this.sessionCandidates.length > 0, (el) =>
            el.child(this.renderSessionPicker(t, liveAgentKind))
          )
          .when(turnWasTruncated, (el) =>
            el.child(
              div()
                .id("folio-turn-trunc-banner")
                .px(12)
                .py(8)
                .rounded(8)
                .border(1)
                .border_color(t.border)
                .bg(t.surface ?? t.chrome)
                .text_size(12)
                .text_color(t.muted)
                .child(L.rawTruncBanner)
            )
          )
          .when(Boolean(this.error), (el) =>
            el.child(
              div()
                .p(12)
                .rounded(8)
                .bg(t.hover)
                .text_size(12.5)
                .text_color(t.muted)
                .child(this.error)
            )
          )
          .when(!this.pickingSession && !this.error && renderedSegmentNodes.length === 0 && !this.loading, (el) =>
            el.child(
              div()
                .p(12)
                .text_size(12.5)
                .text_color(t.dim)
                .child(this.mode === "codes" ? L.noCodeInTurn : L.empty)
            )
          )
          .children(renderedSegmentNodes)
      )
      .child(
        h_flex()
          .h(26)
          .px(14)
          .flex_none()
          .items_center()
          .justify_between()
          .bg(t.chrome)
          .border_t(1)
          .border_color(t.border)
          .text_size(11)
          .text_color(t.dim)
          .child(L.hint)
          .child(current ? L.blocksCount(codeSegments.length) : "")
      );
  }
}
