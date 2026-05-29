#!/usr/bin/env bash
set -euo pipefail

DEFAULT_PORT="4173"
PORT_WAS_SET="0"
if [[ -n "${PORT+x}" ]]; then
  PORT_WAS_SET="1"
fi
PORT="${PORT:-$DEFAULT_PORT}"
if [[ -z "${EXPERIMENT_ADMIN_PASSCODE:-}" ]]; then
  EXPERIMENT_ADMIN_PASSCODE="$(python3 - <<'PYGEN'
import secrets
print(secrets.token_urlsafe(18))
PYGEN
)"
fi
EXPERIMENT_DATA_DIR="${EXPERIMENT_DATA_DIR:-data/experiment}"
EXPERIMENT_STATIC_DIR="${EXPERIMENT_STATIC_DIR:-dist}"
OPEN_BROWSER="${OPEN_BROWSER:-1}"
FORCE_NEW="${EXPERIMENT_FORCE_NEW:-0}"

port_in_use() {
  lsof -nP -iTCP:"$1" -sTCP:LISTEN >/dev/null 2>&1
}

experiment_server_responds() {
  local port="$1"
  local health_response=""
  health_response="$(curl -fsS --max-time 2 "http://127.0.0.1:${port}/api/health" 2>/dev/null || true)"
  if printf '%s' "$health_response" | grep -q '"service":"tree-mvp-experiment"'; then
    return 0
  fi

  # Backward-compatible probe for older builds of this same Node experiment server.
  # A static preview server can serve experiment.html, but it cannot answer API routes.
  local admin_probe=""
  admin_probe="$(curl -sS --max-time 2 "http://127.0.0.1:${port}/api/admin/participants" 2>/dev/null || true)"
  printf '%s' "$admin_probe" | grep -q '"error":"forbidden"'
}

open_participant_page() {
  local url="$1"
  if [[ "$OPEN_BROWSER" == "1" ]] && command -v open >/dev/null 2>&1; then
    open "$url" >/dev/null 2>&1 || true
  fi
}

find_available_port() {
  local candidate="$1"
  while port_in_use "$candidate"; do
    candidate=$((candidate + 1))
  done
  printf '%s' "$candidate"
}

find_reusable_experiment_port() {
  local candidate="$1"
  local attempts="${2:-20}"
  local checked=0
  while [[ "$checked" -lt "$attempts" ]]; do
    if port_in_use "$candidate" && experiment_server_responds "$candidate"; then
      printf '%s' "$candidate"
      return 0
    fi
    candidate=$((candidate + 1))
    checked=$((checked + 1))
  done
  return 1
}

reuse_existing_server() {
  local port="$1"
  local participant_url="http://localhost:${port}/experiment.html"
  local admin_url="http://localhost:${port}/admin"
  cat <<MSG
[experiment] Reusing already running AI 阅读对话实验平台 on port ${port}.
  Participant page: ${participant_url}
  Admin page:       ${admin_url}

Tip: if you need a fresh server instance, stop the existing process or run:
  EXPERIMENT_FORCE_NEW=1 npm run experiment:start
MSG
  open_participant_page "$participant_url"
}

if [[ "$FORCE_NEW" != "1" ]]; then
  if port_in_use "$PORT" && experiment_server_responds "$PORT"; then
    reuse_existing_server "$PORT"
    exit 0
  fi

  if [[ "$PORT_WAS_SET" == "0" ]]; then
    REUSABLE_PORT="$(find_reusable_experiment_port "$((PORT + 1))" 20 || true)"
    if [[ -n "$REUSABLE_PORT" ]]; then
      reuse_existing_server "$REUSABLE_PORT"
      exit 0
    fi
  fi
fi

if port_in_use "$PORT"; then
  if [[ "$PORT_WAS_SET" == "1" ]]; then
    echo "[experiment] Port ${PORT} is already in use, but it does not look like this experiment platform." >&2
    echo "Stop that process or start with another port, for example:" >&2
    echo "  PORT=$((PORT + 1)) npm run experiment:start" >&2
    echo "Current listener:" >&2
    lsof -nP -iTCP:"$PORT" -sTCP:LISTEN >&2 || true
    exit 1
  fi
  NEXT_PORT="$(find_available_port "$PORT")"
  echo "[experiment] Port ${PORT} is already in use by another service; using ${NEXT_PORT} instead."
  PORT="$NEXT_PORT"
fi

mkdir -p "$EXPERIMENT_DATA_DIR"

printf '\n[experiment] Building frontend and server...\n'
npm run build

PARTICIPANT_URL="http://localhost:${PORT}/experiment.html"
ADMIN_URL="http://localhost:${PORT}/admin"

cat <<MSG

[experiment] Starting AI 阅读对话实验平台
  Participant page: ${PARTICIPANT_URL}
  Admin page:       ${ADMIN_URL}
  Admin passcode:   ${EXPERIMENT_ADMIN_PASSCODE}
  Data directory:   ${EXPERIMENT_DATA_DIR}

Press Ctrl+C to stop the server.
MSG

if [[ "$OPEN_BROWSER" == "1" ]] && command -v open >/dev/null 2>&1; then
  (sleep 1 && open "$PARTICIPANT_URL") >/dev/null 2>&1 &
fi

EXPERIMENT_ADMIN_PASSCODE="$EXPERIMENT_ADMIN_PASSCODE" \
EXPERIMENT_DATA_DIR="$EXPERIMENT_DATA_DIR" \
EXPERIMENT_STATIC_DIR="$EXPERIMENT_STATIC_DIR" \
PORT="$PORT" \
node server-dist/experiment/server/http.js
