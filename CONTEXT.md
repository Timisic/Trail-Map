# Tree MVP Context

## Domain

Reading Trail Map is a Chrome extension concept for turning DeepSeek literature-reading conversations into a single-paper reading trail map.

The product is not a general AI chat navigator. It focuses on graduate students and research beginners who use DeepSeek to understand one paper through multiple questions and answers.

## Glossary

### Experiment Instruction

The opening participant-facing explanation of the study flow, duration, compensation, and required steps.

The instruction should state that the experiment takes about 20–25 minutes, includes a ten-minute familiarization phase, four conversation-related questions whose answers can all be found in the conversation, and post-task questionnaires, and pays 20 RMB after data completeness and validity are reviewed.

### Completion Page

The final participant-facing page after all required task answers and questionnaires are submitted.

The completion page should thank the participant, show their participant ID and completion time, remind them not to submit again, and state that compensation is paid after data completeness and validity are reviewed. It should not reveal condition assignment, quality flags, or final validity status.

### Production Deployment

The cloud-server deployment shape for the static experiment platform.

Production deployment serves the Vite static pages and Node experiment backend through one public domain, currently `trail.timisic.cc`, with Nginx as the public reverse proxy and systemd keeping the Node process alive. The Node process should bind to `127.0.0.1` in production so participants and administrators access the platform only through the domain.

Production deployment must keep participant data under a persistent server data directory such as `/var/lib/tree-mvp-experiment`, separate from release artifacts under `/opt/tree-mvp-experiment`. Administrator passcodes belong in a root-owned environment file, not in source control.

### Admin Access

A minimal protected experimenter surface for monitoring and exporting experiment data.

Participant entry should not require login, but admin pages and export endpoints should require a simple shared administrator passcode. Admin access should support participant status review, quality-flag review, analysis CSV export, raw JSON export, and compensation-check export without implementing a full account system.

### Experiment Platform

A lightweight multi-participant web platform for running the mock reading-trail-map experiment with no more than about forty participants.

The platform should support browser-based participant access, shared odd/even block randomization, centralized progress/data storage, resume behavior, and CSV/JSON export, but should avoid heavyweight account systems, databases, or infrastructure meant for large-scale deployment.

The current experiment is a static web-page experiment, not a real Chrome extension experiment. The plugin condition is simulated inside the mock DeepSeek page by showing the map entry and map UI. The minimal technical shape is the existing Vite/React static pages plus a lightweight Node service and JSON-file storage. The service should avoid concurrent JSON write corruption by serializing writes or storing one file per participant.

### Static Page Entrypoint

A Vite HTML shell used to mount one browser-facing slice of the static experiment platform.

Static page entrypoints live under `pages/` rather than the repository root. The experiment server may provide legacy aliases such as `/experiment.html` for participant convenience, but source files should remain grouped so the experiment architecture is visible at a glance.

### Participant Profile

The registration information collected before assignment and experiment flow begin.

The profile includes participant ID, nickname, gender, age, and major. “Nickname” should be used instead of “real name” or “name” because the platform does not require legal identity for analysis. Nickname can support compensation/contact checks, while the default analysis CSV should be de-identified and use participant ID instead.

Nickname, gender, age, and major are required registration fields. Gender options are 男 and 女. Age is a required numeric field with a reasonable participant-age range.

### Experiment Resume

The recovery behavior when a registered participant refreshes, closes, or reopens the experiment before completion.

The platform may resume the same participant ID at the latest safe page and preserve completed answers and scale responses. If an active timed retrieval trial is interrupted, the participant should restart from that trial's question page and the data should receive an interruption or refresh/back-navigation quality flag.

### Data Quality Review

The post-completion check used before compensation is approved.

The platform should mark objective completion and anomaly evidence, but final validity is reviewed by the experimenter rather than automatically rejected by the frontend. Data validity status should support pending_review, valid, and invalid.

Conservative quality flags are incompleteFlow, missingAnswer, missingScaleItem, veryShortRetrieval for any retrieval reaction time under three seconds, veryLongRetrieval for any retrieval reaction time over ten minutes, duplicateParticipantProfile, pageRefreshOrBackNavigation, and interruptedTrial. These flags are review evidence, not automatic rejection rules.

### Experiment Data Export

The analysis handoff produced after participants complete the experiment.

The platform should support a flat de-identified CSV export for spreadsheet/statistical analysis, a structured JSON export as the raw audit backup, and a separate compensation-check export when needed. The analysis CSV should contain one row per participant with participant ID, demographics except nickname, condition, per-question answers and retrieval reaction times, lightweight plugin use fields, retrospective experience raw item scores, SUS raw item scores when applicable, and registration/completion timestamps. The compensation-check export may contain participant ID, nickname, completion time, and data-validity status.

### Participant ID

A participant identifier generated by the experiment platform at registration to determine the experiment condition without asking participants to choose a group.

Participant IDs use a non-continuous prefixed three-digit style such as P137 or P248. The platform reads the numeric parity to assign condition, but participants should not be shown the parity rule.

Participant IDs must not be obvious simple sequences such as 01/02, because visible sequencing can expose grouping logic or invite participant comparison.

### Plugin Use Log

A lightweight per-trial record of whether and how plugin-condition participants used the reading trail map during retrieval.

Plugin use logs should capture map open count, first map-open time, first map-open latency, map node click count, map dimension click count, and whether the map was used in the trial. They should not capture fine-grained mouse movement, hover traces, or excessive scroll telemetry.

### Plugin Introduction

A minimal instruction page shown only to plugin-condition participants before they enter the familiarization phase.

The plugin introduction should include one plugin screenshot and the text “可以通过点击‘打开导图’，查看问题的思维导图。” It should not teach search strategies, explain the map taxonomy, or coach participants on how to answer the later questions.

For plugin-condition participants, each task trial should start with the map closed and any prior map UI state reset. Participants must actively open the map during each retrieval phase if they want to use it.

### Experiment Condition

One of two participant experiences determined by participant ID parity: odd participant IDs receive the no-plugin condition, and even participant IDs receive the plugin condition.

The platform should generate participant IDs with block randomization during registration, rather than relying on participants or experimenters to choose a condition. Each two-participant block contains one odd-ID assignment and one even-ID assignment in randomized order, keeping the two conditions balanced without exposing a strict alternation pattern.

No-plugin participants answer only the retrospective experience scale after the task; plugin participants first see a plugin introduction and later answer both the retrospective experience scale and the SUS scale.

### Conversation Retrieval Page

The shared mock conversation page used by both experiment conditions during familiarization and task trials.

Both conditions should see the same conversation content, scrolling behavior, layout, and task-trial “作答问题” control. The only condition difference on this page is whether the participant can see and use the “打开导图” entry for the reading trail map.

Each task trial starts with the conversation scrolled to the top, regardless of where the participant ended the familiarization phase or previous trial.

During task-trial retrieval, the “作答问题” control should stay fixed at the bottom right and remain visible so retrieval reaction time is not contaminated by searching for the answer button. It is hidden during the ten-minute familiarization phase.

### Experiment Task Questions

The four fixed conversation-related questions participants answer after the familiarization phase.

Q1 asks for a one-sentence summary of the behavioral mechanism of the two-person threshold public goods game experiment for a PPT. Q2 asks for a one-sentence explanation of the public goods game return rule for a group meeting. Q3 asks for a one-sentence explanation of the meaning of “complete cooperation” in Figure 2. Q4 asks the participant to find the implication related to “基尼系数下降” when considering transfer to other fields.

Each question instructs participants to copy the answer from the conversation page, click “作答问题”, and paste it into the answer box after entering the answer page. The platform records the final pasted or typed answer text, but does not verify or log clipboard/copy behavior.

Participant-facing button and instruction wording should use “作答问题” consistently; avoid older alternatives such as 开始作答, 回答问题, or 开始回答.

### Task Trial

One question-answering unit after the familiarization phase.

The four task trials appear in a fixed Q1 → Q2 → Q3 → Q4 order for every participant.

Each task trial has three ordered pages: a question page, a conversation retrieval page, and an answer page. The participant reads the original question first, jumps to the conversation to locate and copy the answer, then starts answering only after choosing to leave the conversation page. The answer page must show the original question together with the answer input so the participant knows which copied answer to paste.

After the participant enters the answer page, they cannot return to the conversation page for that trial. The platform should not provide a return button or confirmation dialog, because returning would invalidate the retrieval reaction time boundary.

### Retrospective Experience Scale

A six-item post-task questionnaire completed by all participants to capture perceived ease of tracing back to prior conversation content.

The participant-facing title should be 回溯体验量表. The research construct is retrospective ease, not raw difficulty, because all six items are positively worded.

Items use a five-point agreement scale from 1 非常不同意 to 5 非常同意, and the platform records raw item scores without computing a derived or reverse-scored difficulty score.

### System Usability Scale

A ten-item post-task questionnaire completed only by plugin-condition participants to capture perceived usability of the map plugin.

Items preserve the standard positive/negative mixed wording and use a five-point agreement scale from 1 非常不同意 to 5 非常同意. The platform records raw item scores without computing or reverse-scoring a SUS total.

### Task Answer

The participant's open-text response to a task question.

Task answers are recorded as text for later human coding or external analysis. The experiment platform does not automatically score answer quality.

### Retrieval Reaction Time

The per-question search time measured during a task trial.

Retrieval reaction time starts when the participant clicks the question-page button to jump to the conversation page, and ends when the participant clicks the conversation-page “作答问题” button. It excludes question reading time, answer writing time, and questionnaire time.

### Familiarization Phase

The initial timed phase in which participants browse the AI literature-reading conversation before any task questions appear.

The familiarization phase lasts the full ten minutes after the participant enters the conversation page from the timing prompt. Participants cannot proceed early; the platform automatically advances to the question sequence when the ten-minute limit ends.

### Literature Session

A work unit centered on one paper or literature topic.

A literature session has a title, optional note, starred state, one or more DeepSeek conversation sources, local map data, and source references. Users think in literature sessions, not isolated browser tabs.

### DeepSeek Source

A DeepSeek conversation, imported DeepSeek sharing link, or pasted conversation text that belongs to a literature session.

Multiple DeepSeek sources can be merged into one reading trail map.

### Provider Page Source

The original DeepSeek web conversation where a captured conversation came from.

Provider page source is the preferred evidence authority for user-facing verification; local captured evidence is a fallback and index for finding the web source again.

### Scroll-Inspired Question Capture

A DeepSeek page capture/navigation technique inspired by Scroll's provider-page DOM parsing.

This is limited to reliably collecting and navigating user original questions; Scroll itself is not the product foundation.

### Explicit Full Capture

A user-triggered import mode that may scroll or otherwise ask the DeepSeek page to load currently loadable historical turns.

Explicit full capture is allowed to move the provider page because the user intentionally requested a complete import. Normal real-time listening must not auto-scroll the user's active conversation.

### Reading Trail Map

The product's canonical artifact: a global map of how the user explored one paper across multiple user questions and optionally multiple DeepSeek sources.

Use this term when describing the product's differentiator. "Mind map" is a visual view; "reading trail map" is the domain artifact.

The formal reading trail map displays user original questions as the map nodes. In the current experiment, DeepSeek API may classify each question into one reading structure dimension and one inquiry mode, and may generate a refined question label. AI answers may support local evidence preview and source context, but they are not navigation nodes and should not be sent to the DeepSeek API in the current direction.

### Reading Structure Dimension

One of the four fixed paper-reading structure categories used by the current experiment:

- 概述与引言
- 方法与实验
- 数据与结果
- 讨论与迁移

Reading structure dimensions are the left-side paper-outline controls.

Selecting a reading structure dimension should highlight matching question nodes and dim non-matching nodes without hiding them or changing the map layout. The all-dimensions state shows every node at normal emphasis.

_Avoid_: Content Dimension when it implies the older six-category model 概述/方法/实验/结果/讨论/应用.

### Inquiry Mode

A label describing the inquiry pattern of a user original question inside the formal reading trail map.

Inquiry mode labels for the current experiment:

- 宽泛概览
- 聚焦追问
- 剖析批判
- 拓展迁移

Each user original question has both one reading structure dimension and one inquiry mode. Reading structure dimension drives left-side outline spotlighting; inquiry mode drives the colored branches in the formal map.

Each user original question belongs to exactly one primary inquiry mode in the first version. If a question seems to span multiple modes, choose the dominant inquiry pattern rather than duplicating the node.

The four inquiry modes are the fixed skeleton of the formal reading trail map. Empty modes should still be visible as empty or low-emphasis branches so the map also reveals gaps in the user's inquiry pattern.

_Avoid_: Exploration Module when it implies the older five-category model 泛泛概览/聚焦追问/深度剖析/批判评价/拓展迁移; Cognitive Stage; the older 看懂/理清/评判/会用 labels.

### Question Node

A formal map node created from a user original question.

Question nodes are classified by both reading structure dimension and inquiry mode, and they jump to the original user question in the provider page source.

The jump anchor is the user original question, but the scroll position should ideally show the question plus the immediately following AI answer context. If only one can be guaranteed, prioritize making the user question visible and highlighted.

### Answer Context

Supporting local context from the AI answer that immediately follows a user question.

It can support evidence preview and source checking, but it is not a formal map navigation node and is not part of the DeepSeek API classification/refinement request.

### Raw Text

The original source text from a DeepSeek source.

Raw text is preserved for trust and should remain read-only.

Raw text is supporting evidence, not the final authority when a provider page source is available.

### Refined Text

A cleaner model- or rule-generated version of a user original question.

Users may accept, regenerate, or edit refined text. User edits have priority over future automated updates.

For question nodes, refined text is an optional concise display label for the same user original question; switching between raw and refined display must not change the jump target. In the current direction, this is one of two allowed DeepSeek API jobs, alongside dual classification.

### Mascot Entry

The cat pet UI shown on DeepSeek pages.

It is a low-pressure entry point and status indicator. It should feel friendly and companion-like, but should not use strong animation or interrupt the conversation.

## Product Boundaries

- MVP supports DeepSeek only.
- Scroll is a reference implementation for provider-page DOM parsing, current-turn navigation, and explicit full-capture patterns; it is not the implementation base for the next experiment.
- The next experiment should borrow only the parts needed to reliably capture and navigate user original questions on DeepSeek.
- Normal listening must not auto-scroll the active DeepSeek page. Full-history loading is allowed only in an explicit user-triggered full/deep capture flow with visible progress and a cancel path.
- Formal map nodes are user original questions only. AI answers support local evidence preview/context but are not formal map nodes for the first version.
- Each user original question has two classifications: one reading structure dimension for the left outline spotlight and one inquiry mode for the four-branch map.
- The left four-dimension outline is a spotlight control, not a filter: selecting a dimension highlights matching questions and dims the rest without hiding nodes or reflowing the four-mode map.
- The four inquiry modes are always visible in the formal map, even when a mode has no questions.
- The Reading Trail Map should offer raw-question and refined-question display modes, but both modes jump to the same user original question.
- The preferred verification experience is web-first: users should return to the original DeepSeek provider page source when possible. Local evidence supports preview, indexing, and recovery, but should not replace web-page verification as the ideal experience.
- Question-node jump targets the original user question. The viewport should ideally include the following AI answer context, but user-question visibility/highlight has priority.
- The current mock experiment is static-page-based and does not require the real Chrome extension. The Chrome extension path is retained as a historical/parallel prototype, not the execution path for the current participant study.
- MVP does not fetch PDF files uploaded inside DeepSeek.
- MVP is local-first.
- DeepSeek API usage is limited to question-level dual classification and question refinement: input should be the user original question plus the literature/session title only; output should be one reading structure dimension, one inquiry mode, and a concise refined question label. It must not generate the map, extract answer key points, merge nodes, process full AI answers, or receive whole conversations.
- ChatGPT, Kimi, Claude, and arbitrary website support are future provider work.

## Flagged ambiguities

- "Source evidence" could mean local captured text or the provider web page. Resolved: provider page source is the preferred verification authority; local captured evidence is supporting evidence and fallback.
- "Question Intent / Cognitive Stage" previously meant 看懂/理清/评判/会用. Resolved for the current experiment: the formal map uses four inquiry modes, while the left outline uses four reading structure dimensions.
- "Content Dimension" and "Exploration Module" previously meant a left-six/right-five model. Resolved for the current experiment: use Reading Structure Dimension and Inquiry Mode for the four-by-four model.
- "Node" could mean user question or AI answer context. Resolved for the formal map: formal navigation nodes are user original questions only; AI answer context is supporting evidence, not map navigation data and not DeepSeek API input.
- "Based on Scroll" previously implied a Scroll-based ChatGPT rewrite. Resolved: DeepSeek remains the only experimental platform; Scroll is only a reference for user-question capture/navigation patterns.
- "No manual scrolling" does not mean background auto-scroll during normal use. Resolved: complete-history loading belongs to explicit full capture, not passive listening.
- "DeepSeek API input" is intentionally narrow. Resolved: send only user original question plus literature/session title; do not send AI answers, full turns, or whole conversations.
- The initial prompt asking the AI to answer later questions in no more than 700 Chinese characters is a setup instruction, not a question node. Resolved for the current experiment: remove it from the formal map and do not classify it.

- "Participant ID" must determine odd/even condition assignment, but must not be a simple visible sequence like 01/02. Resolved: use platform-generated prefixed non-continuous IDs such as P137/P248, with parity-based automatic assignment and balanced odd/even generation at registration.
