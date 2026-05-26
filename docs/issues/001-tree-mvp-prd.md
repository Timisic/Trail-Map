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
- User questions become primary map nodes.
- AI answers are extracted into key child nodes under related questions.
- Map is organized by 概述、方法、实验、结果、讨论、应用.
- 同一文献下多个 DeepSeek sources can merge into one reading trail map.
- First implementation uses mock outputs and local rules rather than real model calls.
- Nodes support raw/refined display, star, annotation, edit refined title, and soft delete.
- Nodes can jump back to the source DeepSeek message at message-level precision.
- Current-page import works.
- Current-page import attempts to load currently loadable long-chat history.
- DeepSeek share-link import fails gracefully into open-page or paste-text fallback.
- Markdown-heavy answers preserve headings, lists, and table text as source-backed content.
- Manual QA uses the saved short, long-history, and Markdown/table DeepSeek sample links under `docs/testing/`.
- Manual UI QA uses the logged-in DeepSeek UI reference under `docs/testing/`.
- History lists literature sessions with the minimal agreed fields.
- Markdown and PNG export are available.
- OPML is stretch, not required.
- Local data controls support clearing all data, one session, or raw snapshots only.

## Notes

Use the PRD as the source of truth. ChatGPT, arbitrary websites, real model integration in phase one, cloud sync, PDF extraction, XMind/PDF/Word export, required OPML export, and topic clustering are out of scope.
