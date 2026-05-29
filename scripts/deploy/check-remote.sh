#!/usr/bin/env bash
set -euo pipefail

DEPLOY_DOMAIN="${DEPLOY_DOMAIN:-trail.timisic.cc}"
DEPLOY_SCHEME="${DEPLOY_SCHEME:-https}"
BASE_URL="${DEPLOY_BASE_URL:-${DEPLOY_SCHEME}://${DEPLOY_DOMAIN}}"

printf '[deploy] Checking %s...\n' "$BASE_URL"
curl -fsS "${BASE_URL}/api/health"
printf '\n'
curl -fsS "${BASE_URL}/experiment.html" | grep -q 'AI 阅读对话实验平台'
curl -fsS "${BASE_URL}/admin" | grep -q 'AI 阅读对话实验平台'
printf '[deploy] Public health, participant page, and admin page are reachable.\n'
