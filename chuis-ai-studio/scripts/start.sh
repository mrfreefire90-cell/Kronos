#!/usr/bin/env bash
# Starts ComfyUI (if not already up) and the CHUIS web UI.
#   bash scripts/start.sh            -> ComfyUI :8188 + studio :7860
#   CHUIS_UI=0 bash scripts/start.sh -> ComfyUI only
set -euo pipefail
STUDIO="$(cd "$(dirname "$0")/.." && pwd)"
COMFY="${CHUIS_COMFY_DIR:-$STUDIO/ComfyUI}"
PY="${CHUIS_PYTHON:-$STUDIO/.venv/bin/python}"
LOGS="$STUDIO/logs"; mkdir -p "$LOGS"

if ! curl -sf "${CHUIS_COMFY_URL:-http://127.0.0.1:8188}/system_stats" >/dev/null; then
  ARGS=(--listen 127.0.0.1 --port 8188)
  if command -v nvidia-smi >/dev/null 2>&1; then
    VRAM=$(nvidia-smi --query-gpu=memory.total --format=csv,noheader,nounits | head -1)
    [ "${VRAM:-0}" -lt 12000 ] && ARGS+=(--lowvram)
  elif [ "$(uname)" != "Darwin" ]; then
    # CPU: bf16 weights + fp8 text encoder + no cache keeps LTX-Video 2B under ~11 GB of RAM
    ARGS+=(--cpu --bf16-unet --fp8_e4m3fn-text-enc --cache-none)
  fi
  echo "starting ComfyUI ${ARGS[*]}"
  (cd "$COMFY" && nohup "$PY" main.py "${ARGS[@]}" ${CHUIS_COMFY_ARGS:-} > "$LOGS/comfyui.log" 2>&1 &)
  for _ in $(seq 1 90); do curl -sf http://127.0.0.1:8188/system_stats >/dev/null && break; sleep 2; done
fi
curl -sf http://127.0.0.1:8188/system_stats >/dev/null && echo "ComfyUI up on :8188" || { echo "ComfyUI failed, see $LOGS/comfyui.log"; exit 1; }

if [ "${CHUIS_UI:-1}" = "1" ]; then
  cd "$STUDIO"
  nohup "$PY" -m chuis serve --port "${CHUIS_PORT:-7860}" > "$LOGS/studio.log" 2>&1 &
  echo "CHUIS AI STUDIO on http://127.0.0.1:${CHUIS_PORT:-7860}"
fi
