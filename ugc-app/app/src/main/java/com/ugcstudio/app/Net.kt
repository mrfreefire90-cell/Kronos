package com.ugcstudio.app

import android.util.Base64
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.InputStream
import java.net.HttpURLConnection
import java.net.URL

class ApiException(message: String, val code: Int = 0) : Exception(message)

/** HTTP mínimo sin librerías externas. */
object Http {
    fun request(
        method: String,
        url: String,
        headers: Map<String, String>,
        body: ByteArray? = null,
        contentType: String? = null,
        service: String = "",
    ): String {
        val conn = URL(url).openConnection() as HttpURLConnection
        try {
            conn.requestMethod = method
            conn.connectTimeout = 30_000
            conn.readTimeout = 300_000
            headers.forEach { (k, v) -> conn.setRequestProperty(k, v) }
            if (body != null) {
                conn.doOutput = true
                if (contentType != null) conn.setRequestProperty("Content-Type", contentType)
                conn.setFixedLengthStreamingMode(body.size)
                conn.outputStream.use { it.write(body) }
            }
            val code = conn.responseCode
            val stream = if (code >= 400) conn.errorStream else conn.inputStream
            val text = stream?.use { it.readBytes().toString(Charsets.UTF_8) } ?: ""
            if (code >= 400) {
                val msg = try {
                    JSONObject(text).optJSONObject("error")?.optString("message")?.takeIf { it.isNotBlank() }
                } catch (e: Exception) { null } ?: text.take(600)
                val hint = when (code) {
                    401, 403 -> " (revisa tu API key de $service)"
                    429 -> " (límite de uso o sin crédito en $service)"
                    else -> ""
                }
                throw ApiException("$service · HTTP $code$hint: $msg", code)
            }
            return text
        } finally {
            conn.disconnect()
        }
    }
}

/** ChatGPT Images (OpenAI API): edita/combina la foto del personaje + producto. */
object OpenAIImages {

    fun edit(apiKey: String, model: String, prompt: String, images: List<ByteArray>): ByteArray {
        return try {
            editOnce(apiKey, model, prompt, images, highFidelity = true)
        } catch (e: ApiException) {
            // Algunos modelos no aceptan input_fidelity: reintentamos sin él.
            if (e.code == 400 && e.message?.contains("fidelity", ignoreCase = true) == true)
                editOnce(apiKey, model, prompt, images, highFidelity = false)
            else throw e
        }
    }

    private fun editOnce(
        apiKey: String, model: String, prompt: String, images: List<ByteArray>, highFidelity: Boolean,
    ): ByteArray {
        val boundary = "----UGCStudio${System.currentTimeMillis()}"
        val body = ByteArrayOutputStream()
        fun field(name: String, value: String) {
            body.write("--$boundary\r\nContent-Disposition: form-data; name=\"$name\"\r\n\r\n$value\r\n".toByteArray())
        }
        fun file(name: String, filename: String, bytes: ByteArray) {
            body.write(
                ("--$boundary\r\nContent-Disposition: form-data; name=\"$name\"; filename=\"$filename\"\r\n" +
                    "Content-Type: image/jpeg\r\n\r\n").toByteArray()
            )
            body.write(bytes)
            body.write("\r\n".toByteArray())
        }
        field("model", model)
        field("prompt", prompt)
        field("size", "1024x1536") // vertical
        field("quality", "high")
        field("n", "1")
        if (highFidelity) field("input_fidelity", "high")
        images.forEachIndexed { i, bytes -> file("image[]", "image$i.jpg", bytes) }
        body.write("--$boundary--\r\n".toByteArray())

        val text = Http.request(
            "POST", "https://api.openai.com/v1/images/edits",
            mapOf("Authorization" to "Bearer $apiKey"),
            body.toByteArray(), "multipart/form-data; boundary=$boundary", "OpenAI",
        )
        val item = JSONObject(text).getJSONArray("data").getJSONObject(0)
        val b64 = item.optString("b64_json")
        if (b64.isNotBlank()) return Base64.decode(b64, Base64.DEFAULT)
        val url = item.optString("url")
        if (url.isNotBlank()) return Web.download(url)
        throw ApiException("OpenAI no devolvió imagen")
    }
}

/** Veo (el modelo de video de Google Flow) vía Gemini API. */
object Veo {
    private const val BASE = "https://generativelanguage.googleapis.com/v1beta"

    /** Imagen → video de 8 s (9:16, 720p para poder extenderlo después). Devuelve la URI del video. */
    fun fromImage(
        apiKey: String, model: String, prompt: String, image: ByteArray, mime: String,
        onStatus: (String) -> Unit,
    ): String {
        val b64 = Base64.encodeToString(image, Base64.NO_WRAP)
        val imageVariants = listOf(
            JSONObject().put("bytesBase64Encoded", b64).put("mimeType", mime),
            JSONObject().put("inlineData", JSONObject().put("mimeType", mime).put("data", b64)),
        )
        val bodies = mutableListOf<JSONObject>()
        for (withPerson in listOf(true, false)) {
            for (img in imageVariants) {
                val params = JSONObject()
                    .put("aspectRatio", "9:16")
                    .put("resolution", "720p")
                    .put("durationSeconds", 8)
                if (withPerson) params.put("personGeneration", "allow_adult")
                bodies += JSONObject()
                    .put("instances", JSONArray().put(JSONObject().put("prompt", prompt).put("image", img)))
                    .put("parameters", params)
            }
        }
        val op = submit(apiKey, model, bodies)
        return poll(apiKey, op, onStatus)
    }

    /** Extiende un video generado por Veo (+7 s). Devuelve la URI del video completo. */
    fun extend(
        apiKey: String, model: String, prompt: String, videoUri: String,
        onStatus: (String) -> Unit,
    ): String {
        val videoVariants = listOf(
            JSONObject().put("uri", videoUri),
            JSONObject().put("uri", videoUri).put("mimeType", "video/mp4"),
        )
        val bodies = mutableListOf<JSONObject>()
        for (withPerson in listOf(true, false)) {
            for (v in videoVariants) {
                val params = JSONObject().put("aspectRatio", "9:16").put("resolution", "720p")
                if (withPerson) params.put("personGeneration", "allow_adult")
                bodies += JSONObject()
                    .put("instances", JSONArray().put(JSONObject().put("prompt", prompt).put("video", v)))
                    .put("parameters", params)
            }
        }
        val op = submit(apiKey, model, bodies)
        return poll(apiKey, op, onStatus)
    }

    fun download(apiKey: String, uri: String, dest: File) {
        Web.downloadToFile(uri, dest, mapOf("x-goog-api-key" to apiKey))
    }

    /** Envía la primera variante del cuerpo que la API acepte (400 = formato no aceptado → siguiente). */
    private fun submit(apiKey: String, model: String, bodies: List<JSONObject>): String {
        var last: ApiException? = null
        for (b in bodies) {
            try {
                val text = Http.request(
                    "POST", "$BASE/models/$model:predictLongRunning",
                    mapOf("x-goog-api-key" to apiKey),
                    b.toString().toByteArray(), "application/json", "Gemini/Veo",
                )
                return JSONObject(text).getString("name")
            } catch (e: ApiException) {
                if (e.code != 400) throw e
                last = e
            }
        }
        throw last ?: ApiException("Veo rechazó la solicitud")
    }

    private fun poll(apiKey: String, operation: String, onStatus: (String) -> Unit): String {
        val start = System.currentTimeMillis()
        while (true) {
            Thread.sleep(8000)
            val elapsed = (System.currentTimeMillis() - start) / 1000
            onStatus("Generando… ${elapsed}s")
            val j = JSONObject(
                Http.request("GET", "$BASE/$operation", mapOf("x-goog-api-key" to apiKey), service = "Gemini/Veo")
            )
            if (!j.optBoolean("done")) {
                if (elapsed > 20 * 60) throw ApiException("Tiempo de espera agotado (20 min)")
                continue
            }
            j.optJSONObject("error")?.let { throw ApiException("Veo: ${it.optString("message")}") }
            val resp = j.optJSONObject("response") ?: throw ApiException("Veo no devolvió respuesta")
            val gvr = resp.optJSONObject("generateVideoResponse") ?: resp
            val samples = gvr.optJSONArray("generatedSamples") ?: gvr.optJSONArray("generatedVideos")
            if (samples == null || samples.length() == 0) {
                val reasons = gvr.optJSONArray("raiMediaFilteredReasons")?.toString() ?: ""
                throw ApiException(
                    "Google bloqueó el video por sus filtros de seguridad. $reasons\n" +
                        "Prueba con otra foto del personaje (que no sea de una persona famosa ni menor de edad)."
                )
            }
            return samples.getJSONObject(0).getJSONObject("video").getString("uri")
        }
    }
}

/** Descargas y extracción de la imagen del producto desde un link de TikTok. */
object Web {
    private const val MOBILE_UA =
        "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) " +
            "Chrome/124.0.0.0 Mobile Safari/537.36"

    fun download(url: String, maxBytes: Int = 50 * 1024 * 1024): ByteArray {
        val conn = open(url, emptyMap())
        try {
            if (conn.responseCode >= 400) throw ApiException("No se pudo descargar (HTTP ${conn.responseCode})")
            return conn.inputStream.use { readLimited(it, maxBytes) }
        } finally {
            conn.disconnect()
        }
    }

    fun downloadToFile(url: String, dest: File, headers: Map<String, String>) {
        val conn = open(url, headers)
        try {
            if (conn.responseCode >= 400) throw ApiException("No se pudo descargar el video (HTTP ${conn.responseCode})")
            conn.inputStream.use { input -> dest.outputStream().use { input.copyTo(it) } }
        } finally {
            conn.disconnect()
        }
    }

    /** Sigue redirecciones a mano; las cabeceras (API key) solo se envían al host original. */
    private fun open(url: String, headers: Map<String, String>): HttpURLConnection {
        val originalHost = URL(url).host
        var current = url
        repeat(8) {
            val u = URL(current)
            val conn = u.openConnection() as HttpURLConnection
            conn.instanceFollowRedirects = false
            conn.connectTimeout = 20_000
            conn.readTimeout = 120_000
            conn.setRequestProperty("User-Agent", MOBILE_UA)
            conn.setRequestProperty("Accept-Language", "es-ES,es;q=0.9,en;q=0.8")
            if (u.host == originalHost) headers.forEach { (k, v) -> conn.setRequestProperty(k, v) }
            val code = conn.responseCode
            if (code in 300..399) {
                val loc = conn.getHeaderField("Location") ?: return conn
                current = URL(u, loc).toString()
                conn.disconnect()
            } else {
                return conn
            }
        }
        throw ApiException("Demasiadas redirecciones")
    }

    private fun readLimited(input: InputStream, max: Int): ByteArray {
        val out = ByteArrayOutputStream()
        val buf = ByteArray(16 * 1024)
        while (true) {
            val n = input.read(buf)
            if (n < 0) break
            out.write(buf, 0, n)
            if (out.size() > max) break
        }
        return out.toByteArray()
    }

    /** Devuelve la URL de la imagen principal del producto/video del link de TikTok. */
    fun findProductImage(link: String): String {
        val html = download(link.trim(), 4 * 1024 * 1024).toString(Charsets.UTF_8)

        val metaPatterns = listOf(
            Regex("""<meta[^>]+property=["']og:image["'][^>]*content=["']([^"']+)["']""", RegexOption.IGNORE_CASE),
            Regex("""<meta[^>]+content=["']([^"']+)["'][^>]*property=["']og:image["']""", RegexOption.IGNORE_CASE),
            Regex("""<meta[^>]+name=["']twitter:image["'][^>]*content=["']([^"']+)["']""", RegexOption.IGNORE_CASE),
        )
        for (p in metaPatterns) {
            p.find(html)?.let { return clean(it.groupValues[1]) }
        }

        // TikTok Shop / páginas con JSON embebido: buscamos imágenes del CDN de TikTok.
        val unescaped = html.replace("\\u002F", "/").replace("\\/", "/")
        val keyed = Regex(""""(?:cover|originCover|thumb_url|main_image|url_list)"\s*:\s*\[?\s*"(https://[^"]+)"""")
        keyed.find(unescaped)?.let { return clean(it.groupValues[1]) }

        val cdn = Regex("""https://p\d+-[a-z0-9.-]+\.(?:tiktokcdn|ibyteimg|tiktokcdn-us)\.com/[^"'\s<>]+""")
        cdn.find(unescaped)?.let { return clean(it.value) }

        throw ApiException(
            "No encontré la imagen del producto en ese link. Usa \"Subir foto manual\" con una captura del producto."
        )
    }

    private fun clean(s: String) = s.replace("&amp;", "&").replace("\\u0026", "&")
}
