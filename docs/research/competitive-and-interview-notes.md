# Competitive And Interview Notes

日期：2026-05-25

## Sources

- AI Chat Navigator: https://aichatnavigator.com/#features
- Local interview report: `/Users/hong/Downloads/竞品访谈报告.docx`

## Competitive Baseline: AI Chat Navigator

AI Chat Navigator positions itself around three workflow steps:

- Find: interactive conversation navigation and prompt-response jump.
- Understand: linear view and mindmap view for visualizing conversation structure.
- Reuse: export individual responses or entire conversations into reusable formats.

It also highlights minimalist UI, multi-platform support, local-first privacy, and low performance overhead.

## Interview Pain Points

The interview report identifies three high-confidence user pain points in AI-assisted literature reading:

- Historical retrieval is manual and slow. Users often remember that an answer exists but cannot find it without scrolling.
- Long conversations lose coherence. AI answers drift, forget earlier context, or require users to restate key background.
- The user's thinking path is not preserved. Linear chat hides the progression from basic understanding to deeper critique and application.

## Competitive Gaps To Exploit

AI Chat Navigator solves some navigation and export problems, but the interviews suggest several gaps:

- Single-turn mindmaps are not enough for literature reading. Users want one map for the whole reading task.
- Users want cross-message and cross-session structure, not only a list of prompts.
- Raw prompt display and refined summary both matter. Users disagree on which one should be default, so the product should preserve both.
- Markdown, heading hierarchy, lists, and table handling affect trust. Formatting errors make users doubt whether the tool truly understands the conversation.
- Export should support downstream knowledge work. Markdown is acceptable for MVP if it remains a strict, editable hierarchy.

## Product Implications

- The core differentiator should be a single-paper reading trail map, not generic chat navigation.
- Multiple DeepSeek sources under one literature session should be treated as a first-class MVP capability.
- The raw/refined text model should preserve source fidelity while allowing local cleanup.
- The MVP should explicitly attempt to load all currently available DeepSeek history during current-page import.
- Table-heavy or Markdown-heavy AI answers should be preserved as source-backed nodes, even if table visualization is deferred.
- OPML export should be a stretch goal because it supports editable outliner and mindmap workflows without committing to XMind internals.

