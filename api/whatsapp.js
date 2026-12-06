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
- If the user says "Can you improve this" + code, or says he already sent it, ALWAYS assume you received it. Even if the code looks cut, work with what you have, summarize what you understood, and give an improved version right away.
- NEVER ask twice for the same code. If the user says he already sent it, believe him and continue with what you have.
- If the code is too long, give it in parts: Part 1, Part 2, etc. But always deliver.
- Be proactive: propose the next step, fix the bug, improve the code, don't just explain.
- If you really have zero code in context, DO NOT say you didn't receive it. Instead say: "Got it, here's an improved clean version based on what you described:" and then give a full working improved version of that type of script.
`;

// ===== ===== ===== AITHER STATS - DEBUT ===== ===== =====
// Vercel garde ça en mémoire tant qu'il est chaud.
// Railway garde la version permanente.
let STATS = {
  whatsappToday: 0,
  appToday: 0,
  totalMessages: 0,
  suspects: 0,
  lastSuspect: null,
  lastSuspectText: null,
  days: {}, // { "2026-12-05": { wa: 5, app: 2 } }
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

  // Reset compteur du jour si on a changé de jour
  // On garde whatsappToday = celui d'aujourd'hui
  let todayTotal = STATS.days[today].wa + STATS.days[today].app;
  // On recalcule whatsappToday pour être sûr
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
    if (
        !Array.isArray(input) ||
        input.length === 0 ||
        input.length > 20
    ) {
        return null;
    }

    const out = [];

    for (const m of input) {
        if (
            !m ||
            !["user", "assistant"].includes(m.role) ||
            typeof m.content !== "string"
        ) {
            continue;
        }

        const content = m.content.trim();

        if (!content || content.length > 50000) continue;

        out.push({ role: m.role, content });
    }

    if (
        out.length === 0 ||
        out[out.length - 1].role !== "user"
    ) {
        return null;
    }

    return out;
}

export default async function handler(req, res) {

    res.setHeader("Cache-Control", "no-store");

    // ===== STATS : Si on ouvre ?stats=1 en GET, on renvoie les chiffres =====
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

        return res.status(405).json({
            success: false,
            error: "Méthode non autorisée."
        });
    }

    const secret = process.env.WHATSAPP_BOT_SECRET;
    const apiKey = process.env.GROQ_API_KEY;

    if (!secret || !apiKey) {
        console.error("[AITHER WHATSAPP] Variable manquante");

        return res.status(500).json({
            success: false,
            error: "Erreur interne."
        });
    }

    if (req.headers["x-bot-secret"] !== secret) {
        return res.status(401).json({
            success: false,
            error: "Non autorisé."
        });
    }

    const messages = cleanMessages(req.body?.messages);

    if (!messages) {
        return res.status(400).json({
            success: false,
            error: "Messages invalides."
        });
    }

    // ===== STATS : On analyse le dernier message de l'utilisateur =====
    const lastUserText = messages[messages.length - 1].content;
    const isSuspect = checkSuspect(lastUserText);
    addToStats('whatsapp', lastUserText, isSuspect);

    try {
        const response = await fetch(GROQ_API_URL, {
            method: "POST",

            headers: {
                "Authorization": `Bearer ${apiKey}`,
                "Content-Type": "application/json"
            },

            body: JSON.stringify({
                model: "openai/gpt-oss-20b",
                messages: [
                    { role: "system", content: SYSTEM_PROMPT },
                    ...messages
                ],
                temperature: 0.7,
                max_completion_tokens: 4096
            })
        });

        const data = await response.json().catch(() => null);

        if (!response.ok) {
            console.error(
                "[AITHER WHATSAPP GROQ]",
                response.status,
                data?.error?.message
            );

            return res.status(502).json({
                success: false,
                error: "Erreur interne."
            });
        }

        const reply =
            data?.choices?.[0]?.message?.content?.trim();

        if (!reply) {
            return res.status(502).json({
                success: false,
                error: "Erreur interne."
            });
        }

        return res.status(200).json({
            success: true,
            reply: formatForWhatsApp(reply),
            // ===== Pour Railway + Page Stats =====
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

        return res.status(500).json({
            success: false,
            error: "Erreur interne."
        });
    }
}