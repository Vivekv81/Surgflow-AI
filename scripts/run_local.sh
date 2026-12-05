#!/usr/bin/env bash
# Start the FastAPI backend and the Next.js frontend for local development.
#
#   ./scripts/run_local.sh          # installs nothing, expects .venv + node_modules
#   ./scripts/run_local.sh --install
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

BACKEND_PORT="${BACKEND_PORT:-8000}"
FRONTEND_PORT="${FRONTEND_PORT:-3000}"

if [[ "${1:-}" == "--install" ]]; then
  python3 -m venv .venv
  .venv/bin/pip install --upgrade pip
  .venv/bin/pip install -r backend/requirements-dev.txt \
    --extra-index-url https://download.pytorch.org/whl/cpu
  (cd frontend && npm ci --legacy-peer-deps)
fi

if [[ ! -f ml/checkpoints/phase_net.pt ]]; then
  echo "warning: ml/checkpoints/phase_net.pt is missing."
  echo "         run: python -m ml.training.train_phase_net --frames-root <frames>"
  echo "         see docs/DATASET.md for the download steps."
fi

export PYTHONPATH="$ROOT/backend:$ROOT"
export DATA_DIR="${DATA_DIR:-$ROOT/backend/data}"

.venv/bin/uvicorn app.main:app --app-dir backend --host 0.0.0.0 --port "$BACKEND_PORT" &
BACKEND_PID=$!
trap 'kill $BACKEND_PID 2>/dev/null || true' EXIT

(cd frontend && API_PROXY_TARGET="http://127.0.0.1:$BACKEND_PORT" \
  npm run dev -- --hostname 0.0.0.0 --port "$FRONTEND_PORT")

wait $BACKEND_PID
