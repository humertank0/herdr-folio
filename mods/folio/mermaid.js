import { div, PathBuilder } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";

export const MAX_MERMAID_NODES = 120;
export const MAX_MERMAID_EDGES = 240;

const CJK_WIDE_RE =
  /[\u1100-\u115f\u2e80-\u303e\u3040-\u33bf\u3400-\u4dbf\u4e00-\u9fff\ua000-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe6f\uff00-\uff60\uffe0-\uffe6]/;

export function isMermaidLang(lang) {
  return /^(?:mermaid|mmd)$/i.test(String(lang || "").trim());
}

export function parseHexColor(raw) {
  if (typeof raw !== "string") return null;
  const s = raw.trim();
  if (!s.startsWith("#")) return null;
  const hex = s.slice(1);
  if (/^[0-9a-fA-F]{3}$/.test(hex)) {
    return {
      r: parseInt(hex[0] + hex[0], 16),
      g: parseInt(hex[1] + hex[1], 16),
      b: parseInt(hex[2] + hex[2], 16),
      a: 1,
    };
  }
  if (/^[0-9a-fA-F]{4}$/.test(hex)) {
    return {
      r: parseInt(hex[0] + hex[0], 16),
      g: parseInt(hex[1] + hex[1], 16),
      b: parseInt(hex[2] + hex[2], 16),
      a: parseInt(hex[3] + hex[3], 16) / 255,
    };
  }
  if (/^[0-9a-fA-F]{6}$/.test(hex)) {
    return {
      r: parseInt(hex.slice(0, 2), 16),
      g: parseInt(hex.slice(2, 4), 16),
      b: parseInt(hex.slice(4, 6), 16),
      a: 1,
    };
  }
  if (/^[0-9a-fA-F]{8}$/.test(hex)) {
    return {
      r: parseInt(hex.slice(0, 2), 16),
      g: parseInt(hex.slice(2, 4), 16),
      b: parseInt(hex.slice(4, 6), 16),
      a: parseInt(hex.slice(6, 8), 16) / 255,
    };
  }
  return null;
}

export function toHex6({ r, g, b }) {
  const clampByte = (n) => Math.max(0, Math.min(255, Math.round(Number(n) || 0)));
  return (
    "#" +
    clampByte(r).toString(16).padStart(2, "0") +
    clampByte(g).toString(16).padStart(2, "0") +
    clampByte(b).toString(16).padStart(2, "0")
  );
}

export function toOpaqueHex(color, backdropHex = "#16181d") {
  const bg = parseHexColor(backdropHex) || { r: 22, g: 24, b: 29, a: 1 };
  const fg = parseHexColor(color);
  if (!fg || fg.a <= 0.001) return toHex6(bg);
  if (fg.a >= 0.999) return toHex6(fg);
  const a = fg.a;
  return toHex6({
    r: fg.r * a + bg.r * (1 - a),
    g: fg.g * a + bg.g * (1 - a),
    b: fg.b * a + bg.b * (1 - a),
  });
}

export function mixHex(hexA, hexB, weightB = 0.5) {
  const a = parseHexColor(hexA) || { r: 22, g: 24, b: 29, a: 1 };
  const b = parseHexColor(hexB) || { r: 228, g: 231, b: 238, a: 1 };
  const w = Math.max(0, Math.min(1, Number(weightB) || 0));
  return toHex6({
    r: a.r * (1 - w) + b.r * w,
    g: a.g * (1 - w) + b.g * w,
    b: a.b * (1 - w) + b.b * w,
  });
}

export function tintOver(accentHex, baseHex, opacity = 0.14) {
  const base = toOpaqueHex(baseHex, "#16181d");
  const fg = toOpaqueHex(accentHex, base);
  return mixHex(base, fg, opacity);
}

export function relLuminance(hex) {
  const c = parseHexColor(hex) || { r: 0, g: 0, b: 0 };
  const lin = (v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * lin(c.r) + 0.7152 * lin(c.g) + 0.0722 * lin(c.b);
}

export function contrastRatio(hex1, hex2) {
  const l1 = relLuminance(hex1);
  const l2 = relLuminance(hex2);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

export function ensureContrast(
  candidate,
  bgHex,
  fallbackDark = "#181a1f",
  fallbackLight = "#eef1f7",
  minRatio = 4.5
) {
  const bg = toOpaqueHex(bgHex, "#16181d");
  const darkPole = toOpaqueHex(fallbackDark, "#111318");
  const lightPole = toOpaqueHex(fallbackLight, "#f8f9fc");
  let pole = contrastRatio(darkPole, bg) >= contrastRatio(lightPole, bg) ? darkPole : lightPole;
  if (contrastRatio(pole, bg) < minRatio) {
    pole = contrastRatio("#111318", bg) >= contrastRatio("#f8f9fc", bg) ? "#111318" : "#f8f9fc";
  }

  const pc = parseHexColor(candidate);
  if (!pc || pc.a <= 0.05) return pole;

  const c = toOpaqueHex(candidate, bg);
  const ratio = contrastRatio(c, bg);
  if (ratio >= minRatio) return c;
  if (ratio < 1.6) return pole;

  for (let step = 1; step <= 10; step++) {
    const nudged = mixHex(c, pole, step / 10);
    if (contrastRatio(nudged, bg) >= minRatio) return nudged;
  }
  return pole;
}

function shortPaletteHash(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

export function resolveFolioPalette(rawTheme = {}, options = {}) {
  if (rawTheme && rawTheme.__folioPalette === true) return rawTheme;
  const t = rawTheme && typeof rawTheme === "object" ? rawTheme : {};
  const isOverlay = Boolean(options?.isOverlay);
  const appearanceHint =
    options?.appearance === "light" || options?.appearance === "dark" ? options.appearance : "";

  const rawFg = parseHexColor(t.foreground);
  let preferLight =
    appearanceHint === "light" ? true : appearanceHint === "dark" ? false : null;
  if (preferLight === null && rawFg && rawFg.a >= 0.35) {
    preferLight = relLuminance(toHex6(rawFg)) < 0.35;
  }
  const fallbackBackdrop = preferLight ? "#f7f6f2" : "#16181d";

  const panelCandidates = isOverlay
    ? [t.canvas, t.popover, t.surface, t.raised, t.background]
    : [t.canvas, t.surface, t.popover, t.raised, t.background];

  const opaquePanels = [];
  for (const cand of panelCandidates) {
    const p = parseHexColor(cand);
    if (p && p.a >= 0.35) {
      opaquePanels.push(toOpaqueHex(cand, fallbackBackdrop));
    }
  }

  let pageBg = "";
  if (rawFg && rawFg.a >= 0.35) {
    const fgRawHex = toHex6(rawFg);
    for (const cHex of opaquePanels) {
      if (contrastRatio(fgRawHex, cHex) >= 3.5) {
        pageBg = cHex;
        break;
      }
    }
  }
  if (!pageBg) {
    pageBg = opaquePanels[0] || fallbackBackdrop;
  }

  const isLight = relLuminance(pageBg) > 0.42;
  const fg = ensureContrast(t.foreground, pageBg, "#181a1f", "#eef1f7", 5.2);

  const pChrome = parseHexColor(t.chrome ?? t.surface);
  let chrome =
    pChrome && pChrome.a >= 0.35
      ? toOpaqueHex(t.chrome ?? t.surface, pageBg)
      : mixHex(pageBg, "#000000", isLight ? 0.045 : 0.16);
  if (contrastRatio(fg, chrome) < 4.0) {
    chrome = mixHex(pageBg, isLight ? "#000000" : "#ffffff", 0.045);
  }

  const pSurf = parseHexColor(t.surface ?? t.raised ?? t.chrome);
  let surface =
    pSurf && pSurf.a >= 0.35
      ? toOpaqueHex(t.surface ?? t.raised ?? t.chrome, pageBg)
      : mixHex(pageBg, fg, 0.05);
  if (contrastRatio(fg, surface) < 4.0) {
    surface = mixHex(pageBg, fg, 0.05);
  }

  let cardBg = "";
  const pBg = parseHexColor(t.background);
  if (pBg && pBg.a >= 0.35) {
    const candBg = toOpaqueHex(t.background, pageBg);
    if (contrastRatio(fg, candBg) >= 4.5) {
      cardBg = candBg;
    }
  }
  if (!cardBg) {
    const pInput = parseHexColor(t.input);
    if (isLight && pInput && pInput.a >= 0.5) {
      const candInput = toOpaqueHex(t.input, pageBg);
      if (contrastRatio(fg, candInput) >= 4.5) {
        cardBg = candInput;
      }
    }
  }
  if (!cardBg) {
    cardBg = isLight ? mixHex(pageBg, "#ffffff", 0.75) : mixHex(pageBg, "#000000", 0.24);
  }

  const cardHeaderBg =
    surface !== cardBg && contrastRatio(fg, surface) >= 4.2
      ? surface
      : mixHex(cardBg, fg, isLight ? 0.055 : 0.07);

  const pHover = parseHexColor(t.hover);
  let hover = pHover && pHover.a > 0.01 ? toOpaqueHex(t.hover, pageBg) : "";
  if (!hover || contrastRatio(fg, hover) < 3.8 || contrastRatio(hover, pageBg) < 1.04) {
    hover = mixHex(pageBg, fg, isLight ? 0.075 : 0.09);
  }

  const pSel = parseHexColor(t.selected ?? t.raised);
  let selected = pSel && pSel.a > 0.01 ? toOpaqueHex(t.selected ?? t.raised, pageBg) : "";
  if (!selected || contrastRatio(fg, selected) < 3.6 || contrastRatio(selected, pageBg) < 1.07) {
    selected = mixHex(pageBg, fg, isLight ? 0.13 : 0.15);
  }

  let muted = ensureContrast(t.muted, pageBg, "#424856", "#a2aab8", 3.6);
  muted = ensureContrast(muted, chrome, "#424856", "#a2aab8", 3.4);

  let dim = ensureContrast(t.dim, pageBg, "#596070", "#858e9f", 2.9);
  dim = ensureContrast(dim, chrome, "#596070", "#858e9f", 2.8);

  const pBorder = parseHexColor(t.border);
  let border = pBorder && pBorder.a > 0.02 ? toOpaqueHex(t.border, pageBg) : "";
  if (!border || contrastRatio(border, pageBg) < 1.14) {
    border = mixHex(pageBg, fg, isLight ? 0.18 : 0.16);
  }
  const borderStrong = mixHex(border, fg, isLight ? 0.24 : 0.22);

  let accent = ensureContrast(t.accent, pageBg, "#1b57b8", "#5899ff", 3.1);
  accent = ensureContrast(accent, hover, "#1b57b8", "#5899ff", 2.9);
  const accentFg = ensureContrast(t.accent_foreground, accent, "#111318", "#ffffff", 4.5);

  const done = ensureContrast(t.done, cardBg, "#157347", "#3fb97c", 3.0);
  const doneTint = tintOver(done, cardBg, isLight ? 0.14 : 0.2);
  const working = ensureContrast(t.working ?? t.ansi3, pageBg, "#9a6700", "#e5c07b", 2.8);

  const blocked = ensureContrast(t.blocked ?? t.ansi1, pageBg, "#c92a2a", "#f06565", 3.1);
  const nodeBg = isLight ? cardBg : surface;
  const accentTint = tintOver(accent, nodeBg, isLight ? 0.055 : 0.12);
  const subgraphBg = mixHex(pageBg, fg, isLight ? 0.04 : 0.05);
  const inlineBg = mixHex(pageBg, fg, isLight ? 0.065 : 0.085);

  let selection = "";
  const pSelection = parseHexColor(t.selection);
  if (pSelection && pSelection.a >= 0.15) {
    const candSel = toOpaqueHex(t.selection, pageBg);
    if (candSel !== pageBg && contrastRatio(fg, candSel) >= 2.8) {
      selection = candSel;
    }
  }
  if (!selection) {
    selection = tintOver(accent, pageBg, isLight ? 0.2 : 0.28);
  }

  const sig = [
    isLight ? "L" : "D",
    pageBg,
    fg,
    chrome,
    surface,
    cardBg,
    cardHeaderBg,
    hover,
    selected,
    inlineBg,
    muted,
    dim,
    border,
    accent,
    done,
    working,
    blocked,
    selection,
  ].join("|");

  return {
    __folioPalette: true,
    isLight,
    appearance: isLight ? "light" : "dark",
    pageBg,
    fg,
    chrome,
    surface,
    cardBg,
    cardHeaderBg,
    hover,
    selected,
    inlineBg,
    muted,
    dim,
    border,
    borderStrong,
    accent,
    accentFg,
    accentTint,
    done,
    doneTint,
    working,
    blocked,
    nodeBg,
    subgraphBg,
    selection,
    sig,
    shortHash: shortPaletteHash(sig),
  };
}

export function buildGpuiBaseThemeSpec(paletteOrRaw, existingBaseTheme = null) {
  const p = resolveFolioPalette(paletteOrRaw);
  const numOr = (v, fb) => (typeof v === "number" && Number.isFinite(v) ? v : fb);
  const sp = existingBaseTheme?.spacing || {};
  const rd = existingBaseTheme?.radius || {};
  // Note: In gpui-base (shadcn-style ColorTokens), `accent`, `muted`, and `secondary`
  // are neutral surface fills (used as backgrounds for inline `code`, blockquotes,
  // table headers, and hovered items), NOT brand blue! Mapping `accent` to `p.accent`
  // paints loud blue pills behind white text in TextView.markdown.
  return {
    appearance: p.isLight ? "light" : "dark",
    tokens: {
      colors: {
        background: p.pageBg,
        foreground: p.fg,
        surface: p.cardBg,
        surface_foreground: p.fg,
        primary: p.accent,
        primary_foreground: p.accentFg,
        secondary: p.hover,
        secondary_foreground: p.fg,
        muted: p.inlineBg,
        muted_foreground: p.muted,
        accent: p.inlineBg,
        accent_foreground: p.fg,
        destructive: p.blocked,
        destructive_foreground: ensureContrast("#ffffff", p.blocked, "#111318", "#ffffff", 4.5),
        border: p.border,
        input: p.border,
        ring: p.borderStrong,
        selection: p.selection,
      },
      spacing: {
        xxs: numOr(sp.xxs, 2),
        xs: numOr(sp.xs, 4),
        sm: numOr(sp.sm, 8),
        md: numOr(sp.md, 12),
        lg: numOr(sp.lg, 16),
        xl: numOr(sp.xl, 24),
        xxl: numOr(sp.xxl, 32),
      },
      radius: {
        none: numOr(rd.none, 0),
        sm: numOr(rd.sm, 4),
        md: numOr(rd.md, 6),
        lg: numOr(rd.lg, 8),
        xl: numOr(rd.xl, 12),
        full: numOr(rd.full, 9999),
      },
    },
  };
}

export function cleanMermaidLabel(raw) {
  let s = String(raw ?? "").trim();
  if (
    (s.startsWith('"') && s.endsWith('"') && s.length >= 2) ||
    (s.startsWith("'") && s.endsWith("'") && s.length >= 2)
  ) {
    s = s.slice(1, -1);
  }
  if (s.startsWith("`") && s.endsWith("`") && s.length >= 2) {
    s = s.slice(1, -1);
  }
  s = s
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/\\n/g, "\n")
    .replace(/<\/?(?:b|strong|i|em|u|s|small|sub|sup|span|code)\b[^>]*>/gi, "")
    .replace(/&quot;|#quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&nbsp;/gi, " ")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&amp;/gi, "&")
    .replace(/#35;/g, "#")
    .replace(/#59;/g, ";");

  const lines = s
    .split("\n")
    .map((l) => l.trim())
    .filter((l, idx, arr) => l.length > 0 || (idx > 0 && idx + 1 < arr.length));
  return lines.length > 0 ? lines : [""];
}

export function estimateLineUnits(line) {
  let units = 0;
  for (const ch of String(line || "")) {
    const cp = ch.codePointAt(0) || 0;
    if (cp > 0xffff || CJK_WIDE_RE.test(ch)) {
      units += 1.02;
    } else if (/[A-ZMW@#%&]/.test(ch)) {
      units += 0.68;
    } else {
      units += 0.56;
    }
  }
  return units;
}

function measureLabelBox(lines, shape, scale = 1) {
  if (shape === "state_start" || shape === "state_end") {
    const d = Math.round(20 * scale);
    return { w: d, h: d };
  }
  const safeLines = Array.isArray(lines) && lines.length > 0 ? lines : [""];
  let maxUnits = 1.5;
  for (const l of safeLines) {
    const u = estimateLineUnits(l);
    if (u > maxUnits) maxUnits = u;
  }
  const baseUnitPx = 13.2 * scale;
  const lineH = Math.round(18.5 * scale);
  const padX =
    shape === "diamond" || shape === "hexagon"
      ? 38 * scale
      : shape === "stadium" || shape === "circle"
      ? 30 * scale
      : shape === "subroutine"
      ? 32 * scale
      : 24 * scale;
  const padY =
    shape === "diamond" || shape === "cylinder"
      ? 22 * scale
      : 16 * scale;

  const minW = shape === "circle" ? 48 * scale : 68 * scale;
  const minH = 36 * scale;
  let w = Math.max(minW, Math.ceil(maxUnits * baseUnitPx + padX));
  let h = Math.max(minH, Math.ceil(safeLines.length * lineH + padY));
  if (shape === "circle") {
    const d = Math.max(w, h);
    w = d;
    h = d;
  }
  return { w, h };
}

function preprocessLines(rawCode) {
  let text = String(rawCode ?? "")
    .replace(/^\uFEFF/, "")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n");

  // Strip YAML frontmatter if present
  if (/^---\s*\n/.test(text)) {
    const endIdx = text.indexOf("\n---", 3);
    if (endIdx !== -1) {
      const after = text.indexOf("\n", endIdx + 4);
      text = after !== -1 ? text.slice(after + 1) : "";
    }
  }
  // Strip %%{init: ...}%% directives
  text = text.replace(/%%\{[\s\S]*?\}%%/g, "");

  const out = [];
  for (const rawLine of text.split("\n")) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith("%%")) continue;
    // Strip inline %% comment outside quotes
    let inQ = false;
    let qChar = "";
    let cut = rawLine.length;
    for (let i = 0; i < rawLine.length - 1; i++) {
      const c = rawLine[i];
      if (inQ) {
        if (c === qChar && rawLine[i - 1] !== "\\") inQ = false;
      } else if (c === '"' || c === "'") {
        inQ = true;
        qChar = c;
      } else if (c === "%" && rawLine[i + 1] === "%") {
        cut = i;
        break;
      }
    }
    const clean = rawLine.slice(0, cut).trim();
    if (clean) out.push(clean);
  }
  return out;
}

function splitTopLevelStatements(lines) {
  const stmts = [];
  for (const line of lines) {
    let inQ = false;
    let qChar = "";
    let depth = 0;
    let start = 0;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (inQ) {
        if (c === qChar && line[i - 1] !== "\\") inQ = false;
        continue;
      }
      if (c === '"' || c === "'") {
        inQ = true;
        qChar = c;
      } else if (c === "[" || c === "(" || c === "{") {
        depth += 1;
      } else if (c === "]" || c === ")" || c === "}") {
        depth = Math.max(0, depth - 1);
      } else if (c === ";" && depth === 0) {
        const part = line.slice(start, i).trim();
        if (part) stmts.push(part);
        start = i + 1;
      }
    }
    const tail = line.slice(start).trim();
    if (tail) stmts.push(tail);
  }
  return stmts;
}

function splitTopLevelAmpersand(segment) {
  const parts = [];
  let inQ = false;
  let qChar = "";
  let depth = 0;
  let start = 0;
  for (let i = 0; i < segment.length; i++) {
    const c = segment[i];
    if (inQ) {
      if (c === qChar && segment[i - 1] !== "\\") inQ = false;
      continue;
    }
    if (c === '"' || c === "'") {
      inQ = true;
      qChar = c;
    } else if (c === "[" || c === "(" || c === "{") {
      depth += 1;
    } else if (c === "]" || c === ")" || c === "}") {
      depth = Math.max(0, depth - 1);
    } else if (c === "&" && depth === 0) {
      const p = segment.slice(start, i).trim();
      if (p) parts.push(p);
      start = i + 1;
    }
  }
  const tail = segment.slice(start).trim();
  if (tail) parts.push(tail);
  return parts;
}

function stripClassSuffix(token) {
  let s = token.trim();
  // Strip trailing :::className outside brackets/quotes
  const m = /^(.*?):::[A-Za-z0-9_-]+\s*$/.exec(s);
  if (m) s = m[1].trim();
  return s;
}

function parseNodeToken(rawToken) {
  const s = stripClassSuffix(rawToken);
  if (!s) return null;

  const idMatch = /^([A-Za-z0-9_\u4e00-\u9fff.-]+)\s*(.*)$/s.exec(s);
  if (!idMatch) return null;
  const id = idMatch[1];
  const rest = idMatch[2].trim();
  if (!rest) {
    return { id, explicitLabel: null, shape: null };
  }

  const shapes = [
    { open: "(((", close: ")))", shape: "circle" },
    { open: "((", close: "))", shape: "circle" },
    { open: "([", close: "])", shape: "stadium" },
    { open: "[[", close: "]]", shape: "subroutine" },
    { open: "[(", close: ")]", shape: "cylinder" },
    { open: "{{", close: "}}", shape: "hexagon" },
    { open: "{", close: "}", shape: "diamond" },
    { open: "(", close: ")", shape: "round" },
    { open: ">", close: "]", shape: "asymmetric" },
    { open: "[", close: "]", shape: "rect" },
  ];

  for (const spec of shapes) {
    if (rest.startsWith(spec.open) && rest.endsWith(spec.close) && rest.length >= spec.open.length + spec.close.length) {
      const inner = rest.slice(spec.open.length, rest.length - spec.close.length);
      return {
        id,
        explicitLabel: cleanMermaidLabel(inner),
        shape: spec.shape,
      };
    }
  }

  return { id, explicitLabel: null, shape: null };
}

function matchArrowAt(str, pos) {
  const slice = str.slice(pos);

  // 1. Pre-labeled edges: `-- text -->`, `-. text .->`, `== text ==>`, `-- text ---`
  let m = /^-\.\s+([^\n]+?)\s+\.->(?:\|([^|]*)\|)?/.exec(slice);
  if (m) {
    return {
      len: m[0].length,
      style: "dotted",
      arrow: "arrow",
      label: (m[2] ?? m[1]).trim(),
    };
  }
  m = /^==\s+([^\n]+?)\s+==+>(?:\|([^|]*)\|)?/.exec(slice);
  if (m) {
    return {
      len: m[0].length,
      style: "thick",
      arrow: "arrow",
      label: (m[2] ?? m[1]).trim(),
    };
  }
  m = /^--\s+([^\n]+?)\s+(--+>|---+|--+[xo])(?:\|([^|]*)\|)?/.exec(slice);
  if (m) {
    const op = m[2];
    return {
      len: m[0].length,
      style: "solid",
      arrow: op.endsWith("-") ? "none" : "arrow",
      label: (m[3] ?? m[1]).trim(),
    };
  }

  // 2. Direct operators with optional `|label|`
  m = /^(<--+>|<-+\.->|<==+>)(?:\s*\|([^|]*)\|)?/.exec(slice);
  if (m) {
    const op = m[1];
    const style = op.includes(".") ? "dotted" : op.includes("=") ? "thick" : "solid";
    return { len: m[0].length, style, arrow: "both", label: (m[2] || "").trim() };
  }
  m = /^(-\.+->|-\.+-)(?:\s*\|([^|]*)\|)?/.exec(slice);
  if (m) {
    const op = m[1];
    return {
      len: m[0].length,
      style: "dotted",
      arrow: op.endsWith(">") ? "arrow" : "none",
      label: (m[2] || "").trim(),
    };
  }
  m = /^(==+>|===+)(?:\s*\|([^|]*)\|)?/.exec(slice);
  if (m) {
    const op = m[1];
    return {
      len: m[0].length,
      style: "thick",
      arrow: op.endsWith(">") ? "arrow" : "none",
      label: (m[2] || "").trim(),
    };
  }
  m = /^(--+>|---+|--+[xo])(?:\s*\|([^|]*)\|)?/.exec(slice);
  if (m) {
    const op = m[1];
    return {
      len: m[0].length,
      style: "solid",
      arrow: op.endsWith("-") ? "none" : "arrow",
      label: (m[2] || "").trim(),
    };
  }

  return null;
}

function scanFlowchartChain(stmt) {
  const segments = [];
  const ops = [];
  let inQ = false;
  let qChar = "";
  let depth = 0;
  let segStart = 0;

  for (let i = 0; i < stmt.length; i++) {
    const c = stmt[i];
    if (inQ) {
      if (c === qChar && stmt[i - 1] !== "\\") inQ = false;
      continue;
    }
    if (c === '"' || c === "'") {
      inQ = true;
      qChar = c;
      continue;
    }
    if (c === "[" || c === "(" || c === "{") {
      depth += 1;
      continue;
    }
    if (c === "]" || c === ")" || c === "}") {
      depth = Math.max(0, depth - 1);
      continue;
    }
    if (depth === 0 && (c === "-" || c === "=" || c === "<")) {
      const hit = matchArrowAt(stmt, i);
      if (hit) {
        const left = stmt.slice(segStart, i).trim();
        if (left) {
          segments.push(left);
          ops.push(hit);
          i += hit.len - 1;
          segStart = i + 1;
        }
      }
    }
  }
  const tail = stmt.slice(segStart).trim();
  if (tail) segments.push(tail);
  return { segments, ops };
}

function parseFlowchart(stmts, headerDir) {
  const direction = /^(?:LR|RL|TD|TB|BT)$/i.test(headerDir || "")
    ? headerDir.toUpperCase().replace("TB", "TD")
    : "TD";

  const nodes = new Map();
  const edges = [];
  const subgraphs = [];
  const sgStack = [];

  const upsertNode = (spec) => {
    if (!spec || !spec.id) return null;
    let existing = nodes.get(spec.id);
    if (!existing) {
      if (nodes.size >= MAX_MERMAID_NODES) return null;
      existing = {
        id: spec.id,
        lines: spec.explicitLabel || [spec.id],
        shape: spec.shape || "rect",
        subgraphId: sgStack.length > 0 ? sgStack[sgStack.length - 1].id : "",
      };
      nodes.set(spec.id, existing);
    } else {
      if (spec.explicitLabel) existing.lines = spec.explicitLabel;
      if (spec.shape) existing.shape = spec.shape;
      if (!existing.subgraphId && sgStack.length > 0) {
        existing.subgraphId = sgStack[sgStack.length - 1].id;
      }
    }
    for (const sg of sgStack) {
      sg.nodeIds.add(spec.id);
    }
    return existing;
  };

  for (const stmt of stmts) {
    if (/^(?:classDef|class|style|linkStyle|click)\b/i.test(stmt)) {
      continue;
    }
    const dirMatch = /^direction\s+(LR|RL|TD|TB|BT)$/i.exec(stmt);
    if (dirMatch) {
      continue;
    }
    const sgMatch = /^subgraph\s+(.+)$/i.exec(stmt);
    if (sgMatch) {
      const rawSg = sgMatch[1].trim();
      let sgId = `sg_${subgraphs.length + 1}`;
      let sgTitle = rawSg;
      const bracketM = /^([A-Za-z0-9_\u4e00-\u9fff.-]+)\s*\[(.+)\]\s*$/.exec(rawSg);
      if (bracketM) {
        sgId = bracketM[1];
        sgTitle = cleanMermaidLabel(bracketM[2]).join(" ");
      } else {
        sgTitle = cleanMermaidLabel(rawSg).join(" ");
        if (/^[A-Za-z0-9_\u4e00-\u9fff.-]+$/.test(rawSg)) sgId = rawSg;
      }
      const sgObj = { id: sgId, title: sgTitle, nodeIds: new Set() };
      subgraphs.push(sgObj);
      sgStack.push(sgObj);
      continue;
    }
    if (/^end$/i.test(stmt)) {
      if (sgStack.length > 0) sgStack.pop();
      continue;
    }

    const { segments, ops } = scanFlowchartChain(stmt);
    if (ops.length === 0 || segments.length < 2) {
      for (const part of splitTopLevelAmpersand(stmt)) {
        const spec = parseNodeToken(part);
        if (spec && (spec.explicitLabel || !/\s/.test(part))) {
          upsertNode(spec);
        }
      }
      continue;
    }

    const groupNodes = segments.map((seg) =>
      splitTopLevelAmpersand(seg)
        .map((tok) => upsertNode(parseNodeToken(tok)))
        .filter(Boolean)
    );

    for (let k = 0; k < ops.length && k + 1 < groupNodes.length; k++) {
      const fromList = groupNodes[k];
      const toList = groupNodes[k + 1];
      const op = ops[k];
      const labelLines = op.label ? cleanMermaidLabel(op.label) : [];
      for (const u of fromList) {
        for (const v of toList) {
          if (edges.length >= MAX_MERMAID_EDGES) break;
          edges.push({
            from: u.id,
            to: v.id,
            style: op.style,
            arrow: op.arrow,
            labelLines,
          });
        }
      }
    }
  }

  // Filter out empty subgraphs or subgraphs whose ID collided with a node edge target
  const validSubgraphs = subgraphs
    .filter((sg) => sg.nodeIds.size > 0)
    .map((sg) => ({ id: sg.id, title: sg.title, nodeIds: Array.from(sg.nodeIds) }));

  if (nodes.size === 0) {
    return { ok: false, reason: "empty", diagramType: "flowchart" };
  }

  return {
    ok: true,
    kind: "graph",
    diagramType: "flowchart",
    direction,
    nodes: Array.from(nodes.values()),
    edges,
    subgraphs: validSubgraphs,
  };
}

function parseStateDiagram(stmts) {
  let direction = "TD";
  const nodes = new Map();
  const edges = [];
  const subgraphs = [];
  const sgStack = [];
  let starSeq = 0;
  let noteSeq = 0;
  let inMultilineNote = null;

  const upsertState = (id, labelLines = null, shape = "round") => {
    if (!id) return null;
    let st = nodes.get(id);
    if (!st) {
      if (nodes.size >= MAX_MERMAID_NODES) return null;
      st = {
        id,
        lines: labelLines || [id],
        shape,
        subgraphId: sgStack.length > 0 ? sgStack[sgStack.length - 1].id : "",
      };
      nodes.set(id, st);
    } else if (labelLines) {
      st.lines = labelLines;
    }
    for (const sg of sgStack) sg.nodeIds.add(id);
    return st;
  };

  for (const stmt of stmts) {
    if (inMultilineNote) {
      if (/^end\s+note$/i.test(stmt)) {
        const noteId = `__note_${++noteSeq}`;
        upsertState(noteId, cleanMermaidLabel(inMultilineNote.lines.join("\n")), "rect");
        if (nodes.has(inMultilineNote.target) && edges.length < MAX_MERMAID_EDGES) {
          edges.push({
            from: inMultilineNote.target,
            to: noteId,
            style: "dotted",
            arrow: "none",
            labelLines: [],
          });
        }
        inMultilineNote = null;
      } else {
        inMultilineNote.lines.push(stmt);
      }
      continue;
    }

    const dirM = /^direction\s+(LR|RL|TD|TB|BT)$/i.exec(stmt);
    if (dirM) {
      direction = dirM[1].toUpperCase().replace("TB", "TD");
      continue;
    }
    if (/^(?:classDef|class|style|hide)\b/i.test(stmt)) continue;

    if (stmt === "}") {
      if (sgStack.length > 0) sgStack.pop();
      continue;
    }

    const compM = /^state\s+(?:"([^"]+)"\s+as\s+)?([A-Za-z0-9_\u4e00-\u9fff.-]+)\s*\{\s*$/i.exec(stmt);
    if (compM) {
      const sgId = compM[2];
      const sgTitle = compM[1] ? cleanMermaidLabel(compM[1]).join(" ") : sgId;
      const sg = { id: sgId, title: sgTitle, nodeIds: new Set() };
      subgraphs.push(sg);
      sgStack.push(sg);
      continue;
    }

    const aliasM = /^state\s+"([^"]+)"\s+as\s+([A-Za-z0-9_\u4e00-\u9fff.-]+)\s*(?:<<(\w+)>>)?$/i.exec(stmt);
    if (aliasM) {
      const shape = /choice|fork|join/i.test(aliasM[3] || "") ? "diamond" : "round";
      upsertState(aliasM[2], cleanMermaidLabel(aliasM[1]), shape);
      continue;
    }

    const noteSingleM = /^note\s+(?:left|right)\s+of\s+([A-Za-z0-9_\u4e00-\u9fff.-]+)\s*:\s*(.+)$/i.exec(stmt);
    if (noteSingleM) {
      const target = noteSingleM[1];
      upsertState(target);
      const noteId = `__note_${++noteSeq}`;
      upsertState(noteId, cleanMermaidLabel(noteSingleM[2]), "rect");
      if (edges.length < MAX_MERMAID_EDGES) {
        edges.push({ from: target, to: noteId, style: "dotted", arrow: "none", labelLines: [] });
      }
      continue;
    }

    const noteOpenM = /^note\s+(?:left|right)\s+of\s+([A-Za-z0-9_\u4e00-\u9fff.-]+)\s*$/i.exec(stmt);
    if (noteOpenM) {
      upsertState(noteOpenM[1]);
      inMultilineNote = { target: noteOpenM[1], lines: [] };
      continue;
    }

    const transM =
      /^(\[\*\]|(?:[A-Za-z0-9_\u4e00-\u9fff.]|-(?![->]))+)\s*--+>\s*(\[\*\]|[A-Za-z0-9_\u4e00-\u9fff.-]+)(?:\s*:\s*(.+))?$/.exec(
        stmt
      );
    if (transM) {
      let fromId = transM[1];
      let toId = transM[2];
      const lbl = transM[3] ? cleanMermaidLabel(transM[3]) : [];
      if (fromId === "[*]") {
        fromId = `__start_${++starSeq}`;
        upsertState(fromId, [""], "state_start");
      } else {
        upsertState(fromId);
      }
      if (toId === "[*]") {
        toId = `__end_${++starSeq}`;
        upsertState(toId, [""], "state_end");
      } else {
        upsertState(toId);
      }
      if (edges.length < MAX_MERMAID_EDGES) {
        edges.push({ from: fromId, to: toId, style: "solid", arrow: "arrow", labelLines: lbl });
      }
      continue;
    }

    const descM = /^([A-Za-z0-9_\u4e00-\u9fff.-]+)\s*:\s*(.+)$/.exec(stmt);
    if (descM) {
      const existing = nodes.get(descM[1]);
      const extra = cleanMermaidLabel(descM[2]);
      if (existing && existing.lines[0] !== descM[1]) {
        existing.lines = [...existing.lines, ...extra];
      } else {
        upsertState(descM[1], [descM[1], ...extra]);
      }
    }
  }

  if (nodes.size === 0) {
    return { ok: false, reason: "empty", diagramType: "stateDiagram" };
  }

  return {
    ok: true,
    kind: "graph",
    diagramType: "stateDiagram",
    direction,
    nodes: Array.from(nodes.values()),
    edges,
    subgraphs: subgraphs
      .filter((sg) => sg.nodeIds.size > 0)
      .map((sg) => ({ id: sg.id, title: sg.title, nodeIds: Array.from(sg.nodeIds) })),
  };
}

function parseSequenceDiagram(stmts) {
  const participants = new Map();
  const events = [];
  const blockStack = [];
  const blocks = [];

  const ensureParticipant = (id, aliasLines = null, kind = "participant") => {
    const cleanId = id.trim().replace(/^"|"$/g, "");
    if (!cleanId) return null;
    let p = participants.get(cleanId);
    if (!p) {
      if (participants.size >= 40) return null;
      p = {
        id: cleanId,
        lines: aliasLines || cleanMermaidLabel(cleanId),
        actor: kind === "actor",
        index: participants.size,
      };
      participants.set(cleanId, p);
    } else if (aliasLines) {
      p.lines = aliasLines;
      if (kind === "actor") p.actor = true;
    }
    return p;
  };

  for (const stmt of stmts) {
    if (/^(?:autonumber|activate|deactivate|destroy|create|link|links|properties|details|title)\b/i.test(stmt)) {
      const titleM = /^title\s*:?\s*(.+)$/i.exec(stmt);
      if (titleM) {
        events.push({ type: "title", lines: cleanMermaidLabel(titleM[1]) });
      }
      continue;
    }

    const partM = /^(participant|actor)\s+("[^"]+"|[^\s]+)(?:\s+as\s+(.+))?$/i.exec(stmt);
    if (partM) {
      const kind = partM[1].toLowerCase();
      const id = partM[2].replace(/^"|"$/g, "");
      const alias = partM[3] ? cleanMermaidLabel(partM[3]) : cleanMermaidLabel(id);
      ensureParticipant(id, alias, kind);
      continue;
    }

    const noteM = /^Note\s+(left of|right of|over)\s+([^:]+):\s*(.+)$/i.exec(stmt);
    if (noteM) {
      const placement = noteM[1].toLowerCase();
      const targets = noteM[2]
        .split(",")
        .map((x) => ensureParticipant(x))
        .filter(Boolean);
      if (targets.length > 0) {
        events.push({
          type: "note",
          placement,
          from: targets[0].id,
          to: targets[targets.length - 1].id,
          lines: cleanMermaidLabel(noteM[3]),
        });
      }
      continue;
    }

    const blockOpenM = /^(loop|alt|opt|par|critical|break|rect)\b(.*)$/i.exec(stmt);
    if (blockOpenM) {
      const b = {
        kind: blockOpenM[1].toUpperCase(),
        label: cleanMermaidLabel(blockOpenM[2] || "").join(" "),
        startEventIdx: events.length,
        endEventIdx: events.length,
        dividers: [],
      };
      blockStack.push(b);
      blocks.push(b);
      continue;
    }
    const blockMidM = /^(else|and|option)\b(.*)$/i.exec(stmt);
    if (blockMidM && blockStack.length > 0) {
      blockStack[blockStack.length - 1].dividers.push({
        kind: blockMidM[1].toUpperCase(),
        label: cleanMermaidLabel(blockMidM[2] || "").join(" "),
        eventIdx: events.length,
      });
      continue;
    }
    if (/^end$/i.test(stmt) && blockStack.length > 0) {
      const closed = blockStack.pop();
      closed.endEventIdx = Math.max(closed.startEventIdx, events.length - 1);
      continue;
    }

    const msgM =
      /^("[^"]+"|(?:[A-Za-z0-9_\u4e00-\u9fff.]|-(?![->xo)]))+)\s*(<<->>|<<-->>|->>|-->>|->|-->|-x|--x|-\)|--\))\s*[+-]?("[^"]+"|[A-Za-z0-9_\u4e00-\u9fff.-]+)(?:\s*:\s*(.*))?$/.exec(
        stmt
      );
    if (msgM) {
      const pFrom = ensureParticipant(msgM[1]);
      const op = msgM[2];
      const pTo = ensureParticipant(msgM[3]);
      const rawMsg = (msgM[4] || "").trim();
      if (pFrom && pTo && events.length < MAX_MERMAID_EDGES) {
        events.push({
          type: "msg",
          from: pFrom.id,
          to: pTo.id,
          dotted: op.includes("--"),
          arrow: op.includes("<<") ? "both" : "arrow",
          lines: rawMsg ? cleanMermaidLabel(rawMsg) : [],
        });
      }
    }
  }

  while (blockStack.length > 0) {
    const b = blockStack.pop();
    b.endEventIdx = Math.max(b.startEventIdx, events.length - 1);
  }

  if (participants.size === 0) {
    return { ok: false, reason: "empty", diagramType: "sequenceDiagram" };
  }

  return {
    ok: true,
    kind: "sequence",
    diagramType: "sequenceDiagram",
    participants: Array.from(participants.values()),
    events,
    blocks,
  };
}

export function parseMermaid(rawCode) {
  const lines = preprocessLines(rawCode);
  if (lines.length === 0) {
    return { ok: false, reason: "empty", diagramType: "" };
  }

  const header = lines[0];
  const stmts = splitTopLevelStatements(lines.slice(1));

  const flowM = /^(?:flowchart|graph)(?:\s+(LR|RL|TD|TB|BT))?\s*$/i.exec(header);
  if (flowM) {
    return parseFlowchart(stmts, flowM[1] || "TD");
  }

  if (/^stateDiagram(?:-v2)?\s*$/i.test(header)) {
    return parseStateDiagram(stmts);
  }

  if (/^sequenceDiagram\s*$/i.test(header)) {
    return parseSequenceDiagram(stmts);
  }

  const firstWord = (header.split(/\s+/)[0] || "").trim();
  return { ok: false, reason: "unsupported", diagramType: firstWord };
}

function layoutGraph(parsed, scale = 1) {
  const dir = parsed.direction || "TD";
  const isHorizontal = dir === "LR" || dir === "RL";
  const isReversed = dir === "RL" || dir === "BT";

  const nodeMap = new Map();
  parsed.nodes.forEach((n, idx) => {
    const box = measureLabelBox(n.lines, n.shape, scale);
    nodeMap.set(n.id, {
      ...n,
      orderIdx: idx,
      w: box.w,
      h: box.h,
      rank: 0,
      posInRank: 0,
      x: 0,
      y: 0,
    });
  });

  // 1. Cycle breaking via DFS to form a DAG for ranking
  const adj = new Map();
  for (const n of nodeMap.keys()) adj.set(n, []);
  const dagEdges = [];
  parsed.edges.forEach((e, idx) => {
    if (!nodeMap.has(e.from) || !nodeMap.has(e.to)) return;
    if (e.from === e.to) {
      dagEdges.push({ ...e, idx, selfLoop: true, reversed: false, dagFrom: e.from, dagTo: e.to });
      return;
    }
    adj.get(e.from).push({ to: e.to, idx });
    dagEdges.push({ ...e, idx, selfLoop: false, reversed: false, dagFrom: e.from, dagTo: e.to });
  });

  const state = new Map(); // 0 unvisited, 1 visiting, 2 visited
  const backEdgeIdxs = new Set();
  const dfs = (u) => {
    state.set(u, 1);
    for (const { to, idx } of adj.get(u) || []) {
      const st = state.get(to) || 0;
      if (st === 1) {
        backEdgeIdxs.add(idx);
      } else if (st === 0) {
        dfs(to);
      }
    }
    state.set(u, 2);
  };
  for (const id of nodeMap.keys()) {
    if (!state.get(id)) dfs(id);
  }

  const outDag = new Map();
  const inDag = new Map();
  for (const id of nodeMap.keys()) {
    outDag.set(id, []);
    inDag.set(id, []);
  }
  for (const de of dagEdges) {
    if (de.selfLoop) continue;
    if (backEdgeIdxs.has(de.idx)) {
      de.reversed = true;
      de.dagFrom = de.to;
      de.dagTo = de.from;
    }
    outDag.get(de.dagFrom).push(de.dagTo);
    inDag.get(de.dagTo).push(de.dagFrom);
  }

  // 2. Topological sort + forward earliest-rank & root-slack tightening
  const inDeg = new Map();
  const queue = [];
  for (const [id, preds] of inDag.entries()) {
    inDeg.set(id, preds.length);
    if (preds.length === 0) queue.push(id);
  }
  const topo = [];
  while (queue.length > 0) {
    const u = queue.shift();
    topo.push(u);
    for (const v of outDag.get(u) || []) {
      const nd = (inDeg.get(v) || 0) - 1;
      inDeg.set(v, nd);
      if (nd === 0) queue.push(v);
    }
  }
  // Safety fallback if any cycle remained
  for (const id of nodeMap.keys()) {
    if (!topo.includes(id)) topo.push(id);
  }

  const earliest = new Map();
  for (const id of nodeMap.keys()) earliest.set(id, 0);
  for (const u of topo) {
    const ru = earliest.get(u) || 0;
    for (const v of outDag.get(u) || []) {
      if (ru + 1 > (earliest.get(v) || 0)) {
        earliest.set(v, ru + 1);
      }
    }
  }

  // Compute latest permissible rank anchored to each sink's earliest rank,
  // then pull zero-indegree roots forward so parallel towers align cleanly at their merge node
  const latest = new Map();
  for (let i = topo.length - 1; i >= 0; i--) {
    const u = topo[i];
    const succs = outDag.get(u) || [];
    if (succs.length === 0) {
      latest.set(u, earliest.get(u) || 0);
    } else {
      let minSucc = Infinity;
      for (const v of succs) {
        const lv = latest.get(v) ?? earliest.get(v) ?? 0;
        if (lv - 1 < minSucc) minSucc = lv - 1;
      }
      latest.set(u, Math.max(earliest.get(u) || 0, minSucc));
    }
  }

  for (const u of topo) {
    const preds = inDag.get(u) || [];
    if (preds.length === 0) {
      nodeMap.get(u).rank = latest.get(u) ?? 0;
    } else {
      let r = earliest.get(u) || 0;
      for (const p of preds) {
        const pr = nodeMap.get(p).rank + 1;
        if (pr > r) r = pr;
      }
      nodeMap.get(u).rank = r;
    }
  }

  // Normalize ranks to contiguous 0..maxRank
  let minRank = Infinity;
  let maxRank = 0;
  for (const n of nodeMap.values()) {
    if (n.rank < minRank) minRank = n.rank;
    if (n.rank > maxRank) maxRank = n.rank;
  }
  if (!Number.isFinite(minRank)) minRank = 0;
  maxRank -= minRank;
  const ranks = Array.from({ length: maxRank + 1 }, () => []);
  for (const n of nodeMap.values()) {
    n.rank -= minRank;
    ranks[n.rank].push(n);
  }

  // 3. Barycenter crossing minimization (6 sweeps, preserving subgraph grouping bias)
  const updateRankPositions = () => {
    for (const list of ranks) {
      list.forEach((n, idx) => {
        n.posInRank = idx;
      });
    }
  };
  updateRankPositions();

  for (let iter = 0; iter < 6; iter++) {
    if (iter % 2 === 0) {
      for (let r = 1; r <= maxRank; r++) {
        ranks[r].sort((a, b) => {
          const pa = (inDag.get(a.id) || []).map((id) => nodeMap.get(id).posInRank);
          const pb = (inDag.get(b.id) || []).map((id) => nodeMap.get(id).posInRank);
          const ba = pa.length ? pa.reduce((s, x) => s + x, 0) / pa.length : a.posInRank;
          const bb = pb.length ? pb.reduce((s, x) => s + x, 0) / pb.length : b.posInRank;
          if (Math.abs(ba - bb) > 0.01) return ba - bb;
          if (a.subgraphId !== b.subgraphId) return a.subgraphId.localeCompare(b.subgraphId);
          return a.orderIdx - b.orderIdx;
        });
        updateRankPositions();
      }
    } else {
      for (let r = maxRank - 1; r >= 0; r--) {
        ranks[r].sort((a, b) => {
          const sa = (outDag.get(a.id) || []).map((id) => nodeMap.get(id).posInRank);
          const sb = (outDag.get(b.id) || []).map((id) => nodeMap.get(id).posInRank);
          const ba = sa.length ? sa.reduce((s, x) => s + x, 0) / sa.length : a.posInRank;
          const bb = sb.length ? sb.reduce((s, x) => s + x, 0) / sb.length : b.posInRank;
          if (Math.abs(ba - bb) > 0.01) return ba - bb;
          if (a.subgraphId !== b.subgraphId) return a.subgraphId.localeCompare(b.subgraphId);
          return a.orderIdx - b.orderIdx;
        });
        updateRankPositions();
      }
    }
  }

  // 4. Coordinate assignment
  // Check extra inter-rank spacing needed for edge labels between rank r and r+1
  const rankGapExtra = new Array(maxRank + 1).fill(0);
  for (const de of dagEdges) {
    if (de.labelLines && de.labelLines.length > 0) {
      const r1 = nodeMap.get(de.dagFrom).rank;
      const lblBox = measureLabelBox(de.labelLines, "rect", scale * 0.88);
      const extra = isHorizontal ? lblBox.w * 0.72 : lblBox.h * 0.9;
      if (extra > rankGapExtra[r1]) rankGapExtra[r1] = extra;
    }
  }

  const hasSubgraphs = parsed.subgraphs && parsed.subgraphs.length > 0;
  const baseRankGap = (isHorizontal ? 54 : 46) * scale + (hasSubgraphs ? 22 * scale : 0);
  const baseCrossGap = (isHorizontal ? 22 : 26) * scale + (hasSubgraphs ? 18 * scale : 0);

  const orderedRanks = isReversed ? [...ranks].reverse() : ranks;
  const rankPrimaryExtent = orderedRanks.map((list) => {
    let m = 36 * scale;
    for (const n of list) {
      const ext = isHorizontal ? n.w : n.h;
      if (ext > m) m = ext;
    }
    return m;
  });

  const rankCrossSpan = orderedRanks.map((list) => {
    if (list.length === 0) return 0;
    let total = 0;
    list.forEach((n, idx) => {
      total += isHorizontal ? n.h : n.w;
      if (idx > 0) {
        const prev = list[idx - 1];
        const sgSplit = prev.subgraphId !== n.subgraphId ? 24 * scale : 0;
        total += baseCrossGap + sgSplit;
      }
    });
    return total;
  });
  const maxCrossSpan = Math.max(...rankCrossSpan, 80 * scale);

  let primaryCursor = 28 * scale;
  orderedRanks.forEach((list, idx) => {
    const primaryExt = rankPrimaryExtent[idx];
    const span = rankCrossSpan[idx];
    let crossCursor = 28 * scale + (maxCrossSpan - span) / 2;

    list.forEach((n, j) => {
      if (j > 0) {
        const prev = list[j - 1];
        if (prev.subgraphId !== n.subgraphId) crossCursor += 24 * scale;
      }
      if (isHorizontal) {
        n.x = Math.round(primaryCursor + (primaryExt - n.w) / 2);
        n.y = Math.round(crossCursor);
        crossCursor += n.h + baseCrossGap;
      } else {
        n.x = Math.round(crossCursor);
        n.y = Math.round(primaryCursor + (primaryExt - n.h) / 2);
        crossCursor += n.w + baseCrossGap;
      }
    });

    const origRank = isReversed ? maxRank - idx : idx;
    primaryCursor += primaryExt + baseRankGap + (rankGapExtra[origRank] || 0);
  });

  // 5. Subgraph bounding boxes
  const subgraphBoxes = [];
  for (const sg of parsed.subgraphs || []) {
    const members = sg.nodeIds.map((id) => nodeMap.get(id)).filter(Boolean);
    if (members.length === 0) continue;
    const padSide = Math.round(14 * scale);
    const padTop = Math.round(28 * scale);
    const padBot = Math.round(14 * scale);
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const m of members) {
      if (m.x < minX) minX = m.x;
      if (m.y < minY) minY = m.y;
      if (m.x + m.w > maxX) maxX = m.x + m.w;
      if (m.y + m.h > maxY) maxY = m.y + m.h;
    }
    const titleUnits = estimateLineUnits(sg.title || "");
    const minSgW = Math.ceil(titleUnits * 12 * scale + 28 * scale);
    const rawW = maxX - minX + padSide * 2;
    const finalW = Math.max(rawW, minSgW);
    subgraphBoxes.push({
      id: sg.id,
      title: sg.title,
      x: Math.round(minX - padSide),
      y: Math.round(minY - padTop),
      w: Math.round(finalW),
      h: Math.round(maxY - minY + padTop + padBot),
    });
  }

  // Normalize global origin so negative subgraph headers never clip at top/left
  let globalMinX = Infinity;
  let globalMinY = Infinity;
  for (const n of nodeMap.values()) {
    if (n.x < globalMinX) globalMinX = n.x;
    if (n.y < globalMinY) globalMinY = n.y;
  }
  for (const sg of subgraphBoxes) {
    if (sg.x < globalMinX) globalMinX = sg.x;
    if (sg.y < globalMinY) globalMinY = sg.y;
  }
  const margin = Math.round(22 * scale);
  const shiftX = globalMinX < margin ? margin - globalMinX : 0;
  const shiftY = globalMinY < margin ? margin - globalMinY : 0;
  if (shiftX !== 0 || shiftY !== 0) {
    for (const n of nodeMap.values()) {
      n.x += shiftX;
      n.y += shiftY;
    }
    for (const sg of subgraphBoxes) {
      sg.x += shiftX;
      sg.y += shiftY;
    }
  }

  // 6. Edge port distribution & Bezier curves + arrowheads
  const outGroup = new Map();
  const inGroup = new Map();
  for (const de of dagEdges) {
    if (de.selfLoop) continue;
    if (!outGroup.has(de.from)) outGroup.set(de.from, []);
    if (!inGroup.has(de.to)) inGroup.set(de.to, []);
    outGroup.get(de.from).push(de);
    inGroup.get(de.to).push(de);
  }
  // Sort port groups by opposite node cross-coordinate so parallel wires never twist
  for (const list of outGroup.values()) {
    list.sort((a, b) => {
      const na = nodeMap.get(a.to);
      const nb = nodeMap.get(b.to);
      return isHorizontal ? na.y - nb.y : na.x - nb.x;
    });
  }
  for (const list of inGroup.values()) {
    list.sort((a, b) => {
      const na = nodeMap.get(a.from);
      const nb = nodeMap.get(b.from);
      return isHorizontal ? na.y - nb.y : na.x - nb.x;
    });
  }

  const makeArrowTriangle = (tipX, tipY, fromX, fromY) => {
    const dx = tipX - fromX;
    const dy = tipY - fromY;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len;
    const uy = dy / len;
    const arrowLen = 8.5 * scale;
    const arrowHalfW = 4.4 * scale;
    const bx = tipX - ux * arrowLen;
    const by = tipY - uy * arrowLen;
    return [
      [tipX, tipY],
      [bx - uy * arrowHalfW, by + ux * arrowHalfW],
      [bx + uy * arrowHalfW, by - ux * arrowHalfW],
    ];
  };

  const laidOutEdges = [];
  let maxCanvasX = 0;
  let maxCanvasY = 0;

  for (const n of nodeMap.values()) {
    if (n.x + n.w > maxCanvasX) maxCanvasX = n.x + n.w;
    if (n.y + n.h > maxCanvasY) maxCanvasY = n.y + n.h;
  }
  for (const sg of subgraphBoxes) {
    if (sg.x + sg.w > maxCanvasX) maxCanvasX = sg.x + sg.w;
    if (sg.y + sg.h > maxCanvasY) maxCanvasY = sg.y + sg.h;
  }

  for (const de of dagEdges) {
    const u = nodeMap.get(de.from);
    const v = nodeMap.get(de.to);
    if (!u || !v) continue;

    if (de.selfLoop) {
      const x1 = u.x + u.w;
      const y1 = u.y + u.h * 0.35;
      const x2 = u.x + u.w;
      const y2 = u.y + u.h * 0.7;
      const loopOut = 32 * scale;
      const c1x = x1 + loopOut;
      const c1y = y1 - 12 * scale;
      const c2x = x2 + loopOut;
      const c2y = y2 + 12 * scale;
      if (c1x + 16 * scale > maxCanvasX) maxCanvasX = c1x + 16 * scale;
      const heads = [];
      if (de.arrow === "arrow" || de.arrow === "both") {
        heads.push(makeArrowTriangle(x2, y2, c2x, c2y));
      }
      laidOutEdges.push({
        style: de.style,
        x1,
        y1,
        c1x,
        c1y,
        c2x,
        c2y,
        x2,
        y2,
        arrowheads: heads,
        labelLines: de.labelLines || [],
        labelX: x1 + loopOut + 4 * scale,
        labelY: (y1 + y2) / 2,
      });
      continue;
    }

    const outs = outGroup.get(de.from) || [de];
    const ins = inGroup.get(de.to) || [de];
    const outIdx = Math.max(0, outs.indexOf(de));
    const inIdx = Math.max(0, ins.indexOf(de));
    const outOffset = outs.length > 1 ? ((outIdx / (outs.length - 1)) - 0.5) * 0.52 : 0;
    const inOffset = ins.length > 1 ? ((inIdx / (ins.length - 1)) - 0.5) * 0.52 : 0;

    let x1;
    let y1;
    let x2;
    let y2;
    let c1x;
    let c1y;
    let c2x;
    let c2y;

    if (isHorizontal) {
      const forward = v.x >= u.x;
      if (forward) {
        x1 = u.x + u.w;
        y1 = u.y + u.h * (0.5 + outOffset);
        x2 = v.x;
        y2 = v.y + v.h * (0.5 + inOffset);
        const bend = Math.max(24 * scale, Math.abs(x2 - x1) * 0.46);
        c1x = x1 + bend;
        c1y = y1;
        c2x = x2 - bend;
        c2y = y2;
      } else {
        // Back-edge or RL edge: route cleanly leftwards or loop underneath
        if (!isReversed && de.reversed) {
          x1 = u.x + u.w * 0.5;
          y1 = u.y + u.h;
          x2 = v.x + v.w * 0.5;
          y2 = v.y + v.h;
          const dip = Math.max(u.y + u.h, v.y + v.h) + 34 * scale;
          c1x = x1;
          c1y = dip;
          c2x = x2;
          c2y = dip;
          if (dip + 14 * scale > maxCanvasY) maxCanvasY = dip + 14 * scale;
        } else {
          x1 = u.x;
          y1 = u.y + u.h * (0.5 + outOffset);
          x2 = v.x + v.w;
          y2 = v.y + v.h * (0.5 + inOffset);
          const bend = Math.max(24 * scale, Math.abs(x1 - x2) * 0.46);
          c1x = x1 - bend;
          c1y = y1;
          c2x = x2 + bend;
          c2y = y2;
        }
      }
    } else {
      const downward = v.y >= u.y;
      if (downward) {
        x1 = u.x + u.w * (0.5 + outOffset);
        y1 = u.y + u.h;
        x2 = v.x + v.w * (0.5 + inOffset);
        y2 = v.y;
        const bend = Math.max(22 * scale, Math.abs(y2 - y1) * 0.46);
        c1x = x1;
        c1y = y1 + bend;
        c2x = x2;
        c2y = y2 - bend;
      } else if (!isReversed && de.reversed) {
        x1 = u.x + u.w;
        y1 = u.y + u.h * 0.5;
        x2 = v.x + v.w;
        y2 = v.y + v.h * 0.5;
        const swing = Math.max(u.x + u.w, v.x + v.w) + 36 * scale;
        c1x = swing;
        c1y = y1;
        c2x = swing;
        c2y = y2;
        if (swing + 16 * scale > maxCanvasX) maxCanvasX = swing + 16 * scale;
      } else {
        x1 = u.x + u.w * (0.5 + outOffset);
        y1 = u.y;
        x2 = v.x + v.w * (0.5 + inOffset);
        y2 = v.y + v.h;
        const bend = Math.max(22 * scale, Math.abs(y1 - y2) * 0.46);
        c1x = x1;
        c1y = y1 - bend;
        c2x = x2;
        c2y = y2 + bend;
      }
    }

    const heads = [];
    if (de.arrow === "arrow" || de.arrow === "both") {
      // Tangent at t=1 comes from c2 -> (x2, y2) (fallback to p1 if c2 coincides with p2)
      const refX = Math.hypot(x2 - c2x, y2 - c2y) > 1 ? c2x : x1;
      const refY = Math.hypot(x2 - c2x, y2 - c2y) > 1 ? c2y : y1;
      heads.push(makeArrowTriangle(x2, y2, refX, refY));
    }
    if (de.arrow === "both") {
      const refX = Math.hypot(x1 - c1x, y1 - c1y) > 1 ? c1x : x2;
      const refY = Math.hypot(x1 - c1y, y1 - c1y) > 1 ? c1y : y2;
      heads.push(makeArrowTriangle(x1, y1, refX, refY));
    }

    // Cubic Bezier midpoint at t = 0.5
    const midX = 0.125 * x1 + 0.375 * c1x + 0.375 * c2x + 0.125 * x2;
    const midY = 0.125 * y1 + 0.375 * c1y + 0.375 * c2y + 0.125 * y2;
    const lblBox =
      de.labelLines && de.labelLines.length > 0
        ? measureLabelBox(de.labelLines, "rect", scale * 0.85)
        : null;

    laidOutEdges.push({
      style: de.style,
      x1,
      y1,
      c1x,
      c1y,
      c2x,
      c2y,
      x2,
      y2,
      arrowheads: heads,
      labelLines: de.labelLines || [],
      labelX: midX,
      labelY: midY,
      labelW: lblBox ? Math.max(36 * scale, lblBox.w - 10 * scale) : 0,
      labelH: lblBox ? Math.max(20 * scale, lblBox.h - 8 * scale) : 0,
    });
  }

  return {
    ok: true,
    kind: "graph",
    diagramType: parsed.diagramType,
    direction: dir,
    scale,
    width: Math.ceil(maxCanvasX + margin),
    height: Math.ceil(maxCanvasY + margin),
    subgraphs: subgraphBoxes,
    nodes: Array.from(nodeMap.values()),
    edges: laidOutEdges,
  };
}

function layoutSequence(parsed, scale = 1) {
  const parts = parsed.participants.map((p) => {
    const box = measureLabelBox(p.lines, p.actor ? "stadium" : "rect", scale);
    return { ...p, w: Math.max(84 * scale, box.w), h: Math.max(36 * scale, box.h), cx: 0, x: 0, topY: 0 };
  });
  const partById = new Map(parts.map((p) => [p.id, p]));

  // Minimum horizontal spacing between adjacent participant centers
  const gaps = new Array(Math.max(0, parts.length - 1)).fill(40 * scale);
  for (let i = 0; i < parts.length - 1; i++) {
    gaps[i] = Math.ceil((parts[i].w + parts[i + 1].w) / 2 + 36 * scale);
  }
  for (const ev of parsed.events) {
    if (ev.type === "msg" && ev.from !== ev.to) {
      const a = partById.get(ev.from);
      const b = partById.get(ev.to);
      if (!a || !b) continue;
      const lo = Math.min(a.index, b.index);
      const hi = Math.max(a.index, b.index);
      const msgW = measureLabelBox(ev.lines, "rect", scale * 0.9).w + 28 * scale;
      const perSpan = Math.ceil(msgW / Math.max(1, hi - lo));
      for (let k = lo; k < hi; k++) {
        if (perSpan > gaps[k]) gaps[k] = perSpan;
      }
    }
  }

  const margin = Math.round(24 * scale);
  let titleLines = null;
  for (const ev of parsed.events) {
    if (ev.type === "title") titleLines = ev.lines;
  }
  const topY = margin + (titleLines ? Math.round(30 * scale) : 0);

  let cxCursor = margin + parts[0].w / 2;
  let maxHeaderH = 36 * scale;
  parts.forEach((p, idx) => {
    if (idx > 0) cxCursor += gaps[idx - 1];
    p.cx = Math.round(cxCursor);
    p.x = Math.round(p.cx - p.w / 2);
    p.topY = topY;
    if (p.h > maxHeaderH) maxHeaderH = p.h;
  });

  let yCursor = topY + maxHeaderH + Math.round(24 * scale);
  const eventY = [];
  const edges = [];
  const notes = [];
  let maxRightX = parts[parts.length - 1].x + parts[parts.length - 1].w;

  const makeArrow = (tipX, tipY, fromX, fromY) => {
    const dx = tipX - fromX;
    const dy = tipY - fromY;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len;
    const uy = dy / len;
    const al = 8 * scale;
    const aw = 4.2 * scale;
    const bx = tipX - ux * al;
    const by = tipY - uy * al;
    return [
      [tipX, tipY],
      [bx - uy * aw, by + ux * aw],
      [bx + uy * aw, by - ux * aw],
    ];
  };

  parsed.events.forEach((ev, idx) => {
    if (ev.type === "title") {
      eventY[idx] = yCursor;
      return;
    }
    if (ev.type === "note") {
      const p1 = partById.get(ev.from);
      const p2 = partById.get(ev.to) || p1;
      const box = measureLabelBox(ev.lines, "rect", scale * 0.92);
      const nw = Math.max(88 * scale, box.w);
      const nh = Math.max(30 * scale, box.h - 4 * scale);
      let nx = p1.cx - nw / 2;
      if (ev.placement === "left of") {
        nx = Math.max(margin * 0.5, p1.cx - nw - 14 * scale);
      } else if (ev.placement === "right of") {
        nx = p1.cx + 14 * scale;
      } else {
        const minCx = Math.min(p1.cx, p2.cx);
        const maxCx = Math.max(p1.cx, p2.cx);
        nx = (minCx + maxCx) / 2 - Math.max(nw, maxCx - minCx + 36 * scale) / 2;
      }
      const finalW =
        ev.placement === "over" && p1 !== p2
          ? Math.max(nw, Math.abs(p2.cx - p1.cx) + 44 * scale)
          : nw;
      eventY[idx] = yCursor + nh / 2;
      notes.push({
        x: Math.round(nx),
        y: Math.round(yCursor),
        w: Math.round(finalW),
        h: Math.round(nh),
        lines: ev.lines,
      });
      if (nx + finalW > maxRightX) maxRightX = nx + finalW;
      yCursor += nh + Math.round(18 * scale);
      return;
    }

    if (ev.type === "msg") {
      const pFrom = partById.get(ev.from);
      const pTo = partById.get(ev.to);
      const hasText = ev.lines && ev.lines.some((l) => l.length > 0);
      const lblH = hasText ? ev.lines.length * Math.round(16 * scale) : 0;
      if (ev.from === ev.to) {
        const y1 = yCursor + lblH + 4 * scale;
        const y2 = y1 + Math.round(22 * scale);
        const loopW = Math.round(36 * scale);
        eventY[idx] = (y1 + y2) / 2;
        edges.push({
          style: ev.dotted ? "dotted" : "solid",
          x1: pFrom.cx,
          y1,
          c1x: pFrom.cx + loopW,
          c1y: y1,
          c2x: pFrom.cx + loopW,
          c2y: y2,
          x2: pFrom.cx,
          y2,
          arrowheads: [makeArrow(pFrom.cx, y2, pFrom.cx + loopW, y2)],
          labelLines: ev.lines,
          labelX: pFrom.cx + loopW / 2 + 8 * scale,
          labelY: y1 - lblH / 2 - 4 * scale,
          selfMsg: true,
        });
        const lblW = measureLabelBox(ev.lines, "rect", scale * 0.9).w;
        if (pFrom.cx + loopW + lblW > maxRightX) maxRightX = pFrom.cx + loopW + lblW;
        yCursor = y2 + Math.round(18 * scale);
      } else {
        const lineY = yCursor + lblH + Math.round(6 * scale);
        eventY[idx] = lineY;
        const heads = [makeArrow(pTo.cx, lineY, pFrom.cx, lineY)];
        if (ev.arrow === "both") {
          heads.push(makeArrow(pFrom.cx, lineY, pTo.cx, lineY));
        }
        edges.push({
          style: ev.dotted ? "dotted" : "solid",
          x1: pFrom.cx,
          y1: lineY,
          c1x: (pFrom.cx + pTo.cx) / 2,
          c1y: lineY,
          c2x: (pFrom.cx + pTo.cx) / 2,
          c2y: lineY,
          x2: pTo.cx,
          y2: lineY,
          arrowheads: heads,
          labelLines: ev.lines,
          labelX: (pFrom.cx + pTo.cx) / 2,
          labelY: lineY - lblH / 2 - Math.round(6 * scale),
          selfMsg: false,
        });
        yCursor = lineY + Math.round(20 * scale);
      }
    }
  });

  // Control frames (loop / alt / opt)
  const frames = [];
  if (parsed.blocks && parsed.blocks.length > 0 && parts.length > 0) {
    const leftX = Math.max(8, parts[0].x - Math.round(12 * scale));
    const rightX = maxRightX + Math.round(12 * scale);
    for (const b of parsed.blocks) {
      const sy = (eventY[b.startEventIdx] ?? topY + maxHeaderH + 16 * scale) - Math.round(26 * scale);
      const ey = (eventY[b.endEventIdx] ?? yCursor - 12 * scale) + Math.round(16 * scale);
      frames.push({
        kind: b.kind,
        label: b.label,
        x: Math.round(leftX),
        y: Math.round(sy),
        w: Math.round(rightX - leftX),
        h: Math.max(Math.round(36 * scale), Math.round(ey - sy)),
      });
      if (rightX > maxRightX) maxRightX = rightX;
      if (ey + 12 * scale > yCursor) yCursor = ey + Math.round(14 * scale);
    }
  }

  const lifelineBottom = yCursor + Math.round(6 * scale);
  const showFooterBoxes = parsed.events.length >= 5;
  const totalHeight = showFooterBoxes
    ? lifelineBottom + maxHeaderH + margin
    : lifelineBottom + margin;

  return {
    ok: true,
    kind: "sequence",
    diagramType: "sequenceDiagram",
    scale,
    titleLines,
    width: Math.ceil(maxRightX + margin),
    height: Math.ceil(totalHeight),
    participants: parts,
    lifelineTop: topY + maxHeaderH,
    lifelineBottom,
    showFooterBoxes,
    frames,
    notes,
    edges,
  };
}

export function layoutMermaid(parsed, scale = 1) {
  const cleanScale = Math.max(0.4, Math.min(3.0, Number(scale) || 1));
  if (!parsed || !parsed.ok) {
    return { ok: false, reason: parsed?.reason || "invalid", diagramType: parsed?.diagramType || "" };
  }
  if (parsed.kind === "sequence") {
    return layoutSequence(parsed, cleanScale);
  }
  return layoutGraph(parsed, cleanScale);
}

function pct(val, total) {
  const ratio = (Number(val) / Math.max(1, Number(total))) * 100;
  return `${ratio.toFixed(4)}%`;
}

function buildEdgeLayers(edges, lifelines, W, H, scale, strokeColor, lifelineColor) {
  const canPaintPath =
    typeof PathBuilder === "object" &&
    PathBuilder !== null &&
    typeof globalThis.window?.paint_path === "function";

  const layers = [];

  if (canPaintPath) {
    if (lifelines && lifelines.length > 0) {
      const pbLife = PathBuilder.stroke(Math.max(1, 1.2 * scale)).dash_array([
        Math.round(5 * scale),
        Math.round(4 * scale),
      ]);
      for (const lf of lifelines) {
        pbLife.move_to(pct(lf.x, W), pct(lf.y1, H)).line_to(pct(lf.x, W), pct(lf.y2, H));
      }
      layers.push(
        globalThis.window.paint_path(pbLife.build(), lifelineColor).w(W).h(H).absolute().left(0).top(0)
      );
    }

    const solidEdges = edges.filter((e) => e.style === "solid");
    const dottedEdges = edges.filter((e) => e.style === "dotted");
    const thickEdges = edges.filter((e) => e.style === "thick");

    if (solidEdges.length > 0) {
      const pb = PathBuilder.stroke(Math.max(1.2, 1.65 * scale));
      for (const e of solidEdges) {
        pb.move_to(pct(e.x1, W), pct(e.y1, H)).cubic_bezier_to(
          pct(e.x2, W),
          pct(e.y2, H),
          pct(e.c1x, W),
          pct(e.c1y, H),
          pct(e.c2x, W),
          pct(e.c2y, H)
        );
      }
      layers.push(globalThis.window.paint_path(pb.build(), strokeColor).w(W).h(H).absolute().left(0).top(0));
    }

    if (dottedEdges.length > 0) {
      const pb = PathBuilder.stroke(Math.max(1.2, 1.55 * scale)).dash_array([
        Math.round(6 * scale),
        Math.round(4 * scale),
      ]);
      for (const e of dottedEdges) {
        pb.move_to(pct(e.x1, W), pct(e.y1, H)).cubic_bezier_to(
          pct(e.x2, W),
          pct(e.y2, H),
          pct(e.c1x, W),
          pct(e.c1y, H),
          pct(e.c2x, W),
          pct(e.c2y, H)
        );
      }
      layers.push(globalThis.window.paint_path(pb.build(), strokeColor).w(W).h(H).absolute().left(0).top(0));
    }

    if (thickEdges.length > 0) {
      const pb = PathBuilder.stroke(Math.max(2, 2.7 * scale));
      for (const e of thickEdges) {
        pb.move_to(pct(e.x1, W), pct(e.y1, H)).cubic_bezier_to(
          pct(e.x2, W),
          pct(e.y2, H),
          pct(e.c1x, W),
          pct(e.c1y, H),
          pct(e.c2x, W),
          pct(e.c2y, H)
        );
      }
      layers.push(globalThis.window.paint_path(pb.build(), strokeColor).w(W).h(H).absolute().left(0).top(0));
    }

    // Separate fill per arrowhead so overlapping arrowheads never cancel under even-odd fill rules
    for (const e of edges) {
      for (const tri of e.arrowheads || []) {
        const pts = tri.map(([px, py]) => [pct(px, W), pct(py, H)]);
        const pbHead = PathBuilder.fill().add_polygon(pts, true);
        layers.push(
          globalThis.window.paint_path(pbHead.build(), strokeColor).w(W).h(H).absolute().left(0).top(0)
        );
      }
    }
    return layers;
  }

  // Pure-div orthogonal fallback for headless unit tests where window.paint_path is absent
  if (lifelines) {
    for (const lf of lifelines) {
      layers.push(
        div()
          .absolute()
          .left(Math.round(lf.x))
          .top(Math.round(lf.y1))
          .w(1)
          .h(Math.max(1, Math.round(lf.y2 - lf.y1)))
          .bg(lifelineColor)
      );
    }
  }
  for (const e of edges) {
    const minX = Math.min(e.x1, e.x2);
    const minY = Math.min(e.y1, e.y2);
    const dx = Math.abs(e.x2 - e.x1);
    const dy = Math.abs(e.y2 - e.y1);
    if (dx >= dy) {
      const midX = Math.round((e.x1 + e.x2) / 2);
      layers.push(
        div().absolute().left(Math.round(Math.min(e.x1, midX))).top(Math.round(e.y1)).w(Math.max(2, Math.round(Math.abs(midX - e.x1)))).h(2).bg(strokeColor),
        div().absolute().left(midX).top(Math.round(minY)).w(2).h(Math.max(2, Math.round(dy))).bg(strokeColor),
        div().absolute().left(Math.round(Math.min(midX, e.x2))).top(Math.round(e.y2)).w(Math.max(2, Math.round(Math.abs(e.x2 - midX)))).h(2).bg(strokeColor)
      );
    } else {
      const midY = Math.round((e.y1 + e.y2) / 2);
      layers.push(
        div().absolute().left(Math.round(e.x1)).top(Math.round(Math.min(e.y1, midY))).w(2).h(Math.max(2, Math.round(Math.abs(midY - e.y1)))).bg(strokeColor),
        div().absolute().left(Math.round(minX)).top(midY).w(Math.max(2, Math.round(dx))).h(2).bg(strokeColor),
        div().absolute().left(Math.round(e.x2)).top(Math.round(Math.min(midY, e.y2))).w(2).h(Math.max(2, Math.round(Math.abs(e.y2 - midY)))).bg(strokeColor)
      );
    }
  }
  return layers;
}

function renderNodeElement(node, scale, p, idPrefix) {
  const fontSize = Math.round(12.2 * scale * 10) / 10;
  const nodeBg = p.nodeBg;
  const nodeBorder = p.borderStrong;
  const accentBorder = p.accent;
  const accentTint = p.accentTint;

  if (node.shape === "state_start") {
    return div()
      .id(`${idPrefix}-nd-${node.id}`)
      .absolute()
      .left(node.x)
      .top(node.y)
      .w(node.w)
      .h(node.h)
      .rounded_full()
      .bg(p.accent);
  }

  if (node.shape === "state_end") {
    const inner = Math.max(6, Math.round(node.w * 0.5));
    return h_flex()
      .id(`${idPrefix}-nd-${node.id}`)
      .absolute()
      .left(node.x)
      .top(node.y)
      .w(node.w)
      .h(node.h)
      .rounded_full()
      .border(2)
      .border_color(p.accent)
      .bg(p.pageBg)
      .items_center()
      .justify_center()
      .child(div().w(inner).h(inner).rounded_full().bg(p.accent));
  }

  const isDecision = node.shape === "diamond" || node.shape === "hexagon";
  const radius =
    node.shape === "stadium" || node.shape === "circle"
      ? Math.round(Math.min(node.w, node.h) / 2)
      : node.shape === "round"
      ? Math.round(10 * scale)
      : isDecision
      ? Math.round(10 * scale)
      : Math.round(6 * scale);

  return v_flex()
    .id(`${idPrefix}-nd-${node.id}`)
    .absolute()
    .left(node.x)
    .top(node.y)
    .w(node.w)
    .h(node.h)
    .rounded(radius)
    .bg(isDecision ? accentTint : nodeBg)
    .border(isDecision ? 2 : 1)
    .border_color(isDecision ? accentBorder : nodeBorder)
    .when(node.shape === "subroutine", (el) => el.border_l(4).border_r(4).border_color(accentBorder))
    .when(node.shape === "cylinder", (el) => el.border_t(4).border_color(accentBorder))
    .when(node.shape === "asymmetric", (el) => el.border_l(4).border_color(accentBorder))
    .items_center()
    .justify_center()
    .px(Math.round(8 * scale))
    .gap(Math.round(2 * scale))
    .children(
      node.lines.map((line, i) =>
        div()
          .text_size(fontSize)
          .when(i === 0 && node.lines.length > 1, (el) => el.font_medium())
          .text_color(p.fg)
          .whitespace_nowrap()
          .child(isDecision && i === 0 ? `◆ ${line}` : line)
      )
    );
}

export function renderMermaidDiagram(layout, themeOrPalette, idPrefix = "mmd") {
  if (!layout || !layout.ok) return null;

  const p = resolveFolioPalette(themeOrPalette);
  const W = Math.max(120, layout.width);
  const H = Math.max(80, layout.height);
  const scale = layout.scale || 1;
  const strokeColor = p.muted;
  const lifelineColor = p.borderStrong;
  const sgBg = p.subgraphBg;
  const lblBg = p.pageBg;
  const smallFont = Math.round(10.8 * scale * 10) / 10;

  if (layout.kind === "sequence") {
    const lifelines = layout.participants.map((pt) => ({
      x: pt.cx,
      y1: layout.lifelineTop,
      y2: layout.lifelineBottom,
    }));
    const edgeLayers = buildEdgeLayers(layout.edges, lifelines, W, H, scale, strokeColor, lifelineColor);

    const frameNodes = (layout.frames || []).map((fr, idx) =>
      v_flex()
        .id(`${idPrefix}-fr-${idx}`)
        .absolute()
        .left(fr.x)
        .top(fr.y)
        .w(fr.w)
        .h(fr.h)
        .rounded(Math.round(6 * scale))
        .border(1)
        .border_dashed()
        .border_color(p.borderStrong)
        .bg(sgBg)
        .child(
          h_flex()
            .px(Math.round(7 * scale))
            .py(Math.round(2 * scale))
            .gap(Math.round(6 * scale))
            .items_center()
            .child(
              div()
                .px(Math.round(5 * scale))
                .py(1)
                .rounded(3)
                .bg(p.hover)
                .text_size(Math.round(10 * scale))
                .font_semibold()
                .text_color(p.accent)
                .child(fr.kind)
            )
            .when(Boolean(fr.label), (el) =>
              el.child(div().text_size(smallFont).text_color(p.muted).whitespace_nowrap().child(fr.label))
            )
        )
    );

    const headerBoxes = [];
    for (const pt of layout.participants) {
      headerBoxes.push(
        renderNodeElement(
          {
            id: `top-${pt.id}`,
            lines: pt.lines,
            shape: pt.actor ? "stadium" : "rect",
            x: pt.x,
            y: pt.topY,
            w: pt.w,
            h: pt.h,
          },
          scale,
          p,
          idPrefix
        )
      );
      if (layout.showFooterBoxes) {
        headerBoxes.push(
          renderNodeElement(
            {
              id: `bot-${pt.id}`,
              lines: pt.lines,
              shape: pt.actor ? "stadium" : "rect",
              x: pt.x,
              y: layout.lifelineBottom,
              w: pt.w,
              h: pt.h,
            },
            scale,
            p,
            idPrefix
          )
        );
      }
    }

    const noteBoxes = (layout.notes || []).map((nt, idx) =>
      v_flex()
        .id(`${idPrefix}-nt-${idx}`)
        .absolute()
        .left(nt.x)
        .top(nt.y)
        .w(nt.w)
        .h(nt.h)
        .rounded(Math.round(5 * scale))
        .bg(p.hover)
        .border(1)
        .border_color(p.borderStrong)
        .items_center()
        .justify_center()
        .px(Math.round(8 * scale))
        .children(
          nt.lines.map((l) =>
            div().text_size(smallFont).text_color(p.fg).whitespace_nowrap().child(l)
          )
        )
    );

    const msgLabels = layout.edges
      .filter((e) => e.labelLines && e.labelLines.some((l) => l.length > 0))
      .map((e, idx) => {
        const box = measureLabelBox(e.labelLines, "rect", scale * 0.85);
        const lw = Math.max(24 * scale, box.w - 12 * scale);
        const lh = Math.max(16 * scale, box.h - 12 * scale);
        return v_flex()
          .id(`${idPrefix}-slbl-${idx}`)
          .absolute()
          .left(Math.max(2, Math.round(e.labelX - (e.selfMsg ? 0 : lw / 2))))
          .top(Math.max(2, Math.round(e.labelY - lh / 2)))
          .px(Math.round(5 * scale))
          .py(Math.round(1 * scale))
          .rounded(Math.round(4 * scale))
          .bg(lblBg)
          .items_center()
          .children(
            e.labelLines.map((l) =>
              div().text_size(smallFont).text_color(p.fg).whitespace_nowrap().child(l)
            )
          );
      });

    return div()
      .id(`${idPrefix}-canvas`)
      .relative()
      .w(W)
      .h(H)
      .flex_none()
      .when(Boolean(layout.titleLines), (el) =>
        el.child(
          h_flex()
            .absolute()
            .left(0)
            .top(Math.round(6 * scale))
            .w(W)
            .justify_center()
            .child(
              div()
                .text_size(Math.round(13.5 * scale))
                .font_semibold()
                .text_color(p.fg)
                .child(layout.titleLines.join(" "))
            )
        )
      )
      .children(frameNodes)
      .children(edgeLayers)
      .children(headerBoxes)
      .children(noteBoxes)
      .children(msgLabels);
  }

  // Graph (flowchart / stateDiagram)
  const sgNodes = (layout.subgraphs || []).map((sg, idx) =>
    v_flex()
      .id(`${idPrefix}-sg-${idx}`)
      .absolute()
      .left(sg.x)
      .top(sg.y)
      .w(sg.w)
      .h(sg.h)
      .rounded(Math.round(8 * scale))
      .border(1)
      .border_dashed()
      .border_color(p.borderStrong)
      .bg(sgBg)
      .px(Math.round(10 * scale))
      .py(Math.round(6 * scale))
      .child(
        div()
          .text_size(smallFont)
          .font_semibold()
          .text_color(p.muted)
          .whitespace_nowrap()
          .child(sg.title || sg.id)
      )
  );

  const edgeLayers = buildEdgeLayers(layout.edges, null, W, H, scale, strokeColor, lifelineColor);
  const nodeBoxes = layout.nodes.map((n) => renderNodeElement(n, scale, p, idPrefix));
  const edgeLabels = layout.edges
    .filter((e) => e.labelLines && e.labelLines.some((l) => l.length > 0))
    .map((e, idx) => {
      const lw = e.labelW || Math.round(48 * scale);
      const lh = e.labelH || Math.round(20 * scale);
      return v_flex()
        .id(`${idPrefix}-elbl-${idx}`)
        .absolute()
        .left(Math.max(2, Math.round(e.labelX - lw / 2)))
        .top(Math.max(2, Math.round(e.labelY - lh / 2)))
        .w(Math.round(lw))
        .h(Math.round(lh))
        .rounded(Math.round(4 * scale))
        .bg(lblBg)
        .border(1)
        .border_color(p.border)
        .items_center()
        .justify_center()
        .px(Math.round(4 * scale))
        .children(
          e.labelLines.map((l) =>
            div().text_size(smallFont).text_color(p.fg).whitespace_nowrap().child(l)
          )
        );
    });

  return div()
    .id(`${idPrefix}-canvas`)
    .relative()
    .w(W)
    .h(H)
    .flex_none()
    .children(sgNodes)
    .children(edgeLayers)
    .children(nodeBoxes)
    .children(edgeLabels);
}
