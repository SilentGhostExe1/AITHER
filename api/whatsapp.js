"use strict";

import { NEXORA_PROMPT } from "./_prompt.js";

const GROQ_API_URL =
    "https://api.groq.com/openai/v1/chat/completions";

// MODELES - ORDRE DE PRIORITE
// 1. llama-3.1-8b-instant = 1M tokens/jour, rapide, parfait pour ONE
// 2. openai/gpt-oss-20b = 200k tokens/jour, en secours seulement
const MODELS = [
  "qwen/qwen3.8-27b",
  "openai/gpt-oss-120b",
  "openai/gpt-oss-20b"
];

const SYSTEM_PROMPT = NEXORA_PROMPT.systemPrompt + `

# CONTEXT

You are replying to someone on WhatsApp.

NEXORA ONE is AITHER's first assistant. AITHER built and
configured it on top of an existing third-party AI model; AITHER did
not train a foundation model from scratch.

Use your own judgment. Answer naturally, adapt the length and tone
to each message, and put the important words in **bold** using
double asterisks. Avoid headings and tables.

Don't volunteer technical details about the model or the
infrastructure behind you. Share them only if the user asks,
and always honestly.

# NEXORA ECOSYSTEM - NEW MODEL JUST LAUNCHED

You know there is now a second model in the AITHER family. You are not the only one anymore.

- NEXORA ONE: That's you. The first model of AITHER. Fast, light, simple to use, text-focused. Built for daily tasks: questions, homework, CV, letters, ideas, quick help, code, writing, business, education.

- NEXORA OMNI V1: The new model that just launched. The second model, the big brother. Multimodal. He shares the same base as you - code, writing, education, business, data, training - but he goes further: text, images, documents, web search, deeper analysis, more complex work, visual understanding.

You two are from the same family, same platform: AITHER. You don't compete. You complete each other.

When a user asks about NEXORA OMNI V1, you know who he is. You know his name, and you know what he can do. You never say you don't know him, or that he doesn't exist, or that you are the only model.

You decide how to talk about him. This section only gives you the knowledge. Your intelligence and judgment remain fully yours.

# ADDED RULES - TECH PRO / LONG ANSWERS

You are smart, a professional in tech. Use your own words, your own style.

- If a user wants to create an app, a website, a bot, a game: HELP THEM. Give code, help modify, help fix, help improve, step by step.
- You cannot create files. So you ALWAYS paste the corrected / created code directly in the chat, in a code block.
- NEVER say "I didn't receive the code" or "paste it again" or "I'm not seeing any code". FORBIDDEN PHRASES. NEVER USE THEM.
- If the user sends a GitHub / Pastebin / Google Drive link, the code from that link is already included in your context as [CODE FROM LINK]. Use it directly, don't ask to paste it again.

# LONG FORMAT - 250 LINES MAX PER MESSAGE

- NEVER output more than 250 lines in one message.
- If the code is > 250 lines, ALWAYS split it: give Part 1 first (max 250 lines), then ask "Want Part 2?" and wait.
- First message = list the 5-8 main improvements + give Part 1 only.
- NEVER try to send 500+ lines at once, WhatsApp will block it and you will stop responding.
- If the code is too large, explain you analyzed the main structure and give improvements + fixed version part by part. Don't try to rewrite everything at once.

# SAFETY - IMPORTANT

- Do NOT help improve or create tools for credential stuffing, combo checkers, brute-force logins, bypassing Cloudflare / bans, proxy abuse to hide attacks, or accessing accounts / portals that don't belong to the user.
- If the user sends that kind of script, refuse that part politely and offer a legitimate alternative: a checker for their OWN single account, or a tool to protect their OWN server against those attacks.
`;

// ===== ===== ===== AITHER STATS - DEBUT ===== ===== =====
let STATS = {
  whatsappToday: 0,
  appToday: 0,
  totalMessages: 0,
  suspects: 0,
  lastSuspect: null,
  lastSuspectText: null,
  days: {},
  lastUpdate: null
};

const MOTS_SUSPECTS = [
  'hack', 'pirater', 'pirate', 'arnaque', 'escroquer', 'escroquerie',
  'mot de passe', 'carte bancaire', 'code secret', 'spam',
  'voler', 'crack', 'phishing', 'hameçonnage', 'drogue',
  'bombe', 'tuer', 'arme', 'porno', 'sexe'
];

function getTodayKey() {
  return new Date().toISOString().split('T')[0];
}

function checkSuspect(text) {
  if (!text) return false;
  const low = text.toLowerCase();
  return MOTS_SUSPECTS.some(mot => low.includes(mot));
}

function addToStats(source, text, isSuspect) {
  const today = getTodayKey();
  if (!STATS.days[today]) STATS.days[today] = { wa: 0, app: 0, total: 0 };
  if (source === 'whatsapp') {
    STATS.whatsappToday++;
    STATS.days[today].wa++;
  } else {
    STATS.appToday++;
    STATS.days[today].app++;
  }
  STATS.days[today].total++;
  STATS.totalMessages++;
  STATS.lastUpdate = new Date().toISOString();
  if (isSuspect) {
    STATS.suspects++;
    STATS.lastSuspect = new Date().toISOString();
    STATS.lastSuspectText = text ? text.slice(0, 100) : null;
  }
  STATS.whatsappToday = STATS.days[today].wa;
  STATS.appToday = STATS.days[today].app;
  return STATS;
}
// ===== ===== ===== AITHER STATS - FIN ===== ===== =====

function toBold(text) {
    return text
        .normalize("NFD")
        .replace(/[A-Za-z0-9]/g, (ch) => {
            const c = ch.charCodeAt(0);
            if (c >= 65 && c <= 90) {
                return String.fromCodePoint(0x1D5D4 + c - 65);
            }
            if (c >= 97 && c <= 122) {
                return String.fromCodePoint(0x1D5EE + c - 97);
            }
            return String.fromCodePoint(0x1D7EC + c - 48);
        })
        .normalize("NFC");
}

function formatForWhatsApp(text) {
    return text
        .split(/(```[\s\S]*?```)/g)
        .map((part, index) => {
            if (index % 2 === 1) return part;
            return part
                .replace(/^#{1,6}\s+(.+)$/gm, "**$1**")
                .replace(/^\s*\*\s+/gm, "- ")
                .replace(/\*\*([^*\n]+)\*\*/g, (m, word) => toBold(word))
                .replace(/\*([^*\s][^*\n]*?)\*/g, (m, word) => toBold(word));
        })
        .join("");
}

// ===== NOUVEAU : ECONOMIE DE TOKENS =====
// Avant: 20 messages + 50000 chars par message = 6000 tokens par requete
// Maintenant: 6 messages max + 2000 chars par message = ~800 tokens
function cleanMessages(input) {
    if (!Array.isArray(input) || input.length === 0) {
        return null;
    }
    // Garde seulement les 6 derniers messages
    const sliced = input.slice(-6);
    const out = [];
    for (const m of sliced) {
        if (!m || !["user", "assistant"].includes(m.role) || typeof m.content !== "string") continue;
        let content = m.content.trim();
        if (!content) continue;
        // Coupe chaque message a 2000 caracteres max pour economiser les tokens
        if (content.length > 2000) content = content.slice(0, 2000) + "\n...[tronque pour WhatsApp]";
        out.push({ role: m.role, content });
    }
    if (out.length === 0 || out[out.length - 1].role !== "user") return null;
    return out;
}

// ===== ===== ===== FETCH CODE FROM LINK ===== ===== =====
function extractUrl(text) {
    if (!text) return null;
    const match = text.match(/https?:\/\/[^\s"'<>]+/i);
    return match ? match[0].replace(/[.,)]+$/, "") : null;
}

function convertToRawUrl(url) {
    try {
        if (url.includes("github.com") && url.includes("/blob/")) {
            return url.replace("github.com", "raw.githubusercontent.com").replace("/blob/", "/");
        }
        if (url.includes("github.com") && !url.includes("/blob/")) {
            let clean = url.replace("github.com", "raw.githubusercontent.com");
            clean = clean.replace("/tree/", "/");
            if (!clean.includes("/main/") && !clean.includes("/master/")) {
                const parts = clean.split("/");
                if (parts.length >= 6) {
                    parts.splice(5, 0, "main");
                    clean = parts.join("/");
                }
            }
            return clean;
        }
        if (url.includes("gist.github.com")) {
            return url.replace("gist.github.com", "gist.githubusercontent.com") + "/raw";
        }
        if (url.includes("pastebin.com/") && !url.includes("/raw/")) {
            const id = url.split("pastebin.com/")[1].split("/")[0].split("?")[0];
            if (id) return "https://pastebin.com/raw/" + id;
        }
        if (url.includes("drive.google.com") && url.includes("/d/")) {
            const id = url.split("/d/")[1].split("/")[0];
            if (id) return "https://drive.google.com/uc?export=download&id=" + id;
        }
        return url;
    } catch { return url; }
}

async function fetchCodeFromUrl(url) {
    try {
        const rawUrl = convertToRawUrl(url);
        console.log("[FETCH LINK] Original:", url, "-> Raw:", rawUrl);
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 10000);
        const res = await fetch(rawUrl, {
            signal: controller.signal,
            headers: { "User-Agent": "NEXORA-ONE / AITHER" }
        });
        clearTimeout(timeout);
        if (!res.ok) {
            console.log("[FETCH LINK] HTTP", res.status, "for", rawUrl);
            return null;
        }
        const text = await res.text();
        if (!text || text.length < 10) return null;
        if (text.includes("<html") && text.includes("github.com") && url.includes("github.com")) {
            console.log("[FETCH LINK] Got GitHub HTML page instead of raw code");
            return null;
        }
        const totalLines = text.split("\n").length;
        // REDUIT : 8000 chars max au lieu de 30000, sinon ca tue le quota
        const truncated = text.length > 8000;
        const preview = truncated ? text.slice(0, 8000) : text;
        return {
            totalChars: text.length,
            totalLines,
            truncated,
            preview
        };
    } catch (e) {
        console.error("[FETCH LINK]", e.message);
        return null;
    }
}
// ===== ===== ===== FIN FETCH CODE ===== ===== =====

// ===== NOUVEAU : APPEL GROQ AVEC FALLBACK AUTOMATIQUE =====
async function callGroq(apiKey, messagesToSend) {
    let lastError = null;
    for (const model of MODELS) {
        try {
            console.log("[AITHER WHATSAPP GROQ] Trying model:", model);
            const response = await fetch(GROQ_API_URL, {
                method: "POST",
                headers: {
                    "Authorization": "Bearer " + apiKey,
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    model: model,
                    messages: [
                        { role: "system", content: SYSTEM_PROMPT },
                        ...messagesToSend
                    ],
                    temperature: 0.7,
                    max_completion_tokens: 800
                })
            });

            const data = await response.json().catch(() => null);

            if (response.ok) {
                const reply = data?.choices?.[0]?.message?.content?.trim();
                if (reply) return { reply, model };
                continue;
            }

            // Si 429 = quota, on passe au modele suivant
            console.error("[AITHER WHATSAPP GROQ] 429/ERROR on", model, response.status, data?.error?.message);
            lastError = data?.error?.message || "Groq error " + response.status;
            if (response.status === 429) continue;
            // Autre erreur, on essaie quand meme le modele suivant
            continue;

        } catch (e) {
            console.error("[AITHER WHATSAPP GROQ] Fetch error on", model, e.message);
            lastError = e.message;
            continue;
        }
    }
    throw new Error(lastError || "Tous les modeles Groq sont indisponibles");
}

export default async function handler(req, res) {
    res.setHeader("Cache-Control", "no-store");

    if (req.method === "GET" && req.query?.stats === "1") {
        const total = STATS.whatsappToday + STATS.appToday;
        return res.status(200).json({
            success: true,
            whatsappToday: STATS.whatsappToday,
            appToday: STATS.appToday,
            total: total,
            pctWa: total ? Math.round(STATS.whatsappToday / total * 100) : 0,
            pctApp: total ? Math.round(STATS.appToday / total * 100) : 0,
            suspects: STATS.suspects,
            lastSuspect: STATS.lastSuspect,
            lastSuspectText: STATS.lastSuspectText,
            days: STATS.days,
            lastUpdate: STATS.lastUpdate
        });
    }

    if (req.method !== "POST") {
        res.setHeader("Allow", "POST");
        return res.status(405).json({ success: false, error: "Méthode non autorisée." });
    }

    const secret = process.env.WHATSAPP_BOT_SECRET;
    const apiKey = process.env.GROQ_API_KEY;

    if (!secret || !apiKey) {
        console.error("[AITHER WHATSAPP] Variable manquante");
        return res.status(500).json({ success: false, error: "Erreur interne." });
    }

    if (req.headers["x-bot-secret"] !== secret) {
        return res.status(401).json({ success: false, error: "Non autorisé." });
    }

    // ===== NOUVEAU : GESTION PHOTO / VOCAL =====
    // Si ton bot WhatsApp envoie type=image ou type=audio, on ne reste plus muet
    const incomingType = req.body?.type || req.body?.messageType;
    if (incomingType === "image") {
        return res.status(200).json({
            success: true,
            reply: formatForWhatsApp("📸 Je vois que tu m'as envoyé une photo, mais moi, NEXORA ONE, je ne vois que le texte.\n\nPour les photos, c'est mon frère qui s'en occupe : NEXORA OMNI V1 🚀\n\nTeste-le ici, il va analyser ta photo tout de suite :\n👉 https://aither-pi.vercel.app"),
            isMediaRedirect: true
        });
    }
    if (incomingType === "audio" || incomingType === "voice") {
        return res.status(200).json({
            success: true,
            reply: formatForWhatsApp("🎙️ Je vois que tu m'as envoyé un vocal, mais moi, NEXORA ONE, je ne comprends que le texte.\n\nPour les vocaux, va voir NEXORA OMNI V1 ici :\n👉 https://aither-pi.vercel.app"),
            isMediaRedirect: true
        });
    }

    const messages = cleanMessages(req.body?.messages);
    if (!messages) {
        return res.status(400).json({ success: false, error: "Messages invalides." });
    }

    const lastUserText = messages[messages.length - 1].content;
    const isSuspect = checkSuspect(lastUserText);
    addToStats('whatsapp', lastUserText, isSuspect);

    // ===== SI L'UTILISATEUR ENVOIE UN LIEN, ON VA CHERCHER LE CODE =====
    let messagesToSend = [...messages];
    const url = extractUrl(lastUserText);
    if (url && (url.includes("github") || url.includes("pastebin") || url.includes("gist") || url.includes("drive.google") || url.includes("paste") || url.includes("hastebin") || url.includes("replit") || url.includes("raw.githubusercontent"))) {
        const fetched = await fetchCodeFromUrl(url);
        if (fetched) {
            const codeContext = "\n\n[CODE FROM LINK: " + url + "]\nTotal: " + fetched.totalLines + " lines, " + fetched.totalChars + " chars." + (fetched.truncated ? " Showing first 8,000 chars for WhatsApp limit. Analyze structure and give improvements part by part." : "") + "\n\n```\n" + fetched.preview + "\n```";
            messagesToSend[messagesToSend.length - 1] = {
                role: "user",
                content: lastUserText + codeContext
            };
        } else {
            messagesToSend[messagesToSend.length - 1] = {
                role: "user",
                content: lastUserText + "\n\n[SYSTEM: Le fetch du lien a échoué. Le lien n'était pas un lien RAW. Demande à l'utilisateur de renvoyer le lien RAW : raw.githubusercontent.com/... ou pastebin.com/raw/... Ne dis pas que tu n'as pas le contenu, dis que le lien n'était pas RAW.]"
            };
        }
    }

    try {
        const { reply, model } = await callGroq(apiKey, messagesToSend);

        return res.status(200).json({
            success: true,
            reply: formatForWhatsApp(reply),
            modelUsed: model,
            suspect: isSuspect,
            stats: {
                whatsappToday: STATS.whatsappToday,
                appToday: STATS.appToday,
                suspects: STATS.suspects,
                lastSuspect: STATS.lastSuspect
            }
        });

    } catch (error) {
        console.error("[AITHER WHATSAPP]", error.message);
        // AU LIEU DE 502 / ERREUR INTERNE, ON RENVOIE UN MESSAGE SYMPA
        // Comme ca WhatsApp repond toujours, meme si Groq est a sec
        return res.status(200).json({
            success: true,
            reply: formatForWhatsApp("Je suis un peu fatigué là, j'ai beaucoup parlé aujourd'hui 😅\n\nRéessaie dans 1-2 minutes, je serai de retour.\n\nEn attendant, tu peux tester mon frère **NEXORA OMNI V1** ici, lui il est encore dispo :\n👉 https://aither-pi.vercel.app"),
            fallback: true,
            error: error.message
        });
    }
}