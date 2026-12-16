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
  spaces,
  theme,
  window,
} from "herdr";

const MAX_TURN_CHARS = 80000;
const MAX_SEGMENTS = 60;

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
    noLogs: "No recent agy / claude / codex / pi / omp transcript found on this machine. Switch to Terminal or Clipboard mode.",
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
    noLogs: "未找到该机器上的 agy / claude / codex / pi / omp 会话日志（可切换到「终端清洗」或「剪贴板」模式）",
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

// Safely attach 2-digit hex alpha to #rgb, #rrggbb, or #rrggbbaa theme colors without ever producing an invalid GPUI color literal
function withAlpha(color, alphaHex, fallback) {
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

// Strip ANSI escape sequences and non-printable control chars (keeps \t and \n)
function sanitizeText(raw) {
  return String(raw ?? "")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/\x1b\[[0-9;?]*[ -/]*[@-~]/g, "")
    .replace(/\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)/g, "")
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, "");
}

// Bounded tail-reading Python extractor for Linux / macOS / WSL (caps disk read to last 1.5 MB, skips giant lines, caps output size)
const PY_EXTRACTOR = `
import sys, os, glob, json

pref = (sys.argv[1] if len(sys.argv) > 1 else "").lower()
cwd  = sys.argv[2] if len(sys.argv) > 2 else ""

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

def codex_turns(path):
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

def claude_or_pi_turns(path):
    turns = []
    for line in tail_lines(path):
        if '"assistant"' not in line:
            continue
        try:
            o = json.loads(line)
        except Exception:
            continue
        t = o.get("type")
        m = o.get("message") or {}
        if t == "assistant" or (t == "message" and m.get("role") == "assistant"):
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

candidates = []
home = os.path.expanduser("~")

for p in glob.glob(os.path.join(home, ".gemini/antigravity-cli/brain/*/.system_generated/logs/transcript_full.jsonl")):
    try: candidates.append(("agy", os.path.getmtime(p), p))
    except Exception: pass
if not any(c[0] == "agy" for c in candidates):
    for p in glob.glob(os.path.join(home, ".gemini/antigravity-cli/brain/*/.system_generated/logs/transcript.jsonl")):
        try: candidates.append(("agy", os.path.getmtime(p), p))
        except Exception: pass

for p in glob.glob(os.path.join(home, ".codex/sessions/*/*/*/*.jsonl")):
    try: candidates.append(("codex", os.path.getmtime(p), p))
    except Exception: pass

for p in glob.glob(os.path.join(home, ".claude/projects/*/*.jsonl")):
    try: candidates.append(("claude", os.path.getmtime(p), p))
    except Exception: pass

for p in glob.glob(os.path.join(home, ".pi/agent/sessions/*/*.jsonl")):
    try: candidates.append(("pi", os.path.getmtime(p), p))
    except Exception: pass

for p in glob.glob(os.path.join(home, ".omp/agent/sessions/*/*.jsonl")):
    try: candidates.append(("omp", os.path.getmtime(p), p))
    except Exception: pass

cwd_slug = cwd.strip("/\\\\").replace("/", "-").replace("\\\\", "-") if cwd else ""

def score(item):
    kind, mtime, path = item
    bonus = 0
    if pref:
        if pref in kind or (kind == "agy" and "antigravity" in pref) or (kind in ("pi", "omp") and ("pi" in pref or "omp" in pref)):
            bonus += 1e12
    if cwd_slug and cwd_slug in path:
        bonus += 5e11
    return mtime + bonus

candidates.sort(key=score, reverse=True)
picked = None
for kind, mtime, path in candidates[:10]:
    if kind == "agy":
        t = agy_turns(path)
    elif kind == "codex":
        t = codex_turns(path)
    else:
        t = claude_or_pi_turns(path)
    if t:
        picked = {"ok": True, "agent": kind, "turns": t}
        break

if not picked:
    print(json.dumps({"ok": False, "turns": []}))
else:
    print(json.dumps(picked, ensure_ascii=False))
`;

// Bounded tail-reading Node.js extractor (fast ~35ms startup, caps read at 1.5 MB, skips >512 KB lines, caps directory scan)
const NODE_EXTRACTOR = `
const fs = require("fs"), path = require("path"), os = require("os");
const pref = (process.argv[1] || "").toLowerCase();
const cwd  = process.argv[2] || "";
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
  } catch {
    return [];
  } finally {
    if (fd !== null) { try { fs.closeSync(fd); } catch {} }
  }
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

function parseCodex(file) {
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

function parseClaudeOrPi(file) {
  const turns = [];
  for (const line of readTailLines(file)) {
    if (!line.includes('"assistant"')) continue;
    try {
      const o = JSON.parse(line);
      const m = o.message || {};
      if (o.type === "assistant" || (o.type === "message" && m.role === "assistant")) {
        const c = m.content;
        const txt = typeof c === "string" ? c.trim() : Array.isArray(c) ? c.filter(x => x && x.type === "text" && x.text).map(x => String(x.text)).join("\\n").trim() : "";
        if (txt) turns.push({ time: String(o.timestamp || ""), text: cap(txt) });
      }
    } catch {}
  }
  return turns.slice(-10);
}

const cands = [];
const brainDir = path.join(home, ".gemini", "antigravity-cli", "brain");
if (fs.existsSync(brainDir)) {
  let dirs = [];
  try { dirs = fs.readdirSync(brainDir); } catch {}
  for (const d of dirs) {
    const f1 = path.join(brainDir, d, ".system_generated", "logs", "transcript_full.jsonl");
    const f2 = path.join(brainDir, d, ".system_generated", "logs", "transcript.jsonl");
    const f = fs.existsSync(f1) ? f1 : (fs.existsSync(f2) ? f2 : null);
    if (f) { try { cands.push({ kind: "agy", mtime: fs.statSync(f).mtimeMs, full: f }); } catch {} }
  }
}
for (const x of walk(path.join(home, ".codex", "sessions"), 4, (_, n) => n.endsWith(".jsonl"))) cands.push({ kind: "codex", ...x });
for (const x of walk(path.join(home, ".claude", "projects"), 2, (_, n) => n.endsWith(".jsonl"))) cands.push({ kind: "claude", ...x });
for (const x of walk(path.join(home, ".pi", "agent", "sessions"), 2, (_, n) => n.endsWith(".jsonl"))) cands.push({ kind: "pi", ...x });
for (const x of walk(path.join(home, ".omp", "agent", "sessions"), 2, (_, n) => n.endsWith(".jsonl"))) cands.push({ kind: "omp", ...x });

const slug = cwd ? cwd.replace(/^[:/\\\\]+|[/\\\\]+$/g, "").replace(/[:/\\\\]+/g, "-") : "";
const score = (x) => {
  let b = 0;
  if (pref && (pref.includes(x.kind) || (x.kind === "agy" && pref.includes("antigravity")) || ((x.kind === "pi" || x.kind === "omp") && (pref.includes("pi") || pref.includes("omp"))))) b += 1e15;
  if (slug && x.full.includes(slug)) b += 5e14;
  return x.mtime + b;
};
cands.sort((a, b) => score(b) - score(a));

let picked = null;
for (const c of cands.slice(0, 10)) {
  const turns = c.kind === "agy" ? parseAgy(c.full) : c.kind === "codex" ? parseCodex(c.full) : parseClaudeOrPi(c.full);
  if (turns.length) { picked = { ok: true, agent: c.kind, turns }; break; }
}
process.stdout.write(JSON.stringify(picked || { ok: false, turns: [] }));
`;

// Splits Markdown into prose & fenced code blocks (supports 3+ backticks or tildes, bounded segment count)
function splitMarkdown(md, truncatedNotice = "") {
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

function cleanTerminalText(raw) {
  const lines = sanitizeText(raw)
    .split("\n")
    .map((l) => l.replace(/^[\s│┃┆╎▏▎▍▌▋▊▉█]+/, "").replace(/[\s│┃┆╎▏▎▍▌▋▊▉█]+$/, ""));
  const cleaned = lines.filter((l, idx) => l.length > 0 || (idx > 0 && lines[idx - 1].length > 0));
  return "```bash\n" + cleaned.join("\n").trim() + "\n```";
}

// Stack-safe fence wrapper (no spread into Math.max)
function wrapFence(lang, code) {
  const safeLang = String(lang || "").replace(/[^a-zA-Z0-9_+#.-]/g, "");
  let maxTicks = 2;
  const matches = String(code ?? "").match(/`+/g);
  if (matches) {
    for (let i = 0; i < matches.length; i++) {
      if (matches[i].length > maxTicks) maxTicks = matches[i].length;
    }
  }
  const fence = "`".repeat(Math.min(maxTicks + 1, 12));
  return `${fence}${safeLang}\n${code}\n${fence}`;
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
    const app = targetPane?.app || targetPane?.program?.key || "";
    const cwd = targetPane?.cwd || f?.cwd || "";
    const agentObj = terminal ? allAgents.find((a) => a.address === terminal) : null;
    const status = targetPane?.status || agentObj?.status || "";
    const seq = agentObj?.seq ?? 0;
    return { terminal, machine, app, cwd, status, seq };
  }

  isMachineUnavailable(machineName) {
    if (!machineName) return false;
    const m = machines().find((x) => x.name === machineName);
    return Boolean(m && m.layout === "unavailable");
  }

  async runExtractor(target) {
    const opts = target.machine ? { on: target.machine, timeout: 8000 } : { timeout: 8000 };
    const runners = target.machine
      ? [
          ["python3", ["-c", PY_EXTRACTOR, target.app, target.cwd]],
          ["node", ["-e", NODE_EXTRACTOR, target.app, target.cwd]],
          ["python", ["-c", PY_EXTRACTOR, target.app, target.cwd]],
        ]
      : [
          ["node", ["-e", NODE_EXTRACTOR, target.app, target.cwd]],
          ["python3", ["-c", PY_EXTRACTOR, target.app, target.cwd]],
          ["python", ["-c", PY_EXTRACTOR, target.app, target.cwd]],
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

  refresh(cx, manual = true) {
    if (checking() || this.closed) return;
    const L = this.L();
    const target = this.resolveTarget();
    const nextKey = `${target.machine ?? "local"}|${target.terminal ?? ""}|${target.status}|${target.seq}`;
    this.lastTargetKey = nextKey;
    this.pendingReactiveKey = nextKey;

    const myReq = ++this.reqSeq;

    if (this.mode === "clipboard") {
      this.loading = false;
      const clip = sanitizeText(cx.read_from_clipboard() ?? "");
      this.sourceLabel = L.clipSource;
      this.error = clip.trim() ? null : L.clipEmpty;
      const hasFence = /(`{3,}|~{3,})/.test(clip);
      this.turns = clip.trim()
        ? [{ time: "Clipboard", text: hasFence ? clip : "```bash\n" + clip.trim() + "\n```" }]
        : [];
      this.turnIdx = 0;
      this.rev += 1;
      cx.notify();
      return;
    }

    if (this.isMachineUnavailable(target.machine)) {
      this.loading = false;
      this.turns = [];
      this.sourceLabel = target.machine;
      this.error = L.offline(target.machine);
      this.rev += 1;
      cx.notify();
      return;
    }

    this.loading = true;
    if (manual) cx.notify();

    cx.spawn(async (cx2) => {
      try {
        const L2 = this.L();
        if (this.mode === "terminal") {
          if (!target.terminal) throw new Error(L2.noTerm);
          const r = await hc(["read", "--lines", "90", target.terminal]);
          if (this.closed || myReq !== this.reqSeq) return;
          const txt = cleanTerminalText(r?.stdout || "");
          this.turns = [{ time: "Terminal", text: txt }];
          this.turnIdx = 0;
          this.sourceLabel = `${target.machine ?? L2.localWin} · ${target.terminal} ${L2.termClean}`;
          this.error = null;
        } else {
          const parsed = await this.runExtractor(target);
          if (this.closed || myReq !== this.reqSeq) return;
          if (parsed && parsed.ok && Array.isArray(parsed.turns) && parsed.turns.length > 0) {
            this.turns = parsed.turns.slice().reverse();
            if (manual) this.turnIdx = 0;
            else if (this.turnIdx >= this.turns.length) this.turnIdx = 0;
            this.sourceLabel = `${target.machine ?? L2.localWin} · ${String(parsed.agent || "agent").toUpperCase()}`;
            this.error = null;
          } else {
            this.turns = [];
            this.sourceLabel = `${target.machine ?? L2.localWin}`;
            this.error = L2.noLogs;
          }
        }
      } catch (e) {
        if (this.closed || myReq !== this.reqSeq) return;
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

  renderCodeCard(t, seg, turnKey) {
    const L = this.L();
    const keyMain = `${turnKey}-code-${seg.index}`;
    const keyOneLine = `${turnKey}-oneline-${seg.index}`;
    const copied = this.copiedKey === keyMain;
    const copiedOne = this.copiedKey === keyOneLine;
    const cleanCode = sanitizeText(seg.code).replace(/\s+$/, "");
    const lineCount = cleanCode ? cleanCode.split("\n").length : 0;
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
        div()
          .px(12)
          .py(8)
          .child(
            TextView.markdown(`tv-code-${this.rev}-${keyMain}`, wrapFence(seg.lang, cleanCode))
              .selectable(true)
              .raw_html(false)
          )
      );
  }

  render(cx) {
    const t = theme();
    const L = this.L();
    const ov = props()?.overlay;
    const isOverlay = Boolean(ov);

    // Event-driven reactive sync (zero idle polling timer): Herdr invokes render() whenever focus/agents/spaces change
    if (!checking() && !this.closed && window()?.visible !== false && (this.mode === "auto" || this.mode === "codes")) {
      const target = this.resolveTarget();
      const liveKey = `${target.machine ?? "local"}|${target.terminal ?? ""}|${target.status}|${target.seq}`;
      if (this.lastTargetKey && liveKey !== this.lastTargetKey && liveKey !== this.pendingReactiveKey) {
        this.pendingReactiveKey = liveKey;
        cx.timer.after(300, (cx2) => {
          if (!this.closed && this.pendingReactiveKey === liveKey && liveKey !== this.lastTargetKey) {
            this.refresh(cx2, false);
          }
        });
      }
    }

    const current = this.turns[this.turnIdx] ?? null;
    const segments = current ? splitMarkdown(current.text, L.truncatedNotice) : [];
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
                ? this.renderCodeCard(t, seg, turnKey)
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
