"""Workflow registry and input binder.

Every workflow lives in ``workflows/<id>/`` with:
  <id>.api.json  ComfyUI API-format graph (what is submitted)
  entry.json     catalog entry: inputs -> (node, field), outputs, models

The entry format is the one Rosesfield (MIT) uses, so its 36 workflows are
reused unchanged; CHUIS adds its own "lite" workflows in the same format plus
an optional ``chuis`` block: {"tier": "lite"|"pro", "minVramGB": n, "defaults": {...}}.
"""
from __future__ import annotations

import copy
import json
import random
import re
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from . import config
from .comfy_client import ComfyClient

FILE_TYPES = {"cloud-asset", "file", "image", "video", "audio"}


@dataclass
class Workflow:
    id: str
    title: str
    description: str
    media_type: str
    open_source: bool
    models: list[str]
    custom_nodes: list[str]
    inputs: dict[str, dict]
    outputs: list[dict]
    graph_path: Path
    tier: str = "pro"
    min_vram_gb: float | None = None
    defaults: dict[str, Any] = field(default_factory=dict)
    source: str = "rosesfield"

    def graph(self) -> dict:
        return json.loads(self.graph_path.read_text())

    def to_dict(self) -> dict:
        return {
            "id": self.id, "title": self.title, "description": self.description,
            "mediaType": self.media_type, "openSource": self.open_source, "models": self.models,
            "customNodes": self.custom_nodes, "inputs": {k: input_kind(v) for k, v in self.inputs.items()},
            "tier": self.tier, "minVramGB": self.min_vram_gb, "defaults": self.defaults, "source": self.source,
        }


def _vram_from_readme(readme: Path) -> float | None:
    if not readme.exists():
        return None
    m = re.search(r"GPU memory \|[^\n]*?(\d+(?:\.\d+)?) GB", readme.read_text())
    return float(m.group(1)) if m else None


def load_all(root: Path | None = None) -> dict[str, Workflow]:
    root = root or config.WORKFLOWS_DIR
    out: dict[str, Workflow] = {}
    for entry_path in sorted(root.glob("*/entry.json")):
        d = entry_path.parent
        e = json.loads(entry_path.read_text())
        api = d / f"{d.name}.api.json"
        if not api.exists():
            continue
        extra = e.get("chuis", {})
        vram = extra.get("minVramGB", _vram_from_readme(d / "README.md"))
        tier = extra.get("tier") or ("lite" if (vram is not None and vram <= 8) else "pro")
        out[d.name] = Workflow(
            id=d.name, title=e.get("title", d.name), description=e.get("description", ""),
            media_type=e.get("mediaType", "image"), open_source=bool(e.get("openSource", True)),
            models=e.get("models", []), custom_nodes=e.get("requiresCustomNodes", []),
            inputs=e.get("inputBindings", {}), outputs=e.get("outputs", []), graph_path=api,
            tier=tier, min_vram_gb=vram, defaults=extra.get("defaults", {}),
            source=extra.get("source", "rosesfield"),
        )
    return out


def get(workflow_id: str) -> Workflow:
    wfs = load_all()
    if workflow_id not in wfs:
        raise KeyError(f"Unknown workflow '{workflow_id}'. Known: {', '.join(sorted(wfs))}")
    return wfs[workflow_id]


def bind(wf: Workflow, values: dict[str, Any], client: ComfyClient | None = None) -> dict:
    """Return a copy of the graph with ``values`` written into the bound fields.

    File inputs (images / videos / audio) given as local paths are uploaded to
    ComfyUI first (needs ``client``); names already in ComfyUI's input folder
    are passed through.
    """
    graph = copy.deepcopy(wf.graph())
    merged = {**wf.defaults, **{k: v for k, v in values.items() if v is not None}}
    for opt, patch in OPTIONAL_INPUTS.get(wf.id, {}).items():
        if not merged.get(opt):
            merged.pop(opt, None)
            bypass(graph, patch["bypass"], patch.get("outputs", GUIDE_OUTPUTS))
            for nid in patch.get("remove", []):
                graph.pop(nid, None)
    for name, val in merged.items():
        if name not in wf.inputs:
            raise KeyError(f"Workflow {wf.id} has no input '{name}'. Inputs: {', '.join(wf.inputs)}")
        targets = _targets(wf.inputs[name])
        kind = targets[0].get("type", "scalar")
        if kind in FILE_TYPES and isinstance(val, (str, Path)) and Path(val).exists():
            if client is None:
                raise ValueError(f"Input '{name}' is a local file; a ComfyClient is needed to upload it")
            val = client.upload_file(val)
        if name.lower().endswith("seed") and val in (-1, "-1", "random"):
            val = random.randint(0, 2**31 - 1)
        for b in targets:
            node = graph.get(str(b["nodeId"]))
            if node is None:
                raise KeyError(f"{wf.id}: node {b['nodeId']} for input '{name}' missing from graph")
            node["inputs"][b["inputName"]] = val
    return graph


# Optional inputs whose nodes must leave the graph when the input is not given
# (mirrors what Rosesfield's catalog does in TypeScript before submitting).
GUIDE_OUTPUTS = {0: "positive", 1: "negative", 2: "latent"}
OPTIONAL_INPUTS: dict[str, dict[str, dict]] = {
    "video-ltx-2-5-start-frame": {
        "lastFrame": {"bypass": ["460", "462", "463", "465"], "remove": ["402", "403", "404"]},
    },
}


def bypass(graph: dict, node_ids: list[str], outputs: dict[int, str]) -> None:
    """Remove pass-through nodes, rewiring each consumer to what the removed node read."""
    for nid in node_ids:
        node = graph.pop(nid)
        for other in graph.values():
            for k, v in other["inputs"].items():
                if isinstance(v, list) and len(v) == 2 and v[0] == nid:
                    other["inputs"][k] = node["inputs"][outputs[v[1]]]


def _targets(binding: dict | list) -> list[dict]:
    """An input may drive one field or several (e.g. width of the latent and of the resize)."""
    return binding if isinstance(binding, list) else [binding]


def input_kind(binding: dict | list) -> str:
    return _targets(binding)[0].get("type", "scalar")


def save_bound(graph: dict, dest: Path) -> Path:
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_text(json.dumps(graph, indent=2))
    return dest
