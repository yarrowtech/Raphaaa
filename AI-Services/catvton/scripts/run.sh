#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
# shellcheck disable=SC1091
source .venv/bin/activate
uvicorn app.main:app --host 0.0.0.0 --port "${CATVTON_PORT:-8100}" --reload
