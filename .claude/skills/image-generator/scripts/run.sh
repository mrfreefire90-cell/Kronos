#!/usr/bin/env bash
# Runs a CHUIS AI STUDIO command from anywhere in the repo.
set -euo pipefail
ROOT="$(git -C "$(dirname "$0")" rev-parse --show-toplevel)"
STUDIO="$ROOT/chuis-ai-studio"
PY="${CHUIS_PYTHON:-}"
if [ -z "$PY" ]; then
  if [ -x "$STUDIO/.venv/bin/python" ]; then PY="$STUDIO/.venv/bin/python"; else PY="python3"; fi
fi
cd "$STUDIO"
NEED_COMFY=1
if [ "${1:-}" = "--no-comfy" ]; then NEED_COMFY=0; shift; fi
case "${1:-}" in doctor|modules|workflows|plan|projects) NEED_COMFY=0;; esac
if [ "$NEED_COMFY" = 1 ] && ! "$PY" -c "import sys; from chuis.comfy_client import ComfyClient; sys.exit(0 if ComfyClient().is_up() else 1)" 2>/dev/null; then
  echo "ComfyUI is not running at ${CHUIS_COMFY_URL:-http://127.0.0.1:8188}. Start it with: bash $STUDIO/scripts/start.sh" >&2
  exit 3
fi
exec "$PY" -m chuis "$@"
