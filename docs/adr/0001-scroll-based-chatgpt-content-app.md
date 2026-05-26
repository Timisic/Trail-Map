---
Status: superseded by ADR-0003
---

# Add a Scroll-based ChatGPT content app inside this repository

We will adapt Scroll's ChatGPT navigator and full-capture strengths by adding a new Scroll-based ChatGPT content app inside this repository, while reusing the existing Reading Trail Map domain model, repository, source-reference, and workbench code. We are not forking Scroll as a separate product, and we are not directly replacing the existing DeepSeek content path yet, because the product's core artifact remains the Reading Trail Map and the existing DeepSeek implementation should remain available until the ChatGPT path is proven.

## Considered Options

- Fork Scroll and migrate Reading Trail Map into it — rejected because it would split product history and risk losing the existing domain/test/storage work.
- Rewrite the existing DeepSeek content script in place — rejected because it would mix old DeepSeek behavior with new ChatGPT/Scroll behavior and raise regression risk.
- Add a new Scroll-based ChatGPT content app in this repo — accepted because it preserves the existing core while giving the ChatGPT path a clean implementation boundary.
