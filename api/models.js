
/* =====================================================
   AITHER — OFFICIAL MODEL CATALOGUE
   Version 2.0.0
===================================================== */

export default async function handler(req, res) {

    res.setHeader("Cache-Control", "no-store");

    if (req.method !== "GET") {

        res.setHeader("Allow", "GET");

        return res.status(405).json({
            success: false,
            error: "Méthode non autorisée."
        });
    }

    try {

        // Catalogue officiel des modèles AITHER.
        // Les fournisseurs techniques restent privés.

        const models = [

            {
                id: "nexora-one",
                name: "NEXORA ONE",
                description: "Assistant IA polyvalent d'AITHER.",
                category: "Assistant général",
                status: "active"
            },

            {
                id: "nexora-omni",
                name: "NEXORA OMNI",
                description: "Assistant IA avancé conçu pour le raisonnement et les tâches polyvalentes.",
                category: "Assistant multimodal",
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

        console.error("Erreur API AITHER Models:", {
            message: error.message
        });

        return res.status(500).json({

            success: false,

            error: "Impossible de charger les modèles AITHER."

        });
    }
}
