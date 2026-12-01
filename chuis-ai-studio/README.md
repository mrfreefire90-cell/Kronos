# CHUIS AI STUDIO v1.0

Plataforma privada de generación de imágenes, video, voz y edición, sobre **ComfyUI** y **modelos abiertos que corren
en tu máquina**. Inspirada en las funciones de Higgsfield; sin APIs de pago.

- **Web UI** con los 22 módulos → `http://127.0.0.1:7860`
- **CLI** `python -m chuis …` (lo que usan las skills)
- **14 skills de Claude Code** en `.claude/skills/` (`/video-director`, `/image-generator`, `/motion-control`, …)
- **Servidor MCP** `chuis-comfyui` (Claude ↔ ComfyUI: enviar workflows, progreso, cancelar, resultados, guardar)
- **42 workflows** ComfyUI: 36 de Rosesfield (MIT) + 4 lite propios, todos con bindings de entrada declarados

## Instalación

```bash
cd chuis-ai-studio
bash scripts/install.sh      # ComfyUI + venv + PyTorch (CUDA si hay NVIDIA) + modelos lite (~17 GB)
bash scripts/start.sh        # ComfyUI :8188 + CHUIS :7860
.venv/bin/python -m chuis doctor
```
Requisitos: Python 3.10+, ffmpeg, git, ~25 GB libres para el tier lite. Windows: usar WSL2.

## Tiers

| Tier | Hardware | Modelos | Qué funciona |
|---|---|---|---|
| **lite** | CPU (16 GB RAM) o GPU ≤ 8 GB | SD-Turbo, LTX-Video 2B distilled, Piper, BiRefNet | Imagen, img2img, texto/imagen→video, storyboard, Video Director completo (sin lip sync), UGC, Cinema, viral remake, producto, influencer, voz, editor, analizador, upscaler clásico |
| **pro** | GPU 24–48 GB (local o [remota](docs/REMOTE_GPU.md)) | Z-Image, Qwen-Image(-Edit), LTX-2.3/2.5, SeedVR2 | Además: Motion Control, Character Swap, Lip Sync, identidad facial/corporal fiel, video de mayor calidad |

`auto` elige *pro* cuando ComfyUI reporta ≥ 24 GB de VRAM. Forzar: `--tier lite|pro` o `CHUIS_TIER`.

## Video Director

```bash
# con plan escrito por Claude (recomendado: /video-director en Claude Code lo escribe por ti)
.venv/bin/python -m chuis director --plan plan.json --project mi-corto
# solo con la idea (plan de plantilla, sin LLM)
.venv/bin/python -m chuis director --idea "una barista encuentra un mensaje en una taza" --duration 30 --aspect 9:16
```
Pasos: historia → guion (`storyboard/script.md`) → personajes (`characters/`) → storyboard (`storyboard/storyboard.jpg`)
→ una imagen independiente por escena (`images/`) → cada escena animada por separado y, si excede el límite del modelo,
dividida en clips encadenados (`clips/`) → voces Piper (`audio/`) → lip sync (pro) → edición con crossfades y subtítulos
→ `final/<titulo>.mp4` + `final/report.json`. Duraciones 15/30/60/78/90 s; formatos 9:16, 16:9, 1:1.

## Estructura de proyecto
```
projects/<nombre>/
  references/ characters/ storyboard/ images/ clips/ audio/ workflows/ final/
  project.json     # historial: workflow, entradas, salidas, prompt_id, segundos
```
Cada grafo enviado a ComfyUI se guarda en `workflows/*.api.json` (reproducible: arrástralo a ComfyUI).

## MCP
`.mcp.json` (raíz del repo) registra `chuis-comfyui`. Herramientas: `comfy_status`, `list_workflows`, `describe_workflow`,
`submit_workflow`, `submit_raw_workflow`, `get_progress`, `cancel_job`, `get_results`, `free_memory`, `list_models`,
`list_modules`, `run_module`, `list_projects`.

## Documentación
- [docs/STATUS.md](docs/STATUS.md) — qué se probó de verdad y qué no
- [docs/MODELS.md](docs/MODELS.md) — modelos, licencias, memoria, locales vs. de pago
- [docs/REPOS.md](docs/REPOS.md) — análisis de ComfyUI, OpenSfield, Openjutsu, HyperKut, Rosesfield
- [docs/REMOTE_GPU.md](docs/REMOTE_GPU.md) — usar una GPU remota (propuesta; nada se contrata sin permiso)

## Licencias
Código de CHUIS: MIT. `workflows/` de Rosesfield: MIT (`workflows/LICENSE-rosesfield-MIT`, `workflows/NOTICE`).
ComfyUI (GPL-3.0) se instala aparte y se usa por HTTP. Cada modelo tiene su licencia ([docs/MODELS.md](docs/MODELS.md)).
No uses la plataforma para suplantar a personas reales ni para contenido sin derechos.
