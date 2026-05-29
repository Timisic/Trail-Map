# Source Jump Anchors

日期：2026-05-26

本页记录 Tree MVP 的来源跳转策略和回归测试重点。当前正式导图节点只对应用户原始提问；AI 回答只作为本地证据预览和跳转上下文；DeepSeek API 只对用户问题做双分类和精简。因此来源跳转的首要目标是稳定回到 DeepSeek 页面中的原始用户提问，并在可能时让紧随其后的 AI 回答上下文同时进入视野。

## Anchoring Strategy

每个 `NodeSourceRef` 保存两层定位信息：

- `locator`：DeepSeek 用户问题消息级定位，包含 URL、conversation id、message index、message hash 和页面 selector。
- `textAnchor`：用户原始提问的文本级定位，采用 TextQuote 风格字段：`exact`、`prefix`、`suffix`，并保留 `start`/`end` 作为同一快照内的偏移提示。

跳转顺序：

1. 先用 `locator.selector` 找到原 DeepSeek 用户问题消息容器。
2. 在消息容器内用 `textAnchor.exact` 做归一化匹配。
3. 如果同一用户问题文本重复出现，用 `prefix`/`suffix`、message index 和偏移接近程度排序。
4. 如果节点当前展示的是 refined question、无法连续匹配原文，则回退到同一 question node 保存的 raw question anchor。
5. 仍然失败时退回用户问题消息级跳转，并显示“已定位到问题消息，精确文本高亮失败”的轻提示。
6. 定位成功后，优先让用户问题可见并高亮；若页面空间允许，滚动位置应同时露出紧随其后的 AI 回答开头。

高亮使用 DOM `TreeWalker` 建立文本节点索引，再用 `Range` 包裹命中的真实文本节点。高亮样式只作用于命中提问文本，不应遮挡或改写 DeepSeek 原文。

## Regression Cases

自动测试覆盖：

- raw question 能生成稳定 `exact/prefix/suffix` anchor。
- refined question 模式下仍跳到同一个 raw question anchor。
- 同一句短问题重复出现时，使用 message index 和前后文消歧。
- 用户问题高亮成功时，不要求 AI 回答片段也高亮。
- AI 回答上下文只影响滚动位置，不改变 sourceRef 的主锚点。

手动 Chrome 验收覆盖：

- 在 `pages/options.html` 导图中点击一个问题节点，应切回 DeepSeek 并高亮对应用户原始提问。
- 切换 raw/refined 显示模式后，点击同一问题节点应跳到同一个用户原始提问。
- 点击左侧“概述/方法/实验/结果/讨论/应用”任一项，只改变导图节点明暗，不改变 source jump 目标。
- 若 DeepSeek 页面未加载目标历史消息，应说明需要打开/加载对应来源，并提供显式深度捕获/重新导入入口；不能在普通点击跳转时静默自动滚动整段历史。

## Verification Commands

```bash
npm test
npm run typecheck
npm run build
```
