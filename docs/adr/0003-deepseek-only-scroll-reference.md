# Keep DeepSeek as the experiment platform and use Scroll only as a reference

The next Reading Trail Map iteration will keep DeepSeek as the only experimental platform and use Scroll only as a reference for provider-page DOM parsing, current-turn navigation, and explicit capture patterns. This supersedes the earlier idea of adding a Scroll-based ChatGPT content app, because the immediate goal is to validate the formal user-question map and web-first source jump experience without also changing platforms.

## Considered Options

- Build a Scroll-based ChatGPT content app — rejected for now because it adds a platform migration before the formal map semantics are stable.
- Continue DeepSeek and ignore Scroll — rejected because Scroll contains useful patterns for robust user-question capture/navigation.
- Continue DeepSeek while borrowing Scroll's capture/navigation ideas — accepted because it isolates the experiment to the product's core map behavior.
