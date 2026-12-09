export default async function handler(req, res) {
    if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

    const { planId, userId } = req.body; // <-- Ajout de userId
    const paypalPlanId = planId === "PRO" ? process.env.PAYPAL_PLAN_PRO_ID : process.env.PAYPAL_PLAN_ULTRA_ID;

    if (!paypalPlanId) return res.status(400).json({ error: "Plan PayPal introuvable." });

    try {
        const auth = Buffer.from(`${process.env.PAYPAL_CLIENT_ID}:${process.env.PAYPAL_CLIENT_SECRET}`).toString('base64');
        const tokenRes = await fetch(`https://api-m.sandbox.paypal.com/v1/oauth2/token`, {
            method: "POST",
            headers: { "Authorization": `Basic ${auth}`, "Content-Type": "application/x-www-form-urlencoded" },
            body: "grant_type=client_credentials"
        });
        const { access_token } = await tokenRes.json();

        const subRes = await fetch(`https://api-m.sandbox.paypal.com/v1/billing/subscriptions`, {
            method: "POST",
            headers: {
                "Authorization": `Bearer ${access_token}`,
                "Content-Type": "application/json",
                "PayPal-Request-Id": Date.now().toString()
            },
            body: JSON.stringify({
                plan_id: paypalPlanId,
                custom_id: userId, // <-- ON ENVOIE L'ID UTILISATEUR À PAYPAL ICI
                application_context: {
                    brand_name: "AITHER",
                    locale: "fr-FR",
                    shipping_preference: "NO_SHIPPING",
                    user_action: "SUBSCRIBE_NOW",
                    return_url: `${process.env.APP_URL}/payment-success`,
                    cancel_url: `${process.env.APP_URL}/payment-cancel`
                }
            })
        });

        const subData = await subRes.json();
        const approveLink = subData.links?.find(link => link.rel === "approve");
        
        if (approveLink) {
            return res.status(200).json({ success: true, url: approveLink.href });
        } else {
            return res.status(500).json({ error: "Impossible de créer l'abonnement." });
        }
    } catch (error) {
        return res.status(500).json({ error: "Erreur serveur." });
    }
}