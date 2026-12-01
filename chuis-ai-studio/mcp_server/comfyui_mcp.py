"""MCP server: lets Claude Code drive ComfyUI and CHUIS AI STUDIO.

Tools: comfy_status, list_workflows, describe_workflow, submit_workflow,
submit_raw_workflow, get_progress, cancel_job, get_results, free_memory,
list_models, run_module, list_projects.

Registered in the repo's .mcp.json as server "chuis-comfyui":
  python chuis-ai-studio/mcp_server/comfyui_mcp.py
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

try:  # mcp >= 2
    from mcp.server.mcpserver import MCPServer as FastMCP  # noqa: E402
except ImportError:  # mcp 1.x
    from mcp.server.fastmcp import FastMCP  # noqa: E402

from chuis import modules, projects, studio  # noqa: E402
from chuis import workflows as W  # noqa: E402
from chuis.comfy_client import ComfyClient  # noqa: E402

mcp = FastMCP("chuis-comfyui")
client = ComfyClient()


@mcp.tool()
def comfy_status() -> dict:
    """Is ComfyUI up? Returns version, devices (GPU/VRAM) and the queue."""
    if not client.is_up():
        return {"up": False, "url": client.base_url}
    st = client.system_stats()
    q = client.queue()
    return {"up": True, "url": client.base_url, "version": st["system"].get("comfyui_version"),
            "devices": st.get("devices"), "running": [i[1] for i in q["queue_running"]],
            "pending": [i[1] for i in q["queue_pending"]]}


@mcp.tool()
def list_workflows(tier: str | None = None) -> list[dict]:
    """List studio workflows (id, tier lite/pro, media type, inputs, required models)."""
    return [w.to_dict() for w in W.load_all().values() if not tier or w.tier == tier]


@mcp.tool()
def describe_workflow(workflow_id: str) -> dict:
    """Inputs, models and custom nodes of one workflow, plus which nodes ComfyUI is missing."""
    wf = W.get(workflow_id)
    d = wf.to_dict()
    if client.is_up():
        d["missing_nodes"] = client.missing_nodes(wf.graph())
    return d


@mcp.tool()
def submit_workflow(workflow_id: str, inputs: dict) -> dict:
    """Bind inputs (local file paths are uploaded) and queue a studio workflow. Returns prompt_id."""
    wf = W.get(workflow_id)
    graph = W.bind(wf, inputs, client)
    return {"prompt_id": client.queue_prompt(graph), "workflow": workflow_id}


@mcp.tool()
def submit_raw_workflow(workflow_json: str | dict) -> dict:
    """Queue any ComfyUI API-format workflow (JSON string, dict, or path to a .json file)."""
    if isinstance(workflow_json, str):
        p = Path(workflow_json)
        workflow_json = json.loads(p.read_text()) if p.exists() else json.loads(workflow_json)
    return {"prompt_id": client.queue_prompt(workflow_json)}


@mcp.tool()
def get_progress(prompt_id: str) -> dict:
    """State of a job: queued (with position) / running / done / error."""
    st = client.status(prompt_id)
    if st["state"] == "done":
        st["files"] = client.output_files(st.pop("outputs"))
    return st


@mcp.tool()
def cancel_job(prompt_id: str) -> dict:
    """Remove a queued job or interrupt the running one."""
    return client.cancel(prompt_id)


@mcp.tool()
def get_results(prompt_id: str, project: str = "scratch", subdir: str = "images") -> dict:
    """Download every output of a finished job into projects/<project>/<subdir>/."""
    st = client.status(prompt_id)
    if st["state"] != "done":
        return st
    dest = projects.path(project) / subdir
    saved = [str(client.download(f, dest)) for f in client.output_files(st["outputs"])]
    projects.log_job(projects.path(project), {"prompt_id": prompt_id, "outputs": saved})
    return {"saved": saved}


@mcp.tool()
def free_memory() -> dict:
    """Unload models and free RAM/VRAM in ComfyUI."""
    client.free()
    return {"ok": True}


@mcp.tool()
def list_models(folder: str = "checkpoints") -> list[str]:
    """Model files ComfyUI sees in a folder (checkpoints, diffusion_models, text_encoders, vae, loras...)."""
    return client.list_models(folder)


@mcp.tool()
def list_modules() -> list[dict]:
    """The 22 studio modules with their engines, fields and tested status."""
    return [{k: m[k] for k in ("id", "num", "name", "status", "engines", "fields") if k in m} for m in modules.MODULES]


@mcp.tool()
def run_module(module_id: str, params: dict, project: str | None = None, tier: str | None = None) -> dict:
    """Run a whole studio module (blocking) and return the files it saved."""
    log: list[str] = []
    res = studio.run_module(module_id, params, project, tier, progress=log.append)
    return {"result": json.loads(json.dumps(res, default=str)), "log": log[-50:]}


@mcp.tool()
def list_projects() -> list[dict]:
    """Projects and their files (references, characters, storyboard, images, clips, audio, workflows, final)."""
    return projects.list_all()


if __name__ == "__main__":
    mcp.run()
