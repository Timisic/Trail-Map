#!/usr/bin/env bash
set -euo pipefail

PORT="${PORT:-4173}"
EXPERIMENT_ADMIN_PASSCODE="${EXPERIMENT_ADMIN_PASSCODE:-local-admin}"
EXPERIMENT_DATA_DIR="${EXPERIMENT_DATA_DIR:-data/experiment}"
EXPERIMENT_STATIC_DIR="${EXPERIMENT_STATIC_DIR:-dist}"
OPEN_BROWSER="${OPEN_BROWSER:-1}"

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
