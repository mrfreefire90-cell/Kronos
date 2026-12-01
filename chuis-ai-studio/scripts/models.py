"""Model catalog + downloader (Hugging Face only, open weights, no paid APIs).

  python scripts/models.py list
  python scripts/models.py download lite          # SD-Turbo, LTX-Video 2B, T5 fp8, BiRefNet, Piper voices
  python scripts/models.py download <name> ...    # any single entry
Destination: $CHUIS_COMFY_DIR/models/<folder>  (voices go to chuis-ai-studio/models/voices)
"""
from __future__ import annotations

import os
import sys
import urllib.request
from pathlib import Path

STUDIO = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(STUDIO))
from chuis import config  # noqa: E402

HF = "https://huggingface.co"
# name: (folder, url, size_gb, licence, tier, note)
CATALOG = {
    # ---- lite (CPU / <= 8 GB) -------------------------------------------------------------
    "sd_turbo.safetensors": ("checkpoints", f"{HF}/stabilityai/sd-turbo/resolve/main/sd_turbo.safetensors", 5.2,
                             "Stability AI Community (free < $1M revenue)", "lite", "text/image to image"),
    "ltxv-2b-0.9.6-distilled-04-25.safetensors": ("checkpoints", f"{HF}/Lightricks/LTX-Video/resolve/main/ltxv-2b-0.9.6-distilled-04-25.safetensors",
                                                  6.3, "LTX-Video Open Weights License", "lite", "text/image to video"),
    "t5xxl_fp8_e4m3fn_scaled.safetensors": ("text_encoders", f"{HF}/comfyanonymous/flux_text_encoders/resolve/main/t5xxl_fp8_e4m3fn_scaled.safetensors",
                                            5.2, "Apache-2.0", "lite", "T5 text encoder for LTX-Video 2B"),
    "birefnet.safetensors": ("background_removal", f"{HF}/Comfy-Org/BiRefNet/resolve/main/background_removal/birefnet.safetensors",
                             0.4, "MIT", "lite", "background removal (BiRefNet)"),
    "voices": ("voices", "piper", 0.25, "Apache-2.0 / MIT (per voice card)", "lite", "Piper TTS es_MX, es_AR, en_US"),
    # ---- pro (24-48 GB GPU) ------------------------------------------------------------------
    "z_image_turbo_bf16.safetensors": ("diffusion_models", f"{HF}/Comfy-Org/z_image_turbo/resolve/main/split_files/diffusion_models/z_image_turbo_bf16.safetensors",
                                       12.3, "Apache-2.0", "pro", "Z-Image Turbo"),
    "qwen_3_4b.safetensors": ("text_encoders", f"{HF}/Comfy-Org/z_image_turbo/resolve/main/split_files/text_encoders/qwen_3_4b.safetensors",
                              8.0, "Apache-2.0", "pro", "Z-Image text encoder"),
    "ae.safetensors": ("vae", f"{HF}/Comfy-Org/z_image_turbo/resolve/main/split_files/vae/ae.safetensors", 0.3, "Apache-2.0", "pro", "Z-Image/FLUX VAE"),
}

PIPER = ["es/es_MX/claude/high/es_MX-claude-high", "es/es_AR/daniela/high/es_AR-daniela-high",
         "en/en_US/lessac/medium/en_US-lessac-medium"]
LITE = ["sd_turbo.safetensors", "ltxv-2b-0.9.6-distilled-04-25.safetensors", "t5xxl_fp8_e4m3fn_scaled.safetensors", "birefnet.safetensors", "voices"]


def _get(url: str, dst: Path) -> None:
    if dst.exists() and dst.stat().st_size > 0:
        print("have", dst)
        return
    dst.parent.mkdir(parents=True, exist_ok=True)
    tmp = dst.with_suffix(dst.suffix + ".part")
    req = urllib.request.Request(url, headers={"User-Agent": "chuis-ai-studio"})
    tok = os.environ.get("HF_TOKEN")
    if tok:
        req.add_header("Authorization", f"Bearer {tok}")
    print("download", url)
    with urllib.request.urlopen(req) as r, tmp.open("wb") as f:
        total = int(r.headers.get("Content-Length", 0))
        done = 0
        while chunk := r.read(1 << 22):
            f.write(chunk)
            done += len(chunk)
            if total:
                print(f"\r  {done / total:6.1%} of {total / 1e9:.2f} GB", end="", flush=True)
    tmp.rename(dst)
    print()


def download(name: str) -> None:
    folder, url, *_ = CATALOG[name]
    if name == "voices":
        vd = STUDIO / "models" / "voices"
        for p in PIPER:
            for ext in ("onnx", "onnx.json"):
                _get(f"{HF}/rhasspy/piper-voices/resolve/main/{p}.{ext}", vd / f"{Path(p).name}.{ext}")
        return
    _get(url, config.COMFY_DIR / "models" / folder / name)


def main(argv):
    if not argv or argv[0] == "list":
        for n, (folder, _, gb, lic, tier, note) in CATALOG.items():
            print(f"{tier:<5} {gb:>5.1f} GB  {n:<46} {folder:<17} {lic}  ({note})")
        print("\nThe 36 Rosesfield 'pro' workflows list their own model files and links in workflows/<id>/README.md.")
        return
    if argv[0] == "download":
        names = LITE if argv[1:] == ["lite"] else argv[1:]
        for n in names:
            download(n)


if __name__ == "__main__":
    main(sys.argv[1:])
