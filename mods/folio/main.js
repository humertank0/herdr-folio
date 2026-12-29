import { View, div } from "gpui-kit";
import { h_flex, v_flex, TextView, ScrollHandle, set_theme } from "gpui-base";
import {
  agents,
  checking,
  closeOverlay,
  exec,
  focused,
  hc,
  machines,
  openOverlay,
  panes,
  props,
  run,
  settings,
  spaces,
  terminals,
  theme,
  window as herdrWindow,
} from "herdr";
import {
  isMermaidLang,
  parseMermaid,
  layoutMermaid,
  renderMermaidDiagram,
  resolveFolioPalette,
  buildGpuiBaseThemeSpec,
} from "./mermaid.js";
import {
  parseLatexMath,
  renderMathExpression,
  splitProseForMath,
  renderRichMathBlock,
  resolveMathFont,
} from "./math.js";

export const FOLIO_VERSION = "0.3.3";
export const FOLIO_REPO_URL = "https://github.com/humertank0/herdr-folio";

export const MAX_TURN_CHARS = 80000;
export const MAX_SEGMENTS = 120;
export const MAX_CODE_CARD_LINES = 400;
export const MAX_TOTAL_CODE_LINES = 800;
export const MAX_CODE_LINE_CHARS = 4000;

// Strict allowlist of recognized coding agents; never pass arbitrary terminal-reported strings to child processes
const KNOWN_AGENT_MAP = new Map([
  ["agy", "agy"],
  ["antigravity", "agy"],
  ["antigravity-cli", "agy"],
  ["@google/antigravity-cli", "agy"],
  ["claude", "claude"],
  ["claude-code", "claude"],
  ["@anthropic-ai/claude-code", "claude"],
  ["codex", "codex"],
  ["openai-codex", "codex"],
  ["@openai/codex", "codex"],
  ["pi", "pi"],
  ["pi-coding-agent", "pi"],
  ["@earendil-works/pi-coding-agent", "pi"],
  ["@mariozechner/pi-coding-agent", "pi"],
  ["omp", "omp"],
  ["oh-my-pi", "omp"],
  ["@oh-my-pi/pi-coding-agent", "omp"],
  ["@can1357/oh-my-pi", "omp"],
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

let lastSplitSeedTerminal = "";
let lastSplitSeedTab = "";
let activeMermaidViewerState = null;
let activeGpuiBaseThemeSig = "";
const READING_STATE_CACHE = new Map();
const MAX_READING_CACHE_ENTRIES = 24;

function putReadingCache(key, snapshot) {
  if (!key || !snapshot) return;
  if (READING_STATE_CACHE.has(key)) READING_STATE_CACHE.delete(key);
  READING_STATE_CACHE.set(key, snapshot);
  while (READING_STATE_CACHE.size > MAX_READING_CACHE_ENTRIES) {
    const oldest = READING_STATE_CACHE.keys().next().value;
    READING_STATE_CACHE.delete(oldest);
  }
}

export function clearReadingStateCache() {
  READING_STATE_CACHE.clear();
}

export function resolvePaneAgentKind(pane, allAgents = [], allTerms = []) {
  if (!pane) return "";
  const termAddr = pane.terminal || "";
  const agentObj = termAddr ? allAgents.find((a) => a.address === termAddr) : null;
  const termObj = termAddr
    ? allTerms.find((x) => x.address === termAddr && x.state !== "finished")
    : null;
  return normalizeAgentKind(
    pane?.app ?? agentObj?.app ?? termObj?.agent,
    pane?.program?.key ?? agentObj?.program?.key ?? termObj?.program?.key
  );
}

export function selectTargetTerminal({
  isOverlay = false,
  ownPaneId = "",
  lockedTabId = "",
  seedTabId = "",
  focusedInfo = null,
  allPanes = [],
  allSpaces = [],
  allAgents = [],
  allTerms = [],
  prevAnchoredTerminal = "",
  seedTerminal = "",
} = {}) {
  const panesList = Array.isArray(allPanes) ? allPanes : [];
  const spacesList = Array.isArray(allSpaces) ? allSpaces : [];
  const agentsList = Array.isArray(allAgents) ? allAgents : [];
  const termsList = Array.isArray(allTerms) ? allTerms : [];

  const activeSpace = spacesList.find((s) => s.active) ?? spacesList[0] ?? null;
  const activeTab = activeSpace?.tabs?.find((tb) => tb.active) ?? activeSpace?.tabs?.[0] ?? null;

  if (!isOverlay) {
    const ownPane = ownPaneId ? (panesList.find((p) => p.pane === ownPaneId) ?? null) : null;
    const focusedFolioModTab =
      panesList.find((p) => p.mod === "folio" && p.focused && p.tab)?.tab || "";
    const singleFolioModTab = (() => {
      const fp = panesList.filter((p) => p.mod === "folio" && p.tab);
      const uniq = new Set(fp.map((p) => p.tab));
      return uniq.size === 1 ? fp[0].tab : "";
    })();

    const hostTabId =
      ownPane?.tab ||
      lockedTabId ||
      seedTabId ||
      focusedFolioModTab ||
      focusedInfo?.tab ||
      activeTab?.id ||
      singleFolioModTab ||
      "";
    const isHostTabActive = !hostTabId || !activeTab?.id || hostTabId === activeTab.id;
    const tabPanes = hostTabId
      ? panesList.filter((p) => p.tab === hostTabId && p.terminal)
      : panesList.filter((p) => p.terminal);

    const focusedInTab = focusedInfo?.terminal
      ? (tabPanes.find((p) => p.terminal === focusedInfo.terminal) ?? null)
      : null;

    if (focusedInTab && resolvePaneAgentKind(focusedInTab, agentsList, termsList)) {
      return {
        targetPane: focusedInTab,
        anchoredTerminal: focusedInTab.terminal,
        hostTabId,
        isHostTabActive,
      };
    }

    const anchorAddr = prevAnchoredTerminal || seedTerminal || "";
    const anchoredPane = anchorAddr
      ? (tabPanes.find((p) => p.terminal === anchorAddr) ?? null)
      : null;
    if (anchoredPane && resolvePaneAgentKind(anchoredPane, agentsList, termsList)) {
      return {
        targetPane: anchoredPane,
        anchoredTerminal: anchoredPane.terminal,
        hostTabId,
        isHostTabActive,
      };
    }

    const firstAgentPane =
      tabPanes.find((p) => Boolean(resolvePaneAgentKind(p, agentsList, termsList))) ?? null;
    if (firstAgentPane) {
      return {
        targetPane: firstAgentPane,
        anchoredTerminal: firstAgentPane.terminal,
        hostTabId,
        isHostTabActive,
      };
    }

    return {
      targetPane: focusedInTab ?? tabPanes[0] ?? null,
      anchoredTerminal: "",
      hostTabId,
      isHostTabActive,
    };
  }

  let targetPane = null;
  if (focusedInfo?.terminal) {
    targetPane = panesList.find((p) => p.terminal === focusedInfo.terminal) ?? null;
  }
  if (!targetPane && focusedInfo?.tab) {
    const tabPanes = panesList.filter((p) => p.tab === focusedInfo.tab && p.terminal);
    targetPane =
      tabPanes.find((p) => Boolean(resolvePaneAgentKind(p, agentsList, termsList))) ??
      tabPanes.find((p) => p.program?.agent) ??
      tabPanes[0] ??
      null;
  }
  if (!targetPane && activeTab) {
    const tabPanes = panesList.filter((p) => p.tab === activeTab.id && p.terminal);
    targetPane =
      tabPanes.find((p) => Boolean(resolvePaneAgentKind(p, agentsList, termsList))) ??
      tabPanes.find((p) => p.program?.agent) ??
      tabPanes[0] ??
      null;
  }

  const kind = resolvePaneAgentKind(targetPane, agentsList, termsList);
  return {
    targetPane,
    anchoredTerminal: kind && targetPane?.terminal ? targetPane.terminal : prevAnchoredTerminal || "",
    hostTabId: targetPane?.tab || focusedInfo?.tab || activeTab?.id || "",
    isHostTabActive: true,
  };
}

export function normPathKey(raw) {
  if (typeof raw !== "string" || !raw.trim()) return "";
  let s = raw.trim().replace(/\\/g, "/").replace(/\/+$/, "");
  if (/^[a-zA-Z]:/.test(s)) s = s.toLowerCase();
  return s;
}

const CODEX_VALUE_FLAGS = new Set([
  "-c",
  "--config",
  "--enable",
  "--disable",
  "--remote",
  "--remote-auth-token-env",
  "-i",
  "--image",
  "-m",
  "--model",
  "--local-provider",
  "-p",
  "--profile",
  "-s",
  "--sandbox",
  "-C",
  "--cd",
  "--add-dir",
  "-a",
  "--ask-for-approval",
  "--thread-source",
  "--cyber-access-program",
  "--output-schema",
  "--color",
  "-o",
  "--output-last-message",
]);

const CLAUDE_VALUE_FLAGS = new Set([
  "--add-dir",
  "--agent",
  "--agents",
  "--allowedTools",
  "--allowed-tools",
  "--append-system-prompt",
  "--append-system-prompt-file",
  "--autocompact",
  "--betas",
  "--debug-file",
  "--disallowedTools",
  "--disallowed-tools",
  "--effort",
  "--environment",
  "--fallback-model",
  "--file",
  "--input-format",
  "--json-schema",
  "--max-budget-usd",
  "--mcp-config",
  "--model",
  "-n",
  "--name",
  "--output-format",
  "--permission-mode",
  "--permission-prompts",
  "--permission-prompt-tool",
  "--plugin-dir",
  "--plugin-url",
  "--remote-control-session-name-prefix",
  "--setting-sources",
  "--settings",
  "--system-prompt",
  "--system-prompt-file",
  "--system-prompt-snapshot",
  "--tools",
]);

const CLAUDE_OPTIONAL_VALUE_FLAGS = new Set([
  "-d",
  "--debug",
  "-w",
  "--worktree",
  "--cloud",
  "--from-pr",
  "--prompt-suggestions",
  "--remote-control",
  "--teleport",
]);

const CLAUDE_NON_SESSION_SUBCOMMANDS = new Set([
  "accept-program",
  "agents",
  "auth",
  "auto-mode",
  "doctor",
  "gateway",
  "import",
  "install",
  "kill",
  "logs",
  "mcp",
  "plugin",
  "plugins",
  "purge",
  "respawn",
  "rm",
  "setup-token",
  "stop",
  "ultrareview",
  "update",
  "upgrade",
]);

const AGY_SESSION_FLAGS = new Set([
  "-r",
  "--resume",
  "-resume",
  "--conversation",
  "-conversation",
  "--conversation-id",
  "-conversation-id",
]);

const AGY_VALUE_FLAGS = new Set([
  "--add-dir",
  "-add-dir",
  "--agent",
  "-agent",
  "--effort",
  "-effort",
  "--hub-port",
  "-hub-port",
  "-i",
  "--prompt-interactive",
  "-prompt-interactive",
  "--input-format",
  "-input-format",
  "--json-schema",
  "-json-schema",
  "--log-file",
  "-log-file",
  "--mode",
  "-mode",
  "--model",
  "-model",
  "--output-format",
  "-output-format",
  "-p",
  "--print",
  "-print",
  "--prompt",
  "-prompt",
  "--print-timeout",
  "-print-timeout",
  "--project",
  "-project",
  "--settings",
  "-settings",
]);

const AGY_NON_SESSION_SUBCOMMANDS = new Set([
  "acp",
  "agent",
  "agents",
  "changelog",
  "conversations",
  "help",
  "install",
  "login",
  "logout",
  "mcp",
  "mic-serve",
  "models",
  "plugin",
  "plugins",
  "remote-control",
  "update",
  "usage",
]);

const OMP_VALUE_FLAGS = new Set([
  "--model",
  "--smol",
  "--slow",
  "--preset",
  "--prewalk-into",
  "--plan-yolo-into",
  "--provider",
  "--api-key",
  "--system-prompt",
  "--system-prompt-template",
  "--append-system-prompt",
  "--agent-name",
  "--provider-session-id",
  "--prompt-cache-key",
  "--profile",
  "--alias",
  "--cwd",
  "--mode",
  "--config",
  "--add-dir",
  "--session-dir",
  "--models",
  "--tools",
  "--thinking",
  "--service-tier",
  "--hook",
  "-e",
  "--extension",
  "--trusted-extension",
  "--skills",
  "--skill",
  "--only-mcp",
  "--export",
  "--spinner-interval",
  "--max-fps",
  "--motion",
  "--prepaint",
  "--max-time",
  "--output-schema",
  "--output-schema-mode",
  "--warn-cost",
  "--max-cost",
  "--approval-mode",
  "--plugin-dir",
  "-n",
  "--name",
]);

const PI_VALUE_FLAGS = new Set([
  "--provider",
  "--model",
  "--api-key",
  "--system-prompt",
  "--append-system-prompt",
  "-n",
  "--name",
  "--session-dir",
  "--models",
  "-t",
  "--tools",
  "-xt",
  "--exclude-tools",
  "--thinking",
  "--export",
  "-e",
  "--extension",
  "--skill",
  "--prompt-template",
  "--theme",
]);

const PI_OPTIONAL_VALUE_FLAGS = new Set(["--use-theme", "--tui-mode", "--list-models"]);

function parseCodexSessionArgs(agentArgs, cleanToken) {
  let state = "top";
  let sawLast = false;
  let resumePositionalCount = 0;
  let firstResumePositional = "";
  let afterDoubleDash = false;

  for (let i = 0; i < agentArgs.length; i++) {
    const a = String(agentArgs[i] ?? "").trim();
    if (!a) continue;

    if (!afterDoubleDash && a === "--") {
      if (state !== "resume") return "";
      afterDoubleDash = true;
      continue;
    }

    if (!afterDoubleDash) {
      if (a === "--last" || a === "--last=true") {
        if (state === "resume") sawLast = true;
        continue;
      }
      if (a.startsWith("-")) {
        if (!a.includes("=") && CODEX_VALUE_FLAGS.has(a)) {
          i += 1;
        }
        continue;
      }
    }

    if (state === "top") {
      if (a === "resume") {
        state = "resume";
        continue;
      }
      if (a === "exec" || a === "e") {
        state = "exec";
        continue;
      }
      return "";
    }
    if (state === "exec") {
      if (a === "resume") {
        state = "resume";
        continue;
      }
      return "";
    }
    if (state === "resume") {
      resumePositionalCount += 1;
      if (resumePositionalCount === 1) {
        firstResumePositional = a;
      }
    }
  }

  if (state !== "resume" || sawLast || !firstResumePositional) return "";
  return cleanToken(firstResumePositional, false);
}

function parseAgentSessionArgs(kind, agentArgs, cleanToken) {
  if (kind === "codex") {
    return parseCodexSessionArgs(agentArgs, cleanToken);
  }

  if (kind === "claude") {
    let explicitSessionId = "";
    let resumeId = "";
    let forked = false;
    let seenPositional = false;
    for (let i = 0; i < agentArgs.length; i++) {
      const a = String(agentArgs[i] ?? "").trim();
      if (!a) continue;
      if (a === "--") break;
      if (a === "--fork-session") {
        forked = true;
        continue;
      }
      if (a === "-c" || a === "--continue") {
        resumeId = "";
        continue;
      }
      const eq = a.indexOf("=");
      if (eq > 0) {
        const f = a.slice(0, eq);
        const val = a.slice(eq + 1);
        if (f === "--session-id") {
          explicitSessionId = cleanToken(val, false);
        } else if (f === "--resume" || f === "-r") {
          resumeId = cleanToken(val, false);
        }
        continue;
      }
      if (a === "--session-id") {
        const nextTok = i + 1 < agentArgs.length ? String(agentArgs[i + 1] ?? "").trim() : "";
        if (nextTok && !nextTok.startsWith("-")) {
          i += 1;
          explicitSessionId = cleanToken(nextTok, false);
        }
        continue;
      }
      if (a === "--resume" || a === "-r") {
        const nextTok = i + 1 < agentArgs.length ? String(agentArgs[i + 1] ?? "").trim() : "";
        if (nextTok && !nextTok.startsWith("-")) {
          i += 1;
          resumeId = cleanToken(nextTok, false);
        } else {
          resumeId = "";
        }
        continue;
      }
      if (a.startsWith("-")) {
        if (CLAUDE_VALUE_FLAGS.has(a)) {
          i += 1;
        } else if (CLAUDE_OPTIONAL_VALUE_FLAGS.has(a)) {
          const nextTok = i + 1 < agentArgs.length ? String(agentArgs[i + 1] ?? "").trim() : "";
          if (nextTok && !nextTok.startsWith("-")) i += 1;
        }
        continue;
      }
      if (!seenPositional) {
        seenPositional = true;
        if (CLAUDE_NON_SESSION_SUBCOMMANDS.has(a)) {
          return "";
        }
      }
    }
    if (explicitSessionId) return explicitSessionId;
    if (forked) return "";
    return resumeId;
  }

  if (kind === "agy") {
    let convId = "";
    let seenPositional = false;
    for (let i = 0; i < agentArgs.length; i++) {
      const a = String(agentArgs[i] ?? "").trim();
      if (!a) continue;
      if (a === "--") break;
      if (a === "-c" || a === "--continue" || a === "-continue") {
        convId = "";
        continue;
      }
      const eq = a.indexOf("=");
      if (eq > 0) {
        const f = a.slice(0, eq);
        if (AGY_SESSION_FLAGS.has(f)) {
          convId = cleanToken(a.slice(eq + 1), false);
        }
        continue;
      }
      if (AGY_SESSION_FLAGS.has(a)) {
        if (i + 1 < agentArgs.length) {
          convId = cleanToken(agentArgs[++i], false);
        } else {
          convId = "";
        }
        continue;
      }
      if (a.startsWith("-")) {
        if (AGY_VALUE_FLAGS.has(a)) i += 1;
        continue;
      }
      if (!seenPositional) {
        seenPositional = true;
        if (AGY_NON_SESSION_SUBCOMMANDS.has(a)) return "";
      }
    }
    return convId;
  }

  if (kind === "omp") {
    let explicitSessionId = "";
    let sessionHint = "";
    let noSession = false;
    let hasFork = false;
    let hasGoal = false;
    for (let i = 0; i < agentArgs.length; i++) {
      const a = String(agentArgs[i] ?? "").trim();
      if (!a) continue;
      if (a === "--") break;
      if (a === "--no-session") {
        noSession = true;
        continue;
      }
      if (a === "-c" || a === "--continue") {
        sessionHint = "";
        continue;
      }
      const eq = a.indexOf("=");
      if (eq > 0) {
        const f = a.slice(0, eq);
        const val = a.slice(eq + 1);
        if (f === "--session-id") {
          explicitSessionId = cleanToken(val, false);
        } else if (f === "--resume" || f === "-r" || f === "--session") {
          sessionHint = val.trim() ? cleanToken(val, true) : "";
        } else if (f === "--restore") {
          if (val.trim()) sessionHint = cleanToken(val, true);
        } else if (f === "--fork") {
          hasFork = true;
        } else if (f === "--goal") {
          hasGoal = true;
        }
        continue;
      }
      if (a === "--session-id") {
        const nextTok = i + 1 < agentArgs.length ? String(agentArgs[i + 1] ?? "").trim() : "";
        if (nextTok && !nextTok.startsWith("-")) {
          i += 1;
          explicitSessionId = cleanToken(nextTok, false);
        }
        continue;
      }
      if (a === "--restore") {
        const nextTok = i + 1 < agentArgs.length ? String(agentArgs[i + 1] ?? "").trim() : "";
        if (nextTok && !nextTok.startsWith("-")) {
          i += 1;
          sessionHint = cleanToken(nextTok, true);
        }
        continue;
      }
      if (a === "--resume" || a === "-r" || a === "--session") {
        const nextTok = i + 1 < agentArgs.length ? String(agentArgs[i + 1] ?? "").trim() : "";
        if (nextTok && !nextTok.startsWith("-")) {
          i += 1;
          sessionHint = cleanToken(nextTok, true);
        } else {
          sessionHint = "";
        }
        continue;
      }
      if (a === "--fork") {
        hasFork = true;
        if (i + 1 < agentArgs.length) i += 1;
        continue;
      }
      if (a === "--goal") {
        hasGoal = true;
        if (i + 1 < agentArgs.length) i += 1;
        continue;
      }
      if (a === "--plan") {
        const nextTok = i + 1 < agentArgs.length ? String(agentArgs[i + 1] ?? "").trim() : "";
        if (nextTok && !nextTok.startsWith("-")) i += 1;
        continue;
      }
      if (a.startsWith("-") && OMP_VALUE_FLAGS.has(a)) {
        i += 1;
      }
    }
    if (noSession || hasGoal) return "";
    if (explicitSessionId) return explicitSessionId;
    if (hasFork) return "";
    return sessionHint;
  }

  if (kind === "pi") {
    let sessionId = "";
    let sessionFile = "";
    let noSession = false;
    let hasFork = false;
    for (let i = 0; i < agentArgs.length; i++) {
      const a = String(agentArgs[i] ?? "").trim();
      if (!a) continue;
      if (a === "--") break;
      if (a === "--no-session") {
        noSession = true;
        continue;
      }
      const eq = a.indexOf("=");
      if (eq > 0) {
        const f = a.slice(0, eq);
        if (f === "--session-id") {
          sessionId = cleanToken(a.slice(eq + 1), false);
        } else if (f === "--session" || f === "--resume") {
          sessionFile = cleanToken(a.slice(eq + 1), true);
        } else if (f === "--fork") {
          hasFork = true;
        }
        continue;
      }
      if (a === "--session-id") {
        const nextTok = i + 1 < agentArgs.length ? String(agentArgs[i + 1] ?? "").trim() : "";
        if (nextTok && !nextTok.startsWith("-")) {
          i += 1;
          sessionId = cleanToken(nextTok, false);
        }
        continue;
      }
      if (a === "--session") {
        const nextTok = i + 1 < agentArgs.length ? String(agentArgs[i + 1] ?? "").trim() : "";
        if (nextTok && !nextTok.startsWith("-")) {
          i += 1;
          sessionFile = cleanToken(nextTok, true);
        }
        continue;
      }
      if (a === "--fork") {
        hasFork = true;
        if (i + 1 < agentArgs.length) i += 1;
        continue;
      }
      if (a === "--print" || a === "-p") {
        const nextTok = i + 1 < agentArgs.length ? String(agentArgs[i + 1] ?? "").trim() : "";
        if (nextTok && !nextTok.startsWith("@") && (!nextTok.startsWith("-") || nextTok.startsWith("---"))) {
          i += 1;
        }
        continue;
      }
      if (a.startsWith("-")) {
        if (PI_VALUE_FLAGS.has(a)) {
          i += 1;
        } else if (PI_OPTIONAL_VALUE_FLAGS.has(a)) {
          const nextTok = i + 1 < agentArgs.length ? String(agentArgs[i + 1] ?? "").trim() : "";
          if (nextTok && !nextTok.startsWith("-")) i += 1;
        }
      }
    }
    if (noSession) return "";
    if (sessionId) return sessionId;
    if (hasFork) return "";
    return sessionFile;
  }

  return "";
}

export function extractArgvSessionHint(argv, fgName = "") {
  if (!Array.isArray(argv) || argv.length === 0) return "";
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

  const { kind, agentArgs } = resolveAgentInvocation(fgName, argv);
  if (kind) {
    return parseAgentSessionArgs(kind, agentArgs, cleanToken);
  }

  // Fallback only for synthetic flag-only / generic test invocations (never for failed runtime or explicit-path checks)
  const nameStem = stripBinStem(fgName, false);
  const arg0Raw = String(argv[0] ?? "").trim();
  const arg0Stem = stripBinStem(arg0Raw, false);
  const hasExplicitPath =
    arg0Raw.includes("/") || arg0Raw.includes("\\") || /^file:\/\//i.test(arg0Raw) || /^npm:/i.test(arg0Raw);
  if (
    (typeof fgName === "string" && fgName.trim()) ||
    hasExplicitPath ||
    JS_RUNTIME_NAMES.has(nameStem) ||
    JS_RUNTIME_NAMES.has(arg0Stem)
  ) {
    return "";
  }

  const genericFlags = new Set([
    "--resume",
    "-r",
    "--session",
    "--session-id",
    "--conversation",
    "--conversation-id",
    "--restore",
  ]);
  const genericValueFlags = new Set(["-m", "--model", "-p", "--profile", "-c", "--config", "-C", "--cd", "-n", "--name"]);
  const tail = arg0Raw.startsWith("-") ? argv : argv.slice(1);
  let genericHit = "";
  for (let i = 0; i < tail.length; i++) {
    const a = String(tail[i] ?? "").trim();
    if (!a) continue;
    if (a === "--") break;
    const eq = a.indexOf("=");
    if (eq > 0) {
      const f = a.slice(0, eq);
      if (genericFlags.has(f)) {
        genericHit = cleanToken(a.slice(eq + 1), f === "--restore" || f === "--session");
      }
      continue;
    }
    if (genericFlags.has(a)) {
      const nextTok = i + 1 < tail.length ? String(tail[i + 1] ?? "").trim() : "";
      if (nextTok && !nextTok.startsWith("-")) {
        i += 1;
        genericHit = cleanToken(nextTok, a === "--restore" || a === "--session");
      } else if (a !== "--restore") {
        genericHit = "";
      }
      continue;
    }
    if (a.startsWith("-") && genericValueFlags.has(a)) {
      i += 1;
    }
  }
  return genericHit;
}

const I18N = {
  en: {
    title: "Folio",
    detecting: "Detecting…",
    syncing: "Syncing…",
    localWin: "This computer",
    full: "Full",
    codes: (n) => `Code (${n})`,
    copyMd: "Copy MD",
    copiedMd: "✓ Copied",
    split: "◫ Split",
    termFallbackBtn: "Read & clean terminal screen",
    backToSession: "← Back to session",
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
    termClean: "screen",
    noTerm: "No active terminal found.",
    offline: (m) => `Machine "${m}" is currently unreachable. Reconnect and refresh.`,
    notAgent: "The focused pane is not a supported coding agent (agy, claude, codex, pi, omp).",
    noCwdMatch: (a) => `No ${a.toUpperCase()} transcript matched this pane's exact working folder.`,
    ambiguousTitle: (a) => `Cannot verify ${a.toUpperCase()} session ID automatically. Pick the session for this terminal:`,
    cancelPick: "Cancel",
    sessionBoundEmpty: (shortId) => `Bound to session #${shortId} — no assistant replies recorded in this session yet.`,
    readErr: (msg) => `Read error: ${msg}`,
    noCodeInTurn: "No fenced code blocks in this reply (use ◀ to check earlier replies).",
    truncatedNotice: "\n\n*(Note: Very long output was truncated at 80,000 chars to keep rendering fast.)*",
    cardTruncBanner: (shown, total) => `⚠ Preview capped at ${shown} of ${total} lines (4,000 chars/line max) to keep UI responsive.`,
    cardFoldedBanner: (total) => `⚠ Page preview reached the 800-line limit; this ${total}-line block is folded to keep UI responsive.`,
    rawTruncBanner: "⚠ Input exceeded 80,000 characters and was truncated to keep UI responsive.",
    empty: "Nothing to show yet.",
    hint: "Click Copy or press 1-9 for code · [ / ] switches turns · r refreshes",
    langBtn: "中文",
    verChecking: "Checking…",
    verLatest: (v) => `✓ Latest v${v}`,
    verUpdate: (v) => `⬆ v${v} available (click to copy update)`,
    verCopied: "✓ Copied update prompt for Agent",
    verErr: "Update check failed",
    mmdPreview: "Preview",
    mmdCode: "Code",
    mmdExpand: "↗ Expand",
    mmdUnsupported: "Diagram preview unavailable for this Mermaid syntax — showing source",
    mmdFloatWin: "📌 Float window",
    mmdLargeWin: "⛶ Large dialog",
    mmdCenter: "Center",
    mmdViewerTitle: "Folio · Mermaid",
    mmdViewerHint: "Drag canvas or scroll to pan · Ctrl + wheel or − / + to zoom · 0 resets · Esc closes",
    statusWorking: "Generating…",
    statusWorkingTip: "Agent is generating a reply in the terminal; updates automatically when saved",
    statusBlocked: "Awaiting input",
    statusBlockedTip: "Agent is waiting for confirmation or input in the terminal",
    newReplyTag: "New ↑",
    prevTurnTip: "Older reply ([)",
    nextTurnTip: "Newer reply (])",
    jumpLatestTip: "Jump to latest reply",
    mathCopy: "Copy TeX",
    mathCopied: "✓ TeX",
    mathSource: "TeX",
    mathPreview: "Preview",
  },
  zh: {
    title: "Folio",
    detecting: "检测中…",
    syncing: "同步中…",
    localWin: "本机",
    full: "全文",
    codes: (n) => `仅代码 (${n})`,
    copyMd: "复制全文",
    copiedMd: "✓ 已复制",
    split: "◫ 分屏",
    termFallbackBtn: "读取当前终端屏幕（清洗边框）",
    backToSession: "← 返回会话阅读",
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
    termClean: "屏幕清洗",
    noTerm: "未找到活动终端",
    offline: (m) => `远端机器 "${m}" 当前未连接或不可达，请重连后刷新。`,
    notAgent: "当前焦点终端不是受支持的 Agent 会话（agy / claude / codex / pi / omp），已禁止跨会话读取。",
    noCwdMatch: (a) => `未找到与当前工作目录精确匹配的 ${a.toUpperCase()} 会话记录（绝不跨目录回退读取）。`,
    ambiguousTitle: (a) => `未能通过进程凭据自动确认当前终端的 ${a.toUpperCase()} 会话 ID，请点击选择要绑定的会话：`,
    cancelPick: "取消切换",
    sessionBoundEmpty: (shortId) => `已精确绑定会话 #${shortId}，该会话目前尚无 AI 回复内容。`,
    readErr: (msg) => `读取失败: ${msg}`,
    noCodeInTurn: "当前这条回复里没有代码块（可点 ◀ 查看上一条回复）。",
    truncatedNotice: "\n\n*(注：单条超长内容已按 80,000 字符截断以保证流畅渲染)*",
    cardTruncBanner: (shown, total) => `⚠ 为防大文本卡顿，当前仅渲染前 ${shown} / 共 ${total} 行（单行上限 4,000 字符）。`,
    cardFoldedBanner: (total) => `⚠ 整页代码预览已达 800 行上限，当前卡片（共 ${total} 行）已折叠以防界面卡顿。`,
    rawTruncBanner: "⚠ 输入内容超过 80,000 字符上限，已自动截断以防界面卡顿。",
    empty: "暂无内容。",
    hint: "点击「复制代码」或按 1-9 秒拷 · [ / ] 切换历史回复 · r 刷新",
    langBtn: "EN",
    verChecking: "检查中…",
    verLatest: (v) => `✓ 已是最新 v${v}`,
    verUpdate: (v) => `⬆ 发现 v${v}（点击复制更新指令）`,
    verCopied: "✓ 已复制 Agent 更新指令",
    verErr: "检查更新失败",
    mmdPreview: "预览",
    mmdCode: "源码",
    mmdExpand: "↗ 放大",
    mmdUnsupported: "暂不支持该类 Mermaid 语法的图形预览，已显示源码",
    mmdFloatWin: "📌 悬浮独立窗",
    mmdLargeWin: "⛶ 大屏弹窗",
    mmdCenter: "居中",
    mmdViewerTitle: "Folio · 流程图预览",
    mmdViewerHint: "按住左键拖动画布或滚轮平移 · Ctrl + 滚轮或 − / + 缩放 · 0 重置 · Esc 关闭",
    statusWorking: "生成中…",
    statusWorkingTip: "左侧终端正在生成新回复，落盘后自动同步",
    statusBlocked: "等待确认",
    statusBlockedTip: "左侧终端正在等待确认权限或输入",
    newReplyTag: "新回复 ↑",
    prevTurnTip: "上一条回复 ([)",
    nextTurnTip: "下一条回复 (])",
    jumpLatestTip: "回到最新一条回复",
    mathCopy: "复制 TeX",
    mathCopied: "✓ 已复制",
    mathSource: "源码",
    mathPreview: "公式",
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

export function compactPy(src) {
  const out = [];
  for (const raw of String(src || "").split("\n")) {
    const trimmed = raw.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const spaces = raw.match(/^ */)[0].length;
    out.push(" ".repeat(Math.floor(spaces / 4)) + trimmed);
  }
  return out.join("\n");
}

export function compactJs(src) {
  const out = [];
  for (const raw of String(src || "").split("\n")) {
    const trimmed = raw.trim();
    if (!trimmed || trimmed.startsWith("//")) continue;
    out.push(trimmed);
  }
  return out.join("\n");
}

// Strict session-ID & workspace-bound Python extractor (modularized per agent kind to stay well under Windows's 32,767-char CreateProcessW limit):
// Args after `--`: <kind> <cwd> <fg_pid> <argv_hint> <pinned_uid> <pinned_proc_inst>
const PY_HEAD = `
import sys, os, re, glob, json, stat, hashlib, sqlite3, datetime, subprocess
from urllib.parse import unquote, urlparse

argv = sys.argv[2:] if (len(sys.argv) > 1 and sys.argv[1] == '--') else sys.argv[1:]
kind = (argv[0] if len(argv) > 0 else '').strip()
cwd = (argv[1] if len(argv) > 1 else '').strip()
fg_pid = int(argv[2]) if (len(argv) > 2 and argv[2].isdigit()) else 0
argv_hint = (argv[3] if len(argv) > 3 else '').strip()
pinned_uid = (argv[4] if len(argv) > 4 else '').strip()
pinned_proc_inst = (argv[5] if len(argv) > 5 else '').strip()

ALLOWED = {'agy', 'claude', 'codex', 'pi', 'omp'}
UUID_RE = re.compile(r'^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$')
SAFE_ID_RE = re.compile(r'^(?!\\.\\.?$)(?!.*\\.\\.)[A-Za-z0-9._-]{1,128}$')
UID_RE = re.compile(r'^[0-9a-f]{24}$')

if kind not in ALLOWED or not cwd:
    print(json.dumps({'ok': False, 'reason': 'invalid', 'turns': [], 'candidates': [], 'procInst': ''}))
    sys.exit(0)

is_win = (os.name == 'nt')

def get_proc_inst(pid):
    if pid <= 0:
        return ''
    if is_win:
        try:
            import ctypes, ctypes.wintypes as wt
            h = ctypes.windll.kernel32.OpenProcess(0x1000, False, pid)
            if not h:
                return ''
            try:
                ct, et, kt, ut = wt.FILETIME(), wt.FILETIME(), wt.FILETIME(), wt.FILETIME()
                if ctypes.windll.kernel32.GetProcessTimes(h, ctypes.byref(ct), ctypes.byref(et), ctypes.byref(kt), ctypes.byref(ut)):
                    ft = (int(ct.dwHighDateTime) << 32) | int(ct.dwLowDateTime)
                    if ft > 0:
                        return f'win:{pid}:{ft}'
            finally:
                ctypes.windll.kernel32.CloseHandle(h)
        except Exception:
            return ''
        return ''
    stat_file = f'/proc/{pid}/stat'
    if os.path.isfile(stat_file):
        try:
            boot_id = ''
            if os.path.isfile('/proc/sys/kernel/random/boot_id'):
                with open('/proc/sys/kernel/random/boot_id', 'r', encoding='utf-8', errors='ignore') as bfp:
                    boot_id = bfp.read().strip()
            with open(stat_file, 'r', encoding='utf-8', errors='ignore') as sfp:
                sraw = sfp.read()
            rp = sraw.rfind(')')
            if rp > 0:
                fields = sraw[rp + 2:].split()
                if len(fields) > 19 and fields[19].isdigit():
                    return f'linux:{boot_id}:{pid}:{fields[19]}'
        except Exception:
            return ''
    try:
        out = subprocess.check_output(['ps', '-p', str(pid), '-o', 'lstart='], text=True, timeout=2).strip()
        if out:
            return f'posix:{pid}:' + re.sub(r'\\s+', '_', out)
    except Exception:
        pass
    return ''

def norm_path(p):
    if not p or not isinstance(p, str):
        return ''
    s = p.strip()
    if s.startswith('file://'):
        u = urlparse(s)
        s = unquote(u.path or '')
        if len(s) >= 3 and s[0] == '/' and s[2] == ':':
            s = s[1:]
    s = s.replace('\\\\', '/').rstrip('/')
    if is_win or (len(s) >= 2 and s[1] == ':'):
        s = s.lower()
    return s

target_cwd = norm_path(cwd)
if not target_cwd:
    print(json.dumps({'ok': False, 'reason': 'invalid', 'turns': [], 'candidates': [], 'procInst': ''}))
    sys.exit(0)

def is_reparse_or_link(p):
    try:
        if os.path.islink(p):
            return True
        isj = getattr(os.path, 'isjunction', None)
        if callable(isj) and isj(p):
            return True
        lst = os.lstat(p)
        if stat.S_ISLNK(lst.st_mode):
            return True
        if int(getattr(lst, 'st_file_attributes', 0) or 0) & 0x400:
            return True
        return False
    except Exception:
        return True

def safe_subpath(root, rel_path, want_dir=False):
    try:
        if not os.path.isdir(root):
            return None
        real_root = os.path.realpath(root)
        raw_rel = rel_path.replace('\\\\', '/').strip('/')
        if not raw_rel:
            return None
        parts = [seg for seg in raw_rel.split('/') if seg]
        if not parts or any(seg in ('.', '..') or ':' in seg for seg in parts):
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
        return (real_cand if os.path.isdir(real_cand) else None) if want_dir else (real_cand if os.path.isfile(real_cand) else None)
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
        return safe_subpath(real_root, os.path.relpath(abs_cand, real_root), want_dir=False)
    except Exception:
        return None

def decode_text(raw, trim_start=False, trim_end=False, utf16_hint=''):
    if not isinstance(raw, (bytes, bytearray)):
        return str(raw)
    data = bytes(raw)
    if not data:
        return ''
    if utf16_hint == 'utf-16-le' or (not trim_start and data.startswith(b'\\xff\\xfe')):
        payload = data[2:] if (not trim_start and data.startswith(b'\\xff\\xfe')) else data
        if len(payload) % 2 == 1:
            payload = payload[:-1]
        return payload.decode('utf-16-le', errors='replace').lstrip('\\ufeff')
    if utf16_hint == 'utf-16-be' or (not trim_start and data.startswith(b'\\xfe\\xff')):
        payload = data[2:] if (not trim_start and data.startswith(b'\\xfe\\xff')) else data
        if len(payload) % 2 == 1:
            payload = payload[:-1]
        return payload.decode('utf-16-be', errors='replace').lstrip('\\ufeff')
    if not trim_start and data.startswith(b'\\xef\\xbb\\xbf'):
        data = data[3:]
    sample = data[:4096]
    if len(sample) >= 16:
        nul_even = sample[0::2].count(0)
        nul_odd = sample[1::2].count(0)
        if nul_odd > len(sample) // 8 and nul_even == 0:
            return (data[:-1] if len(data) % 2 == 1 else data).decode('utf-16-le', errors='replace').lstrip('\\ufeff')
        if nul_even > len(sample) // 8 and nul_odd == 0:
            return (data[:-1] if len(data) % 2 == 1 else data).decode('utf-16-be', errors='replace').lstrip('\\ufeff')
    s = 0
    e = len(data)
    if trim_start:
        lim = min(3, e)
        while s < lim and (data[s] & 0xC0) == 0x80:
            s += 1
    if trim_end and e > s:
        pos = e - 1
        floor = max(s, e - 4)
        while pos >= floor and (data[pos] & 0xC0) == 0x80:
            pos -= 1
        if pos >= floor:
            lead = data[pos]
            avail = e - pos
            need = 1 if lead < 0x80 else (2 if 0xC2 <= lead <= 0xDF else (3 if 0xE0 <= lead <= 0xEF else (4 if 0xF0 <= lead <= 0xF4 else 99)))
            if need <= 4 and avail < need:
                e = pos
    try:
        return data[s:e].decode('utf-8').lstrip('\\ufeff')
    except UnicodeDecodeError:
        pass
    try:
        return data.decode('gb18030', errors='replace').lstrip('\\ufeff')
    except Exception:
        return data[s:e].decode('utf-8', errors='replace').lstrip('\\ufeff')

def read_bounded_json(path, max_bytes=16384):
    try:
        if is_reparse_or_link(path):
            return None
        lst = os.lstat(path)
        if not stat.S_ISREG(lst.st_mode) or lst.st_size <= 0 or lst.st_size > max_bytes:
            return None
        with open(path, 'rb') as fp:
            raw = fp.read(max_bytes + 1)
        if len(raw) == 0 or len(raw) > max_bytes:
            return None
        return json.loads(decode_text(raw, False, False))
    except Exception:
        return None

def head_lines(path, count=25, max_bytes=65536, max_line=524288):
    try:
        with open(path, 'rb') as fp:
            raw = fp.read(max_bytes + 1)
        if not raw:
            return []
        chunk = raw[:max_bytes]
        trunc = len(raw) > max_bytes
        lines = decode_text(chunk, False, trunc).splitlines()
        if trunc and not chunk.endswith((b'\\n', b'\\r')):
            lines = lines[:-1]
        return [l for l in lines[:count] if l and len(l) <= max_line]
    except Exception:
        return []

def tail_lines(path, max_bytes=1500000, max_line=524288):
    try:
        sz = os.path.getsize(path)
        start = max(0, sz - max_bytes)
        utf16_hint = ''
        with open(path, 'rb') as fp:
            if start > 0:
                bom = fp.read(2)
                if bom == b'\\xff\\xfe':
                    utf16_hint = 'utf-16-le'
                elif bom == b'\\xfe\\xff':
                    utf16_hint = 'utf-16-be'
                if utf16_hint and (start % 2 == 1):
                    start += 1
                fp.seek(start)
            raw = fp.read(sz - start)
        lines = decode_text(raw, start > 0, False, utf16_hint).splitlines()
        if start > 0 and lines:
            lines = lines[1:]
        return [l for l in lines if l and len(l) <= max_line]
    except Exception:
        return []

def make_turn(time_str, raw_text, limit=80000):
    s = raw_text.strip()
    if len(s) > limit:
        return {'time': time_str, 'text': s[:limit], 'rawTruncated': True}
    return {'time': time_str, 'text': s, 'rawTruncated': False}

def make_uid(key_path):
    return hashlib.sha256(os.path.normcase(key_path).encode('utf-8', errors='ignore')).hexdigest()[:24]

def fmt_mtime(ms):
    try:
        return datetime.datetime.fromtimestamp(ms / 1000.0).strftime('%m-%d %H:%M')
    except Exception:
        return ''

home = os.path.expanduser('~')
live_proc_inst = get_proc_inst(fg_pid)
cand_map = {}
deadline = datetime.datetime.now().timestamp() + 3.0
agy_con = None

def add_cand(c):
    if c and c.get('uid'):
        cand_map[c['uid']] = c
`;

const PY_KIND_BLOCKS = {
  agy: `
real_brain = ''
pres_root = os.path.realpath(os.path.join(home, '.gemini', 'antigravity-cli', 'presence'))
conv_root = os.path.realpath(os.path.join(home, '.gemini', 'antigravity-cli', 'conversations'))

def parse_turns(path):
    if not path:
        return []
    turns = []
    for line in tail_lines(path):
        if 'PLANNER_RESPONSE' not in line:
            continue
        try:
            o = json.loads(line)
        except Exception:
            continue
        if o.get('type') == 'PLANNER_RESPONSE':
            c = o.get('content')
            if isinstance(c, str) and c.strip():
                turns.append(make_turn(str(o.get('created_at') or ''), c))
    return turns[-10:]

def inspect_agy_row(cid, rtitle, ws_raw, active_flag):
    if not real_brain or not isinstance(cid, str) or not UUID_RE.match(cid):
        return {'valid': False, 'cwdMatch': False, 'cand': None}
    try:
        uris = json.loads(ws_raw or '[]')
    except Exception:
        uris = []
    cwd_match = (target_cwd in [norm_path(u) for u in uris if u])
    cdir = safe_subpath(real_brain, cid, want_dir=True)
    if not cdir:
        return {'valid': False, 'cwdMatch': False, 'cand': None}
    sg_raw = os.path.join(cdir, '.system_generated')
    lg_raw = os.path.join(sg_raw, 'logs')
    raw_p1 = os.path.join(lg_raw, 'transcript_full.jsonl')
    raw_p2 = os.path.join(lg_raw, 'transcript.jsonl')
    if os.path.lexists(sg_raw) and not safe_subpath(real_brain, f'{cid}/.system_generated', want_dir=True):
        return {'valid': False, 'cwdMatch': False, 'cand': None}
    if os.path.lexists(lg_raw) and not safe_subpath(real_brain, f'{cid}/.system_generated/logs', want_dir=True):
        return {'valid': False, 'cwdMatch': False, 'cand': None}
    f1 = safe_subpath(real_brain, f'{cid}/.system_generated/logs/transcript_full.jsonl', want_dir=False)
    f2 = safe_subpath(real_brain, f'{cid}/.system_generated/logs/transcript.jsonl', want_dir=False)
    if (os.path.lexists(raw_p1) and not f1) or (os.path.lexists(raw_p2) and not f2):
        return {'valid': False, 'cwdMatch': False, 'cand': None}
    real_f = f1 or f2
    if not real_f and not bool(active_flag):
        return {'valid': False, 'cwdMatch': False, 'cand': None}
    mtime_ms = int(os.path.getmtime(real_f or cdir) * 1000)
    lbl = (rtitle or '').strip() or f'Conversation {cid[:8]}'
    return {'valid': True, 'cwdMatch': cwd_match, 'cand': {'uid': make_uid(cdir), 'id': cid, 'stem': cid, 'file': real_f, 'mtimeMs': mtime_ms, 'label': lbl[:80]}}

def lookup_agy_cid(cid):
    if not agy_con or not isinstance(cid, str) or not UUID_RE.match(cid):
        return {'valid': False, 'cwdMatch': False, 'cand': None}
    try:
        row = agy_con.execute('SELECT conversation_id, title, workspace_uris, not_fully_idle FROM conversation_summaries WHERE conversation_id = ? AND nesting_depth = 0', (cid,)).fetchone()
        return inspect_agy_row(row[0], row[1], row[2], row[3]) if row else {'valid': False, 'cwdMatch': False, 'cand': None}
    except Exception:
        return {'valid': False, 'cwdMatch': False, 'cand': None}

db_path = os.path.join(home, '.gemini', 'antigravity-cli', 'conversation_summaries.db')
brain_root = os.path.join(home, '.gemini', 'antigravity-cli', 'brain')
if os.path.isfile(db_path) and os.path.isdir(brain_root):
    real_brain = os.path.realpath(brain_root)
    try:
        agy_con = sqlite3.connect(f'file:{db_path}?mode=ro', uri=True)
        for cid, rtitle, ws_raw, active_flag in agy_con.execute('SELECT conversation_id, title, workspace_uris, not_fully_idle FROM conversation_summaries WHERE nesting_depth = 0 ORDER BY last_modified_time DESC LIMIT 5000').fetchall():
            info = inspect_agy_row(cid, rtitle, ws_raw, active_flag)
            if info['valid'] and info['cwdMatch']:
                add_cand(info['cand'])
    except Exception:
        cand_map.clear()

def probe_token_files(tok, permit_foreign=False):
    if not tok or not UUID_RE.match(tok):
        return False
    info = lookup_agy_cid(tok)
    if info['valid']:
        if info['cwdMatch'] or permit_foreign:
            add_cand(info['cand'])
        else:
            return True
    return False

def inspect_direct_fd(t_real):
    if real_brain and t_real.endswith('.jsonl'):
        rb = os.path.normcase(real_brain)
        tc = os.path.normcase(t_real)
        if tc != rb and os.path.commonpath([rb, tc]) == rb:
            first_seg = os.path.relpath(t_real, real_brain).replace('\\\\', '/').split('/')[0]
            if UUID_RE.match(first_seg):
                return lookup_agy_cid(first_seg)
    return None

def resolve_pid_extra(pid, hits):
    return False

def resolve_fd_lock(t_real, hits):
    base = os.path.basename(t_real)
    dname = os.path.dirname(t_real)
    lock_id = ''
    if dname == pres_root and base.endswith('.lock'):
        lock_id = base[:-5]
    elif dname == conv_root and base.endswith('.db'):
        lock_id = base[:-3]
    if not lock_id or not UUID_RE.match(lock_id):
        return False
    conflict = probe_token_files(lock_id, matches_resumed_tok(lock_id))
    hit, collided = find_unique_cand(lock_id, allow_stem=False)
    if collided or not hit:
        return True
    hits[hit['uid']] = hit
    return conflict
`,
  codex: `
codex_root = os.path.join(home, '.codex', 'sessions')
codex_locks = os.path.realpath(os.path.join(home, '.codex', 'thread-writer-locks'))

def parse_turns(path):
    if not path:
        return []
    turns = []
    for line in tail_lines(path):
        if 'response_item' not in line:
            continue
        try:
            o = json.loads(line)
        except Exception:
            continue
        p = o.get('payload') or {}
        if o.get('type') == 'response_item' and p.get('role') == 'assistant':
            parts = [str(item['text']) for item in (p.get('content') or []) if isinstance(item, dict) and item.get('type') in ('output_text', 'text') and item.get('text')]
            txt = '\\n'.join(parts).strip()
            if txt:
                turns.append(make_turn(str(o.get('timestamp') or ''), txt))
    return turns[-10:]

def inspect_codex_file(f):
    real_f = safe_under_root(f, codex_root)
    if not real_f:
        return {'valid': False, 'cwdMatch': False, 'cand': None}
    try:
        fsize = os.path.getsize(real_f)
    except Exception:
        return {'valid': False, 'cwdMatch': False, 'cand': None}
    stem = os.path.splitext(os.path.basename(real_f))[0]
    for bmax in ((16384, 524288) if fsize > 16384 else (16384,)):
        for line in head_lines(real_f, 10, max_bytes=bmax, max_line=524288):
            try:
                o = json.loads(line)
            except Exception:
                continue
            if o.get('type') == 'session_meta':
                pl = o.get('payload') or {}
                sid = str(pl.get('id') or stem).strip()
                if not SAFE_ID_RE.match(sid):
                    return {'valid': False, 'cwdMatch': False, 'cand': None}
                cwd_match = (norm_path(pl.get('cwd') or '') == target_cwd)
                mtime_ms = int(os.path.getmtime(real_f) * 1000)
                return {'valid': True, 'cwdMatch': cwd_match, 'cand': {'uid': make_uid(real_f), 'id': sid, 'stem': stem, 'file': real_f, 'mtimeMs': mtime_ms, 'label': f'Codex {fmt_mtime(mtime_ms)}'}}
    return {'valid': False, 'cwdMatch': False, 'cand': None}

all_files = sorted(glob.glob(os.path.join(codex_root, '*/*/*/*.jsonl')), key=os.path.getmtime, reverse=True)
for idx, f in enumerate(all_files):
    if idx >= 5000 or (idx % 64 == 0 and datetime.datetime.now().timestamp() > deadline):
        break
    info = inspect_codex_file(f)
    if info['valid'] and info['cwdMatch']:
        add_cand(info['cand'])

def probe_token_files(tok, permit_foreign=False):
    foreign = False
    if not tok or not SAFE_ID_RE.match(tok):
        return False
    for f in all_files:
        base = os.path.splitext(os.path.basename(f))[0]
        if base == tok or tok in base:
            info = inspect_codex_file(f)
            if info['valid'] and (info['cand']['id'] == tok or info['cand']['stem'] == tok):
                if info['cwdMatch'] or permit_foreign:
                    add_cand(info['cand'])
                else:
                    foreign = True
    return foreign

def inspect_direct_fd(t_real):
    if os.path.isdir(codex_root) and t_real.endswith('.jsonl'):
        rc = os.path.normcase(os.path.realpath(codex_root))
        tc = os.path.normcase(t_real)
        if tc != rc and os.path.commonpath([rc, tc]) == rc:
            return inspect_codex_file(t_real)
    return None

def resolve_pid_extra(pid, hits):
    return False

def resolve_fd_lock(t_real, hits):
    base = os.path.basename(t_real)
    if base.endswith('.lock') and os.path.dirname(t_real) == codex_locks:
        lock_id = base[:-5]
        conflict = probe_token_files(lock_id, matches_resumed_tok(lock_id))
        hit, collided = find_unique_cand(lock_id, allow_stem=False)
        if collided or not hit:
            return True
        hits[hit['uid']] = hit
        return conflict
    return False
`,
  claude: `
claude_root = os.path.join(home, '.claude', 'projects')

def parse_turns(path):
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
        if o.get('type') == 'assistant':
            m = o.get('message') or {}
            c = m.get('content')
            parts = [c] if isinstance(c, str) else ([str(item['text']) for item in c if isinstance(item, dict) and item.get('type') == 'text' and item.get('text')] if isinstance(c, list) else [])
            txt = '\\n'.join(parts).strip()
            if txt:
                turns.append(make_turn(str(o.get('timestamp') or ''), txt))
    return turns[-10:]

def inspect_claude_file(f):
    real_f = safe_under_root(f, claude_root)
    if not real_f:
        return {'valid': False, 'cwdMatch': False, 'cand': None}
    try:
        fsize = os.path.getsize(real_f)
    except Exception:
        return {'valid': False, 'cwdMatch': False, 'cand': None}
    stem = os.path.splitext(os.path.basename(real_f))[0]
    seen_cwd = False
    cwd_match = False
    sid = stem
    for bmax in ((32768, 524288) if fsize > 32768 else (32768,)):
        for line in head_lines(real_f, 30, max_bytes=bmax, max_line=524288):
            if '"cwd"' not in line:
                continue
            try:
                o = json.loads(line)
            except Exception:
                continue
            raw_c = o.get('cwd')
            if isinstance(raw_c, str) and raw_c.strip():
                seen_cwd = True
                cwd_match = (norm_path(raw_c) == target_cwd)
                if isinstance(o.get('sessionId'), str) and o['sessionId'].strip():
                    sid = o['sessionId'].strip()
                break
        if seen_cwd:
            break
    if not seen_cwd:
        for line in tail_lines(real_f, 131072):
            if '"cwd"' not in line:
                continue
            try:
                o = json.loads(line)
            except Exception:
                continue
            raw_c = o.get('cwd')
            if isinstance(raw_c, str) and raw_c.strip():
                seen_cwd = True
                cwd_match = (norm_path(raw_c) == target_cwd)
                if isinstance(o.get('sessionId'), str) and o['sessionId'].strip():
                    sid = o['sessionId'].strip()
                break
    if not seen_cwd or not SAFE_ID_RE.match(sid):
        return {'valid': False, 'cwdMatch': False, 'cand': None}
    mtime_ms = int(os.path.getmtime(real_f) * 1000)
    return {'valid': True, 'cwdMatch': cwd_match, 'cand': {'uid': make_uid(real_f), 'id': sid, 'stem': stem, 'file': real_f, 'mtimeMs': mtime_ms, 'label': f'Claude {fmt_mtime(mtime_ms)}'}}

all_files = sorted(glob.glob(os.path.join(claude_root, '*/*.jsonl')), key=os.path.getmtime, reverse=True)
for idx, f in enumerate(all_files):
    if idx >= 5000 or (idx % 64 == 0 and datetime.datetime.now().timestamp() > deadline):
        break
    info = inspect_claude_file(f)
    if info['valid'] and info['cwdMatch']:
        add_cand(info['cand'])

def probe_token_files(tok, permit_foreign=False):
    foreign = False
    if not tok or not SAFE_ID_RE.match(tok):
        return False
    for f in glob.glob(os.path.join(claude_root, '*', f'{tok}.jsonl')):
        info = inspect_claude_file(f)
        if info['valid']:
            if info['cwdMatch'] or permit_foreign:
                add_cand(info['cand'])
            else:
                foreign = True
    return foreign

def inspect_direct_fd(t_real):
    if os.path.isdir(claude_root) and t_real.endswith('.jsonl'):
        rc = os.path.normcase(os.path.realpath(claude_root))
        tc = os.path.normcase(t_real)
        if tc != rc and os.path.commonpath([rc, tc]) == rc:
            return inspect_claude_file(t_real)
    return None

def resolve_pid_extra(pid, hits):
    sess_root = os.path.join(home, '.claude', 'sessions')
    pfile = safe_subpath(sess_root, f'{pid}.json', want_dir=False) if os.path.isdir(sess_root) else None
    if pfile and os.path.basename(pfile) == f'{pid}.json':
        o = read_bounded_json(pfile, 16384)
        if isinstance(o, dict) and int(o.get('pid') or 0) == pid:
            raw_sid = str(o.get('sessionId') or '').strip()
            if raw_sid:
                conflict = probe_token_files(raw_sid, matches_resumed_tok(raw_sid))
                hit, collided = find_unique_cand(raw_sid, allow_stem=False)
                if collided or not hit:
                    return True
                hits[hit['uid']] = hit
                return conflict
    return False

def resolve_fd_lock(t_real, hits):
    return False
`,
  pi: `
sub_dir = '.pi' if kind == 'pi' else '.omp'
pi_root = os.path.join(home, sub_dir, 'agent', 'sessions')

def parse_turns(path):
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
        m = o.get('message') or {}
        if o.get('type') == 'message' and m.get('role') == 'assistant':
            c = m.get('content')
            parts = [c] if isinstance(c, str) else ([str(item['text']) for item in c if isinstance(item, dict) and item.get('type') == 'text' and item.get('text')] if isinstance(c, list) else [])
            txt = '\\n'.join(parts).strip()
            if txt:
                turns.append(make_turn(str(o.get('timestamp') or ''), txt))
    return turns[-10:]

def inspect_pi_file(f):
    real_f = safe_under_root(f, pi_root)
    if not real_f:
        return {'valid': False, 'cwdMatch': False, 'cand': None}
    try:
        fsize = os.path.getsize(real_f)
    except Exception:
        return {'valid': False, 'cwdMatch': False, 'cand': None}
    stem = os.path.splitext(os.path.basename(real_f))[0]
    for bmax in ((16384, 524288) if fsize > 16384 else (16384,)):
        for line in head_lines(real_f, 10, max_bytes=bmax, max_line=524288):
            try:
                o = json.loads(line)
            except Exception:
                continue
            if o.get('type') == 'session':
                sid = str(o.get('id') or '').strip() or stem
                if not SAFE_ID_RE.match(sid):
                    return {'valid': False, 'cwdMatch': False, 'cand': None}
                cwd_match = (norm_path(o.get('cwd') or '') == target_cwd)
                mtime_ms = int(os.path.getmtime(real_f) * 1000)
                return {'valid': True, 'cwdMatch': cwd_match, 'cand': {'uid': make_uid(real_f), 'id': sid, 'stem': stem, 'file': real_f, 'mtimeMs': mtime_ms, 'label': f'{kind.upper()} {fmt_mtime(mtime_ms)}'}}
    return {'valid': False, 'cwdMatch': False, 'cand': None}

all_files = sorted(glob.glob(os.path.join(pi_root, '*/*.jsonl')), key=os.path.getmtime, reverse=True)
for idx, f in enumerate(all_files):
    if idx >= 5000 or (idx % 64 == 0 and datetime.datetime.now().timestamp() > deadline):
        break
    info = inspect_pi_file(f)
    if info['valid'] and info['cwdMatch']:
        add_cand(info['cand'])

def probe_token_files(tok, permit_foreign=False):
    foreign = False
    if not tok or not SAFE_ID_RE.match(tok):
        return False
    for f in all_files:
        base = os.path.splitext(os.path.basename(f))[0]
        if base == tok or tok in base:
            info = inspect_pi_file(f)
            if info['valid'] and (info['cand']['id'] == tok or info['cand']['stem'] == tok):
                if info['cwdMatch'] or permit_foreign:
                    add_cand(info['cand'])
                else:
                    foreign = True
    return foreign

def inspect_direct_fd(t_real):
    if os.path.isdir(pi_root) and t_real.endswith('.jsonl'):
        rc = os.path.normcase(os.path.realpath(pi_root))
        tc = os.path.normcase(t_real)
        if tc != rc and os.path.commonpath([rc, tc]) == rc:
            return inspect_pi_file(t_real)
    return None

def resolve_pid_extra(pid, hits):
    return False

def resolve_fd_lock(t_real, hits):
    return False
`,
};

const PY_TAIL = `
def find_unique_cand(tok, allow_stem=True):
    if not tok or not SAFE_ID_RE.match(tok):
        return (None, False)
    cands = list(cand_map.values())
    exact = [c for c in cands if c['id'] == tok]
    if len(exact) == 1:
        return (exact[0], False)
    if len(exact) > 1:
        return (None, True)
    if allow_stem:
        by_stem = [c for c in cands if c['stem'] == tok]
        if len(by_stem) == 1:
            return (by_stem[0], False)
        if len(by_stem) > 1:
            return (None, True)
    return (None, False)

def resolve_by_argv(hint):
    if not hint:
        return (None, False)
    foreign = probe_token_files(hint, True)
    hit, collided = find_unique_cand(hint, allow_stem=True)
    if foreign or collided:
        return (None, True)
    return (hit, False)

argv_hit, argv_collided = resolve_by_argv(argv_hint) if argv_hint else (None, False)
resumed_uid = argv_hit['uid'] if (argv_hit and not argv_collided) else ''

def matches_resumed_tok(tok):
    return bool(argv_hit and not argv_collided and tok and (argv_hit['id'] == tok or argv_hit['stem'] == tok))

def resolve_by_pid(pid):
    if pid <= 0:
        return (None, False)
    hits = {}
    conflict = resolve_pid_extra(pid, hits)
    if os.path.isdir(f'/proc/{pid}'):
        pids = [pid]
        try:
            for ch_file in glob.glob(f'/proc/{pid}/task/*/children'):
                with open(ch_file, 'r', encoding='utf-8', errors='ignore') as fp:
                    for tok in fp.read().split():
                        if tok.isdigit() and len(pids) < 16:
                            pids.append(int(tok))
        except Exception:
            pass
        for p in pids:
            fd_dir = f'/proc/{p}/fd'
            if not os.path.isdir(fd_dir):
                continue
            try:
                names = os.listdir(fd_dir)[:512]
            except Exception:
                continue
            for n in names:
                try:
                    t_real = os.path.realpath(os.path.join(fd_dir, n))
                except Exception:
                    continue
                direct = inspect_direct_fd(t_real)
                if direct is not None:
                    resumed = bool(direct['valid'] and ((resumed_uid and direct['cand']['uid'] == resumed_uid) or (argv_hint and (direct['cand']['id'] == argv_hint or direct['cand']['stem'] == argv_hint))))
                    if direct['valid'] and (direct['cwdMatch'] or resumed):
                        add_cand(direct['cand'])
                        hits[direct['cand']['uid']] = direct['cand']
                    else:
                        conflict = True
                    continue
                if resolve_fd_lock(t_real, hits):
                    conflict = True
    if conflict or len(hits) > 1:
        return (None, True)
    if len(hits) == 1:
        return (next(iter(hits.values())), False)
    return (None, False)

pid_hit, pid_conflict = resolve_by_pid(fg_pid) if fg_pid > 0 else (None, False)

if agy_con is not None:
    try:
        agy_con.close()
    except Exception:
        pass

candidates = sorted(cand_map.values(), key=lambda c: c['mtimeMs'], reverse=True)
summary = [{'uid': c['uid'], 'id': c['id'], 'label': c['label'], 'updated': fmt_mtime(c['mtimeMs'])} for c in candidates[:12]]
chosen = None
bound_by = ''
pin_invalidated = False

if pinned_uid:
    inst_ok = (fg_pid > 0 and bool(live_proc_inst) and pinned_proc_inst == live_proc_inst) or (not live_proc_inst and pinned_proc_inst == '__EPHEMERAL__')
    if not inst_ok:
        pin_invalidated = True
    elif UID_RE.match(pinned_uid):
        uid_matches = [c for c in candidates if c['uid'] == pinned_uid]
        if len(uid_matches) == 1:
            chosen = uid_matches[0]
            bound_by = 'user'
    if not chosen and not pin_invalidated:
        print(json.dumps({'ok': False, 'reason': 'ambiguous' if candidates else 'none', 'turns': [], 'candidates': summary, 'procInst': live_proc_inst, 'pinInvalidated': True}, ensure_ascii=False))
        sys.exit(0)

if not chosen:
    if argv_collided or pid_conflict:
        chosen = None
    elif argv_hint and pid_hit:
        if argv_hit and argv_hit['uid'] == pid_hit['uid']:
            chosen = pid_hit
            bound_by = 'pid'
        else:
            chosen = None
    elif pid_hit:
        chosen = pid_hit
        bound_by = 'pid'
    elif argv_hit:
        chosen = argv_hit
        bound_by = 'argv'

if not chosen:
    print(json.dumps({'ok': False, 'reason': 'ambiguous' if candidates else 'none', 'turns': [], 'candidates': summary if candidates else [], 'procInst': live_proc_inst, 'pinInvalidated': pin_invalidated}, ensure_ascii=False))
    sys.exit(0)

turns = parse_turns(chosen['file'])
print(json.dumps({'ok': True, 'agent': kind, 'sessionId': chosen['id'], 'sessionUid': chosen['uid'], 'sessionLabel': chosen['label'], 'boundBy': bound_by, 'procInst': live_proc_inst, 'pinInvalidated': pin_invalidated, 'turns': turns, 'candidates': summary}, ensure_ascii=False))
`;

export function buildPyExtractor(kind) {
  const blockKey = kind === "omp" ? "pi" : kind;
  const block = PY_KIND_BLOCKS[blockKey];
  if (!block) return "";
  return compactPy(PY_HEAD + "\n" + block + "\n" + PY_TAIL);
}

// Strict session-ID & workspace-bound Node.js extractor (modularized per agent kind to stay well under Windows's 32,767-char CreateProcessW limit):
// Args after `--`: <kind> <cwd> <fg_pid> <argv_hint> <pinned_uid> <pinned_proc_inst>
const NODE_HEAD = `
const fs = require('fs'), path = require('path'), os = require('os'), crypto = require('crypto');
const { execFileSync } = require('child_process');
const kind = String(process.argv[1] || '').trim();
const cwd = String(process.argv[2] || '').trim();
const fgPid = /^\\d+$/.test(String(process.argv[3] || '')) ? Number(process.argv[3]) : 0;
const argvHint = String(process.argv[4] || '').trim();
const pinnedUid = String(process.argv[5] || '').trim();
const pinnedProcInst = String(process.argv[6] || '').trim();
const ALLOWED = new Set(['agy', 'claude', 'codex', 'pi', 'omp']);
const UUID_RE = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;
const SAFE_ID_RE = /^(?!\\.\\.?$)(?!.*\\.\\.)[A-Za-z0-9._-]{1,128}$/;
const UID_RE = /^[0-9a-f]{24}$/;
if (!ALLOWED.has(kind) || !cwd) {
  process.stdout.write(JSON.stringify({ ok: false, reason: 'invalid', turns: [], candidates: [], procInst: '' }));
  process.exit(0);
}
const isWin = process.platform === 'win32';
function getProcInst(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return '';
  if (isWin) {
    const pyCode = 'import ctypes,ctypes.wintypes as w,sys;h=ctypes.windll.kernel32.OpenProcess(0x1000,0,int(sys.argv[-1]));c,e,k,u=w.FILETIME(),w.FILETIME(),w.FILETIME(),w.FILETIME();ok=ctypes.windll.kernel32.GetProcessTimes(h,ctypes.byref(c),ctypes.byref(e),ctypes.byref(k),ctypes.byref(u)) if h else 0;ctypes.windll.kernel32.CloseHandle(h) if h else 0;print((c.dwHighDateTime<<32)|c.dwLowDateTime if ok else 0)';
    for (const pyCmd of ['python', 'python3']) {
      try {
        const out = execFileSync(pyCmd, ['-c', pyCode, '--', String(pid)], { encoding: 'utf8', timeout: 1500, stdio: ['ignore', 'pipe', 'ignore'] }).trim();
        if (/^[1-9]\\d*$/.test(out)) return 'win:' + pid + ':' + out;
      } catch {}
    }
    for (const psCmd of ['pwsh', 'powershell.exe']) {
      try {
        const out = execFileSync(psCmd, ['-NoProfile', '-Command', '(Get-Process -Id ' + pid + ' -ErrorAction Stop).StartTime.ToFileTimeUtc()'], { encoding: 'utf8', timeout: 2500, stdio: ['ignore', 'pipe', 'ignore'] }).trim();
        if (/^[1-9]\\d*$/.test(out)) return 'win:' + pid + ':' + out;
      } catch {}
    }
    return '';
  }
  const statFile = '/proc/' + pid + '/stat';
  if (fs.existsSync(statFile)) {
    try {
      const bootId = fs.existsSync('/proc/sys/kernel/random/boot_id') ? fs.readFileSync('/proc/sys/kernel/random/boot_id', 'utf8').trim() : '';
      const sraw = fs.readFileSync(statFile, 'utf8');
      const rp = sraw.lastIndexOf(')');
      if (rp > 0) {
        const fields = sraw.slice(rp + 2).trim().split(/\\s+/);
        if (fields.length > 19 && /^\\d+$/.test(fields[19])) return 'linux:' + bootId + ':' + pid + ':' + fields[19];
      }
    } catch { return ''; }
  }
  try {
    const out = execFileSync('ps', ['-p', String(pid), '-o', 'lstart='], { encoding: 'utf8', timeout: 1500, stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    if (out) return 'posix:' + pid + ':' + out.replace(/\\s+/g, '_');
  } catch {}
  return '';
}
function normPath(p) {
  if (!p || typeof p !== 'string') return '';
  let s = p.trim();
  if (s.startsWith('file://')) {
    try {
      s = decodeURIComponent(new URL(s).pathname || '');
      if (/^\\/[a-zA-Z]:/.test(s)) s = s.slice(1);
    } catch { return ''; }
  }
  s = s.replace(/\\\\/g, '/').replace(/\\/+$/, '');
  if (isWin || /^[a-zA-Z]:/.test(s)) s = s.toLowerCase();
  return s;
}
const targetCwd = normPath(cwd);
if (!targetCwd) {
  process.stdout.write(JSON.stringify({ ok: false, reason: 'invalid', turns: [], candidates: [], procInst: '' }));
  process.exit(0);
}
const cmpPath = (s) => (isWin ? s.toLowerCase() : s);
function safeSubpath(root, relSubpath, wantDir = false) {
  try {
    if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) return null;
    const realRoot = fs.realpathSync(root);
    const cleanRel = String(relSubpath || '').replace(/\\\\/g, '/').replace(/^\\/+|\\/+$/g, '');
    if (!cleanRel) return null;
    const parts = cleanRel.split('/').filter(Boolean);
    if (!parts.length || parts.some(seg => seg === '.' || seg === '..' || seg.includes(':'))) return null;
    let cur = realRoot;
    for (const seg of parts) {
      cur = path.join(cur, seg);
      if (fs.lstatSync(cur).isSymbolicLink()) return null;
    }
    const realCand = fs.realpathSync(cur);
    if (cmpPath(realCand) !== cmpPath(path.join(realRoot, ...parts))) return null;
    const st = fs.statSync(realCand);
    return (wantDir ? st.isDirectory() : st.isFile()) ? realCand : null;
  } catch { return null; }
}
function safeUnderRoot(candidate, root) {
  try {
    if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) return null;
    const realRoot = fs.realpathSync(root);
    const absCand = path.resolve(candidate);
    const rel = path.relative(cmpPath(realRoot), cmpPath(absCand));
    if (!rel || rel === '.' || /^\\.\\.(?:[\\\\/]|$)/.test(rel) || path.isAbsolute(rel)) return null;
    return safeSubpath(realRoot, path.relative(realRoot, absCand), false);
  } catch { return null; }
}
const UTF8_FATAL = new TextDecoder('utf-8', { fatal: true });
function decodeText(buf, trimStart = false, trimEnd = false, utf16Hint = '') {
  if (!Buffer.isBuffer(buf)) return String(buf ?? '');
  if (!buf.length) return '';
  const hasLe = !trimStart && buf.length >= 2 && buf[0] === 0xff && buf[1] === 0xfe;
  const hasBe = !trimStart && buf.length >= 2 && buf[0] === 0xfe && buf[1] === 0xff;
  if (utf16Hint === 'utf-16le' || hasLe) {
    let p = hasLe ? buf.subarray(2) : buf;
    return new TextDecoder('utf-16le').decode((p.length & 1) ? p.subarray(0, p.length - 1) : p).replace(/^\\ufeff/, '');
  }
  if (utf16Hint === 'utf-16be' || hasBe) {
    let p = hasBe ? buf.subarray(2) : buf;
    return new TextDecoder('utf-16be').decode((p.length & 1) ? p.subarray(0, p.length - 1) : p).replace(/^\\ufeff/, '');
  }
  let data = (!trimStart && buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) ? buf.subarray(3) : buf;
  const sl = Math.min(data.length, 4096);
  if (sl >= 16) {
    let ne = 0, no = 0;
    for (let i = 0; i < sl; i++) if (data[i] === 0) { if (i & 1) no++; else ne++; }
    if (no > (sl >> 3) && !ne) return new TextDecoder('utf-16le').decode((data.length & 1) ? data.subarray(0, data.length - 1) : data).replace(/^\\ufeff/, '');
    if (ne > (sl >> 3) && !no) return new TextDecoder('utf-16be').decode((data.length & 1) ? data.subarray(0, data.length - 1) : data).replace(/^\\ufeff/, '');
  }
  let s = 0, e = data.length;
  if (trimStart) { const lim = Math.min(3, e); while (s < lim && (data[s] & 0xc0) === 0x80) s++; }
  if (trimEnd && e > s) {
    let pos = e - 1;
    const fl = Math.max(s, e - 4);
    while (pos >= fl && (data[pos] & 0xc0) === 0x80) pos--;
    if (pos >= fl) {
      const lead = data[pos], need = lead < 0x80 ? 1 : lead >= 0xc2 && lead <= 0xdf ? 2 : lead >= 0xe0 && lead <= 0xef ? 3 : lead >= 0xf0 && lead <= 0xf4 ? 4 : 99;
      if (need <= 4 && e - pos < need) e = pos;
    }
  }
  try { return UTF8_FATAL.decode(data.subarray(s, e)).replace(/^\\ufeff/, ''); } catch {}
  try { return new TextDecoder('gb18030').decode(data).replace(/^\\ufeff/, ''); } catch {}
  return data.subarray(s, e).toString('utf8').replace(/^\\ufeff/, '');
}
const home = os.homedir();
function readTailLines(file, maxBytes = 1500000, maxLine = 524288) {
  let fd = null;
  try {
    const st = fs.statSync(file);
    let start = Math.max(0, st.size - maxBytes);
    if (st.size <= 0) return [];
    fd = fs.openSync(file, 'r');
    let utf16Hint = '';
    if (start > 0) {
      const bomBuf = Buffer.alloc(2);
      if (fs.readSync(fd, bomBuf, 0, 2, 0) === 2) {
        if (bomBuf[0] === 0xff && bomBuf[1] === 0xfe) utf16Hint = 'utf-16le';
        else if (bomBuf[0] === 0xfe && bomBuf[1] === 0xff) utf16Hint = 'utf-16be';
      }
      if (utf16Hint && (start & 1)) start += 1;
    }
    const len = st.size - start;
    if (len <= 0) return [];
    const buf = Buffer.alloc(len);
    fs.readSync(fd, buf, 0, len, start);
    const lines = decodeText(buf, start > 0, false, utf16Hint).split(/\\r?\\n/);
    if (start > 0) lines.shift();
    return lines.filter(l => l.length > 0 && l.length <= maxLine);
  } catch { return []; }
  finally { if (fd !== null) { try { fs.closeSync(fd); } catch {} } }
}
function makeTurn(timeStr, rawTxt, lim = 80000) {
  const t = String(rawTxt || '').trim();
  return t.length > lim ? { time: timeStr, text: t.slice(0, lim), rawTruncated: true } : { time: timeStr, text: t, rawTruncated: false };
}
function makeUid(keyPath) {
  return crypto.createHash('sha256').update(cmpPath(String(keyPath))).digest('hex').slice(0, 24);
}
const pad2 = (n) => String(n).padStart(2, '0');
function fmtMtime(ms) {
  const d = new Date(ms);
  return Number.isNaN(d.getTime()) ? '' : pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
}
function isInsideDir(childReal, rootDir) {
  try {
    if (!fs.existsSync(rootDir)) return false;
    const rel = path.relative(cmpPath(fs.realpathSync(rootDir)), cmpPath(childReal));
    return Boolean(rel && rel !== '.' && !/^\\.\\.(?:[\\\\/]|$)/.test(rel) && !path.isAbsolute(rel));
  } catch { return false; }
}
const liveProcInst = getProcInst(fgPid);
const candMap = new Map();
const deadlineMs = Date.now() + 3000;
let agyDb = null;
function addCand(c) { if (c && c.uid) candMap.set(c.uid, c); }
`;

const NODE_KIND_BLOCKS = {
  agy: `
const INV = { valid: false, cwdMatch: false, cand: null };
let realBrain = '', presRoot = '', convRoot = '';
try { presRoot = fs.realpathSync(path.join(home, '.gemini', 'antigravity-cli', 'presence')); } catch {}
try { convRoot = fs.realpathSync(path.join(home, '.gemini', 'antigravity-cli', 'conversations')); } catch {}
function parseTurns(file) {
  if (!file) return [];
  const turns = [];
  for (const line of readTailLines(file)) {
    if (!line.includes('PLANNER_RESPONSE')) continue;
    try {
      const o = JSON.parse(line);
      if (o.type === 'PLANNER_RESPONSE' && typeof o.content === 'string' && o.content.trim()) turns.push(makeTurn(String(o.created_at || ''), o.content));
    } catch {}
  }
  return turns.slice(-10);
}
function inspectAgyRow(cid, rtitle, wsRaw, activeFlag) {
  if (!realBrain || typeof cid !== 'string' || !UUID_RE.test(cid)) return INV;
  let uris = [];
  try { uris = JSON.parse(wsRaw || '[]'); } catch {}
  const cwdMatch = uris.map(normPath).filter(Boolean).includes(targetCwd);
  const cdir = safeSubpath(realBrain, cid, true);
  if (!cdir) return INV;
  const sgRaw = path.join(cdir, '.system_generated'), lgRaw = path.join(sgRaw, 'logs');
  const rawP1 = path.join(lgRaw, 'transcript_full.jsonl'), rawP2 = path.join(lgRaw, 'transcript.jsonl');
  const lex = (p) => { try { fs.lstatSync(p); return true; } catch { return false; } };
  if (lex(sgRaw) && !safeSubpath(realBrain, cid + '/.system_generated', true)) return INV;
  if (lex(lgRaw) && !safeSubpath(realBrain, cid + '/.system_generated/logs', true)) return INV;
  const p1Ex = lex(rawP1), p2Ex = lex(rawP2);
  const f1 = p1Ex ? safeSubpath(realBrain, cid + '/.system_generated/logs/transcript_full.jsonl', false) : null;
  const f2 = p2Ex ? safeSubpath(realBrain, cid + '/.system_generated/logs/transcript.jsonl', false) : null;
  if ((p1Ex && !f1) || (p2Ex && !f2)) return INV;
  const realF = f1 || f2;
  if (!realF && !Boolean(activeFlag)) return INV;
  const mtimeMs = Math.trunc(fs.statSync(realF || cdir).mtimeMs);
  const lbl = String(rtitle || '').trim() || ('Conversation ' + cid.slice(0, 8));
  return { valid: true, cwdMatch, cand: { uid: makeUid(cdir), id: cid, stem: cid, file: realF, mtimeMs, label: lbl.slice(0, 80) } };
}
function lookupAgyCid(cid) {
  if (!agyDb || typeof cid !== 'string' || !UUID_RE.test(cid)) return INV;
  try {
    const r = agyDb.prepare('SELECT conversation_id, title, workspace_uris, not_fully_idle FROM conversation_summaries WHERE conversation_id = ? AND nesting_depth = 0').get(cid);
    return r ? inspectAgyRow(String(r.conversation_id || ''), r.title, r.workspace_uris, r.not_fully_idle) : INV;
  } catch { return INV; }
}
const dbPath = path.join(home, '.gemini', 'antigravity-cli', 'conversation_summaries.db');
const brainDir = path.join(home, '.gemini', 'antigravity-cli', 'brain');
if (fs.existsSync(dbPath) && fs.existsSync(brainDir)) {
  let DatabaseSync;
  try { ({ DatabaseSync } = require('node:sqlite')); } catch { process.exit(2); }
  try {
    realBrain = fs.realpathSync(brainDir);
    agyDb = new DatabaseSync(dbPath, { readOnly: true });
    for (const r of agyDb.prepare('SELECT conversation_id, title, workspace_uris, not_fully_idle FROM conversation_summaries WHERE nesting_depth = 0 ORDER BY last_modified_time DESC LIMIT 5000').all()) {
      const info = inspectAgyRow(String(r.conversation_id || ''), r.title, r.workspace_uris, r.not_fully_idle);
      if (info.valid && info.cwdMatch) addCand(info.cand);
    }
  } catch { candMap.clear(); }
}
function probeTokenFiles(tok, permitForeign = false) {
  if (!tok || !UUID_RE.test(tok)) return false;
  const info = lookupAgyCid(tok);
  if (info.valid) { if (info.cwdMatch || permitForeign) addCand(info.cand); else return true; }
  return false;
}
function inspectDirectFd(tReal) {
  if (tReal.endsWith('.jsonl') && realBrain && isInsideDir(tReal, realBrain)) {
    const firstSeg = path.relative(realBrain, tReal).replace(/\\\\/g, '/').split('/')[0] || '';
    if (UUID_RE.test(firstSeg)) return lookupAgyCid(firstSeg);
  }
  return null;
}
function resolvePidExtra(pid, hits) { return false; }
function resolveFdLock(tReal, hits) {
  const base = path.basename(tReal), dname = path.dirname(tReal);
  let lockId = '';
  if (presRoot && dname === presRoot && base.endsWith('.lock')) lockId = base.slice(0, -5);
  else if (convRoot && dname === convRoot && base.endsWith('.db')) lockId = base.slice(0, -3);
  if (!lockId || !UUID_RE.test(lockId)) return false;
  const conflict = probeTokenFiles(lockId, matchesResumedTok(lockId));
  const res = findUniqueCand(lockId, false);
  if (res.collided || !res.hit) return true;
  hits.set(res.hit.uid, res.hit);
  return conflict;
}
`,
  codex: `
const codexRoot = path.join(home, '.codex', 'sessions');
let codexLocks = '';
try { codexLocks = fs.realpathSync(path.join(home, '.codex', 'thread-writer-locks')); } catch {}
function parseTurns(file) {
  if (!file) return [];
  const turns = [];
  for (const line of readTailLines(file)) {
    if (!line.includes('response_item')) continue;
    try {
      const o = JSON.parse(line), p = o.payload || {};
      if (o.type === 'response_item' && p.role === 'assistant' && Array.isArray(p.content)) {
        const txt = p.content.filter(x => x && (x.type === 'output_text' || x.type === 'text') && x.text).map(x => String(x.text)).join('\\n').trim();
        if (txt) turns.push(makeTurn(String(o.timestamp || ''), txt));
      }
    } catch {}
  }
  return turns.slice(-10);
}
function inspectCodexFile(f, mtimeHint = 0) {
  const realF = safeUnderRoot(f, codexRoot);
  if (!realF) return { valid: false, cwdMatch: false, cand: null };
  let fsize = 0;
  try { fsize = fs.statSync(realF).size; } catch { return { valid: false, cwdMatch: false, cand: null }; }
  const stem = path.basename(realF, '.jsonl');
  for (const bmax of (fsize > 16384 ? [16384, 524288] : [16384])) {
    for (const line of readHeadLines(realF, bmax, 10, 524288)) {
      try {
        const o = JSON.parse(line);
        if (o.type === 'session_meta') {
          const sid = String((o.payload && o.payload.id) || stem).trim();
          if (!SAFE_ID_RE.test(sid)) return { valid: false, cwdMatch: false, cand: null };
          const cwdMatch = (normPath(o.payload && o.payload.cwd) === targetCwd);
          const mtimeMs = Math.trunc(mtimeHint || fs.statSync(realF).mtimeMs);
          return { valid: true, cwdMatch, cand: { uid: makeUid(realF), id: sid, stem, file: realF, mtimeMs, label: 'Codex ' + fmtMtime(mtimeMs) } };
        }
      } catch {}
    }
  }
  return { valid: false, cwdMatch: false, cand: null };
}
const allFiles = walk(codexRoot, 4, (_, n) => n.endsWith('.jsonl')).sort((a, b) => b.mtime - a.mtime);
for (let i = 0; i < allFiles.length; i++) {
  if ((i & 63) === 0 && Date.now() > deadlineMs) break;
  const info = inspectCodexFile(allFiles[i].full, allFiles[i].mtime);
  if (info.valid && info.cwdMatch) addCand(info.cand);
}
function probeTokenFiles(tok, permitForeign = false) {
  let foreign = false;
  if (!tok || !SAFE_ID_RE.test(tok)) return false;
  for (const c of allFiles) {
    const base = path.basename(c.full, '.jsonl');
    if (base === tok || base.includes(tok)) {
      const info = inspectCodexFile(c.full, c.mtime);
      if (info.valid && (info.cand.id === tok || info.cand.stem === tok)) {
        if (info.cwdMatch || permitForeign) addCand(info.cand); else foreign = true;
      }
    }
  }
  return foreign;
}
function inspectDirectFd(tReal) { return tReal.endsWith('.jsonl') && isInsideDir(tReal, codexRoot) ? inspectCodexFile(tReal) : null; }
function resolvePidExtra(pid, hits) { return false; }
function resolveFdLock(tReal, hits) {
  const base = path.basename(tReal);
  if (codexLocks && base.endsWith('.lock') && path.dirname(tReal) === codexLocks) {
    const lockId = base.slice(0, -5);
    const conflict = probeTokenFiles(lockId, matchesResumedTok(lockId));
    const res = findUniqueCand(lockId, false);
    if (res.collided || !res.hit) return true;
    hits.set(res.hit.uid, res.hit);
    return conflict;
  }
  return false;
}
`,
  claude: `
const claudeRoot = path.join(home, '.claude', 'projects');
function parseTurns(file) {
  if (!file) return [];
  const turns = [];
  for (const line of readTailLines(file)) {
    if (!line.includes('"assistant"')) continue;
    try {
      const o = JSON.parse(line), m = o.message || {};
      if (o.type === 'assistant') {
        const c = m.content;
        const txt = typeof c === 'string' ? c.trim() : Array.isArray(c) ? c.filter(x => x && x.type === 'text' && x.text).map(x => String(x.text)).join('\\n').trim() : '';
        if (txt) turns.push(makeTurn(String(o.timestamp || ''), txt));
      }
    } catch {}
  }
  return turns.slice(-10);
}
function inspectClaudeFile(f, mtimeHint = 0) {
  const realF = safeUnderRoot(f, claudeRoot);
  if (!realF) return { valid: false, cwdMatch: false, cand: null };
  let fsize = 0;
  try { fsize = fs.statSync(realF).size; } catch { return { valid: false, cwdMatch: false, cand: null }; }
  const stem = path.basename(realF, '.jsonl');
  let cwdMatch = false, seenCwd = false, sid = stem;
  for (const bmax of (fsize > 32768 ? [32768, 524288] : [32768])) {
    for (const line of readHeadLines(realF, bmax, 30, 524288)) {
      if (!line.includes('"cwd"')) continue;
      try {
        const o = JSON.parse(line);
        if (typeof o.cwd === 'string' && o.cwd.trim()) {
          seenCwd = true; cwdMatch = (normPath(o.cwd) === targetCwd);
          if (typeof o.sessionId === 'string' && o.sessionId.trim()) sid = o.sessionId.trim();
          break;
        }
      } catch {}
    }
    if (seenCwd) break;
  }
  if (!seenCwd) {
    for (const line of readTailLines(realF, 131072)) {
      if (!line.includes('"cwd"')) continue;
      try {
        const o = JSON.parse(line);
        if (typeof o.cwd === 'string' && o.cwd.trim()) {
          seenCwd = true; cwdMatch = (normPath(o.cwd) === targetCwd);
          if (typeof o.sessionId === 'string' && o.sessionId.trim()) sid = o.sessionId.trim();
          break;
        }
      } catch {}
    }
  }
  if (!seenCwd || !SAFE_ID_RE.test(sid)) return { valid: false, cwdMatch: false, cand: null };
  const mtimeMs = Math.trunc(mtimeHint || fs.statSync(realF).mtimeMs);
  return { valid: true, cwdMatch, cand: { uid: makeUid(realF), id: sid, stem, file: realF, mtimeMs, label: 'Claude ' + fmtMtime(mtimeMs) } };
}
const allFiles = walk(claudeRoot, 2, (_, n) => n.endsWith('.jsonl')).sort((a, b) => b.mtime - a.mtime);
for (let i = 0; i < allFiles.length; i++) {
  if ((i & 63) === 0 && Date.now() > deadlineMs) break;
  const info = inspectClaudeFile(allFiles[i].full, allFiles[i].mtime);
  if (info.valid && info.cwdMatch) addCand(info.cand);
}
function probeTokenFiles(tok, permitForeign = false) {
  let foreign = false;
  if (!tok || !SAFE_ID_RE.test(tok) || !fs.existsSync(claudeRoot)) return false;
  let dirs = [];
  try { dirs = fs.readdirSync(claudeRoot, { withFileTypes: true }); } catch {}
  for (const d of dirs) {
    if (!d.isDirectory()) continue;
    const candidatePath = path.join(claudeRoot, d.name, tok + '.jsonl');
    if (!fs.existsSync(candidatePath)) continue;
    const info = inspectClaudeFile(candidatePath);
    if (info.valid) { if (info.cwdMatch || permitForeign) addCand(info.cand); else foreign = true; }
  }
  return foreign;
}
function inspectDirectFd(tReal) { return tReal.endsWith('.jsonl') && isInsideDir(tReal, claudeRoot) ? inspectClaudeFile(tReal) : null; }
function resolvePidExtra(pid, hits) {
  const sessRoot = path.join(home, '.claude', 'sessions');
  const expectedName = String(pid) + '.json';
  const pfile = safeSubpath(sessRoot, expectedName, false);
  if (pfile && path.basename(pfile) === expectedName) {
    let o = null, fd = null;
    try {
      const lst = fs.lstatSync(pfile);
      if (!lst.isSymbolicLink() && lst.isFile() && lst.size > 0 && lst.size <= 16384) {
        fd = fs.openSync(pfile, 'r');
        const buf = Buffer.alloc(lst.size);
        const got = fs.readSync(fd, buf, 0, buf.length, 0);
        if (got > 0) o = JSON.parse(decodeText(buf.subarray(0, got), false, false));
      }
    } catch {}
    finally { if (fd !== null) { try { fs.closeSync(fd); } catch {} } }
    if (o && typeof o === 'object' && Number(o.pid || 0) === pid) {
      const rawSid = String(o.sessionId || '').trim();
      if (rawSid) {
        const conflict = probeTokenFiles(rawSid, matchesResumedTok(rawSid));
        const res = findUniqueCand(rawSid, false);
        if (res.collided || !res.hit) return true;
        hits.set(res.hit.uid, res.hit);
        return conflict;
      }
    }
  }
  return false;
}
function resolveFdLock(tReal, hits) { return false; }
`,
  pi: `
const piRoot = path.join(home, kind === 'pi' ? '.pi' : '.omp', 'agent', 'sessions');
function parseTurns(file) {
  if (!file) return [];
  const turns = [];
  for (const line of readTailLines(file)) {
    if (!line.includes('"assistant"')) continue;
    try {
      const o = JSON.parse(line), m = o.message || {};
      if (o.type === 'message' && m.role === 'assistant') {
        const c = m.content;
        const txt = typeof c === 'string' ? c.trim() : Array.isArray(c) ? c.filter(x => x && x.type === 'text' && x.text).map(x => String(x.text)).join('\\n').trim() : '';
        if (txt) turns.push(makeTurn(String(o.timestamp || ''), txt));
      }
    } catch {}
  }
  return turns.slice(-10);
}
function inspectPiFile(f, mtimeHint = 0) {
  const realF = safeUnderRoot(f, piRoot);
  if (!realF) return { valid: false, cwdMatch: false, cand: null };
  let fsize = 0;
  try { fsize = fs.statSync(realF).size; } catch { return { valid: false, cwdMatch: false, cand: null }; }
  const stem = path.basename(realF, '.jsonl');
  for (const bmax of (fsize > 16384 ? [16384, 524288] : [16384])) {
    for (const line of readHeadLines(realF, bmax, 10, 524288)) {
      try {
        const o = JSON.parse(line);
        if (o.type === 'session') {
          const sid = (typeof o.id === 'string' && o.id.trim()) ? o.id.trim() : stem;
          if (!SAFE_ID_RE.test(sid)) return { valid: false, cwdMatch: false, cand: null };
          const cwdMatch = (normPath(o.cwd) === targetCwd);
          const mtimeMs = Math.trunc(mtimeHint || fs.statSync(realF).mtimeMs);
          return { valid: true, cwdMatch, cand: { uid: makeUid(realF), id: sid, stem, file: realF, mtimeMs, label: kind.toUpperCase() + ' ' + fmtMtime(mtimeMs) } };
        }
      } catch {}
    }
  }
  return { valid: false, cwdMatch: false, cand: null };
}
const allFiles = walk(piRoot, 2, (_, n) => n.endsWith('.jsonl')).sort((a, b) => b.mtime - a.mtime);
for (let i = 0; i < allFiles.length; i++) {
  if ((i & 63) === 0 && Date.now() > deadlineMs) break;
  const info = inspectPiFile(allFiles[i].full, allFiles[i].mtime);
  if (info.valid && info.cwdMatch) addCand(info.cand);
}
function probeTokenFiles(tok, permitForeign = false) {
  let foreign = false;
  if (!tok || !SAFE_ID_RE.test(tok)) return false;
  for (const c of allFiles) {
    const base = path.basename(c.full, '.jsonl');
    if (base === tok || base.includes(tok)) {
      const info = inspectPiFile(c.full, c.mtime);
      if (info.valid && (info.cand.id === tok || info.cand.stem === tok)) {
        if (info.cwdMatch || permitForeign) addCand(info.cand); else foreign = true;
      }
    }
  }
  return foreign;
}
function inspectDirectFd(tReal) { return tReal.endsWith('.jsonl') && isInsideDir(tReal, piRoot) ? inspectPiFile(tReal) : null; }
function resolvePidExtra(pid, hits) { return false; }
function resolveFdLock(tReal, hits) { return false; }
`,
};

const NODE_TAIL = `
function findUniqueCand(tok, allowStem = true) {
  if (!tok || !SAFE_ID_RE.test(tok)) return { hit: null, collided: false };
  const cands = Array.from(candMap.values());
  const exact = cands.filter(c => c.id === tok);
  if (exact.length === 1) return { hit: exact[0], collided: false };
  if (exact.length > 1) return { hit: null, collided: true };
  if (allowStem) {
    const byStem = cands.filter(c => c.stem === tok);
    if (byStem.length === 1) return { hit: byStem[0], collided: false };
    if (byStem.length > 1) return { hit: null, collided: true };
  }
  return { hit: null, collided: false };
}
function resolveByArgv(hint) {
  if (!hint) return { hit: null, collided: false };
  const foreign = probeTokenFiles(hint, true);
  const res = findUniqueCand(hint, true);
  if (foreign || res.collided) return { hit: null, collided: true };
  return res;
}
const argvRes = argvHint ? resolveByArgv(argvHint) : { hit: null, collided: false };
const resumedUid = argvRes.hit && !argvRes.collided ? argvRes.hit.uid : '';
function matchesResumedTok(tok) {
  return Boolean(argvRes.hit && !argvRes.collided && tok && (argvRes.hit.id === tok || argvRes.hit.stem === tok));
}
function resolveByPid(pid) {
  if (pid <= 0) return { hit: null, conflict: false };
  const hits = new Map();
  let conflict = resolvePidExtra(pid, hits);
  if (!isWin && fs.existsSync('/proc/' + pid)) {
    const pids = [pid];
    try {
      const tasksDir = '/proc/' + pid + '/task';
      for (const tid of fs.readdirSync(tasksDir)) {
        const chFile = path.join(tasksDir, tid, 'children');
        if (fs.existsSync(chFile)) {
          for (const tok of fs.readFileSync(chFile, 'utf8').split(/\\s+/)) {
            if (/^\\d+$/.test(tok) && pids.length < 16) pids.push(Number(tok));
          }
        }
      }
    } catch {}
    for (const p of pids) {
      const fdDir = '/proc/' + p + '/fd';
      let fds = [];
      try { fds = fs.readdirSync(fdDir).slice(0, 512); } catch { continue; }
      for (const n of fds) {
        let tReal = '';
        try { tReal = fs.realpathSync(path.join(fdDir, n)); } catch { continue; }
        const direct = inspectDirectFd(tReal);
        if (direct !== null) {
          const resumed = Boolean(direct.valid && ((resumedUid && direct.cand.uid === resumedUid) || (argvHint && (direct.cand.id === argvHint || direct.cand.stem === argvHint))));
          if (direct.valid && (direct.cwdMatch || resumed)) { addCand(direct.cand); hits.set(direct.cand.uid, direct.cand); }
          else conflict = true;
          continue;
        }
        if (resolveFdLock(tReal, hits)) conflict = true;
      }
    }
  }
  if (conflict || hits.size > 1) return { hit: null, conflict: true };
  if (hits.size === 1) return { hit: hits.values().next().value, conflict: false };
  return { hit: null, conflict: false };
}
const pidRes = fgPid > 0 ? resolveByPid(fgPid) : { hit: null, conflict: false };
if (agyDb) { try { agyDb.close(); } catch {} }
const candidates = Array.from(candMap.values()).sort((a, b) => b.mtimeMs - a.mtimeMs);
const summary = candidates.slice(0, 12).map(c => ({ uid: c.uid, id: c.id, label: c.label, updated: fmtMtime(c.mtimeMs) }));
let chosen = null, boundBy = '', pinInvalidated = false;
if (pinnedUid) {
  const instOk = (fgPid > 0 && Boolean(liveProcInst) && pinnedProcInst === liveProcInst) || (!liveProcInst && pinnedProcInst === '__EPHEMERAL__');
  if (!instOk) pinInvalidated = true;
  else if (UID_RE.test(pinnedUid)) {
    const uidMatches = candidates.filter(c => c.uid === pinnedUid);
    if (uidMatches.length === 1) { chosen = uidMatches[0]; boundBy = 'user'; }
  }
  if (!chosen && !pinInvalidated) {
    process.stdout.write(JSON.stringify({ ok: false, reason: candidates.length ? 'ambiguous' : 'none', turns: [], candidates: summary, procInst: liveProcInst, pinInvalidated: true }));
    process.exit(0);
  }
}
if (!chosen) {
  if (argvRes.collided || pidRes.conflict) chosen = null;
  else if (argvHint && pidRes.hit) { if (argvRes.hit && argvRes.hit.uid === pidRes.hit.uid) { chosen = pidRes.hit; boundBy = 'pid'; } else chosen = null; }
  else if (pidRes.hit) { chosen = pidRes.hit; boundBy = 'pid'; }
  else if (argvRes.hit) { chosen = argvRes.hit; boundBy = 'argv'; }
}
if (!chosen) {
  process.stdout.write(JSON.stringify({ ok: false, reason: candidates.length > 0 ? 'ambiguous' : 'none', turns: [], candidates: candidates.length > 0 ? summary : [], procInst: liveProcInst, pinInvalidated }));
  process.exit(0);
}
const turns = parseTurns(chosen.file);
process.stdout.write(JSON.stringify({ ok: true, agent: kind, sessionId: chosen.id, sessionUid: chosen.uid, sessionLabel: chosen.label, boundBy, procInst: liveProcInst, pinInvalidated, turns, candidates: summary }));
`;

const NODE_FILE_HELPERS = `
function walk(dir, depth, matchFn, out = []) {
  if (depth < 0 || out.length >= 5000 || !fs.existsSync(dir)) return out;
  let entries = [];
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of entries) {
    if (out.length >= 5000) break;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walk(full, depth - 1, matchFn, out);
    else if (matchFn(full, e.name)) { try { out.push({ full, mtime: fs.statSync(full).mtimeMs }); } catch {} }
  }
  return out;
}
function readHeadLines(file, maxBytes = 65536, maxLines = 25, maxLine = 524288) {
  let fd = null;
  try {
    const st = fs.statSync(file);
    const len = Math.min(st.size, maxBytes + 1);
    if (len <= 0) return [];
    fd = fs.openSync(file, 'r');
    const buf = Buffer.alloc(len);
    fs.readSync(fd, buf, 0, len, 0);
    const chunk = buf.subarray(0, Math.min(len, maxBytes));
    const trunc = len > maxBytes;
    let lines = decodeText(chunk, false, trunc).split(/\\r?\\n/);
    if (trunc && chunk[chunk.length - 1] !== 10 && chunk[chunk.length - 1] !== 13) lines.pop();
    return lines.slice(0, maxLines).filter(l => l.length > 0 && l.length <= maxLine);
  } catch { return []; }
  finally { if (fd !== null) { try { fs.closeSync(fd); } catch {} } }
}
`;

export function buildNodeExtractor(kind) {
  const blockKey = kind === "omp" ? "pi" : kind;
  const block = NODE_KIND_BLOCKS[blockKey];
  if (!block) return "";
  const extra = blockKey === "agy" ? "" : NODE_FILE_HELPERS;
  return compactJs(NODE_HEAD + "\n" + extra + "\n" + block + "\n" + NODE_TAIL);
}

const JS_RUNTIME_NAMES = new Set(["node", "nodejs", "bun", "deno"]);
const NODE_VALUE_FLAGS = new Set([
  "-r",
  "--require",
  "--import",
  "--loader",
  "--experimental-loader",
  "-C",
  "--conditions",
  "--input-type",
  "--env-file",
  "--env-file-if-exists",
  "--openssl-config",
  "--redirect-warnings",
  "--diagnostic-dir",
  "--report-dir",
  "--report-directory",
  "--report-filename",
  "--title",
  "--watch-path",
  "--localstorage-file",
  "--dns-result-order",
  "--icu-data-dir",
  "--inspect-port",
]);
const BUN_VALUE_FLAGS = new Set([
  "-r",
  "--preload",
  "--import",
  "-c",
  "--config",
  "--cwd",
  "--env-file",
  "-l",
  "--loader",
  "--origin",
  "--port",
  "--conditions",
  "-F",
  "--filter",
]);
const DENO_VALUE_FLAGS = new Set([
  "-c",
  "--config",
  "--import-map",
  "--lock",
  "--cert",
  "--location",
  "--seed",
  "--v8-flags",
  "--env-file",
  "-L",
  "--log-level",
  "--ext",
  "--preload",
]);
const RUNTIME_ABORT_FLAGS = new Set([
  "-e",
  "--eval",
  "-p",
  "--print",
  "-i",
  "--interactive",
  "--check",
  "--test",
  "-v",
  "--version",
  "-V",
  "-h",
  "--help",
]);
const BUN_NON_AGENT_SUBCOMMANDS = new Set([
  "test",
  "x",
  "init",
  "create",
  "install",
  "i",
  "add",
  "a",
  "remove",
  "rm",
  "update",
  "link",
  "unlink",
  "pm",
  "build",
  "upgrade",
  "repl",
  "exec",
  "eval",
]);
const DENO_NON_AGENT_SUBCOMMANDS = new Set([
  "eval",
  "repl",
  "test",
  "bench",
  "fmt",
  "lint",
  "check",
  "compile",
  "install",
  "uninstall",
  "add",
  "remove",
  "task",
  "info",
  "types",
  "cache",
  "upgrade",
  "serve",
  "init",
  "jupyter",
  "publish",
  "coverage",
  "doc",
  "completions",
]);
const AGENT_PACKAGE_SPECS = [
  {
    kind: "agy",
    pkgRe: "(?:@google\\/)?antigravity(?:-cli)?",
    entryRe: /^(?:(?:dist(?:\/bundle)?|bin)\/)?(?:cli|index|agy|antigravity(?:-cli)?)\.[cm]?js$|^bin\/(?:agy|antigravity(?:-cli)?)(?:\.exe)?$/,
  },
  {
    kind: "claude",
    pkgRe: "@anthropic-ai\\/claude-code(?:-(?:linux|darwin|win32)-(?:x64|arm64)(?:-musl)?)?",
    entryRe: /^(?:(?:dist(?:\/bundle)?\/)?cli\.[cm]?js|(?:(?:bin|vendor\/[^/]+)\/)?claude(?:-code)?(?:\.(?:[cm]?js|exe))?)$/,
  },
  {
    kind: "codex",
    pkgRe: "@openai\\/codex(?:-(?:linux|darwin|win32)-(?:x64|arm64)(?:-musl)?)?",
    entryRe: /^(?:bin\/codex(?:-cli|-tui)?(?:\.(?:[cm]?js|exe))?|(?:dist\/)?cli\.[cm]?js|vendor\/[^/]+\/(?:bin|codex)\/codex(?:\.exe)?)$/,
  },
  {
    kind: "pi",
    pkgRe: "(?:@(?:earendil-works|mariozechner)\\/)?pi-coding-agent",
    entryRe: /^(?:(?:dist\/(?:bundle\/)?)?cli\.[cm]?js|bin\/pi(?:-coding-agent)?(?:\.(?:[cm]?js|exe))?)$/,
  },
  {
    kind: "omp",
    pkgRe: "(?:@oh-my-pi\\/pi-coding-agent|(?:@can1357\\/)?oh-my-pi)",
    entryRe: /^(?:(?:dist\/(?:bundle\/)?)?cli\.[cm]?js|src\/cli\.ts|bin\/(?:oh-my-pi|omp)(?:\.(?:[cm]?js|ts|exe))?)$/,
  },
].map((spec) => ({
  ...spec,
  npmSpecRe: new RegExp(`^npm:${spec.pkgRe}(?:@[^/]+)?(?:\\/(.+))?$`),
  nodeModulesRe: new RegExp(`^(?:.*\\/)?node_modules\\/${spec.pkgRe}\\/(.+)$`),
  denoNpmCacheRe: new RegExp(`^(?:.*\\/)?npm\\/[^/]+\\/${spec.pkgRe}\\/[^/]+\\/(.+)$`),
  bunCacheRe: new RegExp(`^(?:.*\\/)?\\.bun\\/install\\/cache\\/${spec.pkgRe}@[^/]+\\/(.+)$`),
}));

function isInstalledCliShimDir(dirPath) {
  if (!dirPath) return false;
  if (/(?:^|\/)node_modules\/\.bin$/.test(dirPath)) return true;
  if (
    /^\/(?:usr\/local\/s?bin|usr\/s?bin|s?bin|opt\/homebrew\/s?bin|opt\/local\/s?bin|snap\/bin|home\/linuxbrew\/\.linuxbrew\/s?bin|run\/current-system\/sw\/bin|nix\/store\/[^/]+\/bin|(?:opt\/homebrew|usr\/local|home\/linuxbrew\/\.linuxbrew)\/cellar\/(?:codex|claude(?:-code)?|antigravity(?:-cli)?|pi(?:-coding-agent)?|omp|oh-my-pi)\/[^/]+\/bin|opt\/(?:(?:openai\/)?codex|(?:anthropic\/)?claude(?:-code)?|(?:google\/)?antigravity(?:-cli)?|agy|omp|oh-my-pi|pi|pi-coding-agent)(?:\/bin|\/resources(?:\/app)?\/bin)?|applications\/(?:antigravity|claude|codex)\.app\/contents\/(?:macos|bin|resources(?:\/app)?\/bin))$/.test(
      dirPath
    )
  ) {
    return true;
  }
  if (
    /^(?:(?:\/mnt\/)?[a-z]:|\/mnt\/[a-z])\/(?:program files(?: \(x86\))?\/(?:nodejs|(?:openai\/)?codex|(?:anthropic\/)?claude(?:-code)?|(?:google\/)?antigravity(?:-cli)?|agy|omp|oh-my-pi|pi|pi-coding-agent)(?:\/bin|\/resources(?:\/app)?\/bin)?|program files\/windowsapps\/(?:openai\.codex|anthropic\.claude|google\.antigravity)[^/]*(?:\/bin|\/app(?:\/bin)?|\/resources(?:\/app)?\/bin)?|programdata\/chocolatey\/(?:bin|lib\/(?:codex|claude(?:-code)?|antigravity(?:-cli)?|omp|oh-my-pi|pi)\/tools(?:\/bin)?))$/.test(
      dirPath
    )
  ) {
    return true;
  }
  const homeMatch = dirPath.match(
    /^(?:~|\/home\/[^/]+|\/users\/[^/]+|\/root|(?:\/mnt\/)?[a-z]:\/users\/[^/]+|\/mnt\/[a-z]\/users\/[^/]+)\/(.+)$/
  );
  if (homeMatch) {
    const relDir = homeMatch[1];
    return /^(?:bin|\.bin|local\/bin|\.local\/bin|\.pi\/agent\/bin|\.omp\/bin|\.codex\/bin|\.claude\/(?:bin|local)|\.gemini\/antigravity(?:-cli)?(?:\/bin)?|\.(?:npm-global|npm-packages|bun|volta|yarn|cargo|nix-profile)\/bin|\.nvm\/versions\/node\/[^/]+\/bin|(?:\.fnm|\.local\/share\/fnm)\/node-versions\/[^/]+\/installation\/bin|(?:\.asdf|\.local\/share\/mise|scoop)\/shims|scoop\/apps\/(?:codex|claude(?:-code)?|antigravity(?:-cli)?|pi(?:-coding-agent)?|omp|oh-my-pi)\/[^/]+(?:\/bin)?|\.local\/share\/pnpm|library\/pnpm|applications\/(?:antigravity|claude|codex)\.app\/contents\/(?:macos|bin|resources(?:\/app)?\/bin)|appdata\/roaming\/npm|appdata\/local\/pnpm|appdata\/local\/(?:omp|oh-my-pi|pi|pi-coding-agent|(?:openai\/)?codex|(?:anthropic\/)?claude(?:-code)?|(?:google\/)?antigravity(?:-cli)?|agy)(?:\/bin|\/resources(?:\/app)?\/bin)?|appdata\/local\/anthropicclaude(?:\/app-[^/]+(?:\/bin|\/resources(?:\/app)?\/bin)?)?|appdata\/local\/programs\/(?:(?:openai\/)?codex|(?:anthropic\/)?claude(?:-code)?|(?:google\/)?antigravity(?:-cli)?|agy|omp|oh-my-pi|pi|pi-coding-agent)(?:\/bin|\/resources(?:\/app)?\/bin)?|appdata\/local\/microsoft\/windowsapps|appdata\/local\/microsoft\/winget\/(?:links|packages\/(?:openai\.codex|anthropic\.claude|google\.antigravity|earendil[^/]*\.pi|oh-my-pi)[^/]*(?:\/bin)?))$/.test(
      relDir
    );
  }
  return false;
}

function stripBinStem(rawNameOrPath, allowScriptExt = true) {
  if (typeof rawNameOrPath !== "string" || !rawNameOrPath.trim()) return "";
  const base = rawNameOrPath.trim().replace(/\\/g, "/").split("/").pop() || "";
  const lower = base.toLowerCase();
  if (!allowScriptExt && /\.(?:mjs|cjs|js|ts)$/i.test(lower)) return "";
  return lower.replace(/\.(?:exe|cmd|bat|ps1|mjs|cjs|js|ts)$/i, "");
}

function matchDirectAgentStem(stem) {
  if (!stem) return "";
  if (stem === "agy" || stem === "antigravity" || stem === "antigravity-cli") return "agy";
  if (stem === "claude" || stem === "claude-code") return "claude";
  if (
    stem === "codex" ||
    stem === "codex-cli" ||
    stem === "codex-tui" ||
    stem === "openai-codex" ||
    /^codex-(?:x86_64|aarch64|arm64|i686|pc|apple|unknown)(?:[-_.]|$)/.test(stem)
  ) {
    return "codex";
  }
  if (stem === "pi" || stem === "pi-coding-agent") return "pi";
  if (stem === "omp" || stem === "oh-my-pi") return "omp";
  return "";
}

function matchScriptAgentPath(rawScript) {
  if (typeof rawScript !== "string" || !rawScript.trim()) return "";
  let norm = rawScript.trim();
  if (/^file:\/\//i.test(norm)) {
    norm = norm.replace(/^file:\/\/(?:localhost)?/i, "");
    try {
      norm = decodeURIComponent(norm);
    } catch {}
    norm = norm.replace(/^\/([a-zA-Z]:[\\/])/, "$1");
  }
  norm = norm
    .replace(/\\/g, "/")
    .replace(/\/+/g, "/")
    .replace(/\/+$/, "")
    .replace(/^(?:\.\/)+/, "");
  const lower = norm.toLowerCase();
  if (!lower || /(?:^|\/)\.\.?(?:\/|$)/.test(lower)) return "";

  // 1. Deno / Bun `npm:<pkg>` specifiers (default bin or exact CLI entrypoint subpath only)
  for (const spec of AGENT_PACKAGE_SPECS) {
    const m = lower.match(spec.npmSpecRe);
    if (m) {
      return !m[1] || spec.entryRe.test(m[1]) ? spec.kind : "";
    }
  }

  // 2. Installed package directories under `node_modules/`, Deno `npm/<registry>/`, or Bun cache
  // (strictly matches known CLI entrypoints, rejecting scripts like `examples/report.js`)
  for (const spec of AGENT_PACKAGE_SPECS) {
    const m =
      lower.match(spec.nodeModulesRe) ||
      lower.match(spec.denoNpmCacheRe) ||
      lower.match(spec.bunCacheRe);
    if (m) {
      return spec.entryRe.test(m[1]) ? spec.kind : "";
    }
  }

  // 2.5. Claude Code official native installer versioned binaries (`~/.local/share/claude/versions/<ver>`)
  if (
    /^(?:~|\/home\/[^/]+|\/users\/[^/]+|\/root|(?:\/mnt\/)?[a-z]:\/users\/[^/]+|\/mnt\/[a-z]\/users\/[^/]+)\/(?:\.local\/share|appdata\/local)\/claude\/versions\/[0-9]+\.[0-9]+\.[0-9]+[^/]*$/.test(
      lower
    )
  ) {
    return "claude";
  }

  // 3. Actual installed OS / package-manager CLI shim paths (non-JS shim filenames only;
  // rejects arbitrary project `bin/codex.js` or `/workspace/proj/bin/codex`)
  const slashIdx = lower.lastIndexOf("/");
  if (slashIdx <= 0) return "";
  const dirPath = lower.slice(0, slashIdx);
  const fileName = lower.slice(slashIdx + 1);
  if (!fileName || /\.(?:mjs|cjs|js|ts)$/i.test(fileName)) return "";
  if (fileName.includes(".") && !/\.(?:exe|cmd|bat|ps1)$/i.test(fileName)) return "";
  if (!isInstalledCliShimDir(dirPath)) return "";
  return matchDirectAgentStem(stripBinStem(fileName, false));
}

function extractRuntimeEntrypointInfo(runtime, argv) {
  const valueFlags =
    runtime === "bun"
      ? BUN_VALUE_FLAGS
      : runtime === "deno"
      ? DENO_VALUE_FLAGS
      : NODE_VALUE_FLAGS;
  let consumedRunSubcmd = false;

  for (let i = 1; i < argv.length; i++) {
    const tok = String(argv[i] ?? "").trim();
    if (!tok) continue;
    if (tok === "--") {
      for (let j = i + 1; j < argv.length; j++) {
        const nextTok = String(argv[j] ?? "").trim();
        if (nextTok) return { entry: nextTok, index: j };
      }
      return { entry: "", index: -1 };
    }
    const flagName = tok.includes("=") ? tok.slice(0, tok.indexOf("=")) : tok;
    if (RUNTIME_ABORT_FLAGS.has(flagName)) return { entry: "", index: -1 };
    if ((runtime === "node" || runtime === "nodejs") && flagName === "-c") return { entry: "", index: -1 };
    if (!tok.includes("=") && valueFlags.has(tok)) {
      i += 1;
      continue;
    }
    if (tok.startsWith("-")) continue;

    if (!consumedRunSubcmd && (runtime === "bun" || runtime === "deno")) {
      if (tok === "run") {
        consumedRunSubcmd = true;
        continue;
      }
      if (runtime === "bun" && BUN_NON_AGENT_SUBCOMMANDS.has(tok)) return { entry: "", index: -1 };
      if (runtime === "deno" && DENO_NON_AGENT_SUBCOMMANDS.has(tok)) return { entry: "", index: -1 };
    }
    return { entry: tok, index: i };
  }
  return { entry: "", index: -1 };
}

function extractRuntimeEntrypoint(runtime, argv) {
  return extractRuntimeEntrypointInfo(runtime, argv).entry;
}

function resolveAgentInvocation(fgName, fgArgv) {
  const rawName = typeof fgName === "string" ? fgName.trim() : "";
  const nameStem = stripBinStem(rawName, false);
  const argv = Array.isArray(fgArgv) ? fgArgv : [];
  const arg0Raw = argv.length > 0 ? String(argv[0] ?? "").trim() : "";
  const arg0Stem = stripBinStem(arg0Raw, false);

  const runtime = JS_RUNTIME_NAMES.has(nameStem)
    ? nameStem
    : JS_RUNTIME_NAMES.has(arg0Stem)
    ? arg0Stem
    : "";
  if (runtime) {
    if (arg0Raw && !JS_RUNTIME_NAMES.has(arg0Stem)) {
      const kind = matchScriptAgentPath(arg0Raw);
      return kind ? { kind, agentArgs: argv.slice(1) } : { kind: "", agentArgs: [] };
    }
    if (argv.length >= 2) {
      const { entry, index } = extractRuntimeEntrypointInfo(runtime, argv);
      const kind = entry && index >= 1 ? matchScriptAgentPath(entry) : "";
      return kind ? { kind, agentArgs: argv.slice(index + 1) } : { kind: "", agentArgs: [] };
    }
    return { kind: "", agentArgs: [] };
  }

  const directFromName = matchDirectAgentStem(nameStem);
  const directFromArg0 = matchDirectAgentStem(arg0Stem);
  const arg0HasPath =
    arg0Raw.includes("/") ||
    arg0Raw.includes("\\") ||
    /^file:\/\//i.test(arg0Raw) ||
    /^npm:/i.test(arg0Raw);

  if (arg0HasPath) {
    const arg0PathKind = matchScriptAgentPath(arg0Raw);
    if (!arg0PathKind) return { kind: "", agentArgs: [] };
    if (directFromName && directFromName !== arg0PathKind) return { kind: "", agentArgs: [] };
    return { kind: arg0PathKind, agentArgs: argv.slice(1) };
  }

  if (directFromName) {
    if (arg0Raw && directFromArg0 !== directFromName) return { kind: "", agentArgs: [] };
    return { kind: directFromName, agentArgs: argv.slice(1) };
  }
  if (!rawName && directFromArg0) {
    return { kind: directFromArg0, agentArgs: argv.slice(1) };
  }
  return { kind: "", agentArgs: [] };
}

export function detectForegroundAgentKind(fgName, fgArgv) {
  return resolveAgentInvocation(fgName, fgArgv).kind;
}

// Strict allowlist check: only returns a non-zero PID when `foreground` positively identifies a recognized coding agent
// (rejects shells AND arbitrary foreground commands like `git status`, `vim`, `python app.py`, `node server.js`, etc.)
export function resolveConfirmedAgentPid(info, expectedAgentKind = "") {
  const fgPid = Number(info?.foreground?.pid || 0);
  if (!Number.isFinite(fgPid) || fgPid <= 0) return 0;
  const fgName = String(info?.foreground?.name || "");
  const fgArgv = Array.isArray(info?.foreground?.argv) ? info.foreground.argv : [];
  const detectedKind = detectForegroundAgentKind(fgName, fgArgv);
  if (!detectedKind) return 0;
  const expected = typeof expectedAgentKind === "string" ? expectedAgentKind.trim().toLowerCase() : "";
  if (expected && detectedKind !== expected) return 0;
  return Math.trunc(fgPid);
}

export function canApplyWatchResult(st) {
  if (st.closed || st.loading) return false;
  if (st.mode !== "markdown" && st.mode !== "codes") return false;
  if (st.reqSeqAtStart !== st.currentReqSeq) return false;
  if (!st.watchedPaneId || st.watchedPaneId !== st.activePaneIdentity) return false;
  if (st.currentResolvedPaneId !== st.watchedPaneId) return false;
  return true;
}

export function formatTurnTime(rawTime, now = new Date()) {
  if (rawTime === null || rawTime === undefined || rawTime === "") return "";
  let d = null;
  if (typeof rawTime === "number" && Number.isFinite(rawTime)) {
    d = new Date(rawTime > 1e12 ? rawTime : rawTime * 1000);
  } else {
    const s = String(rawTime).trim();
    if (!s) return "";
    if (/^\d{10,13}$/.test(s)) {
      const n = Number(s);
      d = new Date(s.length >= 13 ? n : n * 1000);
    } else {
      d = new Date(s);
    }
  }
  if (!d || Number.isNaN(d.getTime())) return "";
  const p2 = (n) => String(n).padStart(2, "0");
  const hm = `${p2(d.getHours())}:${p2(d.getMinutes())}`;
  if (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  ) {
    return hm;
  }
  return `${p2(d.getMonth() + 1)}-${p2(d.getDate())} ${hm}`;
}

export const POSIX_FG_PROBE = `
pid="$1"
case "$pid" in ''|*[!0-9]*) exit 0;; esac
tpgid=""
if [ -r "/proc/$pid/stat" ]; then
  stat_line=$(cat "/proc/$pid/stat" 2>/dev/null)
  rest="\${stat_line##*) }"
  set -- $rest
  tpgid="$6"
else
  tpgid=$(ps -o tpgid= -p "$pid" 2>/dev/null | tr -d '[:space:]')
fi
case "$tpgid" in ''|0|*[!0-9]*) exit 0;; esac
if [ "$tpgid" = "$pid" ]; then exit 0; fi
if [ -r "/proc/$tpgid/cmdline" ]; then
  pids="$tpgid"
  count=1
  for cf in /proc/"$tpgid"/task/*/children; do
    if [ -r "$cf" ]; then
      for ch in $(cat "$cf" 2>/dev/null); do
        case "$ch" in
          ''|*[!0-9]*) ;;
          *)
            if [ "$count" -lt 8 ]; then
              pids="$pids $ch"
              count=$((count + 1))
            fi
            ;;
        esac
      done
    fi
  done
  for p in $pids; do
    [ -r "/proc/$p/cmdline" ] || continue
    comm=$(cat "/proc/$p/comm" 2>/dev/null | tr -d '\\r\\n')
    cwd=$(readlink "/proc/$p/cwd" 2>/dev/null || true)
    printf 'PROC\\037%s\\037%s\\037%s\\037' "$p" "$cwd" "$comm"
    tr '\\000' '\\037' < "/proc/$p/cmdline" 2>/dev/null
    printf '\\036'
  done
else
  comm=$(ps -ww -o comm= -p "$tpgid" 2>/dev/null | tr -d '\\r\\n')
  args=$(ps -ww -o args= -p "$tpgid" 2>/dev/null | tr -d '\\r\\n')
  printf 'PS\\n%s\\n%s\\n%s\\n' "$tpgid" "$comm" "$args"
fi
`;

export function parsePosixFgProbe(stdout, expectedAgentKind, fallbackCwd = "") {
  const raw = String(stdout ?? "");
  if (!raw.trim()) return null;
  const expected = typeof expectedAgentKind === "string" ? expectedAgentKind.trim().toLowerCase() : "";
  if (raw.startsWith("PS\n")) {
    const lines = raw.split(/\r?\n/);
    const pid = Number((lines[1] || "").trim());
    const fgName = (lines[2] || "").trim();
    const fgArgv = (lines[3] || "").trim().split(/\s+/).filter(Boolean);
    if (!Number.isSafeInteger(pid) || pid <= 0 || (!fgName && fgArgv.length === 0)) return null;
    const detected = detectForegroundAgentKind(fgName, fgArgv);
    if (!detected || (expected && detected !== expected)) return null;
    return { pid, name: fgName, argv: fgArgv, cwd: String(fallbackCwd || "") };
  }
  let matched = null;
  for (const rec of raw.split("\x1e")) {
    if (!rec.startsWith("PROC\x1f")) continue;
    const fields = rec.split("\x1f");
    const pid = Number((fields[1] || "").trim());
    const procCwd = String(fields[2] || "").trim();
    const fgName = String(fields[3] || "").trim();
    const fgArgv = fields.slice(4).filter((tok) => tok.length > 0);
    if (!Number.isSafeInteger(pid) || pid <= 0 || (!fgName && fgArgv.length === 0)) continue;
    const detected = detectForegroundAgentKind(fgName, fgArgv);
    if (detected && (!expected || detected === expected)) {
      matched = { pid, name: fgName, argv: fgArgv, cwd: procCwd || String(fallbackCwd || "") };
    }
  }
  return matched;
}

export function lookupPinnedSlot(persistable, slotKey, currentProcSig, pinnedMap, ephemeralMap) {
  if (!slotKey) return { pinnedUid: "", pinnedProcInst: "" };
  if (persistable) {
    const saved = pinnedMap.get(slotKey);
    if (saved && saved.uid && saved.procInst) {
      return { pinnedUid: saved.uid, pinnedProcInst: saved.procInst };
    }
  }
  const ephem = ephemeralMap.get(slotKey);
  if (ephem && typeof ephem === "object" && ephem.uid) {
    if (currentProcSig && ephem.procSig === currentProcSig) {
      return { pinnedUid: ephem.uid, pinnedProcInst: "__EPHEMERAL__" };
    }
    ephemeralMap.delete(slotKey);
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

export function normalizeMarkdownForView(raw) {
  let text = sanitizeText(raw);
  text = text.replace(/(^|\n)\s*(?:```|~~~)mermaid\s*\n([\s\S]*?)\n\s*(?:```|~~~)(?=\n|$)/gim, "$1$2");
  return text;
}

const MAX_MATH_BLOCK_LINES = 60;

function findDisplayMathClose(lines, startIdx, closeToken) {
  const limit = Math.min(lines.length, startIdx + MAX_MATH_BLOCK_LINES);
  for (let j = startIdx; j < limit; j++) {
    const ln = lines[j];
    // Never swallow a code fence or top-level Markdown heading if a math block was left unclosed
    if (/^\s*(?:`{3,}|~{3,})/.test(ln) || /^ {0,3}#{1,6}[ \t]+\S/.test(ln)) {
      return -1;
    }
    if (closeToken === "\\]") {
      const m = /^(.*?)\\\]\s*$/.exec(ln);
      if (m) return { endIdx: j, beforeClose: m[1] };
    } else {
      const m = /^(.*?)\$\$\s*$/.exec(ln);
      if (m) return { endIdx: j, beforeClose: m[1] };
    }
  }
  return -1;
}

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
  let fenceIndent = 0;
  let fenceLang = "";
  let codeLines = [];
  let codeIndex = 0;
  let mathIndex = 0;

  const flushProse = () => {
    const txt = normalizeMarkdownForView(prose.join("\n")).trim();
    if (txt) segments.push({ kind: "md", text: txt });
    prose = [];
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (segments.length >= MAX_SEGMENTS) {
      prose.push(line);
      continue;
    }
    if (!inFence) {
      const m = /^(\s*)(`{3,}|~{3,})\s*([^\s`~]*).*$/.exec(line);
      if (m) {
        flushProse();
        inFence = true;
        fenceIndent = m[1].replace(/\t/g, "    ").length;
        fenceChar = m[2][0] === "~" ? "~" : "`";
        fenceLen = m[2].length;
        fenceLang = (m[3] || "text").replace(/[^a-zA-Z0-9_+#.-]/g, "") || "text";
        codeLines = [];
        continue;
      }

      // Single-line display math: \[ ... \] or $$ ... $$
      const singleBracket = /^\s*\\\[(.+?)\\\]\s*$/.exec(line);
      if (singleBracket && !singleBracket[1].includes("\\[") && !singleBracket[1].includes("\\]")) {
        const tex = singleBracket[1].trim();
        if (tex) {
          flushProse();
          mathIndex += 1;
          segments.push({ kind: "math", index: mathIndex, tex });
          continue;
        }
      }
      const singleDollar = /^\s*\$\$(.+?)\$\$\s*$/.exec(line);
      if (singleDollar && !singleDollar[1].includes("$$")) {
        const tex = singleDollar[1].trim();
        if (tex) {
          flushProse();
          mathIndex += 1;
          segments.push({ kind: "math", index: mathIndex, tex });
          continue;
        }
      }

      // Multi-line display math: \[ ... \n ... \]
      const openBracket = /^\s*\\\[(.*)$/.exec(line);
      if (openBracket && !openBracket[1].includes("\\]")) {
        const found = findDisplayMathClose(lines, i + 1, "\\]");
        if (found !== -1) {
          const bodyLines = [];
          if (openBracket[1].trim()) bodyLines.push(openBracket[1]);
          for (let j = i + 1; j < found.endIdx; j++) bodyLines.push(lines[j]);
          if (found.beforeClose.trim()) bodyLines.push(found.beforeClose);
          const tex = bodyLines.join("\n").trim();
          if (tex) {
            flushProse();
            mathIndex += 1;
            segments.push({ kind: "math", index: mathIndex, tex });
            i = found.endIdx;
            continue;
          }
        }
      }

      // Multi-line display math: $$ ... \n ... $$
      const openDollar = /^\s*\$\$(.*)$/.exec(line);
      if (openDollar && !openDollar[1].includes("$$")) {
        const found = findDisplayMathClose(lines, i + 1, "$$");
        if (found !== -1) {
          const bodyLines = [];
          if (openDollar[1].trim()) bodyLines.push(openDollar[1]);
          for (let j = i + 1; j < found.endIdx; j++) bodyLines.push(lines[j]);
          if (found.beforeClose.trim()) bodyLines.push(found.beforeClose);
          const tex = bodyLines.join("\n").trim();
          if (tex) {
            flushProse();
            mathIndex += 1;
            segments.push({ kind: "math", index: mathIndex, tex });
            i = found.endIdx;
            continue;
          }
        }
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
        fenceIndent = 0;
        codeLines = [];
      } else {
        if (fenceIndent > 0) {
          let rem = fenceIndent;
          let k = 0;
          while (k < line.length && rem > 0) {
            if (line[k] === " ") {
              k += 1;
              rem -= 1;
            } else if (line[k] === "\t") {
              k += 1;
              rem = Math.max(0, rem - 4);
            } else {
              break;
            }
          }
          codeLines.push(line.slice(k));
        } else {
          codeLines.push(line);
        }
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

export function extractLinkReferenceDefs(segments) {
  const defs = [];
  const seen = new Set();
  const defRe = /^ {0,3}\[([^\]\n]+)\]:[ \t]*\S+.*$/;
  for (const seg of segments || []) {
    if (!seg || seg.kind !== "md" || typeof seg.text !== "string") continue;
    for (const line of seg.text.split("\n")) {
      const m = defRe.exec(line);
      if (m) {
        const key = m[1].trim().toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          defs.push(line.trim());
        }
      }
    }
  }
  return defs.join("\n");
}

export function chunkProseForScroll(mdText, linkRefFooter = "") {
  const clean = typeof mdText === "string" ? mdText.trim() : "";
  if (!clean) return [];
  if (clean.length < 320) return [clean];

  const lines = clean.split("\n");
  const chunks = [];
  let buf = [];
  let bufChars = 0;

  const flush = () => {
    let txt = buf.join("\n").trim();
    buf = [];
    bufChars = 0;
    if (!txt) return;
    if (linkRefFooter && txt.includes("]") && !txt.includes(linkRefFooter)) {
      txt = `${txt}\n\n${linkRefFooter}`;
    }
    chunks.push(txt);
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const isTopHeading = /^ {0,3}#{1,6}[ \t]+\S/.test(line);
    const isThematicBreak =
      i > 0 &&
      lines[i - 1].trim() === "" &&
      /^ {0,3}(?:-\s*-\s*-[- \t]*|\*\s*\*\s*\*[* \t]*)$/.test(line);

    if ((isTopHeading || isThematicBreak) && bufChars >= 220 && chunks.length < 48) {
      flush();
    }
    buf.push(line);
    bufChars += line.length + 1;
  }
  flush();
  return chunks.length > 0 ? chunks : [clean];
}

export function pickRestoreChildIndex(childHeights, targetScrollY, viewportH, padTop = 14, gap = 12) {
  const count = Array.isArray(childHeights) ? childHeights.length : 0;
  if (count <= 1 || !(Number(targetScrollY) > 36)) return -1;

  const vH = Number(viewportH) > 40 ? Number(viewportH) : 480;
  const fallbackH = 140;
  let cursorY = padTop;
  const botYs = new Array(count);
  for (let i = 0; i < count; i++) {
    const h = Number(childHeights[i]) > 4 ? Number(childHeights[i]) : fallbackH;
    cursorY += h;
    botYs[i] = cursorY;
    if (i + 1 < count) cursorY += gap;
  }
  const totalH = cursorY + padTop;
  if (targetScrollY + vH >= totalH - 24) {
    return count - 1;
  }

  // ScrollHandle.scroll_to_item(idx) from offset 0 scrolls downward just enough so child[idx]'s
  // bottom edge enters the bottom of the viewport, setting offset.y ≈ botYs[idx] - vH.
  const wantBottom = targetScrollY + vH;
  let bestIdx = 1;
  let bestDist = Infinity;
  for (let i = 1; i < count; i++) {
    const dist = Math.abs(botYs[i] - wantBottom);
    if (dist < bestDist) {
      bestDist = dist;
      bestIdx = i;
    }
  }
  return bestIdx;
}

export function reconcileTurnsOnRefresh({
  prevTurns = [],
  nextTurns = [],
  prevTurnIdx = 0,
  manual = false,
  isScrolledDown = false,
  prevHasUnread = false,
} = {}) {
  const nextLen = Array.isArray(nextTurns) ? nextTurns.length : 0;
  if (nextLen === 0) {
    return { turnIdx: 0, hasUnreadLatest: false, resetScrollToTop: false };
  }
  if (manual) {
    return {
      turnIdx: 0,
      hasUnreadLatest: false,
      resetScrollToTop: prevTurnIdx > 0,
    };
  }
  const prevLen = Array.isArray(prevTurns) ? prevTurns.length : 0;
  if (prevLen === 0) {
    return {
      turnIdx: Math.min(Math.max(0, prevTurnIdx), nextLen - 1),
      hasUnreadLatest: false,
      resetScrollToTop: false,
    };
  }

  const prevHead = prevTurns[0];
  const nextHead = nextTurns[0];
  const headSamePrefix =
    prevHead?.time === nextHead?.time &&
    String(prevHead?.text || "").slice(0, 64) === String(nextHead?.text || "").slice(0, 64);
  const headTrulyNew =
    !headSamePrefix && String(prevHead?.text || "") !== String(nextHead?.text || "");

  const safePrevIdx = Math.min(Math.max(0, prevTurnIdx), prevLen - 1);
  const holdingPosition = safePrevIdx > 0 || Boolean(isScrolledDown);
  if (!holdingPosition) {
    return { turnIdx: 0, hasUnreadLatest: false, resetScrollToTop: false };
  }

  const targetTurn = prevTurns[safePrevIdx];
  const targetPrefix = String(targetTurn?.text || "").slice(0, 64);
  let keepIdx = nextTurns.findIndex(
    (item) =>
      item?.time === targetTurn?.time && String(item?.text || "").slice(0, 64) === targetPrefix
  );
  if (keepIdx < 0 && targetPrefix) {
    keepIdx = nextTurns.findIndex(
      (item) => String(item?.text || "").slice(0, 64) === targetPrefix
    );
  }
  const nextIdx = keepIdx >= 0 ? keepIdx : Math.min(safePrevIdx, nextLen - 1);
  const hasUnreadLatest = nextIdx > 0 && (Boolean(prevHasUnread) || headTrulyNew);
  return {
    turnIdx: nextIdx,
    hasUnreadLatest,
    resetScrollToTop: false,
  };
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

export function parseSemverTag(raw) {
  if (typeof raw !== "string") return null;
  const s = raw.trim().replace(/\^\{\}$/, "");
  if (!s) return null;
  const tail = s.includes("/") ? s.slice(s.lastIndexOf("/") + 1) : s;
  const m = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/.exec(tail);
  if (!m) return null;
  const major = Number(m[1]);
  const minor = Number(m[2]);
  const patch = Number(m[3]);
  const prerelease = m[4] || "";
  return {
    major,
    minor,
    patch,
    prerelease,
    version: `${major}.${minor}.${patch}${prerelease ? `-${prerelease}` : ""}`,
  };
}

export function compareSemver(a, b) {
  const pa = typeof a === "object" && a !== null ? a : parseSemverTag(String(a ?? ""));
  const pb = typeof b === "object" && b !== null ? b : parseSemverTag(String(b ?? ""));
  if (!pa && !pb) return 0;
  if (!pa) return -1;
  if (!pb) return 1;
  for (const k of ["major", "minor", "patch"]) {
    if (pa[k] !== pb[k]) return pa[k] > pb[k] ? 1 : -1;
  }
  if (pa.prerelease === pb.prerelease) return 0;
  if (!pa.prerelease) return 1;
  if (!pb.prerelease) return -1;
  const aParts = pa.prerelease.split(".");
  const bParts = pb.prerelease.split(".");
  const len = Math.max(aParts.length, bParts.length);
  for (let i = 0; i < len; i++) {
    const x = aParts[i];
    const y = bParts[i];
    if (x === undefined) return -1;
    if (y === undefined) return 1;
    if (x === y) continue;
    const xNum = /^\d+$/.test(x);
    const yNum = /^\d+$/.test(y);
    if (xNum && yNum) return Number(x) > Number(y) ? 1 : -1;
    if (xNum !== yNum) return xNum ? -1 : 1;
    return x > y ? 1 : -1;
  }
  return 0;
}

export function pickNewestVersion(candidates) {
  if (!Array.isArray(candidates)) return "";
  let best = null;
  for (const raw of candidates) {
    if (typeof raw !== "string" || raw.endsWith("^{}")) continue;
    const parsed = parseSemverTag(raw);
    if (parsed && (!best || compareSemver(parsed, best) > 0)) {
      best = parsed;
    }
  }
  return best ? best.version : "";
}

export function extractLatestTagFromLsRemote(stdout) {
  const tags = [];
  for (const line of String(stdout ?? "").split(/\r?\n/)) {
    const m = /\brefs\/tags\/([^\s]+)$/.exec(line.trim());
    if (m && !m[1].endsWith("^{}")) {
      tags.push(m[1]);
    }
  }
  return pickNewestVersion(tags);
}

function shortTurnHash(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

export default class FolioReader extends View {
  init(_props, cx) {
    this.lang = detectDefaultLang();
    this.mode = "markdown"; // "markdown" | "codes" | "terminal"
    this.updateState = "idle"; // "idle" | "checking" | "latest" | "available" | "copied" | "error"
    this.latestVersion = "";
    this.turns = [];
    this.turnIdx = 0;
    this.hasUnreadLatest = false;
    this.sourceLabel = I18N[this.lang].detecting;
    this.loading = false;
    this.error = null;
    this.copiedKey = null;
    this.rev = 1;
    this.themeRev = 1;
    this.reqSeq = 0;
    this.closed = false;
    this.hostTabId = "";
    this.isHostTabActive = true;
    this.wasHostTabActive = true;
    this.anchoredTerminal = "";
    this.activePaneIdentity = "";
    this.activeProcSig = "";
    this.procWatchRunning = false;
    this.procWatchInFlight = false;
    this.workingPollTick = 0;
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
    this.mermaidCache = new Map();
    this.mermaidCardMode = new Map();
    this.mathCache = new Map();
    this.mathCardMode = new Map();
    this.inlineMmdPan = new Map();
    this.inlineMmdDrag = null;
    this.inlineLastDragMoved = false;
    this.savedScrollY = 0;
    this.scrollVpH = 0;
    this.childHeights = [];
    this.pendingScrollRestoreY = 0;
    this.pendingScrollToTop = false;
    this.scrollRestoreScheduled = false;
    this.viewerIdx = activeMermaidViewerState?.activeIdx ?? 0;
    this.viewerZoom = activeMermaidViewerState?.savedZoom ?? 1.0;
    this.viewerTab = activeMermaidViewerState?.savedTab ?? "preview";
    this.viewerPanX = activeMermaidViewerState?.savedPanX ?? 24;
    this.viewerPanY = activeMermaidViewerState?.savedPanY ?? 24;
    this.viewerNeedsCenter = activeMermaidViewerState?.savedPanX === undefined;
    this.viewerVpW = 0;
    this.viewerVpH = 0;
    this.viewerDrag = null;
    this.pendingThemeSig = "";
    this.failedThemeSig = "";
    this.handle = cx.focus_handle();
    this.scroll =
      !checking() && typeof ScrollHandle?.new === "function" ? ScrollHandle.new() : null;

    if (checking()) return;

    this.ensureGpuiBaseThemeSynced(cx, this.currentPalette(Boolean(props()?.overlay)));

    if (props()?.mermaidViewer) {
      this.handle.focus();
      return;
    }

    if (props()?.overlay) {
      this.handle.focus();
    }

    const initTarget = this.resolveTarget();
    const initPaneId = this.makePaneIdentity(initTarget);
    const hydrated = this.hydrateReadingState(initPaneId);
    if (hydrated) {
      this.scheduleScrollWork(cx);
      this.refresh(cx, false);
    } else {
      this.refresh(cx, true);
    }
    this.ensureProcessWatch(cx);
  }

  makePaneIdentity(target) {
    return `${target?.machine ?? "local"}|${target?.terminal ?? ""}|${target?.agentKind ?? ""}|${normPathKey(target?.cwd)}`;
  }

  captureScrollMetrics() {
    if (!this.scroll || checking()) return this.savedScrollY;
    try {
      const off = this.scroll.offset?.();
      const vp = this.scroll.viewport_size?.();
      if (vp && Number(vp.height) > 0) {
        this.scrollVpH = Number(vp.height);
      }
      if (off && Number.isFinite(off.y)) {
        if ((vp && Number(vp.height) > 0) || off.y > 0) {
          this.savedScrollY = Math.max(0, Number(off.y));
        }
      }
    } catch {}
    return this.savedScrollY;
  }

  isScrolledDown() {
    const y = this.captureScrollMetrics();
    return y > 72;
  }

  saveReadingState(paneIdentityOverride = "") {
    if (checking() || this.mode === "terminal") return;
    const key = paneIdentityOverride || this.activePaneIdentity;
    if (!key || this.turns.length === 0) return;
    this.captureScrollMetrics();
    const snap = {
      turns: this.turns,
      turnIdx: this.turnIdx,
      mode: this.mode,
      sessionId: this.sessionId,
      sessionUid: this.sessionUid,
      boundBy: this.boundBy,
      sourceLabel: this.sourceLabel,
      scrollY: this.savedScrollY,
      hasUnreadLatest: this.hasUnreadLatest,
      mermaidCardModeEntries: Array.from(this.mermaidCardMode.entries()).slice(-40),
      inlineMmdPanEntries: Array.from(this.inlineMmdPan.entries()).slice(-40),
      updatedAt: Date.now(),
    };
    putReadingCache(key, snap);
    if (this.sessionUid) {
      putReadingCache(`uid:${this.sessionUid}`, snap);
    }
  }

  hydrateReadingState(paneId) {
    if (!paneId) return false;
    const snap = READING_STATE_CACHE.get(paneId);
    if (!snap || !Array.isArray(snap.turns) || snap.turns.length === 0) return false;
    this.activePaneIdentity = paneId;
    this.turns = snap.turns;
    this.turnIdx = Math.min(Math.max(0, Number(snap.turnIdx) || 0), snap.turns.length - 1);
    this.mode = snap.mode === "codes" ? "codes" : "markdown";
    this.sessionId = snap.sessionId || "";
    this.sessionUid = snap.sessionUid || "";
    this.boundBy = snap.boundBy || "";
    this.sourceLabel = snap.sourceLabel || this.sourceLabel;
    this.hasUnreadLatest = Boolean(snap.hasUnreadLatest) && this.turnIdx > 0;
    this.savedScrollY = Math.max(0, Number(snap.scrollY) || 0);
    this.pendingScrollRestoreY = this.savedScrollY;
    this.error = null;
    if (Array.isArray(snap.mermaidCardModeEntries)) {
      this.mermaidCardMode = new Map(snap.mermaidCardModeEntries);
    }
    if (Array.isArray(snap.inlineMmdPanEntries)) {
      this.inlineMmdPan = new Map(snap.inlineMmdPanEntries);
    }
    return true;
  }

  applyPendingScrollNow() {
    if (!this.scroll || checking()) return;
    if (this.pendingScrollToTop) {
      this.pendingScrollToTop = false;
      this.pendingScrollRestoreY = 0;
      this.savedScrollY = 0;
      try {
        this.scroll.scroll_to_item?.(0);
      } catch {}
      return;
    }
    if (this.pendingScrollRestoreY > 36 && this.childHeights.length > 1) {
      let curY = 0;
      let vpH = this.scrollVpH;
      try {
        const off = this.scroll.offset?.();
        const vp = this.scroll.viewport_size?.();
        if (off && Number.isFinite(off.y)) curY = off.y;
        if (vp && Number(vp.height) > 0) vpH = Number(vp.height);
      } catch {}
      if (curY <= 8) {
        const idx = pickRestoreChildIndex(this.childHeights, this.pendingScrollRestoreY, vpH);
        if (idx > 0) {
          try {
            this.scroll.scroll_to_item?.(idx);
          } catch {}
        }
      }
      if (vpH > 40) {
        this.pendingScrollRestoreY = 0;
      }
    }
  }

  scheduleScrollWork(cx) {
    if (!this.scroll || checking() || this.scrollRestoreScheduled) return;
    if (!this.pendingScrollToTop && !(this.pendingScrollRestoreY > 36)) return;
    this.scrollRestoreScheduled = true;
    cx.timer.after(32, (cx2) => {
      this.scrollRestoreScheduled = false;
      if (this.closed) return;
      this.applyPendingScrollNow();
      cx2.notify();
    });
  }

  jumpToTurn(cx, nextTurnIdx) {
    const clamped = Math.min(Math.max(0, nextTurnIdx), Math.max(0, this.turns.length - 1));
    if (clamped === this.turnIdx && !this.hasUnreadLatest) return;
    this.turnIdx = clamped;
    if (clamped === 0) {
      this.hasUnreadLatest = false;
    }
    this.savedScrollY = 0;
    this.pendingScrollRestoreY = 0;
    this.pendingScrollToTop = true;
    this.childHeights = [];
    this.rev += 1;
    this.applyPendingScrollNow();
    this.scheduleScrollWork(cx);
    this.saveReadingState();
    cx.notify();
  }

  currentPalette(isOverlay = Boolean(props()?.overlay)) {
    return resolveFolioPalette(theme(), {
      isOverlay,
      appearance: settings()?.appearance,
    });
  }

  applyGpuiBaseThemeNow(cx, palette) {
    if (typeof set_theme !== "function") return false;
    try {
      const existing = typeof cx?.theme === "function" ? cx.theme() : null;
      set_theme(buildGpuiBaseThemeSpec(palette, existing));
      activeGpuiBaseThemeSig = palette.sig;
      return true;
    } catch {
      return false;
    }
  }

  ensureGpuiBaseThemeSynced(cx, palette) {
    if (checking() || this.closed || !palette) return;
    let baseFg = "";
    let baseAccent = "";
    try {
      const bt = typeof cx?.theme === "function" ? cx.theme() : null;
      if (typeof bt?.foreground === "string") baseFg = bt.foreground.toLowerCase();
      if (typeof bt?.accent === "string") baseAccent = bt.accent.toLowerCase();
    } catch {}
    const inSync =
      activeGpuiBaseThemeSig === palette.sig &&
      (!baseFg || baseFg === palette.fg.toLowerCase()) &&
      (!baseAccent || baseAccent === palette.inlineBg.toLowerCase());
    if (inSync || this.pendingThemeSig === palette.sig || this.failedThemeSig === palette.sig) {
      return;
    }

    if (this.applyGpuiBaseThemeNow(cx, palette)) {
      this.pendingThemeSig = "";
      this.failedThemeSig = "";
      return;
    }

    this.pendingThemeSig = palette.sig;
    cx.spawn(async (cx2) => {
      if (this.closed) return;
      const latest = this.currentPalette(Boolean(props()?.overlay));
      if (this.applyGpuiBaseThemeNow(cx2, latest)) {
        this.pendingThemeSig = "";
        this.failedThemeSig = "";
        this.themeRev += 1;
        this.rev += 1;
        cx2.notify();
        return;
      }
      cx2.timer.after(1, (cx3) => {
        if (this.closed) return;
        const latest2 = this.currentPalette(Boolean(props()?.overlay));
        this.pendingThemeSig = "";
        if (this.applyGpuiBaseThemeNow(cx3, latest2)) {
          this.failedThemeSig = "";
          this.themeRev += 1;
          this.rev += 1;
          cx3.notify();
        } else {
          this.failedThemeSig = latest2.sig;
        }
      });
    });
  }

  async close() {
    if (!props()?.mermaidViewer) {
      this.saveReadingState();
    }
    this.closed = true;
    this.reqSeq += 1;
    try {
      this.scroll?.release?.();
    } catch {}
    this.scroll = null;
    const p = props();
    if (p?.mermaidViewer && activeMermaidViewerState?.overlayId === p?.overlay) {
      activeMermaidViewerState.overlayId = "";
    }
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
    this.themeRev += 1;
    this.rev += 1;
    cx.notify();
  }

  async fetchRemoteLatestVersion() {
    // 1. Anonymous read-only HTTPS git ls-remote (no login/token, no REST API rate limit, uses system Git proxy)
    try {
      const gitRes = await exec(
        "git",
        [
          "-c",
          "credential.interactive=never",
          "-c",
          "core.askPass=",
          "-c",
          "http.lowSpeedLimit=1000",
          "-c",
          "http.lowSpeedTime=6",
          "ls-remote",
          "--tags",
          "--refs",
          `${FOLIO_REPO_URL}.git`,
        ],
        { timeout: 7000 }
      );
      if (gitRes?.code === 0 && gitRes.stdout) {
        const ver = extractLatestTagFromLsRemote(gitRes.stdout);
        if (ver) return ver;
      }
    } catch {}

    // 2. Fallback: GitHub public /releases/latest redirect (no login/token, does not consume REST API quota)
    if (typeof fetch === "function") {
      try {
        const res = await fetch(`${FOLIO_REPO_URL}/releases/latest`, { method: "GET" });
        const m = /\/releases\/tag\/([^/?#]+)$/.exec(String(res?.url || ""));
        const parsed = m ? parseSemverTag(decodeURIComponent(m[1])) : null;
        if (parsed) return parsed.version;
      } catch {}

      // 3. Fallback: GitHub public /tags endpoint for environments without git
      try {
        const res2 = await fetch("https://api.github.com/repos/humertank0/herdr-folio/tags?per_page=20", {
          method: "GET",
          headers: { Accept: "application/vnd.github+json" },
        });
        if (res2?.ok) {
          const data = await res2.json();
          if (Array.isArray(data)) {
            const ver = pickNewestVersion(data.map((item) => item?.name));
            if (ver) return ver;
          }
        }
      } catch {}
    }

    return "";
  }

  onVersionClick(cx) {
    if (this.updateState === "checking") return;
    if (this.updateState === "available") {
      cx.write_to_clipboard(
        `Read ~/.config/herdr-app/AGENTS.md, then update this mod to the latest release: ${FOLIO_REPO_URL}`
      );
      this.updateState = "copied";
      cx.notify();
      cx.timer.after(2600, (cx2) => {
        if (!this.closed && this.updateState === "copied") {
          this.updateState = "available";
          cx2.notify();
        }
      });
      return;
    }

    this.updateState = "checking";
    cx.notify();
    cx.spawn(async (cx2) => {
      const remoteVer = await this.fetchRemoteLatestVersion();
      if (this.closed) return;
      if (!remoteVer) {
        this.updateState = "error";
        cx2.notify();
        cx2.timer.after(2800, (cx3) => {
          if (!this.closed && this.updateState === "error") {
            this.updateState = "idle";
            cx3.notify();
          }
        });
        return;
      }
      this.latestVersion = remoteVer;
      if (compareSemver(remoteVer, FOLIO_VERSION) > 0) {
        this.updateState = "available";
        cx2.notify();
      } else {
        this.updateState = "latest";
        cx2.notify();
        cx2.timer.after(2800, (cx3) => {
          if (!this.closed && this.updateState === "latest") {
            this.updateState = "idle";
            cx3.notify();
          }
        });
      }
    });
  }

  resolveTarget() {
    const f = focused();
    const allPanes = panes();
    const allSpaces = spaces();
    const allAgents = agents();
    const allTerms = terminals();
    const activeSpace = allSpaces.find((s) => s.active);
    const isOverlay = Boolean(props()?.overlay);
    const ownPaneId = props()?.pane || "";
    const seedTerminal = !isOverlay && !this.anchoredTerminal ? lastSplitSeedTerminal : "";
    const seedTabId =
      !isOverlay && !this.hostTabId ? (props()?.hostTab || lastSplitSeedTab || "") : "";
    if (seedTerminal) lastSplitSeedTerminal = "";
    if (seedTabId && lastSplitSeedTab === seedTabId) lastSplitSeedTab = "";

    const { targetPane, anchoredTerminal, hostTabId, isHostTabActive } = selectTargetTerminal({
      isOverlay,
      ownPaneId,
      lockedTabId: !isOverlay ? this.hostTabId : "",
      seedTabId,
      focusedInfo: f,
      allPanes,
      allSpaces,
      allAgents,
      allTerms,
      prevAnchoredTerminal: this.anchoredTerminal,
      seedTerminal,
    });
    this.anchoredTerminal = anchoredTerminal;
    if (!isOverlay && hostTabId && !this.hostTabId) {
      this.hostTabId = hostTabId;
    }
    this.isHostTabActive = isHostTabActive;

    const terminal = targetPane?.terminal ?? (isOverlay ? f?.terminal ?? null : null);
    const machineFromTerm = terminal && terminal.includes("/") ? terminal.split("/")[0] : null;
    const hostSpace =
      !isOverlay && this.hostTabId
        ? allSpaces.find((s) => Array.isArray(s.tabs) && s.tabs.some((tb) => tb.id === this.hostTabId))
        : null;
    const machine = machineFromTerm ?? hostSpace?.machine ?? activeSpace?.machine ?? null;
    const agentObj = terminal ? allAgents.find((a) => a.address === terminal) : null;
    const termObj = terminal ? allTerms.find((x) => x.address === terminal) : null;
    const agentKind = normalizeAgentKind(
      targetPane?.app ?? agentObj?.app ?? termObj?.agent,
      targetPane?.program?.key ?? agentObj?.program?.key ?? termObj?.program?.key
    );
    const cwd = targetPane?.cwd || termObj?.cwd || (isOverlay ? f?.cwd : "") || "";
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

    return {
      terminal,
      paneId: targetPane?.pane ?? "",
      hostTabId: this.hostTabId || hostTabId || "",
      isHostTabActive,
      machine,
      agentKind,
      cwd,
      status,
      seq,
      peerCount,
    };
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
      if (this.closed || checking() || herdrWindow()?.visible === false) {
        this.procWatchRunning = false;
        return;
      }
      cxTimer.timer.after(2000, (cxNext) => {
        if (this.closed || checking() || herdrWindow()?.visible === false) {
          this.procWatchRunning = false;
          return;
        }
        const target = this.resolveTarget();
        const isOffscreenSplit = !props()?.overlay && !target.isHostTabActive;
        if (!isOffscreenSplit && this.turns.length > 0 && this.mode !== "terminal") {
          this.saveReadingState();
        }
        if (
          !isOffscreenSplit &&
          !this.loading &&
          !this.procWatchInFlight &&
          this.mode !== "terminal"
        ) {
          if (target.terminal && target.agentKind && !this.isMachineUnavailable(target.machine)) {
            if (target.status === "working") {
              this.workingPollTick += 1;
              if (this.workingPollTick % 2 === 0) {
                this.refresh(cxNext, false);
                step(cxNext);
                return;
              }
            } else {
              this.workingPollTick = 0;
            }
            const reqSeqAtStart = this.reqSeq;
            const watchedTerminal = target.terminal;
            const watchedKind = target.agentKind;
            const watchedPaneId = this.makePaneIdentity(target);
            this.procWatchInFlight = true;
            cxNext.spawn(async (cxAsync) => {
              try {
                const pInfo = await this.inspectTerminalProcess(watchedTerminal, watchedKind, target.machine);
                if (herdrWindow()?.visible === false) return;
                const nowTarget = this.resolveTarget();
                if (!props()?.overlay && !nowTarget.isHostTabActive) return;
                const currentResolvedPaneId = this.makePaneIdentity(nowTarget);
                if (
                  !canApplyWatchResult({
                    closed: this.closed,
                    loading: this.loading,
                    mode: this.mode,
                    reqSeqAtStart,
                    currentReqSeq: this.reqSeq,
                    watchedPaneId,
                    activePaneIdentity: this.activePaneIdentity,
                    currentResolvedPaneId,
                  })
                ) {
                  return;
                }
                const sig = this.buildProcSig(nowTarget, pInfo);
                if (this.activeProcSig && sig !== this.activeProcSig) {
                  this.ephemeralPins.clear();
                  this.turns = [];
                  this.turnIdx = 0;
                  this.hasUnreadLatest = false;
                  this.savedScrollY = 0;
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
    return `${target.machine ?? "local"}|${target.terminal ?? ""}|ag:${procInfo.agentPid}|fg:${procInfo.fgPid}:${procInfo.fgName}|root:${procInfo.rootPid}|c:${procInfo.termCreatedMs}|h:${procInfo.argvHint}|d:${effCwd}`;
  }

  async inspectTerminalProcess(terminalAddr, expectedAgentKind = "", machine = null) {
    if (!terminalAddr) {
      return { agentPid: 0, fgPid: 0, rootPid: 0, fgName: "", termCreatedMs: 0, argvHint: "", fgCwd: "" };
    }
    try {
      const r = await hc(["get", "--json", terminalAddr]);
      if (r?.code === 0 && r.stdout) {
        const info = JSON.parse(r.stdout);
        const rootPid = Number(info?.pid || 0);
        if (
          expectedAgentKind &&
          !info.foreground &&
          Number.isSafeInteger(rootPid) &&
          rootPid > 0 &&
          info.cwd?.startsWith("/")
        ) {
          try {
            const opts = machine ? { on: machine, timeout: 2500 } : { timeout: 2500 };
            const probe = await exec("sh", ["-c", POSIX_FG_PROBE, "sh", String(rootPid)], opts);
            if (probe?.code === 0 && probe.stdout) {
              const recovered = parsePosixFgProbe(probe.stdout, expectedAgentKind, String(info.cwd || ""));
              if (recovered) {
                info.foreground = recovered;
              }
            }
          } catch {
            // The existing workspace picker still works without Linux procfs.
          }
        }
        const agentPid = resolveConfirmedAgentPid(info, expectedAgentKind);
        const fgPid = Number(info?.foreground?.pid || 0);
        const fgName = String(info?.foreground?.name || "");
        const termCreatedMs = Number(info?.created_ms || 0);
        // Keep parsing the foreground argv when the host cannot expose a usable
        // PID.  WSL and resumed TUI processes can still provide an explicit
        // `codex resume <id>` or `omp --restore <file>` selector in argv.
        const fgArgv = Array.isArray(info?.foreground?.argv) ? info.foreground.argv : [];
        const matchesAgent = detectForegroundAgentKind(fgName, fgArgv) === expectedAgentKind;
        const argvHint = matchesAgent ? extractArgvSessionHint(fgArgv, fgName) : "";
        const fgCwd = String(info?.foreground?.cwd || "");
        return {
          agentPid,
          fgPid: Number.isFinite(fgPid) && fgPid > 0 ? Math.trunc(fgPid) : 0,
          rootPid: Number.isFinite(rootPid) && rootPid > 0 ? Math.trunc(rootPid) : 0,
          fgName,
          termCreatedMs: Number.isFinite(termCreatedMs) && termCreatedMs > 0 ? Math.trunc(termCreatedMs) : 0,
          argvHint,
          fgCwd,
        };
      }
    } catch {}
    return { agentPid: 0, fgPid: 0, rootPid: 0, fgName: "", termCreatedMs: 0, argvHint: "", fgCwd: "" };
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
    // Strictly pass confirmed foreground agentPid ONLY (never a persistent shell rootPid)
    const confirmedPid = procInfo.agentPid || 0;
    const posArgs = [kind, effectiveCwd, String(confirmedPid), safeHint, safeUid, safeInst];

    const opts = target.machine ? { on: target.machine, timeout: 8000 } : { timeout: 8000 };
    const pyScript = buildPyExtractor(kind);
    const nodeScript = buildNodeExtractor(kind);
    const pyArgs = ["-c", pyScript, "--", ...posArgs];
    const nodeArgs = ["--no-warnings", "-e", nodeScript, "--", ...posArgs];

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

    const errs = [];
    for (const [cmd, args] of runners) {
      if (this.closed) return { ok: false, reason: "closed", turns: [], candidates: [] };
      try {
        const res = await exec(cmd, args, opts);
        const out = (res?.stdout || "").trim();
        if (res?.code === 0 && out.startsWith("{")) {
          return JSON.parse(out);
        }
        const detail = String(res?.stderr || out || "").trim().slice(0, 140);
        errs.push(`${cmd} (exit ${res?.code ?? "?"})${detail ? `: ${detail}` : ""}`);
      } catch (err) {
        errs.push(`${cmd}: ${String(err?.message || err).slice(0, 140)}`);
      }
    }
    return {
      ok: false,
      reason: "exec_error",
      error: errs.join(" | ") || "No Python/Node runtime available",
      turns: [],
      candidates: [],
    };
  }

  clearStaleStateOnPaneSwitch(paneIdentity) {
    if (this.activePaneIdentity && this.activePaneIdentity !== paneIdentity) {
      this.saveReadingState(this.activePaneIdentity);
      this.ephemeralPins.clear();
      this.turns = [];
      this.turnIdx = 0;
      this.hasUnreadLatest = false;
      this.savedScrollY = 0;
      this.pendingScrollRestoreY = 0;
      this.childHeights = [];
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
      this.hydrateReadingState(paneIdentity);
    }
    this.activePaneIdentity = paneIdentity;
  }

  refresh(cx, manual = true) {
    if (checking() || this.closed) return;
    const L = this.L();
    const target = this.resolveTarget();
    if (!props()?.overlay && !target.isHostTabActive && this.turns.length > 0 && !manual) {
      return;
    }
    const paneIdentity = this.makePaneIdentity(target);
    const hadCachedSwitch =
      this.activePaneIdentity &&
      this.activePaneIdentity !== paneIdentity &&
      READING_STATE_CACHE.has(paneIdentity);

    const myReq = ++this.reqSeq;

    // Save outgoing pane state & synchronously drop/hydrate on genuine pane switch
    this.clearStaleStateOnPaneSwitch(paneIdentity);
    if (hadCachedSwitch) {
      manual = false;
      this.scheduleScrollWork(cx);
    }
    if (this.mode === "terminal") {
      this.activeProcSig = "";
    }
    const effectiveNextKey = `${paneIdentity}|${this.activeProcSig}|${target.status}|${target.seq}|${target.peerCount}`;
    this.lastTargetKey = effectiveNextKey;
    this.pendingReactiveKey = effectiveNextKey;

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
          this.hasUnreadLatest = false;
          this.sessionId = "";
          this.sessionCandidates = [];
          this.pickingSession = false;
          this.sourceLabel = `${target.machine ?? L2.localWin} · ${target.terminal} ${L2.termClean}`;
          this.error = clamped.text ? null : L2.empty;
        } else {
          const procInfo = await this.inspectTerminalProcess(target.terminal, target.agentKind, target.machine);
          if (this.closed || myReq !== this.reqSeq) return;
          const procSig = this.buildProcSig(target, procInfo);
          if (this.activeProcSig && this.activeProcSig !== procSig) {
            this.ephemeralPins.clear();
            this.turns = [];
            this.turnIdx = 0;
            this.hasUnreadLatest = false;
            this.savedScrollY = 0;
            this.copiedKey = null;
            this.sessionId = "";
            this.sessionUid = "";
            this.boundBy = "";
            this.pickingSession = false;
          }
          this.activeProcSig = procSig;

          const effectiveCwd = procInfo.fgCwd || target.cwd;
          const confirmedAgentPid = procInfo.agentPid || 0;
          // Persist ONLY when we have a confirmed non-shell foreground agent PID (never bind persistently to a shell rootPid)
          const persistable = confirmedAgentPid > 0;
          const bindSlot = persistable
            ? `${target.machine ?? "local"}|${target.terminal ?? ""}|agentpid:${confirmedAgentPid}|${target.agentKind}|${normPathKey(effectiveCwd)}`
            : `${target.machine ?? "local"}|${target.terminal ?? ""}|ephem:${procInfo.termCreatedMs}|${target.agentKind}|${normPathKey(effectiveCwd)}`;
          if (this.currentBindSlot && this.currentBindSlot !== bindSlot) {
            this.ephemeralPins.delete(this.currentBindSlot);
            this.turns = [];
            this.turnIdx = 0;
            this.hasUnreadLatest = false;
            this.savedScrollY = 0;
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
            procSig,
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
            const scrolledDownNow = this.isScrolledDown();
            const prevTurnsSnapshot = this.turns;
            const prevTurnIdxSnapshot = this.turnIdx;
            const prevUnreadSnapshot = this.hasUnreadLatest;

            this.sessionId = String(parsed.sessionId || "");
            this.sessionUid = String(parsed.sessionUid || "");
            this.boundBy = String(parsed.boundBy || "");
            this.pickingSession = false;
            const rawTurns = Array.isArray(parsed.turns) ? parsed.turns : [];
            const nextTurns = rawTurns.slice().reverse();

            const reconciled = reconcileTurnsOnRefresh({
              prevTurns: prevTurnsSnapshot,
              nextTurns,
              prevTurnIdx: prevTurnIdxSnapshot,
              manual,
              isScrolledDown: scrolledDownNow,
              prevHasUnread: prevUnreadSnapshot,
            });

            this.turns = nextTurns;
            this.turnIdx = reconciled.turnIdx;
            this.hasUnreadLatest = reconciled.hasUnreadLatest;
            if (reconciled.resetScrollToTop) {
              this.pendingScrollToTop = true;
              this.applyPendingScrollNow();
              this.scheduleScrollWork(cx2);
            }
            this.error = this.turns.length > 0 ? null : L2.sessionBoundEmpty(this.shortSessionId(this.sessionId));
            this.saveReadingState(paneIdentity);
          } else if (parsed?.reason === "ambiguous" && this.sessionCandidates.length > 0) {
            this.turns = [];
            this.turnIdx = 0;
            this.hasUnreadLatest = false;
            this.sessionId = "";
            this.sessionUid = "";
            this.boundBy = "";
            this.pickingSession = true;
            this.error = null;
          } else if (parsed?.reason === "exec_error") {
            this.turns = [];
            this.turnIdx = 0;
            this.hasUnreadLatest = false;
            this.sessionId = "";
            this.sessionUid = "";
            this.boundBy = "";
            this.pickingSession = false;
            this.error = L2.readErr(parsed.error || "extractor failed");
          } else {
            this.turns = [];
            this.turnIdx = 0;
            this.hasUnreadLatest = false;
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
      this.ephemeralPins.set(this.currentBindSlot, { uid: candUid, procSig: this.activeProcSig });
    }
    this.pickingSession = false;
    this.turns = [];
    this.turnIdx = 0;
    this.refresh(cx, true);
  }

  copyText(cx, key, text) {
    cx.write_to_clipboard(sanitizeText(text).replace(/\s+$/, ""));
    this.copiedKey = key;
    cx.notify();
    cx.timer.after(1500, (cx2) => {
      if (!this.closed && this.copiedKey === key) {
        this.copiedKey = null;
        cx2.notify();
      }
    });
  }

  pill(p, id, label, active, onClick) {
    return h_flex()
      .id(id)
      .h(25)
      .px(9)
      .rounded(6)
      .items_center()
      .cursor_pointer()
      .text_size(12)
      .when(active, (el) => el.bg(p.selected))
      .text_color(active ? p.fg : p.muted)
      .hover((s) => s.bg(active ? p.selected : p.hover).text_color(p.fg))
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
      .on_click(onClick)
      .child(label);
  }

  renderSessionPicker(p, agentLabel) {
    const L = this.L();
    return v_flex()
      .id("folio-session-picker")
      .w_full()
      .p(14)
      .gap(10)
      .rounded(8)
      .border(1)
      .border_color(p.accent)
      .bg(p.surface)
      .child(
        h_flex()
          .items_center()
          .justify_between()
          .child(
            div()
              .text_size(12.5)
              .font_semibold()
              .text_color(p.fg)
              .child(L.ambiguousTitle(agentLabel || "Agent"))
          )
          .when(Boolean(this.sessionId), (el) =>
            el.child(
              this.pill(p, "btn-cancel-pick", L.cancelPick, false, (_e, cx) => {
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
            .border_color(active ? p.accent : p.border)
            .bg(active ? p.selected : p.cardBg)
            .items_center()
            .justify_between()
            .cursor_pointer()
            .hover((s) => s.bg(p.hover))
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
                    .bg(p.hover)
                    .text_size(11)
                    .font_semibold()
                    .text_color(p.accent)
                    .child(`#${shortId}`)
                )
                .child(
                  div()
                    .text_size(12.5)
                    .text_color(p.fg)
                    .child(String(cand.label || cand.id))
                )
            )
            .child(
              div()
                .text_size(11)
                .text_color(p.dim)
                .child(String(cand.updated || ""))
            );
        })
      );
  }

  getCachedMermaid(cleanCode) {
    if (!cleanCode) return { ok: false, reason: "empty", diagramType: "" };
    if (this.mermaidCache.has(cleanCode)) {
      return this.mermaidCache.get(cleanCode);
    }
    let parsed;
    try {
      parsed = parseMermaid(cleanCode);
    } catch {
      parsed = { ok: false, reason: "parse_error", diagramType: "" };
    }
    while (this.mermaidCache.size >= 40) {
      const oldest = this.mermaidCache.keys().next().value;
      this.mermaidCache.delete(oldest);
    }
    this.mermaidCache.set(cleanCode, parsed);
    return parsed;
  }

  openMermaidViewer(segIndex, allMermaidSegs, windowKind = "dialog") {
    const list = (allMermaidSegs || [])
      .map((s) => ({
        index: s.index,
        code: sanitizeText(s.code).replace(/\s+$/, ""),
      }))
      .filter((d) => d.code.length > 0);
    if (list.length === 0) return;

    const foundIdx = list.findIndex((d) => d.index === segIndex);
    if (activeMermaidViewerState?.overlayId) {
      try {
        closeOverlay(activeMermaidViewerState.overlayId);
      } catch {}
    }

    activeMermaidViewerState = {
      diagrams: list,
      activeIdx: foundIdx >= 0 ? foundIdx : 0,
      sourceLabel: this.sourceLabel || "",
      windowKind,
      savedZoom: 1.0,
      savedTab: "preview",
      savedPanX: undefined,
      savedPanY: undefined,
      overlayId: "",
    };

    const spec =
      windowKind === "window"
        ? {
            mod: "folio",
            props: { mermaidViewer: true, windowKind: "window", seq: Date.now() },
            kind: "window",
            key: "folio-mermaid-window",
            width: 960,
            height: 640,
          }
        : {
            mod: "folio",
            props: { mermaidViewer: true, windowKind: "dialog", seq: Date.now() },
            kind: "dialog",
            width: 0.92,
            height: 0.88,
          };

    try {
      activeMermaidViewerState.overlayId = openOverlay(spec) || "";
    } catch {}
  }

  centerViewerOnLayout(laidOut) {
    if (!laidOut?.ok || this.viewerVpW <= 0 || this.viewerVpH <= 0) {
      this.viewerPanX = 24;
      this.viewerPanY = 24;
      return;
    }
    this.viewerPanX =
      laidOut.width <= this.viewerVpW - 40
        ? Math.round((this.viewerVpW - laidOut.width) / 2)
        : 24;
    this.viewerPanY =
      laidOut.height <= this.viewerVpH - 40
        ? Math.round((this.viewerVpH - laidOut.height) / 2)
        : 24;
  }

  zoomViewerAround(nextZoomRaw, anchorX, anchorY) {
    const clampZoom = (z) => Math.max(0.35, Math.min(2.8, Math.round(z * 100) / 100));
    const oldZoom = this.viewerZoom;
    const nextZoom = clampZoom(nextZoomRaw);
    if (nextZoom === oldZoom) return false;
    const ax = Number.isFinite(anchorX) && anchorX > 0 ? anchorX : (this.viewerVpW || 800) / 2;
    const ay = Number.isFinite(anchorY) && anchorY > 0 ? anchorY : (this.viewerVpH || 520) / 2;
    const ratio = nextZoom / oldZoom;
    this.viewerPanX = Math.round(ax - (ax - this.viewerPanX) * ratio);
    this.viewerPanY = Math.round(ay - (ay - this.viewerPanY) * ratio);
    this.viewerZoom = nextZoom;
    return true;
  }

  renderMermaidViewer(p, L, monoFont, ov) {
    const st = activeMermaidViewerState;
    const diagrams = st?.diagrams || [];
    const safeIdx = Math.max(0, Math.min(diagrams.length - 1, this.viewerIdx));
    const currentDiag = diagrams[safeIdx] || null;
    const currentKind = props()?.windowKind === "window" ? "window" : "dialog";
    const parsed = currentDiag ? this.getCachedMermaid(currentDiag.code) : { ok: false };
    const showDiagram = this.viewerTab === "preview" && parsed.ok;
    const laidOut = showDiagram ? layoutMermaid(parsed, this.viewerZoom) : null;
    const zoomPct = `${Math.round(this.viewerZoom * 100)}%`;
    const copyKey = `mmd-viewer-copy-${safeIdx}`;
    const isCopied = this.copiedKey === copyKey;
    const doneTint = p.doneTint;

    const switchDiagramIdx = (nextIdx, cx2) => {
      this.viewerIdx = nextIdx;
      this.viewerDrag = null;
      const nextDiag = diagrams[nextIdx];
      const nextParsed = nextDiag ? this.getCachedMermaid(nextDiag.code) : null;
      const nextLayout = nextParsed?.ok ? layoutMermaid(nextParsed, this.viewerZoom) : null;
      if (this.viewerVpW > 0 && this.viewerVpH > 0) {
        this.viewerNeedsCenter = false;
        this.centerViewerOnLayout(nextLayout);
      } else {
        this.viewerNeedsCenter = true;
      }
      cx2.notify();
    };

    const resetViewAndCenter = (cx2) => {
      this.viewerZoom = 1.0;
      this.viewerDrag = null;
      const baseLayout = parsed?.ok ? layoutMermaid(parsed, 1.0) : null;
      if (this.viewerVpW > 0 && this.viewerVpH > 0) {
        this.viewerNeedsCenter = false;
        this.centerViewerOnLayout(baseLayout);
      } else {
        this.viewerNeedsCenter = true;
      }
      cx2.notify();
    };

    return v_flex()
      .id("folio-mermaid-viewer-root")
      .size_full()
      .min_h(0)
      .bg(p.pageBg)
      .text_color(p.fg)
      .when(currentKind === "window", (el) =>
        el.rounded(10).border(1).border_color(p.border).overflow_hidden()
      )
      .track_focus(this.handle)
      .on_key_down((e, cx2) => {
        if (e.key === "escape") {
          if (ov) closeOverlay(ov);
          return;
        }
        if (!e.modifiers.control && !e.modifiers.alt && !e.modifiers.platform) {
          if (e.key === "+" || e.key === "=") {
            if (this.zoomViewerAround(this.viewerZoom + 0.15)) cx2.notify();
            return;
          }
          if (e.key === "-" || e.key === "_") {
            if (this.zoomViewerAround(this.viewerZoom - 0.15)) cx2.notify();
            return;
          }
          if (e.key === "0") {
            resetViewAndCenter(cx2);
            return;
          }
          if (e.key === "left" || e.key === "a") {
            this.viewerPanX += 48;
            cx2.notify();
            return;
          }
          if (e.key === "right" || e.key === "d") {
            this.viewerPanX -= 48;
            cx2.notify();
            return;
          }
          if (e.key === "up" || e.key === "w") {
            this.viewerPanY += 48;
            cx2.notify();
            return;
          }
          if (e.key === "down" || e.key === "s") {
            this.viewerPanY -= 48;
            cx2.notify();
            return;
          }
          if (e.key === "[" && safeIdx > 0) {
            switchDiagramIdx(safeIdx - 1, cx2);
            return;
          }
          if (e.key === "]" && safeIdx + 1 < diagrams.length) {
            switchDiagramIdx(safeIdx + 1, cx2);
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
          .bg(p.chrome)
          .border_b(1)
          .border_color(p.border)
          .child(
            h_flex()
              .gap(7)
              .items_center()
              .child(div().text_size(13).font_semibold().child(L.mmdViewerTitle))
              .when(Boolean(currentDiag), (el) =>
                el.child(
                  div()
                    .px(6)
                    .py(1)
                    .rounded(4)
                    .bg(p.hover)
                    .text_size(11)
                    .font_semibold()
                    .text_color(p.accent)
                    .child(`#${currentDiag.index}`)
                )
              )
              .when(diagrams.length > 1, (el) =>
                el
                  .child(
                    safeIdx > 0
                      ? this.pill(p, "mmd-prev", "◀", false, (_e, cx2) => switchDiagramIdx(safeIdx - 1, cx2))
                      : h_flex().h(25).px(6).items_center().text_size(12).text_color(p.dim).child("◀")
                  )
                  .child(
                    div()
                      .px(3)
                      .text_size(11.5)
                      .text_color(p.muted)
                      .child(`${safeIdx + 1}/${diagrams.length}`)
                  )
                  .child(
                    safeIdx + 1 < diagrams.length
                      ? this.pill(p, "mmd-next", "▶", false, (_e, cx2) => switchDiagramIdx(safeIdx + 1, cx2))
                      : h_flex().h(25).px(6).items_center().text_size(12).text_color(p.dim).child("▶")
                  )
              )
          )
          .child(
            h_flex()
              .gap(5)
              .items_center()
              .when(parsed.ok, (el) =>
                el
                  .child(
                    this.pill(p, "mmd-v-tab-preview", L.mmdPreview, this.viewerTab === "preview", (_e, cx2) => {
                      this.viewerTab = "preview";
                      cx2.notify();
                    })
                  )
                  .child(
                    this.pill(p, "mmd-v-tab-code", L.mmdCode, this.viewerTab === "code", (_e, cx2) => {
                      this.viewerTab = "code";
                      cx2.notify();
                    })
                  )
              )
              .when(showDiagram, (el) =>
                el
                  .child(div().w(6))
                  .child(
                    this.pill(p, "mmd-zoom-out", "−", false, (_e, cx2) => {
                      if (this.zoomViewerAround(this.viewerZoom - 0.15)) cx2.notify();
                    })
                  )
                  .child(
                    this.pill(p, "mmd-zoom-reset", zoomPct, this.viewerZoom !== 1.0, (_e, cx2) => {
                      resetViewAndCenter(cx2);
                    })
                  )
                  .child(
                    this.pill(p, "mmd-zoom-in", "+", false, (_e, cx2) => {
                      if (this.zoomViewerAround(this.viewerZoom + 0.15)) cx2.notify();
                    })
                  )
                  .child(
                    this.pill(p, "mmd-pan-center", L.mmdCenter, false, (_e, cx2) => {
                      this.centerViewerOnLayout(laidOut);
                      cx2.notify();
                    })
                  )
              )
          )
          .child(
            h_flex()
              .gap(5)
              .items_center()
              .child(
                this.pill(
                  p,
                  "mmd-switch-win-kind",
                  currentKind === "window" ? L.mmdLargeWin : L.mmdFloatWin,
                  false,
                  () => {
                    const nextKind = currentKind === "window" ? "dialog" : "window";
                    if (activeMermaidViewerState) {
                      activeMermaidViewerState.windowKind = nextKind;
                      activeMermaidViewerState.activeIdx = safeIdx;
                      activeMermaidViewerState.savedZoom = this.viewerZoom;
                      activeMermaidViewerState.savedTab = this.viewerTab;
                      activeMermaidViewerState.savedPanX = undefined;
                      activeMermaidViewerState.savedPanY = undefined;
                    }
                    if (ov) closeOverlay(ov);
                    const nextSpec =
                      nextKind === "window"
                        ? {
                            mod: "folio",
                            props: { mermaidViewer: true, windowKind: "window", seq: Date.now() },
                            kind: "window",
                            key: "folio-mermaid-window",
                            width: 960,
                            height: 640,
                          }
                        : {
                            mod: "folio",
                            props: { mermaidViewer: true, windowKind: "dialog", seq: Date.now() },
                            kind: "dialog",
                            width: 0.92,
                            height: 0.88,
                          };
                    try {
                      const nid = openOverlay(nextSpec) || "";
                      if (activeMermaidViewerState) activeMermaidViewerState.overlayId = nid;
                    } catch {}
                  }
                )
              )
              .when(Boolean(currentDiag), (el) =>
                el.child(
                  h_flex()
                    .id("mmd-viewer-copy")
                    .h(25)
                    .px(10)
                    .rounded(6)
                    .items_center()
                    .cursor_pointer()
                    .text_size(11.5)
                    .bg(isCopied ? doneTint : p.hover)
                    .text_color(isCopied ? p.done : p.fg)
                    .hover((s) => s.bg(p.selected))
                    .on_mouse_down("left", (_e, cx2) => cx2.stop_propagation())
                    .on_click((_e, cx2) => this.copyText(cx2, copyKey, currentDiag.code))
                    .child(isCopied ? L.copied : L.copy)
                )
              )
              .child(
                this.pill(p, "mmd-viewer-close", "✕", false, () => {
                  if (ov) closeOverlay(ov);
                })
              )
          )
      )
      .when(showDiagram, (rootEl) =>
        rootEl.child(
          div()
            .id("folio-mermaid-viewer-canvas")
            .relative()
            .flex_1()
            .min_h(0)
            .overflow_hidden()
            .when(!this.viewerDrag, (el) => el.cursor_grab())
            .when(Boolean(this.viewerDrag), (el) => el.cursor_grabbing())
            .on_size_change((sz, cx2) => {
              const appZoom = Math.max(0.25, Number(settings()?.zoom) || 1);
              this.viewerVpW = Math.round(sz.width / appZoom);
              this.viewerVpH = Math.round(sz.height / appZoom);
              if (this.viewerNeedsCenter && this.viewerVpW > 0 && this.viewerVpH > 0) {
                this.viewerNeedsCenter = false;
                this.centerViewerOnLayout(laidOut);
                cx2.notify();
              }
            })
            .on_mouse_down("left", (e, cx2) => {
              cx2.stop_propagation();
              this.handle.focus();
              this.viewerDrag = {
                startMouseX: e.position.x,
                startMouseY: e.position.y,
                startPanX: this.viewerPanX,
                startPanY: this.viewerPanY,
              };
              cx2.notify();
            })
            .on_window_mouse_move((e, cx2) => {
              if (!this.viewerDrag) return;
              if (e.pressed_button !== "left") {
                this.viewerDrag = null;
                cx2.notify();
                return;
              }
              const appZoom = Math.max(0.25, Number(settings()?.zoom) || 1);
              const dx = (e.position.x - this.viewerDrag.startMouseX) / appZoom;
              const dy = (e.position.y - this.viewerDrag.startMouseY) / appZoom;
              const nx = Math.round(this.viewerDrag.startPanX + dx);
              const ny = Math.round(this.viewerDrag.startPanY + dy);
              if (nx !== this.viewerPanX || ny !== this.viewerPanY) {
                this.viewerPanX = nx;
                this.viewerPanY = ny;
                cx2.notify();
              }
            })
            .on_window_mouse_up("left", (_e, cx2) => {
              if (this.viewerDrag) {
                this.viewerDrag = null;
                cx2.notify();
              }
            })
            .on_pinch((e, cx2) => {
              if (Number.isFinite(e.delta) && e.delta !== 0) {
                const appZoom = Math.max(0.25, Number(settings()?.zoom) || 1);
                const ax = e.local_position ? e.local_position.x / appZoom : undefined;
                const ay = e.local_position ? e.local_position.y / appZoom : undefined;
                if (this.zoomViewerAround(this.viewerZoom * (1 + e.delta), ax, ay)) {
                  cx2.notify();
                }
              }
            })
            .on_scroll_wheel((e, cx2) => {
              cx2.stop_propagation();
              const appZoom = Math.max(0.25, Number(settings()?.zoom) || 1);
              if (e.modifiers?.control || e.modifiers?.platform) {
                const dy = Number(e.delta?.y ?? e.delta_lines?.y ?? 0);
                if (dy !== 0) {
                  const ax = e.local_position ? e.local_position.x / appZoom : undefined;
                  const ay = e.local_position ? e.local_position.y / appZoom : undefined;
                  if (this.zoomViewerAround(this.viewerZoom + (dy > 0 ? 0.15 : -0.15), ax, ay)) {
                    cx2.notify();
                  }
                }
                return;
              }
              const dx = e.delta_lines
                ? Number(e.delta_lines.x || 0) * 38
                : Number(e.delta?.x || 0) / appZoom;
              const dy = e.delta_lines
                ? Number(e.delta_lines.y || 0) * 38
                : Number(e.delta?.y || 0) / appZoom;
              if (e.modifiers?.shift && dx === 0 && dy !== 0) {
                this.viewerPanX = Math.round(this.viewerPanX + dy);
                cx2.notify();
              } else if (dx !== 0 || dy !== 0) {
                this.viewerPanX = Math.round(this.viewerPanX + dx);
                this.viewerPanY = Math.round(this.viewerPanY + dy);
                cx2.notify();
              }
            })
            .when(Boolean(laidOut?.ok), (el) =>
              el.child(
                div()
                  .absolute()
                  .left(this.viewerPanX)
                  .top(this.viewerPanY)
                  .child(renderMermaidDiagram(laidOut, p, `viewer-${safeIdx}`))
              )
            )
        )
      )
      .when(!showDiagram, (rootEl) =>
        rootEl.child(
          div()
            .id("folio-mermaid-viewer-code")
            .flex_1()
            .min_h(0)
            .overflow_scrollbar()
            .p(20)
            .on_mouse_down("left", (_e, cx2) => cx2.stop_propagation())
            .when(Boolean(currentDiag), (el) =>
              el.child(
                v_flex()
                  .w_full()
                  .p(14)
                  .gap(2)
                  .rounded(8)
                  .border(1)
                  .border_color(p.border)
                  .bg(p.cardBg)
                  .font_family(monoFont)
                  .text_size(12.8)
                  .text_color(p.fg)
                  .children(
                    currentDiag.code.split("\n").slice(0, MAX_CODE_CARD_LINES).map((line) =>
                      div()
                        .whitespace_nowrap()
                        .child(line.length > 0 ? line.replace(/\t/g, "    ") : " ")
                    )
                  )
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
          .bg(p.chrome)
          .border_t(1)
          .border_color(p.border)
          .text_size(11)
          .text_color(p.dim)
          .child(L.mmdViewerHint)
          .child(div().child(st?.sourceLabel || ""))
      );
  }

  // Bounded pure plain-text WYSIWYG code card (with native Mermaid diagram preview & toggle):
  // - Never creates more than `lineLimit` GPUI elements or renders >4,000 chars per line
  // - Primary Copy button ALWAYS copies the exact displayed string (`shownCode`)
  // - If truncated by UI safety caps, shows an explicit warning banner and a separate `Copy all` button
  getParsedMath(tex) {
    const key = String(tex || "");
    if (this.mathCache.has(key)) return this.mathCache.get(key);
    const parsed = parseLatexMath(key);
    if (this.mathCache.size >= 120) {
      const oldest = this.mathCache.keys().next().value;
      this.mathCache.delete(oldest);
    }
    this.mathCache.set(key, parsed);
    return parsed;
  }

  renderMathCard(p, seg, turnKey, monoFont, mathFont) {
    const L = this.L();
    const keyMain = `${turnKey}-math-${seg.index}`;
    const parsed = this.getParsedMath(seg.tex);
    const canPreview = Boolean(parsed?.ok && parsed?.ast);
    const showingSource = !canPreview || this.mathCardMode.get(keyMain) === "tex";
    const copied = this.copiedKey === keyMain;
    const doneTint = withAlpha(p.done, "24", p.hover);

    return v_flex()
      .id(`math-card-${keyMain}`)
      .w_full()
      .rounded(8)
      .bg(p.cardBg)
      .border(1)
      .border_color(copied ? p.done : p.border)
      .overflow_hidden()
      .child(
        h_flex()
          .w_full()
          .justify_end()
          .items_center()
          .gap(4)
          .px(8)
          .pt(4)
          .when(canPreview, (el) =>
            el.child(
              h_flex()
                .id(`btn-math-mode-${keyMain}`)
                .h(18)
                .px(6)
                .rounded(4)
                .items_center()
                .cursor_pointer()
                .text_size(10.5)
                .text_color(showingSource ? p.accent : p.dim)
                .hover((s) => s.bg(p.hover).text_color(p.fg))
                .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
                .on_click((_e, cx) => {
                  this.mathCardMode.set(keyMain, showingSource ? "preview" : "tex");
                  cx.notify();
                })
                .child(showingSource ? L.mathPreview : L.mathSource)
            )
          )
          .child(
            h_flex()
              .id(`btn-math-copy-${keyMain}`)
              .h(18)
              .px(7)
              .rounded(4)
              .items_center()
              .cursor_pointer()
              .text_size(10.5)
              .when(copied, (b) => b.bg(doneTint).text_color(p.done).font_medium())
              .when(!copied, (b) => b.text_color(p.dim).hover((s) => s.bg(p.hover).text_color(p.fg)))
              .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
              .on_click((_e, cx) => this.copyText(cx, keyMain, seg.tex))
              .child(copied ? L.mathCopied : L.mathCopy)
          )
      )
      .when(!showingSource, (el) =>
        el.child(
          h_flex()
            .w_full()
            .items_center()
            .px(16)
            .pt(1)
            .pb(10)
            .gap(8)
            .child(
              div()
                .id(`math-body-${keyMain}`)
                .flex_1()
                .min_w(0)
                .overflow_x_scrollbar()
                .py(2)
                .child(
                  h_flex()
                    .w_full()
                    .items_center()
                    .child(div().flex_1())
                    .child(renderMathExpression(parsed, p, { fontSize: 18, monoFont, mathFont }))
                    .child(div().flex_1())
                )
            )
            .when(Boolean(parsed?.tag), (row) =>
              row.child(
                div()
                  .flex_shrink_0()
                  .text_size(12.5)
                  .text_color(p.muted)
                  .whitespace_nowrap()
                  .child(`(${parsed.tag})`)
              )
            )
        )
      )
      .when(showingSource, (el) =>
        el.child(
          v_flex()
            .id(`math-src-${keyMain}`)
            .w_full()
            .overflow_x_scrollbar()
            .px(14)
            .pt(4)
            .pb(10)
            .gap(2)
            .font_family(monoFont)
            .text_size(12.5)
            .text_color(p.fg)
            .children(
              String(seg.tex || "")
                .split("\n")
                .map((ln) => div().whitespace_nowrap().child(ln.length > 0 ? ln : " "))
            )
        )
      );
  }

  renderCodeCard(p, seg, turnKey, monoFont, lineLimit, allMermaidSegs = []) {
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
    const doneTint = p.doneTint;

    const isMmd = isMermaidLang(seg.lang);
    const parsedMmd = isMmd && !isFolded ? this.getCachedMermaid(cleanCode) : null;
    const canPreviewMmd = Boolean(parsedMmd?.ok);
    const cardViewMode = canPreviewMmd
      ? this.mermaidCardMode.get(keyMain) || "preview"
      : "code";
    const showingMmdPreview = canPreviewMmd && cardViewMode === "preview";
    const inlineMmdLayout = showingMmdPreview ? layoutMermaid(parsedMmd, 1.0) : null;
    const inlineCanvasH = inlineMmdLayout?.ok
      ? Math.min(380, Math.max(110, inlineMmdLayout.height + 24))
      : 200;

    return {
      usedLines: showingMmdPreview ? Math.min(usedLines || 1, 10) : usedLines,
      shownCode,
      element: v_flex()
        .id(`card-${keyMain}`)
        .w_full()
        .rounded(8)
        .border(1)
        .border_color(copied || copiedFull ? p.done : p.border)
        .bg(p.cardBg)
        .overflow_hidden()
        .child(
          h_flex()
            .h(32)
            .px(10)
            .items_center()
            .justify_between()
            .bg(p.cardHeaderBg)
            .border_b(1)
            .border_color(p.border)
            .child(
              h_flex()
                .gap(8)
                .items_center()
                .child(
                  div()
                    .px(5)
                    .py(1)
                    .rounded(4)
                    .bg(p.hover)
                    .text_size(11)
                    .text_color(p.accent)
                    .font_semibold()
                    .child(`#${seg.index}`)
                )
                .child(
                  div()
                    .text_size(11.5)
                    .font_semibold()
                    .text_color(p.muted)
                    .child((seg.lang || "code").toUpperCase())
                )
                .child(div().text_size(11).text_color(p.dim).child(L.lines(totalLines)))
            )
            .child(
              h_flex()
                .gap(6)
                .items_center()
                .when(canPreviewMmd, (el) =>
                  el
                    .child(
                      h_flex()
                        .gap(2)
                        .p(2)
                        .rounded(6)
                        .bg(p.cardBg)
                        .border(1)
                        .border_color(p.border)
                        .child(
                          h_flex()
                            .id(`btn-mmd-prev-${keyMain}`)
                            .h(19)
                            .px(7)
                            .rounded(4)
                            .items_center()
                            .cursor_pointer()
                            .text_size(11)
                            .when(showingMmdPreview, (b) => b.bg(p.selected).text_color(p.fg).font_medium())
                            .when(!showingMmdPreview, (b) => b.text_color(p.muted).hover((s) => s.text_color(p.fg)))
                            .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
                            .on_click((_e, cx) => {
                              this.mermaidCardMode.set(keyMain, "preview");
                              cx.notify();
                            })
                            .child(L.mmdPreview)
                        )
                        .child(
                          h_flex()
                            .id(`btn-mmd-code-${keyMain}`)
                            .h(19)
                            .px(7)
                            .rounded(4)
                            .items_center()
                            .cursor_pointer()
                            .text_size(11)
                            .when(!showingMmdPreview, (b) => b.bg(p.selected).text_color(p.fg).font_medium())
                            .when(showingMmdPreview, (b) => b.text_color(p.muted).hover((s) => s.text_color(p.fg)))
                            .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
                            .on_click((_e, cx) => {
                              this.mermaidCardMode.set(keyMain, "code");
                              cx.notify();
                            })
                            .child(L.mmdCode)
                        )
                    )
                    .child(
                      h_flex()
                        .id(`btn-mmd-expand-${keyMain}`)
                        .h(23)
                        .px(8)
                        .rounded(5)
                        .items_center()
                        .cursor_pointer()
                        .text_size(11.5)
                        .bg(p.hover)
                        .text_color(p.accent)
                        .hover((s) => s.bg(p.selected))
                        .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
                        .on_click(() => this.openMermaidViewer(seg.index, allMermaidSegs, "dialog"))
                        .child(L.mmdExpand)
                    )
                )
                .when(!showingMmdPreview && hasContinuation, (el) =>
                  el.child(
                    h_flex()
                      .id(`btn-one-${keyMain}`)
                      .h(23)
                      .px(8)
                      .rounded(5)
                      .items_center()
                      .cursor_pointer()
                      .text_size(11.5)
                      .bg(copiedOne ? doneTint : p.hover)
                      .text_color(copiedOne ? p.done : p.muted)
                      .hover((s) => s.bg(p.selected).text_color(p.fg))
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
                      .bg(copiedFull ? doneTint : p.hover)
                      .text_color(copiedFull ? p.done : p.muted)
                      .hover((s) => s.bg(p.selected).text_color(p.fg))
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
                      .bg(copied ? doneTint : p.hover)
                      .border(1)
                      .border_color(copied ? p.done : p.border)
                      .text_color(copied ? p.done : p.fg)
                      .hover((s) => s.bg(p.selected))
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
        .when(showingMmdPreview && Boolean(inlineMmdLayout?.ok), (el) => {
          const inlinePan = this.inlineMmdPan.get(keyMain) || { x: 12, y: 12 };
          const isInlineDragging = this.inlineMmdDrag?.key === keyMain;
          return el.child(
            div()
              .id(`mmd-body-${keyMain}`)
              .relative()
              .w_full()
              .h(inlineCanvasH)
              .overflow_hidden()
              .bg(p.pageBg)
              .when(!isInlineDragging, (b) => b.cursor_grab())
              .when(isInlineDragging, (b) => b.cursor_grabbing())
              .on_mouse_down("left", (e, cx) => {
                cx.stop_propagation();
                this.inlineLastDragMoved = false;
                this.inlineMmdDrag = {
                  key: keyMain,
                  startMouseX: e.position.x,
                  startMouseY: e.position.y,
                  startPanX: inlinePan.x,
                  startPanY: inlinePan.y,
                };
                cx.notify();
              })
              .on_window_mouse_move((e, cx) => {
                if (!this.inlineMmdDrag || this.inlineMmdDrag.key !== keyMain) return;
                if (e.pressed_button !== "left") {
                  this.inlineMmdDrag = null;
                  cx.notify();
                  return;
                }
                const appZoom = Math.max(0.25, Number(settings()?.zoom) || 1);
                const dx = (e.position.x - this.inlineMmdDrag.startMouseX) / appZoom;
                const dy = (e.position.y - this.inlineMmdDrag.startMouseY) / appZoom;
                if (Math.hypot(dx, dy) > 4) {
                  this.inlineLastDragMoved = true;
                }
                const nx = Math.round(this.inlineMmdDrag.startPanX + dx);
                const ny = Math.round(this.inlineMmdDrag.startPanY + dy);
                if (nx !== inlinePan.x || ny !== inlinePan.y) {
                  this.inlineMmdPan.set(keyMain, { x: nx, y: ny });
                  cx.notify();
                }
              })
              .on_window_mouse_up("left", (_e, cx) => {
                if (this.inlineMmdDrag?.key === keyMain) {
                  this.inlineMmdDrag = null;
                  cx.notify();
                }
              })
              .on_click((e) => {
                if (e.click_count >= 2 && !this.inlineLastDragMoved) {
                  this.openMermaidViewer(seg.index, allMermaidSegs, "dialog");
                }
              })
              .child(
                div()
                  .absolute()
                  .left(inlinePan.x)
                  .top(inlinePan.y)
                  .child(renderMermaidDiagram(inlineMmdLayout, p, keyMain))
              )
          );
        })
        .when(isMmd && !canPreviewMmd && !isFolded, (el) =>
          el.child(
            div()
              .px(12)
              .py(5)
              .bg(p.hover)
              .border_b(1)
              .border_color(p.border)
              .text_size(11)
              .text_color(p.dim)
              .child(L.mmdUnsupported)
          )
        )
        .when(!showingMmdPreview && !isFolded, (el) =>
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
              .text_color(p.fg)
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
              .bg(p.cardHeaderBg)
              .border_t(isFolded ? 0 : 1)
              .border_color(p.border)
              .text_size(11)
              .text_color(p.muted)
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
    const ov = props()?.overlay;
    const isOverlay = Boolean(ov);
    const p = this.currentPalette(isOverlay);
    this.ensureGpuiBaseThemeSynced(cx, p);
    const L = this.L();
    const monoFont = String(settings()?.font || "Cascadia Code");
    const mathFont = resolveMathFont(herdrWindow()?.platform);

    if (props()?.mermaidViewer) {
      return this.renderMermaidViewer(p, L, monoFont, ov);
    }

    let liveAgentKind = "";
    let liveTarget = null;
    if (!checking() && !this.closed && herdrWindow()?.visible !== false) {
      if (!this.procWatchRunning) {
        this.ensureProcessWatch(cx);
      }
      const target = this.resolveTarget();
      liveTarget = target;
      liveAgentKind = target.agentKind;
      const isOffscreenSplit = !isOverlay && !target.isHostTabActive;

      if (isOffscreenSplit) {
        if (this.wasHostTabActive) {
          this.wasHostTabActive = false;
          this.saveReadingState();
        }
      } else {
        if (!this.wasHostTabActive) {
          this.wasHostTabActive = true;
          if (this.savedScrollY > 36) {
            this.pendingScrollRestoreY = this.savedScrollY;
            this.scheduleScrollWork(cx);
          }
        }
        const paneId = this.makePaneIdentity(target);
        if (this.activePaneIdentity && paneId !== this.activePaneIdentity) {
          if (this.mode === "terminal" && target.agentKind) {
            this.mode = "markdown";
          }
          this.clearStaleStateOnPaneSwitch(paneId);
          this.scheduleScrollWork(cx);
        }
        const liveKey = `${paneId}|${this.activeProcSig}|${target.status}|${target.seq}|${target.peerCount}`;
        if (this.lastTargetKey && liveKey !== this.lastTargetKey && liveKey !== this.pendingReactiveKey) {
          this.pendingReactiveKey = liveKey;
          const paneSwitched = paneId !== this.activePaneIdentity;
          cx.timer.after(paneSwitched ? 20 : 280, (cx2) => {
            if (
              !this.closed &&
              this.pendingReactiveKey === liveKey &&
              liveKey !== this.lastTargetKey
            ) {
              this.refresh(cx2, paneSwitched && this.turns.length === 0);
            }
          });
        }
      }
    }

    const current = this.turns[this.turnIdx] ?? null;
    const currentSig = current
      ? shortTurnHash(
          `${current.time || ""}|${current.text?.length || 0}|${String(current.text || "").slice(0, 96)}|${String(current.text || "").slice(-96)}`
        )
      : "empty";
    const turnKey = `t-${this.sessionUid || "s"}-${currentSig}-v${this.themeRev}`;
    const turnWasTruncated =
      Boolean(current?.rawTruncated) ||
      Boolean(current && sanitizeText(current.text).length > MAX_TURN_CHARS);
    const segments = current
      ? current.rawCodeOnly
        ? [{ kind: "code", index: 1, lang: "terminal", code: current.text, rawTruncated: turnWasTruncated }]
        : splitMarkdown(current.text, L.truncatedNotice, turnWasTruncated)
      : [];
    const linkRefFooter = extractLinkReferenceDefs(segments);
    const codeSegments = segments.filter((s) => s.kind === "code");
    const mermaidSegments = codeSegments.filter((s) => isMermaidLang(s.lang));
    const rawVisibleSegments = this.mode === "codes" ? codeSegments : segments;
    const expandedSegments = [];
    for (const seg of rawVisibleSegments) {
      if (seg.kind === "code" || seg.kind === "math") {
        expandedSegments.push(seg);
      } else {
        for (const sub of splitProseForMath(seg.text)) {
          if (sub.kind === "rich_math") {
            expandedSegments.push(sub);
          } else {
            for (const chunkText of chunkProseForScroll(sub.text, linkRefFooter)) {
              expandedSegments.push({ kind: "md", text: chunkText });
            }
          }
        }
      }
    }

    if (this.childHeights.length > expandedSegments.length) {
      this.childHeights.length = expandedSegments.length;
    }

    // Strict 800-line total budget across all rendered code cards (never exceeds MAX_TOTAL_CODE_LINES)
    let remainingLines = MAX_TOTAL_CODE_LINES;
    const hotkeyShownCodes = new Map();
    const renderedSegmentNodes = expandedSegments.map((seg, idx) => {
      const measureChild = (el) =>
        el.on_size_change((sz) => {
          const appZoom = Math.max(0.25, Number(settings()?.zoom) || 1);
          this.childHeights[idx] = Math.round(sz.height / appZoom);
          if (
            idx + 1 === expandedSegments.length &&
            this.pendingScrollRestoreY > 36 &&
            this.scrollVpH > 40
          ) {
            this.applyPendingScrollNow();
          }
        });

      if (seg.kind === "code") {
        const built = this.renderCodeCard(p, seg, turnKey, monoFont, remainingLines, mermaidSegments);
        remainingLines = Math.max(0, remainingLines - built.usedLines);
        if (built.usedLines > 0) {
          hotkeyShownCodes.set(seg.index, built.shownCode);
        }
        return measureChild(built.element);
      }
      if (seg.kind === "math") {
        return measureChild(this.renderMathCard(p, seg, turnKey, monoFont, mathFont));
      }
      if (seg.kind === "rich_math") {
        return measureChild(
          div()
            .id(`rich-math-${turnKey}-${p.shortHash}-${idx}`)
            .w_full()
            .child(renderRichMathBlock(seg, p, { monoFont, mathFont }))
        );
      }
      return measureChild(
        div()
          .id(`prose-${turnKey}-${p.shortHash}-${idx}`)
          .w_full()
          .px(2)
          .child(
            TextView.markdown(
              `tv-md-${this.sessionUid || "session"}-${p.shortHash}-${currentSig}-${this.themeRev}-${idx}`,
              seg.text
            )
              .selectable(true)
              .raw_html(false)
              .text_color(p.fg)
          )
      );
    });

    const canSwitchSession =
      this.mode !== "terminal" &&
      Boolean(this.sessionId) &&
      (this.sessionCandidates.length > 1 || this.boundBy === "user");

    const shortId = this.sessionId ? this.shortSessionId(this.sessionId) : "";
    const sourceBadgeText =
      this.loading && this.turns.length === 0
        ? L.syncing
        : `${this.sourceLabel}${shortId && this.mode !== "terminal" ? ` · #${shortId}` : ""}${canSwitchSession ? " ▾" : ""}`;

    const liveStatus =
      this.mode !== "terminal" && liveTarget?.agentKind ? String(liveTarget?.status || "") : "";
    const totalTurns = this.turns.length;
    const displayNum = totalTurns > 0 ? totalTurns - this.turnIdx : 0;
    const canGoOlder = this.turnIdx + 1 < totalTurns;
    const canGoNewer = this.turnIdx > 0;
    const turnTime = this.mode !== "terminal" ? formatTurnTime(current?.time) : "";
    const copyMdKey = `${turnKey}-all-md`;
    const copiedAllMd = this.copiedKey === copyMdKey;

    const canFallbackTerm =
      this.mode !== "terminal" &&
      Boolean(liveTarget?.terminal) &&
      !this.isMachineUnavailable(liveTarget?.machine);

    return v_flex()
      .id("folio-reader-root")
      .size_full()
      .min_h(0)
      .bg(p.pageBg)
      .text_color(p.fg)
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
            this.jumpToTurn(cx2, this.turnIdx + 1);
            return;
          }
          if (e.key === "]" && this.turnIdx > 0) {
            this.jumpToTurn(cx2, this.turnIdx - 1);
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
          .bg(p.chrome)
          .border_b(1)
          .border_color(p.border)
          .child(
            h_flex()
              .gap(6)
              .items_center()
              .child(div().text_size(13).font_semibold().child(L.title))
              .child(
                canSwitchSession
                  ? this.pill(p, "btn-session-switch", sourceBadgeText, this.pickingSession, (_e, cx2) => {
                      this.pickingSession = !this.pickingSession;
                      cx2.notify();
                    })
                  : div()
                      .px(7)
                      .py(2)
                      .rounded(5)
                      .bg(p.hover)
                      .text_size(11)
                      .text_color(p.muted)
                      .child(sourceBadgeText)
              )
              .when(liveStatus === "working", (el) =>
                el.child(
                  h_flex()
                    .id("folio-live-working")
                    .h(22)
                    .px(7)
                    .gap(5)
                    .rounded(5)
                    .items_center()
                    .bg(p.surface)
                    .border(1)
                    .border_color(p.border)
                    .tooltip(L.statusWorkingTip)
                    .child(
                      div()
                        .w(10)
                        .text_size(11)
                        .text_color(p.muted)
                        .frames(["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"], 110)
                    )
                    .child(div().text_size(11).text_color(p.muted).child(L.statusWorking))
                )
              )
              .when(liveStatus === "blocked", (el) =>
                el.child(
                  h_flex()
                    .id("folio-live-blocked")
                    .h(22)
                    .px(7)
                    .gap(5)
                    .rounded(5)
                    .items_center()
                    .bg(p.surface)
                    .border(1)
                    .border_color(p.border)
                    .tooltip(L.statusBlockedTip)
                    .child(div().size(5).rounded_full().bg(p.working))
                    .child(div().text_size(11).text_color(p.muted).child(L.statusBlocked))
                )
              )
          )
          .child(
            h_flex()
              .p(2)
              .gap(2)
              .rounded(7)
              .bg(p.surface)
              .border(1)
              .border_color(p.border)
              .items_center()
              .child(
                this.pill(p, "mode-markdown", L.full, this.mode === "markdown", (_e, cx2) => {
                  const fromTerm = this.mode === "terminal";
                  this.mode = "markdown";
                  this.saveReadingState();
                  if (fromTerm || (!this.turns.length && !this.pickingSession)) {
                    this.refresh(cx2, true);
                  } else {
                    cx2.notify();
                  }
                })
              )
              .child(
                this.pill(p, "mode-codes", L.codes(codeSegments.length), this.mode === "codes", (_e, cx2) => {
                  const fromTerm = this.mode === "terminal";
                  this.mode = "codes";
                  this.saveReadingState();
                  if (fromTerm || (!this.turns.length && !this.pickingSession)) {
                    this.refresh(cx2, true);
                  } else {
                    cx2.notify();
                  }
                })
              )
          )
          .child(
            h_flex()
              .gap(5)
              .items_center()
              .when(totalTurns >= 1 && this.mode !== "terminal", (el) =>
                el.child(
                  h_flex()
                    .id("folio-turn-stepper")
                    .h(27)
                    .px(2)
                    .gap(2)
                    .rounded(7)
                    .items_center()
                    .bg(p.cardBg)
                    .border(1)
                    .border_color(canGoNewer || this.hasUnreadLatest ? p.borderStrong : p.border)
                    .child(
                      canGoOlder
                        ? h_flex()
                            .id("prev-turn")
                            .w(23)
                            .h(23)
                            .rounded(5)
                            .items_center()
                            .justify_center()
                            .cursor_pointer()
                            .text_size(11.5)
                            .text_color(p.fg)
                            .hover((s) => s.bg(p.hover))
                            .tooltip(L.prevTurnTip)
                            .on_mouse_down("left", (_e, cx2) => cx2.stop_propagation())
                            .on_click((_e, cx2) => this.jumpToTurn(cx2, this.turnIdx + 1))
                            .child("◀")
                        : h_flex()
                            .id("prev-turn")
                            .w(23)
                            .h(23)
                            .items_center()
                            .justify_center()
                            .text_size(11.5)
                            .text_color(p.dim)
                            .opacity(0.45)
                            .child("◀")
                    )
                    .child(
                      canGoNewer || this.hasUnreadLatest
                        ? h_flex()
                            .id("turn-counter")
                            .h(23)
                            .px(7)
                            .gap(5)
                            .rounded(5)
                            .items_center()
                            .cursor_pointer()
                            .bg(p.hover)
                            .hover((s) => s.bg(p.selected))
                            .tooltip(L.jumpLatestTip)
                            .on_mouse_down("left", (_e, cx2) => cx2.stop_propagation())
                            .on_click((_e, cx2) => this.jumpToTurn(cx2, 0))
                            .when(this.hasUnreadLatest, (b) =>
                              b.child(
                                div()
                                  .size(5)
                                  .rounded_full()
                                  .bg(p.done)
                                  .loop("opacity", { from: 0.45, to: 1.0, period: 1800 })
                              )
                            )
                            .child(
                              div()
                                .text_size(11.5)
                                .font_semibold()
                                .text_color(p.fg)
                                .child(`${displayNum}/${totalTurns}`)
                            )
                            .child(
                              div()
                                .text_size(11)
                                .text_color(p.muted)
                                .child(
                                  this.hasUnreadLatest
                                    ? L.newReplyTag
                                    : `${turnTime ? `${turnTime} ` : ""}↑`
                                )
                            )
                        : h_flex()
                            .id("turn-counter")
                            .h(23)
                            .px(6)
                            .gap(4)
                            .items_center()
                            .child(
                              div()
                                .text_size(11.5)
                                .font_semibold()
                                .text_color(p.fg)
                                .child(`${displayNum}/${totalTurns}`)
                            )
                            .when(Boolean(turnTime), (b) =>
                              b.child(
                                div()
                                  .text_size(11)
                                  .text_color(p.muted)
                                  .child(`· ${turnTime}`)
                              )
                            )
                    )
                    .child(
                      canGoNewer
                        ? h_flex()
                            .id("next-turn")
                            .w(23)
                            .h(23)
                            .rounded(5)
                            .items_center()
                            .justify_center()
                            .cursor_pointer()
                            .text_size(11.5)
                            .text_color(p.fg)
                            .hover((s) => s.bg(p.hover))
                            .tooltip(L.nextTurnTip)
                            .on_mouse_down("left", (_e, cx2) => cx2.stop_propagation())
                            .on_click((_e, cx2) => this.jumpToTurn(cx2, this.turnIdx - 1))
                            .child("▶")
                        : h_flex()
                            .id("next-turn")
                            .w(23)
                            .h(23)
                            .items_center()
                            .justify_center()
                            .text_size(11.5)
                            .text_color(p.dim)
                            .opacity(0.45)
                            .child("▶")
                    )
                )
              )
              .when(this.mode === "terminal", (el) =>
                el.child(
                  this.pill(p, "btn-exit-term", L.backToSession, false, (_e, cx2) => {
                    this.mode = "markdown";
                    this.refresh(cx2, true);
                  })
                )
              )
              .when(Boolean(current && !current.rawCodeOnly), (el) =>
                el.child(
                  this.pill(p, "btn-copy-md", copiedAllMd ? L.copiedMd : L.copyMd, copiedAllMd, (_e, cx2) => {
                    this.copyText(cx2, copyMdKey, current.text);
                  })
                )
              )
              .child(this.pill(p, "btn-refresh", "↻", false, (_e, cx2) => this.refresh(cx2, true)))
              .when(isOverlay, (el) =>
                el
                  .child(
                    this.pill(p, "btn-dock", L.split, false, () => {
                      this.saveReadingState();
                      lastSplitSeedTerminal =
                        liveTarget?.agentKind && liveTarget?.terminal ? liveTarget.terminal : "";
                      lastSplitSeedTab = liveTarget?.hostTabId || focused()?.tab || "";
                      if (ov) closeOverlay(ov);
                      const focusedPane = focused()?.pane;
                      const splitTargetPane = focusedPane || liveTarget?.paneId || "";
                      if (splitTargetPane) {
                        run(
                          "pane.split",
                          focusedPane
                            ? { direction: "right", mod: "folio" }
                            : { pane: splitTargetPane, direction: "right", mod: "folio" }
                        );
                      }
                    })
                  )
                  .child(
                    this.pill(p, "btn-close", "✕", false, () => {
                      this.saveReadingState();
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
          .when(Boolean(this.scroll), (el) => el.track_scroll(this.scroll))
          .on_size_change((sz, cx2) => {
            const appZoom = Math.max(0.25, Number(settings()?.zoom) || 1);
            this.scrollVpH = Math.round(sz.height / appZoom);
            if (this.scrollVpH > 40 && (this.pendingScrollToTop || this.pendingScrollRestoreY > 36)) {
              this.applyPendingScrollNow();
              this.scheduleScrollWork(cx2);
            }
          })
          .px(18)
          .py(14)
          .gap(12)
          .when(this.pickingSession && this.sessionCandidates.length > 0, (el) =>
            el.child(this.renderSessionPicker(p, liveAgentKind))
          )
          .when(Boolean(this.error), (el) =>
            el.child(
              v_flex()
                .p(12)
                .gap(10)
                .rounded(8)
                .border(1)
                .border_color(p.border)
                .bg(p.surface)
                .child(div().text_size(12.5).text_color(p.muted).child(this.error))
                .when(canFallbackTerm, (inner) =>
                  inner.child(
                    h_flex().child(
                      h_flex()
                        .id("btn-term-fallback")
                        .h(26)
                        .px(10)
                        .rounded(6)
                        .items_center()
                        .cursor_pointer()
                        .bg(p.cardBg)
                        .border(1)
                        .border_color(p.border)
                        .text_size(12)
                        .text_color(p.fg)
                        .hover((s) => s.bg(p.selected))
                        .on_mouse_down("left", (_e, cx2) => cx2.stop_propagation())
                        .on_click((_e, cx2) => {
                          this.mode = "terminal";
                          this.refresh(cx2, true);
                        })
                        .child(L.termFallbackBtn)
                    )
                  )
                )
            )
          )
          .when(!this.pickingSession && !this.error && renderedSegmentNodes.length === 0 && !this.loading, (el) =>
            el.child(
              div()
                .p(12)
                .text_size(12.5)
                .text_color(p.dim)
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
          .bg(p.chrome)
          .border_t(1)
          .border_color(p.border)
          .text_size(11)
          .text_color(p.dim)
          .child(L.hint)
          .child(
            h_flex()
              .gap(10)
              .items_center()
              .when(Boolean(current && !current.rawCodeOnly), (el) =>
                el.child(div().child(L.blocksCount(codeSegments.length)))
              )
              .child(
                div()
                  .id("btn-version")
                  .px(6)
                  .py(1)
                  .rounded(4)
                  .cursor_pointer()
                  .when(this.updateState === "available", (el) =>
                    el.bg(p.hover).text_color(p.accent).font_medium()
                  )
                  .when(this.updateState === "latest" || this.updateState === "copied", (el) =>
                    el.text_color(p.done)
                  )
                  .when(this.updateState === "checking" || this.updateState === "error", (el) =>
                    el.text_color(p.muted)
                  )
                  .when(this.updateState === "idle", (el) => el.text_color(p.dim))
                  .hover((s) => s.bg(p.hover).text_color(p.fg))
                  .on_mouse_down("left", (_e, cx2) => cx2.stop_propagation())
                  .on_click((_e, cx2) => this.onVersionClick(cx2))
                  .child(
                    this.updateState === "checking"
                      ? L.verChecking
                      : this.updateState === "latest"
                      ? L.verLatest(FOLIO_VERSION)
                      : this.updateState === "available"
                      ? L.verUpdate(this.latestVersion)
                      : this.updateState === "copied"
                      ? L.verCopied
                      : this.updateState === "error"
                      ? L.verErr
                      : `v${FOLIO_VERSION}`
                  )
              )
              .child(
                div()
                  .id("btn-lang")
                  .px(5)
                  .py(1)
                  .rounded(4)
                  .cursor_pointer()
                  .text_color(p.muted)
                  .hover((s) => s.bg(p.hover).text_color(p.fg))
                  .on_mouse_down("left", (_e, cx2) => cx2.stop_propagation())
                  .on_click((_e, cx2) => this.toggleLang(cx2))
                  .child(L.langBtn)
              )
          )
      );
  }
}
