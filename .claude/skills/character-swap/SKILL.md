---
name: character-swap
description: Replace a person in a video with another character (identity swap that keeps camera, cuts and motion). Use for /character-swap.
---

# /character-swap

Replace a person in a video with another character (identity swap that keeps camera, cuts and motion)..

## Before running

1. `bash .claude/skills/character-swap/scripts/run.sh doctor` — checks ComfyUI, GPU/VRAM and which workflows have their models.
   If ComfyUI is down, start it with `bash chuis-ai-studio/scripts/start.sh` (background) and re-check.
2. Tier: `lite` runs on CPU / <=8 GB VRAM (SD-Turbo + LTX-Video 2B). `pro` needs a 24-48 GB GPU
   (Qwen-Image-Edit, LTX-2.x, lip sync). Default is `auto` (pro only when ComfyUI reports >= 24 GB).
3. Results land in `chuis-ai-studio/projects/<project>/` (references, characters, storyboard, images,
   clips, audio, workflows, final). Every submitted graph is saved in `workflows/`.

Never claim a result you did not get: after the run, list the files from the command's JSON output
and show the final media path(s). If a step fails, report the error text.

## Run

`bash .claude/skills/character-swap/scripts/run.sh module character-swap --project <p> --tier pro --set clip=/abs/video.mp4 --set reference=/abs/new_character.png --set target="woman in red" --set prompt="..."`
Requires the pro tier and custom node packs `comfyui-kjnodes`, `comfyui-bfsnodes` (run `doctor` to see what is missing).
Alternative engine: Openjutsu (MiniMax H3, NVIDIA 16 GB + 64 GB RAM) — see docs/REPOS.md.


## Files

- `scripts/run.sh` – wrapper around `python -m chuis` (CHUIS_PYTHON overrides the interpreter)
- `config.json` – workflows and defaults
- `workflows/` – copies of the ComfyUI API graphs this skill runs (source of truth: `chuis-ai-studio/workflows/`)
