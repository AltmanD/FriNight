# FriNight

把本机最近 7 天的 Claude Code / Codex 会话，整理成六页周报和一张 1080×1920 分享图。

FriNight 只读取本机的 Claude Code / Codex 会话文件，不上传任何数据。
花费按公开价格估算，不是账单；任务类型与情绪由规则推断，不调用 AI。
分享图只含统计数字、任务类别和人格，不含项目名、路径、会话标题与对话内容。

## 运行

需要 [Node.js](https://nodejs.org/) 18.17 或更新版本，推荐当前受支持的 LTS 版本，并安装 [Git](https://git-scm.com/downloads)。无需安装运行时依赖，不必执行 `npm install`。请在保存 Claude Code / Codex 会话的电脑上运行。

### Linux

在终端执行：

```bash
git clone https://github.com/AltmanD/FriNight.git
cd FriNight
node --version
node bin/frinight.js
```

桌面环境会尝试通过 `xdg-open` 打开浏览器。无图形界面的服务器使用下方的 `--no-open` 和 SSH 转发命令。

### Windows

安装 Node.js LTS 和 Git for Windows 后，重新打开 **PowerShell** 执行：

```powershell
git clone https://github.com/AltmanD/FriNight.git
cd FriNight
node --version
node .\bin\frinight.js
```

默认读取 `%USERPROFILE%\.claude` 和 `%USERPROFILE%\.codex`。数据放在其他位置时，例如：

```powershell
node .\bin\frinight.js --claude-dir "D:\AI Data\.claude" --codex-home "D:\AI Data\.codex"
```

如果 Claude Code / Codex 在 WSL 中运行，请在同一个 WSL 发行版里按 Linux 步骤启动。以上 `node` 命令不依赖 PowerShell 的 `npm.ps1` 执行策略。

### macOS

安装 Node.js LTS 和 Git 后，在“终端”执行；没有 Git 时，也可先运行 `xcode-select --install` 安装 Apple 命令行工具。

```bash
git clone https://github.com/AltmanD/FriNight.git
cd FriNight
node --version
node bin/frinight.js
```

会通过 macOS 的 `open` 命令打开默认浏览器，默认读取当前用户的 `~/.claude` 和 `~/.codex`。

### 通用用法

三个系统默认均在 http://127.0.0.1:4173/ 提供网页。端口被占用时会自动尝试后续端口，以终端打印的地址为准，也可用 `--port 4180` 指定起始端口。浏览器未自动打开时，手动访问该地址；保持终端运行，按 Ctrl+C 停止。也可以用以下命令启动（Windows PowerShell 使用 `npm.cmd start`）：

```bash
npm start
```

默认扫描本机数据、写入 `frinight-report.json`，随后启动本地网页并打开浏览器。服务仅监听 `127.0.0.1`；无图形界面的开发机可用：

```bash
node bin/frinight.js --no-open --port 4180
```

通过 SSH 访问时，在个人电脑上运行 `ssh -N -L 4180:127.0.0.1:4180 你的SSH主机别名`，然后打开 `http://127.0.0.1:4180/`。如果服务打印了其他端口，相应调整转发端口。

```bash
node bin/frinight.js scan                    # 只写报告
node bin/frinight.js scan --json             # JSON 输出，不写文件
node bin/frinight.js view --out frinight-report.json
node bin/frinight.js doctor                  # 检查数据目录和记录数量
node bin/frinight.js --help
```

没有本机会话、只想体验界面时，运行 `npm run demo`；Windows PowerShell 可用 `npm.cmd run demo`。演示使用合成数据。已在 Linux 和 Windows 10 / Edge 上使用本机数据验证启动与主要功能；Windows 验证范围及结果见 [实机验证记录](docs/windows-validation.md)。macOS 尚未完成实机验收。

## 数据与显示

默认读取用户主目录下的 `.claude/projects`、`.codex/sessions` 和 `.codex/archived_sessions`，同时支持 `CLAUDE_CONFIG_DIR`、`CODEX_HOME`，以及 macOS / Linux 上存在的 `~/.config/claude`、`~/.config/codex`。可重复使用 `--claude-dir`、`--codex-home` 或 `--path` 指向备份数据。`--claude-dir` 接受 `.claude` 或其 `projects` 目录，`--codex-home` 指向包含 `sessions` 的 `.codex` 目录。不会读取认证与密钥文件。

周期固定为最近 7 个自然日，含今天。时区优先级为 `--timezone`、浏览器时区、`Asia/Shanghai`。纯 CLI 默认使用北京时间，不使用 SSH 开发机的时区。需要终端、文件和网页始终一致时，显式指定：

```bash
node bin/frinight.js --timezone Asia/Hong_Kong
```

页面的会话数是最近 7 天有活动的去重主会话，包含更早建立、这周继续使用的会话。子代理和内部审核线程并入父会话，不增加主会话数；任务比例按本周有人类输入的主会话数计算。`doctor` 显示所有历史记录文件数，包含子代理和元数据文件，不能直接与本周主会话数比较。

报告是启动时扫描的快照。需要读取后续新增的会话时，按 Ctrl+C 停止后重新运行默认启动命令；网页刷新和 `view` 使用已有快照。

会话标题默认经过清洗后用于本地活动摘要。`--summary facts` 只使用统计句；`--redact` 会锁定项目别名、跳过标题读取，并强制使用统计句。对话原文只在内存中用于分类和情绪判断，不写入报告。分享数据由独立白名单生成，不含这些本地摘要。

Claude Code 通常只保留约 30 天记录，具体由 `cleanupPeriodDays` 决定。Codex 不记录审批结果，协作页使用审批请求与打断次数。没有记录 token 用量时省略 Tokens 句；有已计价金额就展示花费，价格覆盖不完整时标注「部分估算花费」和用量覆盖率。所有用量均无报价时无法估算，终端会说明原因。

内置六家官方 API 价格快照：OpenAI、Claude、DeepSeek、Kimi、GLM 和 MiniMax，核对日期为 2026-11-24。完整价目、官方来源和估算口径见 [价格说明](docs/pricing.md)。人民币报价单独存放供后续使用，不混入美元总额。

内置价格无法覆盖的模型可通过本地 JSON 补充，价格单位为美元 / 百万 tokens：

```json
{
  "my-model": { "input": 1, "output": 5, "cacheRead": 0.1, "cacheWrite": 1.25 }
}
```

使用 `--pricing prices.json` 加载。模型名中的 `-azure` 部署后缀使用对应基础模型的标准 API 价，地域或代理费率可在覆盖表中单独指定。未知模型保持未计价，系列回退价格会在终端和报告内部指标中明确标注。

## 演示与验证

```bash
npm run demo:gen    # 合成会话 → 同一生成链路 → 演示报告与分享数据
npm run preview     # 预览固定演示报告，带手机 / PC 布局切换栏
npm run demo        # 重新生成并预览
npm test            # Node 内置测试，无测试依赖
```

真实网页自动适配窗口；在地址后加 `?layout-preview` 可以临时显示布局切换栏。分享图片始终为 1080×1920，与窗口尺寸无关。字体保存在本地。

数据契约与统计口径见 [集成方案](docs/integration.md) 和 [内容方案](docs/content-system.md)。

## 许可证

项目代码采用 [MIT License](LICENSE)。随项目提供的字体使用 SIL Open Font License 1.1，授权文件和来源见 [字体说明](web/fonts/README.md)。
