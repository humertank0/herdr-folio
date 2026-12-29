# Folio

Folio is an Obsidian-style Markdown and code-block reader for the Herdr desktop app. Terminal coding agents pad and hard-wrap long commands inside TUI boxes, breaking multi-line `bash` and `PowerShell` snippets when copied from the screen. Folio opens beside or above any local, WSL, or remote SSH agent session, renders its raw lossless Markdown replies with clean theme-aware typography, and gives every code block a one-click **Copy** button (plus a **Copy 1-line** button for backslash/backtick continuations) as well as a one-click **Copy MD** button for the full reply.

![Folio](preview.png)

## What you see

- **Overlay or split pane:** Opens as an 880px × 84%-height centered dialog over the window, or docks right beside the active terminal as a live split pane.
- **Top bar (42px, `chrome` background with 1px `border` bottom line, 3 compact zones):**
  - Left: **Folio** title (13px semibold) and one unified source/session badge showing the active machine, detected agent, and short session ID (for example `This computer · AGY` or `wsl · CODEX · #01a283 ▾`, clickable to toggle the Session Picker when multiple sessions or user pinning apply).
  - Center: two view filter pills (25px tall, 6px radius, `selected` when active): **Full** (`全文`) and **Code (N)** (`仅代码 (N)`).
  - Right: chronological turn stepper (`◀`, `10/10 · HH:MM` clickable to jump back to latest when viewing older turns, `▶` with dimmed boundary states), **Copy MD** (`复制全文`), compact refresh (`↻`), and—when shown as an overlay—**◫ Split** and **✕**.
- **Reading body (`canvas` background, 18px horizontal / 14px vertical padding, 12px gap, vertical scrollbar):**
  - Prose paragraphs, headings, lists, blockquotes, and tables render continuously as selectable theme-aware Markdown blocks (`raw_html(false)`, `text_color(t.foreground)`), never fragmented on blank lines. Paragraphs, lists, headings, and blockquotes containing inline LaTeX math (`\( ... \)` or guarded `$ ... $`) render with native 2D GPUI inline math widgets (true superscripts/subscripts with zero underscores, breakable long equations, CJK punctuation adhesion) using OS-native academic serif math fonts (`Cambria` / `Times New Roman` / `DejaVu Serif`, preserving clean UI font for CJK `\text{...}`), while standalone display equations (`\[ ... \]` and `$$ ... $$`) render as centered native 2D GPUI cards (stacked operator limits, fractions, roots, matrices, `\begin{aligned}`, `\begin{cases}`, `\tag{...}`) with one-click **TeX / Preview** and **Copy TeX** actions.
  - Each fenced code block (including CommonMark variable-length fences and list-indented fences with leading fence indentation stripped) renders inside a rounded 8px card (`background` fill, 1px `border`, turning `done` green on copy) with a 32px `surface` header strip (`#1`..`#N` accent shortcut badge, uppercase language name, line count on the left, and **Copy** / **Copy 1-line** on the right) and a **pure plain-text monospace code body** (`overflow_x_scrollbar()` + `whitespace_nowrap()`), guaranteeing 100% WYSIWYG parity between what is displayed and what **Copy** writes to the clipboard. For `mermaid` / `mmd` blocks (`flowchart`/`graph`, `sequenceDiagram`, `stateDiagram`), the card renders an offline native GPU vector diagram (`PathBuilder` curves + theme-aware nodes + 2D drag-to-pan) with a header **Preview / Code** toggle and an **↗ Expand** button that opens a zoomable `92%×88%` 2D canvas dialog or draggable independent floating window (`📌 Float window`), automatically falling back to source view for unsupported Mermaid types.
  - When focused on a non-agent terminal or an unmatched folder, the error card offers an on-demand **Read & clean terminal screen** button (automatically exiting back to session mode when switching to a supported agent pane).
- **Footer bar (26px, `chrome` background, 11px `dim` text):** Keyboard shortcut hint on the left; total code-block count, clickable version badge (`v0.3.3`, triggers an anonymous read-only update check on click), and clickable **中文 / EN** language toggle on the right.

## How it behaves

- **Strict session-ID & workspace-bound multi-agent sync:** Follows the focused terminal in overlay mode, and anchors to the tab's active coding agent when docked in a split pane so clicking a sibling `bash`/`PowerShell` shell pane to run commands never clears Folio (while automatically unlocking if no supported coding agent remains in that tab). Maps the terminal's reported program through a strict allowlist (`agy`, `claude`, `codex`, `pi`, `omp`), monitors `hc get --json` for foreground process PID/CLI changes, recovers POSIX/WSL foreground process groups via a single `/proc` + `ps -ww` probe when `hc get` omits `foreground`, enforces exact workspace `cwd` + per-session `realpath` subdirectory boundaries, and binds strictly by verified session ID (via CLI `--resume`/`--restore` flag—supporting cross-directory explicit resume consistently across both `argv` and PID/FD checks—`~/.claude/sessions/<pid>.json`, Linux `/proc/<pid>/fd`, or an interactive **Session Picker** whenever OS PID proof is unavailable—never auto-guessing by timestamp, even for a single candidate). Switching terminals or restarting an agent clears previous replies immediately.
- **Boundary-safe multi-encoding transcript reading:** Both `PY_EXTRACTOR` and `NODE_EXTRACTOR` trim partial multi-byte UTF-8 boundaries on `head_lines` / `tail_lines` slices before strict UTF-8 decoding, detect UTF-16LE/BE BOM (including aligning `tail_lines` offsets on >1.5 MB UTF-16 files) and BOM-less NUL patterns, and fall back to GB18030 only when strict UTF-8 fails.
- **Reactive live updates:** Updates reactively when Herdr's `focused()`, `panes()`, or `agents()` signals change (such as switching panes or an agent finishing a turn), preserving your position if you are reading an older turn when a new turn arrives.
- **One-click & one-key copying:**
  - Clicking **Copy** (or pressing number keys `1`–`9`) copies the exact unwrapped code block without trailing whitespace, highlights the card border and button in `done` green (`✓ Copied`), and resets after 1.5 seconds.
  - Multi-line shell commands ending with `\` or PowerShell `` ` `` continuations show **Copy 1-line**, which joins continued lines into a single runnable command.
  - Clicking **Copy MD** copies the full raw unwrapped Markdown of the current reply.
- **Modes & keys:**
  - **Code (N)** hides prose and lists only the fenced code cards of the selected reply.
  - **On-demand Terminal screen fallback** reads the last 90 lines of the active terminal screen and strips TUI box-drawing borders (`│`, `┃`, `▎`).
  - `[` and `]` step through older and newer replies; `r` refreshes; **中文 / EN** in the footer toggles Chinese and English labels and remembers the choice.

## Built from

- `mods/folio/mod.json`: `"place": "none"`, `"focusable": true`, `"overlay": { "kind": "dialog", "width": 880, "height": 0.84 }`, and two command-palette entries (`mod.open` and `pane.split`).
- `mods/folio/main.js`, `mods/folio/mermaid.js` & `mods/folio/math.js`:
  - Uses `View`, `div`, `PathBuilder` from `gpui-kit` and `h_flex`, `v_flex`, `TextView.markdown`, `ScrollHandle`, `set_theme` from `gpui-base` (synchronizing `gpui-base` semantic tokens with Herdr's `theme()`, enforcing WCAG-readable contrast across light/dark/hybrid/translucent layouts, and retaining per-session scroll & turn reading positions across Space/tab switches).
  - Uses `agents`, `checking`, `closeOverlay`, `exec`, `focused`, `hc`, `machines`, `openOverlay`, `panes`, `props`, `run`, `settings`, `spaces`, `terminals`, `theme`, `window` from `herdr`.
  - Reads local and remote (`{ on: machine }`) agent JSONL transcripts (`~/.gemini/antigravity-cli/conversation_summaries.db` + `brain/*/.system_generated/logs/transcript_full.jsonl`, `~/.codex/sessions/**/*.jsonl`, `~/.claude/projects/*/*.jsonl`, `~/.pi/agent/sessions/**/*.jsonl`, `~/.omp/agent/sessions/**/*.jsonl`) via `exec` (`node` / `python3` / `python` fallback chain, always passing `--` to terminate runtime flag parsing).
  - Reads terminal fallback text via `hc(["read", "--lines", "90", terminal])` and writes copied text via `cx.write_to_clipboard(text)`.
- `keys.json`: binds `"alt-\`": "mod.open:folio"` and `"ctrl-shift-y": "mod.open:folio"` under `"global"`.

## Watch out

- GPUI rejects CSS `"transparent"` and malformed hex lengths (such as 10-digit hex from appending `"28"` onto an `#rrggbbaa` theme color) in `.bg()`: omit background on inactive pills with `.when(active, el => el.bg(t.selected))` and normalize `#rgb` / `#rrggbbaa` through `withAlpha()` before tinting. Never hardcode `.text_color("#ffffff")`—always use `t.foreground` so both light and dark themes remain legible.
- Guard `init()` with `if (checking()) return;` before `this.refresh()`, implement `async close()` with a monotonic `reqSeq` counter to drop stale out-of-order `exec` replies, and skip `exec` when `machines()` reports a remote host as `"unavailable"`.
- Agent session JSONL files can grow to hundreds of megabytes: both `NODE_EXTRACTOR` and `PY_EXTRACTOR` seek to the last 1.5 MB (`tail_lines`), skip individual lines above 512 KB, and cap rendered turn length (`80,000` chars) and segment count (`120`) so GPUI never freezes or runs out of memory.
- Never pass raw terminal-reported `app` strings (`OSC 7501` values can start with `-`) directly to `node -e` or `python3 -c`: always map through `normalizeAgentKind()` to a fixed allowlist (`agy | claude | codex | pi | omp`) AND pass `--` before positional arguments so neither Node nor Python can interpret arguments as CLI flags.
- Enforce exact workspace `cwd` + component-by-component symlink and Windows NTFS junction (`FILE_ATTRIBUTE_REPARSE_POINT`) checks inside both `NODE_EXTRACTOR` and `PY_EXTRACTOR`, prioritize exact session-ID matches while rejecting multi-match/multi-FD conflicts, key user pins to the OS kernel process-instance creation timestamp so recycled PIDs never reuse old pins, flag 80,000-char truncation across both plain-text and fenced-Markdown inputs, cap rendered GPUI code lines at `400` lines/card and `800` lines/page total, and lock ACLs onto empty temp files before writing `keys.json`.
- Remote machines in Herdr can be Linux, macOS, WSL, or Windows: try `python3`, then `node`, then `python` so transcript extraction works regardless of which runtime is installed on that host.
- Notice: Folio runs `node`, `python3`, or POSIX `sh` via `exec` (locally or on the focused space's remote machine) solely to inspect the foreground process group and read local agent session JSONL transcripts, making zero background network requests. Only when the user manually clicks the footer version badge does Folio perform an anonymous read-only tag check against `https://github.com/humertank0/herdr-folio`.

## Done when

- `herdr-app check ~/.config/herdr-app/mods/folio` passes (and `herdr-app status` shows `"errors": []`).
- Pressing ``Alt+` `` or `Ctrl+Shift+Y` opens the Folio dialog over any local or remote space and pressing it again (or `Esc`) closes it.
- Replies containing fenced `bash` or `powershell` blocks render each block in its own headered card with a working **Copy** button (and **Copy 1-line** on backslash-continued commands) that copies clean, unwrapped text to the clipboard, and **Copy MD** copies the full raw reply.
- Clicking **◫ Split** closes the dialog and docks Folio as a live right-hand split pane beside the terminal.
