# FriNight 使用手册

首次生成周报的三行命令见 [README](../README.md#快速开始)。本手册覆盖数据目录、已有报告、远程访问和常见排查操作。

## 准备环境

| 环境 | 准备工作 |
| --- | --- |
| Windows | 安装 Node.js 和 Git 后重新打开 PowerShell。直接用 `node` 运行，可避开 PowerShell 对 `npm.ps1` 的执行策略限制。 |
| macOS | 安装 Node.js 和 Git，也可使用 `xcode-select --install` 提供的 Git。 |
| Linux / WSL | 安装 Node.js 和 Git。如果会话在 WSL 中，请在保存会话的同一个发行版里运行。 |

需要 Node.js 18.17 或更新版本，推荐当前受支持的 LTS 版本。FriNight 无需安装运行时依赖。[下载 Node.js](https://nodejs.org/) · [下载 Git](https://git-scm.com/downloads)

已在 Linux 与 Windows 10 / Edge 上用真实会话验证主要流程。macOS 的实机验收待完成。[Windows 验证记录](windows-validation.md)

## 查找会话

FriNight 默认在以下位置查找记录。`~` 在 Windows 上对应 `%USERPROFILE%`。

| 来源 | 用户目录内的默认位置 | 自定义位置 |
| --- | --- | --- |
| Claude Code | `~/.claude/projects` | `CLAUDE_CONFIG_DIR` 或 `--claude-dir` |
| Codex | `~/.codex/sessions`、`~/.codex/archived_sessions` | `CODEX_HOME` 或 `--codex-home` |

在 macOS 和 Linux 上也会检查已存在的 `~/.config/claude` 和 `~/.config/codex`。备份或非默认安装位置可以显式指定。

```bash
node bin/frinight.js --claude-dir "/path/to/.claude" --codex-home "/path/to/.codex"
node bin/frinight.js --path "/path/to/session-backup"
```

`--claude-dir` 接受配置目录或其中的 `projects` 目录。`--codex-home` 接受包含会话目录的 Codex 数据根目录。`--path` 接受单个 JSONL 文件或目录。这三个选项均可重复使用。

找不到数据时，先运行 `node bin/frinight.js doctor` 确认正在检查哪些目录。它统计找到的历史记录文件，包含子代理和元数据。周报统计的是最近 7 天内有活动的去重主会话，跨周继续使用的主会话也算在这一周。子代理与内部审核线程归入父会话，任务占比以本周有人类输入的主会话为基数。Claude Code 的记录保留时长由 `cleanupPeriodDays` 决定，默认 30 天。

## 命令速查

| 操作 | 命令 |
| --- | --- |
| 扫描会话，写入 `frinight-report.json` 并启动网页 | `node bin/frinight.js` |
| 只写报告 | `node bin/frinight.js scan` |
| 输出 JSON 到标准输出 | `node bin/frinight.js scan --json` |
| 查看已有报告 | `node bin/frinight.js view --out frinight-report.json` |
| 检查数据目录与记录文件数 | `node bin/frinight.js doctor` |
| 在网页中使用项目别名和纯统计摘要 | `node bin/frinight.js --redact` |
| 固定 CLI、报告文件和网页的统计时区 | `node bin/frinight.js --timezone Asia/Hong_Kong` |
| 查看全部参数 | `node bin/frinight.js --help` |

默认周期是含今天的最近 7 个自然日。指定 `--timezone` 时优先使用该时区。否则网页使用浏览器时区，CLI 与所写的报告文件默认使用 `Asia/Shanghai`。

报告是启动时的快照。想纳入新会话时，按 **Ctrl+C** 停止后重新执行启动命令。浏览器刷新和打开已有报告会使用已有快照。

## 分享与导出

点击最后一个导航圆点，确认配文，再点「生成我的动画周报」。预览可暂停、拖动进度和重播；开启系统「减少动态效果」时不会自动播放。默认静音，点「配乐关」开启原创配乐，视频会采用当前开关设置。导出时请留在当前标签页，切到后台或关闭窗口会取消生成。

| 格式 | 导出说明 |
| --- | --- |
| 视频 | 1080 × 1920，约 15 秒。支持时以 WebCodecs 逐帧编码 MP4；否则尝试浏览器实时录制，实际格式可能是 WebM。推荐使用新版桌面 Chrome 或 Edge。 |
| GIF | 450 × 800，15 秒，10 帧/秒，循环播放，无声。 |
| PNG | 切到「分享图」，下载 1080 × 1920 的静态周报。支持剪贴板写入的浏览器也能直接复制。 |

视频不可用时仍可导出 GIF 和 PNG；不支持动画绘制时保留 PNG。生成失败可重试，下载被拦截时可点击「再次下载」。本周没有对话回合时，分享入口禁用。动画只使用现有分享数据，没有 Token 记录时会显示工具调用次数，没有审批比例时会改用任务或其他汇总统计。

本地自托管插画、配乐、字体和 [MP4 封装模块](../web/vendor/README.md)，无需安装额外工具，也不申请录屏或麦克风权限。

## 在远程机器上运行

在存有会话的机器上启动，服务只监听 `127.0.0.1`。默认从 4173 开始尝试，端口被占用时会顺延。下面指定从 4180 开始。

```bash
node bin/frinight.js --no-open --port 4180
```

在个人电脑的另一个终端建立 SSH 转发，再打开 `http://127.0.0.1:4180/`。如果服务打印了不同的端口，请将命令里的第二个 `4180` 换成实际端口。

```bash
ssh -N -L 4180:127.0.0.1:4180 your-ssh-host
```

## 本地数据与隐私

- **原始会话**在本机读取。对话原文只在内存中用于任务分类和情绪判断。扫描跳过认证和密钥文件。
- **本地报告**可显示项目名与清洗过的会话标题。`--summary facts` 使用纯统计摘要。`--redact` 另外跳过标题读取并锁定项目别名。
- **视频、GIF 和 PNG** 共用独立的分享字段白名单，包括聚合统计、任务类别、协作画像和配文。不会把项目列表、会话标题或对话原文自动放进导出内容。自己填写的配文会出现在成品中；检测到路径、已知项目名等敏感内容时会改用默认句。请在分享前预览确认，检测不能识别所有个人信息。
- **花费与协作**取决于日志里可用的字段。没有 token 用量时省略用量句。部分用量有报价时会标注「部分估算花费」和覆盖率。Codex 的协作统计使用审批请求与打断次数。[价格说明](pricing.md) · [数据契约与时区](integration.md) · [统计和分类规则](content-system.md)
