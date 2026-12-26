/* =====================================================
   AITHER — SETUP PAYPAL (LIVE & SANDBOX)
   Crée Produit + Plans PREMIUM & STUDIO + Webhook
   Si le webhook existe déjà, récupère son ID.
===================================================== */

export default async function handler(req, res) {
    try {
        const isProd = process.env.PAYPAL_ENV === "production" || process.env.PAYPAL_ENV === "live";
        const BASE = isProd ? "https://api-m.paypal.com" : "https://api-m.sandbox.paypal.com";
        const APP_URL = process.env.APP_URL || "https://aither-pi.vercel.app";

        // 1. Token OAuth
        const auth = Buffer.from(
            process.env.PAYPAL_CLIENT_ID + ":" + process.env.PAYPAL_CLIENT_SECRET
        ).toString("base64");

        const tokenRes = await fetch(BASE + "/v1/oauth2/token", {
            method: "POST",
            headers: {
                "Authorization": "Basic " + auth,
                "Content-Type": "application/x-www-form-urlencoded"
            },
            body: "grant_type=client_credentials"
        });
        const tokenData = await tokenRes.json();

        if (!tokenData.access_token) {
            return res.status(500).json({
                success: false,
                error: "Token PayPal introuvable",
                details: tokenData
            });
        }
        const accessToken = tokenData.access_token;

        // 2. Créer le produit
        const productRes = await fetch(BASE + "/v1/catalogs/products", {
            method: "POST",
            headers: {
                "Authorization": "Bearer " + accessToken,
                "Content-Type": "application/json",
                "PayPal-Request-Id": "PROD-" + Date.now()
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
                error: "Création du produit PayPal échouée",
                details: product
            });
        }

        // 3. Créer les plans PREMIUM et STUDIO
        async function createPlan(name, price) {
            const planRes = await fetch(BASE + "/v1/billing/plans", {
                method: "POST",
                headers: {
                    "Authorization": "Bearer " + accessToken,
                    "Content-Type": "application/json",
                    "PayPal-Request-Id": "PLAN-" + name.replace(/\s/g, "-") + "-" + Date.now()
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

        const planPremium = await createPlan("AITHER PREMIUM", "10.00");
        const planStudio = await createPlan("AITHER STUDIO", "20.00");

        // 4. Webhook : essayer de créer, sinon récupérer l'existant
        let webhookId = null;
        let webhookStatus = "unknown";

        try {
            const webhookRes = await fetch(BASE + "/v1/notifications/webhooks", {
                method: "POST",
                headers: {
                    "Authorization": "Bearer " + accessToken,
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    url: APP_URL + "/api/webhooks/paypal",
                    event_types: [
                        { name: "PAYMENT.SALE.COMPLETED" },
                        { name: "BILLING.SUBSCRIPTION.ACTIVATED" }
                    ]
                })
            });
            const webhookResult = await webhookRes.json();

            if (webhookResult.id) {
                webhookId = webhookResult.id;
                webhookStatus = "created";
            } else if (webhookResult.name === "WEBHOOK_URL_ALREADY_EXISTS") {
                const listRes = await fetch(BASE + "/v1/notifications/webhooks", {
                    headers: {
                        "Authorization": "Bearer " + accessToken,
                        "Content-Type": "application/json"
                    }
                });
                const listData = await listRes.json();
                const webhooks = Array.isArray(listData.webhooks) ? listData.webhooks : [];
                const existing = webhooks.find(w => String(w.url || "").includes("/api/webhooks/paypal"));

                if (existing && existing.id) {
                    webhookId = existing.id;
                    webhookStatus = "retrieved-existing";
                } else {
                    webhookStatus = "not-found-after-existing-error";
                }
            } else {
                webhookStatus = "error:" + (webhookResult.name || webhookResult.message || "unknown");
            }
        } catch (e) {
            webhookStatus = "exception:" + e.message;
        }

        // 5. Résultat
        return res.status(200).json({
            success: true,
            environment: isProd ? "LIVE" : "SANDBOX",
            message: "Copie ces IDs dans Vercel > Environment Variables",
            PAYPAL_PLAN_PREMIUM_ID: planPremium.id || null,
            PAYPAL_PLAN_STUDIO_ID: planStudio.id || null,
            PAYPAL_WEBHOOK_ID: webhookId,
            webhook_status: webhookStatus,
            plans_ok: Boolean(planPremium.id && planStudio.id),
            details: {
                premium: planPremium.id ? "ok" : planPremium,
                studio: planStudio.id ? "ok" : planStudio
            }
        });

    } catch (error) {
        console.error("[SETUP PAYPAL]", error);
        return res.status(500).json({ success: false, error: error.message });
    }
}