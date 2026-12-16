/* =====================================================
   Récupère l'ID du Webhook PayPal existant
===================================================== */

export default async function handler(req, res) {
    try {
        const isProd = process.env.PAYPAL_ENV === "production" || process.env.PAYPAL_ENV === "live";
        const BASE = isProd ? "https://api-m.paypal.com" : "https://api-m.sandbox.paypal.com";

        // 1. Token OAuth
        const auth = Buffer.from(`${process.env.PAYPAL_CLIENT_ID}:${process.env.PAYPAL_CLIENT_SECRET}`).toString("base64");
        const tokenRes = await fetch(`${BASE}/v1/oauth2/token`, {
            method: "POST",
            headers: {
                "Authorization": `Basic ${auth}`,
                "Content-Type": "application/x-www-form-urlencoded"
            },
            body: "grant_type=client_credentials"
        });
        const tokenData = await tokenRes.json();
        const accessToken = tokenData.access_token;

        if (!accessToken) {
            return res.status(500).json({ success: false, error: "Token PayPal introuvable", details: tokenData });
        }

        // 2. Lister tous les webhooks
        const whRes = await fetch(`${BASE}/v1/notifications/webhooks`, {
            headers: {
                "Authorization": `Bearer ${accessToken}`,
                "Content-Type": "application/json"
            }
        });
        const whData = await whRes.json();

        const webhooks = Array.isArray(whData.webhooks) ? whData.webhooks : [];
        const target = webhooks.find(w => 
            String(w.url || "").includes("/api/webhooks/paypal")
        );

        return res.status(200).json({
            success: true,
            environment: isProd ? "LIVE" : "SANDBOX",
            found: Boolean(target),
            PAYPAL_WEBHOOK_ID: target?.id || null,
            webhook_url: target?.url || null,
            events: target?.event_types?.map(e => e.name) || [],
            all_webhooks_count: webhooks.length
        });

    } catch (error) {
        console.error("[GET PAYPAL WEBHOOK]", error);
        return res.status(500).json({ success: false, error: error.message });
    }
}