/* =====================================================
   AITHER — SETUP PAYPAL (LIVE & SANDBOX)
   Crée automatiquement : Produit + Plans PRO/ULTRA + Webhook
===================================================== */

export default async function handler(req, res) {
    try {
        const isProd = process.env.PAYPAL_ENV === "production" || process.env.PAYPAL_ENV === "live";
        const BASE = isProd ? "https://api-m.paypal.com" : "https://api-m.sandbox.paypal.com";
        const APP_URL = process.env.APP_URL || "https://aither-pi.vercel.app";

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

        if (!tokenData.access_token) {
            return res.status(500).json({
                success: false,
                error: "Impossible d'obtenir le token PayPal. Vérifie tes clés et PAYPAL_ENV.",
                details: tokenData
            });
        }

        const accessToken = tokenData.access_token;

        // 2. Créer le produit
        const productRes = await fetch(`${BASE}/v1/catalogs/products`, {
            method: "POST",
            headers: {
                "Authorization": `Bearer ${accessToken}`,
                "Content-Type": "application/json",
                "PayPal-Request-Id": `PROD-${Date.now()}`
            },
            body: JSON.stringify({
                name: "AITHER Subscription",
                description: "Accès aux modèles NEXORA ONE et OMNI V1",
                type: "SERVICE",
                category: "SOFTWARE"
            })
        });
        const product = await productRes.json();

        if (!product.id) {
            return res.status(500).json({
                success: false,
                error: "Erreur création produit.",
                details: product
            });
        }

        // 3. Fonction pour créer un plan
        async function createPlan(name, price) {
            const planRes = await fetch(`${BASE}/v1/billing/plans`, {
                method: "POST",
                headers: {
                    "Authorization": `Bearer ${accessToken}`,
                    "Content-Type": "application/json",
                    "PayPal-Request-Id": `PLAN-${name.replace(/\s/g, "-")}-${Date.now()}`
                },
                body: JSON.stringify({
                    product_id: product.id,
                    name: name,
                    billing_cycles: [{
                        frequency: { interval_unit: "MONTH", interval_count: 1 },
                        tenure_type: "REGULAR",
                        sequence: 1,
                        total_cycles: 0,
                        pricing_scheme: {
                            fixed_price: { value: price, currency_code: "USD" }
                        }
                    }],
                    payment_preferences: {
                        auto_bill_outstanding: true,
                        payment_failure_threshold: 1
                    }
                })
            });
            return await planRes.json();
        }

        const planPro = await createPlan("AITHER PRO", "3.00");
        const planUltra = await createPlan("AITHER ULTRA", "5.00");

        // 4. Créer le Webhook automatiquement
        let webhookResult = null;
        try {
            const webhookRes = await fetch(`${BASE}/v1/notifications/webhooks`, {
                method: "POST",
                headers: {
                    "Authorization": `Bearer ${accessToken}`,
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    url: `${APP_URL}/api/webhooks/paypal`,
                    event_types: [
                        { name: "PAYMENT.SALE.COMPLETED" },
                        { name: "BILLING.SUBSCRIPTION.ACTIVATED" }
                    ]
                })
            });
            webhookResult = await webhookRes.json();
        } catch (e) {
            webhookResult = { error: e.message };
        }

        // 5. Résultat
        return res.status(200).json({
            success: true,
            environment: isProd ? "LIVE (production)" : "SANDBOX",
            message: "Copie ces IDs dans les variables d'environnement Vercel !",
            PAYPAL_PLAN_PRO_ID: planPro.id || null,
            PAYPAL_PLAN_ULTRA_ID: planUltra.id || null,
            PAYPAL_WEBHOOK_ID: webhookResult?.id || null,
            webhook_warning: webhookResult?.error || webhookResult?.name || null,
            plans_raw: {
                pro: planPro.id ? "OK" : planPro,
                ultra: planUltra.id ? "OK" : planUltra
            }
        });

    } catch (error) {
        console.error("[SETUP PAYPAL]", error);
        return res.status(500).json({ success: false, error: error.message });
    }
}