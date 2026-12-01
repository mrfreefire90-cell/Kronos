# Modelos: licencias, requisitos y costo

Regla de la plataforma: **solo pesos abiertos que corren en tu máquina (o en una GPU que alquiles)**.
Ningún workflow de CHUIS llama a APIs de pago. Rosesfield incluye un único workflow de pago
(`three-d-meshy-image`, Meshy) que está en el catálogo marcado `openSource: false` y **ningún módulo lo usa**.

## Gratuitos y locales — usados por los módulos

| Modelo | Uso en CHUIS | Licencia | Tamaño | Memoria | Tier |
|---|---|---|---|---|---|
| SD-Turbo | Text/Image to Image, storyboard, personajes (lite) | Stability AI Community License: gratis para uso personal y comercial con ingresos < US$1M/año | 5.2 GB | CPU OK (~20 s/imagen 512²) | lite ✅ probado |
| LTX-Video 2B 0.9.6 distilled | Text/Image to Video (lite) | LTX-Video Open Weights License 0.X (permite uso comercial con restricciones de uso aceptable; leer `ltx-video-2b-*.license.txt`) | 6.3 GB | CPU OK con bf16 (~3.5 min por clip 2.5 s 288×512) · GPU 8 GB | lite ✅ probado |
| T5-XXL fp8 (scaled) | Encoder de texto de LTX-Video 2B | Apache-2.0 | 5.2 GB | — | lite ✅ probado |
| Piper TTS (es_MX claude, es_AR daniela, en_US lessac) | Voice Generation, voces del Director | piper-tts: GPL-3.0 (programa) · voces: Apache-2.0 / MIT según su MODEL_CARD | 60–115 MB c/u | CPU, tiempo real | lite ✅ probado |
| BiRefNet (RemoveBackground core) | Background Replacement, Product Photography, Motion Control (recorte) | MIT | 0.4 GB | CPU/GPU | lite ⚠️ cableado, no probado aquí |
| SeedVR2 | Video Upscaler (IA) | Apache-2.0 | 4 GB | GPU ≥ 8 GB recomendado | pro/mid ⚠️ |
| Z-Image Turbo | Text to Image (pro) | Apache-2.0 | 20.7 GB en total | GPU 24 GB | pro ⚠️ |
| Qwen-Image 2512 | Text to Image (pro) | Apache-2.0 | 30 GB | GPU 32 GB | pro ⚠️ |
| Qwen-Image-Edit 2511 / 2509 | Image to Image, Face/Body Identity Lock, storyboard pro, producto, try-on, relight, ángulos | Apache-2.0 | 30–52 GB | GPU 32–48 GB | pro ⚠️ |
| LTX-2.3 (+ IC-LoRA) | Motion Control, Character Swap, Lip Sync | LTX-2 Community License (gratis < US$10M/año; revisar texto) | 41–42 GB | GPU 48 GB | pro ⚠️ |
| LTX-2.5 | Text/Image to Video (pro) | LTX-2 Community License | 71 GB | GPU ≥ 32 GB (oficial) | pro ⚠️ |
| Chatterbox multilingual | Clonación de voz (pro) | MIT | 3.2 GB | GPU 8 GB o CPU | ⚠️ requiere custom node `comfyui_fill-chatterbox` |
| SAM 3.1 | Segmentación en workflows de Rosesfield/Openjutsu | SAM License (Meta) — ver `workflows/sam-license.txt` | — | — | ⚠️ |
| FLUX.1 [schnell] / [dev] | No usado por defecto. schnell = Apache-2.0; dev = licencia **no comercial** | 12–24 GB | GPU 16–24 GB | — |
| Wan 2.1/2.2 (1.3B / 14B) | No usado por defecto (Openjutsu/OpenSfield sí); Apache-2.0 | 3–30 GB | GPU 8–24 GB | — |

✅ = generado de verdad en este repositorio · ⚠️ = workflow completo (grafo + bindings), no ejecutado aquí por falta de GPU.

## Lo que requiere créditos o APIs (no usado)

| Servicio | Dónde aparece | Estado en CHUIS |
|---|---|---|
| Comfy Cloud / nodos "partner" (Seedance, Kling, Nano Banana, GPT Image, ElevenLabs…) | OpenSfield, Rosesfield (`COMFY_API_KEY`) | **No integrado.** Cuestan créditos. |
| Meshy (3D) | `workflows/three-d-meshy-image` | En catálogo, ningún módulo lo usa. |
| Higgsfield | — | No usado. Solo inspiración funcional. |

## Comprobar qué tienes

```bash
python -m chuis doctor          # GPU/VRAM, ComfyUI, workflows listos y modelos faltantes por workflow
python scripts/models.py list   # catálogo lite
python scripts/models.py download lite
```
Cada `workflows/<id>/README.md` lista los archivos exactos, su carpeta de destino y el enlace de Hugging Face.
