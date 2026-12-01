---
name: ugc-studio
description: UGC-style vertical ads: a creator talking about a product, with script, voice, scenes, captions and final MP4. Use for /ugc-studio.
---

# /ugc-studio

UGC-style vertical ads: a creator talking about a product, with script, voice, scenes, captions and final MP4..

## Before running

1. `bash .claude/skills/ugc-studio/scripts/run.sh doctor` — checks ComfyUI, GPU/VRAM and which workflows have their models.
   If ComfyUI is down, start it with `bash chuis-ai-studio/scripts/start.sh` (background) and re-check.
2. Tier: `lite` runs on CPU / <=8 GB VRAM (SD-Turbo + LTX-Video 2B). `pro` needs a 24-48 GB GPU
   (Qwen-Image-Edit, LTX-2.x, lip sync). Default is `auto` (pro only when ComfyUI reports >= 24 GB).
3. Results land in `chuis-ai-studio/projects/<project>/` (references, characters, storyboard, images,
   clips, audio, workflows, final). Every submitted graph is saved in `workflows/`.

Never claim a result you did not get: after the run, list the files from the command's JSON output
and show the final media path(s). If a step fails, report the error text.

## Run

Write a short, natural script (hook in the first sentence, benefit, call to action), then:
`bash .claude/skills/ugc-studio/scripts/run.sh module ugc-studio --project <p> --set product="..." --set script="..." --set voice=es-ar-female --set seconds=15 --set aspect=9:16`
Optional `--set creator="look of the creator"` and `--set image=/abs/product.png` (saved as a reference).


## Files

- `scripts/run.sh` – wrapper around `python -m chuis` (CHUIS_PYTHON overrides the interpreter)
- `config.json` – workflows and defaults
- `workflows/` – copies of the ComfyUI API graphs this skill runs (source of truth: `chuis-ai-studio/workflows/`)
