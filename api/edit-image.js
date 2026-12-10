// =====================================================
// api/edit-image.js - NEXORA OMNI V1 Lite
// ÉDITE une photo, ne crée PAS une nouvelle image
// L'IA choisit seule parmi tes 3 modèles
// =====================================================

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });

  const { user_id, image_url, prompt } = req.body;

  if (!image_url || !prompt) {
    return res.status(400).json({ error: "Il faut une photo + ce que tu veux changer" });
  }

  // =====================================================
  // 1. TES 3 MODÈLES
  // =====================================================
  const IMAGE_MODELS = {
    "gpt-image-1.5": {
      name: "GPT Image 1.5",
      best_for: "Éditer sans changer le visage",
      run: async (image_url, prompt) => {
        const r = await fetch("https://api.replicate.com/v1/predictions", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${process.env.REPLICATE_API_TOKEN}`,
            "Content-Type": "application/json",
            Prefer: "wait",
          },
          body: JSON.stringify({
            version: "openai/gpt-image-1.5",
            input: {
              image: image_url,
              prompt: prompt,
            },
          }),
        }).then((x) => x.json());
        if (!r.output) throw new Error("GPT Image 1.5 a échoué");
        return r.output[0];
      },
    },

    "flux-2-max": {
      name: "Flux.2 Max",
      best_for: "Qualité max, détails, réaliste",
      run: async (image_url, prompt) => {
        const r = await fetch("https://api.replicate.com/v1/predictions", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${process.env.REPLICATE_API_TOKEN}`,
            "Content-Type": "application/json",
            Prefer: "wait",
          },
          body: JSON.stringify({
            version: "black-forest-labs/flux-2-max",
            input: {
              input_image: image_url,
              prompt: prompt,
            },
          }),
        }).then((x) => x.json());
        if (!r.output) throw new Error("Flux.2 Max a échoué");
        return r.output[0];
      },
    },

    "ideogram-v3-turbo": {
      name: "Ideogram v3 Turbo",
      best_for: "Texte dans l'image, logo avec écriture",
      run: async (image_url, prompt) => {
        const r = await fetch("https://api.replicate.com/v1/predictions", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${process.env.REPLICATE_API_TOKEN}`,
            "Content-Type": "application/json",
            Prefer: "wait",
          },
          body: JSON.stringify({
            version: "ideogram-ai/ideogram-v3-turbo",
            input: {
              image: image_url,
              prompt: prompt,
            },
          }),
        }).then((x) => x.json());
        if (!r.output) throw new Error("Ideogram a échoué");
        return r.output[0];
      },
    },
  };

  // =====================================================
  // 2. L'IA CHOISIT SEULE
  // =====================================================
  function aiChooseImageModel(prompt) {
    const p = prompt.toLowerCase();

    // Si l'utilisateur veut du TEXTE, un logo, une affiche -> Ideogram
    if (
      p.includes("écris") || p.includes("texte") || p.includes("logo") ||
      p.includes("affiche") || p.includes("nom") || p.includes("write") ||
      p.includes("text")
    ) {
      return ["ideogram-v3-turbo", "gpt-image-1.5", "flux-2-max"];
    }

    // Si l'utilisateur veut de la QUALITÉ, du réaliste, des détails -> Flux.2 Max
    if (
      p.includes("réaliste") || p.includes("4k") || p.includes("détail") ||
      p.includes("beau") || p.includes("qualité") || p.includes("realistic")
    ) {
      return ["flux-2-max", "gpt-image-1.5", "ideogram-v3-turbo"];
    }

    // Sinon, par défaut : GPT Image 1.5, c'est le meilleur pour éditer sans changer le visage
    return ["gpt-image-1.5", "flux-2-max", "ideogram-v3-turbo"];
  }

  // =====================================================
  // 3. L'IA ESSAIE LES MODÈLES
  // =====================================================
  try {
    const modelsToTry = aiChooseImageModel(prompt);
    console.log(`[OMNI LITE EDIT] L'IA a choisi : ${modelsToTry.join(" -> ")}`);

    let editedUrl = null;
    let modelUsed = null;

    for (const modelName of modelsToTry) {
      try {
        editedUrl = await IMAGE_MODELS[modelName].run(image_url, prompt);
        modelUsed = IMAGE_MODELS[modelName].name;
        break;
      } catch (e) {
        console.log(`[OMNI LITE EDIT] ${modelName} a échoué, on passe au suivant`);
      }
    }

    if (!editedUrl) return res.status(500).json({ error: "Tous les modèles ont échoué" });

    return res.status(200).json({
      success: true,
      model: "NEXORA OMNI V1 Lite",
      caption_above: "Voilà ta photo éditée ✨\nDis-moi si tu veux une autre version.",
      image_url: editedUrl,
      caption_below: "Création IA • NEXORA OMNI V1 Lite | AITHER Intelligence",
      provider_used: modelUsed,
      ai_chose: `L'IA a choisi ${modelUsed} toute seule pour ton édition`,
    });

  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
}