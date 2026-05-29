#!/usr/bin/env bash
set -euo pipefail

DEFAULT_PORT="4173"
PORT_WAS_SET="0"
if [[ -n "${PORT+x}" ]]; then
  PORT_WAS_SET="1"
fi
PORT="${PORT:-$DEFAULT_PORT}"
EXPERIMENT_ADMIN_PASSCODE="${EXPERIMENT_ADMIN_PASSCODE:-local-admin}"
EXPERIMENT_DATA_DIR="${EXPERIMENT_DATA_DIR:-data/experiment}"
EXPERIMENT_STATIC_DIR="${EXPERIMENT_STATIC_DIR:-dist}"
OPEN_BROWSER="${OPEN_BROWSER:-1}"

port_in_use() {
  lsof -nP -iTCP:"$1" -sTCP:LISTEN >/dev/null 2>&1
}

find_available_port() {
  local candidate="$1"
  while port_in_use "$candidate"; do
    candidate=$((candidate + 1))
  done
  printf '%s' "$candidate"
}

if port_in_use "$PORT"; then
  if [[ "$PORT_WAS_SET" == "1" ]]; then
    echo "[experiment] Port ${PORT} is already in use. Stop that process or start with another port, for example:" >&2
    echo "  PORT=$((PORT + 1)) npm run experiment:start" >&2
    echo "Current listener:" >&2
    lsof -nP -iTCP:"$PORT" -sTCP:LISTEN >&2 || true
    exit 1
  fi
  NEXT_PORT="$(find_available_port "$PORT")"
  echo "[experiment] Port ${PORT} is already in use; using ${NEXT_PORT} instead."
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
