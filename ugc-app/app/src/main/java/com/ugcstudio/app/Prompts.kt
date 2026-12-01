package com.ugcstudio.app

/** Prompts de IA para la foto (paso 1) y el video (paso 2). */
object Prompts {

    fun image(isWoman: Boolean): String {
        val who = if (isWoman) "the woman" else "the man"
        val pronoun = if (isWoman) "She" else "He"
        val room = if (isWoman)
            "a bright, aesthetic modern bedroom with soft natural window light, neutral tones"
        else
            "a clean modern bedroom / walk-in closet with soft natural window light, neutral tones"
        return """
            Realistic smartphone mirror selfie photo, vertical 9:16, authentic TikTok UGC style.
            Use $who from the FIRST image as the model: keep the exact same face, identity, hairstyle,
            skin tone and body type. Dress $who with the product/clothing from the SECOND image:
            keep the exact same garment design, color, fabric, pattern, logos and details
            (if it is an accessory, shoes or bag, $who wears or holds it clearly visible).
            $pronoun stands in front of a full-length mirror holding a smartphone at chest height,
            full body visible in the mirror reflection, confident relaxed model pose,
            in $room. Photorealistic, sharp, natural skin texture, no text, no watermark.
        """.trimIndent().replace("\n", " ")
    }

    fun video(isWoman: Boolean, seconds: String): String {
        val poses = if (isWoman) {
            "She models the outfit like a fashion model while recording herself: hand on hip, " +
                "turns slightly left and right to show the fit, does a slow full spin to show the back, " +
                "looks over her shoulder, flips her hair, steps closer to the mirror to show fabric details, " +
                "then steps back with a confident smile and a final pose."
        } else {
            "He models the outfit like a male fashion model while recording himself: adjusts his collar/sleeves, " +
                "puts one hand in his pocket, turns left and right to show the fit, does a slow full turn to show the back, " +
                "leans slightly toward the mirror to show details, then a confident final pose with a subtle smile."
        }
        return "Vertical 9:16 UGC TikTok video, ${seconds} seconds, filmed as a mirror selfie: the person holds " +
            "a smartphone in front of a full-length mirror. $poses Smooth natural realistic motion, " +
            "handheld phone feel, natural lighting. The face, identity and the clothing stay exactly " +
            "consistent the whole video, no morphing."
    }

    const val NEGATIVE =
        "blur, distortion, low quality, deformed hands, extra fingers, extra limbs, face change, " +
            "identity change, clothing change, morphing, text, watermark"
}
