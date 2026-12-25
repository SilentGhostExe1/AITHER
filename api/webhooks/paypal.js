/* =====================================================
   AITHER — PAYPAL WEBHOOK
   Version 2.0.0
   - Vérification de signature PayPal obligatoire
   - custom_id au format "userId:PLAN"
   - Activation, annulation et expiration gérées
===================================================== */

"use strict";

export const config = { maxDuration: 30 };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PAID_PLANS = new Set(["PRO", "ULTRA", "PREMIUM", "STUDIO"]);

const PLAN_BY_PAYPAL_ID = () => ({
    [process.env.PAYPAL_PLAN_PRO_ID]: "PRO",
    [process.env.PAYPAL_PLAN_ULTRA_ID]: "ULTRA",
    [process.env.PAYPAL_PLAN_PREMIUM_ID]: "PREMIUM",
    [process.env.PAYPAL_PLAN_STUDIO_ID]: "STUDIO"
});

const PLAN_BY_AMOUNT = {
    "3.00": "PRO",
    "5.00": "ULTRA",
    "10.00": "PREMIUM",
    "20.00": "STUDIO"
};

function paypalBase() {
    const isProd = process.env.PAYPAL_ENV === "production" || process.env.PAYPAL_ENV === "live";
    return isProd ? "https://api-m.paypal.com" : "https://api-m.sandbox.paypal.com";
}

async function paypalToken() {
    const auth = Buffer.from(
        `${process.env.PAYPAL_CLIENT_ID}:${process.env.PAYPAL_CLIENT_SECRET}`
    ).toString("base64");
    const res = await fetch(`${paypalBase()}/v1/oauth2/token`, {
        method: "POST",
        headers: {
            "Authorization": `Basic ${auth}`,
            "Content-Type": "application/x-www-form-urlencoded"
        },
        body: "grant_type=client_credentials",
        signal: AbortSignal.timeout(12000)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.access_token) throw new Error("PayPal auth failed");
    return data.access_token;
}

/* Sans cette vérification, n'importe qui peut forger un
   faux événement "paiement confirmé" et s'offrir un plan. */
async function verifySignature(req, event) {
    const webhookId = process.env.PAYPAL_WEBHOOK_ID;
    if (!webhookId) {
        console.error("[PAYPAL WEBHOOK] PAYPAL_WEBHOOK_ID manquant, événement rejeté");
        return false;
    }
    const h = req.headers;
    const transmissionId = h["paypal-transmission-id"];
    const transmissionTime = h["paypal-transmission-time"];
    const certUrl = h["paypal-cert-url"];
    const authAlgo = h["paypal-auth-algo"];
    const transmissionSig = h["paypal-transmission-sig"];
    if (!transmissionId || !transmissionTime || !certUrl || !authAlgo || !transmissionSig) {
        return false;
    }
    const token = await paypalToken();
    const res = await fetch(`${paypalBase()}/v1/notifications/verify-webhook-signature`, {
        method: "POST",
        headers: {
            "Authorization": `Bearer ${token}`,
            "Content-Type": "application/json"
        },
        body: JSON.stringify({
            auth_algo: authAlgo,
            cert_url: certUrl,
            transmission_id: transmissionId,
            transmission_sig: transmissionSig,
            transmission_time: transmissionTime,
            webhook_id: webhookId,
            webhook_event: event
        }),
        signal: AbortSignal.timeout(12000)
    });
    const data = await res.json().catch(() => ({}));
    return res.ok && data.verification_status === "SUCCESS";
}

/* PAYMENT.SALE.COMPLETED ne contient pas toujours le custom_id.
   Dans ce cas on récupère l'abonnement directement chez PayPal. */
async function fetchSubscription(subscriptionId) {
    const token = await paypalToken();
    const res = await fetch(
        `${paypalBase()}/v1/billing/subscriptions/${encodeURIComponent(subscriptionId)}`,
        {
            headers: { "Authorization": `Bearer ${token}` },
            signal: AbortSignal.timeout(12000)
        }
    );
    if (!res.ok) return null;
    return res.json().catch(() => null);
}

async function setPlan(userId, plan) {
    const url = (process.env.SUPABASE_URL || "").replace(/\/+$/, "");
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    // Même RPC que l'admin : met à jour user_plans ET profiles.
    const res = await fetch(`${url}/rest/v1/rpc/admin_set_user_plan`, {
        method: "POST",
        headers: {
            "apikey": key,
            "Authorization": `Bearer ${key}`,
            "Content-Type": "application/json"
        },
        body: JSON.stringify({ p_user_id: userId, p_plan: plan }),
        signal: AbortSignal.timeout(12000)
    });
    if (!res.ok) {
        const errText = await res.text().catch(() => "");
        throw new Error(`Supabase ${res.status}: ${errText.slice(0, 160)}`);
    }
}

function parseCustomId(customId) {
    const raw = String(customId || "");
    const [userId, plan] = raw.split(":");
    if (!UUID_RE.test(userId || "")) return null;
    return { userId, plan: PAID_PLANS.has(plan) ? plan : null };
}

export default async function handler(req, res) {
    if (req.method !== "POST") return res.status(405).end();

    const event = req.body && typeof req.body === "object" ? req.body : {};
    const type = String(event.event_type || "");
    console.log("[PAYPAL WEBHOOK REÇU]", type);

    try {
        const valid = await verifySignature(req, event);
        if (!valid) {
            console.error("[PAYPAL WEBHOOK] Signature invalide, événement rejeté");
            return res.status(400).json({ error: "Invalid signature" });
        }

        const activate = type === "BILLING.SUBSCRIPTION.ACTIVATED" ||
                         type === "PAYMENT.SALE.COMPLETED";
        const deactivate = type === "BILLING.SUBSCRIPTION.CANCELLED" ||
                           type === "BILLING.SUBSCRIPTION.EXPIRED" ||
                           type === "BILLING.SUBSCRIPTION.SUSPENDED";

        if (!activate && !deactivate) {
            return res.status(200).json({ received: true, ignored: type });
        }

        let resource = event.resource || {};
        let parsed = parseCustomId(resource.custom_id || resource.custom);

        // Pas de custom_id exploitable : on va chercher l'abonnement chez PayPal
        if (!parsed) {
            const subId = resource.billing_agreement_id || resource.id;
            if (subId) {
                const sub = await fetchSubscription(subId);
                if (sub) {
                    parsed = parseCustomId(sub.custom_id);
                    resource = { ...resource, plan_id: resource.plan_id || sub.plan_id };
                }
            }
        }

        if (!parsed) {
            console.error("[PAYPAL WEBHOOK] Utilisateur introuvable pour", type);
            return res.status(200).json({ received: true, error: "No user ID" });
        }

        if (deactivate) {
            await setPlan(parsed.userId, "FREE");
            console.log(`[PAYPAL WEBHOOK] ${parsed.userId} repassé en FREE (${type})`);
            return res.status(200).json({ received: true });
        }

        // Détection du plan, par ordre de fiabilité :
        // 1. le plan_id PayPal, 2. le custom_id, 3. le montant
        const byId = PLAN_BY_PAYPAL_ID()[resource.plan_id] || null;
        const byAmount = PLAN_BY_AMOUNT[String(resource.amount?.total || "")] || null;
        const newPlan = byId || parsed.plan || byAmount;

        if (!newPlan) {
            console.error("[PAYPAL WEBHOOK] Plan indétectable, rien activé");
            return res.status(200).json({ received: true, error: "Unknown plan" });
        }

        // Si le custom_id annonce un plan différent du plan_id PayPal,
        // on fait confiance à PayPal, pas au custom_id.
        if (byId && parsed.plan && byId !== parsed.plan) {
            console.warn(`[PAYPAL WEBHOOK] Écart custom_id=${parsed.plan} vs plan_id=${byId}, on garde ${byId}`);
        }

        await setPlan(parsed.userId, newPlan);
        console.log(`[PAYPAL WEBHOOK] ✅ ${parsed.userId} passé en ${newPlan} (${type})`);
        return res.status(200).json({ received: true });

    } catch (error) {
        console.error("[PAYPAL WEBHOOK ERROR]", error.message);
        // 500 = PayPal réessaiera plus tard, c'est ce qu'on veut
        // si c'est Supabase ou le réseau qui a planté.
        return res.status(500).json({ error: "Webhook processing failed" });
    }
}