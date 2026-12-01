---
name: image-generator
description: Text-to-image and image-to-image generation with local open models (SD-Turbo lite; Z-Image Turbo / Qwen-Image / Qwen-Image-Edit pro). Use for /image-generator, 'genera una imagen', variations or restyles.
---

# /image-generator

Text-to-image and image-to-image generation with local open models (SD-Turbo lite; Z-Image Turbo / Qwen-Image / Qwen-Image-Edit pro)..

## Before running

1. `bash .claude/skills/image-generator/scripts/run.sh doctor` — checks ComfyUI, GPU/VRAM and which workflows have their models.
   If ComfyUI is down, start it with `bash chuis-ai-studio/scripts/start.sh` (background) and re-check.
2. Tier: `lite` runs on CPU / <=8 GB VRAM (SD-Turbo + LTX-Video 2B). `pro` needs a 24-48 GB GPU
   (Qwen-Image-Edit, LTX-2.x, lip sync). Default is `auto` (pro only when ComfyUI reports >= 24 GB).
3. Results land in `chuis-ai-studio/projects/<project>/` (references, characters, storyboard, images,
   clips, audio, workflows, final). Every submitted graph is saved in `workflows/`.

Never claim a result you did not get: after the run, list the files from the command's JSON output
and show the final media path(s). If a step fails, report the error text.

## Run

- Text to image: `bash .claude/skills/image-generator/scripts/run.sh module text-to-image --project <p> --set prompt="..." --set aspect=9:16 --set count=2`
- Image to image: `... module image-to-image --project <p> --set image=/abs/path.png --set prompt="..." --set strength=0.55`
- Any workflow directly: `... workflow <workflow-id> --project <p> --set key=value` (`... workflows` lists them and their inputs).
Write rich prompts (subject, wardrobe, setting, light, lens, mood). Show the saved PNGs.


## Files

- `scripts/run.sh` – wrapper around `python -m chuis` (CHUIS_PYTHON overrides the interpreter)
- `config.json` – workflows and defaults
- `workflows/` – copies of the ComfyUI API graphs this skill runs (source of truth: `chuis-ai-studio/workflows/`)
