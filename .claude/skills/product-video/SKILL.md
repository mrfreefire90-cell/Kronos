---
name: product-video
description: Product photography and product videos: cut-out, new studio/lifestyle background, then an animated product shot with voiceover. Use for /product-video.
---

# /product-video

Product photography and product videos: cut-out, new studio/lifestyle background, then an animated product shot with voiceover..

## Before running

1. `bash .claude/skills/product-video/scripts/run.sh doctor` — checks ComfyUI, GPU/VRAM and which workflows have their models.
   If ComfyUI is down, start it with `bash chuis-ai-studio/scripts/start.sh` (background) and re-check.
2. Tier: `lite` runs on CPU / <=8 GB VRAM (SD-Turbo + LTX-Video 2B). `pro` needs a 24-48 GB GPU
   (Qwen-Image-Edit, LTX-2.x, lip sync). Default is `auto` (pro only when ComfyUI reports >= 24 GB).
3. Results land in `chuis-ai-studio/projects/<project>/` (references, characters, storyboard, images,
   clips, audio, workflows, final). Every submitted graph is saved in `workflows/`.

Never claim a result you did not get: after the run, list the files from the command's JSON output
and show the final media path(s). If a step fails, report the error text.

## Run

1. Photo: `bash .claude/skills/product-video/scripts/run.sh module product-photography --project <p> --set image=/abs/product.jpg --set scene="marble podium, soft light"`
2. Motion: `... module image-to-video --project <p> --set image=<photo from step 1> --set prompt="slow orbit around the product, light sweep" --set seconds=3`
3. Voiceover (optional): `... --no-comfy module voice-generation --project <p> --set text="..."` then
   `... --no-comfy module video-editor --project <p> --set clips=<clip.mp4> --set music=<voice.wav>`


## Files

- `scripts/run.sh` – wrapper around `python -m chuis` (CHUIS_PYTHON overrides the interpreter)
- `config.json` – workflows and defaults
- `workflows/` – copies of the ComfyUI API graphs this skill runs (source of truth: `chuis-ai-studio/workflows/`)
