package com.ugcstudio.app

/** Prompts para ChatGPT Images (foto) y Veo/Flow (video en dos partes: 8 s + 7 s). */
object Prompts {

    fun image(isWoman: Boolean): String {
        val who = if (isWoman) "the woman" else "the man"
        val pronoun = if (isWoman) "She" else "He"
        val room = if (isWoman)
            "a bright, aesthetic modern bedroom with soft natural window light, neutral tones"
        else
            "a clean modern bedroom / walk-in closet with soft natural window light, neutral tones"
        return """
            Realistic smartphone mirror selfie photo, vertical, authentic TikTok UGC style.
            Use $who from the FIRST image as the model: keep the exact same face, identity, hairstyle,
            skin tone and body type. Dress $who with the product/clothing from the SECOND image:
            keep the exact same garment design, color, fabric, pattern, logos and details
            (if it is an accessory, shoes or bag, $who wears or holds it clearly visible).
            $pronoun stands in front of a full-length mirror holding a smartphone at chest height,
            full body visible in the mirror reflection, confident relaxed model pose,
            in $room. Photorealistic, sharp, natural skin texture, no text, no watermark.
        """.trimIndent().replace("\n", " ")
    }

    private const val STYLE =
        "Vertical 9:16 UGC TikTok video filmed as a mirror selfie: the person holds a smartphone in front of " +
            "a full-length mirror. Smooth, natural, realistic motion, handheld phone feel, natural lighting. " +
            "The face, identity and the clothing stay exactly the same the whole time, no morphing. " +
            "Audio: soft ambient room sound only, no dialogue, no music."

    /** Primeros 8 s. */
    fun videoPart1(isWoman: Boolean): String {
        val poses = if (isWoman)
            "She models the outfit like a fashion model while recording herself: puts a hand on her hip, " +
                "turns slightly left and right to show the fit, then steps closer to the mirror to show the fabric details."
        else
            "He models the outfit like a male fashion model while recording himself: adjusts his collar and sleeves, " +
                "puts one hand in his pocket, turns slightly left and right to show the fit."
        return "$STYLE $poses"
    }

    /** Extensión de 7 s (continúa el mismo plano). */
    fun videoPart2(isWoman: Boolean): String {
        val poses = if (isWoman)
            "She continues in the same mirror shot: steps back, does a slow full spin to show the back of the outfit, " +
                "looks over her shoulder, flips her hair and finishes with a confident smile and a final pose."
        else
            "He continues in the same mirror shot: does a slow full turn to show the back of the outfit, " +
                "leans slightly toward the mirror, then finishes with a confident final pose and a subtle smile."
        return "$STYLE $poses"
    }
}
