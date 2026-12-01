"""Detect GPU / VRAM / RAM / disk / OS and recommend a tier."""
from __future__ import annotations

import os
import platform
import shutil
import subprocess

from . import config


def detect() -> dict:
    info: dict = {"os": f"{platform.system()} {platform.release()}", "machine": platform.machine(),
                  "python": platform.python_version(), "cpu_count": os.cpu_count(), "gpus": []}
    try:
        with open("/proc/meminfo") as f:
            kb = int(next(line for line in f if line.startswith("MemTotal")).split()[1])
        info["ram_gb"] = round(kb / 1024 / 1024, 1)
    except (OSError, StopIteration):
        try:
            import psutil  # type: ignore
            info["ram_gb"] = round(psutil.virtual_memory().total / 1024**3, 1)
        except ImportError:
            info["ram_gb"] = None
    du = shutil.disk_usage(config.STUDIO_ROOT)
    info["disk_free_gb"] = round(du.free / 1024**3, 1)

    if shutil.which("nvidia-smi"):
        try:
            out = subprocess.run(["nvidia-smi", "--query-gpu=name,memory.total,driver_version",
                                  "--format=csv,noheader,nounits"], capture_output=True, text=True, timeout=10).stdout
            for line in out.strip().splitlines():
                name, mem, drv = [x.strip() for x in line.split(",")]
                info["gpus"].append({"vendor": "nvidia", "name": name, "vram_gb": round(float(mem) / 1024, 1),
                                     "driver": drv})
        except (subprocess.SubprocessError, ValueError):
            pass
    if not info["gpus"]:
        try:
            import torch  # type: ignore
            if torch.cuda.is_available():
                for i in range(torch.cuda.device_count()):
                    p = torch.cuda.get_device_properties(i)
                    info["gpus"].append({"vendor": "cuda", "name": p.name, "vram_gb": round(p.total_memory / 1024**3, 1)})
            elif getattr(torch.backends, "mps", None) and torch.backends.mps.is_available():
                info["gpus"].append({"vendor": "apple", "name": "Apple Silicon (MPS)", "vram_gb": info.get("ram_gb")})
        except ImportError:
            pass
    info["recommendation"] = recommend(info)
    return info


def recommend(info: dict) -> dict:
    vram = max((g.get("vram_gb") or 0 for g in info.get("gpus", [])), default=0)
    if vram >= 32:
        tier, note = "pro", "Runs every workflow including LTX-2.x and Qwen-Image-Edit at full quality."
    elif vram >= 24:
        tier, note = "pro", "Runs Qwen-Image / Wan / LTX-2.3 with fp8 weights and offloading; LTX-2.5 bf16 needs 32 GB+."
    elif vram >= 12:
        tier, note = "mid", "Lite workflows at full speed; Z-Image / FLUX fp8 and Wan 1.3B; big video models need a remote GPU."
    elif vram >= 6:
        tier, note = "lite", "Lite workflows (SD-Turbo, LTX-Video 2B) on GPU. Use a remote GPU for pro modules."
    else:
        tier, note = "cpu", ("No usable GPU: lite workflows run on CPU (an image in ~20 s, a 2 s video clip "
                             "in several minutes). Pro modules need a remote GPU (24-48 GB).")
    return {"tier": tier, "max_vram_gb": vram, "note": note}
