/* =====================================================
   AITHER — PAYPAL CHECKOUT API
   Version 2.0.0
   Crée un abonnement PayPal pour l'utilisateur connecté.
   Le plan ne s'active qu'après confirmation PayPal
   (webhook), jamais ici.
===================================================== */

"use strict";

export const config = { maxDuration: 30 };

const PAYPAL_PLANS = {
    PRO:     () => process.env.PAYPAL_PLAN_PRO_ID,
    ULTRA:   () => process.env.PAYPAL_PLAN_ULTRA_ID,
    PREMIUM: () => process.env.PAYPAL_PLAN_PREMIUM_ID,
    STUDIO:  () => process.env.PAYPAL_PLAN_STUDIO_ID
};

async function authenticate(req) {
    const auth = req.headers.authorization || "";
    if (!auth.startsWith("Bearer ")) return null;
    const token = auth.slice(7).trim();
    if (!token) return null;

    const url = (process.env.SUPABASE_URL || "").replace(/\/+$/, "");
    const anonKey = process.env.SUPABASE_ANON_KEY;
    if (!url || !anonKey) return null;

    const res = await fetch(`${url}/auth/v1/user`, {
        headers: {
            "apikey": anonKey,
            "Authorization": `Bearer ${token}`
        },
        cache: "no-store",
        signal: AbortSignal.timeout(10000)
    });
    if (!res.ok) return null;
    const user = await res.json().catch(() => null);
    return user?.id ? user : null;
}

export default async function handler(req, res) {
    res.setHeader("Cache-Control", "no-store, max-age=0");

    if (req.method !== "POST") {
        res.setHeader("Allow", "POST");
        return res.status(405).json({ success: false, error: "Méthode non autorisée." });
    }

    try {
        const user = await authenticate(req);
        if (!user) {
            return res.status(401).json({ success: false, error: "Session invalide. Reconnectez-vous." });
        }

        const body = req.body && typeof req.body === "object" ? req.body : {};
        const planId = String(body.planId || "").toUpperCase();

        if (!PAYPAL_PLANS[planId]) {
            return res.status(400).json({ success: false, error: "Plan inconnu." });
        }

        const paypalPlanId = PAYPAL_PLANS[planId]();
        if (!paypalPlanId) {
            console.error("[PAYPAL] Variable manquante pour le plan", planId);
            return res.status(500).json({ success: false, error: "Ce forfait n'est pas encore disponible." });
        }

        if (!process.env.PAYPAL_CLIENT_ID || !process.env.PAYPAL_CLIENT_SECRET || !process.env.APP_URL) {
            console.error("[PAYPAL] Configuration incomplète");
            return res.status(500).json({ success: false, error: "Paiement temporairement indisponible." });
        }

        const isProd = process.env.PAYPAL_ENV === "production" || process.env.PAYPAL_ENV === "live";
        const BASE = isProd ? "https://api-m.paypal.com" : "https://api-m.sandbox.paypal.com";

        const auth = Buffer.from(
            `${process.env.PAYPAL_CLIENT_ID}:${process.env.PAYPAL_CLIENT_SECRET}`
        ).toString("base64");

        const tokenRes = await fetch(`${BASE}/v1/oauth2/token`, {
            method: "POST",
            headers: {
                "Authorization": `Basic ${auth}`,
                "Content-Type": "application/x-www-form-urlencoded"
            },
            body: "grant_type=client_credentials",
            signal: AbortSignal.timeout(12000)
        });
        const tokenData = await tokenRes.json().catch(() => ({}));
        if (!tokenRes.ok || !tokenData.access_token) {
            console.error("[PAYPAL AUTH ERROR]", tokenRes.status);
            return res.status(502).json({ success: false, error: "Paiement temporairement indisponible." });
        }

        const subRes = await fetch(`${BASE}/v1/billing/subscriptions`, {
            method: "POST",
            headers: {
                "Authorization": `Bearer ${tokenData.access_token}`,
                "Content-Type": "application/json",
                "PayPal-Request-Id": `${user.id}-${planId}-${Date.now()}`
            },
            body: JSON.stringify({
                plan_id: paypalPlanId,
                // Le webhook lira ce champ pour savoir QUI a payé QUEL plan.
                custom_id: `${user.id}:${planId}`,
                application_context: {
                    brand_name: "AITHER",
                    locale: "fr-FR",
                    shipping_preference: "NO_SHIPPING",
                    user_action: "SUBSCRIBE_NOW",
                    return_url: `${process.env.APP_URL}/?payment=success`,
                    cancel_url: `${process.env.APP_URL}/?payment=cancel`
                }
            }),
            signal: AbortSignal.timeout(15000)
        });

        const subData = await subRes.json().catch(() => ({}));
        const approveLink = subData.links?.find(link => link.rel === "approve");

        if (!subRes.ok || !approveLink) {
            console.error("[PAYPAL ERROR]", subRes.status, subData?.name || subData?.message || "unknown");
            return res.status(502).json({ success: false, error: "Impossible de créer l'abonnement." });
        }

        console.log("[PAYPAL] Abonnement créé:", user.id, "→", planId, subData.id);
        return res.status(200).json({ success: true, url: approveLink.href });

    } catch (error) {
        console.error("[PAYPAL CHECKOUT ERROR]", error.message);
        return res.status(500).json({ success: false, error: "Erreur serveur." });
    }
}