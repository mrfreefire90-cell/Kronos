# UGC Studio (Android)

App Android que genera videos UGC de 15 s para TikTok: tu personaje modelando
ropa/producto frente al espejo.

## Flujo
1. **Sube la foto de tu personaje.**
2. **Pega el link de TikTok** del producto (o compártelo desde TikTok → UGC Studio).
   La app extrae la foto del producto. Si falla, usa *Subir foto manual*.
3. Elige **Mujer** u **Hombre** (cambia las poses y el estilo).
4. **Generar video**:
   - Paso 1 – **ChatGPT Images** (OpenAI API, `gpt-image-1`): crea una selfie vertical en el espejo
     del personaje con el producto puesto.
   - Paso 2 – **Veo 3.1** (el modelo de Google Flow, vía Gemini API): anima la foto 8 s con poses de modelo.
   - Paso 3 – **Extensión de Veo** (+7 s) → video final de **15 s**.
5. **Guardar** (Galería › Movies/UGCStudio) o **Subir a TikTok** (menú compartir).

## Requisitos
- **API key de OpenAI** (platform.openai.com/api-keys, con saldo). La suscripción de ChatGPT Plus no incluye API.
- **API key de Google Gemini** (aistudio.google.com/apikey, con facturación activada para Veo).
  Flow no tiene API propia; usa el mismo modelo Veo.
- Android 10 o superior.

Costo aproximado por video: ~$0.20 la foto + Veo 3.1 ~$0.40/s × 15 s ≈ $6.
Con `veo-3.1-fast-generate-preview` (⚙ API) baja a ~$0.15/s ≈ $2.25.
Desmarcando "Video de 15 s" se hace solo el clip de 8 s.

## Obtener el APK
GitHub Actions compila el APK en cada push que toca `ugc-app/`:
**Actions › UGC Studio APK › último run › Artifacts › UGCStudio-apk**.
Descomprime el zip e instala `app-release.apk` (activa "instalar apps desconocidas").

Compilación local: `cd ugc-app && gradle assembleRelease` (Android SDK 34 + JDK 17).
