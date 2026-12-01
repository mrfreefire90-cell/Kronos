"""FastAPI backend + static web UI for CHUIS AI STUDIO.

Run:  python -m chuis serve   (http://127.0.0.1:7860)
"""
from __future__ import annotations

import shutil
import threading
import time
import traceback
import uuid
from pathlib import Path

from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from . import config, hardware, modules, projects, studio
from . import workflows as W
from .comfy_client import ComfyClient

app = FastAPI(title="CHUIS AI STUDIO", version="1.0.0")
JOBS: dict[str, dict] = {}
UPLOADS = config.STUDIO_ROOT / "uploads"
FRONTEND = config.STUDIO_ROOT / "frontend"
_lock = threading.Lock()  # one generation at a time: ComfyUI runs one graph at a time anyway


@app.get("/api/system")
def system():
    c = ComfyClient(timeout=5)
    up = c.is_up()
    return {"hardware": hardware.detect(), "comfyui": {"url": c.base_url, "up": up,
            "stats": c.system_stats() if up else None}}


@app.get("/api/modules")
def list_modules():
    return modules.MODULES


@app.get("/api/workflows")
def list_workflows():
    return [w.to_dict() for w in W.load_all().values()]


@app.post("/api/upload")
async def upload(file: UploadFile = File(...)):
    UPLOADS.mkdir(parents=True, exist_ok=True)
    safe = Path(file.filename or "upload").name
    dst = UPLOADS / f"{uuid.uuid4().hex[:8]}_{safe}"
    with dst.open("wb") as f:
        shutil.copyfileobj(file.file, f)
    return {"path": str(dst), "name": safe}


def _worker(job_id: str, module_id: str, params: dict, project: str | None, tier: str | None):
    job = JOBS[job_id]

    def progress(msg: str):
        job["log"].append(f"{time.strftime('%H:%M:%S')} {msg}")

    with _lock:
        job["state"] = "running"
        try:
            job["result"] = studio.run_module(module_id, params, project, tier, progress)
            job["state"] = "done"
        except Exception as e:  # surface the real error to the UI
            job["state"] = "error"
            job["error"] = f"{type(e).__name__}: {e}"
            job["log"].append(traceback.format_exc()[-2000:])
    job["finished"] = time.time()


@app.post("/api/run/{module_id}")
def run(module_id: str, body: dict):
    if module_id not in modules.BY_ID:
        raise HTTPException(404, f"unknown module {module_id}")
    job_id = uuid.uuid4().hex[:12]
    JOBS[job_id] = {"id": job_id, "module": module_id, "state": "queued", "log": [], "created": time.time(),
                    "params": body.get("params", {}), "project": body.get("project")}
    threading.Thread(target=_worker, args=(job_id, module_id, body.get("params", {}), body.get("project"),
                                           body.get("tier")), daemon=True).start()
    return {"job_id": job_id}


@app.get("/api/jobs")
def jobs():
    return sorted(JOBS.values(), key=lambda j: -j["created"])


@app.get("/api/jobs/{job_id}")
def job(job_id: str):
    if job_id not in JOBS:
        raise HTTPException(404)
    return JOBS[job_id]


@app.post("/api/jobs/{job_id}/cancel")
def cancel(job_id: str):
    """Interrupts whatever ComfyUI is running (the studio runs one job at a time)."""
    c = ComfyClient()
    q = c.queue()
    for item in q.get("queue_running", []):
        c.cancel(item[1])
    for item in q.get("queue_pending", []):
        c.cancel(item[1])
    if job_id in JOBS:
        JOBS[job_id]["log"].append("cancel requested")
    return {"ok": True}


@app.get("/api/projects")
def list_projects():
    return projects.list_all()


@app.get("/files/{path:path}")
def files(path: str):
    """Serve files from the projects, uploads and library folders only."""
    p = Path("/" + path.lstrip("/")).resolve()  # the UI sends absolute paths
    allowed = [config.PROJECTS_DIR.resolve(), UPLOADS.resolve(), config.LIBRARY_DIR.resolve()]
    if not any(str(p).startswith(str(a)) for a in allowed) or not p.is_file():
        raise HTTPException(404)
    return FileResponse(p)


app.mount("/", StaticFiles(directory=str(FRONTEND), html=True), name="ui")
