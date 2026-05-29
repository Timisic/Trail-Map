#!/usr/bin/env bash
set -euo pipefail

APP_NAME="${APP_NAME:-tree-mvp-experiment}"
DEPLOY_SSH_PORT="${DEPLOY_SSH_PORT:-22}"
REMOTE_APP_DIR="${REMOTE_APP_DIR:-/opt/${APP_NAME}}"
REMOTE_PORT="${REMOTE_PORT:-4173}"

if [[ -z "${DEPLOY_HOST:-}" ]]; then
  echo "DEPLOY_HOST is required, for example: DEPLOY_HOST=root@1.2.3.4 npm run deploy:rollback" >&2
  exit 1
fi

ssh -p "$DEPLOY_SSH_PORT" "$DEPLOY_HOST" \
  "APP_NAME='$APP_NAME' REMOTE_APP_DIR='$REMOTE_APP_DIR' REMOTE_PORT='$REMOTE_PORT' bash -s" <<'REMOTE'
set -euo pipefail
if [[ "$(id -u)" -eq 0 ]]; then SUDO=""; else SUDO="sudo"; fi
cd "${REMOTE_APP_DIR}/releases"
mapfile -t releases < <(ls -1dt */ 2>/dev/null | sed 's#/$##')
if [[ "${#releases[@]}" -lt 2 ]]; then
  echo "No previous release to roll back to." >&2
  exit 1
fi
previous="${releases[1]}"
$SUDO ln -sfn "${REMOTE_APP_DIR}/releases/${previous}" "${REMOTE_APP_DIR}/current"
$SUDO systemctl restart "$APP_NAME"
for attempt in $(seq 1 20); do
  if curl -fsS "http://127.0.0.1:${REMOTE_PORT}/api/health" >/dev/null 2>&1; then
    echo "[deploy] Rolled back to release ${previous}."
    exit 0
  fi
  sleep 1
done
$SUDO systemctl status "$APP_NAME" --no-pager || true
exit 1
REMOTE
