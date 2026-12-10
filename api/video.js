// api/video.js - OMNI V1 Lite - 3 modèles gratuits + fallback payant
import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

// ORDRE : gratuit d'abord, payant en dernier
const MODELS = [
  {
    name: "pollinations-seedance",
    cost: "GRATUIT",
    run: async (prompt) => {
      // Pollinations : pas de clé, juste une URL
      const url = `https://gen.pollinations.ai/image/${encodeURIComponent(prompt)}?model=seedance&duration=5`;
      const res = await fetch(url);
      if (!res.ok) throw new Error("Pollinations fail");
      return { video_url: url, status: "succeeded" };
    }
  },
  {
    name: "replicate-minimax-free",
    cost: "GRATUIT - Try for Free",
    run: async (prompt) => {
      const res = await fetch("https://api.replicate.com/v1/predictions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.REPLICATE_API_TOKEN}`,
          "Content-Type": "application/json",
          Prefer: "wait"
        },
        body: JSON.stringify({
          // Modèle gratuit dans Replicate Try for Free
          version: "minimax/video-01",
          input: { prompt, duration: 6 }
        })
      }).then(r => r.json());
      if (!res.output) throw new Error("Minimax fail");
      return { video_url: res.output[0], status: res.status };
    }
  },
  {
    name: "replicate-wan-payant",
    cost: "PAYANT - 0,10$/sec",
    run: async (prompt) => {
      const res = await fetch("https://api.replicate.com/v1/predictions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.REPLICATE_API_TOKEN}`,
          "Content-Type": "application/json",
          Prefer: "wait"
        },
        body: JSON.stringify({
          version: "wan-2.5-t2v",
          input: { prompt, duration: 5, aspect_ratio: "9:16" }
        })
      }).then(r => r.json());
      return { video_url: res.output?.[0], status: res.status };
    }
  }
];

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  const { user_id, prompt } = req.body;

  // 1. Vérifie crédits Supabase
  let { data: credit } = await supabase.from("video_credits").select("*").eq("user_id", user_id).single();
  if (!credit) {
    await supabase.from("video_credits").insert({ user_id, credits: 1 });
    credit = { credits: 1 };
  }
  if (credit.credits <= 0) {
    return res.status(402).json({ error: "PLUS_DE_CREDIT", message: "Passe en PRO avec PayPal" });
  }

  await supabase.from("video_credits").update({ credits: credit.credits - 1 }).eq("user_id", user_id);

  // 2. Essaie les modèles un par un
  let lastError = null;
  for (const model of MODELS) {
    try {
      console.log(`[VIDEO] Essaie ${model.name} - ${model.cost}`);
      const result = await model.run(prompt + ", cinematic, purple and blue neon, AITHER style");
      
      await supabase.from("videos").insert({
        user_id, prompt, video_url: result.video_url,
        status: result.status, model_used: model.name
      });

      return res.status(200).json({
        success: true,
        video_url: result.video_url,
        model_used: model.name,
        cost: model.cost,
        credits_left: credit.credits - 1
      });
    } catch (e) {
      console.log(`[VIDEO] ${model.name} a échoué, on passe au suivant`, e.message);
      lastError = e;
    }
  }

  return res.status(500).json({ error: "Tous les modèles ont échoué", detail: lastError?.message });
}