
export default async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");

    return res.status(405).json({
      success: false,
      error: "Méthode non autorisée."
    });
  }

  try {
    // Catalogue officiel des modèles AITHER.
    // Les identifiants techniques Groq restent privés.

    const models = [
      {
        id: "nexora-one",
        name: "NEXORA ONE",
        description: "Assistant IA polyvalent d'AITHER.",
        category: "Assistant général",
        status: "active"
      }
    ];

    return res.status(200).json({
      success: true,
      company: "AITHER",
      total: models.length,
      models
    });

  } catch (error) {
    console.error("Erreur API AITHER Models:", error);

    return res.status(500).json({
      success: false,
      error: "Impossible de charger les modèles AITHER."
    });
  }
}
