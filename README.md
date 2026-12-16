# FriNight

**English** — FriNight reads the Claude Code / Codex session transcripts saved on your machine and turns them into a private, story-style weekly usage report plus a shareable PNG card: turns, tokens, cost, per-project split, and a collaboration persona. All stats computed locally. [English summary → llms.txt](llms.txt)

**把本机保存的全部 Claude Code 和 Codex 会话，汇成一份使用报告和一张分享图。**

看你聊了多少回合、用了多少 tokens，以及哪个项目占的回合最多。所有统计都在本机完成。

[快速开始](#快速开始) · [分享图](#分享图) · [News](#news) · [Roadmap](#roadmap)

**一份周报里有什么？** 从本周用了多少、最晚几点收工，一路看到精力花在哪些项目，以及本周匹配到的协作画像。

![六幕合成周报：293 个回合、最晚 18:35 收工、46% 的会话在写代码、79% 的操作自动放行、最活跃项目占 62% 的回合，本周画像为「甩手掌柜」。](docs/assets/report-desktop-mobile.gif)

## News

**2026-11-24** · FriNight v0.1.0 发布，支持最近 7 天的六页报告和 PNG 分享图导出。[首版提交](https://github.com/AltmanD/FriNight/commit/6fb59500f01c362e686023de45070935fcb3ce7a)

## 分享图

在画像页点击 **生成分享图 → 下载 PNG**。

<p align="center">
  <a href="docs/assets/share-card.png"><img src="docs/assets/share-card.png" alt="实际导出的分享图示例：24 个会话、293 个回合、前三类任务和协作画像" width="270"></a>
</p>

## 快速开始

需要 Node.js 18.17+ 和 Git。以下命令适用于 Windows、macOS 和 Linux。

```bash
git clone https://github.com/AltmanD/FriNight.git
cd FriNight
node bin/frinight.js
```

报告会在浏览器中打开。滚动或点击圆点翻页，按 `Ctrl+C` 停止服务。

**如何拿到分享图？** 点最后一个导航圆点进入画像页，选择「生成分享图」，在预览窗口下载 PNG。

![操作演示：运行 node bin/frinight.js，打开本地报告，进入画像页生成分享图，点击下载后保存为 1080 × 1920 PNG。](docs/assets/quick-start.gif)

<details>
<summary>使用演示数据预览</summary>

在仓库目录运行下面的命令，然后打开终端打印的地址。

```bash
node scripts/preview.js
```

</details>

## 使用文档

| 我想…… | 查看 |
| --- | --- |
| 排查空报告、读取自定义目录、更新报告或通过 SSH 查看 | [使用手册](docs/usage.md) |
| 了解项目名、摘要和会话数据如何处理 | [本地数据与隐私](docs/usage.md#本地数据与隐私) |
| 了解花费估算或设置自定义模型价格 | [价格说明](docs/pricing.md) |
| 预览不同屏幕的布局或运行测试 | [网页预览与验证](docs/preview.md) |

花费按公开 API 价格估算。任务分类和协作中的情绪标签由本地规则推断。

## Roadmap
