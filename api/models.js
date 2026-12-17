/* =====================================================
   AITHER — OFFICIAL MODEL CATALOGUE
   Version 3.0.1 — Public catalogue; server authorization
   remains enforced by api/chat.js and api/subscription.js.
===================================================== */

const AITHER_MODELS = [
  { id:"nexora-one", name:"NEXORA ONE", description:"Assistant intelligent polyvalent conçu pour accompagner les utilisateurs dans leurs tâches quotidiennes.", category:"Assistant général", status:"active", plan:"FREE", capabilities:["conversation","reasoning","writing","coding","learning","analysis"] },
  { id:"nexora-one-plus", name:"NEXORA ONE+", description:"Version améliorée de NEXORA ONE : lit les photos, les PDF et les messages vocaux, édite du code et aide au quotidien.", category:"Assistant avancé", status:"active", plan:"PRO", capabilities:["conversation","reasoning","writing","coding","code-editing","image-understanding","document-analysis","voice-understanding"] },
  { id:"nexora-omni", name:"NEXORA OMNI V1", description:"Assistant intelligent multimodal conçu pour comprendre et traiter différents types de contenus.", category:"Assistant multimodal", status:"active", plan:"PRO", capabilities:["conversation","reasoning","multimodal","image-understanding","document-analysis","research","image-generation","writing","coding"] },
  { id:"nexora-omni-lite", name:"NEXORA OMNI V1.LITE", description:"Version légère et rapide de NEXORA OMNI V1, adaptée aux connexions lentes, capable de générer des vidéos.", category:"Assistant léger", status:"active", plan:"PRO", capabilities:["conversation","fast-response","video-generation"] }
];

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store, max-age=0");
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ success:false, error:"Méthode non autorisée." });
  }
  try {
    const models = AITHER_MODELS.map(model => ({ ...model, capabilities:[...model.capabilities] }));
    return res.status(200).json({ success:true, company:"AITHER", total:models.length, models });
  } catch (error) {
    console.error("Erreur API AITHER Models:", error?.message || "Erreur inconnue");
    return res.status(500).json({ success:false, error:"Impossible de charger les modèles AITHER." });
  }
}
