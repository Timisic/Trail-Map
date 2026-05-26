# Tree MVP

Tree MVP 是一个面向研究生和科研初学者的 AI 文献阅读脉络图 Chrome 插件方案。

当前 MVP 聚焦一个核心场景：用户在 DeepSeek 围绕单篇文献进行多轮问答时，插件以页面内猫宠物入口和右侧抽屉的形式，把单次或多次 DeepSeek 对话沉淀为可回跳、可批注、可导出的单篇文献全局阅读脉络图。

## 当前范围

- 平台：仅支持 DeepSeek。
- 入口：DeepSeek 页面内默认猫宠物入口，打开轻量半透明浮窗。
- 阅读脉络图：`options.html` 展示横向思维导图，六个内容维度作为一级结构。
- 节点：用户问题为主节点，AI 回答抽取为关键子节点，展示文本优先使用简洁概要。
- 跳转：导图节点可回跳到 DeepSeek 原回答中的具体句子片段，并用黄色高亮辅助定位。
- 存储：本地优先保存导图、必要消息快照和来源锚点。
- 生成：本地规则兜底，已接入 DeepSeek API 进行真实模型抽取。
- 导出：Markdown 和 PNG；OPML 作为后续 stretch goal。

## 本地开发

```bash
npm install
npm test
npm run typecheck
npm run build
```

构建产物输出到 `dist/`。Chrome 开发者模式中加载未打包扩展时选择 `dist/` 目录。

真实模型抽取读取 `.env` 中的 DeepSeek 配置；`.env` 不进入版本库。

## 手动验收主线

1. 打开 DeepSeek 当前会话页。
2. 点击页面右下角猫入口，创建或绑定文献会话。
3. 点击“导入当前页”，等待模型抽取完成。
4. 打开 `chrome-extension://<extension-id>/options.html` 查看横向导图。
5. 点击任意叶子节点，确认 Chrome 切回 DeepSeek，滚动到原回答具体句子附近，并出现黄色高亮。

重点回归节点：

- `在核对来源任务上准确率提升23%`
- `动态路由模块：根据用户行为自动选择或手动切换速读/精读/验证模式`

## 文档

- [Map Decisions](docs/map-decisions.md)
- [PRD](docs/prd.md)
- [Context Glossary](CONTEXT.md)
- [Competitive And Interview Notes](docs/research/competitive-and-interview-notes.md)
- [Mascot And Map Brief](docs/ui/mascot-and-map-brief.md)
- [DeepSeek Sample Conversations](docs/testing/deepseek-sample-conversations.md)
- [DeepSeek Logged-In UI Reference](docs/testing/deepseek-logged-in-ui-reference.md)
- [Source Jump Anchors](docs/testing/source-jump-anchors.md)
- [Local Issue: Ready For Agent](docs/issues/001-tree-mvp-prd.md)

## 仓库状态

当前仓库已包含 Chrome 扩展 MVP 实现、Vitest 回归测试、真实 DeepSeek API 抽取链路和手动 QA 文档。
