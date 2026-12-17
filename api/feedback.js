/* =====================================================
   AITHER — SECURE RESPONSE FEEDBACK API
   Corrected route: /api/feedback
   - Supabase authentication required
   - Service role remains server-side
   - Accepts frontend like/unlike as like/dislike
   ===================================================== */

"use strict";

export const config = { maxDuration: 10 };

function fail(res, status, code, error) {
    return res.status(status).json({ success: false, code, error });
}

function cfg() {
    const c = {
        url: process.env.SUPABASE_URL,
        anon: process.env.SUPABASE_ANON_KEY,
        service: process.env.SUPABASE_SERVICE_ROLE_KEY
    };
    if (!c.url || !c.anon || !c.service) {
        throw new Error("Configuration Supabase manquante");
    }
    c.url = c.url.replace(/\/+$/, "");
    return c;
}

export default async function handler(req, res) {
    if (req.method !== "POST") {
        res.setHeader("Allow", "POST");
        return fail(res, 405, "METHOD_NOT_ALLOWED", "Méthode non autorisée.");
    }

    try {
        const supabase = cfg();
        const authHeader = req.headers.authorization || "";
        const token = authHeader.startsWith("Bearer ")
            ? authHeader.slice(7).trim()
            : "";

        if (!token) {
            return fail(res, 401, "AUTH_REQUIRED", "Connexion requise.");
        }

        const userResponse = await fetch(`${supabase.url}/auth/v1/user`, {
            method: "GET",
            headers: {
                apikey: supabase.anon,
                Authorization: `Bearer ${token}`
            }
        });

        if (!userResponse.ok) {
            return fail(res, 401, "INVALID_SESSION", "Session invalide ou expirée.");
        }

        const user = await userResponse.json();
        if (!user?.id) {
            return fail(res, 401, "INVALID_USER", "Utilisateur invalide.");
        }

        const body = req.body && typeof req.body === "object" ? req.body : {};
        const messageId = typeof body.messageId === "string" ? body.messageId.trim() : "";
        const conversationId = typeof body.conversationId === "string"
            ? body.conversationId.trim()
            : null;

        // Frontend sends "like" or "unlike"; database stores "like" or "dislike".
        const rawFeedback = body.feedback ?? body.vote;
        const feedback = rawFeedback === "unlike" ? "dislike" : rawFeedback;

        if (!messageId || messageId.length > 200) {
            return fail(res, 400, "INVALID_MESSAGE_ID", "Identifiant du message invalide.");
        }

        if (feedback !== "like" && feedback !== "dislike" && feedback !== null) {
            return fail(res, 400, "INVALID_FEEDBACK", "Feedback invalide.");
        }

        const headers = {
            apikey: supabase.service,
            Authorization: `Bearer ${supabase.service}`,
            "Content-Type": "application/json",
            Prefer: "return=representation"
        };
        const endpoint = `${supabase.url}/rest/v1/message_feedback`;
        const filter = `user_id=eq.${encodeURIComponent(user.id)}&message_id=eq.${encodeURIComponent(messageId)}`;

        if (feedback === null) {
            const deleted = await fetch(`${endpoint}?${filter}`, {
                method: "DELETE",
                headers
            });
            if (!deleted.ok) {
                console.error("[AITHER FEEDBACK DELETE]", await deleted.text());
                return fail(res, 500, "DATABASE_DELETE_ERROR", "Impossible de supprimer le feedback.");
            }
            return res.status(200).json({ success: true, feedback: null });
        }

        const payload = {
            user_id: user.id,
            message_id: messageId,
            conversation_id: conversationId,
            feedback
        };

        const savedResponse = await fetch(
            `${endpoint}?on_conflict=user_id,message_id`,
            {
                method: "POST",
                headers: {
                    ...headers,
                    Prefer: "resolution=merge-duplicates,return=representation"
                },
                body: JSON.stringify(payload)
            }
        );

        if (!savedResponse.ok) {
            console.error("[AITHER FEEDBACK SAVE]", await savedResponse.text());
            return fail(res, 500, "DATABASE_SAVE_ERROR", "Impossible d'enregistrer le feedback.");
        }

        const saved = await savedResponse.json();
        return res.status(200).json({
            success: true,
            feedback,
            data: Array.isArray(saved) ? saved[0] : saved
        });
    } catch (error) {
        console.error("[AITHER FEEDBACK API]", error);
        return fail(res, 500, "INTERNAL_ERROR", "Une erreur interne est survenue.");
    }
}
