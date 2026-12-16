# herdr-folio

English · [简体中文](README.zh-CN.md)

**Obsidian-style Markdown & one-click code-block reader for the [Herdr](https://herdr.dev) desktop app.**

### Popup Overlay (``Alt + ` `` / `Ctrl + Shift + Y`)
![Folio popup over Herdr](preview.png)

### Side-by-Side Split Pane (`◫ Split Right`)
![Folio docked beside terminal in Herdr](preview-split.png)

## Why

Terminal coding agents (`agy`, `claude`, `codex`, `pi`, `omp`) draw code blocks inside indented TUI boxes and hard-wrap long lines at the terminal edge. Drag-selecting a multi-line `bash` or `PowerShell` command copies fake line breaks and leading box spaces that break your command when pasted.

**Folio** sits inside Herdr as a zero-daemon, pure-JS native mod (<25 KB, zero open ports, works on **Windows, macOS, Linux, WSL2, and remote SSH machines**):

- **Lossless raw Markdown**: Reads the last 10 raw unwrapped assistant replies directly from **Antigravity CLI (`agy`)**, **Claude Code**, **Codex**, **Pi**, and **oh-my-pi**—locally or across remote SSH / WSL spaces.
- **Obsidian code cards**: Every fenced code block gets its own header bar with language badge, line count, **`Copy`** button (`1`–`9` hotkeys supported), and an automatic **`Copy 1-line`** button for `\` or `` ` `` multi-line shell continuations.
- **Popup or Dual-Pane WebUI feel**: Press ``Alt + ` `` (or `Ctrl + Shift + Y`) for an instant overlay, or click **`◫ Split Right`** to dock Folio beside your terminal like an Obsidian split pane.
- **Universal fallbacks**: Includes **Clipboard** mode (splits `/copy` Markdown into individual copyable code cards) and **Terminal** mode (strips TUI borders `│`/`┃` from any terminal screen).
- **Bilingual UI**: Built-in **EN / 中文** one-click switch.

---

## Install

### Option 1: Let your agent install it (Herdr way)

Paste this into any coding agent:

```text
Read ~/.config/herdr-app/AGENTS.md, then add this mod: https://github.com/humertank/herdr-folio
```

### Option 2: One-line script

**Windows (PowerShell):**

```powershell
git clone https://github.com/humertank/herdr-folio.git
pwsh -NoProfile -ExecutionPolicy Bypass -File .\herdr-folio\install.ps1
```

**macOS / Linux:**

```bash
git clone https://github.com/humertank/herdr-folio.git
sh ./herdr-folio/install.sh
```

Changes hot-reload inside Herdr within a second—no restart required.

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

## Privacy & Security

- **Zero network requests**: Folio never connects to the internet or collects telemetry.
- **Hardened CLI & strict session-ID isolation**: Terminal-reported app names are mapped against a strict allowlist (`agy`, `claude`, `codex`, `pi`, `omp`) and passed after `--` to `node` / `python3`. Every path segment under each agent's root is checked against symlinks and Windows NTFS junctions/reparse points (`FILE_ATTRIBUTE_REPARSE_POINT` + canonical `realpath` equality). Candidate matching prioritizes exact session IDs and rejects multi-match/multi-FD conflicts, and user-confirmed bindings are locked to the kernel process-instance start time (`CreationTime` / `boot_id:starttime`) so recycled PIDs never inherit stale bindings.
- **Bounded WYSIWYG plain-text code cards**: Code blocks render in a pure plain-text monospace view (strictly capped at 80,000 chars, 400 lines/card, and 800 total preview lines/page, with explicit truncation banners on both plain-text and fenced-Markdown pastes), guaranteeing the primary `Copy` button always matches the exact displayed text.
- **Safe ACL-first atomic installers**: `install.ps1` and `install.sh` check a `.herdr-folio` ownership marker before overwriting `mods/folio` (override with `-Force` / `--force`) and apply original mode bits, POSIX/macOS extended ACLs & xattrs, or Windows NTFS ACLs onto an empty temp file *before* writing `keys.json` content (failing closed if ACL setup fails).

## Uninstall

Delete `~/.config/herdr-app/mods/folio` and remove the `"mod.open:folio"` lines from `~/.config/herdr-app/keys.json`.

## License

[MIT](LICENSE)
