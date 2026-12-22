# herdr-folio

English · [简体中文](README.zh-CN.md)

**Obsidian-style Markdown & one-click code-block reader for the [Herdr](https://herdr.dev) desktop app.**

### Popup Overlay (``Alt + ` `` / `Ctrl + Shift + Y`)
![Folio popup over Herdr](preview.png)

### Side-by-Side Split Pane (`◫ Split Right`)
![Folio docked beside terminal in Herdr](preview-split.png)

## Why

Terminal coding agents (`agy`, `claude`, `codex`, `pi`, `omp`) draw code blocks inside indented TUI boxes and hard-wrap long lines at the terminal edge. Drag-selecting a multi-line `bash` or `PowerShell` command copies fake line breaks and leading box spaces that break your command when pasted.

**Folio** sits inside Herdr as a zero-daemon, single-file pure-JS native mod (zero dependencies, zero open ports, works on **Windows, macOS, Linux, WSL2, and remote SSH machines**):

- **Lossless raw Markdown**: Reads the last 10 raw unwrapped assistant replies directly from **Antigravity CLI (`agy`)**, **Claude Code**, **Codex**, **Pi**, and **oh-my-pi**—locally or across remote SSH / WSL spaces.
- **Full Markdown reader**: The popup opens the complete assistant reply as one selectable Obsidian-style document with headings, lists, quotes, links, emphasis, tables, and fenced code.
- **One-click code copy**: Fenced code blocks keep their language label and get a `Copy` button while remaining inside the Markdown document.
- **Popup or Dual-Pane WebUI feel**: Press ``Alt + ` `` (or `Ctrl + Shift + Y`) for an instant overlay, or click **`◫ Split Right`** to dock Folio beside your terminal like an Obsidian split pane.
- **Universal fallbacks**: Includes **Clipboard** mode (splits `/copy` Markdown into individual copyable code cards) and **Terminal** mode (strips TUI borders `│`/`┃` from any terminal screen).
- **Bilingual UI**: Built-in **EN / 中文** one-click switch.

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
pwsh -NoProfile -ExecutionPolicy Bypass -File .\herdr-folio\install.ps1
```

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
pwsh -NoProfile -ExecutionPolicy Bypass -File .\install.ps1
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

Folio reads session transcripts locally (or over your own Herdr SSH / WSL connection for remote spaces) in read-only mode. It makes no external requests and never uploads conversation data, code snippets, or telemetry to any third party.

## Uninstall

Delete `~/.config/herdr-app/mods/folio` and remove the `"mod.open:folio"` lines from `~/.config/herdr-app/keys.json`.

## License

[MIT](LICENSE)
