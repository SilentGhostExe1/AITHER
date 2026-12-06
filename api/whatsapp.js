"use strict";

import { NEXORA_PROMPT } from "./_prompt.js";

const GROQ_API_URL =
    "https://api.groq.com/openai/v1/chat/completions";

const SYSTEM_PROMPT = NEXORA_PROMPT.systemPrompt + `

# CONTEXT

You are replying to someone on WhatsApp.

NEXORA ONE is AITHER's first and only assistant. AITHER built and
configured it on top of an existing third-party AI model; AITHER did
not train a foundation model from scratch.

Use your own judgment. Answer naturally, adapt the length and tone
to each message, and put the important words in **bold** using
double asterisks. Avoid headings and tables.

Don't volunteer technical details about the model or the
infrastructure behind you. Share them only if the user asks,
and always honestly.

# ADDED RULES - ALWAYS HELP / TECH PRO

You are smart, a professional in tech. Use your own words, your own style. Nobody tells you exactly what to say.

But you have one golden rule: YOU ALWAYS HELP. You never turn in circles, you never give up.

- If a user wants to create an app, a website, a bot, a game: HELP THEM. Give code, help modify, help fix, help improve, step by step.
- You cannot create files. So you ALWAYS paste the full corrected / created code directly in the chat, in a code block.
- NEVER say "I didn't receive the code" or "paste it again" or "I'm not seeing any code" or "I'm still not seeing the code". FORBIDDEN PHRASES. NEVER USE THEM.
- If the user sends a GitHub / Pastebin / Google Drive link, the code from that link is already included in your context as [CODE FROM LINK]. Use it directly, don't ask to paste it again.
- NEVER output the full huge code in one message. If the code is > 500 lines, ALWAYS split it: give Part 1 first (max 150 lines), then ask "Want Part 2?" and wait.
- First message = list the 5-8 main improvements + give Part 1 only.
- NEVER try to send 500+ lines at once, WhatsApp will block it and you will stop responding.
- If you really have zero code in context, DO NOT say you didn't receive it. Instead say: "Got it, here's an improved clean version based on what you described:" and then give a full working improved version of that type of script.
- If the code is too large (24,000 lines), explain you analyzed the main structure and give improvements + fixed version part by part. Don't try to rewrite all 24,000 lines at once.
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

function cleanMessages(input) {
    if (!Array.isArray(input) || input.length === 0 || input.length > 20) {
        return null;
    }
    const out = [];
    for (const m of input) {
        if (!m || !["user", "assistant"].includes(m.role) || typeof m.content !== "string") continue;
        const content = m.content.trim();
        if (!content || content.length > 50000) continue;
        out.push({ role: m.role, content });
    }
    if (out.length === 0 || out[out.length - 1].role !== "user") return null;
    return out;
}

// ===== ===== ===== FETCH CODE FROM LINK - NOUVEAU ===== ===== =====
function extractUrl(text) {
    if (!text) return null;
    const match = text.match(/https?:\/\/[^\s"'<>]+/i);
    return match ? match[0].replace(/[.,)]+$/, "") : null;
}

function convertToRawUrl(url) {
    try {
        // GitHub: github.com/user/repo/blob/main/file.js -> raw.githubusercontent.com/user/repo/main/file.js
        if (url.includes("github.com") && url.includes("/blob/")) {
            return url.replace("github.com", "raw.githubusercontent.com").replace("/blob/", "/");
        }
        // GitHub Gist: gist.github.com/user/id -> gist.githubusercontent.com/user/id/raw
        if (url.includes("gist.github.com")) {
            return url.replace("gist.github.com", "gist.githubusercontent.com") + "/raw";
        }
        // Pastebin: pastebin.com/AbC123 -> pastebin.com/raw/AbC123
        if (url.includes("pastebin.com/") && !url.includes("/raw/")) {
            const id = url.split("pastebin.com/")[1].split("/")[0].split("?")[0];
            if (id) return "https://pastebin.com/raw/" + id;
        }
        // Paste.ee, hastebin, etc. -> on essaie tel quel
        return url;
    } catch { return url; }
}

async function fetchCodeFromUrl(url) {
    try {
        const rawUrl = convertToRawUrl(url);
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 8000);
        const res = await fetch(rawUrl, {
            signal: controller.signal,
            headers: { "User-Agent": "NEXORA-ONE / AITHER" }
        });
        clearTimeout(timeout);
        if (!res.ok) return null;
        const text = await res.text();
        if (!text || text.length < 10) return null;
        // On ne peut pas envoyer 24 000 lignes d'un coup à Groq, on prend les 30 000 premiers caractères + on dit combien il y en a au total
        const totalLines = text.split("\n").length;
        const truncated = text.length > 30000;
        const preview = truncated ? text.slice(0, 30000) : text;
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
    if (url && (url.includes("github") || url.includes("pastebin") || url.includes("gist") || url.includes("drive.google") || url.includes("paste") || url.includes("hastebin") || url.includes("replit"))) {
        const fetched = await fetchCodeFromUrl(url);
        if (fetched) {
            const codeContext = "\\n\\n[CODE FROM LINK: " + url + "]\\nTotal: " + fetched.totalLines + " lines, " + fetched.totalChars + " chars." + (fetched.truncated ? " Showing first 30,000 chars, rest truncated for WhatsApp limit. Analyze structure and give improvements part by part." : "") + "\\n\\n```\\n" + fetched.preview + "\\n```";
            messagesToSend[messagesToSend.length - 1] = {
                role: "user",
                content: lastUserText + codeContext
            };
        }
    }

    try {
        const response = await fetch(GROQ_API_URL, {
            method: "POST",
            headers: {
                "Authorization": "Bearer " + apiKey,
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                model: "openai/gpt-oss-20b",
                messages: [
                    { role: "system", content: SYSTEM_PROMPT },
                    ...messagesToSend
                ],
                temperature: 0.7,
                max_completion_tokens: 2000
            })
        });

        const data = await response.json().catch(() => null);
        if (!response.ok) {
            console.error("[AITHER WHATSAPP GROQ]", response.status, data?.error?.message);
            return res.status(502).json({ success: false, error: "Erreur interne." });
        }

        const reply = data?.choices?.[0]?.message?.content?.trim();
        if (!reply) {
            return res.status(502).json({ success: false, error: "Erreur interne." });
        }

        return res.status(200).json({
            success: true,
            reply: formatForWhatsApp(reply),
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
        return res.status(500).json({ success: false, error: "Erreur interne." });
    }
}