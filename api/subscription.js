/* =====================================================
   AITHER — SUBSCRIPTION API (BACKEND)
   Version 1.1.0 — Ajout de la vérification VIP
===================================================== */

"use strict";

export const config = { maxDuration: 30 };

const VALID_PLANS = new Set(["FREE", "PRO", "ULTRA"]);

// CORRECTION : On ajoute la liste des emails VIP ici aussi
const AITHER_ULTRA_EMAILS = new Set([
    "hello.aithergroup@gmail.com",
    "odsonbidonne@gmail.com",
    "freeflix.api.support@gmail.com"
]);

function createError(message, status = 500, code = "BACKEND_ERROR") {
    const e = new Error(message);
    e.status = status;
    e.code = code;
    return e;
}

function getSupabaseConfig() {
    const url = process.env.SUPABASE_URL;
    const anonKey = process.env.SUPABASE_ANON_KEY;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !anonKey || !serviceKey) {
        throw createError("SUPABASE_CONFIGURATION_ERROR", 500);
    }
    return { url: url.replace(/\/+$/, ""), anonKey, serviceKey };
}

async function supabase(path, options = {}) {
    const cfg = getSupabaseConfig();
    const res = await fetch(`${cfg.url}/rest/v1/${path}`, {
        ...options,
        headers: {
            "apikey": cfg.serviceKey,
            "Authorization": `Bearer ${cfg.serviceKey}`,
            "Content-Type": "application/json",
            ...options.headers
        },
        cache: "no-store"
    });
    const text = await res.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch {}
    if (!res.ok) {
        console.error("[AITHER SUB] Supabase error", res.status, data?.code);
        throw createError("SUPABASE_REQUEST_FAILED", 502);
    }
    return data;
}

async function authenticate(req) {
    const auth = req.headers.authorization || "";
    if (!auth.startsWith("Bearer ")) return null;
    const token = auth.slice(7).trim();
    if (!token) return null;

    const cfg = getSupabaseConfig();
    const res = await fetch(`${cfg.url}/auth/v1/user`, {
        headers: {
            "apikey": cfg.anonKey,
            "Authorization": `Bearer ${token}`
        },
        cache: "no-store",
        signal: AbortSignal.timeout(10000)
    });
    if (!res.ok) return null;
    const user = await res.json();
    return user?.id ? user : null;
}

async function getUserPlan(userId, userEmail) {
    // CORRECTION : Vérification prioritaire de l'email VIP
    if (userEmail && AITHER_ULTRA_EMAILS.has(String(userEmail).toLowerCase())) {
        return { plan: "ULTRA", pendingPlan: null };
    }

    const rows = await supabase(
        `user_plans?user_id=eq.${encodeURIComponent(userId)}&select=plan,pending_plan`,
        { method: "GET" }
    );
    if (!Array.isArray(rows) || rows.length === 0) {
        return { plan: "FREE", pendingPlan: null };
    }
    const plan = VALID_PLANS.has(rows[0].plan) ? rows[0].plan : "FREE";
    const pendingPlan = VALID_PLANS.has(rows[0].pending_plan) ? rows[0].pending_plan : null;
    return { plan, pendingPlan };
}

async function setUserPlan(userId, plan, clearPending = false) {
    const body = { user_id: userId, plan, updated_at: new Date().toISOString() };
    if (clearPending) body.pending_plan = null;

    await supabase("user_plans", {
        method: "POST",
        headers: {
            "Prefer": "resolution=merge-duplicates,return=minimal"
        },
        body: JSON.stringify(body)
    });
}

async function setPendingPlan(userId, plan) {
    const existing = await supabase(
        `user_plans?user_id=eq.${encodeURIComponent(userId)}&select=user_id`,
        { method: "GET" }
    );

    if (Array.isArray(existing) && existing.length > 0) {
        await supabase(
            `user_plans?user_id=eq.${encodeURIComponent(userId)}`,
            {
                method: "PATCH",
                headers: { "Prefer": "return=minimal" },
                body: JSON.stringify({
                    pending_plan: plan,
                    pending_at: new Date().toISOString(),
                    updated_at: new Date().toISOString()
                })
            }
        );
    } else {
        await supabase("user_plans", {
            method: "POST",
            headers: { "Prefer": "return=minimal" },
            body: JSON.stringify({
                user_id: userId,
                plan: "FREE",
                pending_plan: plan,
                pending_at: new Date().toISOString(),
                updated_at: new Date().toISOString()
            })
        });
    }
}

export default async function handler(req, res) {
    res.setHeader("Cache-Control", "no-store");

    if (req.method !== "GET" && req.method !== "POST") {
        res.setHeader("Allow", "GET, POST");
        return res.status(405).json({ success: false, error: "Méthode non autorisée." });
    }

    try {
        const user = await authenticate(req);
        if (!user) {
            return res.status(401).json({ success: false, error: "Session invalide." });
        }

        // CORRECTION : On passe l'email de l'utilisateur à la fonction
        const { plan: currentPlan, pendingPlan } = await getUserPlan(user.id, user.email);

        if (req.method === "GET") {
            return res.status(200).json({
                success: true,
                plan: currentPlan,
                pendingPlan: pendingPlan || null
            });
        }

        const body = req.body || {};
        const requested = String(body.plan || "").toUpperCase();

        if (!VALID_PLANS.has(requested)) {
            return res.status(400).json({ success: false, error: "Plan inconnu." });
        }

        if (requested === currentPlan) {
            return res.status(200).json({
                success: true,
                status: "unchanged",
                plan: currentPlan
            });
        }

        // Downgrade vers FREE (si ce n'est pas un VIP qui essaie de downgrader)
        if (requested === "FREE" && !AITHER_ULTRA_EMAILS.has(String(user.email).toLowerCase())) {
            await setUserPlan(user.id, "FREE", true);
            return res.status(200).json({
                success: true,
                status: "activated",
                plan: "FREE"
            });
        }

        // Mode auto-activation (développement uniquement)
        const autoActivate = process.env.AITHER_AUTO_ACTIVATE === "1";

        if (autoActivate) {
            await setUserPlan(user.id, requested, true);
            console.warn("[AITHER SUB] AUTO-ACTIVATE:", user.id, "→", requested);
            return res.status(200).json({
                success: true,
                status: "activated",
                plan: requested
            });
        }

        // Sinon : on enregistre une demande en attente.
        await setPendingPlan(user.id, requested);
        console.log("[AITHER SUB] Pending request:", user.id, "→", requested);

        return res.status(200).json({
            success: true,
            status: "pending",
            plan: requested
        });

    } catch (error) {
        console.error("[AITHER SUB ERROR]", {
            code: error.code || "UNKNOWN",
            status: error.status || 500
        });
        return res.status(error.status || 500).json({
            success: false,
            code: error.code || "BACKEND_ERROR",
            error: error.message || "Erreur interne."
        });
    }
}