#!/usr/bin/env bash
set -euo pipefail

APP_NAME="${APP_NAME:-tree-mvp-experiment}"
DEPLOY_DOMAIN="${DEPLOY_DOMAIN:-trail.timisic.cc}"
DEPLOY_SSH_PORT="${DEPLOY_SSH_PORT:-22}"
REMOTE_APP_DIR="${REMOTE_APP_DIR:-/opt/${APP_NAME}}"
REMOTE_DATA_DIR="${REMOTE_DATA_DIR:-/var/lib/${APP_NAME}}"
REMOTE_ENV_FILE="${REMOTE_ENV_FILE:-/etc/${APP_NAME}.env}"
REMOTE_PORT="${REMOTE_PORT:-4173}"
REMOTE_HOST="${REMOTE_HOST:-127.0.0.1}"
SERVICE_USER="${SERVICE_USER:-tree-mvp}"
SERVICE_FILE="${SERVICE_FILE:-/etc/systemd/system/${APP_NAME}.service}"
NGINX_SITE_NAME="${NGINX_SITE_NAME:-${DEPLOY_DOMAIN}}"
ENABLE_TLS="${ENABLE_TLS:-0}"
CERTBOT_EMAIL="${CERTBOT_EMAIL:-}"
DEPLOY_ADMIN_PASSCODE="${DEPLOY_ADMIN_PASSCODE:-reading_trail_map}"

if [[ -z "${DEPLOY_HOST:-}" ]]; then
  echo "DEPLOY_HOST is required, for example: DEPLOY_HOST=root@1.2.3.4 npm run deploy:setup" >&2
  exit 1
fi
if [[ "$DEPLOY_ADMIN_PASSCODE" == "reading_trail_map" ]]; then
  echo "[deploy] Using default admin passcode: reading_trail_map"
  echo "[deploy] You can override it with DEPLOY_ADMIN_PASSCODE='<value>' for production."
fi
if [[ "$ENABLE_TLS" == "1" && -z "$CERTBOT_EMAIL" ]]; then
  echo "CERTBOT_EMAIL is required when ENABLE_TLS=1." >&2
  exit 1
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT

SERVICE_RENDERED="$TMP_DIR/${APP_NAME}.service"
NGINX_RENDERED="$TMP_DIR/${APP_NAME}.nginx.conf"
ENV_RENDERED="$TMP_DIR/${APP_NAME}.env"

sed \
  -e "s#/opt/tree-mvp-experiment#${REMOTE_APP_DIR}#g" \
  -e "s#/var/lib/tree-mvp-experiment#${REMOTE_DATA_DIR}#g" \
  -e "s#/etc/tree-mvp-experiment.env#${REMOTE_ENV_FILE}#g" \
  -e "s#User=tree-mvp#User=${SERVICE_USER}#g" \
  -e "s#Group=tree-mvp#Group=${SERVICE_USER}#g" \
  "$REPO_ROOT/deploy/systemd/tree-mvp-experiment.service" > "$SERVICE_RENDERED"

sed \
  -e "s#__DOMAIN__#${DEPLOY_DOMAIN}#g" \
  -e "s#__APP_NAME__#${APP_NAME}#g" \
  -e "s#__PORT__#${REMOTE_PORT}#g" \
  "$REPO_ROOT/deploy/nginx/trail.timisic.cc.conf" > "$NGINX_RENDERED"

cat > "$ENV_RENDERED" <<ENV
NODE_ENV=production
HOST=${REMOTE_HOST}
PORT=${REMOTE_PORT}
EXPERIMENT_STATIC_DIR=${REMOTE_APP_DIR}/current/dist
EXPERIMENT_DATA_DIR=${REMOTE_DATA_DIR}
EXPERIMENT_ADMIN_PASSCODE=${DEPLOY_ADMIN_PASSCODE}
ENV
chmod 600 "$ENV_RENDERED"

SSH_OPTS=(-p "$DEPLOY_SSH_PORT")
SCP_OPTS=(-P "$DEPLOY_SSH_PORT")

printf '[deploy] Uploading rendered configuration to %s...\n' "$DEPLOY_HOST"
scp "${SCP_OPTS[@]}" "$SERVICE_RENDERED" "$NGINX_RENDERED" "$ENV_RENDERED" "$DEPLOY_HOST:/tmp/"

printf '[deploy] Bootstrapping remote server for %s...\n' "$DEPLOY_DOMAIN"
ssh "${SSH_OPTS[@]}" "$DEPLOY_HOST" \
  "APP_NAME='$APP_NAME' DEPLOY_HOST='$DEPLOY_HOST' DEPLOY_DOMAIN='$DEPLOY_DOMAIN' REMOTE_APP_DIR='$REMOTE_APP_DIR' REMOTE_DATA_DIR='$REMOTE_DATA_DIR' REMOTE_ENV_FILE='$REMOTE_ENV_FILE' REMOTE_PORT='$REMOTE_PORT' SERVICE_USER='$SERVICE_USER' SERVICE_FILE='$SERVICE_FILE' NGINX_SITE_NAME='$NGINX_SITE_NAME' ENABLE_TLS='$ENABLE_TLS' CERTBOT_EMAIL='$CERTBOT_EMAIL' bash -s" <<'REMOTE'
set -euo pipefail
if [[ "$(id -u)" -eq 0 ]]; then SUDO=""; SUDO_E=""; else SUDO="sudo"; SUDO_E="sudo -E"; fi

$SUDO apt-get update
$SUDO apt-get install -y ca-certificates curl gnupg nginx rsync tar gzip

if ! command -v node >/dev/null 2>&1 || ! node -e 'process.exit(Number(process.versions.node.split(".")[0]) >= 18 ? 0 : 1)' >/dev/null 2>&1; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | $SUDO_E bash -
  $SUDO apt-get install -y nodejs
fi

if ! id "$SERVICE_USER" >/dev/null 2>&1; then
  $SUDO useradd --system --home "$REMOTE_APP_DIR" --shell /usr/sbin/nologin "$SERVICE_USER"
fi

$SUDO mkdir -p "$REMOTE_APP_DIR/releases" "$REMOTE_DATA_DIR"
$SUDO chown -R "$SERVICE_USER:$SERVICE_USER" "$REMOTE_DATA_DIR"
$SUDO chmod 750 "$REMOTE_DATA_DIR"

$SUDO install -m 0644 "/tmp/${APP_NAME}.service" "$SERVICE_FILE"
$SUDO install -m 0600 "/tmp/${APP_NAME}.env" "$REMOTE_ENV_FILE"
$SUDO install -m 0644 "/tmp/${APP_NAME}.nginx.conf" "/etc/nginx/sites-available/${NGINX_SITE_NAME}"
$SUDO ln -sfn "/etc/nginx/sites-available/${NGINX_SITE_NAME}" "/etc/nginx/sites-enabled/${NGINX_SITE_NAME}"
$SUDO rm -f /etc/nginx/sites-enabled/default

$SUDO systemctl daemon-reload
$SUDO nginx -t
$SUDO systemctl enable nginx
$SUDO systemctl reload nginx || $SUDO systemctl restart nginx
$SUDO rm -f "/tmp/${APP_NAME}.service" "/tmp/${APP_NAME}.env" "/tmp/${APP_NAME}.nginx.conf"

if [[ "$ENABLE_TLS" == "1" ]]; then
  $SUDO apt-get install -y certbot python3-certbot-nginx
  $SUDO certbot --nginx -d "$DEPLOY_DOMAIN" --non-interactive --agree-tos -m "$CERTBOT_EMAIL" --redirect
fi

printf '\n[deploy] Server bootstrap complete. Next run the app deploy script from your local repo:\n'
printf '  DEPLOY_HOST=%s npm run deploy:update\n' "$DEPLOY_HOST"
printf '\n[deploy] Important files on server:\n'
printf '  app:  %s\n' "$REMOTE_APP_DIR"
printf '  data: %s\n' "$REMOTE_DATA_DIR"
printf '  env:  %s\n' "$REMOTE_ENV_FILE"
REMOTE
