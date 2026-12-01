# UGC Studio (Android)

App Android que genera videos UGC de 15 s para TikTok: tu personaje modelando
ropa/producto frente al espejo.

## Flujo
1. **Sube la foto de tu personaje.**
2. **Pega el link de TikTok** del producto (o compártelo desde TikTok → UGC Studio).
   La app extrae la foto del producto. Si falla, usa *Subir foto manual*.
3. Elige **Mujer** u **Hombre** (cambia las poses y el estilo).
4. **Generar video**:
   - Paso 1 – `fal-ai/nano-banana/edit`: crea una selfie en el espejo del personaje con el producto puesto (9:16).
   - Paso 2 – `fal-ai/kling-video/v3/pro/image-to-video`: anima esa foto 15 s con poses de modelo.
5. **Guardar** (Galería › Movies/UGCStudio) o **Subir a TikTok** (menú compartir).

## Requisitos
- Una API key de [fal.ai](https://fal.ai/dashboard/keys) con crédito. Se pone en ⚙ API.
- Costo aproximado por video: ~$0.04 la foto + ~$1.70 el video de 15 s (Kling 3.0 sin audio, $0.112/s).
- Android 10 o superior.

Los modelos y la duración se pueden cambiar en ⚙ API (por ejemplo, otro modelo de video de fal).

## Obtener el APK
GitHub Actions compila el APK en cada push que toca `ugc-app/`:
**Actions › UGC Studio APK › último run › Artifacts › UGCStudio-apk**.
Descomprime el zip e instala `app-release.apk` (activa "instalar apps desconocidas").

Compilación local: `cd ugc-app && gradle assembleRelease` (Android SDK 34 + JDK 17).
