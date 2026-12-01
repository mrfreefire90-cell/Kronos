# GPU remota (propuesta — nada se contrata sin tu permiso)

Los módulos *pro* (Motion Control, Character Swap, Lip Sync, Body/Face Identity Lock fiel, LTX-2.x, Qwen-Image-Edit)
necesitan 24–48 GB de VRAM. Si tu equipo no los tiene, CHUIS puede usar un ComfyUI en otra máquina:
todo el sistema habla con ComfyUI por HTTP, así que solo cambia una variable.

```bash
# en la máquina remota (Linux + NVIDIA)
git clone <este repo> && cd <repo>/chuis-ai-studio
bash scripts/install.sh                     # ComfyUI + modelos lite
CHUIS_COMFY_ARGS="--listen 0.0.0.0" bash scripts/start.sh
# descarga los modelos pro que necesites (enlaces en workflows/<id>/README.md)

# en tu computadora: túnel SSH (no expongas ComfyUI a internet: no tiene autenticación)
ssh -N -L 8188:127.0.0.1:8188 usuario@gpu-remota
export CHUIS_COMFY_URL=http://127.0.0.1:8188
python -m chuis doctor
```

Opciones típicas (precios orientativos, verifícalos antes de alquilar):

| Necesidad | GPU | Proveedores de alquiler por hora |
|---|---|---|
| Lite rápido + Z-Image / Wan 1.3B / SeedVR2 | RTX 4090 / L4 24 GB | RunPod, Vast.ai, Lambda, TensorDock |
| Qwen-Image-Edit, LTX-2.3 (motion, lip sync, swap) | RTX 6000 Ada / L40S / A6000 48 GB | RunPod, Lambda, Vast.ai |
| LTX-2.5 bf16 | A100 / H100 80 GB | Lambda, RunPod |

Coste aproximado de un video de 60 s con el Director en una GPU de 48 GB: depende del modelo; mide tu primer
render con `final/report.json` (campo `seconds`) antes de lanzar lotes.
