package com.ugcstudio.app

import android.app.Activity
import android.app.AlertDialog
import android.content.ContentValues
import android.content.Intent
import android.content.SharedPreferences
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.media.ExifInterface
import android.net.Uri
import android.os.Bundle
import android.os.Environment
import android.provider.MediaStore
import android.text.InputType
import android.util.Base64
import android.view.View
import android.widget.Button
import android.widget.EditText
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.MediaController
import android.widget.ProgressBar
import android.widget.RadioButton
import android.widget.TextView
import android.widget.Toast
import android.widget.VideoView
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import kotlin.concurrent.thread

class MainActivity : Activity() {

    companion object {
        private const val REQ_CHARACTER = 1
        private const val REQ_PRODUCT = 2
        private const val MAX_SIDE = 1280

        const val DEFAULT_IMAGE_MODEL = "fal-ai/nano-banana/edit"
        const val DEFAULT_VIDEO_MODEL = "fal-ai/kling-video/v3/pro/image-to-video"
        const val DEFAULT_DURATION = "15"
    }

    private lateinit var prefs: SharedPreferences

    private lateinit var imgCharacter: ImageView
    private lateinit var imgProduct: ImageView
    private lateinit var imgGenerated: ImageView
    private lateinit var etLink: EditText
    private lateinit var rbWoman: RadioButton
    private lateinit var btnGenerate: Button
    private lateinit var progress: ProgressBar
    private lateinit var tvStatus: TextView
    private lateinit var resultBox: LinearLayout
    private lateinit var videoView: VideoView
    private lateinit var videoActions: LinearLayout

    private var characterDataUri: String? = null
    private var productDataUri: String? = null
    private var videoUrl: String? = null
    private var savedVideoUri: Uri? = null
    private var busy = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)
        prefs = getSharedPreferences("ugc", MODE_PRIVATE)

        imgCharacter = findViewById(R.id.imgCharacter)
        imgProduct = findViewById(R.id.imgProduct)
        imgGenerated = findViewById(R.id.imgGenerated)
        etLink = findViewById(R.id.etLink)
        rbWoman = findViewById(R.id.rbWoman)
        btnGenerate = findViewById(R.id.btnGenerate)
        progress = findViewById(R.id.progress)
        tvStatus = findViewById(R.id.tvStatus)
        resultBox = findViewById(R.id.resultBox)
        videoView = findViewById(R.id.videoView)
        videoActions = findViewById(R.id.videoActions)

        findViewById<Button>(R.id.btnSettings).setOnClickListener { showSettings() }
        findViewById<Button>(R.id.btnPickCharacter).setOnClickListener { pickImage(REQ_CHARACTER) }
        findViewById<Button>(R.id.btnPickProduct).setOnClickListener { pickImage(REQ_PRODUCT) }
        findViewById<Button>(R.id.btnFetchProduct).setOnClickListener { fetchProductFromLink() }
        findViewById<Button>(R.id.btnSave).setOnClickListener { saveVideo(share = false) }
        findViewById<Button>(R.id.btnShare).setOnClickListener { saveVideo(share = true) }
        btnGenerate.setOnClickListener { generate() }

        handleSharedLink(intent)
        if (apiKey().isBlank()) showSettings()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        handleSharedLink(intent)
    }

    /** Si el usuario usa "Compartir" desde TikTok hacia esta app, rellenamos el link. */
    private fun handleSharedLink(intent: Intent?) {
        if (intent?.action != Intent.ACTION_SEND) return
        val text = intent.getStringExtra(Intent.EXTRA_TEXT) ?: return
        val url = Regex("""https?://\S+""").find(text)?.value ?: return
        etLink.setText(url)
        fetchProductFromLink()
    }

    // ---------------------------------------------------------------- settings

    private fun apiKey() = prefs.getString("api_key", "") ?: ""
    private fun imageModel() = prefs.getString("image_model", DEFAULT_IMAGE_MODEL)!!.ifBlank { DEFAULT_IMAGE_MODEL }
    private fun videoModel() = prefs.getString("video_model", DEFAULT_VIDEO_MODEL)!!.ifBlank { DEFAULT_VIDEO_MODEL }
    private fun duration() = prefs.getString("duration", DEFAULT_DURATION)!!.ifBlank { DEFAULT_DURATION }

    private fun showSettings() {
        val pad = (16 * resources.displayMetrics.density).toInt()
        val box = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(pad, pad / 2, pad, 0)
        }
        fun field(label: String, value: String, password: Boolean = false): EditText {
            box.addView(TextView(this).apply { text = label; setPadding(0, pad / 2, 0, 0) })
            val et = EditText(this).apply {
                setText(value)
                inputType = if (password)
                    InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD
                else InputType.TYPE_CLASS_TEXT
            }
            box.addView(et)
            return et
        }
        val etKey = field("API key de fal.ai (fal.ai/dashboard/keys)", apiKey(), password = true)
        val etImg = field("Modelo de imagen", imageModel())
        val etVid = field("Modelo de video", videoModel())
        val etDur = field("Duración del video (segundos)", duration())

        AlertDialog.Builder(this)
            .setTitle("Configuración")
            .setView(box)
            .setPositiveButton("Guardar") { _, _ ->
                prefs.edit()
                    .putString("api_key", etKey.text.toString().trim())
                    .putString("image_model", etImg.text.toString().trim())
                    .putString("video_model", etVid.text.toString().trim())
                    .putString("duration", etDur.text.toString().trim())
                    .apply()
                toast("Guardado")
            }
            .setNeutralButton("Restablecer modelos") { _, _ ->
                prefs.edit()
                    .putString("api_key", etKey.text.toString().trim())
                    .remove("image_model").remove("video_model").remove("duration")
                    .apply()
            }
            .setNegativeButton("Cancelar", null)
            .show()
    }

    // ---------------------------------------------------------------- inputs

    private fun pickImage(req: Int) {
        val i = Intent(Intent.ACTION_GET_CONTENT).apply {
            type = "image/*"
            addCategory(Intent.CATEGORY_OPENABLE)
        }
        startActivityForResult(Intent.createChooser(i, "Elegir foto"), req)
    }

    @Deprecated("Deprecated in Java")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        val uri = data?.data
        if (resultCode != RESULT_OK || uri == null) return
        thread {
            try {
                val bytes = contentResolver.openInputStream(uri)!!.use { it.readBytes() }
                val bmp = decodeScaled(bytes) ?: throw ApiException("No se pudo leer la imagen")
                val dataUri = toDataUri(bmp)
                runOnUiThread {
                    if (requestCode == REQ_CHARACTER) {
                        characterDataUri = dataUri
                        imgCharacter.setImageBitmap(bmp)
                        imgCharacter.visibility = View.VISIBLE
                    } else {
                        productDataUri = dataUri
                        imgProduct.setImageBitmap(bmp)
                        imgProduct.visibility = View.VISIBLE
                    }
                }
            } catch (e: Exception) {
                runOnUiThread { showError(e) }
            }
        }
    }

    private fun fetchProductFromLink() {
        val link = etLink.text.toString().trim()
        if (!link.startsWith("http")) {
            toast("Pega un link válido de TikTok")
            return
        }
        setBusy(true, "Buscando la foto del producto en el link…")
        thread {
            try {
                val imageUrl = Web.findProductImage(link)
                val bytes = Web.download(imageUrl)
                val bmp = decodeScaled(bytes) ?: throw ApiException("La imagen del link no es válida")
                val dataUri = toDataUri(bmp)
                runOnUiThread {
                    productDataUri = dataUri
                    imgProduct.setImageBitmap(bmp)
                    imgProduct.visibility = View.VISIBLE
                    setBusy(false, "✅ Producto listo. Si no es la imagen correcta, usa \"Subir foto manual\".")
                }
            } catch (e: Exception) {
                runOnUiThread { setBusy(false, ""); showError(e) }
            }
        }
    }

    // ---------------------------------------------------------------- generation

    private fun generate() {
        if (busy) return
        val key = apiKey()
        val character = characterDataUri
        val product = productDataUri
        when {
            key.isBlank() -> { showSettings(); return }
            character == null -> { toast("Sube primero la foto de tu personaje"); return }
            product == null -> { toast("Falta la foto del producto (link o manual)"); return }
        }
        val isWoman = rbWoman.isChecked
        val seconds = duration()
        val imgModel = imageModel()
        val vidModel = videoModel()

        videoUrl = null
        savedVideoUri = null
        resultBox.visibility = View.GONE
        videoView.visibility = View.GONE
        videoActions.visibility = View.GONE
        imgGenerated.visibility = View.GONE
        setBusy(true, "1/2 · Creando la foto del personaje con el producto…")

        thread {
            try {
                // Paso 1: foto selfie en el espejo con el producto puesto.
                val imgInput = JSONObject()
                    .put("prompt", Prompts.image(isWoman))
                    .put("image_urls", JSONArray().put(character).put(product))
                    .put("num_images", 1)
                    .put("aspect_ratio", "9:16")
                    .put("output_format", "jpeg")
                val imgRes = Fal.run(key, imgModel, imgInput) { s -> status("1/2 · Foto: $s") }
                val imageUrl = imgRes.getJSONArray("images").getJSONObject(0).getString("url")

                val preview = decodeScaled(Web.download(imageUrl))
                runOnUiThread {
                    resultBox.visibility = View.VISIBLE
                    if (preview != null) {
                        imgGenerated.setImageBitmap(preview)
                        imgGenerated.visibility = View.VISIBLE
                    }
                }

                // Paso 2: video modelando frente al espejo.
                status("2/2 · Generando el video de ${seconds}s (puede tardar varios minutos)…")
                val imageField = if (vidModel.contains("/v3/")) "start_image_url" else "image_url"
                val vidInput = JSONObject()
                    .put("prompt", Prompts.video(isWoman, seconds))
                    .put(imageField, imageUrl)
                    .put("duration", seconds)
                    .put("negative_prompt", Prompts.NEGATIVE)
                    .put("generate_audio", false)
                val vidRes = Fal.run(key, vidModel, vidInput) { s -> status("2/2 · Video: $s") }
                val url = vidRes.getJSONObject("video").getString("url")

                runOnUiThread {
                    videoUrl = url
                    imgGenerated.visibility = View.GONE
                    playVideo(url)
                    setBusy(false, "✅ ¡Video listo! Guárdalo o súbelo a TikTok.")
                }
            } catch (e: Exception) {
                runOnUiThread { setBusy(false, ""); showError(e) }
            }
        }
    }

    private fun playVideo(url: String) {
        resultBox.visibility = View.VISIBLE
        videoView.visibility = View.VISIBLE
        videoActions.visibility = View.VISIBLE
        val mc = MediaController(this)
        mc.setAnchorView(videoView)
        videoView.setMediaController(mc)
        videoView.setVideoURI(Uri.parse(url))
        videoView.setOnPreparedListener { mp -> mp.isLooping = true; videoView.start() }
    }

    // ---------------------------------------------------------------- save / share

    private fun saveVideo(share: Boolean) {
        val url = videoUrl ?: return
        val existing = savedVideoUri
        if (existing != null) {
            if (share) shareVideo(existing) else toast("Ya está guardado en Galería › Movies/UGCStudio")
            return
        }
        setBusy(true, "Guardando video en la galería…")
        thread {
            try {
                val values = ContentValues().apply {
                    put(MediaStore.Video.Media.DISPLAY_NAME, "ugc_${System.currentTimeMillis()}.mp4")
                    put(MediaStore.Video.Media.MIME_TYPE, "video/mp4")
                    put(MediaStore.Video.Media.RELATIVE_PATH, Environment.DIRECTORY_MOVIES + "/UGCStudio")
                    put(MediaStore.Video.Media.IS_PENDING, 1)
                }
                val uri = contentResolver.insert(MediaStore.Video.Media.EXTERNAL_CONTENT_URI, values)
                    ?: throw ApiException("No se pudo crear el archivo en la galería")
                contentResolver.openOutputStream(uri)!!.use { out ->
                    Web.openStream(url).use { it.copyTo(out) }
                }
                values.clear()
                values.put(MediaStore.Video.Media.IS_PENDING, 0)
                contentResolver.update(uri, values, null, null)
                runOnUiThread {
                    savedVideoUri = uri
                    setBusy(false, "✅ Guardado en Galería › Movies/UGCStudio")
                    if (share) shareVideo(uri)
                }
            } catch (e: Exception) {
                runOnUiThread { setBusy(false, ""); showError(e) }
            }
        }
    }

    private fun shareVideo(uri: Uri) {
        val send = Intent(Intent.ACTION_SEND).apply {
            type = "video/mp4"
            putExtra(Intent.EXTRA_STREAM, uri)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        startActivity(Intent.createChooser(send, "Compartir en TikTok"))
    }

    // ---------------------------------------------------------------- helpers

    private fun decodeScaled(bytes: ByteArray): Bitmap? {
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeByteArray(bytes, 0, bytes.size, bounds)
        if (bounds.outWidth <= 0) return null
        var sample = 1
        while (bounds.outWidth / (sample * 2) >= MAX_SIDE || bounds.outHeight / (sample * 2) >= MAX_SIDE) sample *= 2
        var bmp = BitmapFactory.decodeByteArray(bytes, 0, bytes.size, BitmapFactory.Options().apply { inSampleSize = sample })
            ?: return null

        val rotation = try {
            when (ExifInterface(ByteArrayInputStream(bytes))
                .getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL)) {
                ExifInterface.ORIENTATION_ROTATE_90 -> 90f
                ExifInterface.ORIENTATION_ROTATE_180 -> 180f
                ExifInterface.ORIENTATION_ROTATE_270 -> 270f
                else -> 0f
            }
        } catch (e: Exception) { 0f }

        val scale = minOf(1f, MAX_SIDE.toFloat() / maxOf(bmp.width, bmp.height))
        if (rotation != 0f || scale < 1f) {
            val m = Matrix().apply { postScale(scale, scale); postRotate(rotation) }
            bmp = Bitmap.createBitmap(bmp, 0, 0, bmp.width, bmp.height, m, true)
        }
        return bmp
    }

    private fun toDataUri(bmp: Bitmap): String {
        val out = ByteArrayOutputStream()
        bmp.compress(Bitmap.CompressFormat.JPEG, 90, out)
        return "data:image/jpeg;base64," + Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
    }

    private fun status(text: String) = runOnUiThread { tvStatus.text = text }

    private fun setBusy(b: Boolean, text: String) {
        busy = b
        progress.visibility = if (b) View.VISIBLE else View.GONE
        btnGenerate.isEnabled = !b
        btnGenerate.alpha = if (b) 0.5f else 1f
        tvStatus.text = text
    }

    private fun showError(e: Exception) {
        AlertDialog.Builder(this)
            .setTitle("Error")
            .setMessage(e.message ?: e.toString())
            .setPositiveButton("OK", null)
            .show()
    }

    private fun toast(msg: String) = Toast.makeText(this, msg, Toast.LENGTH_SHORT).show()
}
