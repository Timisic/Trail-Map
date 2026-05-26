# PRD: DeepSeek 文献阅读脉络图 Chrome 插件 MVP

状态：ready-for-agent

## Problem Statement

研究生和科研初学者在阅读论文时，常常会把文献内容、PDF 或论文问题带到 DeepSeek 中进行多轮追问。他们会围绕论文背景、方法、实验、结果、讨论和应用反复提问，也会借助 AI 回答理解术语、公式、模型结构、实验设置和潜在应用。

问题是，AI 对话天然是线性的。随着问题变多，用户很难回忆自己问过哪些问题、哪些回答解释了关键概念、哪些内容值得复盘、某个回答原本出现在对话的哪里。用户可能已经在对话中完成了理解过程，但这种理解没有沉淀成稳定的认知结构。

用户需要一个轻量、不打断当前 DeepSeek 对话流程的 Chrome 插件，把围绕单篇文献的单次或多次对话自动沉淀为全局阅读脉络图，并保留回跳、星标、批注、导出和历史查看能力。

## Solution

构建一个只支持 DeepSeek 的 Chrome 插件 MVP。插件在 DeepSeek 对话页面显示用户提供的猫 mascot 入口，用户点击后可在页面内右侧抽屉创建或绑定文献会话。用户只需填写文献标题，插件就开始监听当前 DeepSeek 会话中的可见对话内容。

插件将用户原始提问作为阅读脉络图的唯一正式节点。DeepSeek API 负责把每个问题分到左侧六个文献内容维度和右侧五个探索模块，并生成可选的精简问题文本。AI 回答只作为本地证据预览和跳转上下文，不作为正式导图节点。阅读脉络图默认展示五个固定探索模块：泛泛概览、聚焦追问、深度剖析、批判评价、拓展迁移；左侧六个文献内容维度（概述、方法、实验、结果、讨论、应用）作为聚焦高亮控件，而不是过滤或重排结构。

插件采用本地优先存储，保存阅读脉络图结构、必要消息快照、节点状态、星标、批注、删除状态和来源定位。第一轮实现使用本地规则打通问题捕获、节点生成、跳转和导出；DeepSeek API 仅用于问题双分类和精简文本，可由用户显式触发或在导入后按成本控制策略触发。API 输入只包含用户原始问题和文献/会话标题，不包含完整 AI 回答或整段对话。高级设置支持用户填 DeepSeek API Key 或兼容 API endpoint。调试阶段如保存模型请求原文，范围必须限制在用户问题文本和文献/会话标题，并在正式发布前明确数据保留和清理策略。

MVP 的第一成功场景是：用户在 DeepSeek 围绕一篇文献实时对话，插件自动生成可回跳的单篇文献全局阅读脉络图。多来源合并是关键验收点：同一文献下的多个 DeepSeek 对话来源应能合并到同一张阅读脉络图中。历史导入作为次级场景，支持导入当前页面、显式深度捕获当前可加载历史、分享链接尽力解析和粘贴文本兜底。

## User Stories

1. As a research beginner, I want to create a literature session from a DeepSeek conversation, so that my paper reading questions are organized under one paper.
2. As a graduate student, I want to enter only the paper title when starting, so that I can begin quickly without filling complex metadata.
3. As a DeepSeek user, I want the plugin entry to appear inside the DeepSeek page, so that I do not need to switch tools while reading.
4. As a user, I want the default pet entry to use the provided cat mascot, so that the tool feels friendly and companion-like.
5. As a user, I want the pet entry to show whether the plugin is listening or paused, so that I know if my current conversation is being captured.
6. As a user, I want to drag or hide the pet entry, so that it does not block DeepSeek controls or my writing area.
7. As a user, I want clicking the pet to open a right-side drawer, so that I can inspect the map without leaving the conversation.
8. As a first-time user, I want a privacy notice before binding a conversation, so that I understand what content is read, stored locally, and may later be sent to a model service after real model integration begins.
9. As a user, I want the plugin to read the visible DeepSeek conversation, so that it can capture my original questions and local answer context for source checking.
10. As a privacy-conscious user, I want the plugin to avoid claiming it can fetch DeepSeek-uploaded PDF files directly, so that the product promise stays honest.
11. As a user, I want my questions to become primary map nodes, so that the map reflects my reading path.
12. As a user, I want DeepSeek API to classify each question into the left six dimensions and right five modules and generate a concise question title, so that the map stays centered on my own questions but remains organized.
13. As a user, I want new questions to appear immediately as nodes, so that I can see the map growing in real time.
14. As a user, I want the plugin to update nodes asynchronously, so that API classification/refinement and local evidence preview do not block my conversation.
15. As a user, I want each node to show one of three simple states, so that I can understand whether it is analyzing, complete, or needs confirmation.
16. As a user, I want every question to carry an overview/methods/experiments/results/discussion/application content dimension, so that the left outline matches how I read papers.
17. As a user, I want each question to be assigned to one exploration module, so that I can see whether my inquiry is broad overview, focused follow-up, deep analysis, critical evaluation, or transfer/application.
18. As a user, I want to click a category in the sidebar to highlight related nodes, so that I can focus on one part of the paper.
19. As a user, I want clicking a left-side content dimension to highlight matching questions and dim the rest, so that I keep the whole map shape while focusing on one paper section.
20. As a user, I want the drawer to show a structured tree, so that I can read and manage nodes comfortably in limited space.
21. As a user, I want a full-screen mind map view, so that I can visually inspect and export the whole structure.
22. As a user, I want the full-screen view to keep the same five-module map and six-dimension spotlight controls, so that drawer and map semantics do not contradict each other.
23. As a user, I want concise node labels backed by original text references, so that the map stays readable and source-checkable.
24. As a user, I want node details to retain both raw and refined text, so that I can verify model-generated wording against the original.
25. As a later user, I want to edit refined node titles, so that the map can match my own understanding.
26. As a user, I want original text to stay read-only, so that source fidelity is preserved.
27. As a user, I want my manual edits to override later model suggestions, so that the plugin does not undo my work.
28. As a user, I want model suggestions to be additive or confirmable, so that re-analysis remains useful without being destructive.
29. As a later user, I want to star important nodes, so that I can quickly return to the most useful questions and answers.
30. As a later user, I want to annotate nodes, so that I can record my own judgment or follow-up ideas.
31. As a user, I want to star or add notes to an entire literature session, so that I can mark important papers.
32. As a later user, I want to delete a node from the map without deleting the original DeepSeek conversation, so that I can clean the map safely.
33. As a later user, I want deleted nodes to be recoverable, so that mistakes are reversible.
34. As a user, I want the plugin to preserve source links and message-level positioning, so that clicking a node can return me to the original conversation.
35. As a user, I want node jump-back to target the original user question, so that I can quickly find the exact point where I asked it.
36. As a user, I want the jump viewport to include the immediately following AI answer when possible, so that I can inspect answer context after locating my question.
37. As a user, I want the plugin to fail gracefully when precise positioning is unavailable, so that I still land near the original conversation.
38. As a user, I want the plugin to pause when I switch to another DeepSeek conversation in the same tab, so that unrelated content does not pollute the paper map.
39. As a user, I want session-switch reminders to be non-modal and low-pressure, so that the tool does not interrupt my work.
40. As a user, I want to resume or rebind a paused tab, so that I can continue the correct literature session.
41. As a user, I want to import the current DeepSeek page, so that I can generate a map from an already-started conversation.
41a. As a user, I want an explicit deep capture action that can load currently available history with progress and cancellation, so that I do not need to manually scroll before importing long conversations.
42. As a user, I want to paste DeepSeek sharing links for import, so that previous conversations can be reused when parsing works.
43. As a user, I want a fallback to paste conversation text, so that I can still create a map when a link cannot be parsed.
44. As a user, I want batch import links to show per-link status, so that I know which conversations succeeded, failed, or need manual opening.
45. As a user, I want multiple DeepSeek sources for the same paper to merge into one reading trail map, so that repeated sessions become one coherent structure.
46. As a user, I want duplicate or highly similar nodes to merge automatically when confidence is high, so that the map stays clean.
47. As a user, I want uncertain merges to require confirmation, so that distinct ideas are not accidentally collapsed.
48. As a user, I want historical sessions grouped by literature session, so that I think in terms of papers rather than scattered chats.
49. As a user, I want history items to show title, updated time, source count, node count, star state, note, export, and continue actions, so that I can quickly identify the right paper.
50. As a user, I want simple history search by title, so that I can find a paper quickly.
51. As a user, I want to filter history by starred sessions, so that I can revisit important papers.
52. As a user, I want history sorted by updated time, so that recent work is easy to resume.
53. As a user, I want local-first storage, so that the map and annotations remain available without depending on cloud sync.
54. As a user, I want only node-referenced messages saved by default, so that the plugin does not store more of my conversation than needed.
55. As a later user, I want to clear all local data, so that I can remove plugin traces when needed.
56. As a later user, I want to delete a single literature session, so that I can remove one paper without resetting everything.
57. As a later user, I want to remove raw message snapshots while keeping the map, so that I can reduce privacy exposure while preserving structure.
58. As a developer, I want the first implementation to use mock outputs and local rules, so that the extension flow can be validated before model integration.
59. As a normal user, I later want the default model service to work without API setup, so that I can use model-powered question classification and refinement immediately.
60. As an advanced user, I later want to configure my own DeepSeek API Key or compatible endpoint, so that I can control model cost and data flow.
61. As a developer, I want temporary backend debug logs after real model integration begins, so that question classification and refinement quality can be diagnosed.
62. As a user, I want Markdown export, so that I can reuse the map in notes, reports, or Obsidian.
63. As a later user, I want PNG export from the full-screen mind map, so that I can share or include the visual structure in a presentation.
64. As a later user, I want export options for raw or refined mode, so that the exported artifact matches my purpose.
65. As a user, I want Markdown export to preserve a strict hierarchy, so that it can later support OPML or editable mindmap workflows.
66. As a user, I want Chrome permissions limited to DeepSeek by default, so that the extension does not request broad website access.
67. As a reviewer, I want the MVP scope to exclude ChatGPT and arbitrary websites, so that the first implementation can be tested deeply on one platform.

## Implementation Decisions

- Build the product as a Chrome extension MVP scoped to DeepSeek only.
- Request host permissions only for DeepSeek domains. Do not request access to all websites in the MVP.
- Use the provided cat mascot as the default page-injected pet entry on DeepSeek pages. Dog remains a future optional skin.
- Keep mascot behavior low-interruption: status indication, friendly entry, no strong animation.
- Default mascot placement must avoid DeepSeek's bottom composer, right-side floating controls, scrollbar, and scroll-to-bottom button.
- Use a page-level right-side drawer as the core map interface. Do not rely on the Chrome popup as the main experience.
- Use a global extension/options surface for settings, model configuration, privacy controls, and history management.
- Represent the main domain object as a literature session. A literature session contains title, optional note, starred state, update timestamps, one or more DeepSeek sources, and one reading trail map.
- Bind a DeepSeek tab/source to a literature session ID. Other tabs are not automatically attached.
- Detect DeepSeek conversation changes in a bound tab. When the source conversation changes, pause capture and require low-friction confirmation before recording again.
- Use a low-interruption notification pattern: pet state changes first, drawer banner or non-modal prompt only when the user interacts or continues in the new session.
- Capture visible DeepSeek conversation messages as normalized conversation turns with role, text, source metadata, message index, text hash, and best-effort locator data.
- Do not promise direct access to PDFs uploaded inside DeepSeek. Treat PDF content as out of scope unless later provided by the user through an explicit plugin flow.
- Generate formal reading trail map nodes from user original questions only. Use DeepSeek API for question-level dual classification and optional refined question labels, with input limited to the user question plus literature/session title; use AI answers only as local supporting context/evidence preview.
- Keep the formal map organized by five fixed exploration modules: 泛泛概览, 聚焦追问, 深度剖析, 批判评价, 拓展迁移. These branches remain visible even when empty.
- Store one content dimension on every question node: 概述, 方法, 实验, 结果, 讨论, or 应用. The left-side dimension controls spotlight highlighting and dimming; it does not hide nodes or reflow the five-module map.
- Keep category customization out of scope. Users may move nodes between fixed categories but cannot create custom categories in MVP.
- Display drawer content as a compact source-jump list. Display full-screen content as a five-module compact mind map with six-dimension spotlight controls; this is the primary MVP review surface.
- Do not implement automatic topic clustering in MVP. Similarity handling is limited to duplicate/similar node merge workflows.
- Preserve raw and refined question text in data. The map offers raw-question and refined-question display modes, and both modes jump to the same original user question.
- Generate refined text as an automatic suggestion. Per-node accept/regenerate/edit controls are deferred until after source-jump reliability is proven. Keep original source text read-only.
- Manual user edits remain a data-contract concern for future editing UI. Later model runs may fill missing fields or propose updates, but must not silently overwrite edited fields once editing is reintroduced.
- Use only three core node states: 分析中, 已完成, 需确认.
- Treat hidden/deleted, user-edited, starred, annotated, and error information as metadata retained for compatibility, not as required controls in the lean MVP map UI.
- Soft-delete/recover controls are deferred; the lean MVP focuses on capture, concise map generation, source binding, jump-back, session star, and Markdown export.
- Store source references on question nodes so jump-back can target the original user question in the DeepSeek provider page source.
- Promise user-question-level jump-back in MVP. Showing the immediately following answer context is best-effort but should be preferred when the page layout allows it.
- Support current-page import as the most reliable historical import path.
- Support DeepSeek share-link import as best-effort. If parsing fails, guide the user to open the link and use current-page import, or paste text manually.
- Support pasted text import as a fallback. Pasted text can generate a map but has weaker jump-back ability.
- Allow multiple DeepSeek sources to merge into one reading trail map.
- Automatically merge high-confidence duplicate nodes. Mark low-confidence related nodes as needing confirmation.
- Preserve source references, original questions, timestamps, annotations, and star state during merges.
- Use local-first storage for literature sessions, map nodes, source metadata, node-referenced message snapshots, annotations, stars, and soft-delete state.
- Save only messages referenced by generated nodes by default, not entire conversation transcripts.
- Keep storage primitives for data-clearing operations, but remove them from the primary lean MVP map UI until privacy/settings screens are intentionally designed.
- First implementation uses local rules for capture, node creation, map rendering, source jumps, and merge suggestions; DeepSeek API is reserved for question-level dual classification and refined question labels.
- Real model integration is limited to the question classifier/refiner. The default model path may later use a backend model service, while advanced settings allow user-provided DeepSeek API Key or compatible endpoint.
- During backend-model debug phase, backend may temporarily retain model request question text and literature/session title for debugging. Formal release must define retention, access, and deletion rules.
- Show privacy notice before first binding a DeepSeek conversation. It must explain page reading, local snapshots, and the future model-service transfer path once real model integration is enabled.
- Export Markdown grouped by the five exploration modules, with each question carrying its content dimension, raw/refined label, source link, and optional AI-answer evidence preview. Markdown must remain a strict hierarchy suitable for later OPML/export conversion.
- Defer PNG export and raw/refined export options until the compact map layout stabilizes.
- Treat OPML export as a stretch goal. XMind export remains out of scope for MVP.
- Preserve AI answer Markdown, especially headings, lists, and table text. MVP does not need advanced table visualization, but table-related content should be preserved as source-backed summary nodes.
- During current-page import or deep capture, attempt to load all currently loadable DeepSeek history only after explicit user action. During real-time listening, never force-scroll the user's active conversation.
- The first implementation should be organized around deep modules with stable interfaces: DeepSeek adapter, conversation normalizer, session binder, map generation orchestrator, mock/local-rule generator, map node store, future model service client boundary, import pipeline, export pipeline, and privacy/settings manager.

## Testing Decisions

- Tests should verify observable behavior and data contracts, not internal DOM traversal implementation details.
- The DeepSeek adapter should be tested with representative saved DOM/message fixtures so capture handles user messages, AI messages, streaming completion, and conversation switching.
- The conversation normalizer should be tested as a pure module: raw adapter output in, normalized turns out.
- The session binder should be tested for binding, reload persistence, tab change handling, and conversation ID change pause behavior.
- The map generation orchestrator should be tested with local-rule and API-shaped responses, verifying user-question-only formal nodes, dual classification fields, refined question labels, and AI-answer supporting evidence fields.
- The classifier/refiner contract should be tested with fixed examples for the six content dimensions, five exploration modules, and concise refined question text.
- The merge workflow should be tested for high-confidence auto-merge, low-confidence confirm-needed output, and preservation of user edits, stars, annotations, and source references.
- The local storage repository should be tested for create/update/delete/recover literature sessions, soft-deleted nodes, raw snapshot deletion, and map-structure preservation.
- The import pipeline should be tested for current-page import, explicit deep capture with progress/cancel behavior, successful link parse, failed link fallback, and pasted text import.
- The provided short, long-history, and Markdown/table DeepSeek sharing links should be used as manual QA samples for parsing, long-conversation handling, and formatting behavior.
- Explicit deep capture should be tested for long conversations where earlier content must be loaded before question capture, and normal listening should be tested to ensure it does not auto-scroll.
- Markdown-heavy AI answers should be tested with headings, lists, code-like blocks, and table text to verify source preservation.
- The lean export pipeline should be tested through generated Markdown text. PNG export tests move to the later visual-export phase.
- UI tests should cover first-use binding, privacy prompt, drawer opening, state display, six-dimension spotlight highlighting/dimming, five-module rendering, raw/refined question display, source-backed node rendering, and user-question jump-back. Node detail editing, per-node star, annotation, soft delete, and recovery tests move to the later node-management phase.
- Manual UI QA should check against the saved logged-in DeepSeek screenshot notes for mascot placement, drawer collision, composer avoidance, and message-level jump-back.
- Permission validation should verify the extension manifest only requests DeepSeek host permissions by default.
- Manual acceptance testing should run on a real DeepSeek conversation because the live site DOM and navigation behavior are a core dependency.

## Out of Scope

- ChatGPT support.
- Claude, Gemini, Kimi, Doubao, or arbitrary AI website support.
- Native desktop or mobile App support.
- Automatic extraction of PDF files uploaded inside DeepSeek.
- Full PDF parsing or OCR.
- Cloud sync across devices.
- Multi-user collaboration.
- XMind export.
- OPML export as a required MVP feature.
- PDF export.
- Word export.
- Notion or Obsidian direct publishing.
- Automatic topic-cluster view.
- Custom user-defined content categories.
- Original text editing.
- Rich-text annotation or arbitrary source highlighting inside DeepSeek.
- Guaranteed AI-answer paragraph-level jump-back.
- Guaranteed parsing of every DeepSeek sharing link.

## Further Notes

- The product should preserve the feeling of staying inside the DeepSeek conversation. The cat mascot and drawer should be present but low-pressure.
- The most important MVP proof is not visual polish alone; it is the chain from DeepSeek conversation capture to a single-paper reading trail map to node jump-back.
- The prototype image clarified the current structure: five exploration modules are the formal map branches, while the six literature content dimensions are left-side spotlight controls. Older cognitive-stage wording is legacy language for this direction.
- History is deliberately minimal in MVP. It should make recent and starred literature sessions findable, not become a full knowledge base.
- The debug-stage decision to save backend request raw text is acceptable for development, but must be revisited before any public or semi-public release.
- The implementation should make ChatGPT support possible later by isolating DeepSeek-specific parsing in an adapter, but no ChatGPT behavior should be included in MVP acceptance.
