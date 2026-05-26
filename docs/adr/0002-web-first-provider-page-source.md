---
Status: superseded by ADR-0003
---

# Prefer provider web pages as the verification source

Reading Trail Map will treat the original provider web conversation as the preferred evidence authority when it is available. Local captured text remains necessary for indexing, map generation, previews, and recovery, but user-facing verification should first try to return to the provider page source because the target experience is a strong web-side reading flow rather than an offline evidence database.

## Considered Options

- Make local captured evidence the authority — rejected because it makes source verification faster but weakens the desired web-page reading experience.
- Treat local evidence and provider pages as equal authorities — rejected because it leaves source-jump and evidence UI priorities ambiguous.
- Prefer provider page source with local evidence as fallback/index — accepted because it preserves the web-first experience while acknowledging provider pages virtualize historical turns.

## Consequences

Formal map generation requires captured conversation evidence first, but first-version page jump only guarantees currently loaded provider DOM elements. ADR-0003 narrows the current provider to DeepSeek; if a source is not loaded, the UI should explain that limitation and leave room for a later explicit full-locating flow rather than silently scrolling the whole conversation.
