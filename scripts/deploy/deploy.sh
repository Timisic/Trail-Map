#!/usr/bin/env bash
set -euo pipefail

APP_NAME="${APP_NAME:-tree-mvp-experiment}"
DEPLOY_DOMAIN="${DEPLOY_DOMAIN:-trail.timisic.cc}"
DEPLOY_SSH_PORT="${DEPLOY_SSH_PORT:-22}"
REMOTE_APP_DIR="${REMOTE_APP_DIR:-/opt/${APP_NAME}}"
REMOTE_PORT="${REMOTE_PORT:-4173}"
KEEP_RELEASES="${KEEP_RELEASES:-5}"
SKIP_TESTS="${SKIP_TESTS:-0}"
SKIP_TYPECHECK="${SKIP_TYPECHECK:-0}"

if [[ -z "${DEPLOY_HOST:-}" ]]; then
  echo "DEPLOY_HOST is required, for example: DEPLOY_HOST=root@1.2.3.4 npm run deploy:update" >&2
  exit 1
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
RELEASE_ID="$(date +%Y%m%d%H%M%S)"
ARCHIVE="$(mktemp -t "${APP_NAME}-${RELEASE_ID}.XXXXXX.tar.gz")"
trap 'rm -f "$ARCHIVE"' EXIT

cd "$REPO_ROOT"

if [[ "$SKIP_TESTS" != "1" ]]; then
  npm test
fi
if [[ "$SKIP_TYPECHECK" != "1" ]]; then
  npm run typecheck
fi
npm run build

tar -czf "$ARCHIVE" dist server-dist package.json package-lock.json pages README.md

SSH_OPTS=(-p "$DEPLOY_SSH_PORT")
SCP_OPTS=(-P "$DEPLOY_SSH_PORT")
REMOTE_ARCHIVE="/tmp/${APP_NAME}-${RELEASE_ID}.tar.gz"
REMOTE_RELEASE_DIR="${REMOTE_APP_DIR}/releases/${RELEASE_ID}"

printf '[deploy] Uploading release %s to %s...\n' "$RELEASE_ID" "$DEPLOY_HOST"
scp "${SCP_OPTS[@]}" "$ARCHIVE" "$DEPLOY_HOST:$REMOTE_ARCHIVE"

ssh "${SSH_OPTS[@]}" "$DEPLOY_HOST" \
  "APP_NAME='$APP_NAME' REMOTE_APP_DIR='$REMOTE_APP_DIR' REMOTE_ARCHIVE='$REMOTE_ARCHIVE' REMOTE_RELEASE_DIR='$REMOTE_RELEASE_DIR' REMOTE_PORT='$REMOTE_PORT' KEEP_RELEASES='$KEEP_RELEASES' bash -s" <<'REMOTE'
set -euo pipefail
if [[ "$(id -u)" -eq 0 ]]; then SUDO=""; else SUDO="sudo"; fi

$SUDO test -f "/etc/systemd/system/${APP_NAME}.service" || { echo "Missing systemd service. Run scripts/deploy/bootstrap-server.sh first." >&2; exit 1; }
$SUDO mkdir -p "$REMOTE_RELEASE_DIR"
$SUDO tar -xzf "$REMOTE_ARCHIVE" -C "$REMOTE_RELEASE_DIR"
$SUDO ln -sfn "$REMOTE_RELEASE_DIR" "${REMOTE_APP_DIR}/current"
$SUDO systemctl restart "$APP_NAME"

for attempt in $(seq 1 20); do
  if curl -fsS "http://127.0.0.1:${REMOTE_PORT}/api/health" >/dev/null 2>&1; then
    break
  fi
  sleep 1
  if [[ "$attempt" == "20" ]]; then
    $SUDO systemctl status "$APP_NAME" --no-pager || true
    exit 1
  fi
done

cd "${REMOTE_APP_DIR}/releases"
ls -1dt */ 2>/dev/null | tail -n +$((KEEP_RELEASES + 1)) | xargs -r $SUDO rm -rf
$SUDO rm -f "$REMOTE_ARCHIVE"

printf '\n[deploy] Release active: %s\n' "$REMOTE_RELEASE_DIR"
printf '[deploy] Local health: http://127.0.0.1:%s/api/health OK\n' "$REMOTE_PORT"
REMOTE

printf '\n[deploy] Update complete. Public URL: https://%s/experiment.html\n' "$DEPLOY_DOMAIN"
printf '[deploy] If TLS/DNS is not active yet, test via: http://%s/experiment.html\n' "$DEPLOY_DOMAIN"
