# Tree MVP Context

## Domain

Tree MVP is a Chrome extension concept for turning DeepSeek literature-reading conversations into a single-paper reading trail map.

The product is not a general AI chat organizer. It focuses on graduate students and research beginners who use DeepSeek to understand one paper through multiple questions and answers.

## Glossary

### Literature Session

A work unit centered on one paper or literature topic.

A literature session has a title, optional note, starred state, one or more DeepSeek conversation sources, local map data, and source references. Users think in literature sessions, not isolated browser tabs.

### DeepSeek Source

A DeepSeek conversation, imported DeepSeek sharing link, or pasted conversation text that belongs to a literature session.

Multiple DeepSeek sources can be merged into one reading trail map.

### Reading Trail Map

The product's canonical artifact: a global map of how the user explored one paper across multiple questions, AI answers, and optionally multiple DeepSeek sources.

Use this term when describing the product's differentiator. "Mind map" is a visual view; "reading trail map" is the domain artifact.

### Content Dimension

One of the six fixed paper-reading categories:

- 概述
- 方法
- 实验
- 结果
- 讨论
- 应用

Content dimensions are the default first-level structure of the map.

### Question Intent / Cognitive Stage

A label describing why the user asked a question or what level of understanding it supports.

MVP labels:

- 看懂: what is it / basic understanding
- 理清: why and how it works / logic building
- 评判: whether it is convincing / critical judgment
- 会用: how to apply or adapt it

This is not the map's default first-level structure.

### Question Node

A primary map node created from a user question.

Question nodes are organized under content dimensions and can have AI answer key points as children.

### Answer Key Point

A child node extracted from an AI answer.

It captures the useful explanation, evidence, method detail, limitation, or application suggestion connected to a question node.

### Raw Text

The original source text from the DeepSeek conversation or import.

Raw text is preserved for trust and should remain read-only.

### Refined Text

A cleaner model- or rule-generated version of raw text.

Users may accept, regenerate, or edit refined text. User edits have priority over future automated updates.

### Mascot Entry

The cat pet UI shown on DeepSeek pages.

It is a low-pressure entry point and status indicator. It should feel friendly and companion-like, but should not use strong animation or interrupt the conversation.

## Product Boundaries

- MVP supports DeepSeek only.
- MVP is Chrome extension-based.
- MVP does not fetch PDF files uploaded inside DeepSeek.
- MVP is local-first.
- First implementation uses mock outputs and local rules before connecting real model services.
- ChatGPT and arbitrary website support are future work.
