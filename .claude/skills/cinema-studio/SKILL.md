---
name: cinema-studio
description: Cinematic shots with director controls: genre, camera move, lens, lighting, as an image or an animated clip. Use for /cinema-studio.
---

# /cinema-studio

Cinematic shots with director controls: genre, camera move, lens, lighting, as an image or an animated clip..

## Before running

1. `bash .claude/skills/cinema-studio/scripts/run.sh doctor` — checks ComfyUI, GPU/VRAM and which workflows have their models.
   If ComfyUI is down, start it with `bash chuis-ai-studio/scripts/start.sh` (background) and re-check.
2. Tier: `lite` runs on CPU / <=8 GB VRAM (SD-Turbo + LTX-Video 2B). `pro` needs a 24-48 GB GPU
   (Qwen-Image-Edit, LTX-2.x, lip sync). Default is `auto` (pro only when ComfyUI reports >= 24 GB).
3. Results land in `chuis-ai-studio/projects/<project>/` (references, characters, storyboard, images,
   clips, audio, workflows, final). Every submitted graph is saved in `workflows/`.

Never claim a result you did not get: after the run, list the files from the command's JSON output
and show the final media path(s). If a step fails, report the error text.

## Run

`bash .claude/skills/cinema-studio/scripts/run.sh module cinema-studio --project <p> --set prompt="..." --set genre=thriller --set camera="dolly in" --set lens=85mm --set lighting="neon noir" --set output=video --set aspect=16:9`
Options: camera static | dolly in | dolly out | pan left | pan right | orbit | crane up | handheld;
lens 24-135mm; lighting golden hour | neon noir | soft daylight | low key | high key | candlelight.


## Files

- `scripts/run.sh` – wrapper around `python -m chuis` (CHUIS_PYTHON overrides the interpreter)
- `config.json` – workflows and defaults
- `workflows/` – copies of the ComfyUI API graphs this skill runs (source of truth: `chuis-ai-studio/workflows/`)
