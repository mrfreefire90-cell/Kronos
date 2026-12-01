---
name: viral-remake
description: Recreate a viral video with your own character/product: analyzes the reference (shots, timing, pacing), restyles each shot's keyframe, animates each shot and re-edits to the same rhythm, keeping the original soundtrack. Use for /viral-remake.
---

# /viral-remake

Recreate a viral video with your own character/product: analyzes the reference (shots, timing, pacing), restyles each shot's keyframe, animates each shot and re-edits to the same rhythm, keeping the original soundtrack..

## Before running

1. `bash .claude/skills/viral-remake/scripts/run.sh doctor` — checks ComfyUI, GPU/VRAM and which workflows have their models.
   If ComfyUI is down, start it with `bash chuis-ai-studio/scripts/start.sh` (background) and re-check.
2. Tier: `lite` runs on CPU / <=8 GB VRAM (SD-Turbo + LTX-Video 2B). `pro` needs a 24-48 GB GPU
   (Qwen-Image-Edit, LTX-2.x, lip sync). Default is `auto` (pro only when ComfyUI reports >= 24 GB).
3. Results land in `chuis-ai-studio/projects/<project>/` (references, characters, storyboard, images,
   clips, audio, workflows, final). Every submitted graph is saved in `workflows/`.

Never claim a result you did not get: after the run, list the files from the command's JSON output
and show the final media path(s). If a step fails, report the error text.

## Run

1. Analyze first: `bash .claude/skills/viral-remake/scripts/run.sh --no-comfy module reference-analyzer --project <p> --set clip=/abs/viral.mp4`
   and summarise shots, pacing and motion energy for the user.
2. Remake: `... module viral-remake --project <p> --set clip=/abs/viral.mp4 --set character="your character/product description" --set style="..." --set max_shots=6`
Only remake content the user has the right to use.


## Files

- `scripts/run.sh` – wrapper around `python -m chuis` (CHUIS_PYTHON overrides the interpreter)
- `config.json` – workflows and defaults
- `workflows/` – copies of the ComfyUI API graphs this skill runs (source of truth: `chuis-ai-studio/workflows/`)
