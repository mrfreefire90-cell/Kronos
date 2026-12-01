---
name: motion-control
description: Transfer the movement, gestures, expressions and lip motion of a reference video onto the user's character, keeping the character's identity, outfit and a chosen background. Use for /motion-control.
---

# /motion-control

Transfer the movement, gestures, expressions and lip motion of a reference video onto the user's character, keeping the character's identity, outfit and a chosen background..

## Before running

1. `bash .claude/skills/motion-control/scripts/run.sh doctor` — checks ComfyUI, GPU/VRAM and which workflows have their models.
   If ComfyUI is down, start it with `bash chuis-ai-studio/scripts/start.sh` (background) and re-check.
2. Tier: `lite` runs on CPU / <=8 GB VRAM (SD-Turbo + LTX-Video 2B). `pro` needs a 24-48 GB GPU
   (Qwen-Image-Edit, LTX-2.x, lip sync). Default is `auto` (pro only when ComfyUI reports >= 24 GB).
3. Results land in `chuis-ai-studio/projects/<project>/` (references, characters, storyboard, images,
   clips, audio, workflows, final). Every submitted graph is saved in `workflows/`.

Never claim a result you did not get: after the run, list the files from the command's JSON output
and show the final media path(s). If a step fails, report the error text.

## Run

Inputs: character image, reference video, optional background image.
`bash .claude/skills/motion-control/scripts/run.sh module motion-control --project <p> --tier pro --set photo=/abs/char.png --set clip=/abs/ref.mp4 --set background=/abs/set.png --set scene="what happens"`
- With a background, the character is first cut out (BiRefNet) and placed on the set, so the start frame
  already has the right identity + scenery; LTX-2.3 IC-LoRA then copies only the motion (pose/depth guide).
- Needs the pro tier (~42 GB of models; 48 GB GPU or a remote GPU). On lite hardware, say so and offer
  `/viral-remake` (restyles keyframes + animates) as the CPU-capable alternative.
- Tips against deformation: reference clip with one clear subject, similar framing to the character photo,
  <= 5 s, full body visible if the motion is full body.


## Files

- `scripts/run.sh` – wrapper around `python -m chuis` (CHUIS_PYTHON overrides the interpreter)
- `config.json` – workflows and defaults
- `workflows/` – copies of the ComfyUI API graphs this skill runs (source of truth: `chuis-ai-studio/workflows/`)
