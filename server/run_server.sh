#!/usr/bin/env bash
# Aurora Concept Designer server. First run: creates server/.venv and installs requirements.
set -euo pipefail
cd "$(dirname "$0")"
PY="${PYTHON:-python3}"
if [ ! -x .venv/bin/python ]; then "$PY" -m venv .venv && .venv/bin/pip install -q -r requirements.txt; fi
exec .venv/bin/python -m aurora_server
