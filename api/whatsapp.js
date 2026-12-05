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
`;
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

        if (!content || content.length > 2000) continue;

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
                max_completion_tokens: 1024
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
            reply: formatForWhatsApp(reply)
        });

    } catch (error) {
        console.error("[AITHER WHATSAPP]", error.message);

        return res.status(500).json({
            success: false,
            error: "Erreur interne."
        });
    }
}