package com.ugcstudio.app

import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.InputStream
import java.net.HttpURLConnection
import java.net.URL

class ApiException(message: String) : Exception(message)

/** Cliente mínimo para la API de cola de fal.ai (https://fal.ai). */
object Fal {

    fun run(
        apiKey: String,
        model: String,
        input: JSONObject,
        onStatus: (String) -> Unit,
    ): JSONObject {
        val submitted = JSONObject(http("POST", "https://queue.fal.run/$model", apiKey, input.toString()))
        val statusUrl = submitted.getString("status_url")
        val responseUrl = submitted.getString("response_url")

        val start = System.currentTimeMillis()
        while (true) {
            Thread.sleep(4000)
            val st = JSONObject(http("GET", statusUrl, apiKey, null))
            val elapsed = (System.currentTimeMillis() - start) / 1000
            when (st.optString("status")) {
                "COMPLETED" -> break
                "IN_QUEUE" -> onStatus("En cola (posición ${st.optInt("queue_position", 0)}) · ${elapsed}s")
                "IN_PROGRESS" -> onStatus("Procesando… ${elapsed}s")
                else -> onStatus("${st.optString("status")} · ${elapsed}s")
            }
            if (elapsed > 25 * 60) throw ApiException("Tiempo de espera agotado (25 min)")
        }
        return JSONObject(http("GET", responseUrl, apiKey, null))
    }

    private fun http(method: String, url: String, apiKey: String, body: String?): String {
        val conn = URL(url).openConnection() as HttpURLConnection
        try {
            conn.requestMethod = method
            conn.connectTimeout = 30_000
            conn.readTimeout = 120_000
            conn.setRequestProperty("Authorization", "Key $apiKey")
            conn.setRequestProperty("Accept", "application/json")
            if (body != null) {
                conn.doOutput = true
                conn.setRequestProperty("Content-Type", "application/json")
                conn.outputStream.use { it.write(body.toByteArray(Charsets.UTF_8)) }
            }
            val code = conn.responseCode
            val stream = if (code >= 400) conn.errorStream else conn.inputStream
            val text = stream?.use { it.readBytes().toString(Charsets.UTF_8) } ?: ""
            if (code >= 400) {
                val hint = when (code) {
                    401, 403 -> " (revisa tu API key de fal.ai)"
                    422 -> " (parámetros no válidos para este modelo)"
                    else -> ""
                }
                throw ApiException("Error HTTP $code$hint: ${text.take(600)}")
            }
            return text
        } finally {
            conn.disconnect()
        }
    }
}

/** Descargas simples y extracción de la imagen del producto desde un link de TikTok. */
object Web {
    private const val MOBILE_UA =
        "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) " +
            "Chrome/124.0.0.0 Mobile Safari/537.36"

    fun download(url: String, maxBytes: Int = 50 * 1024 * 1024): ByteArray {
        val conn = open(url)
        try {
            if (conn.responseCode >= 400) throw ApiException("No se pudo descargar (HTTP ${conn.responseCode})")
            return conn.inputStream.use { readLimited(it, maxBytes) }
        } finally {
            conn.disconnect()
        }
    }

    fun openStream(url: String): InputStream = open(url).inputStream

    private fun open(url: String): HttpURLConnection {
        var current = url
        // Seguimos redirecciones a mano (vm.tiktok.com → www.tiktok.com, etc.)
        repeat(8) {
            val conn = URL(current).openConnection() as HttpURLConnection
            conn.instanceFollowRedirects = false
            conn.connectTimeout = 20_000
            conn.readTimeout = 60_000
            conn.setRequestProperty("User-Agent", MOBILE_UA)
            conn.setRequestProperty("Accept-Language", "es-ES,es;q=0.9,en;q=0.8")
            val code = conn.responseCode
            if (code in 300..399) {
                val loc = conn.getHeaderField("Location") ?: return conn
                current = URL(URL(current), loc).toString()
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
