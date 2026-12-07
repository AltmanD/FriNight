# FriNight

**把本机保存的全部 Claude Code 和 Codex 会话，汇成一份使用报告和一张分享图。**

看你聊了多少回合、用了多少 tokens，以及哪个项目占的回合最多。所有统计都在本机完成。

[快速开始](#快速开始) · [分享图](#分享图) · [News](#news) · [Roadmap](#roadmap)

## News

**2026-11-24** · FriNight v0.1.0 发布，支持最近 7 天的六页报告和 PNG 分享图导出。[首版提交](https://github.com/AltmanD/FriNight/commit/6fb59500f01c362e686023de45070935fcb3ce7a)

![桌面与手机同步翻阅同一份报告，依次展示用量、收工时间、任务分布、协作、项目、画像，最后生成分享图。](docs/assets/report-desktop-mobile.gif)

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

![从终端启动 FriNight，打开本地报告，跳到画像页，再下载 PNG。](docs/assets/quick-start.gif)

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
