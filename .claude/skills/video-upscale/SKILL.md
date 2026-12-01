---
name: video-upscale
description: Upscale a video: SeedVR2 AI upscaler (GPU) or Lanczos + sharpening (CPU, non-AI). Use for /video-upscale.
---

# /video-upscale

Upscale a video: SeedVR2 AI upscaler (GPU) or Lanczos + sharpening (CPU, non-AI)..

## Before running

1. `bash .claude/skills/video-upscale/scripts/run.sh doctor` — checks ComfyUI, GPU/VRAM and which workflows have their models.
   If ComfyUI is down, start it with `bash chuis-ai-studio/scripts/start.sh` (background) and re-check.
2. Tier: `lite` runs on CPU / <=8 GB VRAM (SD-Turbo + LTX-Video 2B). `pro` needs a 24-48 GB GPU
   (Qwen-Image-Edit, LTX-2.x, lip sync). Default is `auto` (pro only when ComfyUI reports >= 24 GB).
3. Results land in `chuis-ai-studio/projects/<project>/` (references, characters, storyboard, images,
   clips, audio, workflows, final). Every submitted graph is saved in `workflows/`.

Never claim a result you did not get: after the run, list the files from the command's JSON output
and show the final media path(s). If a step fails, report the error text.

## Run

- CPU (classic): `bash .claude/skills/video-upscale/scripts/run.sh --no-comfy module video-upscaler --project <p> --set video=/abs/in.mp4 --set scale=2`
- AI (SeedVR2, ~4 GB models, GPU recommended): add `--set mode=seedvr2`.
Say which mode was used: Lanczos is not AI upscaling.


## Files

- `scripts/run.sh` – wrapper around `python -m chuis` (CHUIS_PYTHON overrides the interpreter)
- `config.json` – workflows and defaults
- `workflows/` – copies of the ComfyUI API graphs this skill runs (source of truth: `chuis-ai-studio/workflows/`)
