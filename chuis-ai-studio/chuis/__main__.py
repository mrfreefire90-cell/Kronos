"""CHUIS AI STUDIO command line.

  python -m chuis doctor
  python -m chuis modules
  python -m chuis workflows [--tier lite]
  python -m chuis module <module-id> --project NAME --set key=value ... [--tier lite|pro]
  python -m chuis workflow <workflow-id> --project NAME --set key=value ... [--sub images]
  python -m chuis director --idea "..." --duration 30 --aspect 9:16 [--plan plan.json] [--animate ai|kenburns]
  python -m chuis plan --idea "..." --duration 30 --aspect 9:16 --out plan.json
  python -m chuis status <prompt_id> | cancel <prompt_id> | queue | free
  python -m chuis projects
  python -m chuis serve [--port 7860]
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

from . import director, hardware, modules, projects, studio
from . import workflows as W
from .comfy_client import ComfyClient


def _kv(pairs: list[str] | None) -> dict:
    out = {}
    for kv in pairs or []:
        k, _, v = kv.partition("=")
        try:
            out[k] = json.loads(v)
        except json.JSONDecodeError:
            out[k] = v
    return out


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(prog="chuis", description="CHUIS AI STUDIO")
    sub = ap.add_subparsers(dest="cmd", required=True)
    sub.add_parser("doctor")
    sub.add_parser("modules")
    s = sub.add_parser("workflows"); s.add_argument("--tier")
    for name in ("module", "workflow"):
        s = sub.add_parser(name)
        s.add_argument("id")
        s.add_argument("--project")
        s.add_argument("--set", action="append", metavar="KEY=VALUE")
        s.add_argument("--tier", choices=["lite", "pro"])
        s.add_argument("--sub", default="images")
    for name in ("director", "plan"):
        s = sub.add_parser(name)
        s.add_argument("--idea")
        s.add_argument("--plan", help="plan.json written by Claude or by hand")
        s.add_argument("--duration", type=int, default=15, choices=director.DURATIONS)
        s.add_argument("--aspect", default="9:16", choices=["9:16", "16:9", "1:1"])
        s.add_argument("--style", default="cinematic, photorealistic")
        s.add_argument("--voice", default="es-mx-male")
        s.add_argument("--project")
        s.add_argument("--tier", choices=["lite", "pro"])
        s.add_argument("--animate", default="ai", choices=["ai", "kenburns"])
        s.add_argument("--no-lipsync", action="store_true")
        s.add_argument("--out")
    for name in ("status", "cancel"):
        s = sub.add_parser(name); s.add_argument("prompt_id")
    sub.add_parser("queue")
    sub.add_parser("free")
    sub.add_parser("projects")
    s = sub.add_parser("serve"); s.add_argument("--port", type=int, default=7860); s.add_argument("--host", default="127.0.0.1")
    a = ap.parse_args(argv)
    c = ComfyClient()

    if a.cmd == "doctor":
        hw = hardware.detect()
        up = c.is_up()
        rep = {"hardware": hw, "comfyui": {"url": c.base_url, "up": up}}
        if up:
            st = c.system_stats()
            rep["comfyui"]["version"] = st["system"].get("comfyui_version")
            rep["comfyui"]["devices"] = [{k: d.get(k) for k in ("name", "type", "vram_total")} for d in st.get("devices", [])]
            have = {f: c.list_models(f) for f in ("checkpoints", "diffusion_models", "text_encoders", "vae", "loras")}
            ready = []
            for wf in W.load_all().values():
                files = set(sum(have.values(), []))
                miss = [m for m in wf.models if m not in files]
                ready.append({"workflow": wf.id, "tier": wf.tier, "missing_models": miss})
            rep["workflows_ready"] = [r["workflow"] for r in ready if not r["missing_models"]]
            rep["workflows_missing_models"] = {r["workflow"]: r["missing_models"] for r in ready if r["missing_models"]}
        print(json.dumps(rep, indent=2))
        return 0
    if a.cmd == "modules":
        for m in modules.MODULES:
            print(f"{m['num']:02d} {m['id']:<24} {m['status']:<9} {json.dumps(m['engines'])}")
        return 0
    if a.cmd == "workflows":
        for wf in W.load_all().values():
            if a.tier and wf.tier != a.tier:
                continue
            print(f"{wf.id:<40} {wf.tier:<5} {wf.media_type:<6} vram~{wf.min_vram_gb} GB  inputs={list(wf.inputs)}")
        return 0
    if a.cmd == "module":
        res = studio.run_module(a.id, _kv(a.set), a.project, a.tier)
        print(json.dumps(res, indent=2, ensure_ascii=False, default=str))
        return 0
    if a.cmd == "workflow":
        from . import engine
        res = engine.run_workflow(a.id, _kv(a.set), a.project or "scratch", a.sub, c, print)
        print(json.dumps(res, indent=2))
        return 0
    if a.cmd in ("director", "plan"):
        if a.plan:
            plan = json.loads(Path(a.plan).read_text())
        elif a.idea:
            plan = director.auto_plan(a.idea, a.duration, a.aspect, a.style, a.voice)
        else:
            print("--idea or --plan is required", file=sys.stderr)
            return 2
        if a.cmd == "plan":
            out = Path(a.out or "plan.json")
            out.write_text(json.dumps(director.validate(plan), indent=2, ensure_ascii=False))
            print(out)
            return 0
        proj = projects.create(a.project or plan.get("title") or a.idea or "video", kind="video-director")
        rep = director.Director(plan, proj, a.tier, a.animate, c, print, lipsync=not a.no_lipsync).run()
        print(json.dumps(rep, indent=2, ensure_ascii=False, default=str))
        return 0
    if a.cmd == "status":
        print(json.dumps(c.status(a.prompt_id), indent=2)); return 0
    if a.cmd == "cancel":
        print(json.dumps(c.cancel(a.prompt_id))); return 0
    if a.cmd == "queue":
        q = c.queue()
        print(json.dumps({"running": [i[1] for i in q["queue_running"]], "pending": [i[1] for i in q["queue_pending"]]}))
        return 0
    if a.cmd == "free":
        c.free(); print("freed"); return 0
    if a.cmd == "projects":
        print(json.dumps(projects.list_all(), indent=2, ensure_ascii=False)); return 0
    if a.cmd == "serve":
        import uvicorn
        uvicorn.run("chuis.server:app", host=a.host, port=a.port)
        return 0
    return 1


if __name__ == "__main__":
    sys.exit(main())
