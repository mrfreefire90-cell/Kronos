"""The 22 CHUIS AI STUDIO modules.

Each module names:
  engines  – workflows per tier ("lite" runs on CPU / <=8 GB, "pro" needs a 24-48 GB GPU),
             or "local" for tools that run in Python/ffmpeg without ComfyUI
  fields   – the form the web UI renders (name, type, default)
  status   – honest state: "tested" (real run in this repo), "wired" (graph + bindings
             complete, not yet run here), "pipeline" (combines tested parts)
"""
from __future__ import annotations

F = dict  # field helper


def f(name, type_="text", default=None, label=None, options=None, help_=None):
    d = {"name": name, "type": type_, "label": label or name}
    if default is not None:
        d["default"] = default
    if options:
        d["options"] = options
    if help_:
        d["help"] = help_
    return d


ASPECT = f("aspect", "select", "9:16", "Formato", ["9:16", "16:9", "1:1"])
SEED = f("seed", "number", -1, "Seed (-1 = aleatorio)")
PROMPT = f("prompt", "textarea", "", "Prompt")

MODULES: list[dict] = [
    {"id": "text-to-image", "num": 1, "name": "Text to Image", "cat": "Imagen",
     "engines": {"lite": "image-sd-turbo", "pro": "image-z-image-turbo", "alt": ["image-qwen-image-2512", "image-ming-image-0-1-design"]},
     "fields": [PROMPT, ASPECT, f("count", "number", 1, "Cantidad"), SEED], "status": "tested"},
    {"id": "image-to-image", "num": 2, "name": "Image to Image", "cat": "Imagen",
     "engines": {"lite": "edit-sd-turbo-img2img", "pro": "edit-qwen-image-edit-2511"},
     "fields": [f("image", "file", label="Imagen"), PROMPT, f("strength", "number", 0.55, "Fuerza (lite)"), ASPECT, SEED],
     "status": "tested"},
    {"id": "text-to-video", "num": 3, "name": "Text to Video", "cat": "Video",
     "engines": {"lite": "video-ltxv-2b-text", "pro": "video-ltx-2-5-text"},
     "fields": [PROMPT, ASPECT, f("seconds", "number", 2, "Segundos"), SEED], "status": "tested"},
    {"id": "image-to-video", "num": 4, "name": "Image to Video", "cat": "Video",
     "engines": {"lite": "video-ltxv-2b-image", "pro": "video-ltx-2-5-start-frame"},
     "fields": [f("image", "file", label="Imagen inicial"), PROMPT, ASPECT, f("seconds", "number", 2, "Segundos"), SEED],
     "status": "tested"},
    {"id": "motion-control", "num": 5, "name": "Motion Control", "cat": "Video",
     "engines": {"pro": "motion-ltx-2-3-ic-lora", "alt": ["motion-guide-ltx-2-3-ic-lora", "motion-guide-ltx-2-5"]},
     "fields": [f("photo", "file", label="Imagen del personaje"), f("clip", "file", label="Video de referencia"),
                f("background", "file", label="Imagen del escenario (opcional)"),
                f("scene", "textarea", "", "Descripción de la escena"), SEED],
     "status": "wired", "requires": "GPU 48 GB (LTX-2.3 + IC-LoRA, 41.7 GB de modelos)"},
    {"id": "character-swap", "num": 6, "name": "Character Swap", "cat": "Video",
     "engines": {"pro": "motion-swap-ltx-2-3"},
     "fields": [f("clip", "file", label="Video"), f("reference", "file", label="Personaje nuevo"),
                f("target", "text", "person", "A quién reemplazar"), PROMPT, SEED],
     "status": "wired", "requires": "GPU 24-48 GB + custom nodes comfyui-kjnodes, comfyui-bfsnodes"},
    {"id": "background-replacement", "num": 7, "name": "Background Replacement", "cat": "Imagen",
     "engines": {"lite": "background-removal-transparent", "local": "composite", "video": "video-edit-background-birefnet"},
     "fields": [f("image", "file", label="Imagen con sujeto"), f("background", "file", label="Fondo nuevo (opcional)"),
                f("background_prompt", "textarea", "", "O describe el fondo"), ASPECT, SEED],
     "status": "pipeline"},
    {"id": "face-identity-lock", "num": 8, "name": "Face Identity Lock", "cat": "Identidad",
     "engines": {"lite": "edit-sd-turbo-img2img", "pro": "edit-qwen-image-edit-2511"},
     "fields": [f("character", "text", "", "Personaje (de la biblioteca)"), f("image", "file", label="Rostro de referencia"),
                PROMPT, f("strength", "number", 0.45, "Fuerza (lite)"), SEED],
     "status": "pipeline", "note": "Lite: img2img desde la hoja del personaje con seed fija (aproximado). "
                                   "Pro: Qwen-Image-Edit 2511 con la imagen de referencia (fiel)."},
    {"id": "body-identity-lock", "num": 9, "name": "Body Identity Lock", "cat": "Identidad",
     "engines": {"pro": "try-on-qwen-image-edit-2511", "alt": ["angles-set-qwen-image-edit-2511"]},
     "fields": [f("person", "file", label="Persona"), f("clothes", "file", label="Ropa / cuerpo de referencia"), PROMPT, SEED],
     "status": "wired", "requires": "GPU 32 GB (Qwen-Image-Edit 2511)"},
    {"id": "lip-sync", "num": 10, "name": "Lip Sync", "cat": "Audio",
     "engines": {"pro": "lipsync-photo-ltx-2-3"},
     "fields": [f("photo", "file", label="Foto"), f("audio", "file", label="Audio (o usa texto)"),
                f("text", "textarea", "", "Texto para voz (si no hay audio)"), f("scene", "textarea", "", "Escena"), SEED],
     "status": "wired", "requires": "GPU 48 GB (LTX-2.3, 42.3 GB de modelos)"},
    {"id": "ugc-studio", "num": 11, "name": "AI UGC Studio", "cat": "Estudios",
     "engines": {"pipeline": "ugc"},
     "fields": [f("product", "text", "", "Producto"), f("image", "file", label="Imagen del producto/creador (opcional)"),
                f("script", "textarea", "", "Guion (vacío = automático)"), f("voice", "select", "es-ar-female", "Voz",
                ["es-ar-female", "es-mx-male", "en-us"]), ASPECT, f("seconds", "number", 15, "Duración")],
     "status": "pipeline"},
    {"id": "cinema-studio", "num": 12, "name": "Cinema Studio", "cat": "Estudios",
     "engines": {"pipeline": "cinema"},
     "fields": [PROMPT, f("genre", "select", "drama", "Género", ["drama", "thriller", "romance", "acción", "comedia", "sci-fi", "terror", "telenovela"]),
                f("camera", "select", "dolly in", "Cámara", ["static", "dolly in", "dolly out", "pan left", "pan right", "orbit", "crane up", "handheld"]),
                f("lens", "select", "35mm", "Lente", ["24mm", "35mm", "50mm", "85mm", "135mm"]),
                f("lighting", "select", "golden hour", "Luz", ["golden hour", "neon noir", "soft daylight", "low key", "high key", "candlelight"]),
                f("output", "select", "video", "Salida", ["image", "video"]), ASPECT, SEED],
     "status": "pipeline"},
    {"id": "storyboard", "num": 13, "name": "Storyboard Generator", "cat": "Dirección",
     "engines": {"lite": "image-sd-turbo", "pro": "storyboard-qwen-image-edit-2511"},
     "fields": [f("idea", "textarea", "", "Idea"), f("scenes", "number", 4, "Escenas"), ASPECT, SEED],
     "status": "pipeline"},
    {"id": "video-director", "num": 14, "name": "Video Director", "cat": "Dirección",
     "engines": {"pipeline": "director"},
     "fields": [f("idea", "textarea", "", "Idea"), f("duration", "select", "15", "Duración (s)", ["15", "30", "60", "78", "90"]),
                ASPECT, f("style", "text", "cinematic, photorealistic", "Estilo"),
                f("voice", "select", "es-mx-male", "Voz", ["es-mx-male", "es-ar-female", "en-us"]),
                f("animate", "select", "ai", "Animación", ["ai", "kenburns"])],
     "status": "pipeline"},
    {"id": "viral-remake", "num": 15, "name": "Viral Video Recreation", "cat": "Dirección",
     "engines": {"pipeline": "viral"},
     "fields": [f("clip", "file", label="Video viral de referencia"), f("character", "textarea", "", "Tu personaje / producto"),
                f("style", "text", "cinematic", "Estilo"), ASPECT, f("max_shots", "number", 6, "Máx. tomas")],
     "status": "pipeline"},
    {"id": "product-photography", "num": 16, "name": "Product Photography", "cat": "Estudios",
     "engines": {"lite": "background-removal-transparent", "pro": "ads-qwen-image-edit-2511", "alt": ["relight-qwen-image-edit-2509"]},
     "fields": [f("image", "file", label="Foto del producto"), f("scene", "textarea", "marble podium, soft studio light, luxury", "Escena"),
                ASPECT, SEED],
     "status": "pipeline"},
    {"id": "ai-influencer", "num": 17, "name": "AI Influencer Studio", "cat": "Identidad",
     "engines": {"lite": "image-sd-turbo", "pro": "angles-set-qwen-image-edit-2511"},
     "fields": [f("name", "text", "", "Nombre"), f("description", "textarea", "", "Descripción física y estilo"),
                f("looks", "number", 4, "Looks"), SEED],
     "status": "pipeline"},
    {"id": "video-upscaler", "num": 18, "name": "Video Upscaler", "cat": "Post",
     "engines": {"local": "lanczos", "pro": "upscale-video-seedvr2"},
     "fields": [f("video", "file", label="Video"), f("scale", "number", 2, "Escala"),
                f("mode", "select", "lanczos", "Modo", ["lanczos", "seedvr2"])],
     "status": "tested", "note": "lanczos = escalado clásico (no IA). seedvr2 = IA, GPU ~4 GB + custom-free core nodes."},
    {"id": "voice-generation", "num": 19, "name": "Voice Generation", "cat": "Audio",
     "engines": {"local": "piper", "pro": "voice-chatterbox"},
     "fields": [f("text", "textarea", "", "Texto"), f("voice", "select", "es-mx-male", "Voz", ["es-mx-male", "es-ar-female", "en-us"]),
                f("speed", "number", 1.0, "Velocidad")],
     "status": "tested", "note": "Piper (local, CPU). Clonación de voz: Chatterbox (pro, custom node)."},
    {"id": "asset-library", "num": 20, "name": "Asset Library", "cat": "Biblioteca",
     "engines": {"local": "library"}, "fields": [], "status": "tested"},
    {"id": "video-editor", "num": 21, "name": "Video Editor", "cat": "Post",
     "engines": {"local": "ffmpeg"},
     "fields": [f("clips", "text", "", "Clips (rutas separadas por coma)"), ASPECT, f("crossfade", "number", 0.3, "Crossfade (s)"),
                f("music", "file", label="Música (opcional)")],
     "status": "tested"},
    {"id": "reference-analyzer", "num": 22, "name": "Reference Video Analyzer", "cat": "Dirección",
     "engines": {"local": "analyze"},
     "fields": [f("clip", "file", label="Video de referencia"), f("threshold", "number", 0.3, "Sensibilidad de corte")],
     "status": "tested"},
]

BY_ID = {m["id"]: m for m in MODULES}
