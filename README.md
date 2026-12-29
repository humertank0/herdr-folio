# herdr-folio

[![Latest Version](https://img.shields.io/github/v/tag/humertank0/herdr-folio?sort=semver&label=version&color=2f81f7)](https://github.com/humertank0/herdr-folio/releases)
[![License: MIT](https://img.shields.io/badge/license-MIT-3fb950)](LICENSE)

English · [简体中文](README.zh-CN.md)

**Obsidian-style Markdown & one-click code-block reader for the [Herdr](https://herdr.dev) desktop app.**

### Popup Overlay (``Alt + ` `` / `Ctrl + Shift + Y`)
![Folio popup over Herdr](preview.png)

### Side-by-Side Split Pane (`◫ Split Right`)
![Folio docked beside terminal in Herdr](preview-split.png)

### Native Offline Mermaid Preview (`Preview / Code` + `↗ Expand` 2D Canvas)
![Folio native GPUI Mermaid flowchart and sequence diagram preview](preview-mermaid.png)

## Why

Terminal coding agents (`agy`, `claude`, `codex`, `pi`, `omp`) draw code blocks inside indented TUI boxes and hard-wrap long lines at the terminal edge. Drag-selecting a multi-line `bash` or `PowerShell` command copies fake line breaks and leading box spaces that break your command when pasted.

**Folio** sits inside Herdr as a zero-daemon, pure-JS native mod (zero dependencies, zero open ports, works on **Windows, macOS, Linux, WSL2, and remote SSH machines**):

- **Lossless raw Markdown**: Reads the last 10 raw unwrapped assistant replies directly from **Antigravity CLI (`agy`)**, **Claude Code**, **Codex**, **Pi**, and **oh-my-pi**—locally or across remote SSH / WSL spaces.
- **Full Markdown reader & WYSIWYG code cards**: Renders headings, lists, quotes, links, emphasis, and tables continuously in full theme-adaptive Markdown (automatically syncing `gpui-base` across Light `Paper`, Dark `Graphite` / `Ink` / `Moss`, `Herdr 98`, `Terminals`, and custom translucent themes with WCAG contrast guards), with inline unwrapped monospace code cards featuring `#1`–`#N` badges (`1`–`9` hotkeys), language & line count, **`Copy`**, and automatic **`Copy 1-line`** for `\` / `` ` `` shell continuations.
- **Native offline LaTeX math & Mermaid preview**: Renders both display equations (`\[ ... \]` and `$$ ... $$`) and inline math (`\( ... \)` and guarded `$ ... $`) via native 2D GPUI typography with OS-native academic serif math fonts (`Cambria` on Windows, `Times New Roman` on macOS, `DejaVu Serif` on Linux, while keeping CJK `\text{...}` in the clean UI font)—supporting stacked limits (`\max_{m=1,\ldots,M}`, `\sum`), fractions, roots, true 2D superscripts/subscripts (zero raw `_` underscores), `\tilde`/`\hat`/`\bar` accents, `\mathbb{R}`, matrices, `\begin{aligned}`, `\begin{cases}`, one-click **`TeX / Preview`** toggle, and **`Copy TeX`** while protecting code spans and currency. Also renders `flowchart` / `graph`, `sequenceDiagram`, and `stateDiagram` Mermaid blocks natively on the GPU (`Preview` / `Code` toggle, 2D drag-to-pan, **`↗ Expand`** `92%×88%` lightbox dialog or draggable **`📌 Float window`**)—all zero WebView, zero external network leaks.
- **Streamlined top bar, reading-position memory & gentle live CLI status**: Filter to **`Code (N)`** to focus only on code blocks, step chronologically through turns in a clear grouped capsule (`◀ 10/10 · HH:MM ▶`), copy the entire raw reply with **`Copy MD`**, or dock beside your terminal with **`◫ Split`** (``Alt + ` `` / `Ctrl + Shift + Y` toggles the popup). Docked split panes lock onto their own tab and preserve your exact scroll position and selected turn when switching across Spaces or tabs; while your CLI agent is generating a new reply, a subtle **`Generating…`** pill appears in the top bar without interrupting mid-page reading (gently flagging **`New ↑`** inside the turn capsule if a new reply lands while you are scrolled halfway down).
- **On-demand terminal screen fallback, version check & bilingual UI**: When focused on a non-agent terminal, click **Read & clean terminal screen** to strip TUI borders (`│`/`┃`); click the footer version badge (`v0.3.3`) anytime for an anonymous read-only update check, or switch **EN / 中文** beside it.

---

## Install

### Option 1: Let your agent install it (Herdr way)

Paste this into any coding agent:

```text
Read ~/.config/herdr-app/AGENTS.md, then add this mod: https://github.com/humertank0/herdr-folio
```

### Option 2: One-line script

**Windows (PowerShell):**

```powershell
git clone https://github.com/humertank0/herdr-folio.git
powershell -NoProfile -ExecutionPolicy Bypass -File .\herdr-folio\install.ps1
```

> Using `powershell -NoProfile -ExecutionPolicy Bypass -File ...` works out-of-the-box on Windows 10/11 without changing `ExecutionPolicy` or running `Unblock-File` (`pwsh` works identically if PowerShell 7 is installed).

**macOS / Linux:**

```bash
git clone https://github.com/humertank0/herdr-folio.git
sh ./herdr-folio/install.sh
```

Changes hot-reload inside Herdr within a second—no restart required.

### Update

From the cloned repository, pull the latest commit and run the installer again.

```powershell
git pull --ff-only
powershell -NoProfile -ExecutionPolicy Bypass -File .\install.ps1
```

On macOS, Linux, or WSL, run `git pull --ff-only` followed by `sh ./install.sh`.

---

## Shortcuts & Customizing Keybindings

| Default Key | Where | Action |
|---|---|---|
| ``Alt + ` `` or `Ctrl + Shift + Y` | Global | Open / close Folio overlay |
| `1` – `9` | Inside Folio | Copy code block `#1` – `#9` |
| `[` / `]` | Inside Folio | Previous / Next assistant reply |
| `r` | Inside Folio | Refresh |
| `Esc` | Overlay | Close overlay |

You can also open **`Ctrl + Shift + P`** (Command Palette) and search **`Folio`** to open the popup or split right.

### How to Change the Shortcut

Edit `~/.config/herdr-app/keys.json` (`C:\Users\<you>\.config\herdr-app\keys.json` on Windows) under `"global"`. **Herdr reloads `keys.json` live within 1 second—no restart needed.**

Pick whichever binding feels most natural on your keyboard (note: `keys.json` is strict JSON, so **remove the `//` comments** and keep only the line(s) you want):

```jsonc
{
  "global": {
    // --- Default bindings ---
    "alt-`": "mod.open:folio",
    "ctrl-shift-y": "mod.open:folio"

    // --- Popular ergonomic replacements (uncomment one & remove // comments) ---
    // "ctrl-shift-r": "mod.open:folio",   // R for Reader (free in default Herdr)
    // "f9": "mod.open:folio",             // Single-key toggle, zero modifier conflicts
    // "alt-r": "mod.open:folio",          // Fast left-hand 2-key combo
    // "alt-;": "mod.open:folio",          // Fast right-hand home-row combo
    // "ctrl-shift-m": "mod.open:folio",   // M for Markdown (avoid if Discord global mute uses it)
    // "cmd-shift-r": "mod.open:folio",    // Recommended on macOS (⌘⇧R)
    // "cmd-shift-y": "mod.open:folio",    // Recommended on macOS (⌘⇧Y)

    // --- Optional: Bind a key to dock Folio directly as a right split pane ---
    // "ctrl-shift-u": { "command": "pane.split", "args": { "direction": "right", "mod": "folio" } }
  }
}
```

> **Tip (Windows & International keyboards):** Avoid `ctrl-alt-<letter>` shortcuts on Windows—Windows treats `Ctrl+Alt` as `AltGr` on many layouts, and desktop apps (chat/screen-capture/translation tools) frequently hijack `Ctrl+Alt+C`. Use `ctrl-shift-*`, `alt-*`, or function keys (`f9`/`f10`) instead.

## Data Privacy

Folio reads session transcripts locally (or over your own Herdr SSH / WSL connection for remote spaces) in read-only mode. It makes zero background network requests and never uploads conversation data, code snippets, or telemetry to any third party. Only when you manually click the version badge (`v0.3.3`) in the footer does it perform an anonymous read-only tag check against `https://github.com/humertank0/herdr-folio`.

## Uninstall

Delete `~/.config/herdr-app/mods/folio` and remove the `"mod.open:folio"` lines from `~/.config/herdr-app/keys.json`.

## License

[MIT](LICENSE)
