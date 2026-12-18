# FriNight 内容系统规范（Content System Spec）

> **v0.3.0** · 下文保留原型设计。当前页面改用文字导航，规模页增加七日趋势、用量明细和分享入口。任务页可点选所有有记录的类别，分享图仍只显示前三项。详见[阅读周报](usage.md#阅读周报)。
>
> 周报对比使用相邻的两个七天，缺少上一期时不计算变化率。年度回顾按本机留存记录统计自然年，以月为单位展示回合和对话天数，画像沿用相同规则。主题、档案、配文和统计范围见[往期与年报](usage.md#往期与年报)。
>
> v0.2.0 新增动画沿用分享图数据，缺少 Tokens、自动放行等指标时展示其他可用统计。当前版本以[分享与导出](usage.md#分享与导出)为准。

> 版本：v1.0（定稿） · 适用：FriNight 周报（最近 7 天，含今天）
> 本文档（下称 **C**）定义：读什么数据、统计什么、怎么分类、每一页说什么话、分享图放什么字、哪些说明不上屏。
> 本文档**不**定义颜色、字体、版式、动效。

**与其他文档的关系**

| 文档 | 角色 | 与本文的关系 |
| --- | --- | --- |
| 打磨后的网页原型 `web/`（`index.html`、`style.css`、`app.js`、`share.js`、`fonts.css`、`glyphs.svg`、`backgrounds/`）+ `docs/preview.md` | **视觉事实基线**，用户已确认 | 本文的六页脚本与固定文案表逐字对齐原型；原型没有位置的内容不上屏，改去 CLI、`metrics` 或 README（§10） |
| `docs/integration.md`（下称 **I**） | 实现代码的方案：数据流、字段契约、三端运行、时区、实现顺序、测试 | 本文定义"说什么"，I 定义"落在哪个字段、哪个组件"。时区约定见 I §5.1 |

没有单独的视觉方案文档：页面长什么样，以原型为准。

**状态标记**（全文统一）：`【原型已有】`= 原型已经这样渲染；`【待实现】`= 生成端或页面还要写代码。已确认的决定见 §13。

**原则**：本地生成、零上传；第一版全部用确定性规则，不调用 AI，以后需要优化再引入（§7.4）；页面上的每个数字都能追溯到本地会话文件里的某一类记录。

---

## 0. 修订记录

v1.0 是定稿。v0.2 留下的 14 项待定事项已全部由用户确认，正文已按结论写定（见 §13）。主要变化：任务分类收紧为 6 类（§5）；分享图的统计句与页面统一（§1.4）；活动摘要只用会话标题与统计句，AI 摘要移出第一版（§7）；视觉方案文档已删除，页面以原型为准。

下表是 v0.2 相对 v0.1 的变化，右栏为定稿后的状态。

| 类别 | 项目 | v0.1 | v1.0 |
| --- | --- | --- | --- |
| 删除 | 每页脚注 `p{n}.footnote` | 每页一行置信度说明 | 页面不放任何说明；改去 CLI、`metrics.notes`、README（§10） |
| 删除 | 数据表 / 数据表弹窗 | 各页明细进数据表 | 不再提供，明细只留在 `metrics`（§11） |
| 删除 | 热力图及其标注 | P2 主体为 7×24 热力图，含峰值格、最忙一天、连续活跃、夜间占比三条事实 | P2 只讲"本周最晚收工"；夜间占比、活跃天数降为内部指标 |
| 删除 | 动态标题与引导语 | `headline`、`kicker`（如「周五晚上好，来看看这一周」）、`subline`、`caption`、`quote` | 每页一个固定标题，句式固定，数字放大 |
| 删除 | 来源条 `p1.sources` | 「Claude Code a 个会话 · Codex b 个会话」 | 不上屏，只在 CLI 摘要里出现 |
| 删除 | 高光列表 `p5.highlights` | 9 种候选取 4 张卡 | 只保留一行「最长一次会话」 |
| 删除 | 人格依据上屏 `p6.basis` | 2–3 条依据 | 不上屏，只留在 `metrics.persona.basis` |
| 删除 | 协作四标签明细、三比率、情绪刻度、情绪解读句 | P4 显示四标签计数、三比率与解读句 | P4 只有：自动放行率、两行计数、表扬 / 批评计数 |
| 删除 | 任务页工具大类占比 `p3.toolMix` | 有 | 不上屏 |
| 删除 | 「复制一句话」 | 有 | 不提供 |
| 删除 | 分享图的「隐藏花费」「隐藏一句话」开关、热力图、长标语、`share.topTask` 单行 | 有 | 分享图没有任何开关；不画热力图与长标语；任务区改为前三名（§9） |
| 新增 | 最晚收工的活动摘要 | 无 | 「你当时正在{activity}」+ 一段 `detail`，两档来源：会话标题与统计句，不调用 AI（§7） |
| 新增 | 任务详情 | 无 | 饼图每一片带 `sessionDisplay` 与 `detail`（§6.3、§7） |
| 新增 | 人格短标语 `taglineShort` | 无 | 7 条，≤14 个汉字（§8.3） |
| 新增 | 统一句式表 | 无 | 页面与分享图的每个统计句只在 §1.4 定义一次 |
| 新增 | 只读文件 `session_index.jsonl`（各 Codex 目录下） | 不读 | 只取 `id`、`thread_name`（§2.1） |
| 新增 | 内部指标层 `metrics` | 散落在 report 顶层 | 统一放进 `report.metrics`，页面不读（§11） |
| 改口径 | 自动放行率 | `默认 / (默认+接受+调整)` | `默认 / D`，D = 默认+接受+调整+拒绝（§3.6） |
| 改口径 | 最晚收工 | 任意事件的最晚时刻，按自然日 | 只看人类回合；以 05:00 为界划分作息日（§3.9） |
| 改口径 | 任务占比取整 | 各项独立四舍五入 | 最大余数法，保证相加为 100%（§1.3） |
| 改口径 | 最长会话 | 会话首尾跨度 | 会话内活跃时长（§3.10） |
| 改口径 | 时区 | 仅一句约定 | 显式指定 ＞ 浏览器实际时区 ＞ `Asia/Shanghai`；先换算再统计（§1.1，实现见 I §5.1） |
| 改口径 | 花费文案 | 「约 $X」；部分计价时「至少约 $X」 | 完整计价为「估算花费 $X」，未完整计价为「部分估算花费 $X」，有已计价金额即展示并注明范围（§4.4） |
| 改口径 | 周期 | 默认最近 7 天，可 `--from/--to` 自定义 | 只做"最近 7 天"，保留周期接口，不开放自定义 |
| 改口径 | 任务页展示 | 前 5 + 其他 | 任务分类定为 6 类，最多 6 片；「其他」永远排在最后（§5） |
| 改口径 | `report.json` 版本 | `schemaVersion: 2` | `schemaVersion: 3`（原型按 3 校验），页面实读字段见 I §3 |

---

## 1. 术语、周期与数字格式

### 1.1 术语与周期

| 术语 | 含义 |
| --- | --- |
| 目标时区 | 用户显式指定（`--timezone <IANA>`）＞ 浏览器实际时区 ＞ 默认 `Asia/Shanghai`（北京时间）。没有浏览器时区可用时（纯 CLI 输出、报告文件）一律用 `Asia/Shanghai`。不把 SSH 开发机或服务器的时区当成用户时区。所有时间先解析为 UTC 瞬时值，再换算到目标时区，然后才做周期切分、按天归属、最晚收工、夜间占比。最终值写入 `meta.range.timezone`。实现细节见 I §5.1。【待实现】 |
| 统计周期 | 最近 7 天，含今天：目标时区下 `[今天−6 天 00:00, 明天 00:00)`。只做这一种周期，保留 `range.kind = "last7"` 接口 |
| 作息日 | 目标时区下 `[当天 05:00, 次日 05:00)`。只用于最晚收工（§3.9）。周期切分仍按自然日 |
| 会话 | 一个主会话文件（Claude 的 `projects/<dir>/<id>.jsonl`；Codex 的 `sessions/**/rollout-*.jsonl` 中非子代理的文件）。子代理文件并入父会话，不单独计数；两端的子代理识别规则见 §2.3 |
| 回合 | 一次计入统计的人类输入（§3.1） |
| 事件 | 从会话文件逐行归一化出的最小记录（§2.3） |
| 场景 | 页面的一页，`report.scenes[i]`，按 `id` 区分：`scale`、`rhythm`、`tasks`、`together`、`work`、`you` |
| 置信度 | 每个指标标一档：**精确**（直接计数）、**近似**（有已知漏计或重复风险）、**估算**（依赖价格表）、**推断**（规则或词典判断） |

### 1.2 数字格式

所有格式化都在生成端完成，页面只显示字符串。

| 名称 | 规则 | 例 |
| --- | --- | --- |
| `int` | 千分位整数 | `1,862` |
| `tokens` | 拆成 `display` + `unit`：<1 万 → 千分位整数、无单位；1 万至 <1 亿 → 以「万」为单位，<100 万时保留 1 位小数并去掉末尾 `.0`，≥100 万取整数；≥1 亿 → 以「亿」为单位保留 2 位小数并去掉末尾 0 | `8,532`；`3.5` + `万`；`2050` + `万`；`1.05` + `亿` |
| `usd` | `$` + 两位小数；`0 < x < 0.01` 写 `<$0.01`；≥100 四舍五入取整并加千分位；不加「约」 | `$41.29`、`<$0.01`、`$1,234` |
| `pct` | 四舍五入到整数 + `%` | `85%` |
| `pctLR` | 最大余数法取整（§1.3）+ `%`，只用于任务占比 | `46%` |
| `dur` | 先按分钟四舍五入（最少 1 分钟）；<60 分钟写「N 分钟」；否则「N 小时」，N 保留 1 位小数并去掉末尾 `.0` | `45 分钟`、`3.2 小时`、`2 小时` |
| `per100` | 保留 1 位小数，去掉末尾 `.0` | `5.8` |
| `time` | 24 小时制 `HH:MM`，目标时区 | `02:17` |
| `hour` | `HH:00`，目标时区 | `23:00` |
| `rangeLabel` | `{M}月{D}日 – {M}月{D}日`（中间是空格 + 短破折号 U+2013 + 空格） | `11月14日 – 11月20日` |
| `date` | `YYYY-MM-DD`，目标时区 | `2026-11-20` |

**舍入与进位**（所有格式通用）：

1. 一律从原始值出发舍入一次，不对已舍入或已存储的 1 位小数值再取整。`pct` 直接对原始比值 `Math.round(x × 100)`：原始比值 0.8449 → `84%`（不是先存成 84.5 再取整得 85%）。
2. 先按目标精度四舍五入，再用舍入后的值判断落在哪一档；跳档后按新档位的规则重新格式化。
3. 边界例：`tokens` 999,600 → 99.96 万 → 舍入为 100.0 万 → 落入 ≥100 万档 → `100` + `万`；99,996,000 → 9999.6 万 → 舍入为 10000 万 → 落入 ≥1 亿档 → `1` + `亿`；`usd` 99.995 → 舍入为 100.00 → 落入 ≥100 档 → `$100`；`pct` 原始比值 0.005 → `1%`；`dur` 59.6 分钟 → 60 分钟 → `1 小时`。

### 1.3 最大余数法

0. 顺序：先按 §5.3 排好序，再在这份列表上取整。
1. 每项精确占比 `p_i = 会话数_i / classifiedSessions × 100`（分母定义见 §5.1）。
2. 先取 `floor(p_i)`，剩余 `100 − Σfloor(p_i)` 个百分点依次分给小数部分最大的项；小数部分相同时，按列表顺序先给排在前面的项。
3. 例：会话数 11 / 4 / 4 / 2 / 2 / 1（共 24）→ 精确值 45.83 / 16.67 / 16.67 / 8.33 / 8.33 / 4.17 → 取整后 46% / 17% / 17% / 8% / 8% / 4%，合计 100%。
4. 例（余数相同）：会话数 1 / 1 / 1 → 精确值都是 33.33 → 先各取 33，剩下 1 个百分点给排在最前的一项 → 34% / 33% / 33%。

### 1.4 统一句式表

页面与分享图的统计句只在这里定义。粗体处为放大的数字。

| key | 页面句式 | 分享图句式 | 上屏位置 | 状态 |
| --- | --- | --- | --- | --- |
| `turns` | **N** 个回合 | **N** 个回合 | 规模页主数字、分享图主句 | 【原型已有】 |
| `sessions` | 本周活跃主会话 **N** 个 | 本周活跃主会话 **N** 个 | 规模页、分享图 | 【原型已有】 |
| `toolCalls` | 调用了 **N** 次工具 | 调用了 **N** 次工具 | 规模页；分享图备选 | 页面【原型已有】；分享图【待实现】 |
| `tokens` | 消耗了 **N** 万 Tokens（只放大数字；单位「万」「亿」与「Tokens」同属后面的小字） | 消耗了 **N 万** Tokens（单位在放大的数字串里） | 规模页、分享图 | 页面【原型已有】；分享图【待实现】 |
| `cost` | 估算花费 **$N** | 估算花费 **$N** | 规模页、分享图 | 【原型已有】 |
| `autoApproveRate` | **N%** 自动放行 | 自动放行 **N%** 的操作 | 协作页主数字、分享图 | 【原型已有】 |
| `activeTime` | — | 活跃时长 **N 小时** | 仅分享图备选 | 【原型已有】 |
| `activeDays` | — | 活跃天数 **N 天** | 仅分享图备选；分享图对未知 key 用 `label` 作前缀 | 【原型已有】 |

- `toolCalls`、`tokens` 两句在页面与分享图上措辞相同。分享图里单位「万」「亿」仍在放大的数字串里，这是绘制方式的差别，不是措辞差别。
- `web/share.js` 的前缀表目前还是「共使用 … Tokens」「共调用工具 … 次」，改这两项属于【待实现】（I §5.3）。
- `autoApproveRate` 在页面与分享图上的两种说法是有意区分。

---

## 2. 数据来源与归一化事件

### 2.1 读取位置（三端一致）

所有路径按"用户主目录"解析：Windows 为 `%USERPROFILE%`，macOS 与 Linux 为 `$HOME`。

| 来源 | 位置 | 读取内容 |
| --- | --- | --- |
| Claude Code | 候选目录：`$CLAUDE_CONFIG_DIR`、`~/.claude`（Windows 即 `%USERPROFILE%\.claude`）；非 Windows 另有 `~/.config/claude`。读各目录下的 `projects/**` | 主会话 `*.jsonl`；`<sessionId>/subagents/**.jsonl` 子代理；会话文件中的 `{"type":"ai-title","aiTitle":…}` 行 |
| Codex | 候选目录：`$CODEX_HOME`、`~/.codex`；非 Windows 另有 `~/.config/codex`。读各目录下的 `sessions/**`、`archived_sessions/**` | `rollout-*.jsonl` |
| Codex 会话标题 | 上面每个 Codex 候选目录下的 `session_index.jsonl` | 每行只取 `id`、`thread_name`；其余字段不读 |
| Claude 保留期设置 | 按 I §6.1 的顺序在实际采用的各 Claude 目录下依次查找 `settings.json`，取第一个存在的（给了 `--claude-dir` 时只查给定目录） | 只有 `frinight doctor` 会读，只取 `cleanupPeriodDays` 一个字段；其他字段不保留、不输出 |

候选目录里存在的都读，按绝对路径去重；用 `--claude-dir` / `--codex-home` 指定了目录时，只读指定的目录。细则见 I §6.1。

**绝不读取**：`~/.claude/.credentials.json`、`~/.claude.json` 中的账号字段、Claude 的 `settings.json` 里 `cleanupPeriodDays` 以外的任何字段、`~/.codex/auth.json`、`~/.codex/config.toml` 中的任何 token、系统钥匙串 / Credential Manager / libsecret、环境变量中的 API Key。

**路径归一化**（影响项目归并，不影响展示）：

- `\` 与 `/` 等价；去掉末尾分隔符。
- 大小写按**路径字符串的形态**判断，与运行 FriNight 的机器无关：Windows 风格路径与以 `/Users/`、`/Volumes/` 开头的 macOS 路径不区分大小写；其余 POSIX 路径区分大小写。判定细则见 I §6.2。
- 项目显示名 = 归一化路径的最后一段。`C:\Users\a\code\demo` 与 `c:/users/a/code/demo` 是同一个项目 `demo`。
- `cwd` 为空 → 归入「未知项目」。

### 2.2 时间解析

- 带 `Z` 或数值偏移的 ISO 时间、Unix 时间戳 → 直接得到 UTC 瞬时值。
- 只有本地日期时间、没有偏移的记录 → 按 I §5.1 的回退顺序解释，并在 `metrics.warnings.timezoneFallbacks` 计数。
- 所有指标里的"小时""日期""HH:MM"都指目标时区下的值。

### 2.3 归一化事件

公共字段：`k`（类型）、`t`（UTC 毫秒时间戳）、`sid`（会话 ID，子代理已映射为父会话）、`src`（`claude` | `codex`）。`t` 有一个例外：没有偏移、也没有会话时区的记录，扫描时只保留本地墙钟值并标 `tzFallback`，`t` 在生成报告时按目标时区确定（I §5.1.2）。

| `k` | 含义 | Claude 来源 | Codex 来源 | 额外字段 |
| --- | --- | --- | --- | --- |
| `prompt` | 一次人类输入 | `type=user` 且为人工输入（`promptSource=typed` / `origin.kind=human`，非 `isMeta`，非 `<...>` 注入）；子代理文件中的 user 消息不算 | `response_item.message(role=user)` 或 `event_msg.user_message`，去掉环境 / 指令注入，按下方「Codex 人类输入去重」合并同一次输入；子代理文件中的 user 消息不算 | `text`（只在内存中使用，不落盘）、`isSlash` |
| `assistant` | 一条模型回复 | `type=assistant`，按 `message.id` 去重 | `agent_message` / `message(role=assistant)`，按文本去重 | `model`、`usage`（Claude 有，Codex 为空） |
| `usage` | token 用量增量 | （挂在 `assistant` 上） | `event_msg.token_count` 的 `total_token_usage` 差分；无 total 时用 `last_token_usage` | `model`、`usage{input,output,cacheRead,cacheWrite}` |
| `tool` | 一次工具调用 | `assistant.content[].tool_use`，按 `id` 去重 | `function_call` / `custom_tool_call` / `local_shell_call` / `web_search_call`；`custom_tool_call name=exec` 按内层调用拆分（见下方「Codex 工具调用」） | `name`、`cat`（工具大类）、`cmd`（命令族）、`ext`（扩展名）、`officeExts`（办公文档扩展名，见下方） |
| `result` | 工具结果与授权决定 | `user.content[].tool_result` + `permissionDecision` + `toolUseResult` | `function_call_output` / `exec_command_end` / `patch_apply_end` | `ok`、`decision`（§3.6）、`interrupted` |
| `interrupt` | 用户打断 | 文本含 `[Request interrupted by user` | `event_msg.turn_aborted` 且 `reason=interrupted` | — |
| `turn` | 一轮完成及耗时 | `system/turn_duration` | `event_msg.task_complete` | `durationMs` |
| `mode` | 权限 / 计划模式变化 | `permission-mode`、`plan_mode` 附件 | `turn_context.approval_policy` | `mode` |
| `approval_request` | Codex 发起审批请求 | — | `exec_approval_request` / `apply_patch_approval_request` | `name` |

**子代理识别**

| 端 | 判定为子代理文件 | 映射到的父会话 |
| --- | --- | --- |
| Claude | 位于 `<sessionId>/subagents/` 下 | 目录名 `<sessionId>` |
| Codex | `session_meta.payload.thread_source` 为 `"subagent"` 或 `"guardian_review"`，或 `session_meta.payload.source.subagent` 存在。审核线程的 user 消息是内部上下文，不计人类回合 | 优先 `source.subagent.thread_spawn.parent_thread_id`，其次顶层 `parent_thread_id`、`forked_from_id` |

两端统一处理：子代理文件的 `sid` 改写为父会话 ID；每个子代理文件计 1 次 `subagentRuns`；文件中的 user 消息一律不产生 `prompt`；`tool`、`result`、`usage`、`assistant` 事件并入父会话（§3.3 的工具调用、§3.4 的 Tokens 都含子代理）；会话标题只取父会话的。【待实现】

Codex 子代理文件开头会重放父会话的历史：父会话的人类 prompt、回复和工具调用被复制一遍，并带上 fork 时刻的新时间戳。这段重放**整段跳过**，不产生任何事件，否则回合、工具调用、活跃时长都会重复计入。重放与子代理自身记录的分界：优先用 `session_meta.payload.subagent_history_start_ordinal`（确切语义需用本机样本核实）；没有该字段时，以第一条 `inter_agent_communication_metadata` 记录为界；两者都没有时，该文件只计 `subagentRuns`，不并入任何事件（宁可少计，不重复计）。

**Codex 人类输入去重**：同一次输入会同时写成 `response_item.message(role=user)` 与 `event_msg.user_message`（新版还会多一条 `event_msg.item_completed`，`item.type = UserMessage`）。去重范围是同一会话内的同一个 turn（以 `event_msg.task_started` 切分；文件里没有 `task_started` 时，退回"时间差 ≤5 秒"）：规范化文本相同的记录只算一次，取最早的时间戳。不同 turn 里重复说的「继续」「goon」「谢谢」各算一次。`item_completed(UserMessage)` 不作为来源，读到时只参与去重。

**Codex 工具调用**：当前 Codex 常用 `custom_tool_call name=exec` 包一段脚本，在一次调用里批量执行多条 `tools.<name>({...})`。处理规则：

1. 从 `input` 中按正则抽出每个 `tools.<name>(` 调用，各计 1 次 `tool`，`name` 取内层工具名；抽不出任何内层调用时，整次算 1 次 `tool`，`cat = other`。
2. 内层为 `exec_command`（或外层直接是 `function_call name=exec_command` / `function_call name=shell` / `local_shell_call`）时，从命令文本取命令族（§12.1 的规则），再按下表细分 `cat`；表外的命令族记为 `shell`。命令文本的位置见下方「命令文本的来源」。
3. `apply_patch` 内层调用或补丁文本按 `edit` 计。一次补丁只算 1 次 `tool`（§3.3 的工具调用数不随补丁里的文件数变化）；`ext` 取补丁里第一个文件的扩展名；补丁里每个文件的办公文档扩展名都记入 `officeExts`（见下方「办公文档扩展名」）。

**命令文本的来源**【待实现】

| 端 | 调用形式 | 命令文本 |
| --- | --- | --- |
| Claude | `tool_use`（Bash 等 shell 类工具） | `input.command`（字符串） |
| Codex | `function_call name=exec_command`；`exec` 内层的 `tools.exec_command({cmd})` | 参数 `cmd`（字符串）。`exec` 内层是一段脚本源码，只认 `cmd` 的字面量写法：双引号、单引号，或不含 `${` 的反引号模板字符串，按 JS 字符串转义解码；其他写法（变量、拼接、带 `${}` 的模板）视为取不到命令文本：命令族为空，`cat = shell` |
| Codex | `function_call name=shell` | 参数 `command`（数组，按空格拼成一串） |
| Codex | `local_shell_call` | `action.command`（数组，按空格拼成一串）；这类记录没有 `arguments` |

命令文本是以下包装形式（如 `["bash", "-lc", "pandoc a.md -o b.docx"]`）时，先剥掉包装、取其后的脚本文本，再取命令族、找办公文档扩展名：`bash`、`sh`、`zsh` 带 `-lc` 或 `-c`；`pwsh`、`pwsh.exe`、`powershell`、`powershell.exe` 带 `-Command` 或 `-c`；`cmd`、`cmd.exe` 带 `/c`。程序名与参数名不分大小写。例：上面的调用命令族为 `pandoc`，扩展名记 `docx`。

| 命令族 | 归入 `cat` |
| --- | --- |
| `cat` `sed`（不带 `-i`）`head` `tail` `less` `more` `nl` `wc` `jq` | `read` |
| `rg` `grep` `find` `fd` `ls` `tree` `git grep` | `search` |
| `apply_patch`；`sed -i`；输出重定向 `>` / `>>` / `tee` 写文件 | `edit` |
| 其余（`npm` `python` `node` `git` 等） | `shell` |

**判定顺序**（对剥掉包装后的命令文本）：

1. 命令族为 `apply_patch`，或为 `sed` 且带 `-i`（含 `-i.bak` 这类写法）→ `edit`。
2. 引号外有写到文件的输出重定向 → `edit`：`>`、`>>`（含 `1>`、`2>>` 这类带数字的写法）后面是文件名，或管道里有带文件参数的 `tee`。以下不算写文件：复制文件描述符（`2>&1`、`>&2`、`1>&2`），以及丢弃输出（目标为 `/dev/null`、`NUL`、`$null`）。重定向优先于命令族：`cat a > b`、`npm test > log.txt` 都是 `edit`；`npm test 2>&1 | tail -20` 是 `shell`。
3. 其余按上表的命令族归入 `read` 或 `search`；表外的命令族为 `shell`。

命令型 `edit` 的 `ext`：`apply_patch` 按上方「Codex 工具调用」第 3 条取；其余取第 2 步重定向或 `tee` 的目标文件名的扩展名（有多个时取第一个），或 `sed -i` 最后一个参数的扩展名；取不到时为空。

这张表让 §5.2 中依赖 `read` / `search` / `edit` / `shell` 的信号对 Codex 也成立。命令只用于取命令族与扩展名，不保留完整命令（§12.1）。【待实现】

**办公文档扩展名**【待实现】：记在 `tool` 事件的 `officeExts` 字段上（扩展名数组，可为空），§5.2「办公文件」信号用的就是这份记录。

- 来源一：`edit`、`read` 类工具的目标文件（`apply_patch` 取补丁里的每个文件；命令型 `edit` 取上方判定顺序里的目标文件），扩展名属于 `docx doc pptx ppt xlsx xls odt` 之一时记入（例如 Claude 用 Read 打开 `.docx`）。
- 来源二：每一条带命令文本的调用（Claude 的 Bash 等 shell 类工具，Codex 的命令型调用，不论映射后的 `cat` 是什么；来源与包装剥离见上方「命令文本的来源」）里出现以上述扩展名结尾的文件名时记入。匹配方式：不分大小写，按正则 `[^\s"'=<>|;()]+\.(docx|doc|pptx|ppt|xlsx|xls|odt)(?=$|[\s"'|;)&>,])` 查找全部命中，命中的扩展名转小写后记入。因此带引号的文件名（`"季度 汇报.pptx"`）、`-o=b.docx` / `--out=b.docx` 这类写法、通配符 `*.pptx` 都算命中。
- 只记扩展名，不保留命令文本和文件名。同一事件同一扩展名记一次。指标层只取周期内的 `tool` 事件，按会话取并集；并集非空即「办公文件」信号成立，次数不影响打分。
- 来源二记下的扩展名只进 `officeExts`，不写进事件的 `ext`，因此不影响 §5.1 中按 `edit` 事件计算的扩展名占比（命令型 `edit` 的 `ext` 按上方判定顺序取）。

**会话属性 `title`**（不是事件，只用于 §7 的 L1 档）：Claude 取该会话文件里最后一条 `ai-title` 的 `aiTitle`；Codex 取 `session_index.jsonl` 中同一 `id` 的最后一行 `thread_name`。不回退到提示词原文。

**工具大类 `cat`**：`edit`（Edit / Write / MultiEdit / NotebookEdit / apply_patch）、`read`、`search`、`shell`、`web`、`agent`（Task / 子代理）、`plan`（TodoWrite / update_plan）、`mcp`（`mcp__*`）、`other`。

### 2.4 可靠与近似

| 数据 | 置信度 | 说明 |
| --- | --- | --- |
| 会话数、工具调用数、时间戳 | 精确 | 直接计数；只受本地保留策略影响（Claude 默认只保留约 30 天） |
| 人类回合数 | 精确（Claude）/ 近似（Codex） | Codex 没有"人工输入"标志，靠前缀过滤注入文本 + 按 turn 去重（§2.3）；子代理文件的重放历史整段跳过 |
| Codex 工具大类与扩展名 | 近似 | `exec` 包装调用靠正则拆分、命令族映射到大类（§2.3）；脚本写法变化时可能漏拆，漏拆部分记为 `other`，任务分类的工具信号随之变弱 |
| Claude token | 精确 | 同一 `message.id` 多行时各字段取最大值，避免流式重复 |
| Codex token | 近似 | 来自累计值差分；累计值回退时以当前累计值重新起算。**Codex 的 `input_tokens` 已包含 `cached_input_tokens`，必须拆分**（§3.4） |
| 授权决定 | 精确（仅 Claude） | Codex 不持久化审批结果，一律不计，只统计审批请求次数 |
| 打断 | 近似 | Claude 文本标记与工具结果 `interrupted` 在 3 秒内视为同一次 |
| 活跃时长 | 近似 | 由事件间隔推算（§3.5） |
| 花费 | 估算 | 价格表匹配（§4） |
| 任务类型、情绪 | 推断 | 关键词 + 工具信号规则（§5、§3.8） |
| 会话标题 | 原样 | 来自 agent 自己写在本机的标题，FriNight 不额外调用 AI |

### 2.5 数据来源演进（不在 MVP）

| 阶段 | 数据来源 | 状态 |
| --- | --- | --- |
| MVP | 读本机 Claude Code、Codex 的会话目录（§2.1），Windows、macOS、Linux 三端 | 本文范围 |
| 下一步 | 连接 Claude、Codex 账户取数 | 不在 MVP |
| 最终 | 连接用户使用的所有 agent | 不在 MVP |

扩展方式：每个新来源只新增一个适配器，输出 §2.3 的归一化事件与会话属性（`sid`、`src`、`title`、`cwd`）；指标层、视图层、页面与分享图不用改。新来源要在 §2.4 标出各项数据的置信度；没有授权记录的来源按 §6.4 的 Codex 分支处理。`src` 的取值随来源增加。

---

## 3. 指标定义

**通用规则**

- 只统计 `t ∈ 统计周期` 的事件；跨周期的会话只计入周期内的部分。
- 比率分母为 0 → `null`；分母低于最小样本 → 输出数值并标 `lowSample: true`，该比率不上屏。
- 比率以百分数保留 1 位小数存储（如 `84.6`），只供内部使用；上屏的 `pct` 由原始比值直接取整，不从存储值二次舍入（§1.2）。

### 3.0 指标总表

| 指标 | 定义（详见小节） | 分母 | 最小样本 | 置信度 | 使用者 |
| --- | --- | --- | --- | --- | --- |
| 回合 `turns` | 非纯斜杠命令的 `prompt` 数 | — | — | 精确 / 近似 | P1 主数字、分享图主句、人格、情绪分母 |
| 会话 `sessions` | 周期内有事件的主会话数 | — | — | 精确 | P1、分享图 |
| 工具调用 `toolCalls` | `tool` 事件数（含子代理） | — | — | 精确 | P1、分享图备选 |
| Tokens `tokens` | 四桶之和 | — | >0 才上屏 | 精确 / 近似 | P1、分享图 |
| 估算花费 `cost.usd` | 已计价部分之和 | — | 有已计价 token 且金额 >0；未完整计价时注明范围 | 估算 | P1、分享图 |
| 活跃时长 `activeMs` | 跨会话并集，15 分钟断档 | — | — | 近似 | 分享图备选 |
| 活跃天数 `activeDays` | 有 `prompt` 或 `tool` 的自然日数 | — | — | 精确 | 人格、分享图备选 |
| 夜间占比 `nightShare` | 22:00–03:59 的 `prompt + tool` 占比 | `prompt + tool` 事件数 | 分母 ≥ 1 | 近似 | 人格 |
| 自动放行率 `autoApproveRate` | `默认 / D` | D | D ≥ 5 | 精确（仅 Claude） | P4 主数字、分享图、人格 |
| 通过率 `approvalRate` | `(默认+接受+调整) / D` | D | D ≥ 5 | 精确 | 内部 |
| 调整率 `modifyRate` | `调整 / Claude 编辑类结果数` | `editResults` | ≥ 3 | 精确 | 人格 |
| 拒绝率 `rejectRate` | `拒绝 / D` | D | D ≥ 5 | 精确 | 人格 |
| 打断 `interrupts` / `interruptRatePer100` | 打断次数；每百回合打断 | `turns` | `turns` ≥ 10 | 近似 | P4（仅 Codex 分支）、人格 |
| 情绪 `praise` / `criticism` | 表扬、批评计数 | `turns` | 计数：`turns` ≥ 1；比率：`turns` ≥ 10 | 推断 | P4、人格 |
| 最晚收工 `latest` | 各作息日收工时刻中距 05:00 最远者 | — | 至少 1 个回合 | 精确 | P2 |
| 会话活跃时长 `longestSession` | 会话内活跃时长的最大值 | — | 至少 1 个会话 | 近似 | P5 |
| 任务占比 | 各类会话数 / 参与分类的会话数 | `classifiedSessions`（周期内至少有 1 个回合的会话数，§5.1） | ≥ 1 | 推断 | P3、分享图 |
| 项目占比 | 项目回合数 / 总回合数 | `turns` | `turns` ≥ 1 | 精确 | P5 |

### 3.1 回合 `turns`

- 周期内 `prompt` 事件数，且 `isSlash = false`。
- `isSlash`：去空白后整串匹配 `^/[A-Za-z0-9_:-]+$`（如 `/clear`、`/compact`）。带参数的斜杠命令（`/review 帮我看下 PR`）计入回合。
- 纯斜杠命令另计 `slashCommands`，不进入回合、情绪、任务分类、最晚收工。
- 子代理内部的 user 消息（含 Codex 子代理重放的父会话 prompt）不是人类输入，不计入（识别规则见 §2.3）。

### 3.2 会话 `sessions`

- 周期内至少有 1 个事件的主会话数，子代理并入父会话。
- 附带 `subagentRuns`：周期内有事件的子代理文件数，两端都计（内部指标，人格依据用）。

### 3.3 工具调用 `toolCalls`

- 周期内 `tool` 事件数，含子代理内的调用。
- 附带 `toolErrors`：`result.ok = false` 且非拒绝的次数（内部）。

### 3.4 Tokens `tokens`

归一化为四个互不重叠的桶：

| 桶 | Claude | Codex |
| --- | --- | --- |
| `input`（未命中缓存的输入） | `input_tokens` | `input_tokens − cached_input_tokens`（下限 0） |
| `cacheRead` | `cache_read_input_tokens` | `cached_input_tokens` |
| `cacheWrite` | `cache_creation_input_tokens` | 有 `cache_write_input_tokens` 时取它，否则 0 |
| `output` | `output_tokens` | `output_tokens`（`reasoning_output_tokens` 视为其子集，不再相加） |

Codex 两处待核实【待实现】：① `input_tokens` 是否已包含 `cache_write_input_tokens`：若包含，`input` 桶还要再减去它（下限 0）；② `reasoning_output_tokens` 是否总是 `output_tokens` 的子集：新版 `token_count.info` 带 `last_usage_includes_reasoning` 标志，实现前用该标志为 `true` 与 `false` 的样本各核对一次，核实前 Codex `output` 按上表计算并维持「近似」置信度（§2.4）。

- `tokens = input + cacheRead + cacheWrite + output`，上屏的就是这个总数。
- `tokensNoCache = input + output`；`cacheHitRate = cacheRead / (input + cacheRead)`，分母 0 → `null`。两者只在内部使用。
- 没有任何 usage → `tokens = 0`，P1 不出 Tokens 句（§6.1）。

### 3.5 活跃时长 `activeMs` 与相关内部指标

- **活跃时长**：把周期内所有会话的活动事件（`prompt`、`tool`、`result`、`assistant`、`usage`）合并成一条时间线；相邻事件间隔 ≤15 分钟则计入，>15 分钟视为离开不计；每段的首个事件额外计 1 分钟。跨会话取并集，并行开两个会话不会翻倍。
- **活跃天数** `activeDays`：目标时区下至少有 1 个 `prompt` 或 `tool` 的自然日数（0–7）。
- **夜间占比** `nightShare`：`prompt + tool` 事件中，目标时区 22:00–03:59 的占比。
- **高峰小时** `peakHour`：`prompt + tool` 事件最多的小时（并列取较晚者），用于夜行动物的凌晨情境句。

### 3.6 协作四标签与比率（仅 Claude）

对每个 Claude `result` 事件按优先级判定唯一标签：

| 顺序 | 标签 | 判定 | 含义 |
| --- | --- | --- | --- |
| 1 | **拒绝** | `permissionDecision.decision = reject` 且 `source ≠ config`，或结果文本为「The user doesn't want to proceed / User rejected」 | 你说了不 |
| 2 | **调整** | `toolUseResult.userModified = true` | 你同意了，但先动手改过 |
| 3 | **默认** | `permissionDecision.decision = accept` 且 `source = config` | 按你的权限规则或模式自动放行 |
| 4 | **接受** | `permissionDecision.decision = accept` 且 `source` 以 `user` 开头 | 你看过并点了同意 |
| — | （无记录） | 以上都不满足 | 不进入任何分母 |
| — | （规则拦截） | `decision = reject` 且 `source = config` | 单列 `blockedByRule`，不进入四标签 |

记 **`D = 默认 + 接受 + 调整 + 拒绝`**。

| 指标 | 公式 | 最小样本 |
| --- | --- | --- |
| 自动放行率 `autoApproveRate` | **`默认 / D`** | D ≥ 5 |
| 通过率 `approvalRate` | `(默认 + 接受 + 调整) / D` | D ≥ 5 |
| 调整率 `modifyRate` | `调整 / Claude 编辑类（cat=edit）工具结果数` | 分母 ≥ 3 |
| 拒绝率 `rejectRate` | `拒绝 / D` | D ≥ 5 |

- 改口径的理由：P4 同时展示「它直接做 612 次」与「你过目 111 次」，两者相加就是 D。演示数据 `612 / (612 + 88 + 9 + 14) = 612 / 723 = 84.6%`，上屏 `85%`。
- 分子分母都只取 Claude。Codex 的 `result` 即使输出里出现 rejected / denied 也不计入「拒绝」。
- `D = 0`（含只用 Codex）→ 四标签比率全部 `null`，`collaboration.available = false`，P4 走 Codex 分支（§6.4）。
- 混用两端 → 正常计算，`collaboration.scope = "claude-only"`，说明进 `metrics.notes`（§10）。

### 3.7 打断 `interrupts`

- `interrupts` = Claude 文本打断 + Codex `turn_aborted(interrupted)` + Claude 工具结果 `interrupted=true` 中与前两者相距 >3 秒的部分。
- `interruptRatePer100 = interrupts / turns × 100`，保留 1 位小数；`turns = 0` → `null`。
- 两端都计入。对 Claude 用户不上屏，只作人格输入；对 `D = 0` 的用户在 P4 上屏（§6.4）。

### 3.8 情绪：表扬 / 批评 / 中性

- 样本：所有计入回合的 prompt。
- 判定（互斥，按顺序）：
  1. 命中批评词 → **批评**。中文：不对、错了、不行、又错、还是不行、搞错、别这样、停下来、回滚、撤销、重来、没听懂、太差、难用；英文（词边界）：wrong、incorrect、not right、that's not、undo、revert、still broken、didn't work、not working、nope。
  2. 命中表扬词 → **表扬**。中文：完美、太好了、太棒了、厉害、优秀、漂亮、正是我要的、就是这样、谢谢、感谢、辛苦了、好耶；英文：perfect、great、awesome、excellent、nice work、good job、well done、exactly、thanks、thank you、looks good、love it。
  3. 其余（含「好」「继续」「ok」这类短回复）→ **中性**。旧的"简短 / 不理它"信号已取消，并入中性。
- `praiseRate = 表扬 / turns`，`criticismRate = 批评 / turns`，`neutralRate = 中性 / turns`，三者和为 100%。
- 上屏只有表扬、批评两个计数（`turns ≥ 1` 即给出）；比率只给人格规则用，`turns < 10` 时标 `lowSample`。

### 3.9 本周最晚收工 `latest`

1. 只看回合（§3.1 的人类输入），因为页面说的是「你当时正在…」。
2. 每个回合按目标时区归入作息日 `[当天 05:00, 次日 05:00)`。凌晨 02:17 属于前一晚的作息日。
3. 每个有回合的作息日，收工时刻 = 该作息日最后一个回合的时间。
4. 本周最晚收工 = 各作息日收工时刻中距 05:00 最远的那个，比较键 `(当日分钟数 − 300 + 1440) mod 1440`；并列取日期更近的。
5. 输出：`display`（`time` 格式）、`period`（下表）、`activity`、`detail`（§7）；另按 I §5.1 输出 `occurredAt`（UTC ISO）、`localDate`（目标时区自然日）、`timezone`。【待实现】

| 目标时区的小时 | `period` |
| --- | --- |
| 00–04 | 凌晨 |
| 05–07 | 清晨 |
| 08–11 | 上午 |
| 12–13 | 中午 |
| 14–17 | 下午 |
| 18–19 | 傍晚 |
| 20–22 | 晚上 |
| 23 | 深夜 |

- 周期内没有任何回合 → 不输出 P2。
- 例：周四作息日最后一个回合在周五 02:17（比较键 1277），周三作息日最后一个回合在 23:40（比较键 1120）→ 本周最晚收工 = `02:17`、`凌晨`。

### 3.10 会话活跃时长与最长一次会话

- 会话活跃时长：只取该会话（含并入的子代理）在周期内的活动事件，按 §3.5 同样的规则累计（≤15 分钟计入，每段首个事件加 1 分钟）。
- 最长一次会话 = 会话活跃时长最大的会话；并列取回合数多的，再并列取结束时间更近的。挂机过夜不会被算成十几个小时。
- 上屏 `display` 用 `dur` 格式，如「3.2 小时」「45 分钟」。

---

## 4. 花费估算

### 4.1 原则

- 花费 = 按模型名匹配公开价格表 × token 桶，永远是估算。未完整计价时，页面标注「部分估算花费」和计价覆盖率，分享图注明「仅含已计价用量」。
- 价格单位：美元 / 百万 tokens，字段 `input`、`output`，可选 `cacheRead`、`cacheWrite`；缺省时 `cacheRead = input × 0.1`、`cacheWrite = input × 1.25`。
- 用户可用 `--pricing <file.json>` 覆盖或新增条目，覆盖条目优先级最高。
- 匹配不到的模型不编造价格：其 token 照常计入总量，花费标记为未计价。
- 内置价格表在实现时要补齐当时在售的模型（例如 Claude Opus 5.5）。这样 `claude-opus-5-5-official` 去掉渠道后缀后直接按 `claude-opus-5-5` 计价（§4.5 示例 A 第 3 步）；表里没有对应版本时，才退到同系列旧版本的价格。【待实现】

### 4.2 模型名归一化（按顺序执行）

1. 转小写，去首尾空白。
2. 去掉提供方前缀：`anthropic/`、`openai/`、`us.anthropic.`、`eu.anthropic.`、`apac.anthropic.`、`bedrock/`、`vertex_ai/`、`azure/`，以及 ARN 中最后一个 `/` 之前的部分。
3. 去掉部署 / 渠道后缀（重复剥离，直到不再变化）：`-official`、`-latest`、`-preview`、`-exp`、`-beta`、`-azure`、`[1m]`、`@` 及其后内容、`:` 及其后内容（如 `:0`、`-v1:0`）、`-v\d+$`、8 位日期 `-\d{8}$`、`-\d{4}-\d{2}-\d{2}$`。
4. 把 `.` 替换为 `-`（`claude-opus-4.1` → `claude-opus-4-1`）。
5. 旧式 Claude 命名重排为"家族-档位-版本"：`claude-3-5-sonnet` 结构化为 `{vendor: claude, tier: sonnet, version: 3.5}`，与 `claude-sonnet-3-5` 视为同一键。
6. 解析结构：
   - Claude：`vendor=claude`，`tier ∈ {opus, sonnet, haiku}`，`version` 为档位后的数字段（`5-5` → 5.5）。
   - GPT：`vendor=gpt`，`version` 为 `gpt-` 后第一个数字段（`5`、`4.1`），`tier` 为已知变体 `{codex, mini, nano, pro}` 中命中的部分（可组合，如 `codex-mini`），无命中则 `tier=base`。未知变体词（如 `astra`）记入 `unknownVariant`，不参与 tier。
   - o 系列：`vendor=o`，`version` = `o` 后数字，`tier ∈ {base, mini, pro}`。
   - 其他厂商：只保留归一化字符串，只参与第 1、2 级匹配。

### 4.3 六级匹配

| 级别 | 规则 | `priceMatch` |
| --- | --- | --- |
| 1 | 用户覆盖表中原始名或归一化名完全相等 | `override` |
| 2 | 内置表中归一化名完全相等 | `exact` |
| 3 | 结构化等价：vendor + tier + version 相同（忽略 `unknownVariant`） | `alias` |
| 4 | 前缀匹配：内置键是归一化名在 `-` 边界上的前缀，取最长者（禁止任意子串匹配，避免 `o3` 命中 `gpt-4o3x`） | `prefix` |
| 5 | 家族回退：同 vendor + 同 tier 中，取 version ≤ 当前版本的最高版本；不存在则取同 tier 最低版本 | `family-fallback` |
| 6 | 都失败 | `unpriced` |

- 级别 1–3 视为已计价；4 为已计价（近似）；5 为已计价（回退）；6 未计价。
- `cost.confidence`（按顺序，先命中者为准）：没有任何已计价 token → `null`；5 级 token 占总 token >50% → `低`；存在 4 或 5 级 → `中`；已计价 token 全部为 1–3 级 → `高`。6 级（未计价）的 token 不影响这一档，存在 6 级时另记 `partial: true`。

### 4.4 展示门槛

- `cost.displayable = true` 的条件：有已计价 token 且未舍入金额 >0。
- 完整计价 → P1 出「估算花费 **$N**」；分享图可选用 `cost`。
- 有未计价用量 → P1 与分享图出「部分估算花费 **$N**」，金额仅为已计价部分。网页说明 Tokens 覆盖率，分享图注明「仅含已计价用量」；CLI 逐条说明未计价模型（§10.1）。
- 全部未计价或金额为零 → P1 不出花费句，分享图顺延备选。全部未计价的原因由 CLI 打印、写入 `metrics.notes`（§10）。

### 4.5 示例

**示例 A：`claude-opus-5-5-official`**

1. 小写 → `claude-opus-5-5-official`；剥后缀 `-official` → `claude-opus-5-5`。
2. 结构：`{vendor: claude, tier: opus, version: 5.5}`。
3. 级别 1–3：若价格表已收录 `claude-opus-5-5`，按 `exact` 计价，结束。
4. 若未收录：级别 4 无前缀命中；级别 5 在 opus 档中取 ≤5.5 的最高版本。按当前内置表，最高为 `claude-opus-4-1`（$15 / $75）→ `family-fallback`。
5. 计算（假设周用量 input 120,000 / output 30,000 / cacheRead 2,000,000 / cacheWrite 100,000）：
   - input 0.12M × 15 = $1.80
   - output 0.03M × 75 = $2.25
   - cacheRead 2M × 1.5 = $3.00
   - cacheWrite 0.1M × 18.75 = $1.875
   - 合计 $8.925 → 上屏「估算花费 **$8.93**」；`cost.notes`：「claude-opus-5-5-official 暂无报价，按 claude-opus-4-1 价格估算」。

**示例 B：`gpt-6-astra`（Codex）**

1. 归一化 → `gpt-6-astra`；结构 `{vendor: gpt, version: 6, tier: base, unknownVariant: astra}`。
2. 级别 2 无 `gpt-6-astra`；级别 3 查 `gpt` + `base` + `6`，若表中有 `gpt-6` 则按 `alias` 计价。
3. 若无：级别 4 无前缀命中；级别 5 在 `gpt/base` 中取 ≤6 的最高版本 → `gpt-5`（$1.25 / $10 / cacheRead $0.125）→ `family-fallback`。
4. 计算（Codex 原始 `input_tokens` 1,000,000，其中 `cached_input_tokens` 800,000；`output_tokens` 50,000）：
   - input = 1,000,000 − 800,000 = 200,000 → 0.2M × 1.25 = $0.25
   - cacheRead 0.8M × 0.125 = $0.10
   - output 0.05M × 10 = $0.50
   - 合计 $0.85 → 「估算花费 **$0.85**」；`cost.notes`：「gpt-6-astra 暂无报价，按 gpt-5 价格估算」。
   - 若错误地把 `input_tokens` 原值当未缓存输入：1.0M × 1.25 + 0.8M × 0.125 + 0.05M × 10 = $1.85，并把 80 万 token 重复计入总量。这就是 §3.4 要求拆分的原因。

**示例 C：`my-local-llama`** → 级别 1–5 全部失败 → `unpriced`；token 计入总量，花费不计；`cost.unpricedModels = ["my-local-llama"]`。

### 4.6 花费相关字段（内部）

- `cost.usd`：已计价部分之和，保留 4 位小数。
- `cost.pricedTokenShare`：已计价 token / 总 token。
- `cost.models[]`：`{raw, normalized, matchedKey, priceMatch, tokens, usd}`。
- `cost.notes[]`：每个 `family-fallback` / `prefix` / `unpriced` 模型一条：
  - 回退：`{raw} 暂无报价，按 {matchedKey} 价格估算`
  - 前缀：`{raw} 按 {matchedKey} 价格估算`
  - 未计价：`{raw} 暂无报价，未计入花费`

---

## 5. 任务分类（6 类）与上屏约束

任务分类定为 6 类，与任务页饼图的 6 种扇区颜色一一对应。分类版本记为 `tasks.taxonomyVersion = "v1"`。

### 5.1 分类方法

- 一个会话归一个类别。
- 参与分类的会话 = 周期内至少有 1 个回合的会话，数量记为 `classifiedSessions`。没有回合的会话不分类，不进任务页。
- 输入：该会话在周期内的前 3 条非斜杠 prompt（即计入回合的 prompt，§3.1；只在内存中使用）+ 该会话在周期内的工具大类计数、文件扩展名计数、命令族计数。Codex 的 `read` / `search` / `edit` / `shell` 计数按 §2.3 的命令族映射得到。
- **翻译优先**：前 3 条 prompt 命中 `翻译`、`译成`，或以 `translat` 开头的英文词（translate、translation、translating 等，不分大小写），且该会话在周期内没有代码类扩展名（§5.2）的 `edit` 时，直接归「阅读翻译」，置信度 高，不再比较分数。翻译即使产出了新的文稿文件也算阅读翻译；改多语言资源文件这类动了代码类文件的会话不走这条，照常打分。
- 打分：只给前五类打分，「其他」不打分。每个类别分别算，结果为整数。
  - 关键词分：该类第 1 个命中的关键词 +3，第 2 个起每个 +1，关键词分在同一类内最多 +4。同一个词重复出现只算一次。中文关键词按子串匹配（其中的英文字母不分大小写）；英文关键词不分大小写、按词边界匹配。
  - 信号分：§5.2 每条信号标了 [强 +2] 或 [弱 +1]，成立一条加一次。
  - 扩展名占比（如「≥50%」）的分母 = 该会话中带扩展名的 `edit` 事件数；分母为 0 时该信号不成立。
- 归类与置信度（覆盖所有整数分）：

| 最高分 | 与第二名的差 | 结果 |
| --- | --- | --- |
| ≥5 | ≥2 | 归最高分类别，置信度 高 |
| ≥5 | <2 | 归最高分类别，置信度 中 |
| 3–4 | 任意 | 归最高分类别，置信度 中 |
| 2 | 任意 | 归最高分类别，置信度 低 |
| <2 | 任意 | 归「其他」，置信度 低 |

- 最高分并列时，按下面两步定：
  1. 并列的类别里有「写代码」，且该会话在周期内至少有 1 次代码类扩展名（§5.2）的 `edit` → 归「写代码」。动手改了代码，就不算只读或只讨论。
  2. 否则取范围更专门的类别：办公文档 ＞ 写作 ＞ 讨论 ＞ 阅读翻译 ＞ 写代码。
- 纯对话会话归「讨论」：基本不动工具（至多 2 次调用，且没有编辑、命令、联网）、又没有命中任何关键词时，「讨论」的两条弱信号各 +1，合计 2 分，归「讨论」（置信度 低）。工具用得更多、但五类都不到 2 分的会话归「其他」。
- 关键词表与信号阈值是整套规则里最需要用真实会话校准的部分。校准只改 §5.2，不影响页面、分享图和字段契约。

### 5.2 六个类别

| # | ID | 标签 | 属于这一类 | Prompt 关键词（中 / 英） | 工具 / 文件 / 命令信号 |
| --- | --- | --- | --- | --- | --- |
| 1 | `coding` | 写代码 | 新功能、修 bug、重构、测试、代码评审；界面与样式；部署、CI/CD、环境与配置；数据清洗、统计、SQL、Notebook | 实现、新增、修复、报错、重构、测试、接口、函数、组件、编译、设计、界面、样式、配色、布局、原型、视觉、图标、部署、上线、服务器、环境、配置、安装、日志、端口、数据、统计、分析、清洗、图表、查询、指标、可视化 / implement, fix, bug, error, refactor, test, function, component, compile, PR, design, UI, UX, layout, style, css, mockup, figma, icon, deploy, server, docker, kubernetes, k8s, ci, nginx, env, install, ssh, data, analyze, dataset, query, sql, chart, plot, pandas, metric | 代码类编辑 [强 +2]：`edit` 调用 ≥2，且带扩展名的 `edit` 中代码类扩展名占 ≥50%；开发命令 [强 +2]：命令族出现 `npm pnpm yarn cargo go make pytest jest vitest gradle mvn docker kubectl helm terraform` 之一；通用运行命令 [弱 +1]：命令族出现 `python node jupyter duckdb sqlite3 psql ssh systemctl brew apt winget` 之一 |
| 2 | `reading` | 阅读翻译 | 读代码 / 文档 / 论文、总结、解释、**翻译**、润读外文材料；技术选型、竞品对比、查资料、弄懂一个概念或原理 | 解释、看看、读一下、总结、翻译、译成、这段什么意思、梳理、调研、对比、选型、哪个好、有没有、为什么、原理、最佳实践 / explain, summarize, translate, translation, what does, walk me through, TL;DR, research, compare, vs, which is better, best practice, why, how does | 只读不改 [强 +2]：`read` + `search` ≥3 且 `edit = 0`；联网查资料 [强 +2]：`web` ≥2；不动手 [弱 +1]：`edit = 0` 且 `shell = 0` |
| 3 | `discussion` | 讨论 | 方案讨论、观点交流、头脑风暴、请它给意见；拆任务、定计划、排期、架构讨论；不动手的闲聊与泛泛问答 | 讨论、你觉得、怎么看、聊聊、想法、思路、头脑风暴、利弊、优缺点、意见、方案、计划、规划、拆解、排期、需求、路线图、架构 / discuss, what do you think, opinion, thoughts, brainstorm, pros and cons, should I, plan, roadmap, spec, PRD, breakdown, milestone, architecture | 只做计划 [强 +2]：进入过计划模式（该会话在周期内有 `mode = plan` 的 `mode` 事件，§2.3）且 `edit` ≤1；几乎不用工具 [弱 +1]：该会话在周期内的 `tool` 事件 ≤2；纯对话 [弱 +1]：`edit = 0` 且 `shell = 0` 且 `web = 0` |
| 4 | `office` | 办公文档 | Word、PPT、Excel 的生成与修改，格式转换，报表模板 | 幻灯片、汇报、表格、公式、透视表、排版、导出 PDF / word, docx, slides, powerpoint, ppt, pptx, excel, xlsx, spreadsheet, pivot | 办公文件 [强 +2]：该会话出现过办公文档扩展名（来源见 §2.3）；转换工具 [强 +2]：命令族出现 `pandoc libreoffice soffice` 之一 |
| 5 | `writing` | 写作 | 文章、博客、文案、邮件正文、README / 技术文档、周报、演讲稿 | 写一篇、文案、润色、改写、扩写、标题、文档、周报 / write, draft, rewrite, polish, blog, copy, essay, docs, readme | 文稿编辑 [强 +2]：带扩展名的 `edit` 中 `md mdx txt rst tex` 占 ≥50% |
| 6 | `other` | 其他 | 文件整理、批量重命名、邮件 / 日程等个人事务；动了工具但判不出类别的会话 | — | 不打分：前五类最高分 <2 时归入 |

- 代码类扩展名：`js ts tsx jsx py go rs java kt swift c cpp cs rb php vue html css scss less svg sql ipynb r yml yaml toml ini conf tf sh ps1 json`。
- 办公文档扩展名：`docx doc pptx ppt xlsx xls odt`。
- 「只做计划」信号只对 Claude 生效：Codex 的会话文件里没有计划模式的记录。

**与 v0.2 候选类别的对照**（以后要拆细时参考）

| 定稿类别 | 并入的候选类别 |
| --- | --- |
| 写代码 | 写代码、设计、运维、数据 |
| 阅读翻译 | 阅读翻译、调研 |
| 讨论 | 讨论、规划，以及不动工具的纯对话 |
| 办公文档 | 办公文档 |
| 写作 | 写作 |
| 其他 | 事务、判不出类别的会话 |

页面最多 6 片的约束一直有效：以后要把某一类拆出来（例如把「设计」从「写代码」里拆开），就得同时合并掉另一类，或者给页面增加扇区颜色。

### 5.3 上屏约束

- 只输出会话数 ≥1 的类别，饼图有 1–6 片，不会超过 6 片。
- 排序：按会话数降序；会话数相同按 §5.2 表中顺序（写代码、阅读翻译、讨论、办公文档、写作）；「其他」永远排在最后。
- `value` = 会话数；`display` = `pctLR`（§1.3）；`sessionDisplay` =「{n} 个会话」。
- 页面固定列出前三名；第 4 名以后只能通过饼图扇区查看【原型已有】。
- 标签不超过 4 个汉字；不得含 `/ \ ~ @ :`（分享图的敏感检查会拦截整张图）。六个标签都满足。

---

## 6. 六页内容脚本

通用约定：

- 每页的固定标题、句式框架、按钮都写死在 Web 层，原文见 §6.8；生成端只给数据文案（数字、单位、标签、时间段、活动摘要、任务详情、项目名、人格名、短标语、一句话）。字段契约见 I §3。
- 每个场景带 `id` 与 `title`；`title` 不显示，只作导航圆点的无障碍名称（§6.8）。
- 页面不做任何指标计算；某个槽位的数据缺失时，按本节"降级"处理，不找替补、不出说明文字。
- 页眉字标与「演示数据」小字对六页相同，见 §6.8。

### 6.1 P1 规模（`scale`）

**这一页只讲一个事实：这 7 天你和 agent 一共来回了多少个回合。**

| 位置 | 上屏内容（粗体放大） | 取数 | 字段 | 状态 |
| --- | --- | --- | --- | --- |
| 标题 | 这一周 | 固定 | — | 【原型已有】 |
| 主数字 | **293** 个回合 | `turns`，`int` | `hero.display`、`hero.unit`（固定「个回合」） | 【原型已有】 |
| 第 1 句 | 本周活跃主会话 **24** 个 | `sessions`，`int` | `stats[key=sessions].display` | 【原型已有】 |
| 第 2 句 | 调用了 **1,862** 次工具 | `toolCalls`，`int` | `stats[key=toolCalls].display` | 【原型已有】 |
| 第 3 句 | 消耗了 **2050** 万 Tokens（「万」属于后面的小字，不放大） | `tokens`，`tokens` 格式 | `stats[key=tokens].display` + `.unit` | 【原型已有】 |
| 第 4 句 | 估算花费 **$41.29** | `cost.usd`，`usd` | `stats[key=cost].display` | 【原型已有】 |
| 左下角 | 11月14日 – 11月20日 | `rangeLabel` | `meta.range.label` | 【原型已有】 |

**数据来源**：§3.1–§3.4、§4。

**降级**

| 情况 | 输出 |
| --- | --- |
| `tokens = 0` | `stats` 里不放 `tokens`，第 3 句不出 |
| 花费不满足 §4.4 | `stats` 里不放 `cost`，第 4 句不出 |
| 空周 | `hero = {display: "0", unit: "个回合"}`，`stats: []`；页面只剩「这一周 0 个回合」和日期 |
| 其他 | 四句顺序固定为会话 → 工具调用 → Tokens → 估算花费；缺哪句就不出哪句 |

### 6.2 P2 节奏（`rhythm`）

**这一页只讲一个事实：这周你最晚一次收工是几点，当时在干什么。**

| 位置 | 上屏内容 | 取数 | 字段 | 状态 |
| --- | --- | --- | --- | --- |
| 标题 | 本周最晚收工 | 固定 | — | 【原型已有】 |
| 钟面上方小字 | 凌晨 | §3.9 时间段 | `latest.period` | 【原型已有】 |
| 钟面数字 | **02:17** | §3.9，`time` | `latest.display` | 【原型已有】 |
| 小标题 | 你当时正在{activity} | §7 | `latest.activity` | 【原型已有】（取数【待实现】） |
| 说明段 | {detail} | §7 | `latest.detail` | 【原型已有】（取数【待实现】） |
| 时间溯源 | 不上屏 | §3.9 | `latest.occurredAt`、`latest.localDate`、`latest.timezone` | 【待实现】 |

例（L1 档）：「你当时正在处理「调整分享图的排版」」+「这次会话从 23:41 聊到 02:17，共 18 个回合，主要在改文件。」
例（L0 档）：「你当时正在写代码」+ 同一句 `detail`。

**数据来源**：§3.9、§7。

**降级**

| 情况 | 输出 |
| --- | --- |
| 周期内没有回合 | 不输出该场景 |
| `activity` 缺失 | 页面显示固定兜底句「这次会话暂时没有内容摘要。」（生成端按 §7 总能给出 L0，正常情况下不会走到这里） |
| `detail` 缺失 | 只显示小标题 |

### 6.3 P3 任务（`tasks`）

**这一页只讲一个事实：这周你主要让 agent 干哪几类事。**

| 位置 | 上屏内容 | 取数 | 字段 | 状态 |
| --- | --- | --- | --- | --- |
| 标题 | 这周都在做什么 | 固定 | — | 【原型已有】 |
| 饼图 | 每片一个类别，角度 = 会话数；第一片占比 >18% 时片内写 **46%** | §5 | `pie[i].value`、`pie[i].display` | 【原型已有】 |
| 前三名列表 | 01 · 写代码 **46%**；02 · 阅读翻译 **17%**；03 · 办公文档 **17%** | §5.3 | `pie[0..2].label`、`.display` | 【原型已有】 |
| 展开详情 | `11 个会话` 与 `{detail}` 两段，中间没有分隔符；手机布局上下排列，PC 布局左右并排 | §5.3、§7 | `pie[i].sessionDisplay`、`pie[i].detail` | 【原型已有】（`detail` 取数【待实现】） |
| 第 4 名以后 | 选中扇区时在列表下方显示该项标签、占比与详情 | 同上 | 同上 | 【原型已有】 |

第一名默认展开；悬停、聚焦、点击或方向键选择扇区时，对应行高亮并展开。

例：L0 `detail` =「共 160 个回合，主要在改文件和跑命令。」；L1 `detail` =「包括「搭建周报页面」「补齐分享图导出和移动端样式」等」。

**数据来源**：§5、§7。

**降级**

| 情况 | 输出 |
| --- | --- |
| 所有 `value` 为 0 | 页面固定显示「还没有任务记录」（正常情况下非空周不会出现） |
| 只有 1 类 | 饼图一整圆，列表一行 |
| 全部无法判定 | 一片「其他」 |
| `detail` 缺失 | 页面固定兜底「暂无更多记录」 |

### 6.4 P4 协作（`together`）

**这一页只讲一个事实：你把多少操作直接放手给 agent，以及你对它说了多少好话和重话。**

**Claude 分支（D ≥ 1）**

| 位置 | 上屏内容 | 取数 | 字段 | 状态 |
| --- | --- | --- | --- | --- |
| 标题 | 你定方向，它来执行 | 固定 | — | 【原型已有】 |
| 主数字 | **85%** 自动放行 | `autoApproveRate`，`pct` | `ratio.rightText` | 【原型已有】 |
| 第 1 行 | 它直接做 **612** 次 | 默认次数 | `split.right = {label: "它直接做", display: "612"}` | 【原型已有】 |
| 第 2 行 | 你过目 **111** 次 · 调整 **9** · 拒绝 **14** | 接受 + 调整 + 拒绝；调整；拒绝 | `split.left = {label: "你过目", display: "111", sub: "调整 9 · 拒绝 14"}` | 【原型已有】 |
| 第 3 行 | 表扬 **21** 次 · 批评 **12** 次 | §3.8 | `sentiment.counts = {praise: 21, criticism: 12}` | 【原型已有】 |

**Codex 分支（D = 0，含只用 Codex）**

原型只演示过有授权记录的样子，这个分支还没有在页面上看过。下表沿用同一套句式，只换标签与数字，页面代码不用改。

| 位置 | 上屏内容 | 取数 | 字段 |
| --- | --- | --- | --- |
| 主数字 | 不显示 | — | `ratio: null` |
| 第 1 行 | 它请你审批 **N** 次（审批请求 >0 时） | `approvalRequests` | `split.right = {label: "它请你审批", display}`；为 0 时 `split.right: null` |
| 第 2 行 | 你打断它 **N** 次 · 每百回合 **x** 次；回合不足 10 个时为「你打断它 **N** 次 · 共 **X** 个回合」 | `interrupts`；`interruptRatePer100`，`per100`；`turns` | `split.left = {label: "你打断它", display, sub}`；`sub` 见下方降级表 |
| 第 3 行 | 表扬 **N** 次 · 批评 **N** 次 | §3.8 | `sentiment.counts` |

**数据来源**：§3.6–§3.8。

**降级**

| 情况 | 输出 |
| --- | --- |
| `1 ≤ D < 5` | `ratio: null`，主数字不显示；两行计数照常 |
| `split.left.sub` | 必须是非空字符串，否则页面会剩一个孤立的「·」 |
| Codex 分支的 `sub` | `turns ≥ 10` →「每百回合 {x} 次」；`1 ≤ turns < 10` →「共 {turns} 个回合」（`interruptRatePer100` 低于最小样本，§3.0，不上屏）；`turns = 0` → 不给 `split.left` |
| `turns = 0` | 不给 `sentiment`；Codex 分支不给 `split.left` |
| 三项（主数字、两行计数、情绪）全部为空 | 不输出该场景 |
| 混用两端且 D ≥ 1 | 走 Claude 分支，Codex 的打断与审批请求不上屏 |
| 混用两端但 D = 0（Claude 没有任何授权记录） | 走 Codex 分支（§3.6），打断次数含两端 |

### 6.5 P5 项目（`work`）

**这一页只讲一个事实：这周的回合主要花在了哪几个项目上。**

| 位置 | 上屏内容 | 取数 | 字段 | 状态 |
| --- | --- | --- | --- | --- |
| 标题 | 这一周的项目 | 固定 | — | 【原型已有】 |
| 表头 | 项目 / 对话回合 / 占比 | 固定 | — | 【原型已有】 |
| 表格行（≤4） | frinight · **182** · **62%** | 按回合数取前 4 个项目；回合数 `int`；占比 = 项目回合 / 总回合，`pct` | `projects[i].name`、`.alias`、`.turnsDisplay`、`.display` | 【原型已有】 |
| 最长会话 | 最长一次会话 **3.2** 小时（只放大数字，「小时」「分钟」属于后面的小字） | §3.10，`dur` | `highlights[id=longest].display` | 【原型已有】 |
| 开关 | 隐藏项目名（默认不勾选） | 固定 | `meta.redact.locked` | 【原型已有】 |

- 第一行为主项目。占比不合并"其他"行，各行相加可以小于 100%。演示数据 182 / 63 / 48 回合占总 293 回合的 62% / 22% / 16%。
- 排序：回合数降序 → 会话数降序 → 名称字典序。
- `alias` 按全部项目的排名给出「项目 A」「项目 B」…（第 27 个起写「项目 27」）。
- 开关只在当前标签页生效；CLI `--redact` 时 `name` 也写别名，且 `meta.redact.locked = true`，开关强制勾选并禁用。

**数据来源**：§2.1 路径归一化、§3.1、§3.10。

**降级**

| 情况 | 输出 |
| --- | --- |
| 只有一个项目 | 一行，占比 100% |
| 没有工作目录信息 | 项目名「未知项目」 |
| 没有可计算的会话 | 不给 `highlights`，不出最长会话行 |
| 回合数为 0 的项目 | 不进表格 |

### 6.6 P6 画像（`you`）

**这一页只讲一个事实：用一个名字概括你这周和 agent 的相处方式。**

| 位置 | 上屏内容 | 取数 | 字段 | 状态 |
| --- | --- | --- | --- | --- |
| 图形 | 人格图形 | §8 | `persona.id`（10 个之一，未知按 `steady`） | 【原型已有】 |
| 小字 | 这周的你是 | 固定 | — | 【原型已有】 |
| 人格名 | 甩手掌柜 | §8.2 | `persona.name` | 【原型已有】 |
| 短标语 | 方向你来定，执行交给它。 | §8.3 | `persona.taglineShort` | 【原型已有】 |
| 一句话按钮 | 我来定方向，它来把事情做完。 | §8.5 | `wish.text`；浏览器内改过则读 `localStorage[wish.storageKey]` | 【原型已有】 |
| 恢复默认 | 恢复默认（仅改过时出现） | 固定 | — | 【原型已有】 |
| 主按钮 | 生成分享图 ↗ | 固定 | `report.share` 为 `null` 时禁用 | 【原型已有】 |

- `persona.tagline`（长标语）继续输出，但页面与分享图都不显示。
- 人格依据不上屏。

**数据来源**：§8。

**降级**

| 情况 | 输出 |
| --- | --- |
| 空周 | 人格「休息中」，`share: null`，主按钮禁用 |
| `taglineShort` 缺失 | 不显示短标语行 |
| `wish.text` 缺失 | 页面兜底「下周见。」（生成端总会给出） |

### 6.7 场景组合

| 情况 | `scenes` |
| --- | --- |
| 正常 | `scale`、`rhythm`、`tasks`、`together`、`work`、`you` |
| 空周 | `scale`、`you` |
| 有事件但 0 个回合（`turns = 0` 且 `sessions ≥ 1`） | `scale`、`together`（若 §6.4 有可显示内容）、`you` |

**有事件但 0 个回合**（例如只有子代理活动、只有斜杠命令，或会话里只有工具记录）单独规定如下：

| 项 | 输出 |
| --- | --- |
| P1 | `hero.display = "0"`；`stats` 按 §6.1 照常给出（会话、工具调用、Tokens、花费） |
| P2 | 不输出（没有回合就没有最晚收工） |
| P3 | 不输出：没有回合的会话不参与分类（§5.1），`classifiedSessions = 0` |
| P4 | 按 §6.4 降级：Claude 分支只要 D ≥ 1 就有两行计数；Codex 分支只在有审批请求时有第 1 行；情绪行不出。三项都空则不输出 |
| P5 | 不输出：项目占比的分母是 `turns`，为 0 时无法计算；I §3.1 要求 `projects` 至少 1 项 |
| P6 | 人格固定为 `steady`（§8.2 第 1 步）；一句话按 §8.5 照常选取 |
| 分享图 | `share: null`，与空周相同；「生成分享图」按钮禁用 |

圆点数量随场景数变化【原型已有】。

### 6.8 固定文案表

以下原文写死在 Web 层（`web/index.html`、`web/app.js`、`web/share.js`），本表是它们的唯一措辞出处。`{}` 内为数据。

**页面框架**

| 位置 | 原文 |
| --- | --- |
| 浏览器标题（加载后） | `FriNight · {meta.range.label}` |
| 浏览器标题（加载前） | `FriNight · 这一周` |
| 页面描述 | `FriNight，你和 Agent 的这一周。` |
| 跳转链接 | `跳到周报` |
| 导航区无障碍名称 | `场景导航` |
| 页眉字标 | `✳ FriNight` |
| 演示数据小字 | `演示数据` |
| 未启用脚本 | `请启用 JavaScript 查看周报。` |
| 未知场景 | `暂无内容` |

**场景 `title`**（由生成端写入，导航圆点的无障碍名称，不显示）：`规模`、`节奏`、`任务`、`协作`、`项目`、`画像`。

**六页标题与句式框架**

| 场景 | 原文 |
| --- | --- |
| P1 标题 | `这一周` |
| P1 主数字单位缺省 | `个回合` |
| P1 句式 | `本周活跃主会话{N}个`、`调用了{N}次工具`、`消耗了{N}{unit} Tokens`、`估算花费{N}`（未完整计价时为「部分估算花费」） |
| P2 标题 | `本周最晚收工` |
| P2 句式 | `你当时正在{activity}` |
| P2 兜底 | `这次会话暂时没有内容摘要。` |
| P3 标题 | `这周都在做什么` |
| P3 空状态 | `还没有任务记录` |
| P3 详情兜底 | `暂无更多记录` |
| P3 饼图无障碍名称 | `任务占比，选择扇区查看详情`；扇区 `{label} {display}，查看详情` |
| P3 读屏播报 | `{label} {display}，{sessionDisplay}。{detail}` |
| P4 标题 | `你定方向，它来执行` |
| P4 主数字单位 | `自动放行` |
| P4 句式 | `{right.label}{N}次`、`{left.label}{N}次 · {left.sub}`、`表扬{N}次 · 批评{N}次` |
| P5 标题 | `这一周的项目` |
| P5 表头 | `项目`、`对话回合`、`占比` |
| P5 表格无障碍标题 | `各项目的对话回合及占比` |
| P5 句式 | `最长一次会话{display}` |
| P5 开关 | `隐藏项目名` |
| P6 小字 | `这周的你是` |
| P6 按钮 | `生成分享图 ↗`、`恢复默认` |
| P6 一句话按钮无障碍名称 | `编辑一句话` |
| P6 一句话兜底 | `下周见。` |

**编辑一句话对话框**

| 位置 | 原文 |
| --- | --- |
| 标题 | `留给下周的一句话` |
| 输入框无障碍名称 | `你的一句话` |
| 计数 | `{n} / 40` |
| 超长提示 | `最多写 40 个字。` |
| 按钮 | `保存` |
| 关闭按钮 | `×`（无障碍名称 `关闭`） |
| 保存后提示 | `已保存` |

**分享弹窗**

| 位置 | 原文 |
| --- | --- |
| 标题 | `留住这一周` |
| 关闭按钮 | `×`（无障碍名称 `关闭分享窗口`） |
| 生成中 | `正在生成…` |
| 按钮 | `下载 PNG`、`复制图片`（浏览器支持复制图片时才出现） |
| 下载文件名 | `frinight-{generatedDate}.png` |
| 预览图替代文字 | `FriNight 本周回顾分享图预览` |
| 复制成功 | `图片已复制。` |
| 复制失败 | `浏览器未允许复制，请下载 PNG。` |
| 一句话被替换 | `这句话含有路径或项目名，分享图已使用默认句。` |

**错误提示**

| 场景 | 原文 |
| --- | --- |
| 页面无法打开（标题） | `暂时无法打开周报` |
| 页面无法打开（原因） | `无法读取报告，请刷新后重试。` / `报告版本不匹配，请重新生成报告。` / `这份报告缺少场景内容。` |
| 页面重试按钮 | `重试` |
| 分享图无法生成（标题） | `暂时无法生成分享图` |
| 分享图无法生成（原因） | `无法读取分享数据，请刷新后重试。` / `分享数据格式不匹配。` / `分享图检查未通过，已阻止生成。` / `浏览器不支持生成图片` / `图片生成失败` |

**分享图里的固定小字**

| 位置 | 原文 |
| --- | --- |
| 主句上方 | `这一周` |
| 统计句前后缀 | `本周活跃主会话` … `个`；`消耗了` … `Tokens`；`自动放行` … `的操作`；花费以 `label` 为前缀（「估算花费」或「部分估算花费」）；`调用了` … `次工具`；`活跃时长` …；其他 key 以 `label` 为前缀、无后缀 |
| 任务区标题 | `这周在做什么`（与任务页标题「这周都在做什么」不同，是有意保留的） |
| 人格区标题 | `这周的你是` |
| 一句话外框 | `「{wish}」` |
| 页脚左 | `FriNight`（演示数据时为 `FriNight · 演示数据`） |

**临时预览栏**（只用于打磨期，不属于产品文案）：`临时预览`、`自动`、`手机`、`PC`，无障碍名称 `临时布局预览`。

---

## 7. 活动摘要：「你当时正在…」与任务详情

### 7.1 两档来源

两档都不调用 AI。

| 档位 | 名称 | 用到的数据 | 默认 |
| --- | --- | --- | --- |
| L1 | `titles` | agent 自己写在本机的会话标题（§2.3 `title`） | **默认档** |
| L0 | `facts` | 纯统计：任务类别、回合数、时间、工具大类 | 兜底档，总能给出 |

- 每一条内容（`latest.activity`、`latest.detail`、每个 `pie[i].detail`）独立降级：标题拿不到或没通过清洗，就退回 L0（`latest.activity` 用动作短语，其余用统计句，§7.2），不影响其他条。
- CLI `--redact` 锁定脱敏（标题可能带项目名）或 `--summary facts` 时，一律用 L0。
- 生成端在 `metrics.summary` 记录每条实际用了哪一档。
- 活动摘要与任务详情只进 `report.json` 的场景字段，**永远不进 `share.json`**。

### 7.2 L0 模板（纯统计）

**`latest.activity`**：最晚收工那个回合所在会话的任务类别 → 动作短语。

| 类别 | 动作短语 | 页面效果 |
| --- | --- | --- |
| 写代码 | 写代码 | 你当时正在写代码 |
| 阅读翻译 | 读资料 | 你当时正在读资料 |
| 讨论 | 和它讨论问题 | 你当时正在和它讨论问题 |
| 办公文档 | 做文档和表格 | 你当时正在做文档和表格 |
| 写作 | 写东西 | 你当时正在写东西 |
| 其他 | 和它一起忙活 | 你当时正在和它一起忙活 |

**`latest.detail`**：只看该会话在最晚收工那个作息日内的部分。

| 条件 | 模板 |
| --- | --- |
| 回合 ≥2 且有工具调用 | `这次会话从 {首个回合 HH:MM} 聊到 {最后一个回合 HH:MM}，共 {n} 个回合，主要在{工具短语}。` |
| 回合 ≥2 且没有工具调用 | `这次会话从 {HH:MM} 聊到 {HH:MM}，共 {n} 个回合。` |
| 回合 = 1 且有工具调用 | `这次会话只聊了 1 个回合，主要在{工具短语}。` |
| 回合 = 1 且没有工具调用 | `这次会话只聊了 1 个回合。` |

**`pie[i].detail`**：只看该类别全部会话在周期内的部分。

| 条件 | 模板 |
| --- | --- |
| 有 ≥2 种工具大类 | `共 {n} 个回合，主要在{工具短语1}和{工具短语2}。` |
| 只有 1 种 | `共 {n} 个回合，主要在{工具短语1}。` |
| 没有工具调用 | `以对话为主，没有动用工具。` |

**工具短语**：按该范围内工具大类的调用次数降序取，并列按下表顺序。

| `cat` | edit | read | search | shell | web | agent | plan | mcp | other |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 短语 | 改文件 | 读文件 | 搜索代码 | 跑命令 | 联网查资料 | 调用子代理 | 列计划 | 调用外部工具 | 调用工具 |

**例句**

- `latest`：「你当时正在写代码」+「这次会话从 23:41 聊到 02:17，共 18 个回合，主要在改文件。」
- `pie`：「共 160 个回合，主要在改文件和跑命令。」；阅读翻译类只读不写时：「共 48 个回合，主要在读文件和联网查资料。」

### 7.3 L1 模板（会话标题）

**标题来源**：Claude 会话文件中最后一条 `ai-title.aiTitle`；Codex `session_index.jsonl` 中同 `id` 的最后一行 `thread_name`。不回退到提示词原文。

**标题清洗**（按顺序）：

1. 去首尾空白；把换行与连续空白压缩成一个空格。
2. 去掉首尾成对的引号或书名号（`「」`、`“”`、`""`、`''`、`《》`），避免嵌套。
3. 去掉结尾标点：`。．.！!？?，,；;：:、…~～`。
4. 敏感模式检查，命中任一项即视为没有标题（都是子串匹配，不看词边界；除注明外按原文大小写匹配）：
   - 路径：含 `\`；含 `~/`；匹配 `[A-Za-z]:[\\/]`；任一不含空白的片段里有 ≥2 个 `/`（如 `a/b/c`）。
   - URL：含 `http://`、`https://`、`www.`（不分大小写）。
   - 密钥：含 `sk-`、`ghp_`、`github_pat_`、`AKIA`、`xoxb-`、`xoxp-`；≥32 位十六进制串；JWT 三段式。
   - 邮箱：匹配 `\S+@\S+\.\S+`。
5. 按字符（码点）截断：活动摘要里的标题最多 20 个字符，任务详情里的每个标题最多 16 个字符；超出时保留前 N−1 个字符并加「…」，总长不超过 N。
6. 清洗后为空 → 视为没有标题。

**`latest.activity`** =「处理「{标题}」」，页面呈现为「你当时正在处理「{标题}」」。`latest.detail` 仍用 L0 模板。

**`pie[i].detail`**：取该类别中回合数最多、且有可用标题的至多 2 个会话。会话按周期内回合数降序排；回合数相同时最后一个回合较近者在前，再相同按会话 ID 字典序。依次取用，清洗后标题与已取标题完全相同的跳过，取满 2 个为止；下表的「有 1 个 / 2 个标题」指取到的不同标题数。

| 条件 | 模板 |
| --- | --- |
| 有 1 个标题，类别会话数 <3 | `「{t1}」` |
| 有 1 个标题，类别会话数 ≥3 | `包括「{t1}」等` |
| 有 2 个标题，类别会话数 = 2 | `包括「{t1}」和「{t2}」` |
| 有 2 个标题，类别会话数 ≥3 | `包括「{t1}」「{t2}」等` |
| 没有可用标题 | 退回 L0 |

**例句**

- 标题「调整分享图的排版」→ 「你当时正在处理「调整分享图的排版」」。
- 标题「把周报分享图改成手机端尺寸并检查导出效果啦」（21 字）→ 截断为「把周报分享图改成手机端尺寸并检查导出效…」→「你当时正在处理「把周报分享图改成手机端尺寸并检查导出效…」」。
- 写代码类 11 个会话，最多回合的两个标题为「搭建周报页面」「补齐分享图导出和移动端样式」→「包括「搭建周报页面」「补齐分享图导出和移动端样式」等」。
- 标题「修复 /home/a/app/src 的报错」命中路径 → 该条退回 L0。

### 7.4 后续扩展：AI 摘要（不在第一版）

- 第一版不提供 AI 摘要，不调用任何 AI。CLI 的 `--summary ai` 只是保留位（I §5.2）。
- 以后需要优化、引入 AI 摘要时，遵守以下约束：
  - 只在用户显式开启时运行；默认关闭；`--redact` 时不可开启。
  - `activity`：≤14 个汉字的动词短语，不带主语（页面已有「你当时正在」）。
  - `detail`：≤40 个汉字。
  - 不得出现路径、密钥、人名；输出仍要过 §7.3 第 4 步的敏感检查，不通过则退回会话标题或统计句。
- 原型演示数据里的摘要文字（如「调整分享图的排版」「把导出的长图和手机页面对齐，检查文字与数字的间距。」以及各类任务详情）是手写的演示文字。第一版实际产出的样子见 §7.2、§7.3 的例句。

### 7.5 逐条降级顺序

```text
latest.activity : 会话标题 → 动作短语
latest.detail   : 统计句
pie[i].detail   : 会话标题 → 统计句
--redact 或 --summary facts : 一律用动作短语与统计句
都拿不到（只可能出现在旧数据里） : 页面兜底「这次会话暂时没有内容摘要。」「暂无更多记录」
```

---

## 8. 人格与一句话

### 8.1 输入

`autoApproveRate`（**已改为 `默认 / D`**）、`approvalRate`、`modifyRate`、`rejectRate`、`D`、`editResults`、`interruptRatePer100`、`nightShare`、`activeDays`、`praiseRate`、`criticismRate`、`praise`、`criticism`、`turns`、`sessions`、`subagentRuns`、`latest.display`。

### 8.2 判定流程

1. 空周 → `resting`；有事件但 `turns = 0`，或 `turns` 在 1–4 之间 → `steady`。
2. 逐个检查下表 8 个人格的触发条件（含最小样本），得到候选集合。
3. 候选按 `score` 降序；`score` 相同按表中顺序。
4. 无候选 → `steady`。

| 顺序 | id | 名称 | 触发条件 | score | 依据 basis（取前 3 条可用的，不上屏） | 适用端 |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | `delegator` | 甩手掌柜 | `D ≥ 10` 且 `autoApproveRate ≥ 70` 且 `rejectRate < 10` | `autoApproveRate` | `自动放行 {autoApproveRate|pct}`；`{默认} 次操作没打扰你`；`召唤子代理 {subagentRuns} 次`（≥1 时） | 仅 Claude |
| 2 | `reviewer` | 严格评审官 | `turns ≥ 10 && (criticismRate ≥ 10 \|\| (rejectRate ≥ 15 && D ≥ 10))` | `criticismRate × 2 + (rejectRate ?? 0)` | `批评占 {criticismRate|pct}`；`拒绝 {拒绝} 次`（Claude 有数据时）；`每百回合打断 {interruptRatePer100} 次` | 两端（D = 0 时只看批评） |
| 3 | `craftsman` | 细节控 | `editResults ≥ 5` 且 `modifyRate ≥ 15`；或 `turns ≥ 20` 且 `interruptRatePer100 ≥ 8` | `max(modifyRate ?? 0, interruptRatePer100 × 2)` | `亲手调整 {调整} 次`；`调整率 {modifyRate|pct}`；`每百回合打断 {interruptRatePer100} 次` | 两端（D = 0 时只看打断） |
| 4 | `nightowl` | 夜行动物 | `nightShare ≥ 30` 且 `activeDays ≥ 2` | `nightShare` | `夜间活跃 {nightShare|pct}`；`最晚收工 {latest.display}`；`{activeDays} 个活跃日` | 两端 |
| 5 | `cheerleader` | 夸夸搭档 | `turns ≥ 10` 且 `praiseRate ≥ 12` 且 `praise > criticism` | `praiseRate × 2` | `表扬 {praise} 次`；`表扬占 {praiseRate|pct}`；`批评只有 {criticism} 次` | 两端 |
| 6 | `deepdiver` | 长聊选手 | 单次主会话至少 20 回合，且占总回合至少 50% | 最大单会话回合占比（百分数） | 单次会话回合数 | 两端 |
| 7 | `multitasker` | 多线搭档 | 至少 15 回合，且至少三个有路径的项目各占总回合 20% 以上（含） | 达标项目数 × 20 | 达标项目数 | 两端 |
| 8 | `reader` | 资料侦探 | 至少 10 回合、3 个阅读翻译会话，且该类占有回合会话至少 60% | 阅读翻译会话占比（百分数） | 阅读翻译会话数 | 两端 |
| — | `deepdiver` | 长聊选手 | 一段对话，聊进细处。 | 这周至少一半的回合，落在同一段长对话里。 |
| `multitasker` | 多线搭档 | 好几处开工，都有下文。 | 这周至少三个项目，各自分到了五分之一的回合。 |
| `reader` | 资料侦探 | 读懂一份，再翻下一份。 | 阅读和翻译占了这周大半的会话，你把资料一份份读了下来。 |
| `steady` | 稳健搭子 | 兜底 | — | `{turns} 个回合`、`{sessions} 个会话`、`{activeDays} 个活跃日`；`turns` 为 0–4 时为 `这周只聊了 {turns} 个回合` | 两端 |
| — | `resting` | 休息中 | 空周 | — | `最近 7 天没有会话记录` | 两端 |

- 自动放行率换口径后，同样的授权记录得到的数值会略低（演示数据 86.3% → 84.6%），`delegator` 的 70 阈值不变。
- basis 每条 ≤16 个字符；任一变量为 `null` 的条目跳过；不足 2 条时补 `{turns} 个回合`、`{sessions} 个会话`。basis 只用于 CLI 摘要与测试。
- 演示数据：D = 723，自动放行率 84.6，拒绝率 1.9 → `delegator` 触发（score 84.6）；夜间占比 31、活跃 6 天 → `nightowl` 触发（score 31）；其余不触发 → 结果「甩手掌柜」。

### 8.3 标语

| id | 名称 | 短标语 `taglineShort`（上屏，≤14 个汉字） | 长标语 `tagline`（不上屏，分享数据仍需） |
| --- | --- | --- | --- |
| `delegator` | 甩手掌柜 | 方向你来定，执行交给它。 | 你把方向盘交出去，只在关键时刻踩一脚刹车。 |
| `reviewer` | 严格评审官 | 错的东西，过不了你这关。 | 错误活不过第二轮，你就是它最怕的 reviewer。 |
| `craftsman` | 细节控 | 它写的每一行，你都要过目。 | 它写的每一行，你都要亲手过一遍。 |
| `nightowl` | 夜行动物 | 夜深了，你们还在干活。 | 城市安静下来，你的 agent 才开始上班。 |
| `cheerleader` | 夸夸搭档 | 夸得越多，它越起劲。 | 你从不吝啬夸奖，它也越干越起劲。 |
| `steady` | 稳健搭子 | 放手与把关，刚刚好。 | 该放权放权，该出手出手，节奏刚刚好。 |
| `resting` | 休息中 | 这周，把时间留给自己。 | 这周你把时间留给了自己。 |

演示数据里 `delegator` 的短标语是「把方向交给你，把执行交给它。」，与上表不同，重新生成演示数据时更正（I §7 G8）。

### 8.4 D = 0 的说明

`delegator` 依赖授权数据，D = 0 的用户不会触发；`reviewer`、`craftsman` 只用情绪和打断分支。页面不额外提示。

### 8.5 一句话

**规则**

- 10 种类型各有 3 条预设文案。除「休息中」外，每类有两条通用句和一条情境句。命中下表信号时选情境句，否则用 `FNV1a32(range.localFrom + "|" + persona.id) % 2` 选通用句。「休息中」直接在三条通用句中取模。相同周期、类型和信号产生相同结果。
- 范本使用固定文本。缺少情境数据时选择通用句。项目名、路径和会话原文均不进入范本。
- 浏览器内可改：最多 40 个字符（按码点计），换行压成空格、去首尾空白；空内容回退默认句；只存 `localStorage[wish.storageKey]`，不写回报告、不上传；改过时出现「恢复默认」【原型已有】。
- `wish.storageKey`：正式报告为 `frinight.wish.{range.localFrom}`；演示数据为 `frinight.wish.demo.{range.localFrom}`，避免与真实报告互相覆盖。换用本地日期后，同一周在不同时区重算时，改写过的一句话仍能读回；只有两个时区下"今天"不是同一天时，周期起点本来就不同，视为不同的一周，改写不会带过去。
- 写入分享图前的检查见 §9.3。

| 类型 | 选用第三句的信号 | 第三句 |
| --- | --- | --- |
| 甩手掌柜 | 本周有子代理运行 | 我定方向，它们分头做。 |
| 严格评审官 | 出现拒绝记录 | 这一步先停一下，我们换个做法。 |
| 细节控 | 出现手动调整 | 初稿交给它，最后几笔我来。 |
| 夜行动物 | 活动高峰在 0–3 时 | 凌晨的想法记下了，睡醒接着聊。 |
| 夸夸搭档 | 表扬至少三次 | 这周夸了好几回，回回都是真心的。 |
| 长聊选手 | 本周只有一个主会话 | 这一周的对话，都接在同一条线上。 |
| 多线搭档 | 活跃至少四天 | 忙了好几天，下周挑一条线接着做。 |
| 资料侦探 | 全部有回合的会话都属于阅读翻译 | 这一周的会话，合起来像一本读书笔记。 |
| 稳健搭子 | 本周有 1–4 个回合 | 这周只聊了几句，下回再慢慢展开。 |
| 休息中 | 与另外两条通用句一起稳定轮选 | 这周留白，下次有想法再开聊。 |

全部 30 条文案见 [画像配文表](../src/report/persona-copy.js)。

---

## 9. 分享图内容

分享图只有一张，固定 1080×1920 竖版，从手机或 PC 导出都一样【原型已有】。画布上的统计内容只取自 `share.json`，不读 `report.json` 的其他部分；页面另外只传入两样东西用于检查：当前一句话与 `privacy.projectNameHashes`（I §4.1）。字段契约、校验规则与画布槽位见 I §4。

### 9.1 槽位（自上而下）

| # | 槽位 | 上屏内容 | 取数 | 字段 |
| --- | --- | --- | --- | --- |
| 1 | 品牌 + 日期 | `FriNight` · `11月14日 – 11月20日` | 常量；`rangeLabel` | `brand`、`period` |
| 2 | 小字 | `这一周` | 固定 | — |
| 3 | 主句 | **293** 个回合 | `turns` | `hero = {value: 293, display: "293", label: "个回合"}` |
| 4 | 四句统计 | 本周活跃主会话 **24** 个；消耗了 **2050 万** Tokens；自动放行 **85%** 的操作；估算花费 **$41.29** | §9.2 | `stats[0..3] = {key, label, display}` |
| 5 | 任务区 | `这周在做什么` + 前三名：写代码 **46%**、阅读翻译 **17%**、办公文档 **17%** | 任务页前三项 | `topTasks[0..2] = {label, display}` |
| 6 | 人格区 | `这周的你是` + 甩手掌柜 + 「我来定方向，它来把事情做完。」 | §8 | `persona.name`；`wish.text` 或通过检查的用户改写 |
| 7 | 页脚 | `FriNight` · `2026-11-20` | 常量；`date` | `demo`、`generatedDate` |

- 只画以上 7 个槽位；没有任何开关。
- `persona.tagline` 必须是字符串（校验要求），但不画；`persona.id` 可输出，不画图形。
- `footer` 不输出（字段契约见 I §4.2）；页脚文字由画布写死。
- 项目名、路径、活动摘要、任务详情、会话标题、模型名、工具名一律不进分享数据。

### 9.2 四句统计的取法

按顺序取前 4 个"可用"的：

| 顺序 | key | `label` | `display` 格式 | 可用条件 |
| --- | --- | --- | --- | --- |
| 1 | `sessions` | 会话 | `int` | 恒可用 |
| 2 | `tokens` | Tokens | `tokens` 格式，`display` 与 `unit` 之间加一个空格合成一个字符串，如 `2050 万`；<1 万时只有数字 | `tokens > 0` |
| 3 | `autoApproveRate` | 自动放行 | `pct` | D ≥ 5 |
| 4 | `cost` | 估算花费 | `usd`，不加「约」 | §4.4 可展示 |
| 5 | `toolCalls` | 工具调用 | `int` | 恒可用 |
| 6 | `activeTime` | 活跃时长 | `dur`，不加「约」 | 恒可用 |
| 7 | `activeDays` | 活跃天数 | `{n} 天` | 恒可用 |

- `sessions`、`toolCalls`、`activeTime`、`activeDays` 恒可用，所以非空周总能凑满 4 句（校验要求恰好 4 句）。
- 只用 Codex：第 3 句自动换成下一个可用项。
- 前三名取任务页前三项；「其他」永远排在最后，只有类别总数不足时才会进前三。

### 9.3 一句话与敏感检查

- 分享图里所有字符串（品牌、日期、生成日期、主句、四句、前三名、人格名、长标语、默认一句话）都必须通过原型的敏感检查：不能含 `/ \ ~ @`，不能出现"字母加冒号"、`www.`、`http:` / `https:`、`sk-`、`ghp_`、`github_pat_`、`AKIA`、`xoxb-` / `xoxp-`、≥32 位十六进制串、JWT 三段式。任一项不过 → 整张图不生成，提示「分享图检查未通过，已阻止生成。」【原型已有】
- 因此类别标签、人格名、短句、默认一句话都不得含上述字符。候选句中的 `{peakHour}`（如 `23:00`）是"数字加冒号"，可以通过。
- 页面当前的一句话（无论是否改写过）：先截到 40 个字符；命中敏感检查，或任一子串（小写）的 SHA-256 命中 `privacy.projectNameHashes` → 弃用，改用 `share.wish.text`，并提示「这句话含有路径或项目名，分享图已使用默认句。」【原型已有】。没改过的默认句命中项目名时同样会提示，见 I §10 N4。
- `privacy.projectNameHashes` 的取值范围与生成方式见 I §3.5。

### 9.4 空周与 0 个回合

空周与有事件但 0 个回合（§6.7）都不出分享图：`share: null`，页面上的「生成分享图」按钮自动禁用【原型已有】。页面不加解释文字，说明由 CLI 打印（§10.1）。

---

## 10. 不上屏的说明去哪了

页面上没有任何说明文字。唯一保留的性质提示是句式里的「估算」二字。其余估算、近似、推断类提示分三处放：

### 10.1 CLI 扫描结束时在终端打印【待实现】

| 触发条件 | 原文 |
| --- | --- |
| 有估算花费 | `花费按公开价格估算，不是账单。` |
| 存在家族回退、前缀匹配或未计价模型 | 逐条打印 `cost.notes`，如 `claude-opus-5-5-official 暂无报价，按 claude-opus-4-1 价格估算`、`my-local-llama 暂无报价，未计入花费` |
| 部分计价 | `花费仅含已计价用量，覆盖 {N}% Tokens；未计价部分可以用 --pricing 补充价格。` |
| 全部未计价 | `这些模型或用量暂无报价，无法估算花费。可以用 --pricing 补充价格。` |
| 有回合但 `tokens = 0` | `这些会话没有记录 token 用量，可能来自较旧的客户端版本。` |
| 混用两端 | `授权数据仅来自 Claude Code；Codex 不记录审批结果。` |
| D = 0 且有 Codex | `Codex 不会在本地保存「同意/拒绝」的决定，协作页只统计审批请求和打断。` |
| 1 ≤ D < 5 | `授权记录不足 5 次，协作页不显示自动放行比例。` |
| 总是 | `任务类型与情绪为规则推断。` |
| 活动摘要用了标题 | `活动摘要来自会话标题，只在本地页面显示。` |
| 空周 | `最近 7 天本地没有找到 Claude Code 或 Codex 的会话记录。` |
| 有事件但 0 个回合 | `最近 7 天有会话记录，但没有你和它的对话回合，所以没有分享图。` |
| 找不到任何会话目录 | `没有在这台电脑上找到会话目录。可以用 --claude-dir / --codex-home 指定位置。` |
| 有时间按回退规则解释 | `有 {n} 条记录没有时区信息，已按 {timezone} 解释。` |
| 有坏行 | `跳过 {n} 行无法解析的记录` |
| 有 Claude 数据 | `Claude Code 默认只保留约 30 天的会话记录（cleanupPeriodDays）。` |
| 总是 | `按 {timezone} 统计：{rangeLabel}` |

### 10.2 写入 `report.json` 的内部指标

- `metrics.notes[]`：与 10.1 同样的句子，按 10.1 表中顺序（不含"找不到目录"这类不会生成报告的情况；逐模型的花费说明只放在 `cost.notes[]`，这里不重复）。
- `metrics.quality`：置信度汇总（§11）。
- `cost.notes[]`：逐模型说明（§4.6）。

### 10.3 README 常驻说明【待实现】

```text
FriNight 只读取本机的 Claude Code / Codex 会话文件，不上传任何数据。
花费按公开价格估算，不是账单；任务类型与情绪由规则推断，不调用 AI。
分享图只含统计数字、任务类别和人格，不含项目名、路径、会话标题与对话内容。
```

---

## 11. 内容数据字段（内部指标层 `metrics`）

`report.metrics` 是可选的内部指标层：页面不读，用于调试、测试与 CLI 摘要。页面实读字段（`meta`、`scenes`、`share`、`privacy`）的契约见 I §3。比率字段均为百分数、1 位小数。

### 11.1 字段表

| 字段 | 类型 | 含义 | 使用者 |
| --- | --- | --- | --- |
| `sources[]` | `{id: "claude"\|"codex", label, sessions, turns, tokens}` | 有数据的来源 | CLI 摘要 |
| `scale.turns` | int | 回合数 | P1 主数字、分享图主句、人格 |
| `scale.slashCommands` | int | 纯斜杠命令数 | 内部 |
| `scale.sessions` | int | 会话数 | P1、分享图 |
| `scale.subagentRuns` | int | 子代理文件数 | 人格依据 |
| `scale.toolCalls` | int | 工具调用数 | P1、分享图备选 |
| `scale.toolErrors` | int | 工具出错数 | 内部 |
| `usage.input` / `cacheRead` / `cacheWrite` / `output` | int | 四桶（§3.4） | 花费 |
| `usage.tokens` | int | 四桶之和 | P1、分享图 |
| `usage.tokensNoCache` | int | `input + output` | 内部 |
| `usage.cacheHitRate` | number \| null | 缓存命中率 | 内部 |
| `cost.usd` | number \| null | 已计价花费 | P1、分享图 |
| `cost.pricedTokenShare` | number | 已计价 token 占比（0–1） | 部分计价范围说明 |
| `cost.confidence` | `"高"\|"中"\|"低"\|null` | §4.3 | CLI |
| `cost.partial` | boolean | 存在未计价模型 | CLI |
| `cost.displayable` | boolean | §4.4 | P1、分享图 |
| `cost.models[]` | `{raw, normalized, matchedKey, priceMatch, tokens, usd}` | 逐模型 | CLI、测试 |
| `cost.unpricedModels[]` | string[] | 未计价模型 | CLI |
| `cost.notes[]` | string[] | §4.6 | CLI |
| `rhythm.activeMs` | int | 活跃时长 | 分享图备选 |
| `rhythm.activeDays` | int | 活跃天数 | 人格、分享图备选、一句话 |
| `rhythm.nightShare` | number \| null | 夜间占比 | 人格 |
| `rhythm.peakHour` | int \| null | 高峰小时 0–23 | 一句话 `{peakHour}` |
| `rhythm.latest.occurredAt` | ISO string | 最晚收工的 UTC 时刻 | P2、测试 |
| `rhythm.latest.localDate` | `YYYY-MM-DD` | 目标时区自然日 | P2、测试 |
| `rhythm.latest.workday` | `YYYY-MM-DD` | 所属作息日 | 测试 |
| `rhythm.latest.display` / `period` | string | §3.9 | P2、人格依据 |
| `rhythm.latest.timezone` | IANA string | 目标时区 | P2 |
| `rhythm.latest.taskId` | string | 所在会话的类别 | L0 动作短语 |
| `rhythm.latest.sessionTurns` | int | 该会话在该作息日的回合数 | L0 `detail` |
| `tasks.taxonomyVersion` | string | 分类版本，当前为 `v1`（§5） | 测试 |
| `tasks.classifiedSessions` | int | 参与分类的会话数（至少有 1 个回合，§5.1） | P3 分母 |
| `tasks.items[]` | `{id, label, sessions, turns, share, confidence: {高, 中, 低}}` | 全部有会话的类别，按 §5.3 排序；`share` 为 1 位小数的内部值，不带上屏的 `display`（上屏百分比只在 `pie` 上按 §1.3 计算） | P3、分享图、一句话 `{topTask}` |
| `tools.byCategory[]` | `{cat, count}` | 工具大类计数 | CLI |
| `collaboration.available` | boolean | D ≥ 1 | P4 分支 |
| `collaboration.scope` | `"claude-only"\|"none"` | 授权数据范围 | CLI |
| `collaboration.labels` | `{default, accept, modify, reject}` | 四标签计数 | P4、人格 |
| `collaboration.D` | int | 授权样本 | P4、人格 |
| `collaboration.blockedByRule` | int | 规则拦截 | 内部 |
| `collaboration.editResults` | int | Claude 编辑类结果数 | 调整率分母 |
| `collaboration.autoApproveRate` | number \| null | `默认 / D` | P4、分享图、人格 |
| `collaboration.approvalRate` / `modifyRate` / `rejectRate` | number \| null | §3.6 | 人格 |
| `collaboration.lowSample` | `{auto, approval, modify, reject}` | 低于最小样本 | P4、分享图 |
| `collaboration.interrupts` | int | 打断次数 | P4 Codex 分支、人格 |
| `collaboration.interruptRatePer100` | number \| null | 每百回合打断 | P4 Codex 分支、人格 |
| `collaboration.approvalRequests` | int | Codex 审批请求 | P4 Codex 分支 |
| `sentiment` | `{total, praise, criticism, neutral, praiseRate, criticismRate, neutralRate, lowSample}` | §3.8 | P4、人格 |
| `projects.count` | int | 项目数 | 内部 |
| `projects.items[]` | `{alias, sessions, turns, share}` | 全部项目，按 §6.5 排序；不含项目名 | P5、测试 |
| `longestSession` | `{activeMs, display, turns, toolCalls}` \| null | §3.10 | P5 |
| `persona` | `{id, basis: string[], candidates: [{id, score}]}` | §8.2 | P6、CLI 摘要、测试 |
| `wish` | `{options: string[3], index}` | §8.5 | P6、测试 |
| `summary` | `{mode: "facts"\|"titles", latestActivity, latestDetail, pie: string[]}` | 每条活动摘要实际用的档位 | 测试、CLI |
| `quality` | `{turns, tokens, collaboration, activeTime, cost, tasks, sentiment}` | 置信度汇总 | CLI |
| `notes[]` | string[] | §10.2 | CLI |
| `warnings` | `{parseErrors, unknown, timezoneFallbacks}` | 诊断计数，不含路径 | CLI |

### 11.2 示例（与演示数据自洽）

```json
{
  "metrics": {
    "sources": [
      { "id": "claude", "label": "Claude Code", "sessions": 18, "turns": 241, "tokens": 18400000 },
      { "id": "codex", "label": "Codex", "sessions": 6, "turns": 52, "tokens": 2100000 }
    ],
    "scale": { "turns": 293, "slashCommands": 11, "sessions": 24, "subagentRuns": 7, "toolCalls": 1862, "toolErrors": 64 },
    "usage": { "input": 610000, "cacheRead": 19100000, "cacheWrite": 420000, "output": 370000, "tokens": 20500000, "tokensNoCache": 980000, "cacheHitRate": 96.9 },
    "cost": {
      "usd": 41.2873,
      "pricedTokenShare": 1,
      "confidence": "低",
      "partial": false,
      "displayable": true,
      "models": [
        { "raw": "claude-opus-5-5-official", "normalized": "claude-opus-5-5", "matchedKey": "claude-opus-4-1", "priceMatch": "family-fallback", "tokens": 9200000, "usd": 30.12 },
        { "raw": "claude-sonnet-4-5-20250929", "normalized": "claude-sonnet-4-5", "matchedKey": "claude-sonnet-4-5", "priceMatch": "exact", "tokens": 9200000, "usd": 9.31 },
        { "raw": "gpt-6-astra", "normalized": "gpt-6-astra", "matchedKey": "gpt-5", "priceMatch": "family-fallback", "tokens": 2100000, "usd": 1.8573 }
      ],
      "unpricedModels": [],
      "notes": ["claude-opus-5-5-official 暂无报价，按 claude-opus-4-1 价格估算", "gpt-6-astra 暂无报价，按 gpt-5 价格估算"]
    },
    "rhythm": {
      "activeMs": 77400000,
      "activeDays": 6,
      "nightShare": 31.0,
      "peakHour": 23,
      "latest": {
        "occurredAt": "2026-11-19T18:17:00.000Z",
        "localDate": "2026-11-20",
        "workday": "2026-11-19",
        "display": "02:17",
        "period": "凌晨",
        "timezone": "Asia/Shanghai",
        "taskId": "coding",
        "sessionTurns": 18
      }
    },
    "tasks": {
      "taxonomyVersion": "v1",
      "classifiedSessions": 24,
      "items": [
        { "id": "coding", "label": "写代码", "sessions": 11, "turns": 160, "share": 45.8, "confidence": { "高": 8, "中": 3, "低": 0 } },
        { "id": "reading", "label": "阅读翻译", "sessions": 4, "turns": 48, "share": 16.7, "confidence": { "高": 2, "中": 2, "低": 0 } },
        { "id": "office", "label": "办公文档", "sessions": 4, "turns": 40, "share": 16.7, "confidence": { "高": 3, "中": 1, "低": 0 } },
        { "id": "discussion", "label": "讨论", "sessions": 2, "turns": 22, "share": 8.3, "confidence": { "高": 0, "中": 1, "低": 1 } },
        { "id": "writing", "label": "写作", "sessions": 2, "turns": 15, "share": 8.3, "confidence": { "高": 1, "中": 1, "低": 0 } },
        { "id": "other", "label": "其他", "sessions": 1, "turns": 8, "share": 4.2, "confidence": { "高": 0, "中": 0, "低": 1 } }
      ]
    },
    "tools": {
      "byCategory": [
        { "cat": "edit", "count": 640 },
        { "cat": "shell", "count": 520 },
        { "cat": "read", "count": 380 },
        { "cat": "search", "count": 210 },
        { "cat": "web", "count": 52 },
        { "cat": "plan", "count": 38 },
        { "cat": "agent", "count": 12 },
        { "cat": "mcp", "count": 6 },
        { "cat": "other", "count": 4 }
      ]
    },
    "collaboration": {
      "available": true,
      "scope": "claude-only",
      "labels": { "default": 612, "accept": 88, "modify": 9, "reject": 14 },
      "D": 723,
      "blockedByRule": 3,
      "editResults": 201,
      "autoApproveRate": 84.6,
      "approvalRate": 98.1,
      "modifyRate": 4.5,
      "rejectRate": 1.9,
      "lowSample": { "auto": false, "approval": false, "modify": false, "reject": false },
      "interrupts": 17,
      "interruptRatePer100": 5.8,
      "approvalRequests": 5
    },
    "sentiment": { "total": 293, "praise": 21, "criticism": 12, "neutral": 260, "praiseRate": 7.2, "criticismRate": 4.1, "neutralRate": 88.7, "lowSample": false },
    "projects": {
      "count": 3,
      "items": [
        { "alias": "项目 A", "sessions": 9, "turns": 182, "share": 62.1 },
        { "alias": "项目 B", "sessions": 8, "turns": 63, "share": 21.5 },
        { "alias": "项目 C", "sessions": 7, "turns": 48, "share": 16.4 }
      ]
    },
    "longestSession": { "activeMs": 11520000, "display": "3.2 小时", "turns": 71, "toolCalls": 402 },
    "persona": {
      "id": "delegator",
      "basis": ["自动放行 85%", "612 次操作没打扰你", "召唤子代理 7 次"],
      "candidates": [{ "id": "delegator", "score": 84.6 }, { "id": "nightowl", "score": 31.0 }]
    },
    "wish": { "options": ["下周继续放手，让它多跑两步。", "我来定方向，它来把事情做完。", "我定方向，它们分头做。"], "index": 2 },
    "summary": { "mode": "titles", "latestActivity": "titles", "latestDetail": "facts", "pie": ["titles", "titles", "facts", "titles", "facts", "facts"] },
    "quality": { "turns": "近似", "tokens": "近似", "collaboration": "精确", "activeTime": "近似", "cost": "估算", "tasks": "推断", "sentiment": "推断" },
    "notes": ["花费按公开价格估算，不是账单。", "授权数据仅来自 Claude Code；Codex 不记录审批结果。", "任务类型与情绪为规则推断。", "活动摘要来自会话标题，只在本地页面显示。", "Claude Code 默认只保留约 30 天的会话记录（cleanupPeriodDays）。", "按 Asia/Shanghai 统计：11月14日 – 11月20日"],
    "warnings": { "parseErrors": 0, "unknown": 0, "timezoneFallbacks": 0 }
  }
}
```

自洽核对：`241 + 52 = 293`；`18.4M + 2.1M = 20.5M = 610,000 + 19,100,000 + 420,000 + 370,000`；`30.12 + 9.31 + 1.8573 = 41.2873`；两个 `family-fallback` 模型合计 `9.2M + 2.1M = 11.3M`，占总量 `11.3 / 20.5 = 55%` >50% → `cost.confidence = "低"`（§4.3）；本例有 7 次子代理运行，选用分工句（`wish.index = 2`）；`612 + 88 + 9 + 14 = 723`，`612 / 723 = 84.6%`，你过目 `88 + 9 + 14 = 111`；`21 + 12 + 260 = 293`；`182 + 63 + 48 = 293`，`9 + 8 + 7 = 24`；任务会话 `11 + 4 + 4 + 2 + 2 + 1 = 24`，回合 `160 + 48 + 40 + 22 + 15 + 8 = 293`；`77,400,000 ms = 21.5 小时`；`11,520,000 ms = 3.2 小时`；`2026-11-19T18:17Z` 在北京时间为 11月20日 02:17，属于 11月19日的作息日。任务标签与排序按 §5.2、§5.3：阅读翻译与办公文档会话数相同，按 §5.2 表中顺序阅读翻译在前；讨论与写作同理；「其他」在最后。`summary.pie` 依次为 `titles, titles, facts, titles, facts, facts`。花费部分按骨架现有的价格表（还没有 Opus 5.5）演示回退路径；价格表补齐后（§4.1），`claude-opus-5-5-official` 会按 `exact` 计价，`cost.confidence` 随之提高。

### 11.3 已废弃字段（只交代历史）

以下 v0.1 字段不再输出到报告顶层：`headline`、`kicker`、`subline`、`caption`、`quote`、`footnote`、`tables`、`sources`（上屏来源条）、`highlights` 中除 `longest` 以外的条目、`rhythm.heat` / `rowLabels` / `busiestDay` / `streak` / `peakBand` 等热力图相关字段、`tools.top`、`share.topTask`、`share.tagline`、分享图开关。场景级旧字段的废弃清单见 I §3。

---

## 12. 隐私红线与边界情况

### 12.1 隐私红线

| 项 | 规则 |
| --- | --- |
| 原始 prompt | 只在扫描进程内存中用于分类与情绪判定，不写入 `report.json`、不写日志、不进入分享数据 |
| 会话标题 | 只读 `ai-title.aiTitle` 与 `session_index.jsonl` 的 `id`、`thread_name`；清洗后只用于本地页面的活动摘要与任务详情；不写入 `metrics`；`--redact` 时不读 |
| 活动摘要与任务详情 | 只在本地页面出现，**永不进入 `share.json`** |
| 项目名 | 本地页面默认显示；分享数据永不出现，也没有显示选项；一句话改写用 `projectNameHashes` 子串比对拦截 |
| 关键词 | 不输出 |
| 工具参数 | 只提取命令族（第一个词，去掉 `sudo/env/time/nohup`；`bash -lc` 这类包装先剥掉，§2.3）、扩展名与办公文档扩展名（§2.3），不保留完整命令、文件名和路径 |
| 凭据文件 | 不读 §2.1 列出的任何认证 / 密钥文件 |
| 新增只读文件 | 各 Codex 目录下的 `session_index.jsonl`（位置见 §2.1），只取 `id`、`thread_name`；Claude 的 `settings.json`（位置见 §2.1）只由 `frinight doctor` 读取，只取 `cleanupPeriodDays` 一个字段 |
| 网络 | 扫描与页面都不发起外部网络请求；价格表内置或来自本地文件；第一版不调用任何 AI |
| 诊断信息 | `warnings` 与 CLI 提示只写文件名，不写完整路径 |
| 分享数据 | 只含 §9 列出的内容；不含项目名、路径、会话标题、活动摘要、任务详情、模型名、工具名、会话 ID、主机名、用户名 |

### 12.2 边界情况

| 情况 | 判定 | 输出 | CLI 提示（§10.1） |
| --- | --- | --- | --- |
| 空周 | 周期内没有任何事件 | `scenes` 只有 `scale`、`you`；`scale.hero = {display: "0", unit: "个回合"}`、`stats: []`；人格「休息中」；`share: null`，分享按钮禁用。页面不加解释文字，说明由 CLI 打印 | 空周句 |
| 找不到任何会话目录 | 两端都没有会话目录 | 不生成报告，不自动打开浏览器 | 找不到目录句 |
| 有事件但 0 个回合 | `turns = 0` | 见 §6.7；`share: null`，与空周相同 | 0 回合句 |
| 只有 Codex | D = 0 | P4 走 Codex 分支；分享图第三句换成备选统计 | Codex 句 |
| 混用两端 | 两端都有 | D ≥ 1 → P4 走 Claude 分支；D = 0 → P4 走 Codex 分支（§3.6、§6.4） | 混用句 |
| 授权记录不足 | `1 ≤ D < 5` | P4 不出主数字，两行计数照常；分享图不用 `autoApproveRate` | 不足 5 次句 |
| Tokens 为 0 | `tokens = 0` 且有回合 | P1 少 Tokens 句（花费也不出）；分享图顺延 | 零 token 句 |
| 花费不可展示 | §4.4 不满足 | P1 少花费句；分享图顺延 | 未展示句 |
| 只有一个项目 | `projects.count = 1` | 项目表一行，占比 100% | — |
| 没有工作目录信息 | `cwd` 为空 | 项目名「未知项目」 | — |
| 任务全部无法判定 | 全为 `other` | 饼图只有一片「其他」 | — |
| 回合太少 | `turns < 10` | 情绪只给计数；打断率不进人格判定；Codex 分支的 `sub` 在 `1 ≤ turns < 10` 时写「共 {turns} 个回合」，`turns = 0` 时不给 `split.left`（§6.4） | — |
| 跨周期会话 | 会话跨越周期边界 | 只统计周期内事件；会话活跃时长只算周期内部分 | — |
| 凌晨收工跨周期起点 | 周期第一天 00:00–04:59 的回合 | 仍计入（事件在周期内），作息日记为前一天 | — |
| 没有时区信息的记录 | 无偏移、无会话时区 | 按 I §5.1 回退解释，计入 `timezoneFallbacks` | 时区回退句 |
| 夏令时歧义时间 | 无偏移的记录落在重复或空缺时段 | 哪些统计照常参与、哪些不参与，见 I §5.1.2 | — |
| 没有会话标题 | L1 拿不到 | 逐条退回 L0 | — |
| 标题命中敏感模式 | §7.3 第 4 步 | 该条退回 L0 | — |
| 未知模型价格 | 存在 `unpriced` | `cost.notes` 记录；已有金额展示为部分估算，全部未计价时不出花费 | 未计价句 |
| 保留期 | Claude 记录被清理 | 周报通常不受影响 | 保留期句 |
| 解析失败 | 坏行 | 跳过，不影响其他统计 | 坏行句 |
| 演示数据 | `meta.demo = true` | 每页页眉出现「演示数据」；分享图页脚为 `FriNight · 演示数据` | — |

---

## 13. 已确认的决定

以下 14 项内容类事项已由用户确认，正文已按结论写定。实现类的 9 项见 I §11。

| # | 事项 | 结论 | 没有采用的做法 | 正文位置 |
| --- | --- | --- | --- | --- |
| Q1 | 分享图的工具调用句式 | 与页面统一为「调用了 **N** 次工具」；`web/share.js` 的前缀表待改 | 保持「共调用工具 N 次」 | §1.4、§6.8、§9.1 |
| Q2 | 分享图的 Tokens 句式 | 与页面统一为「消耗了 **N** Tokens」；`web/share.js` 的前缀表待改 | 保持「共使用 N Tokens」 | §1.4、§6.8、§9.1 |
| Q3 | 活动摘要的来源 | 默认用会话标题，逐条退回统计句；第一版不调用 AI | 只用统计句；默认调用 AI 生成摘要 | §7 |
| Q4 | 7 条人格短标语的措辞 | 采用 §8.3 表里的写法；`delegator` 为「方向你来定，执行交给它。」 | 用演示数据里的「把方向交给你，把执行交给它。」 | §6.6、§8.3 |
| Q5 | 空周的处理 | `share: null`，分享按钮禁用；页面不加解释文字，说明由 CLI 打印 | 生成一张"休息周"分享图；页面加一句解释 | §9.4、§12.2 |
| Q6 | 任务分类的范围 | 6 类：写代码、阅读翻译、讨论、办公文档、写作、其他 | 保留 12 类；把调研、讨论、规划合成一类的另一种 6 类 | §5 |
| Q7 | 「其他」的位置 | 永远排在最后 | 按会话数参与排序 | §5.3 |
| Q8 | 部分计价时的花费句 | 显示「部分估算花费 **$N**」，注明仅含已计价用量；未计价模型由 CLI 逐条说明 | 将部分估算误当完整金额 | §4.4、§10.1 |
| Q9 | 任务页标题与分享图任务区标题 | 保持不同：「这周都在做什么」/「这周在做什么」 | 统一为其中一句 | §6.8 |
| Q10 | 演示数据与本规范的差异 | 开发时按定稿规范重新生成演示数据；差异清单见 I §7 G8 | 保持现状 | I §7 G8 |
| Q11 | `frinight doctor` 读取 Claude 保留期设置 | 可以读 `~/.claude/settings.json`，只取 `cleanupPeriodDays` 一个字段 | 不读，只在提示中说明默认 30 天 | §2.1、§12.1 |
| Q12 | 没有授权记录时（D = 0）的协作页 | 不出主数字；有审批请求时出「它请你审批 **N** 次」；「你打断它 **N** 次 · 每百回合 **x** 次」，回合不足 10 个时后半句为「共 **N** 个回合」；「表扬 **N** 次 · 批评 **N** 次」 | 回合不足 10 个时仍写每百回合；只出表扬 / 批评一行 | §6.4、§12.2 |
| Q13 | 有事件但 0 个回合时的分享图 | `share: null`，与空周相同 | 生成一张「0 个回合」的分享图 | §6.7、§9.4 |
| Q14 | 基本不动工具、也没命中关键词的纯对话会话 | 归「讨论」（置信度 低） | 归「其他」 | §5.1 |

---

## 附录 A 与 `src/` 骨架代码的差异

只列差异，供以后改代码参考。范围：`src/metrics/`、`src/adapters/`、`src/report/period.js`、`src/cli.js`。

**启动与周期**

1. CLI 当前无法启动：`src/cli.js` 导入 `period.js` 已不存在的 `isPeriod`；`src/metrics/index.js` 导入已不存在的 `bucketIndex`、`makeBuckets`。
2. `cli.js` 的帮助文字与参数仍是改版前的：标题写「AI 编程年度报告」，有 `--period day|week|month|quarter|year`、`--date`、`--from/--to`；没有 `--timezone`。本规范只做最近 7 天（§1.1）。
3. `period.js` 用运行机器的本地时区切分日期，`timezone` 取运行机器的 `Intl` 时区，失败时写 `'local'`；本规范要求按目标时区切分，默认 `Asia/Shanghai`（§1.1、I §5.1）。`util.js` 的 `localDateKey`、`hourOfDay`、`weekdayIndex` 同样依赖运行机器时区。
4. `period.js` 还接受 `kind: 'week'` 并输出 `shortLabel`；本规范只有 `last7`，日期标签只有 `rangeLabel`。

**报告结构**

5. 输出 `schemaVersion: 1`，顶层为 `totals`、`activity`、`tasks`、`collaboration`、`trust`、`keywords`、`highlights`、`share` 等；本规范要求 `schemaVersion: 3` 的 `meta + scenes + share + privacy`，内部指标集中在 `metrics`（§11）。没有视图层、分享数据生成与校验。
6. 输出 `keywords`（由 prompt 提取）；本规范不输出关键词（§12.1）。
7. 输出 `tools` 前 12 个工具名（含 MCP 工具全名）；本规范只保留工具大类计数。
8. `highlights` 含最忙一天、最烧钱的一天、最常被拒绝的工具、缓存命中率、最后一次收工；本规范只保留 `longest`（§6.5）。
9. `share` 为 TOKENS 主数字 + 3 格 + `topProject` + `heat` + `footer: 'FriNight · 本地生成'`；本规范见 §9（回合主句、4 句、前三名、无项目名）。

**回合、情绪、打断**

10. 纯斜杠命令计入了 `turns`（先计数后判断）；斜杠正则不含 `:`。本规范排除并单列 `slashCommands`（§3.1）。
11. 情绪的分母 `total` 用含斜杠命令的回合数；有 `terse` 类；词表多出「牛逼、牛啊、对了、可以可以、不可以、算了、垃圾」与 stop、bad、terrible、awful、broken 等词。本规范取消 `terse`，词表见 §3.8。
12. Claude 子代理文件中的 user 消息在缺少 `promptSource` 时会被当成人类输入；本规范不计入（§3.1）。
13. `interruptRatePer100` 在 `turns = 0` 时返回 0；本规范返回 `null`（§3.7）。

**Tokens 与花费**

14. Codex 的 `cached_input_tokens` 被记为 `cacheRead`，但 `input` 没有减去它，缓存部分被重复计入；本规范要求拆分（§3.4）。
15. 价格匹配为原始名完全相等 + 最长子串 `includes`；没有模型名归一化、结构化等价、前缀边界、家族回退，也不输出 `priceMatch`（§4.2、§4.3）。
16. 只要有一个模型未计价，旧 `costUsd` 就为 `null`；现在展示已计价金额，未完整计价时注明范围（§4.4）。

**协作**

17. 自动放行率 = `自动 / (自动 + 用户同意)`，既不是 v0.1 口径也不是本规范的 `默认 / D`（§3.6）。
18. 四标签不互斥：`modified` 与 `auto` 可同时成立，没有"拒绝 > 调整 > 默认 > 接受"的优先级；不计算 `D`。
19. Codex 的工具输出含 rejected / denied 等词时记为用户拒绝；本规范只认 Claude 的授权记录。
20. 调整率的分母为两端全部编辑类工具调用数；本规范为 Claude 编辑类工具结果数。

**时间类指标**

21. 活跃时长 = 每个会话的 `turn_duration` 之和或首尾跨度（上限 4 小时）再相加；本规范为跨会话并集、15 分钟断档（§3.5）。
22. 最长会话按首尾跨度；本规范按会话内活跃时长（§3.10）。
23. "收工"取任意事件的最大时间戳，按自然日；本规范只看回合、按 05:00 作息日（§3.9），并输出 `period`、`occurredAt`、`localDate`、`timezone`。
24. 只有 `busiestHour`（并列取最早的小时），没有 `peakHour`（本规范并列取较晚者，§3.5），也没有作息日概念；按星期分桶的矩阵不再需要。

**任务分类与项目**

25. 分类为 9 个偏开发的类别（修 bug、新功能、重构/优化、测试、调研/问答、文档、脚本/数据、配置/运维、其他），用中文名作 id，只看第一条 prompt；本规范为 6 类（写代码、阅读翻译、讨论、办公文档、写作、其他），看周期内前 3 条 prompt，并结合工具、扩展名、命令族信号打分（§5）。
26. 任务占比各自取整；本规范用最大余数法，保证相加为 100%（§1.3），并按 §5.3 排序，「其他」永远排在最后。
27. 项目按 `cwd` 原始字符串归并，没有分隔符与大小写归一化；不输出 `alias` 与 `projectNameHashes`（§2.1、§9.3）；不脱敏时把完整 `cwd` 写进 `projects[].path`，本规范不输出完整路径（§12.1、I §6.2）。

**人格与一句话**

28. 人格集合与阈值不同：有 `detail`、`impatient`（急脾气）、`night`、`praise`、`strict`、`documenter`（需求文档型），没有 `craftsman`、`cheerleader`、`resting`；`delegator` 只要求明确授权 ≥5、没有拒绝率条件；score 公式不同；没有 `taglineShort`（§8.2、§8.3）。
29. 没有一句话候选句与 FNV 选取（§8.5）。

**数据源与诊断**

30. Claude 适配器跳过 `ai-title` 行；Codex 适配器不读 `session_index.jsonl`，因此拿不到会话标题（§7.3）。
31. "无法读取会话"的警告写入完整文件路径；本规范只写文件名（§12.1）。
32. `doctor` 读取 `~/.claude/settings.json` 的 `cleanupPeriodDays` 并打印主目录；本规范允许，且只取这一个字段（§2.1）。
33. CLI 摘要与提示文字（如「Codex 的审批决定不会写入 rollout，接受/拒绝为近似统计。」）与 §10.1 不一致。
34. Codex 适配器对所有 rollout 文件都写 `isSidechain: false`、`parentSessionId: null`，不识别子代理，也不跳过子代理文件开头重放的父会话历史；本规范见 §2.3「子代理识别」。
35. Codex 的人类输入用整个文件共用的 `seenUser` 集合按文本去重，同一会话里不同 turn 重复说的「继续」只算一次；本规范按 turn 去重（§2.3）。
36. `custom_tool_call` 的 `input` 一律当作补丁文本，`exec` 包装调用不拆分，`cat` 落为 `other`；本规范见 §2.3「Codex 工具调用」。
37. Codex 适配器不读 `world_state` 中的会话时区（用途见 I §5.1.2）。
38. 骨架没有从命令文本提取办公文档扩展名，`local_shell_call` 的命令文本（`action.command`）也没有读取，`bash -lc` 这类包装不剥离；本规范见 §2.3「命令文本的来源」「办公文档扩展名」。
