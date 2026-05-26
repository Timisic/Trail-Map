# Tree MVP Context

## Domain

Reading Trail Map is a Chrome extension concept for turning DeepSeek literature-reading conversations into a single-paper reading trail map.

The product is not a general AI chat navigator. It focuses on graduate students and research beginners who use DeepSeek to understand one paper through multiple questions and answers.

## Glossary

### Literature Session

A work unit centered on one paper or literature topic.

A literature session has a title, optional note, starred state, one or more DeepSeek conversation sources, local map data, and source references. Users think in literature sessions, not isolated browser tabs.

### DeepSeek Source

A DeepSeek conversation, imported DeepSeek sharing link, or pasted conversation text that belongs to a literature session.

Multiple DeepSeek sources can be merged into one reading trail map.

### Provider Page Source

The original DeepSeek web conversation where a captured conversation came from.

Provider page source is the preferred evidence authority for user-facing verification; local captured evidence is a fallback and index for finding the web source again.

### Scroll-Inspired Question Capture

A DeepSeek page capture/navigation technique inspired by Scroll's provider-page DOM parsing.

This is limited to reliably collecting and navigating user original questions; Scroll itself is not the product foundation.


### Explicit Full Capture

A user-triggered import mode that may scroll or otherwise ask the DeepSeek page to load currently loadable historical turns.

Explicit full capture is allowed to move the provider page because the user intentionally requested a complete import. Normal real-time listening must not auto-scroll the user's active conversation.

### Reading Trail Map

The product's canonical artifact: a global map of how the user explored one paper across multiple user questions and optionally multiple DeepSeek sources.

Use this term when describing the product's differentiator. "Mind map" is a visual view; "reading trail map" is the domain artifact.

The formal reading trail map displays user original questions as the map nodes. DeepSeek API may classify each question into one content dimension and one exploration module, and may generate a refined question label. AI answers may support local evidence preview and source context, but they are not navigation nodes and should not be sent to the DeepSeek API in the current direction.

### Content Dimension

One of the six fixed paper-reading categories:

- 概述
- 方法
- 实验
- 结果
- 讨论
- 应用

Content dimensions are the left-side paper-outline spotlight controls.

Selecting a content dimension should highlight matching question nodes and dim non-matching nodes without hiding them or changing the map layout. The all-dimensions state shows every node at normal emphasis.

### Exploration Module

A label describing the inquiry pattern of a user original question inside the formal reading trail map.

Module labels:

- 泛泛概览
- 聚焦追问
- 深度剖析
- 批判评价
- 拓展迁移

Each user original question has both a content dimension and an exploration module. Content dimension drives left-side outline spotlighting; exploration module drives the colored branches in the formal map.

Each user original question belongs to exactly one primary exploration module in the first version. If a question seems to span multiple modules, choose the dominant inquiry pattern rather than duplicating the node.

The five exploration modules are the fixed skeleton of the formal reading trail map. Empty modules should still be visible as empty or low-emphasis branches so the map also reveals gaps in the user's inquiry pattern.

_Avoid_: Cognitive Stage when describing the formal five-branch map; the older 看懂/理清/评判/会用 labels are legacy implementation language.

### Question Node

A formal map node created from a user original question.

Question nodes are classified by both content dimension and exploration module, and they jump to the original user question in the provider page source.

The jump anchor is the user original question, but the scroll position should ideally show the question plus the immediately following AI answer context. If only one can be guaranteed, prioritize making the user question visible and highlighted.

### Answer Context

Supporting local context from the AI answer that immediately follows a user question.

It can support evidence preview and source checking, but it is not a formal map navigation node and is not part of the DeepSeek API classification/refinement request.

### Raw Text

The original source text from a DeepSeek source.

Raw text is preserved for trust and should remain read-only.

Raw text is supporting evidence, not the final authority when a provider page source is available.

### Refined Text

A cleaner model- or rule-generated version of a user original question.

Users may accept, regenerate, or edit refined text. User edits have priority over future automated updates.

For question nodes, refined text is an optional concise display label for the same user original question; switching between raw and refined display must not change the jump target. In the current direction, this is one of two allowed DeepSeek API jobs, alongside dual classification.

### Mascot Entry

The cat pet UI shown on DeepSeek pages.

It is a low-pressure entry point and status indicator. It should feel friendly and companion-like, but should not use strong animation or interrupt the conversation.

## Product Boundaries

- MVP supports DeepSeek only.
- Scroll is a reference implementation for provider-page DOM parsing, current-turn navigation, and explicit full-capture patterns; it is not the implementation base for the next experiment.
- The next experiment should borrow only the parts needed to reliably capture and navigate user original questions on DeepSeek.
- Normal listening must not auto-scroll the active DeepSeek page. Full-history loading is allowed only in an explicit user-triggered full/deep capture flow with visible progress and a cancel path.
- Formal map nodes are user original questions only. AI answers support local evidence preview/context but are not formal map nodes for the first version.
- Each user original question has two classifications: one content dimension for the left outline spotlight and one exploration module for the five-branch map.
- The left six-dimension outline is a spotlight control, not a filter: selecting a dimension highlights matching questions and dims the rest without hiding nodes or reflowing the five-module map.
- The five exploration modules are always visible in the formal map, even when a module has no questions.
- The Reading Trail Map should offer raw-question and refined-question display modes, but both modes jump to the same user original question.
- The preferred verification experience is web-first: users should return to the original DeepSeek provider page source when possible. Local evidence supports preview, indexing, and recovery, but should not replace web-page verification as the ideal experience.
- Question-node jump targets the original user question. The viewport should ideally include the following AI answer context, but user-question visibility/highlight has priority.
- MVP is Chrome extension-based.
- MVP does not fetch PDF files uploaded inside DeepSeek.
- MVP is local-first.
- DeepSeek API usage is limited to question-level dual classification and question refinement: input should be the user original question plus the literature/session title only; output should be one content dimension, one exploration module, and a concise refined question label. It must not generate the map, extract answer key points, merge nodes, process full AI answers, or receive whole conversations.
- ChatGPT, Kimi, Claude, and arbitrary website support are future provider work.

## Flagged ambiguities

- "Source evidence" could mean local captured text or the provider web page. Resolved: provider page source is the preferred verification authority; local captured evidence is supporting evidence and fallback.
- "Question Intent / Cognitive Stage" previously meant 看懂/理清/评判/会用. Resolved for the current direction: the formal map uses five exploration modules instead, while content dimensions remain the six paper-outline categories.
- "Node" could mean user question or AI answer context. Resolved for the formal map: formal navigation nodes are user original questions only; AI answer context is supporting evidence, not map navigation data and not DeepSeek API input.
- "Based on Scroll" previously implied a Scroll-based ChatGPT rewrite. Resolved: DeepSeek remains the only experimental platform; Scroll is only a reference for user-question capture/navigation patterns.
- "No manual scrolling" does not mean background auto-scroll during normal use. Resolved: complete-history loading belongs to explicit full capture, not passive listening.
- "DeepSeek API input" is intentionally narrow. Resolved: send only user original question plus literature/session title; do not send AI answers, full turns, or whole conversations.
