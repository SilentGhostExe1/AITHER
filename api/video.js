// =====================================================
// api/video.js - NEXORA OMNI V1 Lite
// Génération vidéo - Spécial Vidéo + petits trucs
// OMNI V1 ne génère PAS de vidéo, c'est Lite qui s'en occupe
// L'IA CHOISIT SEULE le modèle, peu importe le plan
// Le plan = juste combien de vidéos par jour
// =====================================================

import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

// =====================================================
// 1. LES 3 PLANS - Seulement la QUANTITÉ, pas le modèle
// =====================================================
const PLANS = {
  free:  { label: "FREE",  videos_per_day: 1,   duration: 5,  quality: "720p" },
  pro:   { label: "PRO 3$", videos_per_day: 10,  duration: 8,  quality: "1080p" },
  ultra: { label: "ULTRA 5$", videos_per_day: 100, duration: 15, quality: "1080p" },
};

// =====================================================
// 2. TOUS LES MODÈLES DISPONIBLES
// L'IA va choisir parmi ceux-là
// =====================================================
const VIDEO_MODELS = {
  "pollinations-seedance": {
    cost: "GRATUIT",
    quality: "bonne",
    speed: "rapide",
    run: async (prompt, duration) => {
      const url = `https://gen.pollinations.ai/image/${encodeURIComponent(prompt)}?model=seedance&duration=${duration}`;
      const res = await fetch(url);
      if (!res.ok) throw new Error("Pollinations a échoué");
      return { video_url: url, status: "succeeded" };
    },
  },
  "replicate-minimax": {
    cost: "GRATUIT LIMITÉ",
    quality: "très bonne",
    speed: "moyenne",
    run: async (prompt, duration) => {
      const res = await fetch("https://api.replicate.com/v1/predictions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.REPLICATE_API_TOKEN}`,
          "Content-Type": "application/json",
          Prefer: "wait",
        },
        body: JSON.stringify({
          version: "minimax/video-01",
          input: { prompt, duration: 6 },
        }),
      }).then((r) => r.json());
      if (!res.output) throw new Error("Minimax a échoué");
      return { video_url: res.output[0], status: res.status };
    },
  },
  "replicate-wan": {
    cost: "PAYANT",
    quality: "excellente",
    speed: "lente",
    run: async (prompt, duration) => {
      const res = await fetch("https://api.replicate.com/v1/predictions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.REPLICATE_API_TOKEN}`,
          "Content-Type": "application/json",
          Prefer: "wait",
        },
        body: JSON.stringify({
          version: "wan-2.5-t2v",
          input: { prompt, duration, aspect_ratio: "9:16" },
        }),
      }).then((r) => r.json());
      if (!res.output) throw new Error("Wan a échoué");
      return { video_url: res.output[0], status: res.status };
    },
  },
};

// =====================================================
// 3. L'IA CHOISIT SEULE LE MODÈLE
// =====================================================
function aiChooseModel(prompt) {
  const p = prompt.toLowerCase();

  if (
    p.includes("danse") || p.includes("dance") ||
    p.includes("combat") || p.includes("fight") ||
    p.includes("chante") || p.includes("sing") ||
    p.length > 100
  ) {
    return ["replicate-wan", "replicate-minimax", "pollinations-seedance"];
  }

  if (p.length < 30) {
    return ["pollinations-seedance", "replicate-minimax", "replicate-wan"];
  }

  return ["pollinations-seedance", "replicate-minimax", "replicate-wan"];
}

// =====================================================
// 4. HANDLER PRINCIPAL
// =====================================================
export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  const { user_id, prompt } = req.body;
  if (!user_id || !prompt) return res.status(400).json({ error: "user_id et prompt requis" });

  try {
    // 1. Récupère le plan, juste pour la LIMITE
    const { data: user } = await supabase
      .from("users")
      .select("plan")
      .eq("user_id", user_id)
      .single();

    const planName = user?.plan || "free";
    const plan = PLANS[planName] || PLANS.free;

    // 2. Compte les vidéos d'aujourd'hui
    const today = new Date().toISOString().split("T")[0];
    const { count } = await supabase
      .from("videos")
      .select("*", { count: "exact", head: true })
      .eq("user_id", user_id)
      .gte("created_at", today);

    const usedToday = count || 0;

    if (usedToday >= plan.videos_per_day) {
      return res.status(402).json({
        error: "LIMITE_ATTEINTE",
        model: "NEXORA OMNI V1 Lite",
        plan: planName,
        message: `Tu es en ${plan.label}, tu as déjà fait ${usedToday} vidéo(s). Passe en ${planName === "free" ? "PRO 3$" : "ULTRA 5$"} pour plus.`,
      });
    }

    // 3. Nettoie le prompt
    let cleanPrompt = prompt.replace(/\bfoot\b/gi, "soccer").replace(/\bfootball\b/gi, "soccer");
    const finalPrompt = `${cleanPrompt}, cinematic, purple and blue neon glow, AITHER style, vertical video`;

    // 4. L'IA CHOISIT SEULE, peu importe si c'est FREE / PRO / ULTRA
    const modelsToTry = aiChooseModel(prompt);
    console.log(`[OMNI LITE] L'IA a choisi : ${modelsToTry.join(" -> ")} pour : "${prompt}"`);

    let result = null;
    let modelUsed = null;
    let lastError = null;

    for (const modelName of modelsToTry) {
      try {
        const model = VIDEO_MODELS[modelName];
        result = await model.run(finalPrompt, plan.duration);
        modelUsed = modelName;
        console.log(`[OMNI LITE] Succès avec ${modelName}`);
        break;
      } catch (e) {
        console.log(`[OMNI LITE] ${modelName} a échoué, l'IA passe au suivant`);
        lastError = e;
      }
    }

    if (!result) {
      return res.status(500).json({ error: "Tous les modèles ont échoué", detail: lastError?.message });
    }

    // 5. Sauvegarde dans Supabase
    await supabase.from("videos").insert({
      user_id,
      prompt,
      prompt_final: finalPrompt,
      video_url: result.video_url,
      status: result.status,
      model_used: "NEXORA OMNI V1 Lite",
      provider_used: modelUsed,
      ai_chose_model: true,
      plan_used: planName,
      duration: plan.duration,
      quality: plan.quality,
    });

    // 6. Renvoie avec tes phrases exactes
    return res.status(200).json({
      success: true,
      model: "NEXORA OMNI V1 Lite",

      // TEXTE AU-DESSUS DE LA VIDÉO
      caption_above: "Voilà ta vidéo générée 🎬\nDis-moi si tu veux une autre version.",

      video_url: result.video_url,

      // TEXTE EN-DESSOUS DE LA VIDÉO
      caption_below: "Création IA • NEXORA OMNI V1 Lite | AITHER Intelligence",

      provider_used: modelUsed,
      ai_chose: `L'IA a choisi ${modelUsed} toute seule pour ton prompt`,
      plan: planName,
      credits_used_today: usedToday + 1,
      credits_left_today: plan.videos_per_day - (usedToday + 1),
    });

  } catch (error) {
    console.error("[OMNI LITE ERROR]", error);
    return res.status(500).json({ error: error.message });
  }
}