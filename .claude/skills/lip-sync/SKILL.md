---
name: lip-sync
description: Make a photo speak: voice from text (local Piper TTS) or an audio file, then LTX-2.3 lip sync. Use for /lip-sync.
---

# /lip-sync

Make a photo speak: voice from text (local Piper TTS) or an audio file, then LTX-2.3 lip sync..

## Before running

1. `bash .claude/skills/lip-sync/scripts/run.sh doctor` — checks ComfyUI, GPU/VRAM and which workflows have their models.
   If ComfyUI is down, start it with `bash chuis-ai-studio/scripts/start.sh` (background) and re-check.
2. Tier: `lite` runs on CPU / <=8 GB VRAM (SD-Turbo + LTX-Video 2B). `pro` needs a 24-48 GB GPU
   (Qwen-Image-Edit, LTX-2.x, lip sync). Default is `auto` (pro only when ComfyUI reports >= 24 GB).
3. Results land in `chuis-ai-studio/projects/<project>/` (references, characters, storyboard, images,
   clips, audio, workflows, final). Every submitted graph is saved in `workflows/`.

Never claim a result you did not get: after the run, list the files from the command's JSON output
and show the final media path(s). If a step fails, report the error text.

## Run

- With text: `bash .claude/skills/lip-sync/scripts/run.sh module lip-sync --project <p> --tier pro --set photo=/abs/face.png --set text="Hola..." --set voice=es-ar-female`
- With audio: `--set audio=/abs/voice.wav`
Needs the pro tier (42 GB of models). On lite hardware generate the voice only
(`module voice-generation`) and tell the user lip sync needs a GPU (local 48 GB or remote).


## Files

- `scripts/run.sh` – wrapper around `python -m chuis` (CHUIS_PYTHON overrides the interpreter)
- `config.json` – workflows and defaults
- `workflows/` – copies of the ComfyUI API graphs this skill runs (source of truth: `chuis-ai-studio/workflows/`)
