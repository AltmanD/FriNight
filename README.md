# FriNight

**把最近 7 天的 Claude Code 和 Codex 会话，做成一份本地周报和一条 15 秒动画。**

和 AI 聊了 293 个回合，怎么还是「甩手掌柜」？翻到最后一页，看本周的协作画像。导出视频、GIF 或 PNG，不上传会话。

[快速开始](#快速开始) · [动画和分享图](#动画和分享图) · [下载有声样片](https://github.com/AltmanD/FriNight/releases/download/v0.2.0/FriNight-demo.mp4) · [版本记录](#news)

<p align="center">
  <a href="docs/assets/recap.gif"><img src="docs/assets/recap.gif" alt="15 秒动画周报：回合数、Token 用量、自动放行比例和甩手掌柜画像，均为演示数据" width="255"></a>
  <a href="docs/assets/share-card.png"><img src="docs/assets/share-card.png" alt="同一份演示周报的静态分享图" width="255"></a>
</p>

**English** — Turn local Claude Code and Codex sessions into a private weekly recap with a collaboration persona. Export a 15-second video, looping GIF or PNG without uploading transcripts. [English summary → llms.txt](llms.txt)

**一份周报里有什么？** 从本周用了多少、最晚几点收工，一路看到精力花在哪些项目，以及本周匹配到的协作画像。

![六幕演示周报共 293 个回合，最晚 18:35 收工，46% 的会话在写代码。Claude Code 的 252 次操作中有 198 次自动放行（79%）。项目 A 占 62% 的回合，本周画像为「甩手掌柜」。](docs/assets/report-desktop-mobile.gif)

## News

**2026-12-17** · [FriNight v0.2.0](https://github.com/AltmanD/FriNight/releases/tag/v0.2.0) 新增 15 秒动画周报、画像插画、可选配乐和视频 / GIF 导出。

**2026-11-24** · FriNight v0.1.0 发布，支持最近 7 天的六页报告和 PNG 分享图导出。[首版提交](https://github.com/AltmanD/FriNight/commit/6fb59500f01c362e686023de45070935fcb3ce7a)

## 动画和分享图

到最后一页，点击 **生成我的动画周报**。拖动进度条预览，点「配乐关」可开启配乐，再下载视频或循环 GIF。切换到「分享图」可下载或复制 PNG。

视频优先使用 MP4，具体格式取决于浏览器。所有导出均在本机完成，不需要安装 FFmpeg。导出前请检查自己编辑的配文。[格式、隐私和兼容性 →](docs/usage.md#分享与导出)

## 快速开始

需要 Node.js 18.17+ 和 Git。以下命令适用于 Windows、macOS 和 Linux。

```bash
git clone https://github.com/AltmanD/FriNight.git
cd FriNight
node bin/frinight.js
```

报告会在浏览器中打开。滚动或点击圆点翻页，按 `Ctrl+C` 停止服务。

![演示数据生成的本地周报，包含用量、任务分布和协作画像，支持导出 15 秒视频、循环 GIF 和静态分享图。](docs/assets/quick-start.gif)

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
