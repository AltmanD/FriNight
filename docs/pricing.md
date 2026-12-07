# 模型价格快照

核对日期：**2026-11-24**。价格保存在 [price-catalog.js](../src/metrics/price-catalog.js)，计费与模型匹配在 [pricing.js](../src/metrics/pricing.js)。运行 FriNight 时直接读取本地价表，不联网查价。

## 官方来源

| 厂商 | 官方来源 | 收录范围 |
| --- | --- | --- |
| OpenAI | [API Pricing](https://developers.openai.com/api/docs/pricing)、各模型详情页 | GPT、Codex、o 系列的标准文本 token 价格；含 272K 长上下文和已公布的缓存写入档位 |
| Anthropic | [Claude Pricing](https://platform.claude.com/docs/en/about-claude/pricing) | Fable、Mythos、Opus、Sonnet、Haiku；含 5m / 1h 缓存写入和 Haiku 5.5 的 100K 档位 |
| DeepSeek | [美元价目](https://api-docs.deepseek.com/quick_start/pricing/)、[人民币价目](https://api-docs.deepseek.com/zh-cn/quick_start/pricing/) | Flash、V4 Pro，峰谷价格及官方兼容别名 |
| Kimi | [国际 API 首页](https://platform.kimi.ai)、[国内 API 首页](https://platform.kimi.com)、[缓存说明](https://platform.kimi.ai/docs/guide/context-caching)、[K3 发布说明](https://www.kimi.com/en/blog/kimi-k3) | K3.1 Pro、K3.1 Pro Highspeed、K3；输入、输出、缓存命中和默认写入价格 |
| GLM / Z.AI | [Pricing](https://docs.z.ai/guides/overview/pricing) | GLM 5.3、Flash、FlashX、FlashX Legal、5.2、5.1、5、4.7、4.6 的美元 API 价 |
| MiniMax | [国际价目](https://platform.minimax.io/docs/pricing/overview)、[国内价目](https://platform.minimax.cn/docs/pricing/overview) | M3.1 Flash、M3；含 512K 档位和 priority 倍率 |

Kimi 文档定价页的 HTML 和 Markdown 均返回空价格表，因此使用官方 API 首页的实际报价，并用 K3 发布说明和缓存说明交叉核对。未采用第三方转述价格。

## 数据结构与使用

`PRICE_CATALOG` / `DEFAULT_PRICES` 是报告使用的美元价表。每条记录保留 `provider`、`currency`、`unit`、`source`、`checkedAt`，以及 `input`、`output`、`cacheRead`、`cacheWrite` 四个互斥用量桶的价格，单位统一为 **USD / 百万 tokens**。`null` 表示没有查到该桶的明确报价，不表示免费。

`CNY_PRICE_CATALOG` 单独保存 DeepSeek、Kimi、MiniMax 官网人民币报价供以后使用。报告不自动换汇，不将人民币加入美元总额。GLM 默认采用 Z.AI 国际 API 美元价；国内智谱账单或代理平台折扣可用 `--pricing` 覆盖。

附加字段保留后续扩展需要的数据：

- `longContext`：单次请求超过 `aboveInputTokens` 后的完整费率。
- `cacheWriteTtl`、`cacheWriteLongTtl`、`cacheWriteLong`：短时和长时缓存写入。Kimi K3 的 1h 报价已核实；K3.1 Pro 两款的 1h 价格未核实，因此未填写该数值。
- `offPeak`、`peakSchedule`：DeepSeek 谷价及高峰时间规则。
- `priorityMultiplier`：MiniMax M3 优先服务为标准价的 1.5 倍。
- `batchMultiplier`：已核实的 Kimi K3 / K3.1 Pro Batch 折扣为 0.6。
- `cacheStorage`：GLM 官网缓存存储限时免费。存储费与创建缓存的 token 费率不是同一用量单位，因此没有把它当作 `cacheWrite: 0`。

模型名支持大小写、点号版本、官方日期后缀和常见厂商前缀；DeepSeek 兼容名有明确别名映射。`-azure` 作为部署后缀去除，例如 `gpt-6.1-sol-azure` 使用 `gpt-6.1-sol` 的标准 API 价；地域和代理价差需要用 `--pricing` 覆盖。GPT 的 Astra、Sol、Codex 等档位分别匹配，防止新档位落到普通 GPT 的低价。仍保留方案要求的同系列版本回退，并在 `cost.notes` 和置信度中标注。

## 当前报告的估算口径

使用本次快照中的标准 API 价格重算整个报告周期，不还原过去每个日期的历史价、订阅账单、税、代理加价、区域附加费或批量/快速服务档位。模型 API 等价花费不等于实际支付金额。

长上下文价格按**每条请求用量事件**选择，然后汇总，不能按一周累计 tokens 选择高价档。输入长度包含 input、cacheRead 和 cacheWrite。Codex 记录的用量差分仍有近似性。

现有事件不保留缓存 TTL，发生写入时默认用官方短时档位（OpenAI 30m，Claude / Kimi 5m），并写入估算备注、降低置信度。长时档位仅保存在目录备用。DeepSeek 暂统一用高峰价并标注；谷价为高峰价的一半，高峰为 UTC 周一至周五 01:00–04:00、06:00–10:00，排除中国法定节假日。当前没有节假日日历，未自动推断峰谷。

MiniMax M3 采用官网“永久五折”后的实际标准价，排除页面上划线的原价。GPT-5.6 Sol 当前报价带截至 2026-11-30 的优惠说明，日期保存在 `promotionEndsAt`，到期后需重新核对。

Claude 3.5 Sonnet、3.7 Sonnet、3.5 Haiku 的旧条目继续保留以支持历史日志，但本次官方当前价表已经不列示；记录为 `status: legacy-retained`、`checkedAt: null`，使用时明确提示历史价。其余美元条目均有本次官方查证来源。

无报价用量桶从已计价覆盖率中排除，不猜测费率。有已计价金额且金额大于零时，网页与分享图展示已计价部分；覆盖率不足 100% 时用「部分估算花费」，网页和终端说明覆盖率，分享图注明「仅含已计价用量」。全部未计价时金额为 `null`；完整计价且金额为零时保留 `usd: 0`，不展示花费句。自定义 `--pricing` 仍优先：input/output 必填，单位 USD；省略缓存字段时保留旧兼容规则（0.1 倍 input / 1.25 倍 input），显式 `null` 表示未计价，显式 `0` 表示免费。官方内置条目总是显式填值，不依赖此兼容规则。

## 使用自己的模型价格

将模型名和费率写入 `prices.json`。下面的示例按每百万 tokens 的美元价格填写。

```json
{
  "my-model": { "input": 1, "output": 5, "cacheRead": 0.1, "cacheWrite": 1.25 }
}
```

在仓库目录运行 `node bin/frinight.js --pricing prices.json`，即可按这份价表估算本周花费。

## 美元基础价格

以下为标准档位；长上下文、长时缓存、峰谷和服务档位见代码。模型键已归一化，点号模型名同样可匹配。“—”为未公布或未核实，不代表零。

| 模型键 | 输入 | 输出 | 缓存命中 | 缓存写入 |
| --- | ---: | ---: | ---: | ---: |
| gpt-6-2-astra | 8 | 40 | 0.4 | 10 |
| gpt-6-2-sol | 2 | 10 | 0.1 | 2.5 |
| gpt-6-astra | 10 | 50 | 1 | 12.5 |
| gpt-6-1-sol | 2 | 10 | 0.1 | 2.5 |
| gpt-6-1-terra | 1 | 5 | 0.05 | 1.25 |
| gpt-6-luna | 0.1 | 0.5 | 0.01 | 0.125 |
| gpt-6-sol | 2 | 10 | 0.2 | 2.5 |
| gpt-5-6-sol | 4 | 20 | 0.4 | 5 |
| gpt-5-6-terra | 2 | 12 | 0.2 | 2.5 |
| gpt-5-6-luna | 0.2 | 1.2 | 0.02 | 0.25 |
| gpt-5-5 | 5 | 30 | 0.5 | — |
| gpt-5-5-pro | 30 | 180 | — | — |
| gpt-5-4 | 2.5 | 15 | 0.25 | — |
| gpt-5-4-pro | 30 | 180 | — | — |
| gpt-5-4-mini | 0.75 | 4.5 | 0.075 | — |
| gpt-5-4-nano | 0.2 | 1.25 | 0.02 | — |
| gpt-5-2 | 1.75 | 14 | 0.175 | — |
| gpt-5-2-pro | 21 | 168 | — | — |
| gpt-5-1 | 1.25 | 10 | 0.125 | — |
| gpt-5 | 1.25 | 10 | 0.125 | — |
| gpt-5-mini | 0.25 | 2 | 0.025 | — |
| gpt-5-nano | 0.05 | 0.4 | 0.005 | — |
| gpt-5-pro | 15 | 120 | — | — |
| gpt-4-1 | 2 | 8 | 0.5 | — |
| gpt-4-1-mini | 0.4 | 1.6 | 0.1 | — |
| gpt-4o | 2.5 | 10 | 1.25 | — |
| gpt-4o-mini | 0.15 | 0.6 | 0.075 | — |
| o3-pro | 20 | 80 | — | — |
| o3 | 2 | 8 | 0.5 | — |
| claude-fable-5-2 | 8 | 40 | 0.2 | 10 |
| claude-opus-5-5 | 4 | 20 | 0.2 | 5 |
| claude-sonnet-5-5 | 2 | 10 | 0.1 | 2.5 |
| claude-haiku-5-5 | 0.1 | 0.5 | 0.01 | 0.125 |
| claude-mythos-5-2 | 8 | 40 | 0.2 | 10 |
| claude-fable-5-1 | 10 | 50 | 0.25 | 12.5 |
| claude-mythos-5-1 | 10 | 50 | 0.25 | 12.5 |
| claude-fable-5 | 10 | 50 | 1 | 12.5 |
| claude-mythos-5 | 10 | 50 | 1 | 12.5 |
| claude-opus-5 | 5 | 25 | 0.5 | 6.25 |
| claude-opus-4-8 | 5 | 25 | 0.5 | 6.25 |
| claude-opus-4-7 | 5 | 25 | 0.5 | 6.25 |
| claude-opus-4-6 | 5 | 25 | 0.5 | 6.25 |
| claude-opus-4-5 | 5 | 25 | 0.5 | 6.25 |
| claude-opus-4-1 | 15 | 75 | 1.5 | 18.75 |
| claude-opus-4 | 15 | 75 | 1.5 | 18.75 |
| claude-sonnet-5 | 2 | 10 | 0.2 | 2.5 |
| claude-sonnet-4-6 | 3 | 15 | 0.3 | 3.75 |
| claude-sonnet-4-5 | 3 | 15 | 0.3 | 3.75 |
| claude-sonnet-4 | 3 | 15 | 0.3 | 3.75 |
| claude-haiku-4-5 | 1 | 5 | 0.1 | 1.25 |
| gpt-5-codex | 1.25 | 10 | 0.125 | — |
| o4-mini | 1.1 | 4.4 | 0.275 | — |
| gpt-5-2-codex | 1.75 | 14 | 0.175 | — |
| gpt-5-1-codex-max | 1.25 | 10 | 0.125 | — |
| gpt-5-1-codex-mini | 0.25 | 2 | 0.025 | — |
| gpt-4-1-nano | 0.1 | 0.4 | 0.025 | — |
| gpt-5-3-codex | 1.75 | 14 | 0.175 | — |
| o3-mini | 1.1 | 4.4 | 0.55 | — |
| gpt-5-1-codex | 1.25 | 10 | 0.125 | — |
| codex-mini | 1.5 | 6 | 0.375 | — |
| claude-sonnet-3-7（历史保留） | 3 | 15 | 0.3 | 3.75 |
| claude-sonnet-3-5（历史保留） | 3 | 15 | 0.3 | 3.75 |
| claude-haiku-3-5（历史保留） | 0.8 | 4 | 0.08 | 1 |
| gpt-6-cyber | 20 | 100 | 2 | 25 |
| gpt-6-rosalind | 10 | 50 | 1 | 12.5 |
| gpt-6-2-astra-law | 8 | 40 | 0.4 | 10 |
| gpt-6-astra-law | 10 | 50 | 1 | — |
| chat-latest | 5 | 30 | 0.5 | — |
| deepseek-flash | 0.3 | 1.2 | 0.006 | — |
| deepseek-v4-pro | 1.32 | 3.96 | 0.044 | — |
| kimi-k3-1-pro | 2 | 10 | 0.2 | 2 |
| kimi-k3-1-pro-highspeed | 4 | 20 | 0.2 | 4 |
| kimi-k3 | 3 | 15 | 0.3 | 3 |
| glm-5-3 | 1.4 | 4.4 | 0.26 | — |
| glm-5-3-flash | 0.15 | 0.5 | 0.03 | — |
| glm-5-3-flashx | 0.37 | 1.25 | 0.075 | — |
| glm-5-3-flashx-legal | 0.37 | 1.25 | 0.075 | — |
| glm-5-2 | 1.4 | 4.4 | 0.26 | — |
| glm-5-1 | 1.4 | 4.4 | 0.26 | — |
| glm-5 | 1 | 3.2 | 0.2 | — |
| glm-4-7 | 0.6 | 2.2 | 0.11 | — |
| glm-4-6 | 0.6 | 2.2 | 0.11 | — |
| glm-4-7-flashx | 0.07 | 0.4 | 0.01 | — |
| glm-4-5 | 0.6 | 2.2 | 0.11 | — |
| glm-4-5-x | 2.2 | 8.9 | 0.45 | — |
| glm-4-5-air | 0.2 | 1.1 | 0.03 | — |
| glm-4-5-airx | 1.1 | 4.5 | 0.22 | — |
| glm-4-32b-0414-128k | 0.1 | 0.1 | — | — |
| glm-4-7-flash | 0 | 0 | 0 | 0 |
| glm-4-5-flash | 0 | 0 | 0 | 0 |
| minimax-m3-1-flash | 0.15 | 0.6 | 0.015 | — |
| minimax-m3 | 0.3 | 1.2 | 0.06 | — |
