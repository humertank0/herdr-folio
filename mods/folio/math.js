import { div } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";

export const MAX_MATH_NODES = 600;
export const MAX_MATH_DEPTH = 24;

export function resolveMathFont(platform = "") {
  const p = String(platform || "").toLowerCase();
  if (p === "windows" || p === "win32") return "Cambria";
  if (p === "macos" || p === "darwin") return "Times New Roman";
  if (p === "linux") return "DejaVu Serif";
  return "Cambria";
}

const CJK_WIDE_RE =
  /[\u1100-\u115f\u2e80-\u303e\u3040-\u33bf\u3400-\u4dbf\u4e00-\u9fff\ua000-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe6f\uff00-\uff60\uffe0-\uffe6]/;

const GREEK_LOWER = {
  alpha: "α",
  beta: "β",
  gamma: "γ",
  delta: "δ",
  epsilon: "ϵ",
  varepsilon: "ε",
  zeta: "ζ",
  eta: "η",
  theta: "θ",
  vartheta: "ϑ",
  iota: "ι",
  kappa: "κ",
  varkappa: "ϰ",
  lambda: "λ",
  mu: "μ",
  nu: "ν",
  xi: "ξ",
  omicron: "ο",
  pi: "π",
  varpi: "ϖ",
  rho: "ρ",
  varrho: "ϱ",
  sigma: "σ",
  varsigma: "ς",
  tau: "τ",
  upsilon: "υ",
  phi: "ϕ",
  varphi: "φ",
  chi: "χ",
  psi: "ψ",
  omega: "ω",
};

const GREEK_UPPER = {
  Alpha: "Α",
  Beta: "Β",
  Gamma: "Γ",
  Delta: "Δ",
  Epsilon: "Ε",
  Zeta: "Ζ",
  Eta: "Η",
  Theta: "Θ",
  Iota: "Ι",
  Kappa: "Κ",
  Lambda: "Λ",
  Mu: "Μ",
  Nu: "Ν",
  Xi: "Ξ",
  Omicron: "Ο",
  Pi: "Π",
  Rho: "Ρ",
  Sigma: "Σ",
  Tau: "Τ",
  Upsilon: "Υ",
  Phi: "Φ",
  Chi: "Χ",
  Psi: "Ψ",
  Omega: "Ω",
};

const RELATION_SYMBOLS = {
  in: "∈",
  notin: "∉",
  ni: "∋",
  owns: "∋",
  subset: "⊂",
  subseteq: "⊆",
  subsetneq: "⊊",
  supset: "⊃",
  supseteq: "⊇",
  approx: "≈",
  neq: "≠",
  ne: "≠",
  le: "≤",
  leq: "≤",
  leqslant: "≤",
  ge: "≥",
  geq: "≥",
  geqslant: "≥",
  equiv: "≡",
  sim: "∼",
  simeq: "≃",
  cong: "≅",
  propto: "∝",
  ll: "≪",
  gg: "≫",
  prec: "≺",
  preceq: "⪯",
  succ: "≻",
  succeq: "⪰",
  perp: "⊥",
  parallel: "∥",
  mid: "∣",
  nmid: "∤",
  to: "→",
  rightarrow: "→",
  longrightarrow: "⟶",
  leftarrow: "←",
  longleftarrow: "⟵",
  leftrightarrow: "↔",
  longleftrightarrow: "⟷",
  Rightarrow: "⇒",
  Longrightarrow: "⟹",
  Leftarrow: "⇐",
  Longleftarrow: "⟸",
  Leftrightarrow: "⇔",
  Longleftrightarrow: "⟺",
  iff: "⇔",
  implies: "⇒",
  impliedby: "⇐",
  mapsto: "↦",
  longmapsto: "⟼",
  uparrow: "↑",
  downarrow: "↓",
  updownarrow: "↕",
  Uparrow: "⇑",
  Downarrow: "⇓",
  nearrow: "↗",
  searrow: "↘",
  swarrow: "↙",
  nwarrow: "↖",
  coloneqq: "≔",
  eqqcolon: "≕",
  triangleq: "≜",
  doteq: "≐",
  models: "⊨",
  vdash: "⊢",
  dashv: "⊣",
};

const BINARY_SYMBOLS = {
  times: "×",
  cdot: "·",
  centerdot: "·",
  pm: "±",
  mp: "∓",
  div: "÷",
  ast: "∗",
  star: "⋆",
  circ: "∘",
  bullet: "•",
  oplus: "⊕",
  ominus: "⊖",
  otimes: "⊗",
  oslash: "⊘",
  odot: "⊙",
  cup: "∪",
  cap: "∩",
  uplus: "⊎",
  sqcap: "⊓",
  sqcup: "⊔",
  setminus: "∖",
  smallsetminus: "∖",
  wedge: "∧",
  land: "∧",
  vee: "∨",
  lor: "∨",
  triangleleft: "◁",
  triangleright: "▷",
  bmod: "mod",
};

const ORD_SYMBOLS = {
  infty: "∞",
  partial: "∂",
  nabla: "∇",
  forall: "∀",
  exists: "∃",
  nexists: "∄",
  neg: "¬",
  lnot: "¬",
  emptyset: "∅",
  varnothing: "∅",
  top: "⊤",
  bot: "⊥",
  dagger: "†",
  ddagger: "‡",
  ell: "ℓ",
  hbar: "ℏ",
  imath: "ı",
  jmath: "ȷ",
  wp: "℘",
  Re: "ℜ",
  Im: "ℑ",
  aleph: "ℵ",
  angle: "∠",
  triangle: "△",
  square: "□",
  blacksquare: "■",
  diamond: "◇",
  clubsuit: "♣",
  diamondsuit: "♢",
  heartsuit: "♡",
  spadesuit: "♠",
  prime: "′",
  backprime: "‵",
  degree: "°",
  ldots: "…",
  dots: "…",
  dotsc: "…",
  dotsb: "⋯",
  cdots: "⋯",
  vdots: "⋮",
  ddots: "⋱",
  therefore: "∴",
  because: "∵",
  checkmark: "✓",
  flat: "♭",
  natural: "♮",
  sharp: "♯",
  surd: "√",
  colon: ":",
};

const BIG_OPS_STACKED = {
  sum: { text: "∑", large: true },
  prod: { text: "∏", large: true },
  coprod: { text: "∐", large: true },
  bigcup: { text: "⋃", large: true },
  bigcap: { text: "⋂", large: true },
  bigoplus: { text: "⨁", large: true },
  bigotimes: { text: "⨂", large: true },
  bigvee: { text: "⋁", large: true },
  bigwedge: { text: "⋀", large: true },
  bigsqcup: { text: "⨆", large: true },
  max: { text: "max", large: false },
  min: { text: "min", large: false },
  sup: { text: "sup", large: false },
  inf: { text: "inf", large: false },
  lim: { text: "lim", large: false },
  limsup: { text: "lim sup", large: false },
  liminf: { text: "lim inf", large: false },
  argmax: { text: "arg max", large: false },
  argmin: { text: "arg min", large: false },
  Pr: { text: "Pr", large: false },
  det: { text: "det", large: false },
  gcd: { text: "gcd", large: false },
};

const BIG_OPS_INLINE_LIMITS = {
  int: { text: "∫", large: true },
  iint: { text: "∬", large: true },
  iiint: { text: "∭", large: true },
  oint: { text: "∮", large: true },
};

const NAMED_FUNCTIONS = new Set([
  "sin",
  "cos",
  "tan",
  "cot",
  "sec",
  "csc",
  "arcsin",
  "arccos",
  "arctan",
  "sinh",
  "cosh",
  "tanh",
  "coth",
  "exp",
  "log",
  "ln",
  "lg",
  "arg",
  "deg",
  "dim",
  "hom",
  "ker",
  "diag",
  "rank",
  "tr",
  "Tr",
  "var",
  "Var",
  "cov",
  "Cov",
  "sign",
  "sgn",
  "softmax",
  "sigmoid",
  "relu",
  "ReLU",
  "GELU",
  "mod",
  "pmod",
]);

const DELIM_COMMANDS = {
  "{": "{",
  "}": "}",
  lbrace: "{",
  rbrace: "}",
  "|": "‖",
  Vert: "‖",
  vert: "|",
  langle: "⟨",
  rangle: "⟩",
  lceil: "⌈",
  rceil: "⌉",
  lfloor: "⌊",
  rfloor: "⌋",
  backslash: "\\",
};

const SIZING_COMMANDS = new Set([
  "big",
  "Big",
  "bigg",
  "Bigg",
  "bigl",
  "bigr",
  "bigm",
  "Bigl",
  "Bigr",
  "Bigm",
  "biggl",
  "biggr",
  "biggm",
  "Biggl",
  "Biggr",
  "Biggm",
  "middle",
]);

const SPACE_COMMANDS = {
  ",": 3,
  ":": 4,
  ">": 4,
  ";": 5,
  " ": 5,
  thinspace: 3,
  medspace: 4,
  thickspace: 5,
  enspace: 8,
  quad: 14,
  qquad: 24,
  "!": 0,
  negthinspace: 0,
};

const IGNORED_ZERO_ARG_COMMANDS = new Set([
  "displaystyle",
  "textstyle",
  "scriptstyle",
  "scriptscriptstyle",
  "limits",
  "nolimits",
  "nonumber",
  "notag",
  "allowbreak",
  "break",
  "cr",
  "relax",
  "lefteqn",
  "mathstrut",
  "strut",
]);

const IGNORED_ONE_ARG_COMMANDS = new Set([
  "label",
  "ref",
  "eqref",
  "hspace",
  "vspace",
  "phantom",
  "hphantom",
  "vphantom",
  "color",
]);

const STYLE_COMMANDS = {
  mathrm: "rm",
  textrm: "rm",
  textup: "rm",
  rm: "rm",
  operatorname: "rm",
  text: "text",
  mbox: "text",
  hbox: "text",
  textbf: "bf",
  mathbf: "bf",
  boldsymbol: "bf",
  bm: "bf",
  bf: "bf",
  mathit: "it",
  textit: "it",
  emph: "it",
  mathsf: "sf",
  textsf: "sf",
  mathtt: "tt",
  texttt: "tt",
  mathbb: "bb",
  mathcal: "cal",
  mathscr: "cal",
  mathfrak: "frak",
};

const ACCENT_COMMANDS = {
  hat: "hat",
  widehat: "hat",
  bar: "bar",
  overline: "overline",
  underline: "underline",
  tilde: "tilde",
  widetilde: "tilde",
  vec: "vec",
  overrightarrow: "vec",
  dot: "dot",
  ddot: "ddot",
  check: "check",
  acute: "acute",
  grave: "grave",
  breve: "breve",
};

const ACCENT_COMBINING = {
  hat: "\u0302",
  bar: "\u0304",
  tilde: "\u0303",
  dot: "\u0307",
  ddot: "\u0308",
  check: "\u030C",
  acute: "\u0301",
  grave: "\u0300",
  breve: "\u0306",
};

const ACCENT_GLYPH = {
  hat: "^",
  tilde: "~",
  vec: "→",
  dot: "˙",
  ddot: "¨",
  check: "ˇ",
  acute: "´",
  grave: "`",
  breve: "˘",
};

const BLACKBOARD_MAP = {
  A: "𝔸",
  B: "𝔹",
  C: "ℂ",
  D: "𝔻",
  E: "𝔼",
  F: "𝔽",
  G: "𝔾",
  H: "ℍ",
  I: "𝕀",
  J: "𝕁",
  K: "𝕂",
  L: "𝕃",
  M: "𝕄",
  N: "ℕ",
  O: "𝕆",
  P: "ℙ",
  Q: "ℚ",
  R: "ℝ",
  S: "𝕊",
  T: "𝕋",
  U: "𝕌",
  V: "𝕍",
  W: "𝕎",
  X: "𝕏",
  Y: "𝕐",
  Z: "ℤ",
  "0": "𝟘",
  "1": "𝟙",
  "2": "𝟚",
};

const CALLIGRAPHIC_MAP = {
  A: "𝒜",
  B: "ℬ",
  C: "𝒞",
  D: "𝒟",
  E: "ℰ",
  F: "ℱ",
  G: "𝒢",
  H: "ℋ",
  I: "ℐ",
  J: "𝒥",
  K: "𝒦",
  L: "ℒ",
  M: "ℳ",
  N: "𝒩",
  O: "𝒪",
  P: "𝒫",
  Q: "𝒬",
  R: "ℛ",
  S: "𝒮",
  T: "𝒯",
  U: "𝒰",
  V: "𝒱",
  W: "𝒲",
  X: "𝒳",
  Y: "𝒴",
  Z: "𝒵",
};

const UNICODE_SUP = {
  "0": "⁰",
  "1": "¹",
  "2": "²",
  "3": "³",
  "4": "⁴",
  "5": "⁵",
  "6": "⁶",
  "7": "⁷",
  "8": "⁸",
  "9": "⁹",
  "+": "⁺",
  "-": "⁻",
  "−": "⁻",
  "=": "⁼",
  "(": "⁽",
  ")": "⁾",
  n: "ⁿ",
  i: "ⁱ",
  T: "ᵀ",
  "⊤": "ᵀ",
};

const UNICODE_SUB = {
  "0": "₀",
  "1": "₁",
  "2": "₂",
  "3": "₃",
  "4": "₄",
  "5": "₅",
  "6": "₆",
  "7": "₇",
  "8": "₈",
  "9": "₉",
  "+": "₊",
  "-": "₋",
  "−": "₋",
  "=": "₌",
  "(": "₍",
  ")": "₎",
  a: "ₐ",
  e: "ₑ",
  h: "ₕ",
  i: "ᵢ",
  j: "ⱼ",
  k: "ₖ",
  l: "ₗ",
  m: "ₘ",
  n: "ₙ",
  o: "ₒ",
  p: "ₚ",
  r: "ᵣ",
  s: "ₛ",
  t: "ₜ",
  u: "ᵤ",
  v: "ᵥ",
  x: "ₓ",
};

function mapStyleChars(str, kind) {
  if (kind === "bb") {
    return Array.from(str)
      .map((ch) => BLACKBOARD_MAP[ch] ?? ch)
      .join("");
  }
  if (kind === "cal") {
    return Array.from(str)
      .map((ch) => CALLIGRAPHIC_MAP[ch] ?? ch)
      .join("");
  }
  return str;
}

function tokenizeLatex(src) {
  const s = String(src ?? "").replace(/\r\n?/g, "\n");
  const tokens = [];
  let i = 0;
  const n = s.length;

  while (i < n) {
    const ch = s[i];
    if (ch === "%") {
      // TeX line comment
      while (i < n && s[i] !== "\n") i += 1;
      continue;
    }
    if (ch === " " || ch === "\t" || ch === "\n") {
      let j = i + 1;
      while (j < n && (s[j] === " " || s[j] === "\t" || s[j] === "\n")) j += 1;
      tokens.push({ type: "ws", raw: s.slice(i, j) });
      i = j;
      continue;
    }
    if (ch === "\\") {
      if (i + 1 >= n) {
        tokens.push({ type: "char", value: "\\" });
        i += 1;
        continue;
      }
      const next = s[i + 1];
      if (next === "\\") {
        i += 2;
        // Skip optional spacing argument like \\[4pt]
        let j = i;
        while (j < n && (s[j] === " " || s[j] === "\t")) j += 1;
        if (j < n && s[j] === "[") {
          const close = s.indexOf("]", j + 1);
          if (close !== -1 && close - j <= 16) {
            i = close + 1;
          }
        }
        tokens.push({ type: "newline" });
        continue;
      }
      if (/[A-Za-z]/.test(next)) {
        let j = i + 2;
        while (j < n && /[A-Za-z]/.test(s[j])) j += 1;
        // Support starred commands like \operatorname*
        if (j < n && s[j] === "*" && s.slice(i + 1, j) === "operatorname") {
          j += 1;
        }
        tokens.push({ type: "cmd", name: s.slice(i + 1, j) });
        i = j;
        continue;
      }
      tokens.push({ type: "cmd", name: next });
      i += 2;
      continue;
    }
    if (ch === "{") {
      tokens.push({ type: "lbrace" });
      i += 1;
      continue;
    }
    if (ch === "}") {
      tokens.push({ type: "rbrace" });
      i += 1;
      continue;
    }
    if (ch === "^") {
      tokens.push({ type: "sup" });
      i += 1;
      continue;
    }
    if (ch === "_") {
      tokens.push({ type: "sub" });
      i += 1;
      continue;
    }
    if (ch === "&") {
      tokens.push({ type: "amp" });
      i += 1;
      continue;
    }
    if (ch === "~") {
      tokens.push({ type: "cmd", name: " " });
      i += 1;
      continue;
    }
    tokens.push({ type: "char", value: ch });
    i += 1;
  }
  return tokens;
}

export function parseLatexMath(rawTex) {
  const tex = String(rawTex ?? "").trim();
  if (!tex) return { ok: false, tex: "", ast: null, tag: "" };

  const tokens = tokenizeLatex(tex);
  let pos = 0;
  let nodeCount = 0;
  let overflow = false;
  let eqTag = "";

  const bump = () => {
    nodeCount += 1;
    if (nodeCount > MAX_MATH_NODES) overflow = true;
  };

  const peek = () => (pos < tokens.length ? tokens[pos] : null);
  const next = () => (pos < tokens.length ? tokens[pos++] : null);
  const skipWs = () => {
    while (pos < tokens.length && tokens[pos].type === "ws") pos += 1;
  };

  const readRawGroupString = () => {
    skipWs();
    const tok = peek();
    if (!tok) return "";
    if (tok.type === "lbrace") {
      next();
      let depth = 1;
      let out = "";
      while (pos < tokens.length && depth > 0) {
        const t = next();
        if (t.type === "lbrace") {
          depth += 1;
          out += "{";
        } else if (t.type === "rbrace") {
          depth -= 1;
          if (depth > 0) out += "}";
        } else if (t.type === "ws") {
          out += " ";
        } else if (t.type === "cmd") {
          if (t.name === "{" || t.name === "}" || t.name === "%" || t.name === "_" || t.name === "$" || t.name === "&" || t.name === "#") {
            out += t.name;
          } else if (t.name === " ") {
            out += " ";
          } else if (GREEK_LOWER[t.name]) {
            out += GREEK_LOWER[t.name];
          } else if (GREEK_UPPER[t.name]) {
            out += GREEK_UPPER[t.name];
          } else if (RELATION_SYMBOLS[t.name]) {
            out += RELATION_SYMBOLS[t.name];
          } else if (BINARY_SYMBOLS[t.name]) {
            out += BINARY_SYMBOLS[t.name];
          } else if (ORD_SYMBOLS[t.name]) {
            out += ORD_SYMBOLS[t.name];
          } else {
            out += t.name;
          }
        } else if (t.type === "char") {
          out += t.value;
        } else if (t.type === "sup") {
          out += "^";
        } else if (t.type === "sub") {
          out += "_";
        } else if (t.type === "amp") {
          out += "&";
        } else if (t.type === "newline") {
          out += " ";
        }
      }
      return out;
    }
    if (tok.type === "char") {
      next();
      return tok.value;
    }
    if (tok.type === "cmd") {
      next();
      return GREEK_LOWER[tok.name] || GREEK_UPPER[tok.name] || ORD_SYMBOLS[tok.name] || tok.name;
    }
    return "";
  };

  const readDelimiterGlyph = () => {
    skipWs();
    const tok = peek();
    if (!tok) return "";
    if (tok.type === "char") {
      next();
      if (tok.value === ".") return "";
      return tok.value;
    }
    if (tok.type === "cmd") {
      next();
      if (DELIM_COMMANDS[tok.name] !== undefined) return DELIM_COMMANDS[tok.name];
      return tok.name;
    }
    return "";
  };

  const readGroupOrAtom = (depth) => {
    if (overflow || depth > MAX_MATH_DEPTH) return { type: "row", items: [] };
    skipWs();
    const tok = peek();
    if (!tok) return { type: "row", items: [] };
    if (tok.type === "lbrace") {
      next();
      const inner = parseRow(depth + 1, { stopOnRbrace: true });
      if (peek()?.type === "rbrace") next();
      return inner;
    }
    const atom = parsePrimary(depth + 1);
    return atom || { type: "row", items: [] };
  };

  const parseEnvironment = (envName, depth) => {
    bump();
    const rows = [];
    let currentRow = [];
    const readCell = () =>
      parseRow(depth + 1, { stopOnAmp: true, stopOnNewline: true, stopOnEndEnv: envName });

    while (pos < tokens.length && !overflow) {
      const cell = readCell();
      currentRow.push(cell);
      const tok = peek();
      if (!tok) break;
      if (tok.type === "amp") {
        next();
        continue;
      }
      if (tok.type === "newline") {
        next();
        rows.push(currentRow);
        currentRow = [];
        skipWs();
        // If immediately followed by \end{envName}, stop without pushing empty trailing row
        if (peek()?.type === "cmd" && peek()?.name === "end") {
          break;
        }
        continue;
      }
      if (tok.type === "cmd" && tok.name === "end") {
        next();
        readRawGroupString();
        break;
      }
      break;
    }
    if (currentRow.length > 0 && currentRow.some((c) => c.items && c.items.length > 0)) {
      rows.push(currentRow);
    }
    // Consume trailing \end{envName} if loop broke on peek
    if (peek()?.type === "cmd" && peek()?.name === "end") {
      next();
      readRawGroupString();
    }

    const cleanEnv = envName.replace(/\*$/, "");
    if (cleanEnv === "cases" || cleanEnv === "dcases" || cleanEnv === "rcases") {
      return { type: "cases", right: cleanEnv === "rcases", rows };
    }
    if (
      cleanEnv === "pmatrix" ||
      cleanEnv === "bmatrix" ||
      cleanEnv === "Bmatrix" ||
      cleanEnv === "vmatrix" ||
      cleanEnv === "Vmatrix" ||
      cleanEnv === "matrix" ||
      cleanEnv === "smallmatrix"
    ) {
      return { type: "matrix", kind: cleanEnv, rows };
    }
    if (cleanEnv === "array") {
      // Drop alignment spec if first cell was parsed or handle already consumed spec
      return { type: "matrix", kind: "matrix", rows };
    }
    return { type: "aligned", env: cleanEnv, rows };
  };

  const parsePrimary = (depth) => {
    if (overflow || depth > MAX_MATH_DEPTH) return null;
    skipWs();
    const tok = peek();
    if (!tok) return null;

    if (tok.type === "lbrace") {
      next();
      const inner = parseRow(depth + 1, { stopOnRbrace: true });
      if (peek()?.type === "rbrace") next();
      return inner;
    }

    if (tok.type === "char") {
      next();
      bump();
      const ch = tok.value;
      if (ch === "'") {
        let primes = "′";
        while (peek()?.type === "char" && peek()?.value === "'") {
          next();
          primes += "′";
        }
        return { type: "prime", text: primes };
      }
      if (/[0-9]/.test(ch)) {
        let num = ch;
        while (peek()?.type === "char" && /[0-9]/.test(peek().value)) {
          num += next().value;
        }
        // Include decimal point if followed by digit
        if (
          peek()?.type === "char" &&
          peek().value === "." &&
          pos + 1 < tokens.length &&
          tokens[pos + 1].type === "char" &&
          /[0-9]/.test(tokens[pos + 1].value)
        ) {
          num += next().value;
          while (peek()?.type === "char" && /[0-9]/.test(peek().value)) {
            num += next().value;
          }
        }
        return { type: "num", text: num };
      }
      if (/[A-Za-z]/.test(ch)) {
        return { type: "var", text: ch };
      }
      if (ch === "=" || ch === "<" || ch === ">") {
        return { type: "rel", text: ch };
      }
      if (ch === "+" || ch === "-") {
        return { type: "sign", text: ch === "-" ? "−" : "+" };
      }
      if (ch === "*" || ch === "/") {
        return { type: "bin", text: ch === "*" ? "∗" : "/" };
      }
      if (ch === "(" || ch === "[") {
        return { type: "open", text: ch };
      }
      if (ch === ")" || ch === "]") {
        return { type: "close", text: ch };
      }
      if (ch === "," || ch === ";" || ch === ":") {
        return { type: "punct", text: ch };
      }
      if (ch === "|") {
        return { type: "ord", text: "|" };
      }
      return { type: "ord", text: ch };
    }

    if (tok.type === "cmd") {
      next();
      bump();
      const name = tok.name;

      if (IGNORED_ZERO_ARG_COMMANDS.has(name)) {
        return { type: "noop" };
      }
      if (IGNORED_ONE_ARG_COMMANDS.has(name)) {
        readRawGroupString();
        return { type: "noop" };
      }
      if (name === "tag") {
        eqTag = readRawGroupString().trim();
        return { type: "noop" };
      }
      if (name === "textcolor" || name === "colorbox") {
        readRawGroupString(); // discard color name
        return readGroupOrAtom(depth + 1);
      }
      if (SIZING_COMMANDS.has(name)) {
        const g = readDelimiterGlyph();
        return g ? { type: "ord", text: g } : { type: "noop" };
      }
      if (SPACE_COMMANDS[name] !== undefined) {
        return { type: "space", width: SPACE_COMMANDS[name] };
      }
      if (name === "left") {
        const open = readDelimiterGlyph();
        const body = parseRow(depth + 1, { stopOnRight: true });
        let close = "";
        if (peek()?.type === "cmd" && peek()?.name === "right") {
          next();
          close = readDelimiterGlyph();
        }
        return { type: "delim", open, close, body };
      }
      if (name === "begin") {
        const envName = readRawGroupString().trim();
        if (envName === "array") {
          readRawGroupString(); // column spec like {cc}
        }
        return parseEnvironment(envName, depth + 1);
      }
      if (name === "frac" || name === "dfrac" || name === "tfrac" || name === "cfrac") {
        const num = readGroupOrAtom(depth + 1);
        const den = readGroupOrAtom(depth + 1);
        return { type: "frac", num, den };
      }
      if (name === "binom" || name === "dbinom" || name === "tbinom") {
        const num = readGroupOrAtom(depth + 1);
        const den = readGroupOrAtom(depth + 1);
        return { type: "binom", num, den };
      }
      if (name === "sqrt") {
        skipWs();
        let index = null;
        if (peek()?.type === "char" && peek()?.value === "[") {
          next();
          index = parseRow(depth + 1, { stopOnRbracket: true });
          if (peek()?.type === "char" && peek()?.value === "]") next();
        }
        const radicand = readGroupOrAtom(depth + 1);
        return { type: "sqrt", index, radicand };
      }
      if (name === "overset" || name === "stackrel") {
        const top = readGroupOrAtom(depth + 1);
        const base = readGroupOrAtom(depth + 1);
        return { type: "overunder", base, over: top, under: null };
      }
      if (name === "underset") {
        const bot = readGroupOrAtom(depth + 1);
        const base = readGroupOrAtom(depth + 1);
        return { type: "overunder", base, over: null, under: bot };
      }
      if (name === "operatorname" || name === "operatorname*") {
        const label = readRawGroupString().trim();
        return {
          type: "op",
          text: label,
          stacked: name === "operatorname*",
          large: false,
        };
      }
      if (STYLE_COMMANDS[name]) {
        const styleKind = STYLE_COMMANDS[name];
        if (styleKind === "text") {
          return { type: "text", text: readRawGroupString() };
        }
        if (styleKind === "bb" || styleKind === "cal") {
          const rawStr = readRawGroupString();
          return { type: "styled_text", style: styleKind, text: mapStyleChars(rawStr, styleKind) };
        }
        const body = readGroupOrAtom(depth + 1);
        return { type: "style", style: styleKind, body };
      }
      if (ACCENT_COMMANDS[name]) {
        const body = readGroupOrAtom(depth + 1);
        return { type: "accent", accent: ACCENT_COMMANDS[name], body };
      }
      if (name === "not") {
        skipWs();
        const nextTok = peek();
        if (nextTok?.type === "char" && nextTok.value === "=") {
          next();
          return { type: "rel", text: "≠" };
        }
        if (nextTok?.type === "cmd" && nextTok.name === "in") {
          next();
          return { type: "rel", text: "∉" };
        }
        return { type: "ord", text: "¬" };
      }
      // Fuse \arg\max and \arg\min into one stacked operator
      if (name === "arg") {
        const savePos = pos;
        skipWs();
        const nt = peek();
        if (nt?.type === "cmd" && (nt.name === "max" || nt.name === "min")) {
          next();
          return { type: "op", text: `arg ${nt.name}`, stacked: true, large: false };
        }
        pos = savePos;
        return { type: "op", text: "arg", stacked: false, large: false };
      }
      if (BIG_OPS_STACKED[name]) {
        const info = BIG_OPS_STACKED[name];
        return { type: "op", text: info.text, stacked: true, large: info.large };
      }
      if (BIG_OPS_INLINE_LIMITS[name]) {
        const info = BIG_OPS_INLINE_LIMITS[name];
        return { type: "op", text: info.text, stacked: false, large: info.large };
      }
      if (NAMED_FUNCTIONS.has(name)) {
        return { type: "op", text: name, stacked: false, large: false };
      }
      if (GREEK_LOWER[name]) {
        return { type: "greek_lower", text: GREEK_LOWER[name] };
      }
      if (GREEK_UPPER[name]) {
        return { type: "greek_upper", text: GREEK_UPPER[name] };
      }
      if (RELATION_SYMBOLS[name]) {
        return { type: "rel", text: RELATION_SYMBOLS[name] };
      }
      if (BINARY_SYMBOLS[name]) {
        return { type: "bin", text: BINARY_SYMBOLS[name] };
      }
      if (ORD_SYMBOLS[name]) {
        return { type: "ord", text: ORD_SYMBOLS[name] };
      }
      if (DELIM_COMMANDS[name] !== undefined) {
        const g = DELIM_COMMANDS[name];
        if (g === "{" || g === "⟨" || g === "⌈" || g === "⌊") return { type: "open", text: g };
        if (g === "}" || g === "⟩" || g === "⌉" || g === "⌋") return { type: "close", text: g };
        return { type: "ord", text: g };
      }
      if (name === "%" || name === "$" || name === "#" || name === "_" || name === "&") {
        return { type: "ord", text: name };
      }
      // Graceful fallback for unrecognized command
      return { type: "text", text: name };
    }

    return null;
  };

  const parseAtomWithScripts = (depth) => {
    const base = parsePrimary(depth);
    if (!base) return null;
    if (base.type === "noop") return base;

    let sub = null;
    let sup = null;
    let forceStacked = null;

    while (pos < tokens.length && !overflow) {
      const savePos = pos;
      skipWs();
      const tok = peek();
      if (!tok) {
        pos = savePos;
        break;
      }
      if (tok.type === "cmd" && (tok.name === "limits" || tok.name === "nolimits")) {
        next();
        forceStacked = tok.name === "limits";
        continue;
      }
      if (tok.type === "sub" && !sub) {
        next();
        sub = readGroupOrAtom(depth + 1);
        continue;
      }
      if (tok.type === "sup" && !sup) {
        next();
        sup = readGroupOrAtom(depth + 1);
        continue;
      }
      if (tok.type === "char" && tok.value === "'") {
        next();
        let primes = "′";
        while (peek()?.type === "char" && peek()?.value === "'") {
          next();
          primes += "′";
        }
        const primeNode = { type: "prime", text: primes };
        if (!sup) {
          sup = primeNode;
        } else {
          sup = { type: "row", items: [primeNode, sup] };
        }
        continue;
      }
      pos = savePos;
      break;
    }

    if (sub || sup) {
      bump();
      const stacked =
        forceStacked !== null ? forceStacked : base.type === "op" && Boolean(base.stacked);
      return { type: "script", base, sub, sup, stacked };
    }
    return base;
  };

  const parseRow = (depth, stop = {}) => {
    const items = [];
    while (pos < tokens.length && !overflow) {
      skipWs();
      const tok = peek();
      if (!tok) break;
      if (stop.stopOnRbrace && tok.type === "rbrace") break;
      if (stop.stopOnRbracket && tok.type === "char" && tok.value === "]") break;
      if (stop.stopOnAmp && tok.type === "amp") break;
      if (stop.stopOnNewline && tok.type === "newline") break;
      if (stop.stopOnRight && tok.type === "cmd" && tok.name === "right") break;
      if (stop.stopOnEndEnv && tok.type === "cmd" && tok.name === "end") break;

      if (tok.type === "rbrace") {
        // Unmatched }
        next();
        continue;
      }
      if (tok.type === "newline") {
        // Multi-line equation outside explicit environment -> split cleanly at top level
        if (depth === 0) {
          next();
          items.push({ type: "linebreak" });
          continue;
        }
        next();
        continue;
      }
      if (tok.type === "amp") {
        next();
        continue;
      }
      if (tok.type === "sub" || tok.type === "sup") {
        // Script with empty base (e.g. {}^{n}C_{k})
        const emptyBase = { type: "space", width: 0 };
        let sub = null;
        let sup = null;
        if (tok.type === "sub") {
          next();
          sub = readGroupOrAtom(depth + 1);
        } else {
          next();
          sup = readGroupOrAtom(depth + 1);
        }
        items.push({ type: "script", base: emptyBase, sub, sup, stacked: false });
        continue;
      }

      const atom = parseAtomWithScripts(depth);
      if (!atom) {
        next();
        continue;
      }
      if (atom.type !== "noop") {
        items.push(atom);
      }
    }
    return { type: "row", items };
  };

  const root = parseRow(0);
  if (overflow) {
    return { ok: false, tex, ast: null, tag: eqTag, reason: "complexity" };
  }
  // If top-level row has explicit \\ linebreaks outside an environment, wrap into gather rows
  if (root.items.some((x) => x.type === "linebreak")) {
    const lines = [];
    let cur = [];
    for (const item of root.items) {
      if (item.type === "linebreak") {
        if (cur.length > 0) lines.push([{ type: "row", items: cur }]);
        cur = [];
      } else {
        cur.push(item);
      }
    }
    if (cur.length > 0) lines.push([{ type: "row", items: cur }]);
    return {
      ok: true,
      tex,
      ast: { type: "aligned", env: "gather", rows: lines },
      tag: eqTag,
    };
  }
  return { ok: true, tex, ast: root, tag: eqTag };
}

function estimateTextPx(str, fontSize) {
  let w = 0;
  for (const ch of String(str || "")) {
    if (CJK_WIDE_RE.test(ch)) w += fontSize * 1.02;
    else if (ch === " ") w += fontSize * 0.32;
    else if (/[ilI1.,:;|!']/.test(ch)) w += fontSize * 0.34;
    else if (/[mwMW]/.test(ch)) w += fontSize * 0.86;
    else w += fontSize * 0.58;
  }
  return w;
}

function estimateNodeWidth(node, fontSize) {
  if (!node) return 0;
  switch (node.type) {
    case "row":
      return (node.items || []).reduce((acc, item) => acc + estimateNodeWidth(item, fontSize), 0);
    case "var":
    case "num":
    case "ord":
    case "text":
    case "styled_text":
    case "greek_lower":
    case "greek_upper":
    case "open":
    case "close":
    case "prime":
      return estimateTextPx(node.text, fontSize);
    case "punct":
      return estimateTextPx(node.text, fontSize) + 3;
    case "rel":
      return estimateTextPx(node.text, fontSize) + (fontSize >= 13 ? 10 : 5);
    case "bin":
    case "sign":
      return estimateTextPx(node.text, fontSize) + (fontSize >= 13 ? 8 : 4);
    case "space":
      return Number(node.width) || 0;
    case "op":
      return estimateTextPx(node.text, node.large ? fontSize * 1.35 : fontSize) + 4;
    case "style":
      return estimateNodeWidth(node.body, fontSize);
    case "accent":
      return estimateNodeWidth(node.body, fontSize) + 2;
    case "script": {
      const bw = estimateNodeWidth(node.base, fontSize);
      const scriptFs = Math.max(9.5, fontSize * 0.7);
      const subW = node.sub ? estimateNodeWidth(node.sub, scriptFs) : 0;
      const supW = node.sup ? estimateNodeWidth(node.sup, scriptFs) : 0;
      if (node.stacked) return Math.max(bw, subW, supW) + 6;
      return bw + Math.max(subW, supW) + 2;
    }
    case "frac":
    case "binom": {
      const innerFs = Math.max(11, fontSize * 0.86);
      return (
        Math.max(estimateNodeWidth(node.num, innerFs), estimateNodeWidth(node.den, innerFs)) +
        (node.type === "binom" ? 18 : 10)
      );
    }
    case "sqrt":
      return estimateNodeWidth(node.radicand, fontSize) + 18;
    case "delim":
      return estimateNodeWidth(node.body, fontSize) + 14;
    case "overunder": {
      const scriptFs = Math.max(9.5, fontSize * 0.7);
      return Math.max(
        estimateNodeWidth(node.base, fontSize),
        estimateNodeWidth(node.over, scriptFs),
        estimateNodeWidth(node.under, scriptFs)
      );
    }
    default:
      return fontSize * 1.5;
  }
}

function isUnaryContext(prev) {
  if (!prev) return true;
  return (
    prev.type === "rel" ||
    prev.type === "bin" ||
    prev.type === "sign" ||
    prev.type === "open" ||
    prev.type === "punct" ||
    prev.type === "op"
  );
}

function isTallNode(node) {
  if (!node) return false;
  if (node.type === "frac" || node.type === "binom" || node.type === "matrix" || node.type === "cases" || node.type === "aligned") {
    return true;
  }
  if (node.type === "script" && node.stacked) return true;
  if (node.type === "row") return (node.items || []).some(isTallNode);
  if (node.type === "style" || node.type === "delim") return isTallNode(node.body);
  return false;
}

function extractPlainAtomText(node) {
  if (!node) return "";
  if (
    node.type === "var" ||
    node.type === "num" ||
    node.type === "ord" ||
    node.type === "text" ||
    node.type === "styled_text" ||
    node.type === "greek_lower" ||
    node.type === "greek_upper"
  ) {
    return node.text || "";
  }
  if (node.type === "row" && node.items.length === 1) {
    return extractPlainAtomText(node.items[0]);
  }
  if (node.type === "style") {
    return extractPlainAtomText(node.body);
  }
  return "";
}

function renderTallDelim(glyph, palette, fontSize, mathFont = "Cambria") {
  if (!glyph) return null;
  if (glyph === "(") {
    return div()
      .w(6)
      .self_stretch()
      .my(1)
      .mr(2)
      .border_l(1.5)
      .border_t(1.5)
      .border_b(1.5)
      .border_color(palette.fg)
      .rounded_l(8);
  }
  if (glyph === ")") {
    return div()
      .w(6)
      .self_stretch()
      .my(1)
      .ml(2)
      .border_r(1.5)
      .border_t(1.5)
      .border_b(1.5)
      .border_color(palette.fg)
      .rounded_r(8);
  }
  if (glyph === "[") {
    return div()
      .w(5)
      .self_stretch()
      .my(1)
      .mr(2)
      .border_l(1.5)
      .border_t(1.5)
      .border_b(1.5)
      .border_color(palette.fg);
  }
  if (glyph === "]") {
    return div()
      .w(5)
      .self_stretch()
      .my(1)
      .ml(2)
      .border_r(1.5)
      .border_t(1.5)
      .border_b(1.5)
      .border_color(palette.fg);
  }
  if (glyph === "|") {
    return div().w(2).self_stretch().my(1).mx(3).border_l(1.5).border_color(palette.fg);
  }
  if (glyph === "‖") {
    return h_flex()
      .self_stretch()
      .my(1)
      .mx(3)
      .gap(2)
      .child(div().w(1.5).self_stretch().bg(palette.fg))
      .child(div().w(1.5).self_stretch().bg(palette.fg));
  }
  return div()
    .font_family(mathFont)
    .text_size(Math.round(fontSize * 1.45))
    .line_height(1.1)
    .not_italic()
    .text_color(palette.fg)
    .mx(2)
    .child(glyph);
}

function renderAstNode(node, palette, ctx) {
  if (!node) return div();
  const fs = ctx.fontSize;
  const lh = 1.18;
  const styleMode = ctx.style || "math"; // "math" | "rm" | "bf" | "it" | "sf" | "tt"
  const monoFont = ctx.monoFont || "Cascadia Code";
  const mathFont = ctx.mathFont || "Cambria";

  const applyStyle = (el, defaultItalic = false) => {
    el = el.text_size(fs).line_height(lh).text_color(palette.fg).whitespace_nowrap();
    if (styleMode === "tt") {
      return el.font_family(monoFont).font_normal().not_italic();
    }
    if (styleMode === "sf") {
      return el.font_normal().not_italic();
    }
    el = el.font_family(mathFont);
    if (styleMode === "bf") {
      return el.font_bold().not_italic();
    }
    if (styleMode === "rm") {
      return el.font_normal().not_italic();
    }
    if (styleMode === "it") {
      return el.italic();
    }
    return defaultItalic ? el.italic() : el.not_italic();
  };

  switch (node.type) {
    case "row": {
      const items = node.items || [];
      if (items.length === 0) return div();
      if (items.length === 1 && items[0].type !== "sign") {
        return renderAstNode(items[0], palette, ctx);
      }
      const row = h_flex().items_center().flex_shrink_0();
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        const prev = i > 0 ? items[i - 1] : null;
        // Coalesce consecutive letters/digits in upright/bold/mono style modes for crisp font kerning
        if (
          styleMode !== "math" &&
          (item.type === "var" || item.type === "num" || item.type === "text")
        ) {
          let run = item.text;
          while (
            i + 1 < items.length &&
            (items[i + 1].type === "var" ||
              items[i + 1].type === "num" ||
              items[i + 1].type === "text")
          ) {
            i += 1;
            run += items[i].text;
          }
          row.child(applyStyle(div(), false).child(run));
          continue;
        }
        const nextItem = i + 1 < items.length ? items[i + 1] : null;
        if (item.type === "sign") {
          const unary = isUnaryContext(prev);
          const pad = unary ? 0 : fs >= 13 ? 4 : 2;
          row.child(
            applyStyle(div(), false)
              .ml(unary ? (prev ? 1 : 0) : pad)
              .mr(unary ? 1 : pad)
              .child(item.text)
          );
          continue;
        }
        let child = renderAstNode(item, palette, ctx);
        // Subtle spacing after named non-stacked operators (e.g. \cos x vs \cos(x))
        if (
          item.type === "op" &&
          !item.stacked &&
          nextItem &&
          nextItem.type !== "open" &&
          nextItem.type !== "delim" &&
          nextItem.type !== "close" &&
          nextItem.type !== "punct"
        ) {
          child = div().mr(fs >= 13 ? 3 : 2).child(child);
        }
        // Subtle breath after a script when followed immediately by another letter/op (e.g. f_a(x)^\top f_t(w))
        if (
          item.type === "script" &&
          !item.stacked &&
          nextItem &&
          (nextItem.type === "var" || nextItem.type === "script" || nextItem.type === "op" || nextItem.type === "greek_lower" || nextItem.type === "greek_upper")
        ) {
          child = div().mr(fs >= 13 ? 2 : 1).child(child);
        }
        row.child(child);
      }
      return row;
    }

    case "var":
      return applyStyle(div(), true).pr(styleMode === "math" ? 1 : 0).child(node.text);

    case "greek_lower":
      return applyStyle(div(), true).pr(styleMode === "math" ? 0.5 : 0).child(node.text);

    case "greek_upper":
      return applyStyle(div(), false).child(node.text);

    case "num":
    case "ord":
    case "open":
    case "close":
      return applyStyle(div(), false).child(node.text);

    case "prime":
      return applyStyle(div(), false).child(node.text);

    case "punct":
      return applyStyle(div(), false).mr(fs >= 13 ? 3 : 2).child(node.text);

    case "rel": {
      const pad = fs >= 13 ? 5 : 2.5;
      return applyStyle(div(), false).mx(pad).child(node.text);
    }

    case "bin": {
      const pad = fs >= 13 ? 4 : 2;
      return applyStyle(div(), false).mx(pad).child(node.text);
    }

    case "sign":
      return applyStyle(div(), false).child(node.text);

    case "space":
      return div().w(Math.max(0, Number(node.width) || 0)).h(1);

    case "text": {
      const hasCjk = CJK_WIDE_RE.test(node.text);
      return div()
        .when(!hasCjk, (b) => b.font_family(mathFont))
        .text_size(hasCjk ? Math.max(9.5, Math.round(fs * 0.86 * 10) / 10) : fs)
        .line_height(lh)
        .not_italic()
        .font_normal()
        .text_color(palette.fg)
        .whitespace_nowrap()
        .child(node.text);
    }

    case "styled_text":
      return div()
        .font_family(mathFont)
        .text_size(fs)
        .line_height(lh)
        .not_italic()
        .text_color(palette.fg)
        .whitespace_nowrap()
        .child(node.text);

    case "style":
      return renderAstNode(node.body, palette, { ...ctx, style: node.style });

    case "op": {
      const opFs = node.large ? Math.round(fs * 1.38) : fs;
      return div()
        .font_family(mathFont)
        .text_size(opFs)
        .line_height(1.1)
        .not_italic()
        .font_normal()
        .text_color(palette.fg)
        .whitespace_nowrap()
        .px(1)
        .child(node.text);
    }

    case "script": {
      const isInline = !ctx.displayStyle;
      const scriptFs = Math.max(9.5, Math.round(fs * (isInline ? 0.68 : 0.7) * 10) / 10);
      const scriptCtx = { ...ctx, fontSize: scriptFs, style: "math", displayStyle: false };

      if (node.stacked && ctx.displayStyle) {
        const limitH = Math.round(scriptFs * 1.25);
        return v_flex()
          .items_center()
          .justify_center()
          .px(3)
          .flex_shrink_0()
          .child(
            node.sup
              ? div().min_h(limitH).pb(1).child(renderAstNode(node.sup, palette, scriptCtx))
              : div().h(limitH)
          )
          .child(renderAstNode(node.base, palette, ctx))
          .child(
            node.sub
              ? div().min_h(limitH).pt(1).child(renderAstNode(node.sub, palette, scriptCtx))
              : div().h(limitH)
          );
      }

      const baseEl = renderAstNode(node.base, palette, ctx);
      const halfShift = Math.max(6, Math.round(fs * (isInline ? 0.48 : 0.56)));
      let scriptsCol;
      if (node.sup && node.sub) {
        scriptsCol = v_flex()
          .items_start()
          .justify_center()
          .ml(1)
          .flex_shrink_0()
          .child(div().pb(isInline ? 0 : 1).child(renderAstNode(node.sup, palette, scriptCtx)))
          .child(div().pt(isInline ? 0 : 1).child(renderAstNode(node.sub, palette, scriptCtx)));
      } else if (node.sup) {
        scriptsCol = v_flex()
          .items_start()
          .justify_center()
          .ml(1)
          .flex_shrink_0()
          .child(renderAstNode(node.sup, palette, scriptCtx))
          .child(div().h(halfShift));
      } else {
        scriptsCol = v_flex()
          .items_start()
          .justify_center()
          .ml(1)
          .flex_shrink_0()
          .child(div().h(halfShift))
          .child(renderAstNode(node.sub, palette, scriptCtx));
      }

      return h_flex().items_center().flex_shrink_0().child(baseEl).child(scriptsCol);
    }

    case "frac": {
      const innerFs = Math.max(11, Math.round(fs * 0.86 * 10) / 10);
      const innerCtx = { ...ctx, fontSize: innerFs, displayStyle: false };
      return v_flex()
        .items_center()
        .justify_center()
        .mx(4)
        .flex_shrink_0()
        .child(div().px(4).pb(2).child(renderAstNode(node.num, palette, innerCtx)))
        .child(div().w_full().h(1).bg(palette.fg))
        .child(div().px(4).pt(2).child(renderAstNode(node.den, palette, innerCtx)));
    }

    case "binom": {
      const innerFs = Math.max(11, Math.round(fs * 0.86 * 10) / 10);
      const innerCtx = { ...ctx, fontSize: innerFs, displayStyle: false };
      return h_flex()
        .items_stretch()
        .mx(3)
        .flex_shrink_0()
        .child(renderTallDelim("(", palette, fs, mathFont))
        .child(
          v_flex()
            .items_center()
            .justify_center()
            .px(3)
            .gap(2)
            .child(renderAstNode(node.num, palette, innerCtx))
            .child(renderAstNode(node.den, palette, innerCtx))
        )
        .child(renderTallDelim(")", palette, fs, mathFont));
    }

    case "sqrt": {
      const indexFs = Math.max(9, Math.round(fs * 0.62 * 10) / 10);
      const row = h_flex().items_center().mx(2).flex_shrink_0();
      if (node.index) {
        row.child(
          v_flex()
            .items_end()
            .mr(0)
            .child(renderAstNode(node.index, palette, { ...ctx, fontSize: indexFs, displayStyle: false }))
            .child(div().h(Math.round(fs * 0.5)))
        );
      }
      return row
        .child(
          div()
            .font_family(mathFont)
            .text_size(Math.round(fs * 1.15))
            .line_height(1.1)
            .not_italic()
            .text_color(palette.fg)
            .mr(0.5)
            .child("√")
        )
        .child(
          div()
            .border_t(1)
            .border_color(palette.fg)
            .pt(1)
            .px(3)
            .child(renderAstNode(node.radicand, palette, { ...ctx, displayStyle: false }))
        );
    }

    case "accent": {
      if (node.accent === "overline" || node.accent === "bar") {
        return div()
          .border_t(1)
          .border_color(palette.fg)
          .pt(1)
          .px(1)
          .child(renderAstNode(node.body, palette, ctx));
      }
      if (node.accent === "underline") {
        return div()
          .border_b(1)
          .border_color(palette.fg)
          .pb(1)
          .px(1)
          .child(renderAstNode(node.body, palette, ctx));
      }
      // Native 2D centered accent mark above base, balanced with bottom spacer so base stays on the math axis
      const mark = ACCENT_GLYPH[node.accent] || "~";
      const markFs = Math.max(9.5, Math.round(fs * 0.72));
      const balH = Math.max(4, Math.round(markFs * 0.45));
      return v_flex()
        .items_center()
        .justify_center()
        .flex_shrink_0()
        .child(
          div()
            .font_family(mathFont)
            .text_size(markFs)
            .line_height(0.56)
            .not_italic()
            .text_color(palette.fg)
            .child(mark)
        )
        .child(renderAstNode(node.body, palette, ctx))
        .child(div().h(balH));
    }

    case "overunder": {
      const scriptFs = Math.max(9.5, Math.round(fs * 0.7 * 10) / 10);
      const scriptCtx = { ...ctx, fontSize: scriptFs, style: "math", displayStyle: false };
      const limitH = Math.round(scriptFs * 1.25);
      return v_flex()
        .items_center()
        .justify_center()
        .px(2)
        .flex_shrink_0()
        .child(
          node.over
            ? div().min_h(limitH).child(renderAstNode(node.over, palette, scriptCtx))
            : div().h(limitH)
        )
        .child(renderAstNode(node.base, palette, ctx))
        .child(
          node.under
            ? div().min_h(limitH).child(renderAstNode(node.under, palette, scriptCtx))
            : div().h(limitH)
        );
    }

    case "delim": {
      const tall = isTallNode(node.body);
      if (tall) {
        const box = h_flex().items_stretch().flex_shrink_0();
        if (node.open) box.child(renderTallDelim(node.open, palette, fs, mathFont));
        box.child(h_flex().items_center().px(1).child(renderAstNode(node.body, palette, ctx)));
        if (node.close) box.child(renderTallDelim(node.close, palette, fs, mathFont));
        return box;
      }
      const row = h_flex().items_center().flex_shrink_0();
      if (node.open) row.child(applyStyle(div(), false).child(node.open));
      row.child(renderAstNode(node.body, palette, ctx));
      if (node.close) row.child(applyStyle(div(), false).child(node.close));
      return row;
    }

    case "aligned": {
      const rows = node.rows || [];
      if (rows.length === 0) return div();
      if (node.env === "gather") {
        return v_flex()
          .items_center()
          .gap(6)
          .children(rows.map((r) => renderAstNode(r[0], palette, ctx)));
      }
      const maxCols = rows.reduce((m, r) => Math.max(m, r.length), 0);
      const colWidths = new Array(maxCols).fill(0);
      for (const r of rows) {
        for (let c = 0; c < r.length; c++) {
          colWidths[c] = Math.max(colWidths[c], Math.ceil(estimateNodeWidth(r[c], fs)));
        }
      }
      return v_flex()
        .items_start()
        .gap(6)
        .children(
          rows.map((r) =>
            h_flex()
              .items_center()
              .children(
                Array.from({ length: maxCols }, (_, c) => {
                  const cell = r[c];
                  const isRight = c % 2 === 0 && maxCols > 1;
                  const cellBox = h_flex()
                    .items_center()
                    .min_w(colWidths[c])
                    .when(isRight, (b) => b.justify_end())
                    .when(!isRight, (b) => b.justify_start())
                    .when(c >= 2 && c % 2 === 0, (b) => b.pl(18));
                  if (cell) cellBox.child(renderAstNode(cell, palette, ctx));
                  return cellBox;
                })
              )
          )
        );
    }

    case "cases": {
      const rows = node.rows || [];
      const maxCols = rows.reduce((m, r) => Math.max(m, r.length), 0);
      const colWidths = new Array(maxCols).fill(0);
      for (const r of rows) {
        for (let c = 0; c < r.length; c++) {
          colWidths[c] = Math.max(colWidths[c], Math.ceil(estimateNodeWidth(r[c], fs)));
        }
      }
      const brace = div()
        .w(6)
        .self_stretch()
        .my(1)
        .when(!node.right, (b) => b.mr(6).border_l(1.5).border_t(1.5).border_b(1.5).rounded_l(6))
        .when(Boolean(node.right), (b) => b.ml(6).border_r(1.5).border_t(1.5).border_b(1.5).rounded_r(6))
        .border_color(palette.fg);
      const body = v_flex()
        .items_start()
        .gap(5)
        .children(
          rows.map((r) =>
            h_flex()
              .items_center()
              .gap(14)
              .children(
                r.map((cell, c) =>
                  h_flex()
                    .items_center()
                    .min_w(colWidths[c])
                    .child(renderAstNode(cell, palette, { ...ctx, displayStyle: false }))
                )
              )
          )
        );
      return h_flex()
        .items_stretch()
        .flex_shrink_0()
        .when(!node.right, (b) => b.child(brace).child(body))
        .when(Boolean(node.right), (b) => b.child(body).child(brace));
    }

    case "matrix": {
      const rows = node.rows || [];
      const maxCols = rows.reduce((m, r) => Math.max(m, r.length), 0);
      const colWidths = new Array(maxCols).fill(0);
      const cellFs = node.kind === "smallmatrix" ? Math.max(11, fs * 0.8) : fs;
      const cellCtx = { ...ctx, fontSize: cellFs, displayStyle: false };
      for (const r of rows) {
        for (let c = 0; c < r.length; c++) {
          colWidths[c] = Math.max(colWidths[c], Math.ceil(estimateNodeWidth(r[c], cellFs)));
        }
      }
      const delimPairs = {
        pmatrix: ["(", ")"],
        bmatrix: ["[", "]"],
        Bmatrix: ["{", "}"],
        vmatrix: ["|", "|"],
        Vmatrix: ["‖", "‖"],
        matrix: ["", ""],
        smallmatrix: ["", ""],
      };
      const [open, close] = delimPairs[node.kind] || ["", ""];
      const grid = v_flex()
        .items_center()
        .gap(node.kind === "smallmatrix" ? 3 : 6)
        .px(4)
        .children(
          rows.map((r) =>
            h_flex()
              .items_center()
              .gap(node.kind === "smallmatrix" ? 8 : 14)
              .children(
                Array.from({ length: maxCols }, (_, c) =>
                  h_flex()
                    .items_center()
                    .justify_center()
                    .min_w(colWidths[c])
                    .when(Boolean(r[c]), (b) => b.child(renderAstNode(r[c], palette, cellCtx)))
                )
              )
          )
        );
      const box = h_flex().items_stretch().flex_shrink_0();
      if (open) box.child(renderTallDelim(open, palette, fs, mathFont));
      box.child(grid);
      if (close) box.child(renderTallDelim(close, palette, fs, mathFont));
      return box;
    }

    default:
      return div();
  }
}

export function renderMathExpression(parsedOrTex, palette, options = {}) {
  const parsed =
    typeof parsedOrTex === "string" ? parseLatexMath(parsedOrTex) : parsedOrTex;
  const fontSize = Number(options.fontSize) > 0 ? Number(options.fontSize) : 18;
  const monoFont = String(options.monoFont || "Cascadia Code");
  const mathFont = String(options.mathFont || resolveMathFont(options.platform));
  if (!parsed || !parsed.ok || !parsed.ast) {
    return div()
      .font_family(monoFont)
      .text_size(13)
      .text_color(palette.fg)
      .whitespace_nowrap()
      .child(String(parsed?.tex || parsedOrTex || ""));
  }
  return renderAstNode(parsed.ast, palette, {
    fontSize,
    displayStyle: true,
    style: "math",
    monoFont,
    mathFont,
  });
}

// ---------- Inline Math -> Clean, Tofu-Free Unicode + Safe Markdown ----------

function escapeMdPlain(text) {
  return String(text ?? "").replace(/([\\`*_\[\]~|])/g, "\\$1");
}

function toUnicodeSuper(plain) {
  if (!plain) return null;
  let out = "";
  for (const ch of plain) {
    if (ch === " ") continue;
    if (UNICODE_SUP[ch]) out += UNICODE_SUP[ch];
    else return null;
  }
  return out || null;
}

function toUnicodeSub(plain) {
  if (!plain) return null;
  let out = "";
  for (const ch of plain) {
    if (ch === " ") continue;
    if (UNICODE_SUB[ch]) out += UNICODE_SUB[ch];
    else return null;
  }
  return out || null;
}

function astToPlainText(node) {
  if (!node) return "";
  switch (node.type) {
    case "row":
      return (node.items || []).map(astToPlainText).join("");
    case "var":
    case "num":
    case "ord":
    case "text":
    case "styled_text":
    case "greek_lower":
    case "greek_upper":
    case "open":
    case "close":
    case "prime":
    case "punct":
    case "sign":
    case "rel":
    case "bin":
    case "op":
      return node.text || "";
    case "space":
      return node.width > 0 ? " " : "";
    case "style":
      return astToPlainText(node.body);
    case "delim":
      return `${node.open || ""}${astToPlainText(node.body)}${node.close || ""}`;
    default:
      return "";
  }
}

function isSimpleInlineAtom(node) {
  if (!node) return true;
  if (
    node.type === "var" ||
    node.type === "num" ||
    node.type === "ord" ||
    node.type === "greek_lower" ||
    node.type === "greek_upper" ||
    node.type === "text" ||
    node.type === "styled_text"
  ) {
    return true;
  }
  if (node.type === "row" && (node.items || []).length === 1) {
    return isSimpleInlineAtom(node.items[0]);
  }
  if (node.type === "style") {
    return isSimpleInlineAtom(node.body);
  }
  return false;
}

function formatAstInlineMd(node, style = "math") {
  if (!node) return "";
  switch (node.type) {
    case "row": {
      const items = node.items || [];
      let out = "";
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        const prev = i > 0 ? items[i - 1] : null;
        const nextItem = i + 1 < items.length ? items[i + 1] : null;
        if (item.type === "sign") {
          const unary = isUnaryContext(prev);
          out += unary ? item.text : ` ${item.text} `;
          continue;
        }
        let piece = formatAstInlineMd(item, style);
        if (item.type === "punct" && nextItem) {
          piece += " ";
        }
        if (
          item.type === "op" &&
          nextItem &&
          nextItem.type !== "open" &&
          nextItem.type !== "delim" &&
          nextItem.type !== "close" &&
          nextItem.type !== "punct"
        ) {
          piece += " ";
        }
        // Prevent consecutive *a**b* turning into bold ** in CommonMark!
        if (out.endsWith("*") && piece.startsWith("*")) {
          if (prev?.type === "script" || out.endsWith("**") || piece.startsWith("**")) {
            out += " " + piece;
          } else {
            // Merge adjacent plain italic variables *a* + *b* -> *ab*
            out = out.slice(0, -1) + piece.slice(1);
          }
        } else {
          out += piece;
        }
      }
      return out;
    }

    case "var":
      if (style === "bf") return `**${escapeMdPlain(node.text)}**`;
      if (style === "it") return `*${escapeMdPlain(node.text)}*`;
      if (style === "tt") return `\`${node.text}\``;
      return escapeMdPlain(node.text);

    case "greek_lower":
    case "greek_upper":
      return node.text;

    case "num":
    case "ord":
    case "open":
    case "close":
    case "prime":
    case "punct":
      return escapeMdPlain(node.text);

    case "rel":
      return ` ${escapeMdPlain(node.text)} `;

    case "bin":
      return ` ${escapeMdPlain(node.text)} `;

    case "sign":
      return node.text;

    case "space":
      return node.width > 0 ? " " : "";

    case "text":
    case "styled_text":
      return escapeMdPlain(node.text);

    case "op":
      return escapeMdPlain(node.text);

    case "style":
      return formatAstInlineMd(node.body, node.style);

    case "delim":
      return `${escapeMdPlain(node.open || "")}${formatAstInlineMd(node.body, style)}${escapeMdPlain(node.close || "")}`;

    case "frac": {
      const numMd = formatAstInlineMd(node.num, style).trim();
      const denMd = formatAstInlineMd(node.den, style).trim();
      const numWrap = isSimpleInlineAtom(node.num) ? numMd : `(${numMd})`;
      const denWrap = isSimpleInlineAtom(node.den) ? denMd : `(${denMd})`;
      return `${numWrap} / ${denWrap}`;
    }

    case "binom":
      return `C(${formatAstInlineMd(node.num, style).trim()}, ${formatAstInlineMd(node.den, style).trim()})`;

    case "sqrt": {
      const inner = formatAstInlineMd(node.radicand, style).trim();
      const idx = node.index ? toUnicodeSuper(astToPlainText(node.index).trim()) || `${formatAstInlineMd(node.index, style)}` : "";
      const body = isSimpleInlineAtom(node.radicand) ? inner : `(${inner})`;
      return `${idx}√${body}`;
    }

    case "accent": {
      const plain = extractPlainAtomText(node.body);
      if (plain && plain.length === 1 && ACCENT_COMBINING[node.accent]) {
        return escapeMdPlain(plain + ACCENT_COMBINING[node.accent]);
      }
      if (node.accent === "vec") return `${formatAstInlineMd(node.body, style)}⃗`;
      if (node.accent === "overline" || node.accent === "bar") return `${formatAstInlineMd(node.body, style)}̄`;
      return formatAstInlineMd(node.body, style);
    }

    case "overunder":
      return formatAstInlineMd(node.base, style);

    case "script": {
      const baseMd = formatAstInlineMd(node.base, style);
      let suffix = "";
      if (node.sub) {
        const rawSub = astToPlainText(node.sub).trim();
        const uSub = toUnicodeSub(rawSub);
        if (uSub) {
          suffix += uSub;
        } else {
          const subMd = formatAstInlineMd(node.sub, "math").trim();
          const needParens = !isSimpleInlineAtom(node.sub) && rawSub.length > 1 && !/^[A-Za-z0-9\u4e00-\u9fff]+$/.test(rawSub);
          suffix += `\\_${needParens ? `(${subMd})` : subMd}`;
        }
      }
      if (node.sup) {
        const rawSup = astToPlainText(node.sup).trim();
        if (rawSup === "′" || rawSup === "″") {
          suffix += rawSup;
        } else {
          const uSup = toUnicodeSuper(rawSup);
          if (uSup) {
            suffix += uSup;
          } else {
            const supMd = formatAstInlineMd(node.sup, "math").trim();
            const needParens = !isSimpleInlineAtom(node.sup);
            suffix += `^${needParens ? `(${supMd})` : supMd}`;
          }
        }
      }
      return baseMd + suffix;
    }

    case "aligned":
    case "cases":
    case "matrix": {
      const rows = (node.rows || []).map((r) => r.map((c) => formatAstInlineMd(c, style).trim()).join(" "));
      return rows.join("; ");
    }

    default:
      return "";
  }
}

export function formatInlineLatexToMarkdown(rawTex) {
  const tex = String(rawTex ?? "").trim();
  if (!tex) return "";
  const parsed = parseLatexMath(tex);
  if (!parsed.ok || !parsed.ast) return escapeMdPlain(tex);
  return formatAstInlineMd(parsed.ast, "math").replace(/ {2,}/g, " ").trim();
}

function isLikelyDollarMath(inner) {
  if (!inner || inner.length > 480) return false;
  if (/^\s|\s$/.test(inner)) return false;
  if (inner.includes("\n")) return false;
  // Reject currency spans like "$10 per month$" or "$5.99 to"
  if (/^\d[\d,.]*(?:\s|$)/.test(inner) && !/[\\_^=<>+\-*/{}()|]/.test(inner)) {
    return false;
  }
  return true;
}

export function renderInlineMathInMarkdown(mdText) {
  const s = String(mdText ?? "");
  if (!s || (!s.includes("\\(") && !s.includes("\\[") && !s.includes("$"))) {
    return s;
  }

  let out = "";
  let i = 0;
  const n = s.length;

  while (i < n) {
    const ch = s[i];

    // 1. Preserve inline backtick code spans untouched
    if (ch === "`") {
      let ticks = 1;
      while (i + ticks < n && s[i + ticks] === "`") ticks += 1;
      const delim = "`".repeat(ticks);
      const close = s.indexOf(delim, i + ticks);
      if (close !== -1) {
        out += s.slice(i, close + ticks);
        i = close + ticks;
        continue;
      }
      out += delim;
      i += ticks;
      continue;
    }

    // 2. Preserve escaped dollar \$ (let Markdown render literal $) and escaped \\
    if (ch === "\\" && i + 1 < n) {
      const nextCh = s[i + 1];
      if (nextCh === "\\" || nextCh === "$") {
        out += s.slice(i, i + 2);
        i += 2;
        continue;
      }

      // 3. Inline LaTeX \( ... \)
      if (nextCh === "(") {
        const close = findClosingLatexDelim(s, i + 2, "\\)");
        if (close !== -1) {
          const inner = s.slice(i + 2, close);
          if (!inner.includes("\n\n")) {
            out += formatInlineLatexToMarkdown(inner);
            i = close + 2;
            continue;
          }
        }
      }

      // 4. Residual inline \[ ... \] (e.g. inside blockquotes or mid-line prose)
      if (nextCh === "[") {
        const close = findClosingLatexDelim(s, i + 2, "\\]");
        if (close !== -1) {
          const inner = s.slice(i + 2, close);
          if (!inner.includes("\n\n")) {
            out += formatInlineLatexToMarkdown(inner);
            i = close + 2;
            continue;
          }
        }
      }
    }

    // 5. Residual inline $$ ... $$ on a line with prose
    if (ch === "$" && i + 1 < n && s[i + 1] === "$") {
      const close = s.indexOf("$$", i + 2);
      if (close !== -1) {
        const inner = s.slice(i + 2, close);
        if (inner.trim() && !inner.includes("\n\n")) {
          out += formatInlineLatexToMarkdown(inner);
          i = close + 2;
          continue;
        }
      }
      out += "$$";
      i += 2;
      continue;
    }

    // 6. Single-dollar inline math $ ... $ (strict currency & shell-var guards)
    if (ch === "$") {
      const prevCh = i > 0 ? s[i - 1] : "";
      const nextCh = i + 1 < n ? s[i + 1] : "";
      const prevBlocked = /[0-9A-Za-z\\$]/.test(prevCh);
      if (!prevBlocked && nextCh && !/\s/.test(nextCh) && nextCh !== "$") {
        const close = findClosingSingleDollar(s, i + 1);
        if (close !== -1) {
          const inner = s.slice(i + 1, close);
          const afterCh = close + 1 < n ? s[close + 1] : "";
          if (!/[0-9$]/.test(afterCh) && isLikelyDollarMath(inner)) {
            out += formatInlineLatexToMarkdown(inner);
            i = close + 1;
            continue;
          }
        }
      }
    }

    out += ch;
    i += 1;
  }

  return out;
}

function findClosingLatexDelim(s, start, closeDelim) {
  let i = start;
  const n = s.length;
  while (i < n) {
    if (s[i] === "\n" && i + 1 < n && s[i + 1] === "\n") return -1;
    if (s[i] === "\\" && i + 1 < n) {
      if (s[i] === closeDelim[0] && s[i + 1] === closeDelim[1]) {
        return i;
      }
      i += 2;
      continue;
    }
    i += 1;
  }
  return -1;
}

function findClosingSingleDollar(s, start) {
  let i = start;
  const n = s.length;
  while (i < n && i - start <= 480) {
    const ch = s[i];
    if (ch === "\n" || ch === "`") return -1;
    if (ch === "\\" && i + 1 < n) {
      i += 2;
      continue;
    }
    if (ch === "$") {
      if (i > start && !/\s/.test(s[i - 1])) {
        return i;
      }
      return -1;
    }
    i += 1;
  }
  return -1;
}

// ---------- Native 2D Inline Math Rich-Paragraph Engine ----------

const OPENING_PUNCT_RE = /^[（《【「『“‘(\[{]+$/;
const CLOSING_PUNCT_RE = /^[，。、；：！？）》】」』”’.,;:!?)\]}%]+$/;
const LINK_URL_SAFE_RE = /^https?:\/\/[^\s<>()]+$/i;

export function hasInlineMath(text) {
  const s = String(text ?? "");
  if (!s || (!s.includes("\\(") && !s.includes("\\[") && !s.includes("$"))) {
    return false;
  }
  let i = 0;
  const n = s.length;
  while (i < n) {
    const ch = s[i];
    if (ch === "`") {
      let ticks = 1;
      while (i + ticks < n && s[i + ticks] === "`") ticks += 1;
      const delim = "`".repeat(ticks);
      const close = s.indexOf(delim, i + ticks);
      if (close !== -1) {
        i = close + ticks;
        continue;
      }
      i += ticks;
      continue;
    }
    if (ch === "\\" && i + 1 < n) {
      const nextCh = s[i + 1];
      if (nextCh === "\\" || nextCh === "$") {
        i += 2;
        continue;
      }
      if (nextCh === "(") {
        const close = findClosingLatexDelim(s, i + 2, "\\)");
        if (close !== -1 && s.slice(i + 2, close).trim()) return true;
      }
      if (nextCh === "[") {
        const close = findClosingLatexDelim(s, i + 2, "\\]");
        if (close !== -1 && s.slice(i + 2, close).trim()) return true;
      }
    }
    if (ch === "$" && i + 1 < n && s[i + 1] === "$") {
      const close = s.indexOf("$$", i + 2);
      if (close !== -1 && s.slice(i + 2, close).trim() && !s.slice(i + 2, close).includes("\n\n")) {
        return true;
      }
      i += 2;
      continue;
    }
    if (ch === "$") {
      const prevCh = i > 0 ? s[i - 1] : "";
      const nextCh = i + 1 < n ? s[i + 1] : "";
      if (!/[0-9A-Za-z\\$]/.test(prevCh) && nextCh && !/\s/.test(nextCh) && nextCh !== "$") {
        const close = findClosingSingleDollar(s, i + 1);
        if (close !== -1) {
          const inner = s.slice(i + 1, close);
          const afterCh = close + 1 < n ? s[close + 1] : "";
          if (!/[0-9$]/.test(afterCh) && isLikelyDollarMath(inner)) {
            return true;
          }
        }
      }
    }
    i += 1;
  }
  return false;
}

function isTableSeparatorLine(line) {
  return /^\s*\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)+\|?\s*$/.test(line || "");
}

function isThematicBreakLine(line) {
  return /^ {0,3}(?:-\s*-\s*-[- \t]*|\*\s*\*\s*\*[* \t]*|_\s*_\s*_[_ \t]*)$/.test(line || "");
}

function isBlockStartLine(lines, idx) {
  const ln = lines[idx] ?? "";
  if (!ln.trim()) return true;
  if (/^ {0,3}#{1,6}[ \t]+\S/.test(ln)) return true;
  if (/^ {0,12}(?:[-*+]|\d+[.)])[ \t]+\S/.test(ln)) return true;
  if (/^ {0,3}>/.test(ln)) return true;
  if (isThematicBreakLine(ln)) return true;
  if (ln.includes("|") && idx + 1 < lines.length && isTableSeparatorLine(lines[idx + 1])) return true;
  return false;
}

export function splitProseForMath(mdText) {
  const raw = String(mdText ?? "");
  if (!raw.trim()) return [];
  if (!hasInlineMath(raw)) {
    return [{ kind: "md", text: raw }];
  }

  const lines = raw.split("\n");
  const out = [];
  let mdBuf = [];

  const flushMd = () => {
    const joined = mdBuf.join("\n").trim();
    if (joined) out.push({ kind: "md", text: joined });
    mdBuf = [];
  };

  let i = 0;
  while (i < lines.length) {
    const ln = lines[i];

    // Blank line
    if (!ln.trim()) {
      mdBuf.push(ln);
      i += 1;
      continue;
    }

    // GFM Table block: preserve intact in TextView.markdown (with upright inline math fallback inside cells)
    if (ln.includes("|") && i + 1 < lines.length && isTableSeparatorLine(lines[i + 1])) {
      const tableLines = [ln, lines[i + 1]];
      i += 2;
      while (i < lines.length && lines[i].trim() && lines[i].includes("|")) {
        tableLines.push(lines[i]);
        i += 1;
      }
      mdBuf.push(renderInlineMathInMarkdown(tableLines.join("\n")));
      continue;
    }

    // Heading
    const headM = /^ {0,3}(#{1,6})[ \t]+(.+?)\s*#*$/.exec(ln);
    if (headM) {
      if (hasInlineMath(headM[2])) {
        flushMd();
        out.push({
          kind: "rich_math",
          blockType: "heading",
          level: headM[1].length,
          rawText: headM[2].trim(),
        });
      } else {
        mdBuf.push(ln);
      }
      i += 1;
      continue;
    }

    // Thematic break
    if (isThematicBreakLine(ln)) {
      mdBuf.push(ln);
      i += 1;
      continue;
    }

    // Blockquote
    if (/^ {0,3}>/.test(ln)) {
      const qLines = [];
      const qRawLines = [];
      while (i < lines.length && /^ {0,3}>/.test(lines[i])) {
        qRawLines.push(lines[i]);
        qLines.push(lines[i].replace(/^ {0,3}>[ \t]?/, ""));
        i += 1;
      }
      const joined = qLines.join(" ").trim();
      if (hasInlineMath(joined)) {
        flushMd();
        out.push({
          kind: "rich_math",
          blockType: "quote",
          rawText: joined,
        });
      } else {
        mdBuf.push(...qRawLines);
      }
      continue;
    }

    // Unordered / Ordered list item
    const ulM = /^( {0,12})([-*+])[ \t]+(.+)$/.exec(ln);
    const olM = !ulM ? /^( {0,12})(\d+[.)])[ \t]+(.+)$/.exec(ln) : null;
    if (ulM || olM) {
      const indent = (ulM ? ulM[1] : olM[1]).length;
      const prefix = ulM ? "•" : olM[2];
      const itemRawLines = [ln];
      const itemTextLines = [(ulM ? ulM[3] : olM[3]).trim()];
      i += 1;
      while (
        i < lines.length &&
        lines[i].trim() &&
        !isBlockStartLine(lines, i) &&
        /^ {1,}/.test(lines[i])
      ) {
        itemRawLines.push(lines[i]);
        itemTextLines.push(lines[i].trim());
        i += 1;
      }
      const joined = itemTextLines.join(" ").trim();
      if (hasInlineMath(joined)) {
        flushMd();
        out.push({
          kind: "rich_math",
          blockType: ulM ? "ul" : "ol",
          indent,
          prefix,
          rawText: joined,
        });
      } else {
        mdBuf.push(...itemRawLines);
      }
      continue;
    }

    // Regular paragraph (soft-wrapped consecutive lines)
    const pLines = [ln];
    i += 1;
    while (i < lines.length && !isBlockStartLine(lines, i)) {
      pLines.push(lines[i]);
      i += 1;
    }
    const joined = pLines.map((x) => x.trim()).join(" ").trim();
    if (hasInlineMath(joined)) {
      flushMd();
      out.push({
        kind: "rich_math",
        blockType: "p",
        rawText: joined,
      });
    } else {
      mdBuf.push(...pLines);
    }
  }

  flushMd();
  return out;
}

export function renderInlineMathFragments(tex, palette, options = {}) {
  const fontSize = Number(options.fontSize) > 0 ? Number(options.fontSize) : 16;
  const monoFont = String(options.monoFont || "Cascadia Code");
  const mathFont = String(options.mathFont || resolveMathFont(options.platform));
  const parsed = typeof tex === "string" ? parseLatexMath(tex) : tex;
  if (!parsed || !parsed.ok || !parsed.ast) {
    return [
      div()
        .font_family(monoFont)
        .text_size(Math.max(11, fontSize - 1))
        .line_height(1.25)
        .text_color(palette.fg)
        .whitespace_nowrap()
        .flex_shrink_0()
        .child(String(parsed?.tex || tex || "")),
    ];
  }

  const ctx = {
    fontSize,
    displayStyle: false,
    style: options.bold ? "bf" : "math",
    monoFont,
    mathFont,
  };

  // Single non-row node or compact expression: emit as 1 atomic 2D element
  if (parsed.ast.type !== "row" || (parsed.ast.items || []).length <= 4) {
    return [renderAstNode(parsed.ast, palette, ctx)];
  }

  // Split long top-level rows at natural math break points (after rel / binary sign / bin / punct)
  // so long inline equations wrap gracefully across lines inside paragraphs.
  const items = parsed.ast.items;
  const chunks = [];
  let cur = [];
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const prev = i > 0 ? items[i - 1] : null;
    cur.push(item);
    const isBinarySign = item.type === "sign" && !isUnaryContext(prev);
    const isBreakAfter =
      item.type === "rel" ||
      item.type === "bin" ||
      isBinarySign ||
      item.type === "punct";
    if (isBreakAfter && i + 1 < items.length) {
      chunks.push(cur);
      cur = [];
    }
  }
  if (cur.length > 0) chunks.push(cur);

  // Render each chunk while keeping accurate unary/binary context from the original item stream
  const els = [];
  let flatIdx = 0;
  for (const chItems of chunks) {
    const rowEl = h_flex().items_center().flex_shrink_0();
    for (let j = 0; j < chItems.length; j++) {
      const item = chItems[j];
      const prev = flatIdx > 0 ? items[flatIdx - 1] : null;
      const nextItem = flatIdx + 1 < items.length ? items[flatIdx + 1] : null;
      flatIdx += 1;

      if (item.type === "sign") {
        const unary = isUnaryContext(prev);
        const pad = unary ? 0 : fontSize >= 13 ? 3.5 : 2;
        rowEl.child(
          div()
            .font_family(mathFont)
            .text_size(fontSize)
            .line_height(1.18)
            .not_italic()
            .when(Boolean(options.bold), (b) => b.font_bold())
            .text_color(palette.fg)
            .whitespace_nowrap()
            .ml(unary ? (prev ? 1 : 0) : pad)
            .mr(unary ? 1 : pad)
            .child(item.text)
        );
        continue;
      }
      let child = renderAstNode(item, palette, ctx);
      if (
        item.type === "op" &&
        !item.stacked &&
        nextItem &&
        nextItem.type !== "open" &&
        nextItem.type !== "delim" &&
        nextItem.type !== "close" &&
        nextItem.type !== "punct"
      ) {
        child = div().mr(3).child(child);
      }
      if (
        item.type === "script" &&
        !item.stacked &&
        nextItem &&
        (nextItem.type === "var" ||
          nextItem.type === "script" ||
          nextItem.type === "op" ||
          nextItem.type === "greek_lower" ||
          nextItem.type === "greek_upper")
      ) {
        child = div().mr(2).child(child);
      }
      rowEl.child(child);
    }
    els.push(rowEl);
  }
  return els;
}

function tokenizeInlineRichMarkdown(raw, depth = 0) {
  const s = String(raw ?? "");
  const out = [];
  let i = 0;
  const n = s.length;
  let textBuf = "";

  const flushText = () => {
    if (textBuf) {
      out.push({ kind: "text", text: textBuf });
      textBuf = "";
    }
  };

  while (i < n) {
    const ch = s[i];

    // 1. Inline backtick code span
    if (ch === "`") {
      let ticks = 1;
      while (i + ticks < n && s[i + ticks] === "`") ticks += 1;
      const delim = "`".repeat(ticks);
      const close = s.indexOf(delim, i + ticks);
      if (close !== -1) {
        flushText();
        let code = s.slice(i + ticks, close);
        if (code.length >= 2 && code.startsWith(" ") && code.endsWith(" ") && code.trim()) {
          code = code.slice(1, -1);
        }
        out.push({ kind: "code", text: code });
        i = close + ticks;
        continue;
      }
      textBuf += delim;
      i += ticks;
      continue;
    }

    // 2. Backslash escapes & LaTeX \( ... \) / \[ ... \]
    if (ch === "\\" && i + 1 < n) {
      const nextCh = s[i + 1];
      if (nextCh === "(") {
        const close = findClosingLatexDelim(s, i + 2, "\\)");
        if (close !== -1) {
          flushText();
          out.push({ kind: "math", tex: s.slice(i + 2, close).trim() });
          i = close + 2;
          continue;
        }
      }
      if (nextCh === "[") {
        const close = findClosingLatexDelim(s, i + 2, "\\]");
        if (close !== -1) {
          flushText();
          out.push({ kind: "math", tex: s.slice(i + 2, close).trim() });
          i = close + 2;
          continue;
        }
      }
      if ("\\`*_{}[]()#+-.!$|~".includes(nextCh)) {
        textBuf += nextCh;
        i += 2;
        continue;
      }
    }

    // 3. Residual inline $$ ... $$
    if (ch === "$" && i + 1 < n && s[i + 1] === "$") {
      const close = s.indexOf("$$", i + 2);
      if (close !== -1 && s.slice(i + 2, close).trim() && !s.slice(i + 2, close).includes("\n\n")) {
        flushText();
        out.push({ kind: "math", tex: s.slice(i + 2, close).trim() });
        i = close + 2;
        continue;
      }
    }

    // 4. Single-dollar inline math $ ... $
    if (ch === "$") {
      const prevCh = i > 0 ? s[i - 1] : "";
      const nextCh = i + 1 < n ? s[i + 1] : "";
      if (!/[0-9A-Za-z\\$]/.test(prevCh) && nextCh && !/\s/.test(nextCh) && nextCh !== "$") {
        const close = findClosingSingleDollar(s, i + 1);
        if (close !== -1) {
          const inner = s.slice(i + 1, close);
          const afterCh = close + 1 < n ? s[close + 1] : "";
          if (!/[0-9$]/.test(afterCh) && isLikelyDollarMath(inner)) {
            flushText();
            out.push({ kind: "math", tex: inner.trim() });
            i = close + 1;
            continue;
          }
        }
      }
    }

    // 5. Markdown inline link [label](url) (renders http/https clickable; styles file/local links cleanly without leaking raw brackets)
    if (ch === "[" && depth < 4) {
      const closeBracket = s.indexOf("]", i + 1);
      if (closeBracket !== -1 && s[closeBracket + 1] === "(") {
        const closeParen = s.indexOf(")", closeBracket + 2);
        if (closeParen !== -1) {
          const label = s.slice(i + 1, closeBracket);
          const url = s.slice(closeBracket + 2, closeParen).trim();
          if (label && url && !url.includes("\n")) {
            flushText();
            out.push({
              kind: "link",
              label,
              url: LINK_URL_SAFE_RE.test(url) ? url : "",
            });
            i = closeParen + 1;
            continue;
          }
        }
      }
    }

    // 6. Bold **...**
    if (ch === "*" && s[i + 1] === "*" && depth < 4) {
      const close = s.indexOf("**", i + 2);
      if (close !== -1 && close > i + 2 && !/\s/.test(s[i + 2]) && !/\s/.test(s[close - 1])) {
        flushText();
        out.push({
          kind: "bold",
          children: tokenizeInlineRichMarkdown(s.slice(i + 2, close), depth + 1),
        });
        i = close + 2;
        continue;
      }
    }

    // 7. Italic *...*
    if (ch === "*" && s[i + 1] !== "*" && depth < 4) {
      const nextCh = s[i + 1] || "";
      if (nextCh && !/\s/.test(nextCh)) {
        let close = -1;
        for (let j = i + 2; j < n; j++) {
          if (s[j] === "\\") {
            j += 1;
            continue;
          }
          if (s[j] === "*" && s[j + 1] !== "*" && s[j - 1] !== "*" && !/\s/.test(s[j - 1])) {
            close = j;
            break;
          }
        }
        if (close !== -1) {
          flushText();
          out.push({
            kind: "italic",
            children: tokenizeInlineRichMarkdown(s.slice(i + 1, close), depth + 1),
          });
          i = close + 1;
          continue;
        }
      }
    }

    textBuf += ch;
    i += 1;
  }

  flushText();
  return out;
}

function splitWrappableTextPieces(text) {
  const pieces = [];
  const chars = Array.from(String(text || ""));
  let i = 0;
  const n = chars.length;

  while (i < n) {
    const ch = chars[i];
    if (ch === " " || ch === "\t") {
      let j = i + 1;
      while (j < n && (chars[j] === " " || chars[j] === "\t")) j += 1;
      pieces.push(" ");
      i = j;
      continue;
    }
    if (CJK_WIDE_RE.test(ch) || OPENING_PUNCT_RE.test(ch) || CLOSING_PUNCT_RE.test(ch)) {
      pieces.push(ch);
      i += 1;
      continue;
    }
    // Keep contiguous ASCII word / number / identifier unbroken
    let j = i + 1;
    while (
      j < n &&
      chars[j] !== " " &&
      chars[j] !== "\t" &&
      !CJK_WIDE_RE.test(chars[j]) &&
      !OPENING_PUNCT_RE.test(chars[j]) &&
      !CLOSING_PUNCT_RE.test(chars[j])
    ) {
      j += 1;
    }
    pieces.push(chars.slice(i, j).join(""));
    i = j;
  }
  return pieces;
}

export function renderRichMathBlock(block, palette, options = {}) {
  const monoFont = String(options.monoFont || "Cascadia Code");
  const mathFont = String(options.mathFont || resolveMathFont(options.platform));
  const isHeading = block.blockType === "heading";
  const headingSizes = [20, 18, 16, 15, 14.5, 14];
  const fontSize = isHeading
    ? headingSizes[Math.min(Math.max(1, Number(block.level) || 2), 6) - 1]
    : 14;
  // Serif math fonts (Cambria / Times / DejaVu Serif) have smaller optical x-height than CJK sans-serif;
  // scale by ~1.14x (just like KaTeX's 1.21em rule) so inline equations match surrounding Chinese text optically.
  const inlineMathFs = Math.round(fontSize * 1.14 * 10) / 10;
  const textColor = block.blockType === "quote" ? palette.muted : palette.fg;

  const makeTextNode = (str, styleOpts = {}) =>
    div()
      .text_size(fontSize)
      .line_height(1.45)
      .text_color(textColor)
      .when(Boolean(isHeading || styleOpts.bold), (b) => b.font_bold())
      .when(Boolean(styleOpts.italic), (b) => b.italic())
      .when(!styleOpts.italic, (b) => b.not_italic())
      .whitespace_nowrap()
      .flex_shrink_0()
      .child(str);

  const rawItems = []; // { el, text?, isOpenPunct?, isClosePunct?, isSpace? }

  const pushTokens = (tokens, styleOpts = {}) => {
    for (const tok of tokens) {
      if (tok.kind === "bold") {
        pushTokens(tok.children, { ...styleOpts, bold: true });
        continue;
      }
      if (tok.kind === "italic") {
        pushTokens(tok.children, { ...styleOpts, italic: true });
        continue;
      }
      if (tok.kind === "code") {
        rawItems.push({
          el: div()
            .px(4)
            .py(0.5)
            .mx(1)
            .rounded(4)
            .bg(palette.inlineBg)
            .font_family(monoFont)
            .text_size(Math.max(11.5, fontSize - 1.5))
            .line_height(1.3)
            .text_color(palette.fg)
            .whitespace_nowrap()
            .flex_shrink_0()
            .child(tok.text),
        });
        continue;
      }
      if (tok.kind === "link") {
        const url = tok.url;
        const linkEl = div()
          .text_size(fontSize)
          .line_height(1.45)
          .text_color(palette.accent)
          .when(Boolean(isHeading || styleOpts.bold), (b) => b.font_bold())
          .whitespace_nowrap()
          .flex_shrink_0()
          .when(Boolean(url), (b) =>
            b
              .cursor_pointer()
              .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
              .on_click((_e, cx) => {
                try {
                  cx.open_url(url);
                } catch {}
              })
          )
          .child(tok.label);
        rawItems.push({ el: linkEl });
        continue;
      }
      if (tok.kind === "math") {
        const frags = renderInlineMathFragments(tok.tex, palette, {
          fontSize: inlineMathFs,
          monoFont,
          mathFont,
          bold: Boolean(isHeading || styleOpts.bold),
        });
        for (const f of frags) {
          rawItems.push({ el: div().px(1.5).flex_shrink_0().child(f), isMath: true });
        }
        continue;
      }
      if (tok.kind === "text") {
        for (const piece of splitWrappableTextPieces(tok.text)) {
          if (piece === " ") {
            rawItems.push({ el: div().w(4).h(1).flex_shrink_0(), isSpace: true });
          } else if (OPENING_PUNCT_RE.test(piece)) {
            rawItems.push({ el: makeTextNode(piece, styleOpts), isOpenPunct: true });
          } else if (CLOSING_PUNCT_RE.test(piece)) {
            rawItems.push({ el: makeTextNode(piece, styleOpts), isClosePunct: true });
          } else {
            rawItems.push({ el: makeTextNode(piece, styleOpts) });
          }
        }
      }
    }
  };

  pushTokens(tokenizeInlineRichMarkdown(block.rawText));

  // Glue opening punctuation to next item, closing punctuation to previous item,
  // and trailing spaces onto the preceding item so wrapped lines never start with stray spaces or punctuation.
  const flowChildren = [];
  for (let i = 0; i < rawItems.length; i++) {
    const cur = rawItems[i];
    if (cur.isSpace) {
      if (flowChildren.length > 0) {
        const prevEl = flowChildren.pop();
        flowChildren.push(div().mr(3.5).flex_shrink_0().child(prevEl));
      }
      continue;
    }
    if (cur.isOpenPunct && i + 1 < rawItems.length && !rawItems[i + 1].isSpace) {
      const group = h_flex().items_center().flex_shrink_0().child(cur.el);
      while (i + 1 < rawItems.length && rawItems[i + 1].isOpenPunct) {
        i += 1;
        group.child(rawItems[i].el);
      }
      if (i + 1 < rawItems.length && !rawItems[i + 1].isSpace) {
        i += 1;
        group.child(rawItems[i].el);
      }
      while (i + 1 < rawItems.length && rawItems[i + 1].isClosePunct) {
        i += 1;
        group.child(rawItems[i].el);
      }
      flowChildren.push(group);
      continue;
    }
    if (cur.isClosePunct && flowChildren.length > 0 && !rawItems[i - 1]?.isSpace) {
      const prevEl = flowChildren.pop();
      const group = h_flex().items_center().flex_shrink_0().child(prevEl).child(cur.el);
      while (i + 1 < rawItems.length && rawItems[i + 1].isClosePunct) {
        i += 1;
        group.child(rawItems[i].el);
      }
      flowChildren.push(group);
      continue;
    }
    flowChildren.push(cur.el);
  }

  const flow = h_flex()
    .w_full()
    .flex_wrap()
    .items_center()
    .gap_y(3)
    .children(flowChildren);

  if (block.blockType === "heading") {
    return div().w_full().px(2).pt(4).pb(2).child(flow);
  }
  if (block.blockType === "quote") {
    return div()
      .w_full()
      .pl(12)
      .pr(4)
      .py(2)
      .border_l(3)
      .border_color(palette.border)
      .child(flow);
  }
  if (block.blockType === "ul" || block.blockType === "ol") {
    const padLeft = 8 + Math.min(3, Math.floor((Number(block.indent) || 0) / 2)) * 14;
    return h_flex()
      .w_full()
      .items_start()
      .pl(padLeft)
      .pr(2)
      .gap(6)
      .child(
        div()
          .text_size(fontSize)
          .line_height(1.45)
          .text_color(palette.muted)
          .whitespace_nowrap()
          .flex_shrink_0()
          .child(block.prefix || "•")
      )
      .child(div().flex_1().min_w(0).child(flow));
  }
  return div().w_full().px(2).child(flow);
}
