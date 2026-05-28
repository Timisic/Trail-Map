# Reading Trail Map handoff

## Purpose for next session
Continue the Reading Trail Map mock / prototype work from the current validated state. The user is iterating toward a clean web demo that reproduces a DeepSeek-like reading conversation and provides instant, accurate jumps from original user questions and map nodes back to the source question.

## Workspace and branch
- Active worktree: `/Users/hong/Downloads/UCAS/人机交互/tree-mvp-mock`
- Active branch: `mock/deepseek-static`
- Worktree status at handoff: clean
- Original related repo/worktree: `/Users/hong/Downloads/UCAS/人机交互/tree-mvp`

## Current deployed demo
- Production URL: https://reading-trail-map.vercel.app/mock-deepseek.html
- Vercel project: `reading-trail-map`
- Latest production deploy was verified in Chrome after the connector-line fix.

## Product direction currently agreed
- The web mock is intentionally preferred over fighting DeepSeek's live page limitations for now.
- It should look like a DeepSeek conversation page, but with all source turns present in the DOM so jumps are instant and deterministic.
- The cat / Reading Trail Map entry should match the real plugin-style entry and open the Reading Trail panel.
- The panel lists only original user questions, in chronological order, no AI answer contamination.
- The full map has five right-side modules:
  - 泛泛概览
  - 聚焦追问
  - 深度剖析
  - 批判评价
  - 拓展迁移
- The left-side dimension filter has six categories:
  - 概述
  - 方法
  - 实验
  - 结果
  - 讨论
  - 应用
- Clicking a left-side dimension should highlight matching nodes and fade the rest, not remove the rest.
- Clicking any question in the panel or map should jump back to the matching original user question in the DeepSeek-like conversation.
- There is a display-label concept: raw original question vs shorter readable label for long questions.

## Latest completed work
Latest commit:
- `33cb1d3 Tame map connectors so focus mode reads as structure`

Recent commits on this branch:
- `114b101 Make the mock deploy cleanly at its root URL`
- `3f7f160 Keep map labels readable without losing raw-question jumps`
- `cdbc078 Make the mock map prove the intended Reading Trail loop`
- `50cc84c Make trail map behave like a focus lens`
- `33b8e5b Prototype deterministic Reading Trail mock`

Latest UI issue fixed:
- User pointed out that map connector lines were visually messy and overpowering the nodes.
- Fix made connector lines background scaffolding:
  - shorter module-specific branch paths in `src/mockDeepseek/main.tsx`
  - lower stroke opacity and width in `src/mockDeepseek/styles.css`
  - focus-aware active vs soft line styling
  - bottom module raised to reduce vertical tension

Files changed in latest commit:
- `src/mockDeepseek/main.tsx`
- `src/mockDeepseek/styles.css`

## Verification evidence from latest cycle
Commands passed:
- `npm test -- src/mockDeepseek/jumpController.test.ts src/mockDeepseek/classification.test.ts src/mockDeepseek/displayLabels.test.ts`
  - 3 test files passed
  - 8 tests passed
- `npm run typecheck`
- `npm run build:app`
- `git diff --check`

Manual/browser verification:
- Chrome local verification on `http://127.0.0.1:4173/mock-deepseek.html`
- Chrome production verification on `https://reading-trail-map.vercel.app/mock-deepseek.html`
- Checked opening the map and clicking `概述`; non-focused modules fade and the connector lines no longer dominate.

Deployment evidence:
- `npx vercel deploy ./dist --prod --project reading-trail-map --yes`
- Production alias assigned: `https://reading-trail-map.vercel.app`
- HTTP check returned 200 for production.

## Relevant implementation pointers
- Mock page entry: `mock-deepseek.html`
- Main mock React app: `src/mockDeepseek/main.tsx`
- Mock styles: `src/mockDeepseek/styles.css`
- Mock data / classification related files are under `src/mockDeepseek/`
- Existing tests to keep using:
  - `src/mockDeepseek/jumpController.test.ts`
  - `src/mockDeepseek/classification.test.ts`
  - `src/mockDeepseek/displayLabels.test.ts`

## Known risks and likely next improvements
- The current demo is static mock data. If the user adds more papers or conversations, data modeling and import flow will need design.
- Map layout is visually improved for current question count and desktop width, but may need responsive refinements for smaller screens or more nodes.
- The user has been sensitive to visual clutter. Any further map change should be verified in Chrome with screenshots before reporting completion.
- Do not reintroduce visible AI answers into the Reading Trail panel or map nodes. Only original user questions should appear there.
- Do not expose any API key or build secrets. Earlier project history mentioned API-key leakage risk in extension bundles, so keep mock/deployment free of secrets.

## Suggested skills for next session
- `design`: use for UI/map polish, especially if the user says the mock looks ugly, cluttered, or unlike the reference image.
- `hunt`: use if jumps, panel sync, classification, or deployed behavior regresses.
- `tdd`: use if implementing new jump behavior, classification behavior, or data-model changes.
- `chrome`: use for real browser verification of local and Vercel pages.
- `check`: use before final commit/publish if reviewing readiness or deployment state.
- `handoff`: use again when compacting the next state.

## Suggested next-session opening checklist
1. Start in `/Users/hong/Downloads/UCAS/人机交互/tree-mvp-mock`.
2. Run `git status --short` and confirm clean state unless the user has added work.
3. Open production URL if the task is visual or deployment-related.
4. If editing UI, run the test/typecheck/build gates and verify in Chrome before deploying.
5. If deploying, use `npx vercel deploy ./dist --prod --project reading-trail-map --yes`, then verify `https://reading-trail-map.vercel.app/mock-deepseek.html`.
