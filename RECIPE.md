# Folio

Folio is an Obsidian-style Markdown and code-block reader for the Herdr desktop app. Terminal coding agents pad and hard-wrap long commands inside TUI boxes, breaking multi-line `bash` and `PowerShell` snippets when copied from the screen. Folio opens beside or above any local, WSL, or remote SSH agent session, renders its raw lossless Markdown replies with clean typography, and gives every code block a one-click **Copy** button (plus a **Copy 1-line** button for backslash/backtick continuations).

![Folio](preview.png)

## What you see

- **Overlay or split pane:** Opens as an 880px × 84%-height centered dialog over the window, or docks right beside the active terminal as a live split pane.
- **Top bar (42px, `chrome` background with 1px `border` bottom line):**
  - Left: **Folio** title (13px semibold) and a rounded `hover` source badge showing the active machine and detected agent (for example `This computer · AGY` or `wsl · CODEX`).
  - Center: four mode pills (25px tall, 6px radius, `selected` when active): **Full View**, **Code Only (N)**, **Clipboard**, and **Terminal**.
  - Right: turn navigation pills (`◀ Prev`, `1/10`, `Next ▶`), **Refresh**, language switch (**中文** / **EN**), and—when shown as an overlay—**◫ Split Right** and **✕**.
- **Reading body (`canvas` background, 18px horizontal / 14px vertical padding, 12px gap, vertical scrollbar):**
  - Prose paragraphs, headings, lists, and tables render as selectable Markdown blocks (`raw_html(false)`).
  - Each fenced code block renders inside a rounded 8px card (`background` fill, 1px `border`, turning `done` green on copy) with a 32px `surface` header strip (`#1`..`#N` accent shortcut badge, uppercase language name, line count on the left, and **Copy** / **Copy 1-line** on the right) and a **pure plain-text monospace code body** (`overflow_x_scrollbar()` + `whitespace_nowrap()`), guaranteeing 100% WYSIWYG parity between what is displayed and what **Copy** writes to the clipboard (immune to nested Markdown fences of any backtick length).
- **Footer bar (26px, `chrome` background, 11px `dim` text):** Keyboard shortcut hint on the left and total code-block count on the right.

## How it behaves

- **Strict session-ID & workspace-bound multi-agent sync:** Follows the focused terminal (or sibling agent pane when docked in a split tab), whether on the local computer or a remote SSH / WSL machine. Maps the terminal's reported program through a strict allowlist (`agy`, `claude`, `codex`, `pi`, `omp`), monitors `hc get --json` for foreground process PID/CLI changes, enforces exact workspace `cwd` + per-session `realpath` subdirectory boundaries, and binds strictly by verified session ID (via CLI `--resume`/`--restore` flag, `~/.claude/sessions/<pid>.json`, Linux `/proc/<pid>/fd`, or an interactive **Session Picker** whenever OS PID proof is unavailable—never auto-guessing by timestamp, even for a single candidate). Switching terminals or restarting an agent clears previous replies immediately.
- **Reactive live updates:** Updates reactively when Herdr's `focused()`, `panes()`, or `agents()` signals change (such as switching panes or an agent finishing a turn), without background polling timers.
- **One-click & one-key copying:**
  - Clicking **Copy** (or pressing number keys `1`–`9`) copies the exact unwrapped code block without trailing whitespace, highlights the card border and button in `done` green (`✓ Copied`), and resets after 1.8 seconds.
  - Multi-line shell commands ending with `\` or PowerShell `` ` `` continuations show **Copy 1-line**, which joins continued lines into a single runnable command.
- **Modes & keys:**
  - **Code Only (N)** hides prose and lists only the fenced code cards of the selected reply.
  - **Clipboard** parses any Markdown currently in the system clipboard (such as `/copy` output) into copyable code cards.
  - **Terminal** reads the last 90 lines of the active terminal screen and strips TUI box-drawing borders (`│`, `┃`, `▎`).
  - `[` and `]` step through older and newer replies; `r` refreshes; **中文 / EN** toggles Chinese and English labels and remembers the choice.

## Built from

- `mods/folio/mod.json`: `"place": "none"`, `"focusable": true`, `"overlay": { "kind": "dialog", "width": 880, "height": 0.84 }`, and two command-palette entries (`mod.open` and `pane.split`).
- `mods/folio/main.js`:
  - Uses `View`, `div` from `gpui-kit` and `h_flex`, `v_flex`, `TextView.markdown` from `gpui-base`.
  - Uses `checking`, `closeOverlay`, `exec`, `focused`, `hc`, `machines`, `panes`, `props`, `run`, `settings`, `spaces`, `theme`, `window` from `herdr`.
  - Reads local and remote (`{ on: machine }`) agent JSONL transcripts (`~/.gemini/antigravity-cli/conversation_summaries.db` + `brain/*/.system_generated/logs/transcript_full.jsonl`, `~/.codex/sessions/**/*.jsonl`, `~/.claude/projects/*/*.jsonl`, `~/.pi/agent/sessions/**/*.jsonl`, `~/.omp/agent/sessions/**/*.jsonl`) via `exec` (`node` / `python3` / `python` fallback chain, always passing `--` to terminate runtime flag parsing).
  - Reads terminal fallback text via `hc(["read", "--lines", "90", terminal])`, clipboard via `cx.read_from_clipboard()`, and writes copied code via `cx.write_to_clipboard(text)`.
- `keys.json`: binds `"alt-\`": "mod.open:folio"` and `"ctrl-shift-y": "mod.open:folio"` under `"global"`.

## Watch out

- GPUI rejects CSS `"transparent"` and malformed hex lengths (such as 10-digit hex from appending `"28"` onto an `#rrggbbaa` theme color) in `.bg()`: omit background on inactive pills with `.when(active, el => el.bg(t.selected))` and normalize `#rgb` / `#rrggbbaa` through `withAlpha()` before tinting.
- Guard `init()` with `if (checking()) return;` before `this.refresh()`, implement `async close()` with a monotonic `reqSeq` counter to drop stale out-of-order `exec` replies, and skip `exec` when `machines()` reports a remote host as `"unavailable"`.
- Agent session JSONL files can grow to hundreds of megabytes: both `NODE_EXTRACTOR` and `PY_EXTRACTOR` seek to the last 1.5 MB (`tail_lines`), skip individual lines above 512 KB, and cap rendered turn length (`80,000` chars) and segment count (`60`) so GPUI never freezes or runs out of memory.
- Never pass raw terminal-reported `app` strings (`OSC 7501` values can start with `-`) directly to `node -e` or `python3 -c`: always map through `normalizeAgentKind()` to a fixed allowlist (`agy | claude | codex | pi | omp`) AND pass `--` before positional arguments so neither Node nor Python can interpret arguments as CLI flags.
- Enforce exact workspace `cwd` + component-by-component symlink and Windows NTFS junction (`FILE_ATTRIBUTE_REPARSE_POINT`) checks inside both `NODE_EXTRACTOR` and `PY_EXTRACTOR`, prioritize exact session-ID matches while rejecting multi-match/multi-FD conflicts, key user pins to the OS kernel process-instance creation timestamp so recycled PIDs never reuse old pins, flag 80,000-char truncation across both plain-text and fenced-Markdown inputs, cap rendered GPUI code lines at `400` lines/card and `800` lines/page total, and lock ACLs onto empty temp files before writing `keys.json`.
- Remote machines in Herdr can be Linux, macOS, WSL, or Windows: try `python3`, then `node`, then `python` so transcript extraction works regardless of which runtime is installed on that host.
- Notice: Folio runs `node` or `python3` via `exec` (locally or on the focused space's remote machine) solely to read local agent session JSONL transcripts, and makes zero network requests.

## Done when

- `herdr-app check ~/.config/herdr-app/mods/folio` passes (and `herdr-app status` shows `"errors": []`).
- Pressing ``Alt+` `` or `Ctrl+Shift+Y` opens the Folio dialog over any local or remote space and pressing it again (or `Esc`) closes it.
- Replies containing fenced `bash` or `powershell` blocks render each block in its own headered card with a working **Copy** button (and **Copy 1-line** on backslash-continued commands) that copies clean, unwrapped text to the clipboard.
- Clicking **◫ Split Right** closes the dialog and docks Folio as a live right-hand split pane beside the terminal.
