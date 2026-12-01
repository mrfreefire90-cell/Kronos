#!/usr/bin/env bash
# CHUIS AI STUDIO installer (Linux / macOS / WSL). Windows: use install.ps1 or WSL.
#   bash scripts/install.sh            # ComfyUI + Python env + lite models
#   CHUIS_SKIP_MODELS=1 bash scripts/install.sh
set -euo pipefail
STUDIO="$(cd "$(dirname "$0")/.." && pwd)"
COMFY="${CHUIS_COMFY_DIR:-$STUDIO/ComfyUI}"
VENV="$STUDIO/.venv"

echo "== CHUIS AI STUDIO install =="
command -v ffmpeg >/dev/null || { echo "ffmpeg is required (apt install ffmpeg / brew install ffmpeg)"; exit 1; }
PYBIN="${PYTHON:-python3}"
"$PYBIN" -c 'import sys; assert sys.version_info >= (3,10), "Python 3.10+ required"'

[ -d "$COMFY" ] || git clone --depth 1 https://github.com/Comfy-Org/ComfyUI.git "$COMFY"
[ -d "$VENV" ] || "$PYBIN" -m venv "$VENV"
"$VENV/bin/pip" install -q --upgrade pip

# PyTorch: CUDA build when an NVIDIA GPU is present, otherwise the default wheel (CPU / MPS).
if command -v nvidia-smi >/dev/null 2>&1; then
  "$VENV/bin/pip" install -q torch torchvision torchaudio --index-url "${TORCH_INDEX:-https://download.pytorch.org/whl/cu128}" \
    || "$VENV/bin/pip" install -q torch torchvision torchaudio
else
  "$VENV/bin/pip" install -q torch torchvision torchaudio
fi
"$VENV/bin/pip" install -q -r "$COMFY/requirements.txt"
"$VENV/bin/pip" install -q -r "$STUDIO/requirements.txt"

"$VENV/bin/python" "$STUDIO/scripts/build_lite_workflows.py" >/dev/null
if [ "${CHUIS_SKIP_MODELS:-0}" != "1" ]; then
  CHUIS_COMFY_DIR="$COMFY" "$VENV/bin/python" "$STUDIO/scripts/models.py" download lite
fi
echo
echo "Done. Start everything with:  bash $STUDIO/scripts/start.sh"
CHUIS_COMFY_DIR="$COMFY" "$VENV/bin/python" -m chuis doctor 2>/dev/null | head -30 || true
