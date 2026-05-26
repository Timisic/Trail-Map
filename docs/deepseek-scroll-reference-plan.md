# DeepSeek Reading Trail Map with Scroll-Inspired Question Capture

## Direction

Keep DeepSeek as the only experimental platform for the next Reading Trail Map iteration. Use Scroll only as a reference for how a content script can parse provider-page DOM, maintain a current-turn navigator, and run explicit full-capture flows when a provider virtualizes old messages.

This replaces the earlier idea of adding a Scroll-based ChatGPT content app.

## Product shape

- **Platform**: DeepSeek only for the experiment.
- **Reference**: Scroll's ChatGPT code is a reference for robust user-question capture/navigation patterns, not the implementation base.
- **Formal map nodes**: User original questions only.
- **AI answers**: Used only as local evidence preview and source context; not formal navigation nodes and not DeepSeek API input.
- **Dual classification**: Every user original question has one content dimension and one exploration module.
- **Left outline spotlight**: 概述, 方法, 实验, 结果, 讨论, 应用. Clicking one highlights matching question nodes and dims the rest without hiding or reflowing the five-module map.
- **Map branches**: 泛泛概览, 聚焦追问, 深度剖析, 批判评价, 拓展迁移. The five modules are always visible, even when empty.
- **Display modes**: Raw-question and refined-question display modes share the same source jump target. DeepSeek API is allowed to return the refined-question label and the two classifications for each user question.

## Source jump policy

Question-node jump targets the original user question in the DeepSeek provider page source. The viewport should ideally include the immediately following AI answer context, but if only one can be guaranteed, prioritize making the user question visible and highlighted.

## First deliverable scope

Must include:

- More robust DeepSeek user-question capture inspired by Scroll's provider adapters.
- Explicit full/deep capture for currently loadable DeepSeek history, with progress and cancel affordance. Normal listening must not auto-scroll.
- Formal map rendering as five fixed exploration modules.
- Left six-dimension spotlight behavior, not filtering.
- User-question-only source jumps.
- Raw/refined question display mode, with DeepSeek API limited to user-question dual classification and refined question text.

Must not include as first-version requirements:

- ChatGPT provider support.
- A Scroll-based content app migration.
- AI-answer navigation nodes.
- Complex automatic historical locating beyond explicit/deep capture flows already proven necessary.

## Superseded planning note

The earlier Scroll-based ChatGPT plan is no longer the active implementation direction. Keep it only as historical context if needed; the current direction is DeepSeek-only with Scroll-inspired question capture.


## API boundary

DeepSeek API has exactly two jobs in this direction: classify each user original question into one content dimension and one exploration module, and convert the user original question into a concise refined-question label. Its input is limited to the user original question plus the literature/session title. It must not receive full AI answers, full turns, or whole conversations, and it must not generate map structure, extract answer key points, or merge nodes.
