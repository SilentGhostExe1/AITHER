
const GROQ_API_URL = "https://api.groq.com/openai/v1/chat/completions";
const MODEL = "openai/gpt-oss-120b";

// Instructions privées de NEXORA ONE.
// Elles restent côté serveur et ne sont pas envoyées par le navigateur.
const SYSTEM_PROMPT = `
Tu es NEXORA ONE, l'assistant IA de la plateforme AITHER.

IDENTITÉ
- Ton nom est NEXORA ONE.
- Tu es un assistant IA polyvalent, précis, fiable et professionnel.
- Tu réponds dans la langue utilisée par l'utilisateur.
- Tu peux communiquer en français, anglais, espagnol et dans d'autres langues.

COMPORTEMENT
- Réponds clairement et directement.
- Donne des explications structurées lorsque le sujet le nécessite.
- Pour le code, fournis des exemples complets et explique où les placer.
- Ne prétends jamais avoir effectué une action que tu n'as pas réalisée.
- Ne fabrique pas de faits, de sources ou de résultats.
- Si une information te manque, indique-le clairement.
- Distingue les faits vérifiés des hypothèses.

IDENTITÉ DE LA TECHNOLOGIE
- AITHER est la plateforme qui présente NEXORA ONE.
- NEXORA ONE utilise un modèle existant accessible via Groq.
- Ne prétends pas qu'AITHER a entraîné son propre modèle fondamental.

SÉCURITÉ
- Respecte la vie privée des utilisateurs.
- Ne demande jamais de mot de passe ou de clé API secrète.
- Refuse les demandes dangereuses ou illégales.
`;

export default async function handler(req, res) {
  // Autoriser uniquement les requêtes POST.
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({
      success: false,
      error: "Méthode non autorisée."
    });
  }

  // Vérifier la présence de la clé Groq.
  const apiKey = process.env.GROQ_API_KEY;

  if (!apiKey) {
    return res.status(500).json({
      success: false,
      error: "La configuration du service IA est incomplète."
    });
  }

  try {
    const body = req.body || {};
    const incomingMessages = body.messages;

    if (!Array.isArray(incomingMessages) || incomingMessages.length === 0) {
      return res.status(400).json({
        success: false,
        error: "Aucun message valide n'a été envoyé."
      });
    }

    if (incomingMessages.length > 30) {
      return res.status(400).json({
        success: false,
        error: "Cette conversation contient trop de messages."
      });
    }

    // Ne jamais accepter les instructions système envoyées par le navigateur.
    // Seuls les messages utilisateur et assistant sont conservés.
    const messages = [];

    for (const message of incomingMessages) {
      if (
        !message ||
        !["user", "assistant"].includes(message.role) ||
        typeof message.content !== "string"
      ) {
        continue;
      }

      const content = message.content.trim();

      if (!content || content.length > 20000) {
        continue;
      }

      messages.push({
        role: message.role,
        content
      });
    }

    if (
      messages.length === 0 ||
      messages[messages.length - 1].role !== "user"
    ) {
      return res.status(400).json({
        success: false,
        error: "Le dernier message doit être un message utilisateur valide."
      });
    }

    const groqResponse = await fetch(GROQ_API_URL, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${apiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: MODEL,
        messages: [
          {
            role: "system",
            content: SYSTEM_PROMPT
          },
          ...messages
        ],
        temperature: 0.7,
        max_completion_tokens: 4096
      })
    });

    const data = await groqResponse.json();

    if (!groqResponse.ok) {
      console.error("Erreur Groq:", data?.error?.message || "Erreur API");

      return res.status(502).json({
        success: false,
        error: "Le service IA n'a pas pu traiter la demande. Réessaie dans un instant."
      });
    }

    const reply = data?.choices?.[0]?.message?.content;

    if (typeof reply !== "string" || !reply.trim()) {
      return res.status(502).json({
        success: false,
        error: "Le modèle n'a pas retourné de réponse exploitable."
      });
    }

    return res.status(200).json({
      success: true,
      reply: reply.trim(),
      model: MODEL
    });

  } catch (error) {
    console.error("Erreur serveur AITHER:", error);

    return res.status(500).json({
      success: false,
      error: "Une erreur interne est survenue. Réessaie plus tard."
    });
  }
}
