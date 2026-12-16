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
  theme,
  window,
} from "herdr";

const MAX_TURN_CHARS = 80000;
const MAX_SEGMENTS = 60;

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

export function normalizeAgentKind(app, programKey) {
  for (const raw of [app, programKey]) {
    if (typeof raw !== "string") continue;
    const clean = raw.trim().toLowerCase();
    if (KNOWN_AGENT_MAP.has(clean)) return KNOWN_AGENT_MAP.get(clean);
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
    noCwdMatch: (a) => `No ${a.toUpperCase()} transcript matched this pane's working folder. Switch to Terminal or Clipboard mode.`,
    readErr: (msg) => `Read error: ${msg}`,
    noCodeInTurn: "No fenced code blocks in this reply (use ◀ Prev to check earlier replies).",
    truncatedNotice: "\n\n*(Note: Very long output was truncated to keep rendering fast.)*",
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
    noCwdMatch: (a) => `未找到与当前工作目录精确绑定的 ${a.toUpperCase()} 会话记录（不会读取其他项目目录的会话）；可切换到「终端清洗」或「剪贴板」模式。`,
    readErr: (msg) => `读取失败: ${msg}`,
    noCodeInTurn: "当前这条回复里没有代码块（可点 ◀ 旧 查看上一条回复）。",
    truncatedNotice: "\n\n*(注：单条超长内容已截断以保证流畅渲染)*",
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

// Strict workspace-bound Python extractor:
// - Expects `-- <kind> <cwd> <title>`
// - Only inspects the exact requested agent kind
// - Strictly verifies workspace `cwd` ownership; NEVER falls back to unrelated projects
export const PY_EXTRACTOR = `
import sys, os, glob, json, sqlite3
from urllib.parse import unquote, urlparse

argv = sys.argv[2:] if (len(sys.argv) > 1 and sys.argv[1] == "--") else sys.argv[1:]
kind  = (argv[0] if len(argv) > 0 else "").strip()
cwd   = (argv[1] if len(argv) > 1 else "").strip()
title = (argv[2] if len(argv) > 2 else "").strip()

ALLOWED = {"agy", "claude", "codex", "pi", "omp"}
if kind not in ALLOWED or not cwd:
    print(json.dumps({"ok": False, "turns": []}))
    sys.exit(0)

is_win = (os.name == "nt")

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
    print(json.dumps({"ok": False, "turns": []}))
    sys.exit(0)

def head_lines(path, count=25, max_line=524288):
    out = []
    try:
        with open(path, "r", encoding="utf-8", errors="ignore") as fp:
            for _ in range(count):
                line = fp.readline()
                if not line:
                    break
                if len(line) <= max_line:
                    out.append(line)
    except Exception:
        pass
    return out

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
        return [l for l in lines if len(l) <= max_line]
    except Exception:
        return []

def cap(s, limit=80000):
    s = s.strip()
    return s[:limit] if len(s) > limit else s

def agy_turns(path):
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
                turns.append({"time": str(o.get("created_at") or ""), "text": cap(c)})
    return turns[-10:]

def codex_match_and_turns(path):
    matched = False
    for line in head_lines(path, 10):
        try:
            o = json.loads(line)
        except Exception:
            continue
        if o.get("type") == "session_meta":
            scwd = norm_path((o.get("payload") or {}).get("cwd") or "")
            if scwd == target_cwd:
                matched = True
            break
    if not matched:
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
                turns.append({"time": str(o.get("timestamp") or ""), "text": cap(txt)})
    return turns[-10:]

def claude_match_and_turns(path):
    matched = False
    for line in head_lines(path, 30):
        if '"cwd"' not in line:
            continue
        try:
            o = json.loads(line)
        except Exception:
            continue
        scwd = norm_path(o.get("cwd") or "")
        if scwd:
            matched = (scwd == target_cwd)
            break
    if not matched:
        for line in tail_lines(path, 262144):
            if '"cwd"' not in line:
                continue
            try:
                o = json.loads(line)
            except Exception:
                continue
            scwd = norm_path(o.get("cwd") or "")
            if scwd:
                matched = (scwd == target_cwd)
                break
    if not matched:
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
                turns.append({"time": str(o.get("timestamp") or ""), "text": cap(txt)})
    return turns[-10:]

def pi_match_and_turns(path):
    matched = False
    for line in head_lines(path, 10):
        try:
            o = json.loads(line)
        except Exception:
            continue
        if o.get("type") == "session":
            scwd = norm_path(o.get("cwd") or "")
            matched = (scwd == target_cwd)
            break
    if not matched:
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
                turns.append({"time": str(o.get("timestamp") or ""), "text": cap(txt)})
    return turns[-10:]

home = os.path.expanduser("~")
picked = None

if kind == "agy":
    db_path = os.path.join(home, ".gemini", "antigravity-cli", "conversation_summaries.db")
    brain_root = os.path.join(home, ".gemini", "antigravity-cli", "brain")
    conv_ids = []
    if os.path.exists(db_path):
        try:
            con = sqlite3.connect(f"file:{db_path}?mode=ro", uri=True)
            rows = con.execute(
                "SELECT conversation_id, title, workspace_uris FROM conversation_summaries WHERE nesting_depth = 0 ORDER BY last_modified_time DESC LIMIT 60"
            ).fetchall()
            con.close()
            exact = []
            sub = []
            for cid, rtitle, ws_raw in rows:
                try:
                    uris = json.loads(ws_raw or "[]")
                except Exception:
                    uris = []
                norm_uris = [norm_path(u) for u in uris if u]
                t_match = bool(title and rtitle and rtitle.strip() in title)
                if target_cwd in norm_uris:
                    exact.append((1 if t_match else 0, cid))
                elif t_match and any(target_cwd.startswith(u + "/") for u in norm_uris if u):
                    sub.append((1, cid))
            exact.sort(key=lambda x: x[0], reverse=True)
            conv_ids = [cid for _, cid in exact] + [cid for _, cid in sub]
        except Exception:
            conv_ids = []
    for cid in conv_ids[:8]:
        f1 = os.path.join(brain_root, cid, ".system_generated", "logs", "transcript_full.jsonl")
        f2 = os.path.join(brain_root, cid, ".system_generated", "logs", "transcript.jsonl")
        f = f1 if os.path.exists(f1) else (f2 if os.path.exists(f2) else None)
        if f:
            t = agy_turns(f)
            if t:
                picked = {"ok": True, "agent": "agy", "turns": t}
                break
elif kind == "codex":
    files = sorted(glob.glob(os.path.join(home, ".codex/sessions/*/*/*/*.jsonl")), key=os.path.getmtime, reverse=True)
    for f in files[:30]:
        t = codex_match_and_turns(f)
        if t:
            picked = {"ok": True, "agent": "codex", "turns": t}
            break
elif kind == "claude":
    files = sorted(glob.glob(os.path.join(home, ".claude/projects/*/*.jsonl")), key=os.path.getmtime, reverse=True)
    for f in files[:30]:
        t = claude_match_and_turns(f)
        if t:
            picked = {"ok": True, "agent": "claude", "turns": t}
            break
elif kind in ("pi", "omp"):
    sub_dir = ".pi" if kind == "pi" else ".omp"
    files = sorted(glob.glob(os.path.join(home, sub_dir, "agent/sessions/*/*.jsonl")), key=os.path.getmtime, reverse=True)
    for f in files[:30]:
        t = pi_match_and_turns(f)
        if t:
            picked = {"ok": True, "agent": kind, "turns": t}
            break

print(json.dumps(picked or {"ok": False, "turns": []}, ensure_ascii=False))
`;

// Strict workspace-bound Node.js extractor:
// - Expects `node --no-warnings -e <script> -- <kind> <cwd> <title>` (`--` stops Node option parsing)
// - Only inspects the exact requested agent kind and enforces exact workspace `cwd` ownership
export const NODE_EXTRACTOR = `
const fs = require("fs"), path = require("path"), os = require("os");
const kind  = String(process.argv[1] || "").trim();
const cwd   = String(process.argv[2] || "").trim();
const title = String(process.argv[3] || "").trim();
const ALLOWED = new Set(["agy", "claude", "codex", "pi", "omp"]);
if (!ALLOWED.has(kind) || !cwd) {
  process.stdout.write(JSON.stringify({ ok: false, turns: [] }));
  process.exit(0);
}

const isWin = process.platform === "win32";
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
  process.stdout.write(JSON.stringify({ ok: false, turns: [] }));
  process.exit(0);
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

function readHeadLines(file, maxBytes = 65536, maxLines = 25, maxLine = 524288) {
  let fd = null;
  try {
    const st = fs.statSync(file);
    const len = Math.min(st.size, maxBytes);
    if (len <= 0) return [];
    fd = fs.openSync(file, "r");
    const buf = Buffer.alloc(len);
    fs.readSync(fd, buf, 0, len, 0);
    return buf.toString("utf8").split(/\\r?\\n/).slice(0, maxLines).filter(l => l.length > 0 && l.length <= maxLine);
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

const cap = (s, lim = 80000) => { const t = String(s || "").trim(); return t.length > lim ? t.slice(0, lim) : t; };

function parseAgy(file) {
  const turns = [];
  for (const line of readTailLines(file)) {
    if (!line.includes("PLANNER_RESPONSE")) continue;
    try {
      const o = JSON.parse(line);
      if (o.type === "PLANNER_RESPONSE" && typeof o.content === "string" && o.content.trim()) {
        turns.push({ time: String(o.created_at || ""), text: cap(o.content) });
      }
    } catch {}
  }
  return turns.slice(-10);
}

function matchAndParseCodex(file) {
  let matched = false;
  for (const line of readHeadLines(file, 65536, 10)) {
    try {
      const o = JSON.parse(line);
      if (o.type === "session_meta") {
        matched = (normPath(o.payload && o.payload.cwd) === targetCwd);
        break;
      }
    } catch {}
  }
  if (!matched) return [];
  const turns = [];
  for (const line of readTailLines(file)) {
    if (!line.includes("response_item")) continue;
    try {
      const o = JSON.parse(line);
      const p = o.payload || {};
      if (o.type === "response_item" && p.role === "assistant" && Array.isArray(p.content)) {
        const txt = p.content.filter(x => x && (x.type === "output_text" || x.type === "text") && x.text).map(x => String(x.text)).join("\\n").trim();
        if (txt) turns.push({ time: String(o.timestamp || ""), text: cap(txt) });
      }
    } catch {}
  }
  return turns.slice(-10);
}

function matchAndParseClaude(file) {
  let matched = false;
  let seenCwd = false;
  for (const line of readHeadLines(file, 131072, 30)) {
    if (!line.includes('"cwd"')) continue;
    try {
      const o = JSON.parse(line);
      if (o.cwd) { seenCwd = true; matched = (normPath(o.cwd) === targetCwd); break; }
    } catch {}
  }
  if (!seenCwd) {
    for (const line of readTailLines(file, 262144)) {
      if (!line.includes('"cwd"')) continue;
      try {
        const o = JSON.parse(line);
        if (o.cwd) { matched = (normPath(o.cwd) === targetCwd); break; }
      } catch {}
    }
  }
  if (!matched) return [];
  const turns = [];
  for (const line of readTailLines(file)) {
    if (!line.includes('"assistant"')) continue;
    try {
      const o = JSON.parse(line);
      const m = o.message || {};
      if (o.type === "assistant") {
        const c = m.content;
        const txt = typeof c === "string" ? c.trim() : Array.isArray(c) ? c.filter(x => x && x.type === "text" && x.text).map(x => String(x.text)).join("\\n").trim() : "";
        if (txt) turns.push({ time: String(o.timestamp || ""), text: cap(txt) });
      }
    } catch {}
  }
  return turns.slice(-10);
}

function matchAndParsePi(file) {
  let matched = false;
  for (const line of readHeadLines(file, 32768, 10)) {
    try {
      const o = JSON.parse(line);
      if (o.type === "session") {
        matched = (normPath(o.cwd) === targetCwd);
        break;
      }
    } catch {}
  }
  if (!matched) return [];
  const turns = [];
  for (const line of readTailLines(file)) {
    if (!line.includes('"assistant"')) continue;
    try {
      const o = JSON.parse(line);
      const m = o.message || {};
      if (o.type === "message" && m.role === "assistant") {
        const c = m.content;
        const txt = typeof c === "string" ? c.trim() : Array.isArray(c) ? c.filter(x => x && x.type === "text" && x.text).map(x => String(x.text)).join("\\n").trim() : "";
        if (txt) turns.push({ time: String(o.timestamp || ""), text: cap(txt) });
      }
    } catch {}
  }
  return turns.slice(-10);
}

let picked = null;

if (kind === "agy") {
  const dbPath = path.join(home, ".gemini", "antigravity-cli", "conversation_summaries.db");
  const brainDir = path.join(home, ".gemini", "antigravity-cli", "brain");
  let convIds = [];
  if (fs.existsSync(dbPath)) {
    let DatabaseSync;
    try {
      ({ DatabaseSync } = require("node:sqlite"));
    } catch {
      process.exit(2);
    }
    try {
      const db = new DatabaseSync(dbPath, { readOnly: true });
      const rows = db.prepare(
        "SELECT conversation_id, title, workspace_uris FROM conversation_summaries WHERE nesting_depth = 0 ORDER BY last_modified_time DESC LIMIT 60"
      ).all();
      db.close();
      const exact = [], sub = [];
      for (const r of rows) {
        let uris = [];
        try { uris = JSON.parse(r.workspace_uris || "[]"); } catch {}
        const normUris = uris.map(normPath).filter(Boolean);
        const tMatch = Boolean(title && r.title && title.includes(r.title.trim()));
        if (normUris.includes(targetCwd)) exact.push({ prio: tMatch ? 1 : 0, id: r.conversation_id });
        else if (tMatch && normUris.some(u => targetCwd.startsWith(u + "/"))) sub.push({ prio: 1, id: r.conversation_id });
      }
      exact.sort((a, b) => b.prio - a.prio);
      convIds = [...exact.map(x => x.id), ...sub.map(x => x.id)];
    } catch {}
  }
  for (const cid of convIds.slice(0, 8)) {
    const f1 = path.join(brainDir, cid, ".system_generated", "logs", "transcript_full.jsonl");
    const f2 = path.join(brainDir, cid, ".system_generated", "logs", "transcript.jsonl");
    const f = fs.existsSync(f1) ? f1 : (fs.existsSync(f2) ? f2 : null);
    if (f) {
      const turns = parseAgy(f);
      if (turns.length) { picked = { ok: true, agent: "agy", turns }; break; }
    }
  }
} else if (kind === "codex") {
  const files = walk(path.join(home, ".codex", "sessions"), 4, (_, n) => n.endsWith(".jsonl")).sort((a, b) => b.mtime - a.mtime);
  for (const c of files.slice(0, 30)) {
    const turns = matchAndParseCodex(c.full);
    if (turns.length) { picked = { ok: true, agent: "codex", turns }; break; }
  }
} else if (kind === "claude") {
  const files = walk(path.join(home, ".claude", "projects"), 2, (_, n) => n.endsWith(".jsonl")).sort((a, b) => b.mtime - a.mtime);
  for (const c of files.slice(0, 30)) {
    const turns = matchAndParseClaude(c.full);
    if (turns.length) { picked = { ok: true, agent: "claude", turns }; break; }
  }
} else if (kind === "pi" || kind === "omp") {
  const subDir = kind === "pi" ? ".pi" : ".omp";
  const files = walk(path.join(home, subDir, "agent", "sessions"), 2, (_, n) => n.endsWith(".jsonl")).sort((a, b) => b.mtime - a.mtime);
  for (const c of files.slice(0, 30)) {
    const turns = matchAndParsePi(c.full);
    if (turns.length) { picked = { ok: true, agent: kind, turns }; break; }
  }
}

process.stdout.write(JSON.stringify(picked || { ok: false, turns: [] }));
`;

export function splitMarkdown(md, truncatedNotice = "") {
  let cleaned = sanitizeText(md);
  if (cleaned.length > MAX_TURN_CHARS) {
    cleaned = cleaned.slice(0, MAX_TURN_CHARS) + truncatedNotice;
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
    });
  } else {
    flushProse();
  }
  return segments;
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
    this.lastTargetKey = "";
    this.pendingReactiveKey = "";
    this.handle = cx.focus_handle();

    if (checking()) return;

    if (props()?.overlay) {
      this.handle.focus();
    }
    this.refresh(cx, true);
  }

  async close() {
    this.closed = true;
    this.reqSeq += 1;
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
    const agentKind = normalizeAgentKind(
      targetPane?.app ?? agentObj?.app,
      targetPane?.program?.key ?? agentObj?.program?.key
    );
    const cwd = targetPane?.cwd || f?.cwd || "";
    const title = agentObj?.title || targetPane?.title || "";
    const status = targetPane?.status || agentObj?.status || "";
    const seq = agentObj?.seq ?? 0;
    return { terminal, machine, agentKind, cwd, title, status, seq };
  }

  isMachineUnavailable(machineName) {
    if (!machineName) return false;
    const m = machines().find((x) => x.name === machineName);
    return Boolean(m && m.layout === "unavailable");
  }

  async runExtractor(target) {
    // Defense-in-depth: strictly enforce allowlisted agent identifier AND `--` option terminator
    const kind = target.agentKind;
    if (!kind || !/^(agy|claude|codex|pi|omp)$/.test(kind) || !target.cwd) {
      return { ok: false, turns: [] };
    }
    const opts = target.machine ? { on: target.machine, timeout: 8000 } : { timeout: 8000 };
    const pyArgs = ["-c", PY_EXTRACTOR, "--", kind, target.cwd, target.title];
    const nodeArgs = ["--no-warnings", "-e", NODE_EXTRACTOR, "--", kind, target.cwd, target.title];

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
      if (this.closed) return { ok: false, turns: [] };
      try {
        const res = await exec(cmd, args, opts);
        const out = (res?.stdout || "").trim();
        if (res?.code === 0 && out.startsWith("{")) {
          return JSON.parse(out);
        }
      } catch {}
    }
    return { ok: false, turns: [] };
  }

  clearStaleTurnsIfTerminalChanged(target) {
    const paneIdentity = `${target.machine ?? "local"}|${target.terminal ?? ""}|${target.agentKind}|${target.cwd}`;
    if (this.activePaneIdentity && this.activePaneIdentity !== paneIdentity) {
      this.turns = [];
      this.turnIdx = 0;
      this.copiedKey = null;
      this.error = null;
    }
    this.activePaneIdentity = paneIdentity;
  }

  refresh(cx, manual = true) {
    if (checking() || this.closed) return;
    const L = this.L();
    const target = this.resolveTarget();
    const nextKey = `${target.machine ?? "local"}|${target.terminal ?? ""}|${target.agentKind}|${target.cwd}|${target.status}|${target.seq}`;
    this.lastTargetKey = nextKey;
    this.pendingReactiveKey = nextKey;

    const myReq = ++this.reqSeq;

    if (this.mode === "clipboard") {
      this.loading = false;
      this.copiedKey = null;
      const clip = sanitizeText(cx.read_from_clipboard() ?? "");
      this.sourceLabel = L.clipSource;
      this.error = clip.trim() ? null : L.clipEmpty;
      this.turns = clip.trim()
        ? [
            {
              time: "Clipboard",
              text: clip,
              rawCodeOnly: !/(`{3,}|~{3,})/.test(clip),
            },
          ]
        : [];
      this.turnIdx = 0;
      this.rev += 1;
      cx.notify();
      return;
    }

    // Immediately clear previous terminal's replies so stale data is never visible or copyable while refreshing
    this.clearStaleTurnsIfTerminalChanged(target);

    if (this.isMachineUnavailable(target.machine)) {
      this.loading = false;
      this.turns = [];
      this.sourceLabel = target.machine;
      this.error = L.offline(target.machine);
      this.rev += 1;
      cx.notify();
      return;
    }

    if (this.mode !== "terminal" && !target.agentKind) {
      this.loading = false;
      this.turns = [];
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
          const txt = cleanTerminalText(r?.stdout || "");
          this.turns = txt ? [{ time: "Terminal", text: txt, rawCodeOnly: true }] : [];
          this.turnIdx = 0;
          this.sourceLabel = `${target.machine ?? L2.localWin} · ${target.terminal} ${L2.termClean}`;
          this.error = txt ? null : L2.empty;
        } else {
          const parsed = await this.runExtractor(target);
          if (this.closed || myReq !== this.reqSeq) return;
          if (parsed && parsed.ok && Array.isArray(parsed.turns) && parsed.turns.length > 0) {
            this.turns = parsed.turns.slice().reverse();
            if (manual) this.turnIdx = 0;
            else if (this.turnIdx >= this.turns.length) this.turnIdx = 0;
            this.sourceLabel = `${target.machine ?? L2.localWin} · ${String(parsed.agent || target.agentKind).toUpperCase()}`;
            this.error = null;
          } else {
            this.turns = [];
            this.sourceLabel = `${target.machine ?? L2.localWin} · ${target.agentKind.toUpperCase()}`;
            this.error = L2.noCwdMatch(target.agentKind);
          }
        }
      } catch (e) {
        if (this.closed || myReq !== this.reqSeq) return;
        this.turns = [];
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

  // Pure plain-text WYSIWYG code card: renders the exact literal lines that Copy puts on the clipboard (zero Markdown fence parsing)
  renderCodeCard(t, seg, turnKey, monoFont) {
    const L = this.L();
    const keyMain = `${turnKey}-code-${seg.index}`;
    const keyOneLine = `${turnKey}-oneline-${seg.index}`;
    const copied = this.copiedKey === keyMain;
    const copiedOne = this.copiedKey === keyOneLine;
    const cleanCode = sanitizeText(seg.code).replace(/\s+$/, "");
    const codeLines = cleanCode ? cleanCode.split("\n") : [""];
    const lineCount = cleanCode ? codeLines.length : 0;
    const hasContinuation = /\\\s*\n|`\s*\n/.test(cleanCode);
    const doneTint = withAlpha(t.done, "28", t.selected);

    return v_flex()
      .id(`card-${keyMain}`)
      .w_full()
      .rounded(8)
      .border(1)
      .border_color(copied ? t.done : t.border)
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
              .child(div().text_size(11).text_color(t.dim).child(L.lines(lineCount)))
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
                      const one = cleanCode.replace(/\s*[\\`]\s*\n\s*/g, " ").trim();
                      this.copyText(cx, keyOneLine, one);
                    })
                    .child(copiedOne ? L.copiedOne : L.copyOne)
                )
              )
              .child(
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
                  .on_click((_e, cx) => this.copyText(cx, keyMain, cleanCode))
                  .child(copied ? L.copied : L.copy)
              )
          )
      )
      .child(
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
            codeLines.map((line) =>
              div()
                .whitespace_nowrap()
                .child(line.length > 0 ? line.replace(/\t/g, "    ") : " ")
            )
          )
      );
  }

  render(cx) {
    const t = theme();
    const L = this.L();
    const monoFont = String(settings()?.font || "Cascadia Code");
    const ov = props()?.overlay;
    const isOverlay = Boolean(ov);

    if (!checking() && !this.closed && window()?.visible !== false && this.mode !== "clipboard") {
      const target = this.resolveTarget();
      const paneId = `${target.machine ?? "local"}|${target.terminal ?? ""}|${target.agentKind}|${target.cwd}`;
      if (this.activePaneIdentity && paneId !== this.activePaneIdentity) {
        // Terminal changed: immediately drop old turns during this render pass and trigger refresh
        this.turns = [];
        this.turnIdx = 0;
        this.copiedKey = null;
        this.error = null;
      }
      const liveKey = `${paneId}|${target.status}|${target.seq}`;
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

    const current = this.turns[this.turnIdx] ?? null;
    const segments = current
      ? current.rawCodeOnly
        ? [{ kind: "code", index: 1, lang: "bash", code: current.text }]
        : splitMarkdown(current.text, L.truncatedNotice)
      : [];
    const codeSegments = segments.filter((s) => s.kind === "code");
    const visibleSegments = this.mode === "codes" ? codeSegments : segments;
    const turnKey = `t${this.turnIdx}-r${this.rev}`;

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
            if (targetSeg) {
              this.copyText(cx2, `${turnKey}-code-${targetSeg.index}`, targetSeg.code);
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
                  if (!this.turns.length) this.refresh(cx2, true);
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
          .when(!this.error && visibleSegments.length === 0 && !this.loading, (el) =>
            el.child(
              div()
                .p(12)
                .text_size(12.5)
                .text_color(t.dim)
                .child(this.mode === "codes" ? L.noCodeInTurn : L.empty)
            )
          )
          .children(
            visibleSegments.map((seg, idx) =>
              seg.kind === "code"
                ? this.renderCodeCard(t, seg, turnKey, monoFont)
                : div()
                    .id(`prose-${turnKey}-${idx}`)
                    .px(2)
                    .child(
                      TextView.markdown(`tv-md-${this.rev}-${turnKey}-${idx}`, seg.text)
                        .selectable(true)
                        .raw_html(false)
                    )
            )
          )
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
