# Tree MVP

Tree MVP 是一个面向研究生和科研初学者的 AI 文献阅读脉络图 Chrome 插件方案。

当前 MVP 聚焦一个核心场景：用户在 DeepSeek 围绕单篇文献进行多轮问答时，插件以页面内猫宠物入口和右侧抽屉的形式，把单次或多次 DeepSeek 对话沉淀为可回跳、可批注、可导出的单篇文献全局阅读脉络图。

## 当前范围

- 平台：仅支持 DeepSeek。
- 入口：DeepSeek 页面内默认猫宠物入口，打开轻量半透明浮窗。
- 阅读脉络图：`options.html` 展示五个固定探索模块分支，左侧六个内容维度作为聚焦高亮控件。
- 节点：正式导图节点只展示用户原始提问；DeepSeek API 只负责把问题分到左侧六类和右侧五模块，并生成精简问题文本。AI 回答只作为本地证据预览和跳转上下文。
- 跳转：导图节点回跳到 DeepSeek 中对应的用户原始提问，并尽量让紧随其后的 AI 回答上下文出现在视野内。
- 存储：本地优先保存导图、必要消息快照和来源锚点。
- 生成：导图结构由本地问题节点组成；DeepSeek API 只用于双分类（左侧六类 + 右侧五模块）和 refined question。
- 导出：Markdown 和 PNG；OPML 作为后续 stretch goal。

## 本地开发

```bash
npm install
npm test
npm run typecheck
npm run build
```

构建产物输出到 `dist/`。Chrome 开发者模式中加载未打包扩展时选择 `dist/` 目录。

问题分类与精简功能读取 `.env` 中的 DeepSeek 配置；`.env` 不进入版本库。DeepSeek API 请求只应包含需要处理的用户原始问题和文献/会话标题，不包含完整 AI 回答或整段对话。

## 手动验收主线

1. 打开 DeepSeek 当前会话页。
2. 点击页面右下角猫入口，创建或绑定文献会话。
3. 点击“导入当前页”；长对话需要完整历史时，显式触发深度捕获并等待进度完成。
4. 打开 `chrome-extension://<extension-id>/options.html` 查看横向导图。
5. 点击任意问题节点，确认 Chrome 切回 DeepSeek，滚动到对应用户原始提问并出现黄色高亮；若页面空间允许，应同时看到紧随其后的 AI 回答上下文。

重点回归行为：

- raw/refined 两种显示模式点击同一问题节点，都回跳到同一个用户原始提问。
- 左侧六维按钮只改变节点明暗，不隐藏节点、不改变五模块布局。


## Next direction: DeepSeek Reading Trail Map with Scroll-inspired capture

下一阶段仍以 DeepSeek 作为唯一实验平台。Scroll 只作为参考：借鉴它如何在 provider 页面中抓取用户原始提问、维护当前对话导航、以及在需要完整历史时显式滚动捕获。产品核心仍是 **Reading Trail Map**：正式导图只展示用户原始提问，每个问题同时有左侧六维论文大纲分类和右侧五个探索模块分类。

关键决策见：

- [DeepSeek Reading Trail Map with Scroll-Inspired Question Capture](docs/deepseek-scroll-reference-plan.md)
- [ADR 0003: DeepSeek only, Scroll as reference](docs/adr/0003-deepseek-only-scroll-reference.md)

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

当前仓库已包含 Chrome 扩展 MVP 实现、Vitest 回归测试、DeepSeek API 问题分类/精简链路和手动 QA 文档。
