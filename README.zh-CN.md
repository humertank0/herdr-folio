# herdr-folio

[![最新版本](https://img.shields.io/github/v/tag/humertank0/herdr-folio?sort=semver&label=version&color=2f81f7)](https://github.com/humertank0/herdr-folio/releases)
[![开源协议: MIT](https://img.shields.io/badge/license-MIT-3fb950)](LICENSE)

[English](README.md) · 简体中文

**专为 [Herdr](https://herdr.dev) 桌面端打造的 Obsidian 风格 Markdown 阅读与代码块一键复制插件。**

### 快捷键悬浮弹窗模式（``Alt + ` `` / `Ctrl + Shift + Y`）
![Folio 在 Herdr 中的悬浮弹窗效果](preview.png)

### 右侧双栏并排分屏模式（点击 `◫ 右侧分屏`）
![Folio 在 Herdr 中与终端左右并排分屏效果](preview-split.png)

### 原生离线 Mermaid 流程图 / 时序图预览（`预览 / 源码` 切换 + `↗ 放大` 自由拖拽画布）
![Folio 原生 GPUI 渲染 Mermaid 流程图与时序图效果](preview-mermaid.png)

## 解决什么痛点？

在终端里跑 `agy`、`claude`、`codex`、`pi`、`omp` 等 TUI 智能体时，长命令会被限制在带缩进边距的卡片框里**强制硬换行并插入前导空格**。直接用鼠标框选复制多行 `bash` 或 `PowerShell` 命令，粘贴出来经常断成几截报错；而自带的 `/copy` 又会把整篇回复连同解释文字一起复制下来。

**herdr-folio** 是一个纯原生轻量 GPUI JS 插件（**零外部依赖、零后台常驻服务、零端口占用，原生通吃 Windows、macOS、Linux、WSL2 以及所有远端 SSH 机器空间**）：

- **100% 无损原始 Markdown**：自动识别当前焦点所在的本机或远端 SSH / WSL2 空间，直接提取 **`agy`（Antigravity CLI）、`Claude Code`、`Codex`、`Pi`、`oh-my-pi`** 最近 10 条未经终端折行的原始回复。
- **完整 Markdown 阅读 + 纯净代码卡片**：正文连续渲染标题、列表、引用、链接、强调与表格（实时同步 `gpui-base` 主题并内置对比度保护，完整适配浅色 `Paper`、深色 `Graphite` / `Ink` / `Moss`、复古 `Herdr 98`、`Terminals` 及半透明自定义主题）；每个围栏代码块以等宽无折行横向滚动卡片呈现，带 `#1`–`#N` 序号（支持键盘按 **`1`–`9`** 秒拷）、语言与行数、**`复制代码`** 及多行续行命令自动 **`复制为单行`**。
- **原生离线 LaTeX 数学公式与 Mermaid 流程图渲染**：纯本地 GPU 原生 2D 排版渲染**块级公式**（`\[ ... \]` 与 `$$ ... $$`）与**行内公式**（`\( ... \)` 与 `$ ... $`），按系统自动匹配学术衬线数学字体（Windows `Cambria` / macOS `Times New Roman` / Linux `DejaVu Serif`，公式内中文 `\text{...}` 自动保留清晰 UI 字体）——完整支持 `\max_{m=1,\ldots,M}` 堆叠上下限、分式 `\frac`、根式 `\sqrt`、真实 2D 上下标（行内也不出现原始 `_` 下划线）、`\tilde`/`\hat`/`\bar` 顶标、黑板粗体 `\mathbb{R}`、矩阵、`\begin{aligned}` 多行等号对齐与超长行内公式自然换行，块级卡片支持一键切换 **`源码 / 公式`** 与 **`复制 TeX`** 并严格保护反引号代码与金额符号；同时支持原生 GPU 矢量渲染 Mermaid `flowchart` / `graph`、`sequenceDiagram` 与 `stateDiagram`（支持左键拖拽平移、**`预览 / 源码`** 切换与 **`↗ 放大`** 大屏/悬浮独立窗），零 WebView、零外部网络请求。
- **醒目胶囊翻页、跨空间阅读位置记忆与温和生成提示**：支持 **`全文` / `仅代码 (N)`** 分段过滤、高辨识度胶囊式历史翻页（`◀ 10/10 · HH:MM ▶`）、一键 **`复制全文`** 原始 Markdown，以及 **``Alt + ` ``** / **`Ctrl + Shift + Y`** 悬浮弹窗与 **`◫ 分屏`** 右侧双栏并排切换。分屏停靠时会永久绑定所属标签页并记忆精确滚动进度与历史条次——切去其他 Space / 标签页或切换到同页 `bash` / `PowerShell` 再返回都不会回到开头；左侧 CLI 输入新问题生成期间，顶栏会温和显示 **`生成中…`** 状态胶囊，若你正翻到半截或阅读旧记录，新回复落盘后绝不强行顶掉当前画面，而是在翻页胶囊内轻柔提示 **`● 新回复 ↑`**。
- **按需终端去边框兜底、版本检查与中英切换**：聚焦普通非 Agent 终端时，可直接在提示卡片内一键**读取当前终端屏幕（清洗边框）**；底栏右下角显示当前版本 `v0.3.3`（点击可手动匿名检查新版本）并可随时切换 **中文 / EN**。

---

## 安装方法

### 方式一：让 AI 自动安装（Herdr 官方推荐）

在任意 Agent 里发送：

```text
Read ~/.config/herdr-app/AGENTS.md, then add this mod: https://github.com/humertank0/herdr-folio
```

### 方式二：脚本一键安装（不覆盖你已有快捷键）

**Windows (PowerShell):**

```powershell
git clone https://github.com/humertank0/herdr-folio.git
powershell -NoProfile -ExecutionPolicy Bypass -File .\herdr-folio\install.ps1
```

> 直接使用 `powershell -NoProfile -ExecutionPolicy Bypass -File ...` 在任意 Windows 10/11 上都可开箱即用，无需修改系统执行策略（`Set-ExecutionPolicy`）也无需 `Unblock-File`（若已安装 PowerShell 7 也可换成 `pwsh`）。

**macOS / Linux:**

```bash
git clone https://github.com/humertank0/herdr-folio.git
sh ./herdr-folio/install.sh
```

装完 1 秒内 Herdr 自动热加载生效，无需重启。

### 更新插件

在之前克隆的仓库目录里执行下面的命令，拉取新版本并重新安装。

```powershell
git pull --ff-only
powershell -NoProfile -ExecutionPolicy Bypass -File .\install.ps1
```

macOS、Linux 或 WSL 环境执行 `git pull --ff-only`，然后运行 `sh ./install.sh`。

---

## 快捷键与自定义修改指南

| 默认快捷键 | 作用范围 | 功能 |
|---|---|---|
| ``Alt + ` `` 或 `Ctrl + Shift + Y` | 全局 | 打开 / 关闭 Folio 阅读弹窗 |
| `1` – `9` | Folio 面板内 | 一键复制第 `#1` – `#9` 个代码块 |
| `[` / `]` | Folio 面板内 | 切换上一条 / 下一条历史回复 |
| `r` | Folio 面板内 | 手动刷新 |
| `Esc` | 弹窗模式 | 关闭弹窗 |

也可随时按 **`Ctrl + Shift + P`** 打开命令面板搜索 **`Folio`** 打开弹窗或右侧分屏。

### 如何修改成更顺手的快捷键？

直接编辑 Herdr 的快捷键配置文件（**保存后 1 秒内自动热生效，无需重启 Herdr**）：
- **Windows**：`C:\Users\<你的用户名>\.config\herdr-app\keys.json`
- **macOS / Linux**：`~/.config/herdr-app/keys.json`

在 `"global"` 字段下把 `"mod.open:folio"` 的键名改成你习惯的按键即可。下面是常用的顺手替换方案参考（**注意：真实的 `keys.json` 是标准 JSON 格式，不支持 `//` 注释，实际粘贴进 `keys.json` 时请只保留你选中的那一行并删掉 `//` 注释**）：

```jsonc
{
  "global": {
    // --- 默认绑定 ---
    "alt-`": "mod.open:folio",
    "ctrl-shift-y": "mod.open:folio"

    // --- 常见顺手替换选项（任选其一替换上面的键名，记得删掉 // 注释） ---
    // "ctrl-shift-r": "mod.open:folio",   // R = Reader 阅读器（Herdr 默认未占用，最直观）
    // "f9": "mod.open:folio",             // 单键一键开关，最省力且绝不与其他软件冲突
    // "alt-r": "mod.open:folio",          // 左手双键快开（若不在 bash 里用 Alt+R 撤回行）
    // "alt-;": "mod.open:folio",          // 右手主行双键快开
    // "ctrl-shift-m": "mod.open:folio",   // M = Markdown（若未开 Discord 全局闭麦热键可用）
    // "cmd-shift-r": "mod.open:folio",    // macOS 推荐（⌘⇧R）
    // "cmd-shift-y": "mod.open:folio",    // macOS 推荐（⌘⇧Y）

    // --- 进阶：单独绑一个键直接“在右侧分屏打开 Folio”（不走弹窗） ---
    // "ctrl-shift-u": { "command": "pane.split", "args": { "direction": "right", "mod": "folio" } }
  }
}
```

> **避坑提示（Windows 用户）：** 尽量不要绑 `ctrl-alt-<字母>`（例如 `ctrl-alt-c`）——Windows 在部分输入法/键盘布局下会把 `Ctrl+Alt` 当作 `AltGr` 处理，而且微信/QQ/词典/截图/远程控制等后台软件极爱全局抢占 `Ctrl+Alt` 组合键。优先选 `ctrl-shift-*`、`f9`/`f10` 或 `alt-*`。

## 数据隐私

Folio 以只读方式在本地读取会话记录（远端空间仅通过你自己的 Herdr SSH / WSL 连接读取），**不发起任何后台网络请求**，也绝不向任何外部服务上传对话内容、代码片段或遥测数据。仅当你**手动点击**底栏右下角的版本号（`v0.3.3`）时，才会向公开仓库 `https://github.com/humertank0/herdr-folio` 发起一次免登录的匿名只读版本标签查询。

## 卸载

直接删除 `~/.config/herdr-app/mods/folio` 文件夹，并删掉 `~/.config/herdr-app/keys.json` 中的 `"mod.open:folio"` 两行即可，零残留。

## 开源协议

[MIT](LICENSE)
