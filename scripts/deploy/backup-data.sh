#!/usr/bin/env bash
set -euo pipefail

APP_NAME="${APP_NAME:-tree-mvp-experiment}"
DEPLOY_SSH_PORT="${DEPLOY_SSH_PORT:-22}"
REMOTE_DATA_DIR="${REMOTE_DATA_DIR:-/var/lib/${APP_NAME}}"
BACKUP_DIR="${BACKUP_DIR:-backups}"
STAMP="$(date +%Y%m%d%H%M%S)"
BACKUP_FILE="${BACKUP_DIR}/${APP_NAME}-data-${STAMP}.tar.gz"

if [[ -z "${DEPLOY_HOST:-}" ]]; then
  echo "DEPLOY_HOST is required, for example: DEPLOY_HOST=root@1.2.3.4 npm run deploy:backup" >&2
  exit 1
fi

mkdir -p "$BACKUP_DIR"
ssh -p "$DEPLOY_SSH_PORT" "$DEPLOY_HOST" "if [ \$(id -u) -eq 0 ]; then tar -czf - -C '$(dirname "$REMOTE_DATA_DIR")' '$(basename "$REMOTE_DATA_DIR")'; else sudo tar -czf - -C '$(dirname "$REMOTE_DATA_DIR")' '$(basename "$REMOTE_DATA_DIR")'; fi" > "$BACKUP_FILE"
printf '[deploy] Data backup saved to %s\n' "$BACKUP_FILE"
