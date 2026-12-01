"""Project folders: /projects/<name>/{references,characters,storyboard,images,clips,audio,workflows,final}."""
from __future__ import annotations

import json
import re
import shutil
import time
from pathlib import Path

from . import config


def slug(name: str) -> str:
    s = re.sub(r"[^a-zA-Z0-9]+", "-", name.strip().lower()).strip("-")
    return s[:60] or f"project-{int(time.time())}"


def create(name: str, **meta) -> Path:
    root = config.PROJECTS_DIR / slug(name)
    for sub in config.PROJECT_SUBDIRS:
        (root / sub).mkdir(parents=True, exist_ok=True)
    mf = root / "project.json"
    data = json.loads(mf.read_text()) if mf.exists() else {"name": name, "slug": root.name,
                                                             "created": time.strftime("%Y-%m-%dT%H:%M:%S"), "jobs": []}
    data.update(meta)
    mf.write_text(json.dumps(data, indent=2, ensure_ascii=False))
    return root


def path(name: str) -> Path:
    root = config.PROJECTS_DIR / slug(name)
    if not root.exists():
        return create(name)
    return root


def log_job(project: Path, record: dict) -> None:
    mf = project / "project.json"
    data = json.loads(mf.read_text()) if mf.exists() else {"jobs": []}
    data.setdefault("jobs", []).append({**record, "at": time.strftime("%Y-%m-%dT%H:%M:%S")})
    mf.write_text(json.dumps(data, indent=2, ensure_ascii=False))


def add_reference(project: Path, src: str | Path, sub: str = "references") -> Path:
    dst = project / sub / Path(src).name
    if Path(src).resolve() != dst.resolve():
        shutil.copy(src, dst)
    return dst


def list_all() -> list[dict]:
    out = []
    if not config.PROJECTS_DIR.exists():
        return out
    for mf in sorted(config.PROJECTS_DIR.glob("*/project.json")):
        d = json.loads(mf.read_text())
        root = mf.parent
        d["root"] = str(root.resolve())
        d["files"] = {sub: sorted(p.name for p in (root / sub).iterdir() if p.is_file())
                      for sub in config.PROJECT_SUBDIRS if (root / sub).exists()}
        out.append(d)
    return out
