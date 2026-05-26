---
Status: superseded by docs/deepseek-scroll-reference-plan.md and ADR-0003
---

# Scroll-based ChatGPT Reading Trail Map Plan

## Direction

Build the next Reading Trail Map implementation by adapting Scroll's ChatGPT navigation and full-capture strengths, while keeping this project's core domain: a single-paper reading trail map for literature understanding.

This is not a generic Scroll fork. Scroll supplies the provider-page navigation/capture layer; Reading Trail Map remains the product artifact.

## Product shape

- **Provider**: ChatGPT first.
- **Entry**: Keep Scroll's floating toggle/sidebar for the first version; use the cat as workbench branding or empty-state art later.
- **Sidebar responsibility**: Current conversation navigation, full conversation capture, and compact Literature Session binding/status.
- **Workbench responsibility**: Display the formal Reading Trail Map in the extension page/options page.
- **Formal map nodes**: Use user original questions only. AI answers support classification, evidence, and optional question refinement; they are not formal navigation nodes in the first ChatGPT version.
- **Dual classification**: Every user original question has one content dimension and one exploration module.
- **Left outline spotlight**: Keep the six content dimensions: 概述, 方法, 实验, 结果, 讨论, 应用. Clicking one highlights matching questions and dims the rest without hiding nodes or reflowing the five-module map.
- **Map branches**: Use five exploration modules: 泛泛概览, 聚焦追问, 深度剖析, 批判评价, 拓展迁移. Each question belongs to exactly one primary exploration module. The five modules are always visible, even when empty, so the map also shows inquiry gaps.
- **Conversation order**: Preserve provider conversation order only in the navigator/capture view, not as the formal map structure.

## Core flow

1. User opens a ChatGPT conversation.
2. Sidebar detects the ChatGPT provider and shows current turns in conversation order.
3. User chooses or creates a Literature Session.
   - If this path proves too heavy, first version may fallback to one ChatGPT chat -> one Literature Session.
4. User runs full conversation capture.
   - Capture is explicit because ChatGPT may hide or virtualize older turns.
5. Captured conversation is saved as an AI Conversation Source.
6. User triggers local-rule generation/update of the Reading Trail Map.
7. User opens the workbench/options page to inspect the formal map.
8. Node source jump tries to return to the ChatGPT provider page source when the target DOM is currently loaded.
9. If the target is not loaded, UI explains the limitation and leaves room for a future explicit full-locating flow.

## First deliverable scope

Must include:

- Scroll-based ChatGPT content app inside this repository.
- Current-turn sidebar navigation.
- Full conversation capture.
- Choose/create Literature Session, with one-chat-one-session fallback if needed.
- Local-rule Reading Trail Map generation from full capture.
- Workbench viewing with left six-dimension spotlight and right five-module question map.
- Raw-question/refined-question display modes that keep the same jump target.
- Basic ChatGPT page jump to the original user question for currently loaded DOM elements.

Must not include as first-version requirements:

- Model-enhanced generation.
- Complex automatic historical source locating.
- Broad provider support beyond ChatGPT.
- Heavy generic chat productivity features beyond what supports capture/navigation.

## Evidence policy

Provider Page Source is the preferred verification authority. Local captured evidence is still stored and used for indexing, previews, map generation, and recovery, but it is not the ideal user-facing verification endpoint when the provider page can be reached.

## Implementation strategy

- Add a new Scroll-based ChatGPT content app in this repository.
- Reuse existing Reading Trail Map domain, repository, source reference, and workbench code.
- Keep the existing DeepSeek content path until the ChatGPT path is proven.
- Use platform-neutral language in new code and docs: AI Conversation Source, Provider Adapter, Provider Page Source.
- Leave existing DeepSeek-specific code names alone until a deliberate cleanup pass.

## Related docs

- [Context Glossary](../CONTEXT.md)
- [ADR 0001: Add a Scroll-based ChatGPT content app inside this repository](../adr/0001-scroll-based-chatgpt-content-app.md)
- [ADR 0002: Prefer provider web pages as the verification source](../adr/0002-web-first-provider-page-source.md)
