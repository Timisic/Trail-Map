# Page entrypoints

This directory contains the Vite HTML shells for browser-facing static pages.

Current experiment path:

- `experiment.html` mounts `src/experiment/main.tsx` and is the participant/admin experiment shell.
- `mock-deepseek.html` mounts `src/mockDeepseek/main.tsx` for standalone mock conversation/map preview.

Historical or support paths:

- `options.html` is the retained Chrome-extension options page shell.
- `demo.html` and `index.html` are older local demo shells.

The experiment server keeps `/experiment.html` as a friendly legacy URL, but the source entrypoint belongs here so the repository root stays readable.
