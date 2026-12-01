"""Paths and settings for CHUIS AI STUDIO.

Everything is read from environment variables so the same code runs on a
laptop, a workstation GPU or a rented remote GPU.
"""
from __future__ import annotations

import os
from pathlib import Path

STUDIO_ROOT = Path(__file__).resolve().parent.parent

COMFY_URL = os.environ.get("CHUIS_COMFY_URL", "http://127.0.0.1:8188").rstrip("/")
COMFY_DIR = Path(os.environ.get("CHUIS_COMFY_DIR", str(STUDIO_ROOT / "ComfyUI")))
PROJECTS_DIR = Path(os.environ.get("CHUIS_PROJECTS_DIR", str(STUDIO_ROOT / "projects")))
WORKFLOWS_DIR = STUDIO_ROOT / "workflows"
LIBRARY_DIR = Path(os.environ.get("CHUIS_LIBRARY_DIR", str(STUDIO_ROOT / "library")))

# Seconds a single ComfyUI job may run before the client gives up waiting.
JOB_TIMEOUT = int(os.environ.get("CHUIS_JOB_TIMEOUT", "7200"))
# "lite" = models that fit CPU / <=8 GB VRAM; "pro" = 24 GB+ GPU workflows.
DEFAULT_TIER = os.environ.get("CHUIS_TIER", "auto")

PROJECT_SUBDIRS = [
    "references",
    "characters",
    "storyboard",
    "images",
    "clips",
    "audio",
    "workflows",
    "final",
]

ASPECTS = {
    "9:16": (576, 1024),
    "16:9": (1024, 576),
    "1:1": (768, 768),
}

# Lower resolutions used by the lite tier (CPU / small GPU) – multiples of 32.
ASPECTS_LITE = {
    "9:16": (288, 512),
    "16:9": (512, 288),
    "1:1": (384, 384),
}
