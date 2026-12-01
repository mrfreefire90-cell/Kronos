"""Video Director: idea -> story -> script -> characters -> storyboard -> images ->
animated clips -> voices -> lip sync -> edit -> final MP4.

The *plan* (story, script, characters, scenes) is a JSON document. Inside Claude
Code the /video-director skill has Claude write it (Claude is the writer);
without Claude, ``auto_plan`` builds a structured plan from a template, or from a
local Ollama model when CHUIS_LLM=ollama.

Rules kept by ``run``:
  * every storyboard frame is an independent image, and every scene is animated
    on its own (never one video containing all frames);
  * scenes longer than the model's clip limit are split into chained clips
    (each continues from the previous clip's last frame);
  * continuity: one fixed descriptor + seed per character and per location is
    reused in every prompt; the character sheet is the reference image for the
    pro (Qwen-Image-Edit) path.
"""
from __future__ import annotations

import json
import math
import os
import shutil
import time
import urllib.request
from pathlib import Path
from typing import Any

from . import config, engine, media, projects
from .comfy_client import ComfyClient

DURATIONS = (15, 30, 60, 78, 90)
LITE_CLIP_SECONDS = float(os.environ.get("CHUIS_LITE_CLIP_SECONDS", "2"))
PRO_CLIP_SECONDS = 5.0
FPS = 24
XFADE = 0.25


# ------------------------------------------------------------------ planning
def scene_count(duration: int) -> int:
    return {15: 3, 30: 5, 60: 8, 78: 10, 90: 12}.get(int(duration), max(1, round(duration / 6)))


def auto_plan(idea: str, duration: int = 15, aspect: str = "9:16", style: str = "cinematic, photorealistic",
              voice: str = "es-mx-male", language: str = "es") -> dict:
    """Template planner (no LLM): a 5-beat structure filled with the idea.

    Good enough to drive the pipeline; for real writing use Claude via the
    /video-director skill (it writes the same JSON) or CHUIS_LLM=ollama."""
    if os.environ.get("CHUIS_LLM") == "ollama":
        try:
            return _ollama_plan(idea, duration, aspect, style, voice, language)
        except Exception as e:  # fall back to the template, but say so in the plan
            note = f"ollama failed: {e}"
        else:
            note = ""
    else:
        note = "template plan (no LLM). Edit plan.json or let Claude write it via /video-director."
    n = scene_count(duration)
    beats = ["hook", "setup", "conflict", "turn", "climax", "resolution", "tag"]
    beat_lines = {
        "hook": ("Primer plano impactante que presenta el mundo de la historia.", "extreme close-up", "slow dolly in"),
        "setup": ("Presentamos al protagonista en su entorno.", "medium shot", "static"),
        "conflict": ("Aparece el problema que cambia todo.", "medium close-up", "handheld"),
        "turn": ("El protagonista toma una decisión.", "close-up", "slow push in"),
        "climax": ("Momento de máxima tensión.", "wide shot", "orbit"),
        "resolution": ("La historia se resuelve.", "medium shot", "crane up"),
        "tag": ("Imagen final memorable.", "wide shot", "dolly out"),
    }
    middle = ["setup", "conflict", "turn", "climax"]
    if n == 1:
        seq = ["hook"]
    elif n == 2:
        seq = ["hook", "resolution"]
    elif n == 3:
        seq = ["hook", "conflict", "resolution"]
    else:  # hook, then the middle beats stretched over n-2 scenes, then resolution
        seq = ["hook"] + [middle[int(i * len(middle) / (n - 2))] for i in range(n - 2)] + ["resolution"]
    per = round(duration / n, 2)
    scenes = []
    for i, beat in enumerate(seq, 1):
        action, shot, cam = beat_lines[beat]
        scenes.append({
            "id": i, "beat": beat, "duration": per, "location": "main", "characters": ["lead"],
            "shot": shot, "camera": cam, "action": f"{action} ({idea})",
            "visual": f"{idea}, {beat} moment",
            "narration": f"Escena {i}: {action}" if language == "es" else f"Scene {i}: {action}",
            "dialogue": [],
        })
    return {
        "title": idea[:60], "idea": idea, "duration": int(duration), "aspect": aspect, "style": style,
        "language": language, "voice": voice, "planner": note,
        "logline": idea,
        "characters": [{"id": "lead", "name": "Protagonista", "look": f"main character of: {idea}",
                        "voice": voice, "seed": 1234}],
        "locations": [{"id": "main", "look": f"setting of: {idea}", "seed": 4321}],
        "scenes": scenes,
    }


def _ollama_plan(idea, duration, aspect, style, voice, language) -> dict:
    model = os.environ.get("CHUIS_OLLAMA_MODEL", "qwen2.5:7b")
    schema_hint = json.dumps(auto_plan.__doc__)
    prompt = (f"Write a short-film plan as JSON for this idea: {idea!r}. Total duration {duration}s split into "
              f"{scene_count(duration)} scenes. Keys: title, logline, characters[{{id,name,look,voice,seed}}], "
              f"locations[{{id,look,seed}}], scenes[{{id,duration,location,characters,shot,camera,action,visual,"
              f"narration,dialogue[{{character,line}}]}}]. Language for narration/dialogue: {language}. "
              f"'look' must be a precise visual description (age, face, hair, outfit). JSON only.")
    req = urllib.request.Request("http://127.0.0.1:11434/api/generate", method="POST",
                                 data=json.dumps({"model": model, "prompt": prompt, "format": "json",
                                                  "stream": False}).encode(),
                                 headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=600) as r:
        plan = json.loads(json.loads(r.read())["response"])
    plan.update({"idea": idea, "duration": int(duration), "aspect": aspect, "style": style, "voice": voice,
                 "language": language, "planner": f"ollama:{model}"})
    del schema_hint
    return validate(plan)


def validate(plan: dict) -> dict:
    """Normalise a plan written by Claude, Ollama or by hand."""
    plan.setdefault("aspect", "9:16")
    plan.setdefault("style", "cinematic, photorealistic")
    plan.setdefault("voice", "es-mx-male")
    plan.setdefault("language", "es")
    if plan["aspect"] not in config.ASPECTS:
        raise ValueError(f"aspect must be one of {list(config.ASPECTS)}")
    chars = {c["id"]: c for c in plan.get("characters", [])}
    for i, c in enumerate(plan.get("characters", [])):
        c.setdefault("seed", 1000 + i * 17)
        c.setdefault("voice", plan["voice"])
    for i, loc in enumerate(plan.get("locations", [])):
        loc.setdefault("seed", 5000 + i * 31)
    if not plan.get("scenes"):
        raise ValueError("plan has no scenes")
    total = plan.get("duration") or sum(float(s.get("duration", 5)) for s in plan["scenes"])
    plan["duration"] = total
    for i, s in enumerate(plan["scenes"], 1):
        s.setdefault("id", i)
        s.setdefault("duration", round(total / len(plan["scenes"]), 2))
        s.setdefault("characters", [])
        s.setdefault("dialogue", [])
        for cid in s["characters"]:
            if cid not in chars:
                raise ValueError(f"scene {s['id']} uses unknown character '{cid}'")
    return plan


def write_script(plan: dict, dst: Path) -> Path:
    chars = {c["id"]: c for c in plan.get("characters", [])}
    lines = [f"# {plan.get('title', 'Sin título')}", "", f"**Logline:** {plan.get('logline', plan.get('idea', ''))}", "",
             f"Duración: {plan['duration']} s · Formato: {plan['aspect']} · Estilo: {plan['style']}", "", "## Personajes", ""]
    for c in plan.get("characters", []):
        lines.append(f"- **{c.get('name', c['id'])}** — {c['look']} (voz: {c.get('voice')}, seed {c['seed']})")
    lines += ["", "## Guion", ""]
    for s in plan["scenes"]:
        lines.append(f"### Escena {s['id']} — {s.get('shot', '')}, {s.get('camera', '')} ({s['duration']} s)")
        lines.append(f"*{s.get('action', '')}*")
        if s.get("narration"):
            lines.append(f"> NARRADOR: {s['narration']}")
        for d in s.get("dialogue", []):
            lines.append(f"> **{chars.get(d['character'], {}).get('name', d['character']).upper()}:** {d['line']}")
        lines.append("")
    dst.write_text("\n".join(lines), encoding="utf-8")
    return dst


# ----------------------------------------------------------------- prompts
def character_prompt(plan: dict, c: dict) -> str:
    return (f"character reference sheet portrait, {c['look']}, neutral background, front view, full face visible, "
            f"sharp focus, {plan['style']}")


def scene_prompt(plan: dict, s: dict) -> str:
    chars = {c["id"]: c for c in plan.get("characters", [])}
    locs = {loc["id"]: loc for loc in plan.get("locations", [])}
    who = "; ".join(chars[c]["look"] for c in s.get("characters", []) if c in chars)
    where = locs.get(s.get("location"), {}).get("look", "")
    parts = [s.get("shot", ""), who, s.get("visual") or s.get("action", ""), where, plan["style"]]
    return ", ".join(p for p in parts if p)


def motion_prompt(plan: dict, s: dict) -> str:
    return f"{s.get('action', '')}. Camera: {s.get('camera', 'static')}. {plan['style']}, natural motion, consistent face and outfit"


# --------------------------------------------------------------------- run
class Director:
    def __init__(self, plan: dict, project: str | Path | None = None, tier: str | None = None,
                 animate: str = "ai", client: ComfyClient | None = None, progress=print, lipsync: bool = True):
        self.plan = validate(plan)
        self.client = client or ComfyClient()
        self.tier = tier or engine.tier_auto(self.client)
        self.animate = animate
        self.lipsync = lipsync
        self.progress = progress
        name = project or self.plan.get("title") or "video-director"
        self.proj = project if isinstance(project, Path) else projects.create(str(name), kind="video-director")
        aspects = config.ASPECTS if self.tier == "pro" else config.ASPECTS_LITE
        self.w, self.h = aspects[self.plan["aspect"]]
        self.out_w, self.out_h = config.ASPECTS[self.plan["aspect"]]
        self.report: dict[str, Any] = {"tier": self.tier, "animate": animate, "steps": {}, "warnings": []}

    def log(self, msg: str) -> None:
        self.progress(f"[director] {msg}")

    def run(self) -> dict:
        t0 = time.time()
        p = self.proj
        engine.write_json(p / "storyboard" / "plan.json", self.plan)
        write_script(self.plan, p / "storyboard" / "script.md")
        self.report["steps"]["1-2 story+script"] = str(p / "storyboard" / "script.md")
        self.characters()
        self.storyboard()
        clips = self.animate_scenes()
        audio = self.voices()
        scene_files = self.lip_sync_and_assemble(clips, audio)
        final = self.edit(scene_files)
        self.report["final"] = str(final)
        self.report["seconds"] = round(time.time() - t0, 1)
        engine.write_json(p / "final" / "report.json", self.report)
        self.log(f"done in {self.report['seconds']} s -> {final}")
        return self.report

    # 3. characters ---------------------------------------------------------
    def characters(self) -> None:
        wf = "image-sd-turbo" if self.tier != "pro" else "image-z-image-turbo"
        out = {}
        for c in self.plan.get("characters", []):
            dst = self.proj / "characters" / f"{c['id']}.png"
            if dst.exists():
                out[c["id"]] = str(dst)
                continue
            self.log(f"character sheet: {c.get('name', c['id'])}")
            w, h = (512, 512) if self.tier != "pro" else (1024, 1024)
            r = engine.run_workflow(wf, {"prompt": character_prompt(self.plan, c), "seed": c["seed"],
                                         "width": w, "height": h}, self.proj, "characters",
                                    self.client, self.progress, name=f"character-{c['id']}")
            shutil.copy(r["outputs"][0], dst)
            out[c["id"]] = str(dst)
        self.report["steps"]["3 characters"] = out

    # 4-5. storyboard + independent images ----------------------------------
    def storyboard(self) -> None:
        frames = []
        for s in self.plan["scenes"]:
            dst = self.proj / "images" / f"scene_{s['id']:02d}.png"
            if not dst.exists():
                self.log(f"storyboard frame {s['id']}/{len(self.plan['scenes'])}")
                # same seed for every frame of a character: with identical descriptors it keeps faces closer
                seed = sum(c["seed"] for c in self.plan.get("characters", []) if c["id"] in s.get("characters", [])) \
                    or (5000 + s["id"])
                if self.tier == "pro" and s.get("characters"):
                    ref = self.proj / "characters" / f"{s['characters'][0]}.png"
                    r = engine.run_workflow("edit-qwen-image-edit-2511",
                                            {"image": str(ref), "prompt": scene_prompt(self.plan, s), "seed": seed},
                                            self.proj, "images", self.client, self.progress, name=f"scene_{s['id']:02d}")
                else:
                    r = engine.run_workflow("image-sd-turbo", {"prompt": scene_prompt(self.plan, s), "seed": seed,
                                                               "width": self.w, "height": self.h, "steps": 2},
                                            self.proj, "images", self.client, self.progress, name=f"scene_{s['id']:02d}")
                if Path(r["outputs"][0]) != dst:
                    shutil.move(r["outputs"][0], dst)
            frames.append(dst)
        sheet = self.proj / "storyboard" / "storyboard.jpg"
        contact_sheet(frames, sheet, [f"{s['id']}. {s.get('shot', '')}" for s in self.plan["scenes"]])
        self.report["steps"]["4-5 storyboard+images"] = {"sheet": str(sheet), "frames": [str(f) for f in frames]}

    # 6. animate each scene independently ------------------------------------
    def animate_scenes(self) -> dict[int, list[Path]]:
        clip_max = PRO_CLIP_SECONDS if self.tier == "pro" else LITE_CLIP_SECONDS
        out: dict[int, list[Path]] = {}
        for s in self.plan["scenes"]:
            img = self.proj / "images" / f"scene_{s['id']:02d}.png"
            n = max(1, math.ceil(float(s["duration"]) / clip_max - 1e-6))
            seg = float(s["duration"]) / n
            clips = []
            start = img
            for k in range(n):
                dst = self.proj / "clips" / f"scene_{s['id']:02d}_{k + 1:02d}.mp4"
                if not dst.exists():
                    if self.animate == "kenburns":
                        media.still_to_clip(start, dst, seg, self.w, self.h, FPS)
                    else:
                        self.log(f"animating scene {s['id']} clip {k + 1}/{n} ({seg:.2f} s)")
                        frames = int(round(seg * FPS / 8)) * 8 + 1
                        wf = "video-ltxv-2b-image" if self.tier != "pro" else "video-ltx-2-5-start-frame"
                        inputs = ({"image": str(start), "prompt": motion_prompt(self.plan, s), "width": self.w,
                                   "height": self.h, "frames": max(9, frames), "seed": 100 + s["id"] * 10 + k}
                                  if self.tier != "pro" else
                                  {"startFrame": str(start), "prompt": motion_prompt(self.plan, s),
                                   "width": self.w, "height": self.h, "frames": max(9, frames), "seed": 100 + s["id"]})
                        r = engine.run_workflow(wf, inputs, self.proj, "clips", self.client, self.progress,
                                                name=f"scene_{s['id']:02d}_{k + 1:02d}")
                        shutil.move(r["outputs"][0], dst)
                clips.append(dst)
                if k + 1 < n:  # chain: next clip starts where this one ends
                    start = media.last_frame(dst, self.proj / "clips" / f"scene_{s['id']:02d}_{k + 1:02d}_last.png")
            out[s["id"]] = clips
        if self.animate == "kenburns":
            self.report["warnings"].append("animate=kenburns: clips are camera moves over stills, not AI motion")
        self.report["steps"]["6 clips"] = {k: [str(c) for c in v] for k, v in out.items()}
        return out

    # 7. voices ----------------------------------------------------------------
    def voices(self) -> dict[int, Path | None]:
        chars = {c["id"]: c for c in self.plan.get("characters", [])}
        out: dict[int, Path | None] = {}
        self.cues: list[tuple[int, str]] = []
        for s in self.plan["scenes"]:
            parts = []
            for j, d in enumerate(s.get("dialogue", [])):
                v = chars.get(d["character"], {}).get("voice", self.plan["voice"])
                parts.append(media.tts(d["line"], self.proj / "audio" / f"scene_{s['id']:02d}_line{j + 1}.wav", v))
                self.cues.append((s["id"], d["line"]))
            if s.get("narration"):
                parts.append(media.tts(s["narration"], self.proj / "audio" / f"scene_{s['id']:02d}_narration.wav",
                                       self.plan["voice"]))
                self.cues.append((s["id"], s["narration"]))
            if not parts:
                out[s["id"]] = None
                continue
            dst = self.proj / "audio" / f"scene_{s['id']:02d}.wav"
            if len(parts) == 1:
                shutil.copy(parts[0], dst)
            else:
                lst = self.proj / "audio" / f"scene_{s['id']:02d}_list.txt"
                lst.write_text("".join(f"file '{p.resolve()}'\n" for p in parts))
                media.ffmpeg("-f", "concat", "-safe", "0", "-i", str(lst), "-c", "copy", str(dst))
            out[s["id"]] = dst
        self.report["steps"]["7 voices"] = {k: str(v) if v else None for k, v in out.items()}
        return out

    # 8-9. lip sync + per-scene assembly ------------------------------------
    def lip_sync_and_assemble(self, clips: dict[int, list[Path]], audio: dict[int, Path | None]) -> list[Path]:
        done = []
        lipsync_report = {}
        for s in self.plan["scenes"]:
            sid = s["id"]
            joined = self.proj / "clips" / f"scene_{sid:02d}_joined.mp4"
            media.concat(clips[sid], joined, self.w, self.h, FPS) if len(clips[sid]) > 1 else \
                media.fit_aspect(clips[sid][0], joined, self.w, self.h, FPS)
            a = audio.get(sid)
            if a and s.get("dialogue") and self.lipsync:
                if self.tier == "pro":
                    self.log(f"lip sync scene {sid}")
                    img = self.proj / "images" / f"scene_{sid:02d}.png"
                    r = engine.run_workflow("lipsync-photo-ltx-2-3", {"photo": str(img), "audio": str(a),
                                                                      "scene": s.get("action", ""), "seed": sid},
                                            self.proj, "clips", self.client, self.progress, name=f"scene_{sid:02d}_lipsync")
                    joined = Path(r["outputs"][0])
                    lipsync_report[sid] = "ltx-2.3 lipsync"
                else:
                    lipsync_report[sid] = "skipped: lip sync needs the pro tier (GPU ~48 GB); voice is laid over the clip"
            target = float(s["duration"])
            if len(self.plan["scenes"]) > 1 and s is not self.plan["scenes"][-1]:
                target += XFADE  # the crossfade eats this much of every scene but the last
            fitted = self.proj / "clips" / f"scene_{sid:02d}_fit.mp4"
            if a:
                target = max(target, media.duration(a))
            if abs(media.duration(joined) - target) > 0.05:
                media.retime(joined, fitted, target)
            else:
                shutil.copy(joined, fitted)
            scene_out = self.proj / "clips" / f"scene_{sid:02d}_final.mp4"
            if a:
                media.mux_audio(fitted, a, scene_out)
            else:
                media.ensure_audio(fitted, scene_out)
            done.append(scene_out)
        self.report["steps"]["8 lipsync"] = lipsync_report or "no dialogue lines"
        return done

    # 9-10. edit + export ---------------------------------------------------------
    def edit(self, scene_files: list[Path]) -> Path:
        name = projects.slug(self.plan.get("title", "video"))
        rough = self.proj / "final" / f"{name}_nosubs.mp4"
        media.concat(scene_files, rough, self.out_w, self.out_h, FPS, crossfade=XFADE if len(scene_files) > 1 else 0)
        # subtitles from narration/dialogue, timed per scene
        cues, t = [], 0.0
        for s, f in zip(self.plan["scenes"], scene_files):
            d = media.duration(f)
            lines = [txt for sid, txt in getattr(self, "cues", []) if sid == s["id"]]
            if lines:
                step = d / len(lines)
                for i, txt in enumerate(lines):
                    cues.append((t + i * step, t + (i + 1) * step - 0.05, txt))
            t += d - (XFADE if len(scene_files) > 1 else 0)
        final = self.proj / "final" / f"{name}.mp4"
        if cues:
            srt = media.write_srt(cues, self.proj / "final" / f"{name}.srt")
            media.burn_subtitles(rough, srt, final, font_size=12 if self.plan["aspect"] == "9:16" else 18)
        else:
            shutil.copy(rough, final)
        self.report["steps"]["9-10 edit+export"] = {"final": str(final), "duration": media.duration(final)}
        return final


def contact_sheet(frames: list[Path], dst: Path, labels: list[str] | None = None, cols: int = 4) -> Path:
    from PIL import Image, ImageDraw

    ims = [Image.open(f).convert("RGB") for f in frames]
    tw = 320
    th = int(ims[0].height * tw / ims[0].width)
    rows = math.ceil(len(ims) / cols)
    sheet = Image.new("RGB", (cols * (tw + 10) + 10, rows * (th + 34) + 10), (18, 18, 22))
    draw = ImageDraw.Draw(sheet)
    for i, im in enumerate(ims):
        x, y = 10 + (i % cols) * (tw + 10), 10 + (i // cols) * (th + 34)
        sheet.paste(im.resize((tw, th)), (x, y))
        draw.text((x, y + th + 6), (labels[i] if labels else str(i + 1))[:48], fill=(230, 230, 230))
    sheet.save(dst, quality=90)
    return dst
