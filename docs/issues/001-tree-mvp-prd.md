---
title: Build DeepSeek literature reading trail map Chrome extension MVP
labels:
  - ready-for-agent
status: ready
---

# Build DeepSeek literature reading trail map Chrome extension MVP

Implement the MVP described in [the PRD](../prd.md).

## Acceptance Summary

- User can create a literature session from a DeepSeek page.
- Plugin only requests DeepSeek host permissions by default.
- Provided cat mascot entry appears on DeepSeek pages and opens an in-page right-side drawer.
- Cat mascot avoids DeepSeek's composer, right-side floating controls, scrollbar, and scroll-to-bottom button.
- Plugin captures visible DeepSeek conversation messages for the bound session.
- User original questions become the only formal map nodes.
- DeepSeek API returns each question's content dimension, exploration module, and refined question text; API input is limited to the user question plus literature/session title.
- AI answers remain local evidence/jump context, not formal child nodes.
- Map is organized by five exploration modules: 泛泛概览、聚焦追问、深度剖析、批判评价、拓展迁移; the left six dimensions are spotlight controls.
- 同一文献下多个 DeepSeek sources can merge into one reading trail map.
- Local code handles capture, node creation, map rendering, jump-back, export, and merge logic; DeepSeek API is limited to question classification/refinement.
- Nodes support raw/refined display, star, annotation, edit refined title, and soft delete.
- Nodes can jump back to the source DeepSeek user question at message-level precision.
- Current-page import works.
- Current-page import/deep capture attempts to load currently loadable long-chat history only after explicit user action.
- DeepSeek share-link import fails gracefully into open-page or paste-text fallback.
- Markdown-heavy answers can be preserved as local source/evidence preview without becoming formal map nodes.
- Manual QA uses the saved short, long-history, and Markdown/table DeepSeek sample links under `docs/testing/`.
- Manual UI QA uses the logged-in DeepSeek UI reference under `docs/testing/`.
- History lists literature sessions with the minimal agreed fields.
- Markdown and PNG export are available.
- OPML is stretch, not required.
- Local data controls support clearing all data, one session, or raw snapshots only.

## Notes

Use the PRD as the source of truth. ChatGPT, arbitrary websites, model jobs beyond question classification/refinement, cloud sync, PDF extraction, XMind/PDF/Word export, required OPML export, and topic clustering are out of scope.
