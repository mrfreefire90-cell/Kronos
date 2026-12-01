"""Minimal, dependency-light HTTP client for a ComfyUI server.

Covers everything the studio, the CLI and the MCP server need:
submit a workflow (API format), poll progress, cancel, fetch results,
upload inputs and free memory.
"""
from __future__ import annotations

import json
import mimetypes
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
from pathlib import Path
from typing import Any, Callable

from . import config


class ComfyError(RuntimeError):
    pass


class ComfyClient:
    def __init__(self, base_url: str | None = None, timeout: float = 60.0):
        self.base_url = (base_url or config.COMFY_URL).rstrip("/")
        self.timeout = timeout
        self.client_id = str(uuid.uuid4())

    # ------------------------------------------------------------------ http
    def _request(self, method: str, path: str, data: bytes | None = None,
                 headers: dict | None = None, raw: bool = False) -> Any:
        url = f"{self.base_url}{path}"
        req = urllib.request.Request(url, data=data, method=method, headers=headers or {})
        try:
            with urllib.request.urlopen(req, timeout=self.timeout) as resp:
                body = resp.read()
        except urllib.error.HTTPError as e:  # ComfyUI explains validation errors in the body
            detail = e.read().decode("utf-8", "replace")
            raise ComfyError(f"{method} {path} -> HTTP {e.code}: {detail[:4000]}") from e
        except urllib.error.URLError as e:
            raise ComfyError(f"ComfyUI not reachable at {self.base_url}: {e.reason}") from e
        if raw:
            return body
        if not body:
            return None
        return json.loads(body)

    def _json(self, method: str, path: str, payload: Any | None = None) -> Any:
        data = json.dumps(payload).encode() if payload is not None else None
        return self._request(method, path, data, {"Content-Type": "application/json"})

    # ----------------------------------------------------------- server info
    def is_up(self) -> bool:
        try:
            self.system_stats()
            return True
        except ComfyError:
            return False

    def system_stats(self) -> dict:
        return self._json("GET", "/system_stats")

    def object_info(self, node_class: str | None = None) -> dict:
        path = "/object_info" + (f"/{urllib.parse.quote(node_class)}" if node_class else "")
        return self._json("GET", path)

    def list_models(self, folder: str) -> list[str]:
        try:
            return self._json("GET", f"/models/{urllib.parse.quote(folder)}") or []
        except ComfyError:
            return []

    def missing_nodes(self, workflow: dict) -> list[str]:
        info = self.object_info()
        needed = {n["class_type"] for n in workflow.values() if isinstance(n, dict) and "class_type" in n}
        return sorted(c for c in needed if c not in info)

    # --------------------------------------------------------------- uploads
    def upload_file(self, path: str | Path, subfolder: str = "chuis", kind: str = "image") -> str:
        """Upload a local file to ComfyUI's input folder; returns the name nodes should use.

        ComfyUI's /upload/image endpoint accepts any file (images, video, audio)."""
        path = Path(path)
        boundary = uuid.uuid4().hex
        ctype = mimetypes.guess_type(path.name)[0] or "application/octet-stream"
        parts = []
        for name, value in (("subfolder", subfolder), ("type", "input"), ("overwrite", "true")):
            parts.append(f"--{boundary}\r\nContent-Disposition: form-data; name=\"{name}\"\r\n\r\n{value}\r\n".encode())
        parts.append(
            f"--{boundary}\r\nContent-Disposition: form-data; name=\"image\"; filename=\"{path.name}\"\r\n"
            f"Content-Type: {ctype}\r\n\r\n".encode() + path.read_bytes() + b"\r\n")
        parts.append(f"--{boundary}--\r\n".encode())
        res = self._request("POST", "/upload/image", b"".join(parts),
                            {"Content-Type": f"multipart/form-data; boundary={boundary}"})
        res = json.loads(res) if isinstance(res, (bytes, str)) else res
        sub = res.get("subfolder") or ""
        return f"{sub}/{res['name']}" if sub else res["name"]

    # ------------------------------------------------------------------ jobs
    def queue_prompt(self, workflow: dict) -> str:
        res = self._json("POST", "/prompt", {"prompt": workflow, "client_id": self.client_id})
        if res.get("node_errors"):
            raise ComfyError(f"Workflow rejected: {json.dumps(res['node_errors'])[:4000]}")
        return res["prompt_id"]

    def queue(self) -> dict:
        return self._json("GET", "/queue")

    def history(self, prompt_id: str | None = None) -> dict:
        return self._json("GET", f"/history/{prompt_id}" if prompt_id else "/history?max_items=50")

    def status(self, prompt_id: str) -> dict:
        """Return {'state': queued|running|done|error|unknown, ...}."""
        hist = self.history(prompt_id).get(prompt_id)
        if hist:
            st = hist.get("status", {})
            if st.get("status_str") == "error":
                msgs = [m for m in st.get("messages", []) if m[0] == "execution_error"]
                return {"state": "error", "error": msgs[-1][1] if msgs else st}
            return {"state": "done", "outputs": hist.get("outputs", {})}
        q = self.queue()
        for item in q.get("queue_running", []):
            if item[1] == prompt_id:
                return {"state": "running"}
        for pos, item in enumerate(q.get("queue_pending", [])):
            if item[1] == prompt_id:
                return {"state": "queued", "position": pos}
        return {"state": "unknown"}

    def cancel(self, prompt_id: str) -> dict:
        """Remove a pending job, or interrupt it if it is the running one."""
        st = self.status(prompt_id)
        if st["state"] == "queued":
            self._json("POST", "/queue", {"delete": [prompt_id]})
            return {"cancelled": True, "was": "queued"}
        if st["state"] == "running":
            self._json("POST", "/interrupt", {"prompt_id": prompt_id})
            return {"cancelled": True, "was": "running"}
        return {"cancelled": False, "was": st["state"]}

    def free(self, unload_models: bool = True) -> None:
        self._json("POST", "/free", {"unload_models": unload_models, "free_memory": True})

    def wait(self, prompt_id: str, timeout: int | None = None, poll: float = 2.0,
             on_update: Callable[[dict], None] | None = None) -> dict:
        deadline = time.time() + (timeout or config.JOB_TIMEOUT)
        last = None
        while time.time() < deadline:
            st = self.status(prompt_id)
            if on_update and st["state"] != last:
                on_update(st)
                last = st["state"]
            if st["state"] == "done":
                return st
            if st["state"] == "error":
                raise ComfyError(f"Job {prompt_id} failed: {json.dumps(st['error'])[:3000]}")
            time.sleep(poll)
        raise ComfyError(f"Job {prompt_id} timed out")

    # --------------------------------------------------------------- outputs
    @staticmethod
    def output_files(outputs: dict) -> list[dict]:
        files = []
        for node_id, out in outputs.items():
            for key in ("images", "gifs", "videos", "audio", "video", "files"):
                for f in out.get(key, []) or []:
                    if isinstance(f, dict) and "filename" in f:
                        files.append({**f, "node_id": node_id, "key": key})
        return files

    def download(self, file: dict, dest_dir: str | Path) -> Path:
        q = urllib.parse.urlencode({"filename": file["filename"], "subfolder": file.get("subfolder", ""),
                                    "type": file.get("type", "output")})
        data = self._request("GET", f"/view?{q}", raw=True)
        dest = Path(dest_dir)
        dest.mkdir(parents=True, exist_ok=True)
        out = dest / file["filename"]
        out.write_bytes(data)
        return out

    def run(self, workflow: dict, dest_dir: str | Path | None = None, timeout: int | None = None,
            on_update: Callable[[dict], None] | None = None) -> dict:
        """Submit, wait and (optionally) download every output. Returns a result dict."""
        pid = self.queue_prompt(workflow)
        st = self.wait(pid, timeout=timeout, on_update=on_update)
        files = self.output_files(st["outputs"])
        saved = [str(self.download(f, dest_dir)) for f in files] if dest_dir else []
        return {"prompt_id": pid, "files": files, "saved": saved}
