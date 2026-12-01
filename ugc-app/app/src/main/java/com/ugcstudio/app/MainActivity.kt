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
import android.view.View
import android.widget.Button
import android.widget.CheckBox
import android.widget.EditText
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.MediaController
import android.widget.ProgressBar
import android.widget.RadioButton
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import android.widget.VideoView
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.File
import kotlin.concurrent.thread

class MainActivity : Activity() {

    companion object {
        private const val REQ_CHARACTER = 1
        private const val REQ_PRODUCT = 2
        private const val MAX_SIDE = 1280

        const val DEFAULT_IMAGE_MODEL = "gpt-image-1"
        const val DEFAULT_VIDEO_MODEL = "veo-3.1-generate-preview"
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

    private var characterJpeg: ByteArray? = null
    private var productJpeg: ByteArray? = null
    private var videoFile: File? = null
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
        if (openAiKey().isBlank() || geminiKey().isBlank()) showSettings()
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

    private fun openAiKey() = prefs.getString("openai_key", "") ?: ""
    private fun geminiKey() = prefs.getString("gemini_key", "") ?: ""
    private fun imageModel() = prefs.getString("image_model", DEFAULT_IMAGE_MODEL)!!.ifBlank { DEFAULT_IMAGE_MODEL }
    private fun videoModel() = prefs.getString("video_model", DEFAULT_VIDEO_MODEL)!!.ifBlank { DEFAULT_VIDEO_MODEL }
    private fun extendTo15() = prefs.getBoolean("extend", true)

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
        val etOpenAi = field("API key de OpenAI / ChatGPT (platform.openai.com/api-keys)", openAiKey(), password = true)
        val etGemini = field("API key de Google Gemini para Veo/Flow (aistudio.google.com/apikey)", geminiKey(), password = true)
        val etImg = field("Modelo de imagen (ChatGPT)", imageModel())
        val etVid = field("Modelo de video (Veo)", videoModel())
        val cbExtend = CheckBox(this).apply {
            text = "Video de 15 s (8 s + extensión de 7 s). Desmarcado = 8 s, más barato."
            isChecked = extendTo15()
        }
        box.addView(cbExtend)

        AlertDialog.Builder(this)
            .setTitle("Configuración")
            .setView(ScrollView(this).apply { addView(box) })
            .setPositiveButton("Guardar") { _, _ ->
                prefs.edit()
                    .putString("openai_key", etOpenAi.text.toString().trim())
                    .putString("gemini_key", etGemini.text.toString().trim())
                    .putString("image_model", etImg.text.toString().trim())
                    .putString("video_model", etVid.text.toString().trim())
                    .putBoolean("extend", cbExtend.isChecked)
                    .apply()
                toast("Guardado")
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
                val jpeg = toJpeg(bmp)
                runOnUiThread {
                    if (requestCode == REQ_CHARACTER) {
                        characterJpeg = jpeg
                        imgCharacter.setImageBitmap(bmp)
                        imgCharacter.visibility = View.VISIBLE
                    } else {
                        productJpeg = jpeg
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
                val jpeg = toJpeg(bmp)
                runOnUiThread {
                    productJpeg = jpeg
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
        val oaKey = openAiKey()
        val gKey = geminiKey()
        val character = characterJpeg
        val product = productJpeg
        if (oaKey.isBlank() || gKey.isBlank()) { showSettings(); return }
        if (character == null) { toast("Sube primero la foto de tu personaje"); return }
        if (product == null) { toast("Falta la foto del producto (link o manual)"); return }

        val isWoman = rbWoman.isChecked
        val imgModel = imageModel()
        val vidModel = videoModel()
        val extend = extendTo15()

        videoFile = null
        savedVideoUri = null
        resultBox.visibility = View.GONE
        videoView.visibility = View.GONE
        videoActions.visibility = View.GONE
        imgGenerated.visibility = View.GONE
        val total = if (extend) 3 else 2
        setBusy(true, "1/$total · ChatGPT está creando la foto del personaje con el producto…")

        thread {
            try {
                // Paso 1: ChatGPT Images → selfie en el espejo con el producto puesto.
                val photo = OpenAIImages.edit(oaKey, imgModel, Prompts.image(isWoman), listOf(character, product))
                val preview = decodeScaled(photo)
                runOnUiThread {
                    resultBox.visibility = View.VISIBLE
                    if (preview != null) {
                        imgGenerated.setImageBitmap(preview)
                        imgGenerated.visibility = View.VISIBLE
                    }
                }
                val photoJpeg = preview?.let { toJpeg(it) } ?: photo
                val photoMime = if (preview != null) "image/jpeg" else "image/png"

                // Paso 2: Veo (Flow) → primeros 8 s.
                status("2/$total · Veo (Flow) está generando el video (8 s)…")
                var uri = Veo.fromImage(gKey, vidModel, Prompts.videoPart1(isWoman), photoJpeg, photoMime) { s ->
                    status("2/$total · Video 8 s: $s")
                }

                // Paso 3: extensión +7 s → 15 s.
                var note = ""
                if (extend) {
                    status("3/$total · Extendiendo el video a 15 s…")
                    try {
                        uri = Veo.extend(gKey, vidModel, Prompts.videoPart2(isWoman), uri) { s ->
                            status("3/$total · Extensión: $s")
                        }
                    } catch (e: Exception) {
                        note = "\n⚠ No se pudo extender a 15 s (${e.message}). Te dejo el video de 8 s."
                    }
                }

                status("Descargando video…")
                val file = File(cacheDir, "ugc_${System.currentTimeMillis()}.mp4")
                Veo.download(gKey, uri, file)

                runOnUiThread {
                    videoFile = file
                    imgGenerated.visibility = View.GONE
                    playVideo(file)
                    setBusy(false, "✅ ¡Video listo! Guárdalo o súbelo a TikTok.$note")
                }
            } catch (e: Exception) {
                runOnUiThread { setBusy(false, ""); showError(e) }
            }
        }
    }

    private fun playVideo(file: File) {
        resultBox.visibility = View.VISIBLE
        videoView.visibility = View.VISIBLE
        videoActions.visibility = View.VISIBLE
        val mc = MediaController(this)
        mc.setAnchorView(videoView)
        videoView.setMediaController(mc)
        videoView.setVideoURI(Uri.fromFile(file))
        videoView.setOnPreparedListener { mp -> mp.isLooping = true; videoView.start() }
    }

    // ---------------------------------------------------------------- save / share

    private fun saveVideo(share: Boolean) {
        val file = videoFile ?: return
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
                    file.inputStream().use { it.copyTo(out) }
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

    private fun toJpeg(bmp: Bitmap): ByteArray {
        val out = ByteArrayOutputStream()
        bmp.compress(Bitmap.CompressFormat.JPEG, 92, out)
        return out.toByteArray()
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
