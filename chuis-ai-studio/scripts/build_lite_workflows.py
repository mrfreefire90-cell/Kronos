"""Generate CHUIS 'lite' workflows (API graph + entry.json + README).

Lite workflows only use ComfyUI core nodes and small open models so they run
on a CPU or a GPU with <= 8 GB of VRAM:
  * SD-Turbo (text->image, image->image)   ~5 GB file, 1-4 steps
  * LTX-Video 2B 0.9.6 distilled (text->video, image->video) + T5-XXL fp8

Run:  python scripts/build_lite_workflows.py
"""
from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent / "workflows"

SD_TURBO = "sd_turbo.safetensors"
LTXV = "ltxv-2b-0.9.6-distilled-04-25.safetensors"
T5 = "t5xxl_fp8_e4m3fn_scaled.safetensors"

MODEL_ROWS = {
    SD_TURBO: ("SD-Turbo", "Stability AI Community License (free < $1M annual revenue)",
               "https://huggingface.co/stabilityai/sd-turbo", "models/checkpoints",
               "https://huggingface.co/stabilityai/sd-turbo/resolve/main/sd_turbo.safetensors"),
    LTXV: ("LTX-Video 2B 0.9.6 distilled", "LTX-Video Open Weights License 0.X",
           "https://huggingface.co/Lightricks/LTX-Video", "models/checkpoints",
           "https://huggingface.co/Lightricks/LTX-Video/resolve/main/ltxv-2b-0.9.6-distilled-04-25.safetensors"),
    T5: ("T5-XXL fp8 text encoder", "Apache-2.0", "https://huggingface.co/google/t5-v1_1-xxl",
         "models/text_encoders",
         "https://huggingface.co/comfyanonymous/flux_text_encoders/resolve/main/t5xxl_fp8_e4m3fn_scaled.safetensors"),
}

NEG = "blurry, low quality, deformed face, extra fingers, distorted body, watermark, text"
NEG_VIDEO = ("low quality, worst quality, deformed, distorted, disfigured, motion smear, "
             "motion artifacts, fused fingers, bad anatomy, weird hand, ugly, watermark")


def sd_turbo_t2i():
    g = {
        "1": {"class_type": "CheckpointLoaderSimple", "inputs": {"ckpt_name": SD_TURBO}, "_meta": {"title": "SD-Turbo"}},
        "2": {"class_type": "CLIPTextEncode", "inputs": {"text": "", "clip": ["1", 1]}, "_meta": {"title": "Prompt"}},
        "3": {"class_type": "CLIPTextEncode", "inputs": {"text": NEG, "clip": ["1", 1]}, "_meta": {"title": "Negative"}},
        "4": {"class_type": "EmptyLatentImage", "inputs": {"width": 512, "height": 512, "batch_size": 1}},
        "5": {"class_type": "SDTurboScheduler", "inputs": {"model": ["1", 0], "steps": 2, "denoise": 1.0}},
        "6": {"class_type": "KSamplerSelect", "inputs": {"sampler_name": "euler_ancestral"}},
        "7": {"class_type": "SamplerCustom", "inputs": {
            "model": ["1", 0], "add_noise": True, "noise_seed": 0, "cfg": 1.0,
            "positive": ["2", 0], "negative": ["3", 0], "sampler": ["6", 0], "sigmas": ["5", 0],
            "latent_image": ["4", 0]}},
        "8": {"class_type": "VAEDecode", "inputs": {"samples": ["7", 0], "vae": ["1", 2]}},
        "9": {"class_type": "SaveImage", "inputs": {"images": ["8", 0], "filename_prefix": "chuis/t2i"}},
    }
    entry = {
        "name": "image-sd-turbo", "title": "Image: text to image with SD-Turbo (lite)",
        "description": "Fast 1-4 step text-to-image. Runs on CPU or any small GPU.",
        "mediaType": "image", "openSource": True, "models": [SD_TURBO], "requiresCustomNodes": [],
        "inputBindings": {
            "prompt": {"nodeId": "2", "inputName": "text", "type": "scalar"},
            "negative": {"nodeId": "3", "inputName": "text", "type": "scalar"},
            "seed": {"nodeId": "7", "inputName": "noise_seed", "type": "scalar"},
            "steps": {"nodeId": "5", "inputName": "steps", "type": "scalar"},
            "count": {"nodeId": "4", "inputName": "batch_size", "type": "scalar"},
            "width": {"nodeId": "4", "inputName": "width", "type": "scalar"},
            "height": {"nodeId": "4", "inputName": "height", "type": "scalar"},
            "filenamePrefix": {"nodeId": "9", "inputName": "filename_prefix", "type": "scalar"},
        },
        "outputs": [{"nodeId": "9", "key": "images", "kind": "image"}],
        "chuis": {"tier": "lite", "minVramGB": 0, "source": "chuis"},
    }
    return g, entry


def sd_turbo_i2i():
    g, _ = sd_turbo_t2i()
    g["10"] = {"class_type": "LoadImage", "inputs": {"image": ""}, "_meta": {"title": "Source image"}}
    g["11"] = {"class_type": "ImageScale", "inputs": {"image": ["10", 0], "upscale_method": "lanczos",
                                                       "width": 512, "height": 512, "crop": "center"}}
    g["12"] = {"class_type": "VAEEncode", "inputs": {"pixels": ["11", 0], "vae": ["1", 2]}}
    del g["4"]
    g["7"]["inputs"]["latent_image"] = ["12", 0]
    g["5"]["inputs"]["steps"] = 2
    g["5"]["inputs"]["denoise"] = 0.55
    g["9"]["inputs"]["filename_prefix"] = "chuis/i2i"
    entry = {
        "name": "edit-sd-turbo-img2img", "title": "Image: image to image with SD-Turbo (lite)",
        "description": "Restyles or edits an image guided by a prompt. 'strength' 0.3 keeps most of the "
                       "image, 0.8 changes a lot.",
        "mediaType": "image", "openSource": True, "models": [SD_TURBO], "requiresCustomNodes": [],
        "inputBindings": {
            "image": {"nodeId": "10", "inputName": "image", "type": "cloud-asset"},
            "prompt": {"nodeId": "2", "inputName": "text", "type": "scalar"},
            "negative": {"nodeId": "3", "inputName": "text", "type": "scalar"},
            "seed": {"nodeId": "7", "inputName": "noise_seed", "type": "scalar"},
            "strength": {"nodeId": "5", "inputName": "denoise", "type": "scalar"},
            "steps": {"nodeId": "5", "inputName": "steps", "type": "scalar"},
            "width": {"nodeId": "11", "inputName": "width", "type": "scalar"},
            "height": {"nodeId": "11", "inputName": "height", "type": "scalar"},
            "filenamePrefix": {"nodeId": "9", "inputName": "filename_prefix", "type": "scalar"},
        },
        "outputs": [{"nodeId": "9", "key": "images", "kind": "image"}],
        "chuis": {"tier": "lite", "minVramGB": 0, "source": "chuis"},
    }
    return g, entry


def _ltxv_common(prefix: str):
    return {
        "1": {"class_type": "CheckpointLoaderSimple", "inputs": {"ckpt_name": LTXV}, "_meta": {"title": "LTX-Video 2B"}},
        "2": {"class_type": "CLIPLoader", "inputs": {"clip_name": T5, "type": "ltxv", "device": "default"}},
        "3": {"class_type": "CLIPTextEncode", "inputs": {"text": "", "clip": ["2", 0]}, "_meta": {"title": "Prompt"}},
        "4": {"class_type": "CLIPTextEncode", "inputs": {"text": NEG_VIDEO, "clip": ["2", 0]}, "_meta": {"title": "Negative"}},
        "6": {"class_type": "LTXVConditioning", "inputs": {"positive": ["3", 0], "negative": ["4", 0], "frame_rate": 24.0}},
        "8": {"class_type": "KSamplerSelect", "inputs": {"sampler_name": "euler_ancestral"}},
        "11": {"class_type": "VAEDecode", "inputs": {"samples": ["9", 0], "vae": ["1", 2]}},
        "12": {"class_type": "CreateVideo", "inputs": {"images": ["11", 0], "fps": 24.0}},
        "13": {"class_type": "SaveVideo", "inputs": {"video": ["12", 0], "filename_prefix": prefix,
                                                       "format": "mp4", "format.codec": "h264"}},
    }


def ltxv_t2v():
    g = _ltxv_common("chuis/t2v")
    g["5"] = {"class_type": "EmptyLTXVLatentVideo", "inputs": {"width": 512, "height": 288, "length": 49, "batch_size": 1}}
    g["7"] = {"class_type": "LTXVScheduler", "inputs": {"steps": 8, "max_shift": 2.05, "base_shift": 0.95,
                                                         "stretch": True, "terminal": 0.1, "latent": ["5", 0]}}
    g["9"] = {"class_type": "SamplerCustom", "inputs": {
        "model": ["1", 0], "add_noise": True, "noise_seed": 0, "cfg": 1.0,
        "positive": ["6", 0], "negative": ["6", 1], "sampler": ["8", 0], "sigmas": ["7", 0],
        "latent_image": ["5", 0]}}
    entry = {
        "name": "video-ltxv-2b-text", "title": "Video: text to video with LTX-Video 2B distilled (lite)",
        "description": "Short clips (up to ~10 s at 24 fps) from a prompt in 8 steps. Frames must be 8*k+1.",
        "mediaType": "video", "openSource": True, "models": [LTXV, T5], "requiresCustomNodes": [],
        "inputBindings": {
            "prompt": {"nodeId": "3", "inputName": "text", "type": "scalar"},
            "negative": {"nodeId": "4", "inputName": "text", "type": "scalar"},
            "seed": {"nodeId": "9", "inputName": "noise_seed", "type": "scalar"},
            "steps": {"nodeId": "7", "inputName": "steps", "type": "scalar"},
            "width": {"nodeId": "5", "inputName": "width", "type": "scalar"},
            "height": {"nodeId": "5", "inputName": "height", "type": "scalar"},
            "frames": {"nodeId": "5", "inputName": "length", "type": "scalar"},
            "fps": {"nodeId": "12", "inputName": "fps", "type": "scalar"},
            "frameRate": {"nodeId": "6", "inputName": "frame_rate", "type": "scalar"},
            "filenamePrefix": {"nodeId": "13", "inputName": "filename_prefix", "type": "scalar"},
        },
        "outputs": [{"nodeId": "13", "key": "images", "kind": "video"}],
        "chuis": {"tier": "lite", "minVramGB": 6, "source": "chuis"},
    }
    return g, entry


def ltxv_i2v():
    g = _ltxv_common("chuis/i2v")
    g["14"] = {"class_type": "LoadImage", "inputs": {"image": ""}, "_meta": {"title": "Start frame"}}
    g["15"] = {"class_type": "ImageScale", "inputs": {"image": ["14", 0], "upscale_method": "lanczos",
                                                       "width": 512, "height": 288, "crop": "center"}}
    g["5"] = {"class_type": "LTXVImgToVideo", "inputs": {
        "positive": ["3", 0], "negative": ["4", 0], "vae": ["1", 2], "image": ["15", 0],
        "width": 512, "height": 288, "length": 49, "batch_size": 1, "strength": 1.0}}
    g["6"]["inputs"]["positive"] = ["5", 0]
    g["6"]["inputs"]["negative"] = ["5", 1]
    g["7"] = {"class_type": "LTXVScheduler", "inputs": {"steps": 8, "max_shift": 2.05, "base_shift": 0.95,
                                                         "stretch": True, "terminal": 0.1, "latent": ["5", 2]}}
    g["9"] = {"class_type": "SamplerCustom", "inputs": {
        "model": ["1", 0], "add_noise": True, "noise_seed": 0, "cfg": 1.0,
        "positive": ["6", 0], "negative": ["6", 1], "sampler": ["8", 0], "sigmas": ["7", 0],
        "latent_image": ["5", 2]}}
    entry = {
        "name": "video-ltxv-2b-image", "title": "Video: image to video with LTX-Video 2B distilled (lite)",
        "description": "Animates a still (storyboard frame, character, product) keeping it as the first frame.",
        "mediaType": "video", "openSource": True, "models": [LTXV, T5], "requiresCustomNodes": [],
        "inputBindings": {
            "image": {"nodeId": "14", "inputName": "image", "type": "cloud-asset"},
            "prompt": {"nodeId": "3", "inputName": "text", "type": "scalar"},
            "negative": {"nodeId": "4", "inputName": "text", "type": "scalar"},
            "seed": {"nodeId": "9", "inputName": "noise_seed", "type": "scalar"},
            "steps": {"nodeId": "7", "inputName": "steps", "type": "scalar"},
            "width": [{"nodeId": "5", "inputName": "width"}, {"nodeId": "15", "inputName": "width"}],
            "height": [{"nodeId": "5", "inputName": "height"}, {"nodeId": "15", "inputName": "height"}],
            "frames": {"nodeId": "5", "inputName": "length", "type": "scalar"},
            "strength": {"nodeId": "5", "inputName": "strength", "type": "scalar"},
            "fps": {"nodeId": "12", "inputName": "fps", "type": "scalar"},
            "frameRate": {"nodeId": "6", "inputName": "frame_rate", "type": "scalar"},
            "filenamePrefix": {"nodeId": "13", "inputName": "filename_prefix", "type": "scalar"},
        },
        "outputs": [{"nodeId": "13", "key": "images", "kind": "video"}],
        "chuis": {"tier": "lite", "minVramGB": 6, "source": "chuis"},
    }
    return g, entry


def readme(entry: dict) -> str:
    rows = "\n".join(
        f"| `{m}` | {MODEL_ROWS[m][0]} | [{MODEL_ROWS[m][1]}]({MODEL_ROWS[m][2]}) | `{MODEL_ROWS[m][3]}` | "
        f"[download]({MODEL_ROWS[m][4]}) |" for m in entry["models"])
    ins = "\n".join(f"| `{k}` |" for k in entry["inputBindings"])
    return (f"# {entry['title']}\n\n{entry['description']}\n\n"
            f"Tier: **lite** (CPU or GPU with <= 8 GB VRAM). Core ComfyUI nodes only.\n\n"
            f"## Inputs\n\n| Input |\n|---|\n{ins}\n\n"
            f"## Models\n\n| File | Model | Licence | Folder | Download |\n|---|---|---|---|---|\n{rows}\n")


def main():
    for fn in (sd_turbo_t2i, sd_turbo_i2i, ltxv_t2v, ltxv_i2v):
        g, entry = fn()
        d = ROOT / entry["name"]
        d.mkdir(parents=True, exist_ok=True)
        (d / f"{entry['name']}.api.json").write_text(json.dumps(g, indent=2))
        (d / "entry.json").write_text(json.dumps(entry, indent=2))
        (d / "README.md").write_text(readme(entry))
        print("wrote", d)


if __name__ == "__main__":
    main()
