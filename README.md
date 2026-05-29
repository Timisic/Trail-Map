# Reading Trail Map Experiment Platform

A lightweight experiment platform for studying how participants retrieve information from an AI-assisted reading conversation, with an optional static Reading Trail Map condition.

The current project is a **static mock experiment platform**, not a real Chrome extension experiment. The participant-facing UI, admin UI, API, and data export endpoints are served by the same Node process, so local development, Cloudflare Tunnel, and server deployment can all use one origin.

## Features

- **Participant registration**: collects nickname, gender, age, and major.
- **Randomized condition assignment**: participants are assigned to either a no-map condition or a map-assisted condition. IDs are randomized readable IDs, not simple `01` / `02` sequences.
- **10-minute familiarization stage**: participants must read the AI-assisted conversation for the full duration before moving to questions.
- **Four retrieval tasks**: each task shows a question, sends the participant back to the conversation, then records the answer after they click “作答问题”.
- **Reaction-time logging**: records the interval from “跳转到对话页面” to “作答问题”.
- **Static Reading Trail Map condition**: the map-assisted group can open a static structure map directly from the conversation page.
- **Current-question panel**: during retrieval, the current question stays visible beside the conversation so participants do not need to memorize it.
- **Questionnaires**:
  - no-map condition: retrospective retrieval difficulty scale;
  - map-assisted condition: retrospective retrieval difficulty scale + SUS.
- **Session recovery**: refreshing the same browser restores the current participant. A participant can also resume by entering their experiment ID.
- **Admin dashboard**: view participants, mark validity, and export analysis CSV, raw JSON, and compensation-check CSV.
- **Server-side JSON storage**: each participant is stored independently in the configured experiment data directory.

## Architecture

```text
pages/experiment.html      Participant entry page
src/experiment/            Experiment app, flow logic, API client, tests
src/mockDeepseek/          Static mock conversation and supporting UI
server-dist/               Built Node experiment server
scripts/start-experiment.sh Local one-command runner
scripts/deploy/            Server deployment, update, check, backup, rollback scripts
```

Runtime shape:

```text
Browser
  ├─ /experiment.html   participant UI
  ├─ /admin             admin UI
  └─ /api/*             experiment API and export endpoints
        ↓
Node HTTP server
        ↓
JSON files in EXPERIMENT_DATA_DIR
```

The frontend and backend are same-origin. No separate frontend API host or CORS setup is required.

## Quick start

```bash
npm install
npm run experiment:start
```

The script builds the frontend and server, starts the experiment server, and opens the participant page on macOS.

Default local URLs:

- Participant page: <http://localhost:4173/experiment.html>
- Admin page: <http://localhost:4173/admin>
- Health check: <http://localhost:4173/api/health>
- Local data directory: `data/experiment/`

The local runner prints the admin passcode generated or provided for that run. Do not commit real passcodes to the repository.

Useful local options:

```bash
# Use another port
PORT=4276 npm run experiment:start

# Provide an explicit local admin passcode for this run
EXPERIMENT_ADMIN_PASSCODE='<set-a-local-passcode>' npm run experiment:start

# Do not open the browser automatically
OPEN_BROWSER=0 npm run experiment:start

# Force a new server instead of reusing an already-running experiment server
EXPERIMENT_FORCE_NEW=1 npm run experiment:start
```

If port `4173` is already used by this experiment server, the script reuses it. If another service is using the port, it picks the next available port and prints the actual URL.

To reset local test data:

```bash
rm -rf data/experiment
npm run experiment:start
```

Only use this in a test environment. It deletes local participant records.

## Cloudflare Tunnel

Because the app is same-origin, a tunnel only needs one service target:

```text
Public hostname: <your-domain>
Service: http://127.0.0.1:4173
```

After the tunnel is active, expected public paths are:

- `https://<your-domain>/experiment.html`
- `https://<your-domain>/admin`
- `https://<your-domain>/api/health`

`localhost:4173` also works in many setups, but `127.0.0.1:4173` avoids IPv4/IPv6 localhost differences.

## Server deployment

The repository includes scripts for a single-host deployment:

- Vite static assets + Node experiment backend
- Nginx reverse proxy
- systemd service for the Node process
- JSON data under a persistent server data directory

Default deployment domain in scripts: `trail.timisic.cc`.

Before first deployment:

1. Prepare an Ubuntu server.
2. Point your DNS record to the server or configure an equivalent tunnel/proxy.
3. Set a production admin passcode outside the repository.

Initial setup without TLS:

```bash
DEPLOY_HOST=root@<server-ip> \
DEPLOY_ADMIN_PASSCODE='<set-a-production-passcode>' \
npm run deploy:setup
```

Initial setup with Nginx-managed TLS:

```bash
DEPLOY_HOST=root@<server-ip> \
DEPLOY_ADMIN_PASSCODE='<set-a-production-passcode>' \
ENABLE_TLS=1 \
CERTBOT_EMAIL='<your-email>' \
npm run deploy:setup
```

Update deployment after code changes:

```bash
DEPLOY_HOST=root@<server-ip> npm run deploy:update
```

Check deployment:

```bash
DEPLOY_DOMAIN=trail.timisic.cc npm run deploy:check
```

Backup server data:

```bash
DEPLOY_HOST=root@<server-ip> npm run deploy:backup
```

Rollback to the previous release:

```bash
DEPLOY_HOST=root@<server-ip> npm run deploy:rollback
```

Production notes:

- Keep the admin passcode in server environment/configuration only.
- Prefer HTTPS for `/admin` and export endpoints.
- Back up the experiment data directory before deleting or redeploying server state.
- Do not expose the raw data directory through Nginx.

## Participant flow

1. **Registration**: participant enters nickname, gender, age, and major.
2. **Condition assignment**: the platform assigns no-map or map-assisted condition and creates a randomized participant ID.
3. **Map introduction**: only the map-assisted group sees a short explanation of the map button.
4. **Familiarization**: participant reads the static AI-assisted conversation for 10 minutes. There is no early-skip button.
5. **Retrieval tasks**: four questions are completed in sequence:
   - question page shows the current task;
   - conversation page lets the participant search for the answer;
   - answer page asks the participant to paste or enter the answer.
6. **Timing**: each task records retrieval reaction time from conversation entry to “作答问题”.
7. **Questionnaires**: participants complete condition-specific scales.
8. **Completion**: the page shows the participant ID and completion time in Beijing time.

## Session behavior

- Refreshing the same browser restores the saved participant from `localStorage`.
- Different browsers, devices, and private windows have independent local sessions.
- Server records are independent JSON files per participant.
- On a shared lab computer, use “新的被试开始实验” on the completion page before the next participant starts.
- If a participant closes the page accidentally, they can resume from the registration page using their experiment ID.

## Admin and exports

The admin page is available at `/admin` and requires the configured admin passcode.

Admin functions:

- list participant records;
- inspect condition, profile, status, validity, and completion time;
- mark data as pending review, valid, or invalid;
- export analysis CSV;
- export raw JSON;
- export compensation-check CSV.

Exported data may include participant profile fields and answers. Treat exports as research data and store them securely.

## Experiment content

Current task questions:

1. 你在做 PPT 时，想用一句话概括双人阈值公共物品博弈实验的行为机制。
2. 在组会报告中，同门对公共物品博弈的“回报规则”不理解，请用一句话解释。
3. 你在给导师讲解这篇文章的结果时，导师不了解图 2 中“完全合作”的意义，请用一句话说明“完全合作”的内涵。
4. 你在思考这篇文章结果是否可以用在其他领域，想找到关于“基尼系数下降”方面的启示。

Reading structure dimensions:

- 概述与引言
- 方法与实验
- 数据与结果
- 讨论与迁移

Inquiry-mode dimensions:

- 宽泛概览
- 聚焦追问
- 剖析批判
- 拓展迁移

## Development commands

```bash
npm test
npm run typecheck
npm run build
```

Targeted tests:

```bash
npm test -- src/experiment/flow.test.ts src/experiment/server/http.test.ts src/experiment/server/repository.test.ts
```

Build outputs:

- `dist/`: frontend assets and page entries;
- `server-dist/`: compiled Node experiment server.

## Notes on legacy code

This repository still contains earlier Chrome extension MVP code, DeepSeek-specific experiments, and related documentation. The current participant experiment does **not** require installing a Chrome extension. For the current experiment line, focus on:

- `pages/`
- `src/experiment/`
- `src/mockDeepseek/`
- `scripts/start-experiment.sh`
- `scripts/deploy/`

## Security checklist

- Do not commit real admin passcodes, API keys, participant exports, or `.env` files.
- Use environment variables or server-side env files for secrets.
- Keep production exports off public file servers.
- Rotate the admin passcode if it was ever shared in chat, logs, screenshots, or repository history.
