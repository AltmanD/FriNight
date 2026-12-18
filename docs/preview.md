# 网页预览与验证

## 启动演示

在仓库目录运行以下命令，打开终端打印的地址。预览在临时目录生成独立合成数据，可以在顶部切换 **自动 / 手机 / PC**。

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

PowerShell 如果拦截 `npm.ps1`，可使用 `npm.cmd run demo`。演示预览与用户会话和档案隔离，固定在上海时区。修改生成器后重启服务。`demo:gen` 还会写出供静态预览的 `web/demo-report.json` 和 `web/demo-share.json`，纯静态预览仅提供默认周报。

演示周报有 293 回合，上一段七天有 171 回合。先点「比上周多 122 回合」核对变化，再点「往期与年报」打开四份脱敏周报之一。选择 2026 年至今、2025 年或 2024 年，分别检查 11 个月、完整 12 个月和空年报。分享窗口可在暖纸、星夜和落日之间切换，署名独立控制。

## 浏览周报

用文字导航、滚动、上下方向键或 `PageUp` / `PageDown` 翻页。完整周报包含六个场景，场景的可用性随记录而定。

| 场景 | 可以查看或操作 |
| --- | --- |
| 规模 | 七日回合趋势、逐日明细、分来源用量、估算花费和直接分享入口 |
| 节奏 | 本周最晚收工时间及当时的工作摘要 |
| 任务 | 任务占比，选择扇区或排行项目查看详情 |
| 协作 | 授权、调整、拒绝或打断等互动统计 |
| 项目 | 各项目的回合和占比，最长会话时长，以及隐藏项目名开关 |
| 画像 | 查看协作画像、编辑配文，在本机生成动画或静态分享图 |

1024px 及以上使用 PC 布局，导航在左侧。较窄的窗口使用单列布局，导航在底部。预览工具可模拟 390px 宽的手机画布，并在切换布局时保留当前场景。

先在规模页用左右方向键切换日期，点「查看明细」核对七天合计和来源。再点首页的 **分享周报** 或画像页的 **生成我的动画周报**，验证暂停、重播、拖动进度、切换配乐、取消生成、下载视频和 GIF，再切换到「分享图」下载 PNG。导出尺寸独立于网页视口，格式和浏览器兼容性见[分享与导出](usage.md#分享与导出)。README 中的 GIF、视频和分享图均来自合成会话。

## 重建 README 演示动图

仅维护文档动图时需要 Python、Pillow 和 Playwright。建议在 Python 虚拟环境中运行以下命令。日常生成和导出周报只需 Node.js 和浏览器。

```bash
python -m pip install Pillow playwright
python -m playwright install chromium
python scripts/docs_demo.py
```

已安装 Edge 时可跳过 Chromium 安装，改用 `python scripts/docs_demo.py --channel msedge`。加上 `--output .demo/preview` 可先查看成片，保留仓库中的原图。

脚本启动本地合成报告，核对周对比和年度月份数，隐藏项目名，开启「FriNight 署名」，从画像页下载星夜 GIF 和落日 PNG，再生成 `docs/assets/quick-start.gif`（功能演示）和 `docs/assets/report-desktop-mobile.gif`（六幕周报）。更新演示数据后，请同步核对 README 的图片替代文字。

## 验证与实现资料

```bash
node --test test
```

也可运行 `npm test`，PowerShell 可用 `npm.cmd test`。测试使用 Node.js 内置运行器。

### 可重复的性能测试

`node scripts/benchmark.js --archive` 使用同样的输入，把额外构建脱敏快照的时间计入报告构建。两种模式都不计报告的磁盘写入时间，也不会写入个人档案。

运行 `node scripts/benchmark.js` 或 `npm run benchmark`。脚本在独立临时目录生成 16 份合成记录，共 384 个主会话、4,688 个回合。预热一次后运行五次，分别输出扫描、构建和两者合计的耗时中位数（毫秒），以及分享数据的 SHA-256。三项中位数独立计算。脚本结束后删除本次临时目录，不读取个人会话。

比较改动前后时保持脚本、Node.js 版本和机器一致，核对事件数和分享哈希。这个测试不包含浏览器加载或媒体编码，真实耗时还取决于历史文件的数量和大小。

- [实现验收记录](implementation-review.md)
- [Windows 实机验证](windows-validation.md)
- [报告与分享数据的字段契约](integration.md)
- [指标、分类及展示规则](content-system.md)
- [本地字体与许可](../web/fonts/README.md)
