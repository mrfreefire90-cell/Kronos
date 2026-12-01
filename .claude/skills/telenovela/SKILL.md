---
name: telenovela
description: Telenovela-style dramatic short: melodramatic script with betrayal/revelation, dramatic close-ups and zooms, Spanish voices, subtitles. Use for /telenovela.
---

# /telenovela

Telenovela-style dramatic short: melodramatic script with betrayal/revelation, dramatic close-ups and zooms, Spanish voices, subtitles..

## Before running

1. `bash .claude/skills/telenovela/scripts/run.sh doctor` — checks ComfyUI, GPU/VRAM and which workflows have their models.
   If ComfyUI is down, start it with `bash chuis-ai-studio/scripts/start.sh` (background) and re-check.
2. Tier: `lite` runs on CPU / <=8 GB VRAM (SD-Turbo + LTX-Video 2B). `pro` needs a 24-48 GB GPU
   (Qwen-Image-Edit, LTX-2.x, lip sync). Default is `auto` (pro only when ComfyUI reports >= 24 GB).
3. Results land in `chuis-ai-studio/projects/<project>/` (references, characters, storyboard, images,
   clips, audio, workflows, final). Every submitted graph is saved in `workflows/`.

Never claim a result you did not get: after the run, list the files from the command's JSON output
and show the final media path(s). If a step fails, report the error text.

## Run

Write a telenovela plan (schema below): 2-3 characters with strong looks, a revelation ("¡Tú no eres mi hermana!"),
dramatic zoom-ins (`camera: "fast dramatic zoom in"`), reaction close-ups, a cliffhanger last scene.
Then: `bash .claude/skills/telenovela/scripts/run.sh director --plan <plan.json> --project <slug>`

## Writing the plan (you are the writer)

Write `plan.json` yourself — story, script, characters, storyboard — then run it. Schema:

```json
{
  "title": "...", "logline": "...", "duration": 60, "aspect": "16:9",
  "style": "Latin American telenovela, dramatic soft lighting, glossy TV drama look, photorealistic",
  "voice": "es-mx-male | es-ar-female | en-us",
  "characters": [{"id": "ana", "name": "Ana", "look": "precise visual description: age, face, hair, outfit",
                   "voice": "es-ar-female", "seed": 1234}],
  "locations": [{"id": "cafe", "look": "..."}],
  "scenes": [{"id": 1, "duration": 5, "location": "cafe", "characters": ["ana"],
              "shot": "medium close-up", "camera": "slow dolly in",
              "action": "what happens (used for motion)", "visual": "what the frame shows",
              "dialogue": [{"character": "ana", "line": "..."}], "narration": "optional"}]
}
```

Rules: durations must add up to the requested total (15, 30, 60, 78 or 90 s). Reuse the *exact same*
`look` text for a character in every scene (continuity). Keep each spoken line shorter than its scene.
Each scene is rendered as its own image and animated on its own; scenes longer than the model's clip
limit are split into chained clips automatically.


## Files

- `scripts/run.sh` – wrapper around `python -m chuis` (CHUIS_PYTHON overrides the interpreter)
- `config.json` – workflows and defaults
- `workflows/` – copies of the ComfyUI API graphs this skill runs (source of truth: `chuis-ai-studio/workflows/`)
