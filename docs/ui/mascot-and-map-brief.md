# Mascot And Map Brief

日期：2026-05-25
更新：2026-05-26

## Mascot

The default mascot is the provided seated calico cat image.

Role:

- Friendly entry point on DeepSeek pages.
- Low-pressure status indicator.
- Companion-like presence for literature reading.

Behavior:

- Click opens or closes the right-side drawer.
- Dragging is supported.
- Temporary hiding is supported.
- The position is remembered per site.
- It shows state quietly rather than through strong animation.
- Default placement must avoid DeepSeek's bottom composer, right-side floating buttons, scrollbar, and scroll-to-bottom control.

Tone:

- Friendly.
- Calm.
- Low-interruption.
- Study companion, not game character.

States:

- 未绑定
- 监听中
- 分析中
- 暂停/待确认
- 错误

Dog remains a future optional skin. The MVP default is the provided cat.

## Map UI Direction

The provided prototype shows a central paper title, five colored exploration-module branches, and a left paper-outline rail.

Current decision:

- Formal map nodes are user original questions only.
- The five right-side branches are fixed exploration modules: 泛泛概览、聚焦追问、深度剖析、批判评价、拓展迁移.
- The left rail categories are content dimensions: 概述、方法、实验、结果、讨论、应用.
- Each question node has both labels: one exploration module and one content dimension.
- Clicking a left rail category spotlights matching question nodes and dims the rest; it must not hide nodes or reflow the five-module map.
- DeepSeek API may classify user questions into the left six dimensions and right five modules, and may generate refined question labels. AI answers support local evidence preview and source context; they are not formal map nodes and are not sent to DeepSeek API for structure generation.

Drawer view:

- Default to a structured source-jump list for scanning.
- Keep the six content dimensions available as spotlight controls.
- Show user question nodes, with optional compact answer evidence preview only when useful.
- Recommended MVP width: 360-460px.
- When the drawer opens, the mascot can attach to the drawer edge as a compact status/close affordance.

Full-screen view:

- Use a mindmap layout.
- Keep the five exploration modules as the visible branches, even when empty.
- Keep the six content dimensions as spotlight controls rather than branches.
- Support raw-question and refined-question display modes; both modes jump to the same original user question.
- Export PNG from this view.
