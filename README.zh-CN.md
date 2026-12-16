# herdr-folio

[English](README.md) · 简体中文

**专为 [Herdr](https://herdr.dev) 桌面端打造的 Obsidian 风格 Markdown 阅读与代码块一键复制插件。**

### 快捷键悬浮弹窗模式（``Alt + ` `` / `Ctrl + Shift + Y`）
![Folio 在 Herdr 中的悬浮弹窗效果](preview.png)

### 右侧双栏并排分屏模式（点击 `◫ 右侧分屏`）
![Folio 在 Herdr 中与终端左右并排分屏效果](preview-split.png)

## 解决什么痛点？

在终端里跑 `agy`、`claude`、`codex`、`pi` 等 TUI 智能体时，长命令会被限制在带缩进边距的卡片框里**强制硬换行并插入前导空格**。直接用鼠标框选复制多行 `bash` 或 `PowerShell` 命令，粘贴出来经常断成几截报错；而自带的 `/copy` 又会把整篇回复连同解释文字一起复制下来。

**herdr-folio** 是一个纯原生单文件 GPUI JS 插件（不到 25KB，**零后台常驻服务、零端口占用，原生通吃 Windows、macOS、Linux、WSL2 以及所有远端 SSH 机器空间**）：

- **100% 无损原始 Markdown**：自动识别当前焦点所在的本机或远端 SSH / WSL2 空间，直接提取 **`agy`（Antigravity CLI）、`Claude Code`、`Codex`、`Pi`、`oh-my-pi`** 最近 10 条未经终端折行的原始回复。
- **Obsidian 式独立代码卡片**：每一段代码块都有独立顶栏、语言标签、行数统计和右上角 **`复制代码`** 按钮（同时支持键盘按数字键 **`1`–`9`** 秒拷）；遇到带 `\` 或 `` ` `` 续行符的多行命令，还会自动提供 **`复制为单行`** 按钮！
- **弹窗 / 右侧双栏分屏随心切**：按 **``Alt + ` ``**（`Esc` 下方波浪键）或 **`Ctrl + Shift + Y`** 随时呼出悬浮阅读窗；点右上角 **`◫ 右侧分屏`** 即可像双栏 Obsidian / WebUI 一样固定在终端右侧自动同步最新回复。
- **双兜底模式 + 中英一键切换**：内置 **仅代码块** 过滤、**剪贴板拆解**（配合 `/copy` 拆代码块）、**终端屏幕边框清洗**，顶栏支持 **中文 / EN** 一键切换。

---

## 安装方法

### 方式一：让 AI 自动安装（Herdr 官方推荐）

在任意 Agent 里发送：

```text
Read ~/.config/herdr-app/AGENTS.md, then add this mod: https://github.com/humertank/herdr-folio
```

### 方式二：脚本一键安装（不覆盖你已有快捷键）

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

装完 1 秒内 Herdr 自动热加载生效，无需重启。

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

## 安全与隐私设计

- **零网络请求**：Folio 纯本地运行，不发起任何联网请求或遥测。
- **防参数注入与进程实例级会话隔离**：终端上报的 `app` 标识经固定白名单映射并在调用 `node` / `python3` 时加 `--`；逐级校验日志路径下的符号链接与 Windows NTFS 目录联接（`FILE_ATTRIBUTE_REPARSE_POINT` + `realpath` 精确恒等）；候选会话严格优先完整 ID 匹配并在多匹配或多句柄冲突时拒绝盲猜、交由用户确认；持久绑定同时锁定内核级进程创建时间实例标识（Windows `GetProcessTimes` / Linux `boot_id + starttime`），即使操作系统复用同一 PID 也不会带回旧绑定。
- **严格预算与无静默截断的纯文本代码卡片**：代码块采用纯文本等宽视图逐行渲染，严格执行 80,000 字符、单卡 400 行及**整页总计 800 行**预览硬上限；无论是纯文本还是含围栏的 Markdown 剪贴板/超长回复触发 80,000 字符截断时，都会显式展示截断警告条并将未闭合尾部代码卡片标为截断预览态，杜绝静默截断。
- **先锁 ACL 再写内容的失败关闭原子安装**：`install.ps1` 与 `install.sh` 校验 `.herdr-folio` 归属标记防误覆盖；更新 `keys.json` 时先在 0 字节空临时文件上锁定原有权限位、Linux/macOS POSIX ACL 扩展属性或 Windows NTFS ACL，确认权限生效后再写入内容并原子替换，杜绝任何瞬态权限暴露窗口。

## 卸载

直接删除 `~/.config/herdr-app/mods/folio` 文件夹，并删掉 `~/.config/herdr-app/keys.json` 中的 `"mod.open:folio"` 两行即可，零残留。

## 开源协议

[MIT](LICENSE)
