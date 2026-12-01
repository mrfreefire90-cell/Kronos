"""Runs workflows and local tools, and files every result into a project."""
from __future__ import annotations

import json
import shutil
import time
from pathlib import Path
from typing import Any, Callable

from . import config, projects
from . import workflows as W
from .comfy_client import ComfyClient

Progress = Callable[[str], None]


def _noop(msg: str) -> None:
    pass


def run_workflow(workflow_id: str, inputs: dict[str, Any], project: Path | str | None = None,
                 subdir: str = "images", client: ComfyClient | None = None,
                 progress: Progress = _noop, name: str | None = None) -> dict:
    """Bind inputs, submit to ComfyUI, wait, download outputs into project/<subdir>.

    The exact bound graph is saved in project/workflows/ so every result can be reproduced."""
    client = client or ComfyClient()
    wf = W.get(workflow_id)
    proj = projects.path(project) if isinstance(project, str) else (project or projects.create("scratch"))
    graph = W.bind(wf, inputs, client)
    missing = client.missing_nodes(graph)
    if missing:
        raise RuntimeError(f"ComfyUI is missing nodes {missing} for '{workflow_id}'. Custom node packs "
                           f"needed: {wf.custom_nodes or 'none (update ComfyUI)'}")
    stamp = time.strftime("%Y%m%d-%H%M%S")
    tag = name or f"{workflow_id}-{stamp}"
    W.save_bound(graph, proj / "workflows" / f"{tag}.api.json")
    progress(f"submitting {workflow_id}")
    t0 = time.time()
    res = client.run(graph, dest_dir=None, on_update=lambda s: progress(f"{workflow_id}: {s['state']}"))
    saved = []
    for i, f in enumerate(res["files"]):
        tmp = client.download(f, proj / subdir)
        ext = tmp.suffix
        final = proj / subdir / (f"{tag}{ext}" if len(res["files"]) == 1 else f"{tag}_{i + 1:02d}{ext}")
        shutil.move(tmp, final)
        saved.append(str(final))
    rec = {"workflow": workflow_id, "inputs": {k: str(v) for k, v in inputs.items()}, "outputs": saved,
           "prompt_id": res["prompt_id"], "seconds": round(time.time() - t0, 1)}
    projects.log_job(proj, rec)
    progress(f"{workflow_id}: saved {len(saved)} file(s) in {rec['seconds']} s")
    return rec


def pick(module_engines: dict, tier: str) -> str | None:
    """Choose the workflow for a tier, falling back to lite when pro is not possible."""
    if tier in ("pro",) and module_engines.get("pro"):
        return module_engines["pro"]
    return module_engines.get("lite") or module_engines.get("pro")


def composite_on_background(fg_rgba: str | Path, background: str | Path, dst: str | Path,
                            scale: float = 0.85, y_anchor: float = 1.0) -> Path:
    """Paste a cut-out (RGBA) onto a background, centered horizontally, anchored to the bottom."""
    from PIL import Image

    bg = Image.open(background).convert("RGBA")
    fg = Image.open(fg_rgba).convert("RGBA")
    # Clean the matte: drop the faint halo BiRefNet leaves on blurry backgrounds, keep soft hair edges.
    r, g, b, a = fg.split()
    a = a.point(lambda v: 0 if v < 90 else 255 if v > 220 else int((v - 90) * 255 / 130))
    fg = Image.merge("RGBA", (r, g, b, a))
    bbox = a.getbbox()
    touches_top = bool(bbox) and bbox[1] == 0  # subject cut by the source frame: keep it cut by the new frame
    if bbox:
        fg = fg.crop(bbox)
    if touches_top:  # fill the frame height and align to the top edge
        ratio = min(bg.width / fg.width, bg.height / fg.height)
    else:
        ratio = min(bg.width * scale / fg.width, bg.height * scale / fg.height)
    fg = fg.resize((max(1, int(fg.width * ratio)), max(1, int(fg.height * ratio))), Image.LANCZOS)
    x = (bg.width - fg.width) // 2
    y = 0 if touches_top else int((bg.height - fg.height) * y_anchor)
    bg.alpha_composite(fg, (x, y))
    out = Path(dst)
    bg.convert("RGB").save(out)
    return out


def write_json(path: Path, data: Any) -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, indent=2, ensure_ascii=False))
    return path


def tier_auto(client: ComfyClient | None = None) -> str:
    """'pro' when ComfyUI reports >= 24 GB of VRAM, otherwise 'lite'."""
    if config.DEFAULT_TIER in ("lite", "pro"):
        return config.DEFAULT_TIER
    try:
        stats = (client or ComfyClient()).system_stats()
        vram = max((d.get("vram_total", 0) for d in stats.get("devices", []) if d.get("type") != "cpu"), default=0)
        return "pro" if vram >= 24 * 1024**3 else "lite"
    except Exception:
        return "lite"
