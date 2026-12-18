# FriNight 集成方案：实现代码的方案（v3）

> **v0.3.0** · `schemaVersion` 仍为 3。`meta.range.kind` 可为 `last7` 或 `year`。可选的 `metrics.rhythm.daily` 按报告时区从早到晚排列统计区间内的自然日，每一项包含 `date`（`YYYY-MM-DD`）、`turns`（剔除纯斜杠命令的回合数）和 `toolCalls`（工具调用数）。没有记录的日期两项均为零。旧报告缺失该数组时，规模页只展示周汇总。每日数据、来源明细和标题只在本地周报展示，不进入 `share` v1。
>
> 周报可选 `metrics.comparison` 为紧邻的前七日汇总，含起止日期 `from`、`through` 和 `sessions`、`turns`、`toolCalls`、`tokens`、`usd`。后两项不可用时为 `null`。年报可选 `metrics.year` 含 `months`、`days`、`longest`、`peak`、`first`、`last`。`days` 在这里表示有对话的天数，`meta.range.days` 表示日历天数。
>
> 本机 `GET /library.json` 返回可选年份上限和脱敏周报目录。`/report.json` 与 `/share.json` 接受相同的 `tz`、`period=week|year`、`year=YYYY` 或单独的 `archive=档案编号`。档案时区固定。服务只读，归档在 CLI 写报告时完成。年报在 `share.period` 标明年份，主题由浏览器处理，保持 v1 白名单。
>
> 当前分享入口为首页「分享周报」和画像页「生成我的动画周报」。视频、GIF 和 PNG 沿用下文 `share` v1 白名单及配文检查。当前交互与回退策略见[分享与导出](usage.md#分享与导出)，下文旧版原型描述保留作参考。

> 版本：v3（定稿） · 适用：FriNight 周报（最近 7 天，含今天）
> 本文档（下称 **I**）是用户所说的"实现代码的方案"：把内容方案 `docs/content-system.md`（下称 **C**，v1.0）落到打磨后的网页原型上，定义 `report.json` / `share.json` 的字段契约、三端运行方式、时区约定、实现顺序与测试。
> 本文不定义指标口径和上屏措辞（以 C 为准，引用写成"见 C §x"），也不重新设计视觉（以原型为准）。可以引用组件类名与选择器。

**状态标记**（与 C 统一）：`【原型已有】`= 原型已经这样渲染；`【待实现】`= 生成端或页面还要写代码。已确认的决定见 §11 与 C §13。

---

## 0. 事实基线与文档关系

### 0.1 文档与原型

| 来源 | 角色 | 本文怎么用 |
| --- | --- | --- |
| 网页原型 `web/`（`index.html`、`style.css`、`app.js`、`share.js`、`fonts.css`、`glyphs.svg`、`backgrounds/`）+ `docs/preview.md` | **视觉事实基线**，用户已确认（"其他的非常好了"） | 页面读哪些字段、缺字段时怎样显示、分享图怎样校验，一律以源码为准 |
| `docs/content-system.md`（C，v1.0） | 统计什么、怎么分类、每页说什么话 | 槽位、指标名、句式、降级规则以 C 为准，本文只写它们落在哪个字段和组件上 |
| `src/`、`bin/`、`scripts/`、`package.json` | 代码骨架 | 现状见 §0.3，改造顺序见 §8 |

没有单独的视觉方案文档：页面长什么样，以原型 `web/` 和 `docs/preview.md` 为准。

`docs/preview.md` 与源码有一处不一致：它写"1024px 以下……较宽的平板窗口保留居中留白"，但 `style.css` 中 `body[data-layout="phone"] .story` 固定为 `width: 100vw`，只有窗口高度 ≤600px 时才收窄到 `min(100vw, 600px)`。以源码为准（§10 N1）。

### 0.2 原型的布局事实（只引用，不改）

| 项 | 源码事实 |
| --- | --- |
| 布局开关 | `body[data-layout="phone"\|"pc"]`。目前**只由临时预览栏 `web/preview.js` 设置**：自动模式下 `matchMedia('(min-width: 1024px)')` 为真取 `pc`，否则 `phone`；手动选择存 `sessionStorage['frinight.preview.layout']`。没有 `preview.js` 时只剩基础样式：`.story` 为 `min(100vw - 32px, 600px)` 宽的卡片 |
| PC 画布 | `.story` 宽 `min(100vw - 160px, 1280px)`、高 `min(100dvh - 64px, 820px)`；`.scene-content` 为两列网格（规模、协作：标题与主数字在左，句子在右；节奏：钟面与说明横排；任务：单列，最宽 620px；项目：表格通栏，最长会话在左、开关在右；画像：人格在左，一句话与分享按钮在右）。导航圆点在左侧纵排 |
| 手机画布 | `.story` 铺满 `100vw × 100dvh`；单列；导航圆点在底部横排 |
| 断点 | `min-width: 1024px`（预览栏判断 PC）；`@media (max-width: 1199px)` 收紧 PC 字号与间距；`@container (max-width: 380px)` 收紧手机内边距与字号；`@media (max-height: 600px)` 改为 `scroll-snap-type: y proximity`，内容自然延展 |
| 不换行的槽位 | `.scene-title`、`.hero-line`、`.metric-sentence`、`.approval-line`、`.sentiment-line`、`.longest-line`、`.persona-name`、`.project-table td` 都是 `white-space: nowrap`，且 `.scene` 为 `overflow: clip`。**超长的数据文字会被直接裁掉，不会换行**，生成端必须遵守 §2.7 的长度上限 |
| 会换行的槽位 | `.latest-context h3`、`.latest-context p`、`.task-row-detail`、`.project-table tbody th`（`overflow-wrap: anywhere`）、`.persona-tagline`、`.wish-text` |
| 分享图 | 与页面布局无关，固定 1080×1920 竖版，不读窗口尺寸、预览模式和设备像素比 |

### 0.3 代码骨架现状

| 项 | 现状 |
| --- | --- |
| CLI 无法启动 | `src/report/period.js` 只导出 `resolveRange`；`src/metrics/index.js` 仍导入 `bucketIndex`、`makeBuckets`，`src/cli.js` 仍导入 `isPeriod`。实际运行时报 `SyntaxError: The requested module '../report/period.js' does not provide an export named 'bucketIndex'`，任何命令（包括 `--help`）都起不来 |
| CLI 参数 | 仍是改版前的：帮助文字标题为「AI 编程年度报告」，有 `--period / --date / --from / --to`，没有时区参数和摘要档位参数 |
| 周期 | `period.js` 用运行机器的本地时区切分最近 7 天，`timezone` 取运行机器的时区，违反 §5.1 |
| 指标层 | `src/metrics/*` 输出旧结构（`schemaVersion: 1`，顶层 `totals / activity / tasks / collaboration / trust / keywords / highlights / share`），不是页面需要的 `meta + scenes + share + privacy`。口径差异逐条见 C 附录 A |
| 缺失模块 | 没有视图层 `src/report/view.js`、分享层 `src/report/share.js`、结构校验 `src/report/schema.js`、活动摘要 `src/report/summary.js`、时区工具；没有任何测试；`scripts/gen-demo.js` 不存在，但 `package.json` 的 `demo:gen`、`demo` 脚本仍引用它，`demo` 还带着 `--period year` |
| 可复用 | `src/adapters/claude.js`、`codex.js` 已能把会话文件归一化为事件；`src/platform.js` 有三端默认目录与打开浏览器；`src/server.js` 可用，预览正在用它 |
| 重复代码 | `cli.js` 自带一份 `defaultClaudeDirs / defaultCodexHomes`（不含 `~/.config/claude`），与 `platform.js` 不一致；`server.js` 自带一份 `openBrowser`，与 `platform.js` 重复 |
| 标题来源 | Claude 适配器把 `ai-title` 行列入"跳过"清单；而且这类行没有 `timestamp`，在类型判断之前就被时间戳检查丢掉了。Codex 适配器不读 `session_index.jsonl`。因此目前拿不到 C §7.3 的会话标题 |

---

## 1. 数据流与分层

### 1.1 分层

```text
本地会话文件（Claude Code / Codex，只读）
   │ ① 扫描：src/scan.js + src/adapters/*
   ▼
sessions[] + events[]（归一化事件，t 为 UTC 毫秒，时区回退记录除外；会话标题只在内存）  见 C §2.3；本文 §5.1.2
   │ ② 指标：src/metrics/*（按目标时区切分，见 §5.1）
   ▼
metrics（内部指标层，原始数值）                                          见 C §3–§5、§8、§11
   │ ③ 视图层：src/report/view.js + src/report/summary.js（格式化、模板、降级）
   ▼
meta + scenes[]（页面实读字段，全是已格式化的字符串）                     见 §3
   │ ④ 分享层：src/report/share.js（白名单 + 敏感检查 + 项目名哈希）
   ▼
share + privacy.projectNameHashes                                         见 §4
   │ ⑤ 汇总：src/report/build.js → src/report/schema.js 校验 → report.json
   ▼
本地 server（127.0.0.1）── /report.json?tz= ──▶ web/app.js 渲染六页
                        └─ /share.json?tz=  ──▶ web/share.js 画 1080×1920 PNG
```

| 层 | 输入 | 输出 | 不允许做的事 |
| --- | --- | --- | --- |
| ① 扫描 | 会话目录（§6.1） | 事件与会话属性 | 读凭据文件；把 prompt 原文或标题写到任何文件 |
| ② 指标 | 事件、目标时区、锚点时间 | `metrics` | 依赖运行机器的时区；输出项目名、标题、prompt |
| ③ 视图 | `metrics` + 内存中的标题 | `meta`、`scenes` | 输出已废弃字段（§3.4）；输出固定文案 |
| ④ 分享 | `metrics` + `scenes` 中的安全字段 | `share`、`privacy` | 放入项目名、路径、标题、活动摘要、任务详情、模型名、工具名 |
| ⑤ 页面 | `report.json` | DOM、PNG | 做任何指标计算 |

数据来源的演进（MVP 读本地路径 → 账户连接 → 所有 agent）见 C §2.5：新来源只在第 ① 层加一个适配器，第 ②–⑤ 层不变。

页面里仅有的"计算"都是呈现层面的：去掉 `display` 开头的「约」、用正则放大字符串里的数字、按 `value` 算扇区角度、把一句话压成单行并截到 40 个字符。

### 1.2 文案归属

| 类别 | 内容 | 放在哪 | 唯一措辞出处 |
| --- | --- | --- | --- |
| 固定文案 | 场景标题、句式框架、表头、按钮、对话框、错误提示、分享图里的固定小字 | 写死在 `web/app.js`、`web/share.js`、`web/index.html`【原型已有】 | C §6.8 固定文案表 |
| 数据文案 | 数字、单位、标签、时间段、活动摘要、任务详情、项目名、人格名、短标语、一句话、场景 `title` | 生成端视图层写入 `report.json`【待实现】 | 模板与格式见 C §1.2、§6、§7、§8 |

因此 `report.json` 不再携带已不上屏的文案字段（清单见 §3.4）。CLI 终端提示也是数据之外的文字，措辞见 C §10.1。

---

## 2. 逐页映射

列说明：**选择器**取自 `app.js` 生成的 DOM 与 `style.css`；**槽位**指向 C 的章节；**缺失时页面表现**是现有 `app.js` 的真实行为；**生成端输出**是各种降级情况下生成端应写的值（规则本身在 C 定义，这里只写落到字段上的结果）。

### 2.1 公共框架

| 选择器 | 槽位 | 字段 | 缺失时页面表现 | 生成端输出 |
| --- | --- | --- | --- | --- |
| `document.title`、`#report-title`（sr-only `<h1>`） | C §6.8 浏览器标题 | `meta.range.label` | `meta.range` 不存在 → 渲染抛错，整页显示「暂时无法打开周报」+ JS 原始报错文字 | 总是输出，格式见 C §1.2 `rangeLabel` |
| `.date-range`（只在第 1 页） | C §6.1 左下角 | `meta.range.label` | 同上 | 同上 |
| `.scene-header .wordmark` | C §6.8 页眉字标 | — | 固定 `✳ FriNight` | — |
| `.scene-header .demo-label` | C §6.8 演示数据小字 | `meta.demo` | 缺省视为 `false`，不显示 | 真实报告 `false`；演示数据 `true` |
| `.progress-rail a[aria-label]` | C §6.8 场景 `title` | `scenes[i].title` | `aria-label` 为空字符串，圆点照常可点 | 总是输出：`规模 / 节奏 / 任务 / 协作 / 项目 / 画像` |
| `section.scene.scene-{id}#scene-{n}` | C §6.7 场景组合 | `scenes[i].id` | 未知 id → 该页只显示「暂无内容」 | 只输出六个 id 之一；顺序与组合按 C §6.7 |
| 圆点数量 | C §6.7 | `scenes.length` | 随数组长度变化【原型已有】 | 正常 6 页；空周 2 页；有事件但 0 个回合 2–3 页（C §6.7） |
| 启动校验 | C §6.8 错误提示 | `schemaVersion`、`meta`、`scenes` | `schemaVersion !== 3` →「报告版本不匹配，请重新生成报告。」；`meta` 缺失或 `scenes` 为空 →「这份报告缺少场景内容。」 | `schemaVersion: 3`；`scenes` 至少 2 项 |

### 2.2 P1 规模 `scale`

| 选择器 | 槽位 | 字段 | 缺失时页面表现 | 生成端输出 |
| --- | --- | --- | --- | --- |
| `.scene-title` | C §6.1 标题 | — | 固定「这一周」 | — |
| `.hero-line .hero-number` | C §6.1 主数字 | `hero.display` | 缺失或为假值 → 显示「—」。**数字 `0` 也是假值**，所以必须写字符串 `"0"` | 千分位字符串；空周 `"0"` |
| `.hero-line .hero-unit` | C §6.1 | `hero.unit` | 缺省「个回合」 | 固定 `"个回合"` |
| `.sentence-list .metric-sentence`（第 1 句） | C §6.1 第 1 句 | `stats[key=sessions].display`、`.unit` | 该 key 不在 `stats` 里 → 不出这一句 | 非空周总是输出 |
| 第 2 句 | C §6.1 第 2 句 | `stats[key=toolCalls]` | 同上 | 非空周总是输出 |
| 第 3 句 | C §6.1 第 3 句 | `stats[key=tokens].display` + `.unit` | 同上；`unit` 缺省为空 | `tokens = 0` 时不放这一项 |
| 第 4 句 | C §6.1 第 4 句 | `stats[key=cost].display` | 同上；页面会去掉开头的「约」 | 不满足 C §4.4 时不放这一项；`display` 不带「约」 |
| — | — | `stats[i].display` 类型 | **不是字符串时 `.replace` 抛错，整页进入错误状态** | 一律字符串 |

句子顺序由 `app.js` 固定为会话 → 工具调用 → Tokens → 估算花费，与 `stats` 数组顺序无关；`stats` 中其他 key 被忽略。空周输出 `hero = {display: "0", unit: "个回合"}`、`stats: []`，页面只剩「这一周 0 个回合」和日期。

### 2.3 P2 节奏 `rhythm`

| 选择器 | 槽位 | 字段 | 缺失时页面表现 | 生成端输出 |
| --- | --- | --- | --- | --- |
| `.scene-title` | C §6.2 标题 | — | 固定「本周最晚收工」 | — |
| `.time-dial .dial-ring` | — | — | 纯装饰 SVG 圆环 + 12 个刻度 | — |
| `.time-value .time-period` | C §6.2 小字 | `latest.period` | 显示空 | 按 C §3.9 时间段表 |
| `.time-value .num` | C §6.2 钟面数字 | `latest.display` | 显示「—」 | `HH:MM`，目标时区（§5.1） |
| `.latest-context h3` | C §6.2 小标题 | `latest.activity` | 缺失 → 整块换成 `<p>`「这次会话暂时没有内容摘要。」，`detail` 也不显示 | 总是输出（L1 拿不到退 L0，见 §5.2） |
| `.latest-context p` | C §6.2 说明段 | `latest.detail` | 缺失 → 只显示小标题 | 总是输出 L0 统计句 |
| — | C §6.2 时间溯源 | `latest.occurredAt`、`latest.localDate`、`latest.timezone` | 页面不读 | 【待实现】，见 §5.1 |

周期内没有回合 → 不输出该场景。`scene.latest` 整个缺失时，`app.js` 会走旧数据兼容分支，从旧字段里找「收工在 HH:MM」（§7 G5）；生成端不得依赖这条分支。

### 2.4 P3 任务 `tasks`

| 选择器 | 槽位 | 字段 | 缺失时页面表现 | 生成端输出 |
| --- | --- | --- | --- | --- |
| `.scene-title` | C §6.3 标题 | — | 固定「这周都在做什么」 | — |
| `.task-pie .pie-sector .pie-slice.slice-{i % 6}` | C §6.3 饼图 | `pie[i].value` | 缺失时退用 `ratio`，再缺按 0；值为 0 的项不画扇区 | 会话数（整数） |
| `.task-pie .pie-value` | C §6.3 片内百分比 | `pie[0].display` | 只在第一项占比 >18% 时写 | `pctLR`（C §1.3） |
| 全部 `value` 为 0 | C §6.3 空状态 | — | 饼图位置显示 `p.muted`「还没有任务记录」，下方前三名列表照常按数组渲染 | 非空周不会出现；有事件无回合时按 C §6.7 处理 |
| `.task-ranking .task-rank-row`（前 3 行） | C §6.3 前三名 | `pie[0..2].label`、`.display` | 不足 3 项就少几行；`label` 缺失显示空 | 只输出会话数 ≥1 的类别，每类一项，1–6 项，按 C §5.3 排序 |
| `.task-row-detail .task-session` | C §6.3 展开详情 | `pie[i].sessionDisplay` | 缺失 → 不显示这一小段 | `"{n} 个会话"` |
| `.task-row-detail > span` | C §6.3、§7 | `pie[i].detail` | 缺失 → 显示「暂无更多记录」 | 总是输出（L1 拿不到退 L0） |
| `.task-other-detail .task-other-heading` | C §6.3 第 4 名以后 | `pie[3..5]` | 选中第 4 名以后的扇区时出现 | 同上 |
| `#task-announcement`（`aria-live`） | C §6.8 读屏播报 | `label`、`display`、`sessionDisplay`、`detail` | 缺失部分为空 | 同上 |
| — | — | `scene.pie` 整个缺失 | 退用旧字段（§3.4、§7 G5） | 总是输出 `pie` |

第一项默认展开；悬停、聚焦、点击或方向键选择扇区时，对应行高亮并展开【原型已有】。

### 2.5 P4 协作 `together`

| 选择器 | 槽位 | 字段 | 缺失时页面表现 | 生成端输出 |
| --- | --- | --- | --- | --- |
| `.scene-title` | C §6.4 标题 | — | 固定「你定方向，它来执行」 | — |
| `.hero-line .hero-number` + `.hero-unit`「自动放行」 | C §6.4 主数字 | `ratio.rightText` | `ratio` 为 `null` 或缺失 → 整行不出 | `D ≥ 5`：`pct`；`D < 5` 或只有 Codex：`null` |
| `.collaboration-lines .metric-sentence` | C §6.4 第 1 行 | `split.right.label`、`.display` | `split.right` 为 `null` → 不出这一行 | Claude：`{label: "它直接做", display}`；Codex 有审批请求：`{label: "它请你审批", display}`；否则 `null` |
| `.approval-line` + `.approval-detail` | C §6.4 第 2 行 | `split.left.label`、`.display`、`.sub` | `split.left` 为 `null` → 不出；**`sub` 缺失时行尾剩一个孤立的「·」**；`sub` 里的数字会被自动放大 | Claude：`{label: "你过目", display, sub: "调整 {n} · 拒绝 {n}"}`；Codex：`{label: "你打断它", display, sub}`，`sub` 在 `turns ≥ 10` 时为「每百回合 {x} 次」，`1 ≤ turns < 10` 时为「共 {turns} 个回合」，`turns = 0` 时不给 `split.left`（C §6.4） |
| `.sentiment-line` | C §6.4 第 3 行 | `sentiment.counts.praise`、`.criticism` | `sentiment.counts` 缺失 → 不出这一行 | `turns ≥ 1` 时输出两个整数 |

三项全部为空时不输出该场景（C §6.4）。§3.4 中 `together` 一行列出的旧字段不再被读取。

### 2.6 P5 项目 `work`

| 选择器 | 槽位 | 字段 | 缺失时页面表现 | 生成端输出 |
| --- | --- | --- | --- | --- |
| `.scene-title` | C §6.5 标题 | — | 固定「这一周的项目」 | — |
| `.project-table thead` | C §6.5 表头 | — | 固定「项目 / 对话回合 / 占比」 | — |
| `.project-table tbody th` | C §6.5 项目名 | `projects[i].name`；开关勾选时读 `.alias` | 读到的字段缺失时显示空 | `name` 为显示名；`--redact` 时 `name` 也写别名 |
| `.project-table td:first-of-type` | C §6.5 回合数 | `projects[i].turnsDisplay` | 缺失 → 从旧字段（§3.4）里含「回合」的一条抠数字；再缺显示「—」 | 千分位字符串 |
| `.project-table td:last-child` | C §6.5 占比 | `projects[i].display` | 缺失显示「—」 | `pct` |
| `tr.primary-project` | C §6.5 主项目 | 数组第 1 项 | 第 1 行绿色 | 按 C §6.5 排序，最多 4 行 |
| `.longest-line` | C §6.5 最长会话 | `highlights[id=longest].display` | 找不到这一条 → 不出这一行；字符串里的数字自动放大 | `dur` 格式；没有可计算会话时输出 `highlights: []` |
| `.redact-toggle #redact-toggle` | C §6.5 开关 | `meta.redact.locked` | `true` → 强制勾选并禁用；状态存 `sessionStorage['frinight.redact.v2']` | CLI `--redact` 时 `true`，否则 `false` |

### 2.7 P6 画像 `you`

| 选择器 | 槽位 | 字段 | 缺失时页面表现 | 生成端输出 |
| --- | --- | --- | --- | --- |
| `.persona-glyph use[href="./glyphs.svg#glyph-{id}"]` | C §6.6 图形 | `persona.id` | 不在 10 个 id 内 → 用 `steady`；`persona` 整个缺失 → 当作 `{id: "steady", name: "稳健搭子"}` | 10 个 id 之一（C §8.2） |
| `.persona-kicker` | C §6.6 小字 | — | 固定「这周的你是」 | — |
| `.persona-name` | C §6.6 人格名 | `persona.name` | 显示空 | C §8.2 名称 |
| `.persona-tagline` | C §6.6 短标语 | `persona.taglineShort` | 缺失 → 不出这一行 | C §8.3 |
| `.wish-block #wish-edit #wish-value` | C §6.6 一句话 | `wish.text`；`localStorage[wish.storageKey]` 优先 | 两者都缺 → 「下周见。」 | 总是输出 `wish.text` |
| `#wish-reset` | C §6.6 恢复默认 | `wish.text` | 当前句不等于 `wish.text` 时出现；`wish` 对象缺失时点击会抛错 | 同上 |
| — | C §8.5 存储键 | `wish.storageKey` | 缺失 → 改写只在当前页面有效，刷新即丢 | 正式报告 `frinight.wish.{meta.range.localFrom}`；演示数据 `frinight.wish.demo.{meta.range.localFrom}`（C §8.5） |
| `#share-button.share-trigger` | C §6.6 主按钮 | `report.share` | **只有严格等于 `null` 才禁用**；字段缺失（`undefined`）时按钮可用，点开后 `/share.json` 返回 404，`share.js` 会退回演示分享数据 | 总是写出 `share` 键：对象或 `null`（§7 G13） |
| `.wish-dialog` | C §6.8 编辑对话框 | — | 固定文案；输入压成单行并截到 40 个字符 | — |

**数据文字长度上限**（由 §0.2 的不换行槽位推出，生成端负责遵守；超出时页面会裁切而不是换行）：

| 字段 | 上限 | 现有内容是否满足 |
| --- | --- | --- |
| `persona.name` | 5 个汉字 | 满足（最长「严格评审官」） |
| `split.left.label`、`split.right.label` | 5 个汉字 | 满足（最长「它请你审批」） |
| `split.left.sub` | 12 个字符（数字为 1–2 位时）；数字更长时生成端无法缩短 | 现有示例满足（「调整 9 · 拒绝 14」「每百回合 5.8 次」「共 8 个回合」）；三位数以上需在 320px 宽度实测（§7 G14） |
| `pie[i].label` | 4 个汉字（C §5.3） | 满足 |
| `hero.display` | 6 个字符（`99,999`） | 一周的回合数不会超过 |
| `latest.activity` | 24 个字符（「处理「」」4 个字符 + 标题最多 20 字；页面另加的「你当时正在」不算在字段里） | 会换行，按 C §7.3 截断即可 |

---

## 3. `report.json` 契约

`schemaVersion` 保持 **3**（`app.js` 按 3 校验）。本节定义的是 v3 的"页面实读字段"精简集，不引入 v4。

### 3.1 页面实读且必填

"必填"是**生成端契约**：该场景存在时，生成端必须写出。缺失时的后果因字段而异，不一定可见：可能让页面报错、出现「—」或兜底句，也可能悄悄丢掉一项功能。不可见的几项列在表后。

| 字段 | 类型与约束 | 读取处（`app.js`） |
| --- | --- | --- |
| `schemaVersion` | 数字 `3` | `boot()` |
| `meta` | 对象 | `boot()` |
| `meta.range.label` | 字符串，`rangeLabel` 格式 | `render()`：标题、`.date-range` |
| `meta.demo` | 布尔 | `.demo-label` |
| `meta.redact.locked` | 布尔 | `#redact-toggle`、`render()` |
| `scenes` | 非空数组，顺序即页序，`id` 不重复 | `boot()`、`render()` |
| `scenes[].id` | `scale` \| `rhythm` \| `tasks` \| `together` \| `work` \| `you` | `renderers[scene.id]` |
| `scenes[].title` | 字符串 | 导航圆点 `aria-label` |
| `scale.hero.display` | 字符串（空周 `"0"`） | `scale()` |
| `scale.hero.unit` | `"个回合"` | `scale()` |
| `scale.stats` | 数组，可为空；元素 `{key, display: string, unit?: string}` | `scale()` |
| `rhythm.latest.display` | `HH:MM` | `rhythm()` |
| `rhythm.latest.period` | 字符串 | `rhythm()` |
| `rhythm.latest.activity` | 字符串 | `rhythm()` |
| `tasks.pie` | 数组 1–6 项 | `taskItems()` |
| `tasks.pie[].label` / `.display` / `.value` / `.sessionDisplay` | 字符串 / 字符串 / 非负数 / 字符串 | `pieChart()`、`tasks()`、`bindTasks()` |
| `work.projects` | 数组 1–4 项 | `work()` |
| `work.projects[].name` / `.alias` / `.turnsDisplay` / `.display` | 字符串 | `work()` |
| `you.persona.id` / `.name` | 字符串 | `persona()` |
| `you.wish.text` / `.storageKey` | 字符串 | `render()`、`updateWish()`、`resetWish()` |
| `privacy.projectNameHashes` | 字符串数组，可为空 | 传给 `openShare()` |
| `share` | 对象或 `null`，**键必须存在** | `#share-button` |

缺失后页面不报错、但行为改变的字段：

| 字段 | 缺失时 |
| --- | --- |
| `meta.demo` | 视为 `false`，不显示「演示数据」 |
| `meta.redact.locked` | 视为未锁定，`--redact` 的报告也能取消勾选「隐藏项目名」 |
| `scenes[].title` | 导航圆点的无障碍名称为空 |
| `scale.hero.unit` | 退回「个回合」 |
| `rhythm.latest.period` | 钟面上方小字为空 |
| `tasks.pie[].sessionDisplay` | 展开详情里不显示会话数 |
| `you.wish.storageKey` | 改写的一句话不保存，刷新即丢 |
| `privacy.projectNameHashes` | 退回空数组，**分享图对一句话的项目名检查被静默关闭**。这是隐私风险，`schema.js` 必须断言该字段存在且为数组 |

### 3.2 页面实读但可选

| 字段 | 省略或 `null` 时页面表现 | 何时省略（规则见 C） |
| --- | --- | --- |
| `scale.stats[key=tokens]` | 不出 Tokens 句 | `tokens = 0`（C §6.1） |
| `scale.stats[key=cost]` | 不出花费句 | 不满足展示门槛（C §4.4） |
| `scale.stats[].unit` | 数字后无单位 | 只有 `tokens` ≥1 万时给 |
| `rhythm.latest.detail` | 只显示小标题 | 生成端总会给；仅旧数据缺失 |
| `tasks.pie[].detail` | 显示「暂无更多记录」 | 生成端总会给；仅旧数据缺失 |
| `together.ratio` | 不出主数字 | `D < 5` 或只有 Codex（C §6.4） |
| `together.split.right` | 不出第 1 行 | Codex 分支（D = 0）且无审批请求 |
| `together.split.left` | 不出第 2 行 | Codex 分支 `turns = 0` |
| `together.sentiment.counts` | 不出第 3 行 | `turns = 0` |
| `work.highlights` | 不出最长会话行 | 没有可计算的会话；有值时只放 `{id: "longest", display}` |
| `you.persona.taglineShort` | 不出短标语行 | 生成端总会给 |

`meta` 中被页面读取的只有 `range.label`、`demo`、`redact.locked` 三项。

### 3.3 生成端附加字段（页面不读，照常输出）

| 字段 | 用途 |
| --- | --- |
| `meta.brand`（`"FriNight"`）、`meta.generator {name, version}` | 诊断 |
| `meta.generatedAt`（ISO）、`meta.generatedDate`（目标时区 `YYYY-MM-DD`） | 诊断；与 `share.generatedDate` 相同 |
| `meta.empty` | CLI 与测试 |
| `meta.range.kind`（`"last7"`）、`.from`、`.to`（UTC ISO）、`.localFrom`（目标时区下周期第一天 `YYYY-MM-DD`）、`.days`（7）、`.timezone`（IANA） | 时区溯源（§5.1）；`wish.storageKey` 与一句话的选句种子用 `localFrom`（C §8.5） |
| `meta.platform`（`win32` \| `darwin` \| `linux`） | 诊断 |
| `rhythm.latest.occurredAt`、`.localDate`、`.timezone` | 时区溯源与测试（§5.1） |
| `tasks.pie[].id` | 测试 |
| `you.persona.tagline` | 与 `share.persona.tagline` 保持一致（C §6.6） |
| `metrics` | 可选的内部指标层，字段见 C §11。页面不读；默认写入报告文件与 `/report.json`，供 CLI 摘要、`--json` 与测试使用。它不含项目名、标题与 prompt |

### 3.4 已废弃，可不输出

以下字段只交代历史。生成端不输出；`app.js` 读到也不渲染（标注"兼容分支"的除外，见 §7 G5）。

| 位置 | 字段 |
| --- | --- |
| 所有场景 | `code`（英文眉标）、`headline`、`state`、`footnote`（脚注）、`tables`（数据表弹窗） |
| `scale` | `kicker`、`subline`、`sources`（来源条）、`hero.value`、`stats[].label`、`stats[].delta`（数字卡对比） |
| `rhythm` | `caption`（兼容分支）、`heat`（热力图矩阵）、`callouts` |
| `tasks` | `caption`、`bars`（兼容分支，含 `rank`、`isOther`、`ratio`） |
| `together` | `quote`、`ratio.left / right / leftText`（对照面板比例条）、`split.right.sub`、`sentiment.position / negLabel / posLabel`（情绪刻度）、`sentiment.counts.neutral` |
| `work` | `headlineRedacted`、`projects[].ratio`、`projects[].meta`（兼容分支）、`highlights` 中 `longest` 以外的条目、`highlights[].label / detail` |
| `you` | `kicker`（页面写死）、`persona.traits`、`wish.options / index / maxLength`（移到 `metrics.wish`）、`wishHint`、`actions`（含复制一句话）、`privacyLine` |
| 场景 id | `persona`（`app.js` 仍把它当 `you` 的别名，生成端只用 `you`） |

### 3.5 `privacy.projectNameHashes` 的生成

`web/share.js` 的 `checkWish()` 先把一句话截到 40 个码点、转小写，再对**每一个子串**做 SHA-256，与哈希表做集合比对。为了与之匹配，生成端按下面的方式产出：

```text
names  = 全部项目的显示名（C §2.1 归一化后的最后一段；不只是表格里的前 4 个；排除「未知项目」）
key    = name.normalize('NFC').toLowerCase()      // 必须用 JS 的 toLowerCase，与浏览器一致；不用 toLocaleLowerCase
hash   = SHA-256(UTF-8(key))，输出 64 位小写十六进制
result = 去重后按字典序排列的 hash 数组
```

- 比对是"整串相等"，所以项目名只要作为子串出现在一句话里（不分大小写）就会命中；项目名长度超过 40 个码点时永远不会命中，照常输出无害。
- `--redact` 时同样输出：哈希由真实项目名算出，报告里不出现名字本身。
- 浏览器端用 `crypto.subtle`，只在安全上下文可用。server 只绑定 `127.0.0.1`，通过本机或 SSH 端口转发访问都属于安全上下文。若在非安全上下文且哈希表非空，`checkWish()` 一律判为不通过，分享图改用默认句。
- 示例：`frinight` → `9a230a8e79dfaaffbb8bc68c409fd0ce5c9be49d6de4399d207276487e8989d6`。

### 3.6 精简示例

只含页面实读字段；能被现有 `app.js` 正常渲染出六页；数值与 C §11.2 自洽（`612 + 111 = 723`，`612 / 723 = 85%`；`182 + 63 + 48 = 293`；任务会话 `11 + 4 + 4 + 2 + 2 + 1 = 24`，占比按最大余数法合计 100%）。`share` 与 §4.5 的示例相同；三个哈希按 §3.5 以字典序排列，依次是 `paper-notes`、`frinight`、`little-tools` 的 SHA-256。任务标签与排序按 C §5.2、§5.3 书写（阅读翻译与办公文档会话数相同，按 C §5.2 表中顺序阅读翻译在前；讨论与写作同理），详情文字分别示范了 L1 与 L0 两档（C §7）。

```json
{
  "schemaVersion": 3,
  "meta": {
    "range": { "label": "11月14日 – 11月20日" },
    "demo": false,
    "redact": { "locked": false }
  },
  "scenes": [
    {
      "id": "scale",
      "title": "规模",
      "hero": { "display": "293", "unit": "个回合" },
      "stats": [
        { "key": "sessions", "display": "24" },
        { "key": "toolCalls", "display": "1,862" },
        { "key": "tokens", "display": "2050", "unit": "万" },
        { "key": "cost", "display": "$41.29" }
      ]
    },
    {
      "id": "rhythm",
      "title": "节奏",
      "latest": {
        "display": "02:17",
        "period": "凌晨",
        "activity": "处理「调整分享图的排版」",
        "detail": "这次会话从 23:41 聊到 02:17，共 18 个回合，主要在改文件。"
      }
    },
    {
      "id": "tasks",
      "title": "任务",
      "pie": [
        { "label": "写代码", "display": "46%", "value": 11, "sessionDisplay": "11 个会话", "detail": "包括「搭建周报页面」「补齐分享图导出和移动端样式」等" },
        { "label": "阅读翻译", "display": "17%", "value": 4, "sessionDisplay": "4 个会话", "detail": "包括「翻译浏览器文档」「梳理可访问性笔记」等" },
        { "label": "办公文档", "display": "17%", "value": 4, "sessionDisplay": "4 个会话", "detail": "共 40 个回合，主要在改文件和跑命令。" },
        { "label": "讨论", "display": "8%", "value": 2, "sessionDisplay": "2 个会话", "detail": "包括「讨论周报页面的配色」和「梳理下周要做的事」" },
        { "label": "写作", "display": "8%", "value": 2, "sessionDisplay": "2 个会话", "detail": "共 15 个回合，主要在改文件。" },
        { "label": "其他", "display": "4%", "value": 1, "sessionDisplay": "1 个会话", "detail": "共 8 个回合，主要在跑命令。" }
      ]
    },
    {
      "id": "together",
      "title": "协作",
      "ratio": { "rightText": "85%" },
      "split": {
        "right": { "label": "它直接做", "display": "612" },
        "left": { "label": "你过目", "display": "111", "sub": "调整 9 · 拒绝 14" }
      },
      "sentiment": { "counts": { "praise": 21, "criticism": 12 } }
    },
    {
      "id": "work",
      "title": "项目",
      "projects": [
        { "name": "frinight", "alias": "项目 A", "turnsDisplay": "182", "display": "62%" },
        { "name": "paper-notes", "alias": "项目 B", "turnsDisplay": "63", "display": "22%" },
        { "name": "little-tools", "alias": "项目 C", "turnsDisplay": "48", "display": "16%" }
      ],
      "highlights": [{ "id": "longest", "display": "3.2 小时" }]
    },
    {
      "id": "you",
      "title": "画像",
      "persona": { "id": "delegator", "name": "甩手掌柜", "taglineShort": "方向你来定，执行交给它。" },
      "wish": { "text": "我来定方向，它来把事情做完。", "storageKey": "frinight.wish.2026-11-14" }
    }
  ],
  "share": {
    "v": 1,
    "brand": "FriNight",
    "period": "11月14日 – 11月20日",
    "generatedDate": "2026-11-20",
    "demo": false,
    "hero": { "value": 293, "display": "293", "label": "个回合" },
    "stats": [
      { "key": "sessions", "label": "会话", "display": "24" },
      { "key": "tokens", "label": "Tokens", "display": "2050 万" },
      { "key": "autoApproveRate", "label": "自动放行", "display": "85%" },
      { "key": "cost", "label": "估算花费", "display": "$41.29" }
    ],
    "topTasks": [
      { "label": "写代码", "display": "46%" },
      { "label": "阅读翻译", "display": "17%" },
      { "label": "办公文档", "display": "17%" }
    ],
    "persona": { "id": "delegator", "name": "甩手掌柜", "tagline": "你把方向盘交出去，只在关键时刻踩一脚刹车。" },
    "wish": { "text": "我来定方向，它来把事情做完。" }
  },
  "privacy": {
    "projectNameHashes": [
      "3c6aa45b818976e55d5563c355eb91cffa34e83573a16882c9b0250ef9d581ad",
      "9a230a8e79dfaaffbb8bc68c409fd0ce5c9be49d6de4399d207276487e8989d6",
      "fb7e014323e84378acc60e7ce327c7644fc1baa03dba736ed56b4aa866766a44"
    ]
  }
}
```

---

## 4. `share.json` 契约与分享图槽位

### 4.1 交付方式

- `share` 由 `src/report/share.js` 生成，作为 `report.share` 写入报告；server 的 `GET /share.json` 返回同一对象【原型已有】。
- `web/share.js` 只 `fetch('/share.json')`，404 时退回 `./demo-share.json`；**不读 `report.json` 的其他部分**。页面只额外传入两样东西：当前一句话 `wish` 和 `privacy.projectNameHashes`【原型已有】。
- 空周与有事件但 0 个回合时 `share: null`（C §9.4），页面主按钮禁用。

### 4.2 逐字段要求（取自 `share.js` 源码）

顶层键只能出自 `share.js` 的允许清单（本表列出的键，加上 §7 G4 所列已不绘制的旧键），出现其他键即报「分享数据格式不匹配。」。

| 字段 | 是否必填 | 校验 | 是否绘制 | 生成端输出 |
| --- | --- | --- | --- | --- |
| `v` | 必填 | 必须 `=== 1` | 否 | `1` |
| `brand` | 必填 | 字符串 + 敏感检查 | 左上角 | `"FriNight"` |
| `period` | 必填 | 字符串 + 敏感检查 | 右上角 | 同 `meta.range.label` |
| `generatedDate` | 必填 | 字符串 + 敏感检查 | 页脚右侧；下载文件名 `frinight-{generatedDate}.png` | 目标时区 `YYYY-MM-DD` |
| `demo` | 可选 | 无 | 页脚左侧是否带「 · 演示数据」 | 布尔 |
| `hero` | 必填（对象） | 缺失时抛 JS 错误，弹窗显示原始报错 | — | — |
| `hero.display` | 必填 | 字符串 + 敏感检查 | 主句大数字 | 回合数，`int` |
| `hero.label` | 必填 | 字符串 + 敏感检查 | 主句单位 | `"个回合"` |
| `hero.value` | 可选 | 无 | 否 | 回合数（整数），与 C §9.1 一致 |
| `stats` | 必填 | **长度必须恰好为 4**，否则「分享数据格式不匹配。」 | 四行统计 | 取法见 §4.3 |
| `stats[].key` | 必填 | 无 | 决定前后缀（§4.4） | C §9.2 的 key |
| `stats[].label` | 必填 | 字符串 + 敏感检查（即使已知 key 不用它，也必须是字符串） | 只有未知 key 才作为前缀 | C §9.2 的 label |
| `stats[].display` | 必填 | 字符串 + 敏感检查；开头的「约」会被去掉 | 大号数字 | C §9.2 格式；Tokens 写成 `"2050 万"` |
| `topTasks` | 必填（数组） | 缺失时抛 JS 错误；元素的 `label`、`display` 字符串 + 敏感检查；长度不校验 | 取前 3 项 | 任务页前三项 |
| `topTasks[].ratio` | 可选 | 无 | 否 | 不输出 |
| `persona.name` | 必填 | 字符串 + 敏感检查 | 人格名 | C §8.2 |
| `persona.tagline` | 必填 | 字符串 + 敏感检查 | **否** | C §8.3 长标语 |
| `persona.id` | 可选 | 无 | 否（分享图不画人格图形） | 输出 |
| `wish.text` | 必填 | 字符串 + 敏感检查 | 用户改写未通过检查时使用 | 与 `you.wish.text` 完全相同 |
| `wish.source` | 可选 | 无 | 否 | 不输出 |
| `empty` | 可选 | 无 | 否 | 不输出（只有至少 1 个回合的周才有 `share`；空周与 0 个回合时为 `null`） |
| §7 G4 所列已不绘制的旧键 | 可选 | 无 | 否 | 不输出（仍在允许清单里，见 §7 G4） |

### 4.3 四句统计的取法

按 C §9.2 的顺序（`sessions → tokens → autoApproveRate → cost → toolCalls → activeTime → activeDays`）过滤出"可用"的项，取前 4 个。因为 `sessions`、`toolCalls`、`activeTime`、`activeDays` 恒可用，非空周总能凑满 4 句，满足 `share.js` 的长度要求。生成端在写出前断言 `stats.length === 4`，不满足就把 `share` 置为 `null` 并在 CLI 报错（这属于程序错误，不是降级）。

### 4.4 句式落点

`share.js` 按 `key` 选前后缀（每行 = 前缀 + 绿色大号数字 + 后缀）。下表是定稿措辞，与页面句式一致（C §1.4）：

| key | 前缀 | 后缀 | 示例 |
| --- | --- | --- | --- |
| `sessions` | 本周活跃主会话 | 个 | 本周活跃主会话 **24** 个 |
| `tokens` | 消耗了 | Tokens | 消耗了 **2050 万** Tokens |
| `autoApproveRate` | 自动放行 | 的操作 | 自动放行 **85%** 的操作 |
| `cost` | `stat.label`（估算花费或部分估算花费） | — | 估算花费 **$41.29**；部分计价时图下注明仅含已计价用量 |
| `toolCalls` | 调用了 | 次工具 | 调用了 **1,862** 次工具 |
| `activeTime` | 活跃时长 | — | 活跃时长 **21.5 小时** |
| 其他（含 `activeDays`） | `stat.label` | — | 活跃天数 **6 天** |

`web/share.js` 的 `phrasing` 表目前还是旧措辞（`tokens`：「共使用 … Tokens」；`toolCalls`：「共调用工具 … 次」），改这两项【待实现】，见 §5.3；其余各行【原型已有】。

### 4.5 敏感检查与一句话

**敏感检查** `sensitive(text)`：以下任一成立即判敏感，**整张图不生成**，提示「分享图检查未通过，已阻止生成。」

- 含字符 `/`、`~`、`\`、`@` 之一；
- 正则（**整条不分大小写**）命中：`[a-z]:`（任一英文字母紧跟半角冒号）、`www.`、`http:` / `https:`、`sk-`、`ghp_`、`github_pat_`、`AKIA`、`xoxb-` / `xoxp-`、32 位以上十六进制串、JWT 三段式。

由于不分大小写，`sk-` 会命中 `task-list`、`desk-top` 这类普通英文，`AKIA` 也会命中小写 `akia`。数字加冒号（`23:00`）与全角冒号「：」不受影响。

**一句话的检查与回退**（页面传入的 `wish` 总是非空，所以每次都会检查）：

1. 换行替换为空格、去首尾空白、截到 40 个码点；
2. 命中敏感检查 → 不用；
3. `projectNameHashes` 非空时逐个子串比对（§3.5），命中 → 不用；浏览器没有 `crypto.subtle` 时也判为不用；
4. 不用时改画 `share.wish.text`，并在弹窗提示「这句话含有路径或项目名，分享图已使用默认句。」。

**示例**（合法，能通过 `share.js` 的全部校验；与 §3.6 中的 `share` 相同）：

```json
{
  "v": 1,
  "brand": "FriNight",
  "period": "11月14日 – 11月20日",
  "generatedDate": "2026-11-20",
  "demo": false,
  "hero": { "value": 293, "display": "293", "label": "个回合" },
  "stats": [
    { "key": "sessions", "label": "会话", "display": "24" },
    { "key": "tokens", "label": "Tokens", "display": "2050 万" },
    { "key": "autoApproveRate", "label": "自动放行", "display": "85%" },
    { "key": "cost", "label": "估算花费", "display": "$41.29" }
  ],
  "topTasks": [
    { "label": "写代码", "display": "46%" },
    { "label": "阅读翻译", "display": "17%" },
    { "label": "办公文档", "display": "17%" }
  ],
  "persona": { "id": "delegator", "name": "甩手掌柜", "tagline": "你把方向盘交出去，只在关键时刻踩一脚刹车。" },
  "wish": { "text": "我来定方向，它来把事情做完。" }
}
```

逐条对照：`v === 1`；顶层 10 个键全在允许清单内；`stats` 恰好 4 项；12 种需检查的字段（共 22 个字符串：`brand`、`period`、`generatedDate`、`hero.display`、`hero.label`、`stats[].label`、`stats[].display`、`topTasks[].label`、`topTasks[].display`、`persona.name`、`persona.tagline`、`wish.text`）全是字符串，且都不含 `/ ~ \ @`、没有"字母加冒号"、没有 `sk-` 等片段、没有长十六进制串。

### 4.6 画布槽位（1080×1920，底色 `#FEFDF8`，取自 `share.js`）

坐标为文字基线的 x / y。`fit()` 会先把字号最多缩到 80%，仍放不下则截断并加「…」；`sentence()` 把整行按比例缩小到可用宽度。

| # | 槽位 | 内容 | x / y | 字号与样式 | 可用宽度 |
| --- | --- | --- | --- | --- | --- |
| 1 | 品牌 | `brand` | 88 / 141 | Manrope 600 38px，绿色 | 350 |
| 1 | 日期 | `period` | 590 / 141 | 400 27px，次要色 | 402 |
| 2 | 小字 | 「这一周」 | 88 / 269 | 400 35px，次要色 | 904 |
| 3 | 主句 | `hero.display` + `hero.label` | 78 / 482 | 数字 Manrope 600 210px 绿色；单位 400 40px；间距 30 | 914 |
| 4 | 四句统计 | `stats[0..3]` | 88 / 688、790、892、994（`688 + i × 102`） | 前后缀 400 31px；数字 Manrope 600 53px 绿色；间距 22 | 904 |
| — | 分隔线 | — | 88 / 1060 | 904×2，`#DEE8DD` | — |
| 5 | 任务区标题 | 「这周在做什么」 | 88 / 1131 | 400 31px，次要色 | 904 |
| 5 | 前三名 | `topTasks[0..2]` | 色点圆心 (98, y − 11) 半径 9；标签 132 / y；占比 830 / y；y = 1202、1272、1342 | 标签 400 35px；占比 Manrope 600 42px 绿色；色点依次 `#2D8267`、`#9ABCA1`、`#E6B78B` | 标签 660；占比 162 |
| — | 分隔线 | — | 88 / 1394 | 同上 | — |
| 6 | 人格区标题 | 「这周的你是」 | 88 / 1465 | 400 30px，次要色 | 904 |
| 6 | 人格名 | `persona.name` | 88 / 1558 | 600 71px，墨色 | 904 |
| 6 | 一句话 | `「{wish}」` | 88 / 1640，第二行 88 / 1695 | 400 37px，墨色；首行宽度 <890 时换行，最多两行，第二行超长加「…」 | 904 |
| 7 | 页脚左 | `FriNight` 或 `FriNight · 演示数据` | 88 / 1812 | 400 25px，次要色 | 620 |
| 7 | 页脚右 | `generatedDate` | 775 / 1812 | Manrope 400 25px，次要色 | 217 |

弹窗「留住这一周」只有预览图、「下载 PNG」和「复制图片」（浏览器支持 `ClipboardItem` 时才出现），没有任何开关【原型已有】。

---

## 5. 关键实现约定

### 5.1 用户时区与最晚收工（用户指定）

> 用户原话："时区需要根据用户的实际时区来写，默认用北京时间，如果 session 中的时区不一致需要转换，这一点写入实现代码的方案里。"

**5.1.1 目标时区的优先级**

| 优先级 | 来源 | 说明 |
| --- | --- | --- |
| 1 | 用户显式指定：CLI `--timezone <IANA>` | 指定后忽略浏览器时区 |
| 2 | 浏览器实际时区：页面取 `Intl.DateTimeFormat().resolvedOptions().timeZone`，随请求传给本地 server | 只在通过页面查看时存在 |
| 3 | 默认 `Asia/Shanghai`（北京时间，UTC+08:00） | 无浏览器的 CLI（`scan`、`--json`）、浏览器时区读取失败或校验不通过时 |

- 一律使用 IANA 时区名并校验：长度 ≤64、只含字母数字与 `_ + - /`，且 `new Intl.DateTimeFormat('en-US', {timeZone})` 不抛错；采用其 `resolvedOptions().timeZone` 作为规范名。
- **不得**把 SSH 开发机或服务器的时区（`TZ` 环境变量、`Intl` 默认时区）、也不得把某个 session 记录里的时区当作用户时区。
- `--timezone` 校验不通过 → `UsageError`，退出码 2。浏览器传来的值校验不通过 → 忽略，改用默认值。

**5.1.2 先统一成 UTC 瞬时值，再换算**

适配器为每个事件保留原始时间字符串的形态（是否带偏移）、来源时区（若记录里有）和精度，并按下表得到 UTC 毫秒值 `t`（回退记录的 `t` 在生成报告时才确定，见表）：

| 原始时间 | 解析 |
| --- | --- |
| 带 `Z` 或数值偏移的 ISO 时间（`2026-11-19T18:17:00.000Z`、`2026-11-19T10:17:00-08:00`） | 直接得到 UTC 瞬时值。本机实测 Claude Code 与 Codex 的 `timestamp` 都是带 `Z` 的 UTC 字符串 |
| Unix 时间戳（秒或毫秒） | 直接得到 UTC 瞬时值 |
| 只有本地日期时间，且该 session 记录了 IANA 时区 | 按该 session 的时区（"来源时区"）解释。字段来源：Codex 读 `world_state.payload.state.environments.timezone`（本机实测值为开发机的 `Asia/Hong_Kong`，演示数据的 `Asia/Hong_Kong` 即由此而来）；Claude Code 目前没有可用字段。来源时区**只用来解释无偏移的时间**，不参与 §5.1.1 的目标时区优先级 |
| 只有本地日期时间，也没有 session 时区 | 按目标时区解释。扫描时还不知道目标时区，所以适配器保留本地墙钟值并标记 `tzFallback`，由 `buildReport` 按当次目标时区解析出 `t`；记 `metrics.warnings.timezoneFallbacks += 1`，CLI 打印 C §10.1 的回退提示 |
| 上两行中落在夏令时回拨的重复时段或跳时的空缺时段 | 无法用原始偏移消歧，标记 `ambiguous` 或 `nonexistent`，计入诊断，按下方「歧义记录的处理」参与统计；**不静默猜测精确时刻** |

**歧义记录的处理**：

| 统计 | 是否参与 | 用哪个 `t` |
| --- | --- | --- |
| 回合、会话、Tokens、工具调用、情绪、协作四标签、打断 | 照常参与 | 计数不依赖精确时刻 |
| 最近 7 天切分、按天归属、活跃天数、作息日、项目与任务归属 | 照常参与 | 重复时段取较早的候选；空缺时段按跳时前的偏移换算（相当于顺延到跳时之后） |
| 活跃时长、会话活跃时长 | 照常参与 | 同上 |
| 最晚收工排名、夜间占比、高峰小时 | **不参与** | — |

不带偏移的字符串**不得**交给 `Date.parse`（它会按运行机器的时区解释）；先用正则判断有无偏移，再走上表。

之后所有统计都在"目标时区下的本地日期与时间"上进行：先把每个 `t` 换算到目标时区，再做最近 7 天切分（C §1.1）、按天归属、作息日、最晚收工（C §3.9）、夜间占比、活跃天数与高峰小时（C §3.5）。**不能直接比较各 session 原始的 `HH:mm` 字符串**。例：`2026-11-19T18:17:00Z` 与 `2026-11-19T10:17:00-08:00` 是同一瞬间，在北京时间都显示为 `2026-11-20 02:17`。

实现要点（零依赖，`src/time.js`）【待实现】：

- `zonedParts(t, tz)`：用 `Intl.DateTimeFormat('en-US', {timeZone: tz, hourCycle: 'h23', year, month, day, hour, minute, second})` 的 `formatToParts` 取本地年月日时分秒。
- `zonedToUtc({y, m, d, h, mi}, tz)`：先猜 `Date.UTC(...)`，用 `zonedParts` 求该时刻偏移并修正一次，再复核；两次结果不一致即为空缺或重复时段，返回 `{t, ambiguous | nonexistent}`。
- 最近 7 天：目标时区下"今天"的日期按日历加减得到 `[今天−6 天 00:00, 明天 00:00)`，两端各用 `zonedToUtc` 换成 UTC。若某个边界日的本地 00:00 因夏令时不存在（少数时区在午夜切换），取该日第一个存在的本地时刻；若 00:00 重复，取较早的那个。禁止用 `setDate` 或 `± 86400000` 推算（夏令时当天是 23 或 25 小时）。
- 锚点时间 = 本次扫描完成的时刻；同一次运行内不变，按不同时区重新生成时也用同一个锚点。

**5.1.3 作息日与最晚收工**

- 作息日以目标时区 **05:00** 为界：本地时间早于 05:00 的回合归入前一天的作息日（凌晨 02:17 属于前一晚）。用本地墙钟时间计算，不受夏令时影响。
- 选取规则（只看回合、比较键 `(当日分钟数 − 300 + 1440) mod 1440`、并列取日期更近者）见 C §3.9。
- 报告契约：`meta.range.timezone` 写最终采用的 IANA 时区；`latest` 除 `display`、`period`、`activity`、`detail` 外，补充 `occurredAt`（UTC ISO）、`localDate`（目标时区自然日）、`timezone`；`metrics.rhythm.latest` 另有 `workday`（C §11）。`display` 与 `period` 必须由生成端按目标时区产出。
- `activity` 与 `detail` 必须来自**最终选中的那一条回合**所在的会话（§5.2）。页面句式是「你当时正在{activity}」，主语明确是用户【原型已有】。
- 页面目前不显示时区名。若以后要显示，使用目标时区的名称和该时刻的实际偏移，不对所有用户固定写「北京时间」。

**5.1.4 报告随浏览器时区重新生成**

| 环节 | 约定 |
| --- | --- |
| 页面请求 | `app.js` 改为请求 `./report.json?tz={encodeURIComponent(浏览器时区)}`；`share.js` 改为请求 `/share.json?tz=…`，两者用同一个值【待实现】 |
| server 处理 | 读 `tz` 参数 → 按 5.1.1 决定目标时区 → 用内存中的同一份扫描结果（不需要重新读文件；除 `tzFallback` 记录按新的目标时区重新解析 `t` 外，事件都已是 UTC，§5.1.2）和同一个锚点重新生成**整份**报告：日期范围、按天归属、最晚收工、活动摘要、分享数据全部重算。不能只在前端改钟面文字【待实现】 |
| 缓存 | 键 = `目标时区 + 摘要档位 + 是否脱敏`；同一进程内最多缓存 8 份，超出淘汰最久未用的。页面与分享图请求同一个键，拿到的是同一份报告，数字一致。响应头保持 `Cache-Control: no-store` |
| 磁盘文件 | `frinight-report.json` 只写 CLI 生成时的版本（`--timezone` 或默认值）；按浏览器时区重新生成的版本只在内存中，不覆盖该文件 |
| `view` 命令 | 读到的报告文件里没有事件；浏览器时区与文件的 `meta.range.timezone` 不同且未指定 `--timezone` 时，重新扫描一次再生成。重新扫描时，脱敏与摘要档位沿用报告文件的 `meta.redact.locked` 与 `metrics.summary.mode`，与不重新扫描时页面看到的一致；命令行显式给出的参数只能收紧（加 `--redact`、`--summary facts`），不能放宽 |
| 布局切换 | 手机 / PC 布局切换不改变时区，也不触发重新生成 |
| 分享图 | 用同一份已换算的报告，`period` 与 `generatedDate` 都是目标时区下的值 |
| 演示数据 | `web/demo-report.json` 是固定样例，其中 `02:17` 不是可换算的原始时间；预览服务不做时区重算 |

**5.1.5 无浏览器时的默认值**

`frinight scan`、`frinight --json` 与 `--no-open` 后从未打开页面的情况，都使用 `--timezone`，否则 `Asia/Shanghai`。CLI 摘要的最后一行打印「按 {timezone} 统计：{rangeLabel}」（C §10.1），让用户知道用的是哪个时区。`frinight doctor` 同时打印本机时区和将要使用的目标时区。

已知后果：在本机直接运行、且本机不在东八区时，终端摘要与报告文件按北京时间统计，页面按浏览器时区统计，两者的日期范围与个别数字可能不同；需要一致时用 `--timezone`。没有浏览器时区可用时一律用 `Asia/Shanghai`，不改用本机时区。

**5.1.6 验收用例**

| # | 条件 | 期望 |
| --- | --- | --- |
| T1 | 未指定时区、无浏览器（`scan`）；回合时刻 `2026-11-19T18:17:00Z` | `meta.range.timezone = "Asia/Shanghai"`；`latest.display = "02:17"`、`period = "凌晨"`、`localDate = "2026-11-20"`、`workday = "2026-11-19"` |
| T2 | SSH 开发机 `TZ=UTC`，浏览器 `America/Los_Angeles`；同一回合 | 页面显示 `10:17`、`上午`，`localDate = "2026-11-19"`；开发机时区不影响结果 |
| T3 | 两个会话分别记 `2026-11-19T18:17:00Z` 与 `2026-11-19T10:17:00-08:00` | 换算后是同一瞬间，在 `Asia/Shanghai` 下都为 `2026-11-20 02:17` |
| T4 | 目标时区 `Asia/Shanghai`，锚点 `2026-11-20T13:03:11Z` | 范围 `from = 2026-11-13T16:00:00.000Z`、`to = 2026-11-20T16:00:00.000Z`、`label = "11月14日 – 11月20日"`；`2026-11-13T15:59:00Z` 不计入；`2026-11-13T16:30:00Z`（本地 11月14日 00:30）计入，作息日为 11月13日 |
| T5 | 目标时区 `America/New_York`，周期含 2026-11-01（夏令时结束）与另一测试周期含 2026-03-08（夏令时开始） | 周期边界按日历计算，覆盖 7 个本地日；无偏移记录 `2026-11-01T01:30:00`（重复时段）与 `2026-03-08T02:30:00`（不存在）不参与最晚收工、夜间占比、高峰小时，但照常计入回合与当天的活跃天数，`timezoneFallbacks` 与诊断计数正确；带 `Z` 的记录正常参与 |
| T6 | 同一份扫描，先用 `Asia/Shanghai`、再用 `America/Los_Angeles` 生成 | 两份报告的最晚收工可能落在不同回合；各自的 `activity`、`detail` 对应各自选中的回合所在会话 |
| T7 | `--timezone Asia/Tokyo`，浏览器 `America/Los_Angeles` | 采用 `Asia/Tokyo` |
| T8 | `--timezone Mars/Base`；另测请求参数 `tz=Mars/Base` | 前者退出码 2，提示时区无效；后者改用 `Asia/Shanghai`，不报错 |

### 5.2 活动摘要取数

两档来源（L1 会话标题、L0 统计句，都不调用 AI）、模板、清洗与逐条降级都在 C §7 定义。本节只写实现。

| 环节 | 实现 |
| --- | --- |
| Claude 标题 | 会话文件中的 `{"type":"ai-title","aiTitle":"…","sessionId":"…"}` 行。同一文件里会重复出现多次（本机实测一个文件 68 行），取**最后一条**。这类行没有 `timestamp`，必须在时间戳检查之前读取。只读主会话文件，子代理文件中的忽略【待实现】 |
| Codex 标题 | §6.1 解析出的每个 Codex 目录（给了 `--codex-home` 时只用给定目录；否则为存在的各候选目录，含 `~/.config/codex`，位置见 C §2.1）下的 `session_index.jsonl`，每行 `{id, thread_name, updated_at}`。逐行解析后只保留 `id` 与 `thread_name`，同一 `id` 取最后一行。文件不存在或坏行 → 跳过，计入 `warnings.parseErrors`【待实现】 |
| 存放 | 标题作为会话属性 `title` 只在扫描进程内存中，不写入 `metrics`、不写日志（C §12.1） |
| 选会话 | `latest.*`：§5.1 选中的那条回合的 `sid`；`pie[i].detail`：该类别中按周期内回合数降序、有可用标题的至多 2 个会话，并列次序与同名标题去重见 C §7.3 |
| 档位 | 默认 `--summary titles`（会话标题，逐条退回统计句）；`--summary facts` 只用统计句；`--summary ai` 是保留位，第一版不提供、不调用任何 AI，传入即报「--summary ai 尚未提供」，退出码 2（C §7.4） |
| 脱敏 | `--redact` 时强制 L0，并且**不读取** `ai-title` 与 `session_index.jsonl`；与 `--summary titles` 同时出现时以 `--redact` 为准，不报错；与 `--summary ai` 同时出现时同样报「--summary ai 尚未提供」，退出码 2；`scanSources({readTitles: false})` 保证扫描时不读标题，`buildReport` 在脱敏时忽略内存中已有的标题（§8 第 3、12 步） |
| 记录 | 每条实际用了哪一档写入 `metrics.summary`（C §11） |
| 出口 | 只写入 `scenes` 中的 `latest.activity`、`latest.detail`、`pie[i].detail`；`src/report/share.js` 不读这些字段，测试断言它们不出现在 `share` 中（§9） |
| 模块 | `src/report/summary.js`：`cleanTitle(raw, maxChars)`、`latestSummary(...)`、`taskDetail(...)`，纯函数，便于测试 |

### 5.3 数字与句式落点

| 内容 | 写在哪 | 生成端给什么 |
| --- | --- | --- |
| 句式框架（「本周活跃主会话…个」等） | 页面：`app.js` 的 `scale()`、`together()`、`work()`；分享图：`share.js` 的 `phrasing` 表 | 给数字字符串、单位与花费范围文案 |
| 数字格式（千分位、万 / 亿、`$`、`%`、时长） | 生成端视图层，规则见 C §1.2 | `display`（字符串）、`unit` |
| 「约」字 | 页面与分享图都会去掉 `display` 开头的「约」 | 生成端不再输出「约」（C §4.4） |
| Tokens | 页面：`display` 与 `unit` 分开（`"2050"` + `"万"`）；分享图：只有 `display` | 页面用两个字段；分享图合成一个字符串 `"2050 万"`（C §9.2） |
| 自动放行率 | 页面：`ratio.rightText` +「自动放行」；分享图：`stats[key=autoApproveRate].display` | 两处同一个 `pct` 字符串 |
| 子句里的数字放大 | 页面用正则 `[0-9]+(?:[.,:][0-9]+)*%?` 放大 `split.left.sub` 与最长会话 `display` 中的数字 | 数字一律用半角阿拉伯数字 |

**分享图要改的两处句式**【待实现】：

| key | 页面（`app.js`，定稿） | 分享图现状（`share.js`） | 改成 |
| --- | --- | --- | --- |
| `tokens` | 消耗了 **N** Tokens | 共使用 **N** Tokens | `tokens: ['消耗了', 'Tokens']` |
| `toolCalls` | 调用了 **N** 次工具 | 共调用工具 **N** 次 | `toolCalls: ['调用了', '次工具']` |

只改 `share.js` 的 `phrasing` 表这两项（§8 第 15 步）；生成端与 `share.json` 都不用变。`sessions`、`cost` 两处已一致；`autoApproveRate` 的两种说法是有意区分（C §1.4）。

---

## 6. 三端运行形态

### 6.1 默认数据目录与环境变量

读取位置与读 / 不读清单以 C §2.1 为准。实现按下表解析目录，统一放在 `src/platform.js`，`cli.js` 删除自带的重复实现【待实现】。

| 来源 | 顺序（存在才读，去重） | Windows | macOS / Linux |
| --- | --- | --- | --- |
| Claude Code | `--claude-dir`（可重复，给了就只用它）→ `$CLAUDE_CONFIG_DIR` → `~/.claude` → `~/.config/claude`（仅非 Windows） | `~` = `os.homedir()` = `%USERPROFILE%`，如 `C:\Users\张三\.claude` | `~` = `$HOME` |
| Codex | `--codex-home`（可重复）→ `$CODEX_HOME` → `~/.codex` → `~/.config/codex`（仅非 Windows） | `%USERPROFILE%\.codex` | `~/.codex` |
| 额外路径 | `--path <dir\|file>`（可重复），可指向单个 `.jsonl` | 同左 | 同左 |

- 给了 `--claude-dir` / `--codex-home` 就只用给定的目录（该来源的其余候选都不读）；否则读表中该来源所有存在的目录，按解析后的绝对路径去重。
- `~/.config/claude`、`~/.config/codex` 只在非 Windows 上读、存在才读（骨架 `platform.js` 已有这两个候选），C §2.1 同样列出。
- 只认上述两个环境变量。`TZ` 不参与目标时区（§5.1）。测试专用环境变量 `FRINIGHT_NOW`（ISO 时间）用于固定锚点，不写进帮助文字。CLI 没有任何参数能把报告标为演示数据：`meta.demo = true` 与带 `demo.` 的存储键只能由 `scripts/gen-demo.js` 通过 `buildReport` 的 `options.demo` 传入（§7 G8）。
- 两端目录都不存在 → 打印 C §10.1 的「找不到目录」提示，不生成报告、不起 server、不开浏览器，退出码 1。

### 6.2 项目路径归一化与大小写

规则（`\` 与 `/` 等价、去末尾分隔符、显示名取最后一段、空 `cwd` 归「未知项目」、按路径字符串的形态决定大小写）见 C §2.1。实现放在 `src/paths.js`【待实现】：

| 步骤 | 实现 |
| --- | --- |
| 判定路径风格 | 按**字符串形态**判断，不按运行机器：以盘符开头（`C:`）或含 `\` 或以 `\\` 开头 → Windows 风格；否则 POSIX 风格。这样从另一台电脑拷来的会话也能正确归并 |
| 统一分隔符 | Windows 风格把 `\` 换成 `/`；UNC `\\srv\share\x` → `//srv/share/x`；去掉末尾 `/`（根目录除外） |
| 大小写 | 纯字符串规则，与运行机器无关：Windows 风格不区分（键整体转小写，盘符小写）；POSIX 风格中以 `/Users/` 或 `/Volumes/` 开头视为 macOS 路径，不区分；其余 POSIX 路径一律区分。这样同一份会话在任何机器上归并出的项目数都相同，测试结果也不随运行平台变化 |
| 键与显示名 | `projectKey` = 归一化后的完整路径（只在内存中用于归并，不写入报告）；显示名 = 该键下出现次数最多的原始写法的最后一段 |
| 例 | Windows 上 `C:\Users\a\code\Demo` 与 `c:/users/a/code/demo/` → 同一项目，显示名 `Demo`（若原始写法多数为大写）；`/home/a/demo` 与 `/home/a/Demo` 在任何机器上都是两个项目 |

报告里只出现显示名与别名，不出现完整路径。

### 6.3 CLI 命令与参数

| 命令 | 骨架 | 行为 |
| --- | --- | --- |
| `frinight`（默认） | 已有 | 扫描 → 生成 → 写 `frinight-report.json` → 打印摘要 → 起本地 server → 打开浏览器 |
| `frinight scan` | 已有 | 扫描 → 生成 → 写文件 → 打印摘要；不起 server |
| `frinight view` | 已有 | 读 `--out` 指向的报告并起 server；文件不存在则先扫描；按浏览器时区重算的规则见 §5.1.4 |
| `frinight doctor` | 已有 | 检查数据目录与会话文件数量、本机时区与目标时区、Claude 保留期设置（读 Claude 的 `settings.json`，位置见 C §2.1；只取 `cleanupPeriodDays` 一个字段，其他字段不保留、不输出，见 C §2.1）。这是唯一在终端打印目录路径的命令（§10 N2），不写任何文件 |
| `frinight help` | 已有 | 打印帮助 |

| 参数 | 骨架 | 处理 | 说明 |
| --- | --- | --- | --- |
| `--claude-dir <dir>` | 已有 | 保留 | 可重复 |
| `--codex-home <dir>` | 已有 | 保留 | 可重复 |
| `--path <dir\|file>` | 已有 | 保留 | 可重复 |
| `--out <file>` | 已有 | 保留 | 默认当前目录下 `frinight-report.json` |
| `--port <n>` | 已有 | 保留 | 默认 4173；`0` 为随机端口；被占用时依次尝试到 `n + 19` |
| `--no-open` | 已有 | 保留 | 不自动打开浏览器，只打印地址 |
| `--json` | 已有 | 保留 | 把报告打印到标准输出，不写文件、不起 server |
| `--redact` | 已有 | 保留并扩展 | 项目名写别名、`meta.redact.locked = true`、摘要强制 L0、不读标题文件 |
| `--pricing <file.json>` | 已有 | 保留 | 覆盖价格表（C §4.1） |
| `-h` / `--help`、`-v` / `--version` | 已有 | 保留 | 帮助标题改为「FriNight {version} · 最近 7 天的 Claude Code / Codex 周报（本地生成）」，删去周期段落 |
| `--period`、`--date`、`--from`、`--to` | 已有 | **删除** | 传入时报「当前版本只统计最近 7 天，不支持 --period」（对应参数名），退出码 2。内部保留 `range.kind = "last7"` 接口 |
| `--timezone <IANA>` | 无 | **新增** | §5.1.1 |
| `--summary <titles\|facts\|ai>` | 无 | **新增** | 默认 `titles`；`facts` 只用统计句；`ai` 是保留位，传入即报「--summary ai 尚未提供」，退出码 2（§5.2）；其他任何值都是用法错误，退出码 2 |

退出码：0 成功；1 运行错误（含找不到目录、报告结构校验失败）；2 用法错误。

### 6.4 本地 server

| 路由 | 骨架 | 行为 |
| --- | --- | --- |
| `GET /`、静态文件 | 已有 | 服务 `web/`；目录穿越检查；ETag；`.woff2` MIME |
| `GET /report.json[?tz=]` | 已有（忽略查询参数） | 返回按目标时区生成的整份报告；`tz` 处理见 §5.1.4【待实现】 |
| `GET /share.json[?tz=]` | 已有（忽略查询参数） | 返回同一份报告的 `share`；`share` 为 `null` 时见下 |
| 其他方法 | 已有 | 405，`Allow: GET, HEAD` |

- 只绑定 `127.0.0.1`。
- 安全头（已有）：`Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; font-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`，以及 `X-Content-Type-Options: nosniff`、`Referrer-Policy: no-referrer`、`Cross-Origin-Opener-Policy: same-origin`、`X-Frame-Options: DENY`。JSON 响应带 `Cache-Control: no-store`。
- 新增 `Host` 头检查：只接受主机名为 `127.0.0.1`、`localhost`、`[::1]` 的请求，**端口不限**（经 SSH 把服务转发到另一个本地端口时，`Host` 里的端口与监听端口不同）；其他主机名返回 421，防止 DNS 重绑定读取报告【待实现】。
- 产品模式下没有报告或 `share` 为 `null` 时返回 **503**（JSON `{error}`），不返回 404。原因：`app.js` 和 `share.js` 遇到 404 会退回演示数据，真实用户不应看到演示内容。预览模式（`scripts/preview.js`）保留 404 行为【待实现】。页面收到 503 时走现有的错误状态：报告显示「暂时无法打开周报」+「无法读取报告，请刷新后重试。」，分享图显示「暂时无法生成分享图」+「无法读取分享数据，请刷新后重试。」（C §6.8 错误提示），不需要改页面代码。
- `openBrowser` 统一用 `platform.js` 的实现：Windows `cmd /c start "" <url>`、macOS `open`、Linux `xdg-open`；失败只打印地址（无图形界面的 Linux 与 SSH 场景）。

### 6.5 预览

| 项 | 现状 |
| --- | --- |
| 命令 | `npm run preview`（= `node scripts/preview.js`），可加 `-- --port 4180` |
| 数据 | 每次请求重新读取 `web/demo-report.json`，改完刷新即可 |
| 地址 | `http://127.0.0.1:4173/`，不自动打开浏览器 |
| 远程 | 个人电脑上 `ssh -N -L 4173:127.0.0.1:4173 <主机别名>` 后访问同一地址（见 `docs/preview.md`） |
| 布局预览栏 | 由 `index.html` 无条件加载 `preview.js` / `preview.css`；产品化方式见 §7 G1 |

---

## 7. 原型到产品的差距清单

本节要交代 `web/share.js` 与演示数据里的历史遗留，所以 G4、G8 中会出现已废弃的字段名（完整清单见 §3.4）。

| # | 现状 | 影响 | 处理 |
| --- | --- | --- | --- |
| G1 | 布局切换依赖临时预览栏：`body[data-layout]` 只由 `web/preview.js` 设置，`index.html` 无条件加载 `preview.js` 与 `preview.css` | 去掉预览栏页面就退回 600px 卡片；保留则产品页面顶部常驻「临时预览」 | 新增 `web/layout.js`：按 `matchMedia('(min-width: 1024px)')` 设置 `data-layout` 并监听变化（与预览栏的自动模式一致）。预览栏只在地址带 `?layout-preview` 时由 `layout.js` 动态加载 `preview.js` 与 `preview.css`；`npm run preview` 打印的地址带上这个参数。产品页面不显示「临时预览」布局栏。视觉不变【待实现】 |
| G2 | 页面取报告时没有传时区；server 忽略查询参数 | 报告永远是生成时的时区，违反 §5.1 | `app.js` 与 `share.js` 带 `?tz=`；server 按 §5.1.4 重新生成并缓存【待实现】 |
| G3 | 分享图与页面的两句句式不同（Tokens、工具调用） | 同一个统计在两处说法不同 | 统一为页面句式：只改 `share.js` 的 `phrasing` 表两项（§4.4、§5.3），在 §8 第 15 步完成【待实现】 |
| G4 | `share.js` 要求 `stats` 恰好 4 项、`persona.tagline` 必须是字符串；允许清单里还留着已不绘制的 `heat`、`costAlt`、`footer`、`omitted`、`empty`；`hero`、`topTasks`、`persona`、`wish` 缺失时抛 JS 错误，弹窗显示原始报错而不是固定文案 | 生成端多一个不上屏的必填字段；旧字段仍能混进分享数据 | 生成端按 §4.2 输出（总是 4 句、总是带 `tagline`、不输出旧字段），Node 端用与 `share.js` 相同的规则先校验一遍。允许清单收紧为实际使用的键、对缺失对象给出固定文案，属于 `share.js` 的后续清理【待实现】 |
| G5 | `app.js` 的旧数据兼容分支：节奏页、任务页、项目页在新字段缺失时改读旧字段（§3.4 中标"兼容分支"的条目）；任务页 `value` 缺失时退用 `ratio`；`persona` 作为 `you` 的别名 | 生成端如果漏字段，页面会"看起来正常"地显示旧逻辑的结果，掩盖错误 | 生成端不依赖这些分支；演示数据重新生成后删除这些分支（§8 第 15 步）【待实现】 |
| G6 | 饼图只有 6 种颜色（`.slice-0` 至 `.slice-5`，下标 `% 6`） | 第 7 片起会与前面重复用色 | 任务分类只有 6 类（C §5），与 6 种颜色一一对应；`schema.js` 断言 `pie.length ≤ 6` |
| G7 | 空周与找不到数据时，页面没有放解释文字的位置 | 空周页面只有「这一周 0 个回合」与「休息中」 | 空周：`share: null`，分享按钮禁用；页面不加解释文字，说明由 CLI 打印（C §9.4、§10.1）。找不到目录：不生成报告、不开浏览器（§6.1） |
| G8 | 演示数据（`web/demo-report.json`、`web/demo-share.json`）与定稿规范不一致，差异见表后 | 开发者照着演示数据写会写出旧结构 | 按定稿规范重新生成演示数据。`scripts/gen-demo.js` 是演示数据的唯一入口：① 把一组合成会话写到 `.demo/.claude`、`.demo/.codex`；② 以固定锚点 `2026-11-20T13:03:11Z`、目标时区 `Asia/Shanghai` 扫描这些会话，直接调用 `buildReport({..., options: {demo: true}})`；③ 写出 `web/demo-report.json` 与 `web/demo-share.json`（即报告的 `share`）。不经过 CLI 参数；`meta.demo = true` 与 `demo.` 存储键只来自 `options.demo`【待实现】 |
| G9 | 本地字体体积：`noto-sans-sc-variable.woff2` 约 7.8 MB，`manrope-variable.woff2` 约 54 KB；分享图生成前要等字体加载完成 | npm 包变大；首次打开页面与首次生成分享图要读 7.8 MB（本机读取，无网络请求） | 第一版保持完整中文字体，不做子集化 |
| G10 | 标签字符集限制：分享图敏感检查不分大小写，且会拦截 `/ ~ \ @`、字母加冒号、`sk-` 等片段 | 任何一个分享字符串命中，整张图都不生成；例如英文标签 `task-list` 会因含 `sk-` 被拦 | 类别标签、人格名、长标语、默认一句话都用中文且满足 C §5.3、§9.3；Node 端在生成 `share` 时跑同一套检查，不通过就把 `share` 置 `null` 并在 CLI 报错（这是程序错误） |
| G11 | 骨架 CLI 的导入错误（§0.3） | 任何命令都起不来 | §8 第 1 步 |
| G12 | `/report.json` 或 `/share.json` 返回 404 时，`app.js`、`share.js` 会退回演示数据 | 产品中若报告缺失，用户会看到演示内容（虽然页眉有「演示数据」小字） | 产品模式返回 503（§6.4） |
| G13 | `#share-button` 只在 `report.share === null` 时禁用；字段缺失时按钮可用，点开后拿到 404 → 演示分享图 | 真实报告可能生成一张演示分享图 | 生成端总是写出 `share` 键；`schema.js` 断言 `'share' in report` |
| G14 | 数据文字所在的多数槽位不换行，且 `.scene` 为 `overflow: clip` | 超长字符串被裁掉 | 生成端遵守 §2.7 长度上限；人工验收在 320px 宽度检查 |
| G15 | Claude 适配器跳过 `ai-title`，且被时间戳检查提前丢弃；Codex 适配器不读 `session_index.jsonl` | 没有 L1 标题 | §5.2；§8 第 3 步 |
| G16 | `period.js` 与 `util.js` 的日期函数依赖运行机器时区 | SSH 开发机上统计错位 | §5.1；§8 第 2 步 |
| G17 | `package.json` 的 `demo:gen`、`demo` 引用不存在的 `scripts/gen-demo.js` 和已删除的 `--period year`；没有任何测试文件 | `npm run demo` 失败；`npm test` 什么也不测 | §8 第 15、16 步 |

**G8 演示数据与定稿规范的差异清单**（重新生成后全部消除）：

| # | 演示数据现状 | 定稿规范 |
| --- | --- | --- |
| 1 | 旧字段：`demo-report.json` 各场景带 `code`、`headline`、`state`、`footnote`、`tables`、`heat`、`bars`、`quote`、`traits`、`wish.options / index / maxLength` 等；`demo-share.json` 带 `heat`、`costAlt`、`footer`、`omitted` | 不输出 §3.4 的任何字段；`share` 只含 §4.2 列出的输出项 |
| 2 | 花费写「约 $41.29」（活跃时长也写「约 21.5 小时」） | `display` 不带「约」（C §4.4） |
| 3 | `meta.range.timezone` 为 `Asia/Hong_Kong` | `Asia/Shanghai`（偏移相同，数字不变） |
| 4 | 任务标签是占位：排错修复 / 设计创意 / 资料研究（`id` 为 `debugging`、`design`、`research`） | C §5.2 的 6 类，`pie` 与 §3.6 示例一致 |
| 5 | 「办公文档」排在「阅读翻译」前（两者都是 4 个会话） | 会话数相同按 C §5.2 表中顺序，阅读翻译在前（C §5.3） |
| 6 | 活动摘要与任务详情是手写的演示文字（如「调整分享图的排版」「搭建周报页面，补齐分享图导出和移动端样式。」） | 按 C §7.2、§7.3 的会话标题与统计句模板生成，例句见 §3.6 |
| 7 | `delegator` 的短标语为「把方向交给你，把执行交给它。」 | 「方向你来定，执行交给它。」（C §8.3） |
| 8 | 默认一句话与存储键按旧规则生成：`wish.text` 为「希望它下周也别让我踩刹车。」（`index` 为 1）；存储键 `frinight.wish.demo.2026-11-13T16:00:00.000Z`（UTC 时间串） | 选句种子用 `localFrom`：`FNV1a32("2026-11-14\|delegator") mod 2 = 1`，默认一句话为「我来定方向，它来把事情做完。」（`index` 为 1）；存储键 `frinight.wish.demo.{meta.range.localFrom}`（C §8.5） |

---

## 8. 实现清单（按依赖顺序，从当前骨架出发）

| # | 内容 | 产出文件 | 完成标准 |
| --- | --- | --- | --- |
| 1 | 让 CLI 能启动：删掉 `isPeriod`、`bucketIndex`、`makeBuckets` 的导入与调用；删除 `--period / --date / --from / --to`；`--timezone`、`--summary` 先只做参数解析（值原样保存，不校验）；更新帮助文字 | `src/cli.js`、`src/metrics/index.js` | `node bin/frinight.js --help` 退出码 0；`--period week` 退出码 2 并给出 §6.3 的提示 |
| 2 | 时区工具、周期与数字格式：`resolveTimezone`、`zonedParts`、`zonedToUtc`、`workdayOf`、`resolveRange({kind: 'last7', now, timezone})`（输出含 `localFrom`）；替换 `util.js` 中依赖本机时区的函数；在 `cli.js` 接上 `--timezone` 校验；新建 C §1.2 的全部格式函数（含 `rangeLabel`、`pct`、`hour`），后续第 6、9 步都依赖它 | `src/time.js`（新）、`src/report/format.js`（新）、`src/report/period.js`、`src/util.js`、`src/cli.js` | `test/time.test.js` 覆盖 §5.1.6 的 T1、T3、T4、T5、T8 并在 `TZ=UTC`、`TZ=America/New_York`、`TZ=Asia/Shanghai` 三种运行环境下结果相同；`--timezone Mars/Base` 退出码 2；`test/format.test.js` 通过（§9.1） |
| 3 | 适配器修订：时间解析按 §5.1.2（含 Codex `world_state` 来源时区；无偏移又无 session 时区的记录保留墙钟值并标 `tzFallback`）；读 `ai-title`（时间戳检查之前）；新增 Codex 标题读取；纯斜杠命令标记；Codex token 拆分（含 `cache_write_input_tokens`）；两端子代理识别与并入父会话、Codex 子代理重放历史跳过（C §2.3）；Codex 人类输入按 turn 去重；Codex `exec` 包装调用拆分（内层 `cmd` 只认字面量）与命令族映射（按 C §2.3 的判定顺序，重定向写文件优先；命令型 `edit` 与 `apply_patch` 按 C §2.3 取 `ext`）；按 C §2.3「命令文本的来源」取两端的命令文本（含 Codex `local_shell_call` 的 `action.command`、`shell` 的数组参数，`bash -lc`、`powershell -Command`、`cmd /c` 等包装先剥离）；在 `tool` 事件上记办公文档扩展名 `officeExts`，来源为 `edit` / `read` 目标文件与所有带命令文本的调用（C §2.3，只记扩展名，不保留命令文本和文件名，不写进事件的 `ext`）；`scanSources` 增加选项 `{readTitles}`，为 `false` 时不读 `ai-title` 行与 `session_index.jsonl`，CLI 在 `--redact` 时传 `false`；四标签判定；`approval_request` 事件；警告只写文件名 | `src/adapters/claude.js`、`src/adapters/codex.js`、`src/adapters/codex-index.js`（新）、`src/adapters/shared.js`、`src/scan.js` | `test/adapters.test.js` 用 `test/fixtures/` 下的合成会话断言事件数量、`isSlash`、token 四桶、决定标签、`title`、子代理映射与去重（§9.1） |
| 4 | 路径归一化与项目归并 | `src/paths.js`（新） | `test/paths.test.js` 覆盖 §6.2 的例子与 UNC、盘符、末尾分隔符、macOS 路径 |
| 5 | 三端目录统一：`cli.js` 改用 `platform.js`；`server.js` 改用 `platform.js` 的 `openBrowser` | `src/platform.js`、`src/cli.js`、`src/server.js` | 代码中只剩一份目录解析与一份 `openBrowser`；`doctor` 输出列出 §6.1 的全部候选 |
| 6 | 指标层重写，输出 C §11 的 `metrics`：回合、会话、工具、Tokens、活跃时长、协作、打断、情绪、最晚收工、最长会话、任务分类（C §5 的 6 类，`taxonomyVersion = "v1"`；办公文档扩展名只取周期内的 `tool` 事件、按会话取并集，C §2.3）、项目、人格、一句话 | `src/metrics/*.js` | `test/metrics.test.js` 用一组与 C §11.2 自洽的合成数据得到同样的数值（293 回合、`612 / 723`、21 / 12 / 260 等）；花费字段（`cost.*`）依赖第 7 步，在第 7 步完成后一并核对 |
| 7 | 花费：补齐内置价格表（C §4.1）、模型名归一化、六级匹配、展示门槛 | `src/metrics/pricing.js` | `test/pricing.test.js` 覆盖 C §4.5 的示例 A、B、C 与 `pricedTokenShare` 门槛 |
| 8 | 活动摘要：标题清洗、L0 / L1 模板、逐条降级、`--redact` 强制 L0；在 `cli.js` 接上 `--summary` 校验（档位接入 `buildReport` 的 `options.summary` 在第 12 步做）：`titles`、`facts` 照常；`ai` 报「--summary ai 尚未提供」，退出码 2（与 `--redact` 同时出现时同样处理）；其他任何值都是用法错误，退出码 2 | `src/report/summary.js`（新）、`src/cli.js` | `test/summary.test.js` 覆盖 C §7.2、§7.3 的全部模板与例句（含 21 字截断、命中路径退回 L0）；`test/cli.test.js` 的 `--summary` 用例通过 |
| 9 | 视图层：`metrics` → `meta + scenes`，格式化（用第 2 步的 `format.js`）与降级按 C §1.2、§6，字段按 §3 | `src/report/view.js`（新） | `test/view.test.js` 的场景快照（§9.1）全部通过；输出中不含 §3.4 的任何字段 |
| 10 | 分享层：`share` 按 §4.2；Node 端敏感检查（与 `web/share.js` 同一套正则）；`privacy.projectNameHashes` 按 §3.5 | `src/report/share.js`（新） | `test/share.test.js` 的隐私断言（§9.1）全部通过 |
| 11 | 结构校验：§3.1 必填字段、类型、`pie ≤ 6`、`projects ≤ 4`、`'share' in report`、`share` 顶层键与 `stats.length === 4` | `src/report/schema.js`（新） | 生成后自动执行；失败时 CLI 退出码 1，打印缺失字段路径，不起 server |
| 12 | 汇总入口：`buildReport({scan, timezone, now, options})` → 校验 → 返回报告；接入第 8 步的档位 `options.summary`；按当次目标时区解析 `tzFallback` 记录的 `t`（§5.1.2）；按 §5.1.4 的键缓存；`options.redact` 为真时忽略内存中已有的任何 `title`（server 复用未脱敏扫描时也不会带出标题） | `src/report/build.js`（新） | 同一份扫描用两个时区生成，两份报告各自通过校验，且 `meta.range.timezone` 不同 |
| 13 | server：从 CLI 接收内存中的扫描结果与锚点（`view` 模式下为第 14 步提供的重新扫描函数），按 `tz` 调用 `buildReport`；`tz` 参数、缓存、`Host` 检查、产品模式 503、预览模式标志 | `src/server.js`、`scripts/preview.js` | `test/server.test.js`（§9.1）全部通过；`npm run preview` 行为不变（打印带 `?layout-preview` 的地址在第 15 步做） |
| 14 | CLI 摘要与提示按 C §10.1；找不到目录时不起 server；`doctor` 输出目标时区；默认命令把内存中的扫描结果交给 server；`view` 读报告文件起 server，并提供按 §5.1.4 重新扫描的函数（沿用文件的脱敏与摘要档位） | `src/cli.js` | `test/cli.test.js` 用临时目录跑 `scan --json`、空目录、只有 Codex、有事件但 0 个回合四种情况，断言退出码与关键提示句 |
| 15 | 页面改动（视觉不变；允许改 `web/` 里的脚本，前提是改完逐页截图对比无视觉差异）：`app.js` 与 `share.js` 带 `?tz=`；新增 `layout.js` 并按条件加载预览栏；`npm run preview` 打印带 `?layout-preview` 的地址（§7 G1）；把 `share.js` 的 `phrasing` 表改为 `tokens: ['消耗了', 'Tokens']`、`toolCalls: ['调用了', '次工具']`（§5.3）；收紧 `share.js` 允许清单；用 `scripts/gen-demo.js`（职责见 §7 G8）重新生成 `demo-report.json` 与 `demo-share.json` 后删除 `app.js` 兼容分支。`web/` 的所有改动都参考 `https://github.com/googlechrome/modern-web-guidance`（用户要求），验收见 §9.2 | `web/app.js`、`web/share.js`、`web/layout.js`（新）、`web/index.html`、`web/demo-report.json`、`web/demo-share.json`、`scripts/gen-demo.js`（新）、`scripts/preview.js` | 新演示数据通过 `schema.js`；页面渲染契约测试（§9.1 `web-contract.test.js`）通过；三端人工验收（§9.2）通过；与改动前逐页截图对比无视觉差异 |
| 16 | 脚本与测试入口：`demo:gen` = `node scripts/gen-demo.js`（重新生成 `web/demo-report.json` 与 `web/demo-share.json`，§7 G8）；`demo` = `npm run demo:gen && npm run preview`，去掉 `--period year`；`npm test` 跑 `test/` 下全部用例 | `package.json` | `npm test` 在 Windows、macOS、Linux × Node 18 / 20 / 22 上通过 |
| 17 | README 常驻说明（C §10.3） | `README.md` | 文字与 C §10.3 一致 |

---

## 9. 测试与验收

### 9.1 自动化测试（`node --test`，零依赖）

| 文件 | 断言要点 |
| --- | --- |
| `test/time.test.js` | §5.1.6 T1–T8；在不同 `TZ` 环境变量下结果一致；`zonedToUtc` 能识别 2026-03-08 与 2026-11-01（`America/New_York`）的空缺与重复时段；作息日边界：本地 04:59 的回合归前一天、05:00 归当天；两个作息日的收工比较键相同时取日期更近的；边界日本地 00:00 不存在时取该日第一个存在的时刻（§5.1.2） |
| `test/format.test.js` | C §1.2 每种格式的常规值与边界值：`tokens` 9,999 / 10,000 / 999,600（→ `100` + `万`）/ 99,996,000（→ `1` + `亿`）；`usd` 0.004（→ `<$0.01`）/ 99.995（→ `$100`）/ 1234.4；`pct` 原始比值 0.005（→ `1%`）与 0.8449（→ `84%`，不经过 84.5 二次舍入）；`dur` 59.6 分钟（→ `1 小时`）；`rangeLabel` 跨月 |
| `test/paths.test.js` | `C:\Users\A\code\Demo` 与 `c:/users/a/code/demo/` 同键；`\\srv\share\x` → `//srv/share/x`；`/Users/a/Demo` 与 `/Users/a/demo` 同键；`/home/a/demo` 与 `/home/a/Demo` 不同键；以上断言在 Windows、macOS、Linux 上运行结果相同（规则只看字符串，§6.2）；空 `cwd` → 「未知项目」 |
| `test/adapters.test.js` | 合成 Claude / Codex 会话的事件数量与类型；`/clear` 不计回合、`/review 看下 PR` 计回合；Codex `input − cached` 拆分；四标签互斥与优先级；最后一条 `ai-title` 生效；`session_index.jsonl` 同 `id` 取最后一行；无偏移时间计入 `timezoneFallbacks`；无偏移时间配 `world_state` 时区时按该时区解释、且不改变目标时区；Codex 子代理 fixture（`thread_source: "subagent"`，带 `forked_from_id` 重放的父会话 prompt 与工具调用）：重放部分不产生事件，子代理自身的工具与 token 并入父会话，`subagentRuns` +1，父会话回合数不变；同一 turn 内 `response_item.message`、`event_msg.user_message`、`item_completed(UserMessage)` 三份记录只算 1 个回合，不同 turn 的两次「继续」算 2 个；一次 `exec` 调用里含 3 条 `tools.exec_command`（`cat`、`rg`、`npm test`）→ 3 次 `tool`，`cat` 依次为 `read`、`search`、`shell`；Codex `token_count` 带 `cache_write_input_tokens` 时进入 `cacheWrite` 桶；命令文本里出现 `report.pptx` → 该会话记一次 `pptx` 扩展名，事件里不保留命令文本和文件名（C §2.3）；Codex `local_shell_call` 的 `action.command` 为 `["bash", "-lc", "pandoc a.md -o b.docx"]` → 命令族 `pandoc`，`officeExts` 含 `docx`；Claude 用 Read 打开 `a.docx` → `officeExts` 含 `docx`；命令文本 `pandoc "季度 汇报.md" -o "季度 汇报.pptx"`（带引号、含空格）→ `officeExts` 含 `pptx`；以上 `shell` 事件的 `ext` 都为空；命令映射与扩展名边界（C §2.3）：Codex `npm test 2>&1 | tail -20` → `shell`；`echo x > a.md` → `edit`，`ext` 为 `md`；`sed -i s/a/b/ src/x.ts` → `edit`，`ext` 为 `ts`；`pandoc a.md > b.docx` → `edit`，`ext` 为 `docx`，`officeExts` 含 `docx`；`ls *.pptx` → `search`，`officeExts` 含 `pptx`；`pandoc a.md -o=b.docx` 与 `cat REPORT.DOCX` → `officeExts` 含 `docx`（转小写）；一次 `apply_patch` 同时改 `src/a.ts` 与 `docs/b.xlsx` → 1 次 `tool`，`ext` 为 `ts`，`officeExts` 含 `xlsx`；`exec` 内层 `tools.exec_command({cmd: c})`（变量）→ 命令族为空，`cat = shell`；`["powershell.exe", "-Command", "pandoc a.md -o b.docx"]` 与 `cmd /c pandoc a.md -o b.docx` → 命令族 `pandoc` |
| `test/metrics.test.js` | 与 C §11.2 自洽的数值；`D < 5` 时 `autoApproveRate` 标 `lowSample`；`turns = 0` 时 `interruptRatePer100 = null`；最大余数法（C §1.3）：11 / 4 / 4 / 2 / 2 / 1 → 46 / 17 / 17 / 8 / 8 / 4，1 / 1 / 1 → 34 / 33 / 33（余数并列按列表顺序）；人格 `reviewer`：`D = 3`、`turns = 20`、`criticismRate = 12` 时触发，`D = 3`、`criticismRate = 5`、`rejectRate = 20` 时不触发（C §8.2）；分类（C §5.1）：最高分 2 归该类且置信度低，最高分 1 归「其他」；以下用例逐条断言类别：「帮我修复登录报错」+ 3 次 `ts` 文件 `edit` → 写代码（高）；「翻译这篇文档，保存成 md」+ 1 次 `md` 文件 `edit` → 阅读翻译（高，翻译优先）；「修复翻译文件里的报错」+ 3 次 `json` 文件 `edit` → 写代码（有代码类文件的 `edit`，翻译优先不生效，照常打分：写代码 6 分、阅读翻译 3 分）；「Translate this doc into Chinese」与「Need a translation of this page」、都没有 `edit` → 阅读翻译（高，翻译优先，`translat` 开头的英文词都算）；没有关键词、没有工具调用 → 讨论（低）；Claude 会话，没有关键词，3 次命令族为 `git` 的 Bash 调用 → 其他；「做一份季度汇报 PPT」+ 命令文本里出现 `.pptx` → 办公文档；「润色这篇周报」+ 1 次 `md` 文件 `edit` → 写作；进入过计划模式、`edit = 0`、命中「方案」→ 讨论；最高分并列（C §5.1 的两步）：「看看这个报错」+ 1 次 `ts` 文件 `edit` + 2 次 `read` → 写代码 3 分、阅读翻译 3 分，会话里有代码类文件的 `edit`，归写代码（中）；进入过计划模式、5 次 `read` + 3 次 `search`、没有关键词 → 讨论 3 分、阅读翻译 3 分，没有代码类文件的 `edit`，按"办公文档 ＞ 写作 ＞ 讨论 ＞ 阅读翻译 ＞ 写代码"归讨论（中）；「做个表格对比一下」+ 3 次命令族为 `git` 的 Bash 调用 → 办公文档 3 分、阅读翻译 3 分，归办公文档（中）。关键词匹配：「帮我做一份 PPT」命中办公文档的 `ppt`（英文不分大小写）；「修复报错并重构接口」命中写代码 4 个关键词，关键词分为 4（上限）。跨周期的会话只取周期内的前 3 条 prompt 参与分类，周期外的 `tool` 事件上的办公文档扩展名不让「办公文件」信号成立 |
| `test/pricing.test.js` | 官方价格与模型渠道后缀匹配；`-azure` 对应基础模型价并保留原始名称覆盖；覆盖不足 90% 时仍展示已计价金额，`partial = true`；回退占比 >50% 时 `confidence = "低"`；缓存桶、长上下文按请求计价；未知模型不编造价格，全部未计价时 `confidence = null`、`displayable = false` |
| `test/summary.test.js` | C §7.2、§7.3 每个模板一条用例；标题含 `/home/a/app/src`、`https://`、`sk-`、邮箱时退回 L0；「前端/后端/联调」（2 个 `/`）退回 L0，「前端/后端」（1 个 `/`）通过；「整理 akia 笔记」通过（密钥片段按原文大小写匹配）；同一类别里两个会话清洗后标题相同 → 只用一次，不出现「包括「X」和「X」」；回合数相同的两个会话按最后一个回合较近者在前；`--redact` 时不调用标题读取函数 |
| `test/view.test.js` | 场景快照：正常周、空周（只有 `scale`、`you`，`hero.display === "0"`，`share === null`）、只有 Codex（`ratio === null`、`split.left.label === "你打断它"`；`turns < 10` 时 `split.left.sub === "共 {turns} 个回合"`；`turns = 0` 且有审批请求时只有 `split.right`，没有 `split.left` 与 `sentiment`）、`tokens = 0`（无 Tokens 句）、花费不可展示、`1 ≤ D < 5`、`turns < 10`、单项目（一行 100%）、6 类齐全（6 片，占比合计 100%，「其他」在最后）、会话数并列（阅读翻译 4、办公文档 4 → 阅读翻译在前）、「其他」会话最多（其他 5、写代码 3 → 「其他」仍在最后）、有事件无回合（只有 `scale`、`you`，以及有内容时的 `together`；没有 `rhythm`、`tasks`、`work`；人格 `steady`；`share === null`）；每个快照里所有 `display` 都是字符串，`split.left.sub` 非空，不含 §3.4 的字段 |
| `test/share.test.js` | 隐私泄漏断言，见下 |
| `test/schema.test.js` | 删掉任一 §3.1 必填字段 → 校验失败并指出路径；`pie` 7 项、`stats` 3 项、缺 `share` 键 → 失败 |
| `test/server.test.js` | 只监听 `127.0.0.1`；`/..%2f`、`/%5c..%5c`、大小写变体的穿越请求返回 403 或 404；`Host: evil.example` 返回 421，`Host: 127.0.0.1:8080`（端口与监听端口不同）返回 200；`POST` 返回 405；`/report.json?tz=America/Los_Angeles` 与 `?tz=Asia/Shanghai` 返回不同的 `meta.range.timezone`，相同 `tz` 的两次请求命中缓存；`tz=Mars/Base` 回落到 `Asia/Shanghai`；产品模式无 `share` 时 `/share.json` 返回 503；每个响应都带 §6.4 的安全头 |
| `test/cli.test.js` | §8 第 14 步的四种情况（有事件但 0 个回合：fixture 只有斜杠命令或只有工具记录，断言打印 C §10.1 的 0 回合句）；已计价占比 95%、另有未计价模型时逐条打印 `cost.notes`；`--period` 等旧参数退出码 2；`--summary ai` 退出码 2；`--redact --summary ai` 退出码 2，提示「--summary ai 尚未提供」；`--summary foo` 退出码 2；`--summary facts` 与 `--redact --summary titles` 都正常生成，`metrics.summary.mode === "facts"` |
| `test/web-contract.test.js` | 用 `node:vm` 加最小 DOM 替身运行 `web/app.js` 与 `web/share.js`（不启动浏览器）：对 `view.test.js` 的每个快照，页面不出现 `undefined`、`NaN`、`[object Object]`、`null`、占位「—」，非降级场景不出现兜底句，行尾没有孤立的「·」；对每个非空 `share`，`share.js` 能生成图片且不出现「分享数据格式不匹配。」「分享图检查未通过，已阻止生成。」；§8 第 15 步之后，分享图 Tokens 句以「消耗了」开头、工具调用句以「调用了」开头。§3.6、§4.5 的示例也在这里跑 |

**隐私泄漏断言**（`test/share.test.js`，fixture 写死）：

- fixture：项目 `cwd` 为 `C:\Users\bob\secret-proj` 与 `/home/alice/Projects/Classified-X`；Claude `ai-title` 为「修复 secret-proj 的登录问题」；Codex `thread_name` 为「整理 Classified-X 周报」；一条 prompt 含 `sk-ant-api03-AAAAAAAAAAAAAAAAAAAA`、`bob@example.com` 和「这是一段不该落盘的原话」；模型名 `claude-opus-5-5-official`；工具名 `mcp__corp__deploy`。
- `JSON.stringify(report.share)` 不含（不分大小写）：`secret`、`classified`、`bob`、`alice`、`users`、`home`、`projects`、`\`、`/`、`@`、`claude-opus`、`gpt-`、`mcp__`、`deploy`、`Bash`、`Edit`、任一会话 ID、`os.hostname()`、`os.userInfo().username`、两条标题原文、prompt 原文中任意连续 6 个字符。
- `report.share` 的顶层键集合等于 `{v, brand, period, generatedDate, demo, hero, stats, topTasks, persona, wish}`；`stats.length === 4`；每个字符串都通过从 `web/share.js` 读出的 `sensitive()`。
- 整份 `JSON.stringify(report)` 不含：`sk-ant`、`bob@example.com`、「这是一段不该落盘的原话」、`C:\\Users`、`/home/alice`、`os.homedir()`、主机名、用户名；`metrics` 中不含两条标题原文和项目名 `secret-proj`、`Classified-X`。
- 不加 `--redact`：`work.projects[].name` 含 `secret-proj`，`latest.activity` 或 `pie[i].detail` 可含标题，这是允许的本地显示。
- 加 `--redact`：整份报告不含 `secret-proj`、`classified-x`（不分大小写）与两条标题原文；`meta.redact.locked === true`；`metrics.summary.mode === "facts"`；`privacy.projectNameHashes` 含 `SHA-256("secret-proj")` 与 `SHA-256("classified-x")`。
- 用 `web/share.js` 的 `checkWish()` 验证：「下周继续搞 Secret-Proj」被拒绝并回退默认句；「下周继续加油」通过。
- 失败路径（反例 fixture）：把人格长标语换成含 `task-list` 的句子、把一个类别标签换成含 `a:` 的字符串，分别断言 `report.share === null`，CLI 退出码 1 并打印分享数据未通过检查的提示（§7 G10）。
- 一致性：从 `web/share.js` 源码中抽出 `sensitive()`，与 Node 端实现对同一组 30 个样本串（含 `/`、`~`、`\`、`@`、`A:`、`23:00`、全角「：」、`www.`、`sk-`、`AKIA`、`akia`、32 位十六进制串、JWT 三段式与若干普通中文句）逐个比较，结果必须完全相同。

### 9.2 三端人工验收

每个平台都用真实会话目录跑 `frinight`，并各检查一次 PC 布局（窗口宽 ≥1024px）与手机布局（窗口宽 <1024px，另在 320px 宽检查 §2.7 的裁切）。

| 平台 | 环境 | 必查项 |
| --- | --- | --- |
| Windows 11 | Edge 与 Chrome；Windows Terminal 与旧版 `cmd.exe`；用户名含中文与空格 | 默认找到 `%USERPROFILE%\.claude`、`%USERPROFILE%\.codex`；`cmd /c start` 打开浏览器；终端中文提示不乱码；同一项目在不同大小写盘符下归并；高对比度模式（`forced-colors`）下圆点与饼图可辨 |
| macOS | Safari 与 Chrome | `open` 打开浏览器；`/Users/a/Demo` 与 `/Users/a/demo` 归并；Safari 下载 PNG 文件名为 `frinight-{日期}.png`；「复制图片」在支持的浏览器出现并可粘贴 |
| Linux | Firefox；SSH 开发机（`TZ=UTC`）+ 个人电脑浏览器经 `ssh -L` 访问 | 无图形界面时只打印地址不报错；浏览器时区与开发机不同时，页面的最晚收工与日期范围按浏览器时区显示（§5.1.6 T2）；缺少中文系统字体时页面仍用本地 Noto Sans SC |

三端共同检查：`web/` 的改动逐项对照 `https://github.com/googlechrome/modern-web-guidance` 自查，不符合的条目在验收记录里写明原因；六页内容与 §3.6 的字段一一对应；方向键、`PageUp/PageDown`、`J/K`、`Home/End`、空格可翻页；任务页悬停、点击、方向键选择扇区展开详情；勾选「隐藏项目名」后刷新仍保持（同一标签页）；改写一句话后刷新仍保持；写入项目名后生成分享图，提示「这句话含有路径或项目名，分享图已使用默认句。」；分享图为 1080×1920，各槽位与 §4.6 一致、无溢出；开启「减少动态效果」后无动画；`--redact` 时开关锁定且显示别名。另用只有 Codex 会话的目录、以及最近 7 天没有任何会话的情况各跑一次：前者检查协作页的无授权分支（原型没有演示过这个画面），后者检查空周只剩两页、分享按钮禁用。

---

## 10. 冲突与裁决

文档与源码、或规则与用途之间仍然存在、但已经有裁决的冲突：

| # | 冲突 | 裁决 |
| --- | --- | --- |
| N1 | `docs/preview.md` 写 1024px 以下的平板窗口"保留居中留白"；`style.css` 的手机布局固定铺满 `100vw` | 以源码为准。平板宽度要不要居中留白是视觉问题，下次打磨页面时处理，`docs/preview.md` 届时一并更正 |
| N2 | 终端提示只写文件名（C §12.1），而 `doctor` 的用途就是告诉用户检查了哪些目录 | `doctor` 可以在终端打印目录路径，其他命令与所有写入文件的内容只写文件名 |
| N3 | 分享图敏感检查整条正则不分大小写，`sk-` 会命中普通英文（如 `task-list`） | 所有分享字符串用中文；生成端用同一套规则预检（§7 G10）。用户改写的一句话若含这类英文会被换成默认句，属已知行为 |
| N4 | 默认一句话也要经过子串哈希比对：若某个项目名恰好是默认句的子串（如项目名「代码」与「下周多交给它一点「写代码」」），没改过一句话的用户也会看到"含有项目名"的提示 | 接受：只在极少数情况出现，且结果仍安全（用的是同一句默认句）；不为此改页面 |

---

## 11. 已确认的决定

以下 9 项实现类事项已由用户确认，正文已按结论写定。内容类的 14 项见 C §13。

| # | 事项 | 结论 | 没有采用的做法 | 正文位置 |
| --- | --- | --- | --- | --- |
| I1 | 「临时预览」布局栏 | 产品不显示；只在带 `?layout-preview` 的预览地址里出现，产品按窗口宽度自动选择布局 | 产品也常驻预览栏 | §7 G1 |
| I2 | 对 `web/` 做不改变视觉的功能改动（带 `?tz=`、新增 `layout.js`、改 `phrasing`、收紧 `share.js` 允许清单、删除旧数据兼容分支、重新生成演示数据） | 允许改 `web/` 里的脚本，前提是视觉不变，改完逐页截图对比 | 不改页面，只改生成端 | §8 第 15 步 |
| I3 | 按浏览器时区重新生成的报告是否写回 `frinight-report.json` | 只在内存中，不覆盖文件；文件保留 CLI 生成时的版本 | 每次重算都覆盖文件 | §5.1.4 |
| I4 | 中文字体子集化 | 第一版保持完整中文字体，不做子集化 | 子集化到常用字，生僻字回退系统字体 | §7 G9 |
| I5 | `--summary ai` 的形态 | 只保留参数位，传入即报「--summary ai 尚未提供」，退出码 2 | 不出现在参数里 | §5.2、§6.3 |
| I6 | `--redact` 时的 `privacy.projectNameHashes` | 仍输出 | 不输出，`--redact` 时一句话只做敏感字符检查 | §3.5 |
| I7 | `~/.config/claude`、`~/.config/codex` | 继续读取（仅非 Windows，存在才读） | 删除这两个候选目录 | §6.1；C §2.1 |
| I8 | 产品模式下报告或分享数据缺失时的状态码 | 返回 503，不返回 404 | 保持 404（页面会退回演示数据） | §6.4、§7 G12 |
| I9 | 没有浏览器时区可用时（纯 CLI 输出、报告文件）用哪个时区 | 一律用 `Asia/Shanghai` | 本机运行时用本机时区，只有 SSH 远程运行时才用 `Asia/Shanghai` | §5.1.5；C §1.1 |
