// =====================================================
// api/video.js - NEXORA OMNI V1 Lite
// ADAPTÉ à ton webhook PayPal qui fonctionne déjà
// Ton webhook écrit : PRO / ULTRA en MAJUSCULE dans user_plans
// =====================================================

import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

// =====================================================
// 1. LES 3 PLANS - EN MAJUSCULE comme ton PayPal
// =====================================================
const PLANS = {
  FREE:  { label: "FREE",  videos_per_day: 1,   duration: 5,  quality: "720p" },
  PRO:   { label: "PRO 3$", videos_per_day: 10,  duration: 8,  quality: "1080p" },
  ULTRA: { label: "ULTRA 5$", videos_per_day: 100, duration: 15, quality: "1080p" },
};

// =====================================================
// 2. MODÈLES
// =====================================================
const VIDEO_MODELS = {
  "pollinations-seedance": {
    cost: "GRATUIT",
    run: async (prompt, duration) => {
      const url = `https://gen.pollinations.ai/image/${encodeURIComponent(prompt)}?model=seedance&duration=${duration}`;
      const res = await fetch(url);
      if (!res.ok) throw new Error("Pollinations a échoué");
      return { video_url: url, status: "succeeded" };
    },
  },
  "replicate-minimax": {
    cost: "GRATUIT LIMITÉ",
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
// 4. HANDLER
// =====================================================
export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  const { user_id, prompt } = req.body;
  if (!user_id || !prompt) return res.status(400).json({ error: "user_id et prompt requis" });

  try {
    // 1. Récupère le plan depuis TA table user_plans, en MAJUSCULE
    // C'est exactement là où ton webhook PayPal écrit
    const { data: userPlan } = await supabase
      .from("user_plans")
      .select("plan")
      .eq("user_id", user_id)
      .single();

    // Si pas de plan, c'est FREE
    // On normalise en MAJUSCULE pour être sûr
    const planName = (userPlan?.plan || "FREE").toUpperCase();
    const plan = PLANS[planName] || PLANS.FREE;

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
        message: `Tu es en ${plan.label}, tu as déjà fait ${usedToday} vidéo(s). Passe en ${planName === "FREE" ? "PRO 3$" : "ULTRA 5$"} pour plus.`,
      });
    }

    // 3. Nettoie le prompt
    let cleanPrompt = prompt.replace(/\bfoot\b/gi, "soccer").replace(/\bfootball\b/gi, "soccer");
    const finalPrompt = `${cleanPrompt}, cinematic, purple and blue neon glow, AITHER style, vertical video`;

    // 4. L'IA CHOISIT SEULE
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
        break;
      } catch (e) {
        lastError = e;
      }
    }

    if (!result) {
      return res.status(500).json({ error: "Tous les modèles ont échoué", detail: lastError?.message });
    }

    // 5. Sauvegarde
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
      caption_above: "Voilà ta vidéo générée 🎬\nDis-moi si tu veux une autre version.",
      video_url: result.video_url,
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