"""Generate the 14 Claude Code skills in <repo>/.claude/skills/.

Each skill gets: SKILL.md, scripts/run.sh, config.json, workflows/*.api.json
(copies of the graphs it runs) and README.md. Re-run after changing workflows.
"""
from __future__ import annotations

import json
import shutil
import textwrap
from pathlib import Path

STUDIO = Path(__file__).resolve().parent.parent
REPO = STUDIO.parent
SKILLS = REPO / ".claude" / "skills"

RUN_SH = """#!/usr/bin/env bash
# Runs a CHUIS AI STUDIO command from anywhere in the repo.
set -euo pipefail
ROOT="$(git -C "$(dirname "$0")" rev-parse --show-toplevel)"
STUDIO="$ROOT/chuis-ai-studio"
PY="${CHUIS_PYTHON:-}"
if [ -z "$PY" ]; then
  if [ -x "$STUDIO/.venv/bin/python" ]; then PY="$STUDIO/.venv/bin/python"; else PY="python3"; fi
fi
cd "$STUDIO"
NEED_COMFY=1
if [ "${1:-}" = "--no-comfy" ]; then NEED_COMFY=0; shift; fi
case "${1:-}" in doctor|modules|workflows|plan|projects) NEED_COMFY=0;; esac
if [ "$NEED_COMFY" = 1 ] && ! "$PY" -c "import sys; from chuis.comfy_client import ComfyClient; sys.exit(0 if ComfyClient().is_up() else 1)" 2>/dev/null; then
  echo "ComfyUI is not running at ${CHUIS_COMFY_URL:-http://127.0.0.1:8188}. Start it with: bash $STUDIO/scripts/start.sh" >&2
  exit 3
fi
exec "$PY" -m chuis "$@"
"""

COMMON_PRE = """\
## Before running

1. `bash .claude/skills/{name}/scripts/run.sh doctor` — checks ComfyUI, GPU/VRAM and which workflows have their models.
   If ComfyUI is down, start it with `bash chuis-ai-studio/scripts/start.sh` (background) and re-check.
2. Tier: `lite` runs on CPU / <=8 GB VRAM (SD-Turbo + LTX-Video 2B). `pro` needs a 24-48 GB GPU
   (Qwen-Image-Edit, LTX-2.x, lip sync). Default is `auto` (pro only when ComfyUI reports >= 24 GB).
3. Results land in `chuis-ai-studio/projects/<project>/` (references, characters, storyboard, images,
   clips, audio, workflows, final). Every submitted graph is saved in `workflows/`.

Never claim a result you did not get: after the run, list the files from the command's JSON output
and show the final media path(s). If a step fails, report the error text.
"""

DIRECTOR_PLAN = """\
## Writing the plan (you are the writer)

Write `plan.json` yourself — story, script, characters, storyboard — then run it. Schema:

```json
{{
  "title": "...", "logline": "...", "duration": {duration}, "aspect": "{aspect}",
  "style": "{style}",
  "voice": "es-mx-male | es-ar-female | en-us",
  "characters": [{{"id": "ana", "name": "Ana", "look": "precise visual description: age, face, hair, outfit",
                   "voice": "es-ar-female", "seed": 1234}}],
  "locations": [{{"id": "cafe", "look": "..."}}],
  "scenes": [{{"id": 1, "duration": 5, "location": "cafe", "characters": ["ana"],
              "shot": "medium close-up", "camera": "slow dolly in",
              "action": "what happens (used for motion)", "visual": "what the frame shows",
              "dialogue": [{{"character": "ana", "line": "..."}}], "narration": "optional"}}]
}}
```

Rules: durations must add up to the requested total (15, 30, 60, 78 or 90 s). Reuse the *exact same*
`look` text for a character in every scene (continuity). Keep each spoken line shorter than its scene.
Each scene is rendered as its own image and animated on its own; scenes longer than the model's clip
limit are split into chained clips automatically.
"""

SPECS = {
    "video-director": {
        "desc": "Full pipeline from an idea to a finished MP4: story, script, characters, storyboard, independent scene images, animation of each scene, voices, lip sync, edit and export (15/30/60/78/90 s; 9:16, 16:9, 1:1). Use when the user types /video-director [idea] or asks for a complete AI video.",
        "workflows": ["image-sd-turbo", "video-ltxv-2b-image", "edit-qwen-image-edit-2511", "video-ltx-2-5-start-frame", "lipsync-photo-ltx-2-3"],
        "plan": {"duration": 30, "aspect": "9:16", "style": "cinematic film still, photorealistic"},
        "steps": """\
1. Read the idea from the arguments. Ask only if duration/format are missing AND matter; defaults: 30 s, 9:16.
2. Write the plan (below) to `chuis-ai-studio/projects/<slug>/storyboard/plan.json` (create the folder).
3. Run: `bash .claude/skills/video-director/scripts/run.sh director --plan <plan.json> --project <slug>`
   Add `--tier lite|pro`, `--animate kenburns` (fast preview, no AI motion), `--no-lipsync`.
4. Show the storyboard sheet (`storyboard/storyboard.jpg`) and the final MP4 path from `final/`, and
   `final/report.json` (it says which steps used which model, and what was skipped, e.g. lip sync on lite).
""",
    },
    "image-generator": {
        "desc": "Text-to-image and image-to-image generation with local open models (SD-Turbo lite; Z-Image Turbo / Qwen-Image / Qwen-Image-Edit pro). Use for /image-generator, 'genera una imagen', variations or restyles.",
        "workflows": ["image-sd-turbo", "edit-sd-turbo-img2img", "image-z-image-turbo", "image-qwen-image-2512", "edit-qwen-image-edit-2511"],
        "steps": """\
- Text to image: `bash .claude/skills/image-generator/scripts/run.sh module text-to-image --project <p> --set prompt="..." --set aspect=9:16 --set count=2`
- Image to image: `... module image-to-image --project <p> --set image=/abs/path.png --set prompt="..." --set strength=0.55`
- Any workflow directly: `... workflow <workflow-id> --project <p> --set key=value` (`... workflows` lists them and their inputs).
Write rich prompts (subject, wardrobe, setting, light, lens, mood). Show the saved PNGs.
""",
    },
    "motion-control": {
        "desc": "Transfer the movement, gestures, expressions and lip motion of a reference video onto the user's character, keeping the character's identity, outfit and a chosen background. Use for /motion-control.",
        "workflows": ["motion-ltx-2-3-ic-lora", "motion-guide-ltx-2-3-ic-lora", "background-removal-transparent"],
        "steps": """\
Inputs: character image, reference video, optional background image.
`bash .claude/skills/motion-control/scripts/run.sh module motion-control --project <p> --tier pro --set photo=/abs/char.png --set clip=/abs/ref.mp4 --set background=/abs/set.png --set scene="what happens"`
- With a background, the character is first cut out (BiRefNet) and placed on the set, so the start frame
  already has the right identity + scenery; LTX-2.3 IC-LoRA then copies only the motion (pose/depth guide).
- Needs the pro tier (~42 GB of models; 48 GB GPU or a remote GPU). On lite hardware, say so and offer
  `/viral-remake` (restyles keyframes + animates) as the CPU-capable alternative.
- Tips against deformation: reference clip with one clear subject, similar framing to the character photo,
  <= 5 s, full body visible if the motion is full body.
""",
    },
    "character-swap": {
        "desc": "Replace a person in a video with another character (identity swap that keeps camera, cuts and motion). Use for /character-swap.",
        "workflows": ["motion-swap-ltx-2-3"],
        "steps": """\
`bash .claude/skills/character-swap/scripts/run.sh module character-swap --project <p> --tier pro --set clip=/abs/video.mp4 --set reference=/abs/new_character.png --set target="woman in red" --set prompt="..."`
Requires the pro tier and custom node packs `comfyui-kjnodes`, `comfyui-bfsnodes` (run `doctor` to see what is missing).
Alternative engine: Openjutsu (MiniMax H3, NVIDIA 16 GB + 64 GB RAM) — see docs/REPOS.md.
""",
    },
    "lip-sync": {
        "desc": "Make a photo speak: voice from text (local Piper TTS) or an audio file, then LTX-2.3 lip sync. Use for /lip-sync.",
        "workflows": ["lipsync-photo-ltx-2-3"],
        "steps": """\
- With text: `bash .claude/skills/lip-sync/scripts/run.sh module lip-sync --project <p> --tier pro --set photo=/abs/face.png --set text="Hola..." --set voice=es-ar-female`
- With audio: `--set audio=/abs/voice.wav`
Needs the pro tier (42 GB of models). On lite hardware generate the voice only
(`module voice-generation`) and tell the user lip sync needs a GPU (local 48 GB or remote).
""",
    },
    "ugc-studio": {
        "desc": "UGC-style vertical ads: a creator talking about a product, with script, voice, scenes, captions and final MP4. Use for /ugc-studio.",
        "workflows": ["image-sd-turbo", "video-ltxv-2b-image"],
        "steps": """\
Write a short, natural script (hook in the first sentence, benefit, call to action), then:
`bash .claude/skills/ugc-studio/scripts/run.sh module ugc-studio --project <p> --set product="..." --set script="..." --set voice=es-ar-female --set seconds=15 --set aspect=9:16`
Optional `--set creator="look of the creator"` and `--set image=/abs/product.png` (saved as a reference).
""",
    },
    "cinema-studio": {
        "desc": "Cinematic shots with director controls: genre, camera move, lens, lighting, as an image or an animated clip. Use for /cinema-studio.",
        "workflows": ["image-sd-turbo", "video-ltxv-2b-image", "video-ltx-2-5-start-frame"],
        "steps": """\
`bash .claude/skills/cinema-studio/scripts/run.sh module cinema-studio --project <p> --set prompt="..." --set genre=thriller --set camera="dolly in" --set lens=85mm --set lighting="neon noir" --set output=video --set aspect=16:9`
Options: camera static | dolly in | dolly out | pan left | pan right | orbit | crane up | handheld;
lens 24-135mm; lighting golden hour | neon noir | soft daylight | low key | high key | candlelight.
""",
    },
    "storyboard": {
        "desc": "Storyboard from an idea: plan, script, character sheet and one independent frame per scene plus a contact sheet. Use for /storyboard.",
        "workflows": ["image-sd-turbo", "storyboard-qwen-image-edit-2511"],
        "plan": {"duration": 20, "aspect": "16:9", "style": "cinematic storyboard frame, photorealistic"},
        "steps": """\
Quick: `bash .claude/skills/storyboard/scripts/run.sh module storyboard --project <p> --set idea="..." --set scenes=6 --set aspect=16:9`
Better: write a plan.json (schema below) and run the director with `--animate kenburns`, or use the
Python API `Director(plan).characters(); .storyboard()`. Show `storyboard/storyboard.jpg`.
""",
    },
    "viral-remake": {
        "desc": "Recreate a viral video with your own character/product: analyzes the reference (shots, timing, pacing), restyles each shot's keyframe, animates each shot and re-edits to the same rhythm, keeping the original soundtrack. Use for /viral-remake.",
        "workflows": ["edit-sd-turbo-img2img", "video-ltxv-2b-image"],
        "steps": """\
1. Analyze first: `bash .claude/skills/viral-remake/scripts/run.sh --no-comfy module reference-analyzer --project <p> --set clip=/abs/viral.mp4`
   and summarise shots, pacing and motion energy for the user.
2. Remake: `... module viral-remake --project <p> --set clip=/abs/viral.mp4 --set character="your character/product description" --set style="..." --set max_shots=6`
Only remake content the user has the right to use.
""",
    },
    "product-video": {
        "desc": "Product photography and product videos: cut-out, new studio/lifestyle background, then an animated product shot with voiceover. Use for /product-video.",
        "workflows": ["background-removal-transparent", "image-sd-turbo", "video-ltxv-2b-image", "ads-qwen-image-edit-2511"],
        "steps": """\
1. Photo: `bash .claude/skills/product-video/scripts/run.sh module product-photography --project <p> --set image=/abs/product.jpg --set scene="marble podium, soft light"`
2. Motion: `... module image-to-video --project <p> --set image=<photo from step 1> --set prompt="slow orbit around the product, light sweep" --set seconds=3`
3. Voiceover (optional): `... --no-comfy module voice-generation --project <p> --set text="..."` then
   `... --no-comfy module video-editor --project <p> --set clips=<clip.mp4> --set music=<voice.wav>`
""",
    },
    "video-upscale": {
        "desc": "Upscale a video: SeedVR2 AI upscaler (GPU) or Lanczos + sharpening (CPU, non-AI). Use for /video-upscale.",
        "workflows": ["upscale-video-seedvr2", "upscale-image-seedvr2"],
        "steps": """\
- CPU (classic): `bash .claude/skills/video-upscale/scripts/run.sh --no-comfy module video-upscaler --project <p> --set video=/abs/in.mp4 --set scale=2`
- AI (SeedVR2, ~4 GB models, GPU recommended): add `--set mode=seedvr2`.
Say which mode was used: Lanczos is not AI upscaling.
""",
    },
    "telenovela": {
        "desc": "Telenovela-style dramatic short: melodramatic script with betrayal/revelation, dramatic close-ups and zooms, Spanish voices, subtitles. Use for /telenovela.",
        "workflows": ["image-sd-turbo", "video-ltxv-2b-image"],
        "plan": {"duration": 60, "aspect": "16:9", "style": "Latin American telenovela, dramatic soft lighting, glossy TV drama look, photorealistic"},
        "steps": """\
Write a telenovela plan (schema below): 2-3 characters with strong looks, a revelation ("¡Tú no eres mi hermana!"),
dramatic zoom-ins (`camera: "fast dramatic zoom in"`), reaction close-ups, a cliffhanger last scene.
Then: `bash .claude/skills/telenovela/scripts/run.sh director --plan <plan.json> --project <slug>`
""",
    },
    "grwm": {
        "desc": "GRWM (Get Ready With Me) vertical video: a creator getting ready step by step (skincare, makeup, outfit) with chatty voiceover and captions. Use for /grwm.",
        "workflows": ["image-sd-turbo", "video-ltxv-2b-image"],
        "plan": {"duration": 30, "aspect": "9:16", "style": "GRWM vlog, bathroom mirror, ring light, smartphone footage, natural skin"},
        "steps": """\
Write a GRWM plan: one creator, 5-6 steps (skincare, base, eyes, lips, outfit, final look), each scene a
step with first-person dialogue ("Primero, mi sérum favorito..."). Then:
`bash .claude/skills/grwm/scripts/run.sh director --plan <plan.json> --project <slug>`
""",
    },
    "tiktok-go": {
        "desc": "Fast 15-second vertical TikTok from an idea: 3-second hook, punchy beats, burned captions, 9:16 MP4. Use for /tiktok-go.",
        "workflows": ["image-sd-turbo", "video-ltxv-2b-image"],
        "plan": {"duration": 15, "aspect": "9:16", "style": "vibrant, high contrast, trending TikTok aesthetic, photorealistic"},
        "steps": """\
Write a 15 s plan with 3 scenes (hook 0-3 s with a question or bold claim, payoff, call to action).
Then `bash .claude/skills/tiktok-go/scripts/run.sh director --plan <plan.json> --project <slug>`
For a quick draft without a plan: `... director --idea "..." --duration 15 --aspect 9:16`.
""",
    },
}


def build():
    wf_dir = STUDIO / "workflows"
    for name, spec in SPECS.items():
        d = SKILLS / name
        if d.exists():
            shutil.rmtree(d)
        (d / "scripts").mkdir(parents=True)
        (d / "workflows").mkdir()
        run = d / "scripts" / "run.sh"
        run.write_text(RUN_SH)
        run.chmod(0o755)
        for w in spec["workflows"]:
            src = wf_dir / w / f"{w}.api.json"
            if src.exists():
                shutil.copy(src, d / "workflows" / src.name)
        cfg = {"skill": name, "workflows": spec["workflows"], "tier": "auto",
               "defaults": spec.get("plan", {}), "studio": "chuis-ai-studio"}
        (d / "config.json").write_text(json.dumps(cfg, indent=2))
        body = [f"---\nname: {name}\ndescription: {spec['desc']}\n---\n",
                f"# /{name}\n", spec["desc"].split(" Use ")[0] + ".\n",
                COMMON_PRE.format(name=name), "## Run\n", spec["steps"]]
        if "plan" in spec:
            body.append(DIRECTOR_PLAN.format(**spec["plan"]))
        body.append("\n## Files\n\n- `scripts/run.sh` – wrapper around `python -m chuis` (CHUIS_PYTHON overrides the interpreter)\n"
                    "- `config.json` – workflows and defaults\n- `workflows/` – copies of the ComfyUI API graphs this skill runs "
                    "(source of truth: `chuis-ai-studio/workflows/`)\n")
        (d / "SKILL.md").write_text("\n".join(body))
        (d / "README.md").write_text(f"# {name}\n\n{spec['desc']}\n\nSee SKILL.md. Generated by chuis-ai-studio/scripts/build_skills.py.\n")
        print("skill", name)


if __name__ == "__main__":
    build()
