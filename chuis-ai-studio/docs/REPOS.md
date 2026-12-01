# Análisis de los repositorios de referencia (inspeccionados el 2026-12-01)

| Repo | Licencia | Stack | Qué hace | Qué reutiliza CHUIS |
|---|---|---|---|---|
| [Comfy-Org/ComfyUI](https://github.com/Comfy-Org/ComfyUI) 0.47.0 | GPL-3.0 | Python/PyTorch | Motor de nodos; API HTTP `/prompt`, `/history`, `/queue`, `/interrupt`, `/upload/image`, `/view`, `/free` | Es el motor. CHUIS lo instala aparte (no se copia su código) y lo maneja por HTTP → el código de CHUIS no queda bajo GPL. |
| [rossaai/rosesfield](https://github.com/rossaai/rosesfield) | MIT | Bun/TypeScript + workflows | 25+ apps estilo Higgsfield; 36 workflows en formato API con `entry.json` (bindings de entradas → nodo/campo) | **Los 36 workflows se copian tal cual** a `workflows/` (con su NOTICE y licencia MIT). CHUIS adopta su formato `entry.json` y agrega 4 workflows lite propios en el mismo formato. |
| [codyclack/opensfield](https://github.com/codyclack/opensfield) | MIT | FastAPI + estático | 146 herramientas, 83 apps; modo mock; runner HTTP para ComfyUI propio; muchos módulos usan Comfy Cloud/partner (créditos) | Ideas de arquitectura (manifest por herramienta, runner HTTP, cola con timeout, modo de trabajo local). No se copió código. Sus grafos locales (`ltx23_i2v_local`, `qwen_edit_2511_two_image`) equivalen a workflows ya presentes vía Rosesfield. |
| [D3voz/openjutsu](https://github.com/D3voz/openjutsu) | MIT | Next.js + `@comfyorg/sdk` | Character/object swap en video con MiniMax H3 + SAM 3.1 + Qwen3-VL; requiere NVIDIA 16 GB + 64 GB RAM y ~12 custom node packs | Referencia para Character Swap avanzado. No integrado: depende de muchos custom nodes y GPU. Sus `workflows/*.api.json` pueden enviarse con la herramienta MCP `submit_raw_workflow`. |
| [MajoorWaldi/HyperKut-Studio](https://github.com/MajoorWaldi/HyperKut-Studio) | MIT (ver LICENSES.md / THIRD_PARTY_NOTICES) | Python backend + frontend; requiere el node pack ComfyUI-Majoor-VideoTools | Estudio de edición: remix de referencia, idea→brief→plan→tomas→timeline | Inspiró el flujo del Video Director (plan por tomas, regenerar una toma, timeline) y el análisis de referencia. No se copió código. |

## Componentes compatibles identificados
- **API de ComfyUI** (core) → `chuis/comfy_client.py`, usado por la web, el CLI y el MCP.
- **Formato `entry.json`** de Rosesfield → `chuis/workflows.py` (binder genérico; soporta una entrada → varios nodos).
- **Nodos core** suficientes para lite: `CheckpointLoaderSimple`, `SDTurboScheduler`, `SamplerCustom`, `LTXVImgToVideo`,
  `EmptyLTXVLatentVideo`, `LTXVScheduler`, `CreateVideo`, `SaveVideo`, `RemoveBackground`.
- **Custom nodes** solo los necesitan algunos workflows pro: `comfyui-kjnodes`, `comfyui-bfsnodes` (character swap),
  `comfyui-wanvideowrapper`, `comfyui_audiotools`, `comfyui-videohelpersuite`, `comfyui-depthanythingv3`,
  `comfyui-ltxvideo`, `comfyui_fill-chatterbox`. `python -m chuis doctor` y la herramienta MCP `describe_workflow`
  dicen cuáles faltan.
