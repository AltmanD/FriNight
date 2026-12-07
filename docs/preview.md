# 网页预览与验证

## 启动演示

在仓库目录运行以下命令，打开终端打印的地址。预览读取仓库内的合成报告，可以在顶部切换 **自动 / 手机 / PC**。

```bash
node scripts/preview.js
```

| 操作 | 命令或地址 |
| --- | --- |
| 预览指定端口 | `node scripts/preview.js --port 4180` |
| 重建合成会话与演示报告 | `node scripts/gen-demo.js` |
| 重建演示数据并启动预览 | `npm run demo` |
| 在自己的周报中启用布局切换 | 在周报地址后加上 `?layout-preview` |
| 生成自己的周报或通过 SSH 访问 | [使用手册](usage.md) |

PowerShell 如果拦截 `npm.ps1`，可使用 `npm.cmd run demo`。预览服务读取当前的演示报告文件，重建后刷新网页即可。

## 浏览周报

用导航圆点、滚动、方向键或 `PageUp` / `PageDown` 翻页。完整周报包含六个场景，场景的可用性随记录而定。

| 场景 | 可以查看或操作 |
| --- | --- |
| 规模 | 回合、会话、工具调用、Tokens 和估算花费 |
| 节奏 | 本周最晚收工时间及当时的工作摘要 |
| 任务 | 任务占比，选择扇区或排行项目查看详情 |
| 协作 | 授权、调整、拒绝或打断等互动统计 |
| 项目 | 各项目的回合和占比，最长会话时长，以及隐藏项目名开关 |
| 画像 | 查看协作画像和自动匹配的配文，生成分享图 |

1024px 及以上使用 PC 布局，导航在左侧。较窄的窗口使用单列布局，导航在底部。预览工具可模拟 390px 宽的手机画布，并在切换布局时保留当前场景。

点击画像页的 **生成分享图** 后，可下载 1080 × 1920 PNG，支持的浏览器也可以直接复制图片。分享图尺寸独立于网页视口。README 中的 GIF 和分享图均来自合成会话。

## 验证与实现资料

```bash
node --test test
```

也可运行 `npm test`，PowerShell 可用 `npm.cmd test`。测试使用 Node.js 内置运行器。

- [实现验收记录](implementation-review.md)
- [Windows 实机验证](windows-validation.md)
- [报告与分享数据的字段契约](integration.md)
- [指标、分类及展示规则](content-system.md)
- [本地字体与许可](../web/fonts/README.md)
