# Video: text to video with LTX-Video 2B distilled (lite)

Short clips (up to ~10 s at 24 fps) from a prompt in 8 steps. Frames must be 8*k+1.

Tier: **lite** (CPU or GPU with <= 8 GB VRAM). Core ComfyUI nodes only.

## Inputs

| Input |
|---|
| `prompt` |
| `negative` |
| `seed` |
| `steps` |
| `width` |
| `height` |
| `frames` |
| `fps` |
| `frameRate` |
| `filenamePrefix` |

## Models

| File | Model | Licence | Folder | Download |
|---|---|---|---|---|
| `ltxv-2b-0.9.6-distilled-04-25.safetensors` | LTX-Video 2B 0.9.6 distilled | [LTX-Video Open Weights License 0.X](https://huggingface.co/Lightricks/LTX-Video) | `models/checkpoints` | [download](https://huggingface.co/Lightricks/LTX-Video/resolve/main/ltxv-2b-0.9.6-distilled-04-25.safetensors) |
| `t5xxl_fp8_e4m3fn_scaled.safetensors` | T5-XXL fp8 text encoder | [Apache-2.0](https://huggingface.co/google/t5-v1_1-xxl) | `models/text_encoders` | [download](https://huggingface.co/comfyanonymous/flux_text_encoders/resolve/main/t5xxl_fp8_e4m3fn_scaled.safetensors) |
