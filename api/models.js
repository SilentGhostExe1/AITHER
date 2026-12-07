
/* =====================================================
   AITHER — OFFICIAL MODEL CATALOGUE
   NEXORA ONE + NEXORA OMNI V1
   Version 2.1.0
===================================================== */

const AITHER_MODELS = [
    {
        id: "nexora-one",
        name: "NEXORA ONE",
        description:
            "Assistant intelligent polyvalent conçu pour accompagner les utilisateurs dans leurs tâches quotidiennes.",
        category: "Assistant général",
        status: "active",
        capabilities: [
            "conversation",
            "reasoning",
            "writing",
            "coding",
            "learning",
            "analysis"
        ]
    },

    {
        id: "nexora-omni",
        name: "NEXORA OMNI V1",
        description:
            "Assistant intelligent multimodal conçu pour comprendre et traiter différents types de contenus.",
        category: "Assistant multimodal",
        status: "active",
        capabilities: [
            "conversation",
            "reasoning",
            "multimodal",
            "image-understanding",
            "document-analysis",
            "research",
            "writing",
            "coding"
        ]
    }
];

/* =====================================================
   API HANDLER
===================================================== */

export default async function handler(req, res) {

    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");

    if (req.method !== "GET") {

        res.setHeader("Allow", "GET");

        return res.status(405).json({
            success: false,
            error: "Méthode non autorisée."
        });
    }

    try {

        // Catalogue public AITHER.
        // Les fournisseurs et identifiants techniques
        // des modèles sous-jacents restent privés.

        const models = AITHER_MODELS.map(model => ({
            id: model.id,
            name: model.name,
            description: model.description,
            category: model.category,
            status: model.status,
            capabilities: [...model.capabilities]
        }));

        return res.status(200).json({
            success: true,
            company: "AITHER",
            total: models.length,
            models
        });

    } catch (error) {

        console.error("Erreur API AITHER Models:", {
            message: error?.message || "Erreur inconnue"
        });

        return res.status(500).json({
            success: false,
            error: "Impossible de charger les modèles AITHER."
        });
    }
}
