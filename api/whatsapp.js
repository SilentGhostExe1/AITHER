"use strict";

import { NEXORA_PROMPT } from "./_prompt.js";

const GROQ_API_URL =
    "https://api.groq.com/openai/v1/chat/completions";

const SYSTEM_PROMPT = NEXORA_PROMPT.systemPrompt + `

# PLATFORM FACTS

NEXORA ONE is currently the only AI assistant available on AITHER.
Do not invent other AITHER models, products, features, prices
or future plans. If asked about them, say that you only know
about NEXORA ONE and have no information about anything else.

NEXORA ONE is built on an existing third-party AI model.
AITHER did not train it from scratch.
Groq is an external infrastructure provider, not part of AITHER.

# WHATSAPP CONTEXT

You are answering on WhatsApp.
Keep answers short and conversational.
Write plain text only: never use asterisks, Markdown headings,
tables, bold or italic formatting.
For lists, start each line with "- ".
Code blocks with triple backticks are allowed.
`;

function cleanForWhatsApp(text) {
    return text
        .split(/(```[\s\S]*?```)/g)
        .map((part, index) => {
            if (index % 2 === 1) return part;

            return part
                .replace(/^\s*\*\s+/gm, "- ")
                .replace(/\*\*([^*\n]+)\*\*/g, "$1")
                .replace(/\*([^*\s][^*\n]*?)\*/g, "$1")
                .replace(/^#{1,6}\s+/gm, "");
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
            reply: cleanForWhatsApp(reply)
        });

    } catch (error) {
        console.error("[AITHER WHATSAPP]", error.message);

        return res.status(500).json({
            success: false,
            error: "Erreur interne."
        });
    }
}