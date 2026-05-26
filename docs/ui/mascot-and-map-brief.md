# Mascot And Map Brief

日期：2026-05-25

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

The provided prototype shows a central paper title with branches and a left category rail.

Important correction:

- The left rail categories are 概述、方法、实验、结果、讨论、应用.
- These six content dimensions should be the default first-level map branches.
- Cognitive stages such as 看懂、理清、评判、会用 should appear as labels, colors, filters, or a later alternate view.

Drawer view:

- Default to structured tree for scanning and editing.
- Keep the six dimensions visible.
- Show question nodes first, then answer key points beneath them.
- Recommended MVP width: 360-460px.
- When the drawer opens, the mascot can attach to the drawer edge as a compact status/close affordance.

Full-screen view:

- Use a mindmap layout.
- Keep the same six-dimension hierarchy.
- Export PNG from this view.
