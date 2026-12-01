# Estado de verificación (2026-12-01)

## Entorno de prueba
Contenedor en la nube **sin GPU**: Linux x86_64, 4 CPU, 15.7 GB RAM, Python 3.13, ComfyUI 0.47.0, PyTorch 2.15 (CPU).
Tu computadora no estaba conectada a esta sesión, así que **tu GPU/VRAM no se pudo detectar**: ejecuta
`python -m chuis doctor` en tu equipo. ComfyUI corrió con `--cpu --bf16-unet --fp8_e4m3fn-text-enc --cache-none`
(sin `--bf16-unet` LTX-Video se carga en fp32 y el kernel lo mata por memoria con 15 GB).

## Generado de verdad (tier lite, CPU)

| Prueba | Resultado | Tiempo CPU |
|---|---|---|
| Text to Image (SD-Turbo, 512², 2 pasos) | PNG correcto | 18 s |
| Image to Video (LTX-Video 2B distilled, 384², 25 frames, 8 pasos) | MP4 con movimiento real, identidad conservada | 1 min 44 s |
| Video Director 15 s 9:16 (`plan` escrito a mano, 3 escenas × 5 s, clips de 2.5 s encadenados) | ver tabla abajo | ver abajo |
| Voice Generation (Piper es_AR) | WAV | < 2 s |
| Video Editor (concat 2 clips + crossfade, 9:16) | MP4 576×1024 | segundos |
| Reference Video Analyzer | JSON con tomas, fps, ritmo, energía de movimiento, keyframes | segundos |
| Video Upscaler (Lanczos ×2, **no IA**) | 288×512 → 576×1024 | segundos |
| Background Replacement (BiRefNet + fondo SD-Turbo + composición) | PNG correcto | ~3 min (en cola tras el director) |
| MCP server (stdio real): `comfy_status`, `get_progress`, `list_models`, `list_workflows` | OK | — |
| Web UI (FastAPI + estático): módulos, sistema, biblioteca | OK (capturas en Playwright) | — |
| Tests offline `pytest tests` | 13/13 | < 1 s |

### Video Director — prueba completa real (`docs/media/ejemplo-*`)
`python -m chuis director --plan docs/media/ejemplo-plan.json --project la-ultima-taza --tier lite` con `CHUIS_LITE_CLIP_SECONDS=2.5`:

| Paso | Qué produjo |
|---|---|
| 1–2 historia + guion | `storyboard/plan.json`, `storyboard/script.md` (plan escrito a mano, como lo escribiría Claude) |
| 3 personajes | `characters/lucia.png` (SD-Turbo, seed fija) |
| 4–5 storyboard + imágenes independientes | 3 frames `images/scene_0N.png` + `storyboard/storyboard.jpg` |
| 6 animación | 6 clips LTX-Video 2B (2 por escena, el 2º continúa desde el último frame del 1º), ~3.5 min c/u |
| 7 voces | 3 WAV Piper es_AR |
| 8 lip sync | **omitido** (tier lite) y registrado en `report.json` |
| 9–10 edición + exportación | `final/la-ultima-taza.mp4`: H.264 + AAC, 576×1024, **15.000 s**, crossfades, subtítulos quemados + `.srt` |

Tiempo total: 20 min 45 s en CPU. Re-ensamblar con los clips ya generados: 13 s.
También probados por la ruta de módulos: Text to Video (LTX 2B, 1 s 16:9, 92 s) e Image to Image (SD-Turbo, 14 s).


## Cableado pero NO ejecutado aquí (necesita GPU 24–48 GB o custom nodes)
Motion Control (LTX-2.3 IC-LoRA), Character Swap (LTX-2.3 + kjnodes/bfsnodes), Lip Sync (LTX-2.3),
Body Identity Lock (Qwen-Image-Edit try-on), Face Identity Lock pro, Text/Image to Video pro (LTX-2.5),
Text to Image pro (Z-Image / Qwen-Image), Storyboard pro, Product Photography pro (Qwen ads), Video Upscaler IA (SeedVR2),
clonación de voz (Chatterbox). Para todos: grafo API + bindings verificados por test (cada entrada apunta a un nodo real) y
comprobación estática de que las entradas que envía `studio.py` existen. Pueden fallar por versiones de nodos o modelos
faltantes: `python -m chuis doctor` y la herramienta MCP `describe_workflow` lo indican antes de enviar.

## Limitaciones conocidas (honestas)
- **Continuidad facial en lite**: SD-Turbo no tiene adaptador de identidad; la continuidad sale solo del mismo texto de
  personaje + misma seed, y **varía entre escenas** (peinado, rasgos). La continuidad fiel es la ruta pro
  (Qwen-Image-Edit con la hoja del personaje como referencia). Dentro de una escena sí se mantiene (el video parte de la imagen).
- **Lip sync** solo en pro. En lite el Director pone la voz sobre el clip y lo dice en `final/report.json`.
- **Plan sin Claude**: `auto_plan` es una plantilla de 5 beats, no escritura creativa. La historia/guion buenos los
  escribe Claude con `/video-director` (o un LLM local con `CHUIS_LLM=ollama`, **no probado**).
- Algunos workflows de Rosesfield tienen variantes que su catálogo TS aplica antes de enviar (p. ej. "sin sonido",
  máscaras opcionales). CHUIS porta la de `video-ltx-2-5-start-frame` (sin last frame); las demás corren con sus valores por defecto.
- `animate=kenburns` es un movimiento de cámara sobre la imagen fija (ffmpeg), **no** movimiento IA; se marca en el reporte.
- Velocidad en CPU: ~3.5 min por clip de 2.5 s a 288×512. Un video de 90 s en CPU tomaría ~2 horas; usa GPU.
- `install.sh` no se ejecutó de punta a punta en este contenedor (la instalación se hizo paso a paso con los mismos comandos;
  el índice de PyTorch CUDA estaba bloqueado por la red del contenedor).
- Windows nativo no probado (usar WSL2).
