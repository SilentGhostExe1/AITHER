
const GROQ_MODELS_URL = "https://api.groq.com/openai/v1/models";

export default async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");

    return res.status(405).json({
      success: false,
      error: "Méthode non autorisée."
    });
  }

  const apiKey = process.env.GROQ_API_KEY;

  if (!apiKey) {
    return res.status(500).json({
      success: false,
      error: "La configuration Groq est incomplète."
    });
  }

  try {
    const response = await fetch(GROQ_MODELS_URL, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json"
      }
    });

    const data = await response.json();

    if (!response.ok) {
      console.error("Erreur de récupération des modèles Groq.");

      return res.status(502).json({
        success: false,
        error: "Impossible de récupérer les modèles."
      });
    }

    if (!Array.isArray(data.data)) {
      return res.status(502).json({
        success: false,
        error: "Réponse invalide du fournisseur IA."
      });
    }

    const models = data.data
      .filter(model => model && model.active !== false)
      .map(model => ({
        id: model.id,
        name: model.id,
        provider: "Groq",
        contextWindow: model.context_window || null,
        maxCompletionTokens: model.max_completion_tokens || null,
        ownedBy: model.owned_by || null
      }))
      .filter(model => typeof model.id === "string");

    return res.status(200).json({
      success: true,
      provider: "Groq",
      total: models.length,
      models
    });

  } catch (error) {
    console.error("Erreur API modèles:", error);

    return res.status(500).json({
      success: false,
      error: "Une erreur est survenue pendant le chargement des modèles."
    });
  }
}
