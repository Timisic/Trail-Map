# Source Jump Anchors

日期：2026-05-26

本页记录 Tree MVP 的来源跳转策略和回归测试重点。目标是避免用户点击导图节点后只跳到一整条很长的 AI 回答，而是尽量定位到对应句子附近，并提供明显的视觉高亮。

## Anchoring Strategy

每个 `NodeSourceRef` 保存两层定位信息：

- `locator`：DeepSeek 消息级定位，包含 URL、conversation id、message index、message hash 和页面 selector。
- `textAnchor`：文本级定位，采用 TextQuote 风格字段：`exact`、`prefix`、`suffix`，并保留 `start`/`end` 作为同一快照内的偏移提示。

跳转顺序：

1. 先用 `locator.selector` 找到原 DeepSeek 消息容器。
2. 在消息容器内用 `textAnchor.exact` 做归一化匹配。
3. 如果同一文本重复出现，用 `prefix`/`suffix` 和偏移接近程度排序。
4. 如果节点展示文本是模型生成的简写、无法连续匹配原文，则从消息文本中选择最接近的原句作为二级锚点。
5. 仍然失败时退回消息级跳转。

高亮使用 DOM `TreeWalker` 建立文本节点索引，再用 `Range` 包裹命中的真实文本节点。高亮样式只作用于命中片段，不应遮挡或改写 DeepSeek 原文。

## Regression Cases

自动测试覆盖：

- 简写 quote 与原文标点不一致时，仍能映射回原句。
- 同一句短文本重复出现时，使用前后文消歧。
- 模型问题标题不是原文连续片段时，回退到最接近原句。
- `动态路由模块：根据用户行为自动选择或手动切换速读/精读/验证模式。` 应映射回原文 `基于用户行为（停留时间、高亮操作、追问类型）自动选择检索层级...`。

手动 Chrome 验收覆盖：

- 在 `options.html` 横向导图中点击 `在核对来源任务上准确率提升23%`，应切回 DeepSeek 并高亮主要结果中的对应片段。
- 点击 `动态路由模块：根据用户行为自动选择或手动切换速读/精读/验证模式`，应切回 DeepSeek 并高亮方法部分的动态路由原句。

## Verification Commands

```bash
npm test
npm run typecheck
npm run build
```
