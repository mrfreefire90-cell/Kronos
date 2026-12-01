"""Executes any of the 22 modules from a plain dict of parameters.

Used by the web server, the CLI and the Claude skills, so all three run the
same code paths."""
from __future__ import annotations

import shutil
from pathlib import Path
from typing import Any

from . import config, director, engine, media, projects
from .comfy_client import ComfyClient
from .modules import BY_ID

CAMERA_WORDS = {
    "static": "locked-off static camera", "dolly in": "slow dolly in", "dolly out": "slow dolly out",
    "pan left": "smooth pan left", "pan right": "smooth pan right", "orbit": "orbiting camera around the subject",
    "crane up": "crane shot rising up", "handheld": "handheld documentary camera",
}


def _seconds_to_frames(seconds: float, fps: int = 24) -> int:
    return max(9, int(round(float(seconds) * fps / 8)) * 8 + 1)


def _size(aspect: str, tier: str) -> tuple[int, int]:
    return (config.ASPECTS if tier == "pro" else config.ASPECTS_LITE)[aspect or "9:16"]


def run_module(module_id: str, p: dict[str, Any], project: str | None = None, tier: str | None = None,
               progress=print, client: ComfyClient | None = None) -> dict:
    if module_id not in BY_ID:
        raise KeyError(f"unknown module {module_id}; known: {', '.join(BY_ID)}")
    m = BY_ID[module_id]
    client = client or ComfyClient()
    needs_comfy = module_id not in ("voice-generation", "video-editor", "reference-analyzer", "asset-library") and \
        not (module_id == "video-upscaler" and p.get("mode", "lanczos") == "lanczos") and \
        not (module_id == "video-director" and p.get("plan_only"))
    tier = tier or (engine.tier_auto(client) if needs_comfy else "lite")
    proj = projects.create(project or module_id, module=module_id)
    seed = int(p.get("seed", -1) if p.get("seed") not in (None, "") else -1)
    aspect = p.get("aspect", "9:16")
    w, h = _size(aspect, tier)
    E = m["engines"]

    def wf(workflow_id, inputs, sub="images", name=None):
        return engine.run_workflow(workflow_id, inputs, proj, sub, client, progress, name)

    if module_id == "text-to-image":
        wid = engine.pick(E, tier)
        inp = {"prompt": p["prompt"], "seed": seed, "width": w if tier != "pro" else w, "height": h,
               "count": int(p.get("count", 1))}
        return wf(wid, inp)

    if module_id in ("image-to-image", "face-identity-lock"):
        wid = engine.pick(E, tier)
        image = p.get("image") or (proj / "characters" / f"{p.get('character')}.png")
        if tier == "pro":
            return wf(wid, {"image": str(image), "prompt": p["prompt"], "seed": seed})
        return wf(wid, {"image": str(image), "prompt": p["prompt"], "seed": seed, "width": w, "height": h,
                        "strength": float(p.get("strength", 0.55))})

    if module_id == "text-to-video":
        wid = engine.pick(E, tier)
        inp = {"prompt": p["prompt"], "seed": seed, "width": w, "height": h,
               "frames": _seconds_to_frames(p.get("seconds", 2))}
        return wf(wid, inp, "clips")

    if module_id == "image-to-video":
        wid = engine.pick(E, tier)
        key = "image" if tier != "pro" else "startFrame"
        inp = {key: p["image"], "prompt": p["prompt"], "seed": seed, "width": w, "height": h,
               "frames": _seconds_to_frames(p.get("seconds", 2))}
        return wf(wid, inp, "clips")

    if module_id == "motion-control":
        photo = p["photo"]
        if p.get("background"):  # put the character into the chosen set first (keeps identity + scenery)
            cut = wf("background-removal-transparent", {"image": photo}, "characters", "motion-cutout")
            photo = str(engine.composite_on_background(cut["outputs"][0], p["background"],
                                                       proj / "characters" / "motion_start_frame.png"))
        projects.add_reference(proj, p["clip"])
        return wf(E["pro"], {"photo": photo, "clip": p["clip"], "scene": p.get("scene", ""), "seed": seed}, "clips")

    if module_id == "character-swap":
        return wf(E["pro"], {"clip": p["clip"], "reference": p["reference"], "target": p.get("target", "person"),
                             "prompt": p.get("prompt", ""), "seed": seed}, "clips")

    if module_id == "background-replacement":
        cut = wf("background-removal-transparent", {"image": p["image"]}, "images", "cutout")
        bg = p.get("background")
        if not bg:
            r = run_module("text-to-image", {"prompt": p.get("background_prompt") or "clean studio backdrop",
                                             "aspect": aspect, "seed": seed}, proj.name, tier, progress, client)
            bg = r["outputs"][0]
        out = engine.composite_on_background(cut["outputs"][0], bg, proj / "images" / "background_replaced.png")
        return {"outputs": [str(out)], "cutout": cut["outputs"][0], "background": bg}

    if module_id == "body-identity-lock":
        return wf(E["pro"], {"person": p["person"], "clothes": p["clothes"], "prompt": p.get("prompt", ""), "seed": seed})

    if module_id == "lip-sync":
        audio = p.get("audio")
        if not audio:
            audio = str(media.tts(p["text"], proj / "audio" / "lipsync_voice.wav", p.get("voice", "es-mx-male")))
        return wf(E["pro"], {"photo": p["photo"], "audio": audio, "scene": p.get("scene", ""), "seed": seed}, "clips")

    if module_id == "voice-generation":
        out = media.tts(p["text"], proj / "audio" / f"voice_{projects.slug(p['text'][:24])}.wav",
                        p.get("voice", "es-mx-male"), float(p.get("speed", 1.0)))
        projects.log_job(proj, {"module": module_id, "outputs": [str(out)]})
        return {"outputs": [str(out)], "seconds_audio": media.duration(out)}

    if module_id == "video-upscaler":
        src = Path(p["video"])
        if p.get("mode", "lanczos") == "seedvr2":
            return wf(E["pro"], {"video": str(src), "scale": float(p.get("scale", 2)), "seed": seed}, "final")
        out = media.upscale_video_lanczos(src, proj / "final" / f"{src.stem}_x{p.get('scale', 2)}.mp4",
                                          float(p.get("scale", 2)))
        projects.log_job(proj, {"module": module_id, "outputs": [str(out)]})
        return {"outputs": [str(out)], "note": "lanczos (non-AI) upscale"}

    if module_id == "video-editor":
        clips = [c.strip() for c in (p["clips"] if isinstance(p["clips"], list) else p["clips"].split(",")) if c.strip()]
        W_, H_ = config.ASPECTS[aspect]
        out = media.concat(clips, proj / "final" / "edit.mp4", W_, H_, crossfade=float(p.get("crossfade", 0)))
        if p.get("music"):
            out = media.mix_music(out, p["music"], proj / "final" / "edit_music.mp4")
        projects.log_job(proj, {"module": module_id, "outputs": [str(out)]})
        return {"outputs": [str(out)], "duration": media.duration(out)}

    if module_id == "reference-analyzer":
        ref = projects.add_reference(proj, p["clip"])
        rep = media.analyze_reference(ref, proj / "references" / "analysis", float(p.get("threshold", 0.3)))
        return {"outputs": [str(proj / "references" / "analysis" / "analysis.json")], "analysis": rep}

    if module_id == "storyboard":
        plan = director.auto_plan(p["idea"], duration=int(p.get("scenes", 4)) * 5, aspect=aspect)
        plan["scenes"] = plan["scenes"][: int(p.get("scenes", 4))]
        d = director.Director(plan, proj, tier, client=client, progress=progress)
        engine.write_json(proj / "storyboard" / "plan.json", d.plan)
        director.write_script(d.plan, proj / "storyboard" / "script.md")
        d.characters()
        d.storyboard()
        return {"outputs": [d.report["steps"]["4-5 storyboard+images"]["sheet"]], **d.report}

    if module_id == "video-director":
        plan = p.get("plan") or director.auto_plan(p["idea"], int(p.get("duration", 15)), aspect,
                                                   p.get("style", "cinematic, photorealistic"), p.get("voice", "es-mx-male"))
        if p.get("plan_only"):
            engine.write_json(proj / "storyboard" / "plan.json", plan)
            return {"outputs": [str(proj / "storyboard" / "plan.json")], "plan": plan}
        rep = director.Director(plan, proj, tier, animate=p.get("animate", "ai"), client=client, progress=progress).run()
        return {"outputs": [rep["final"]], **rep}

    if module_id == "cinema-studio":
        prompt = (f"{p['prompt']}, {p.get('genre', 'drama')} film still, shot on {p.get('lens', '35mm')} lens, "
                  f"{p.get('lighting', 'golden hour')} lighting, {CAMERA_WORDS.get(p.get('camera', 'static'), '')}, "
                  f"anamorphic, film grain, color graded, cinematic composition")
        img = run_module("text-to-image", {"prompt": prompt, "aspect": aspect, "seed": seed}, proj.name, tier, progress, client)
        if p.get("output", "video") == "image":
            return img
        return run_module("image-to-video", {"image": img["outputs"][0], "prompt": prompt, "aspect": aspect,
                                             "seconds": p.get("seconds", 2), "seed": seed}, proj.name, tier, progress, client)

    if module_id == "ugc-studio":
        product = p.get("product", "el producto")
        script = p.get("script") or (f"¡Tienen que probar {product}! Lo uso todos los días y cambió mi rutina. "
                                     f"Se ve increíble y funciona de verdad. Link en mi perfil.")
        sentences = [s.strip() for s in script.replace("!", "!|").replace(".", ".|").replace("?", "?|").split("|") if s.strip()]
        n = max(1, min(len(sentences), 6))
        per = float(p.get("seconds", 15)) / n
        plan = {"title": f"UGC {product}", "aspect": aspect, "duration": float(p.get("seconds", 15)),
                "style": "authentic UGC smartphone video, natural light, vertical selfie framing",
                "voice": p.get("voice", "es-ar-female"),
                "characters": [{"id": "creator", "name": "Creator", "voice": p.get("voice", "es-ar-female"), "seed": 2024,
                                "look": p.get("creator", "friendly young woman content creator, casual outfit")}],
                "locations": [{"id": "home", "look": "bright modern apartment"}],
                "scenes": [{"id": i + 1, "duration": per, "location": "home", "characters": ["creator"],
                            "shot": "selfie medium close-up" if i % 2 == 0 else "close-up of hands holding " + product,
                            "camera": "handheld", "action": f"talking to camera about {product}",
                            "dialogue": [{"character": "creator", "line": sentences[i] if i < len(sentences) else ""}]}
                           for i in range(n)]}
        for s in plan["scenes"]:
            s["dialogue"] = [d for d in s["dialogue"] if d["line"]]
        if p.get("image"):
            projects.add_reference(proj, p["image"])
        rep = director.Director(plan, proj, tier, animate=p.get("animate", "ai"), client=client, progress=progress).run()
        return {"outputs": [rep["final"]], **rep}

    if module_id == "viral-remake":
        ref = projects.add_reference(proj, p["clip"])
        rep = media.analyze_reference(ref, proj / "references" / "analysis")
        shots = rep["shots"][: int(p.get("max_shots", 6))]
        scenes = []
        for s in shots:
            # restyle each original keyframe with the user's character, keeping the composition
            scenes.append({"id": s["index"], "duration": max(1.0, s["duration"]), "characters": [],
                           "shot": "same framing as reference", "camera": "match reference motion",
                           "action": f"{p.get('character', '')}", "visual": p.get("character", ""), "keyframe": s["keyframe"]})
        for s in scenes:
            r = wf(engine.pick(BY_ID["image-to-image"]["engines"], tier),
                   {"image": s["keyframe"], "prompt": f"{p.get('character', '')}, {p.get('style', 'cinematic')}",
                    "seed": 77 + s["id"], **({"width": w, "height": h, "strength": 0.6} if tier != "pro" else {})},
                   "images", f"scene_{s['id']:02d}")
            shutil.copy(r["outputs"][0], proj / "images" / f"scene_{s['id']:02d}.png")
        plan = {"title": f"remake {Path(p['clip']).stem}", "aspect": aspect, "style": p.get("style", "cinematic"),
                "characters": [], "locations": [], "scenes": scenes, "duration": sum(s["duration"] for s in scenes)}
        d = director.Director(plan, proj, tier, animate=p.get("animate", "ai"), client=client, progress=progress)
        clips = d.animate_scenes()
        files = d.lip_sync_and_assemble(clips, {s["id"]: None for s in scenes})
        final = d.edit(files)
        if media.has_audio(ref):  # keep the original soundtrack, like the reference
            final = media.mix_music(final, ref, proj / "final" / "remake_with_original_audio.mp4", music_db=0)
        return {"outputs": [str(final)], "analysis": rep}

    if module_id == "product-photography":
        if tier == "pro":
            return wf(E["pro"], {"prompt": p.get("scene", ""), "reference1": p["image"], "seed": seed})
        return run_module("background-replacement", {"image": p["image"], "background_prompt":
                                                      f"{p.get('scene', '')}, empty product display, professional product photography, no objects",
                                                      "aspect": aspect, "seed": seed}, proj.name, tier, progress, client)

    if module_id == "ai-influencer":
        desc = p["description"]
        name = projects.slug(p.get("name") or "influencer")
        base_seed = seed if seed >= 0 else 9090
        looks = ["front portrait, studio light", "full body, street style fashion shoot",
                 "selfie in a cafe, natural light", "beach at sunset, candid", "gym mirror selfie",
                 "red carpet event, flash photography"][: int(p.get("looks", 4))]
        outs = []
        for i, look in enumerate(looks):
            r = wf(engine.pick(E, tier) if tier != "pro" else "image-z-image-turbo",
                   {"prompt": f"photo of {desc}, {look}, consistent face, high detail", "seed": base_seed,
                    "width": w, "height": h}, "characters", f"{name}_look{i + 1}")
            outs += r["outputs"]
        sheet = director.contact_sheet([Path(o) for o in outs], proj / "characters" / f"{name}_sheet.jpg", looks, cols=len(outs))
        return {"outputs": [str(sheet)] + outs}

    if module_id == "asset-library":
        return {"projects": projects.list_all()}

    raise NotImplementedError(module_id)
