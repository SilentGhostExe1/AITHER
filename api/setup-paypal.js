export default async function handler(req, res) {
    try {
        // 1. Obtenir un token d'accès
        const auth = Buffer.from(`${process.env.PAYPAL_CLIENT_ID}:${process.env.PAYPAL_CLIENT_SECRET}`).toString('base64');
        const tokenRes = await fetch(`https://api-m.sandbox.paypal.com/v1/oauth2/token`, {
            method: "POST",
            headers: {
                "Authorization": `Basic ${auth}`,
                "Content-Type": "application/x-www-form-urlencoded"
            },
            body: "grant_type=client_credentials"
        });
        const { access_token } = await tokenRes.json();

        // 2. Créer le Produit
        const productRes = await fetch(`https://api-m.sandbox.paypal.com/v1/catalogs/products`, {
            method: "POST",
            headers: {
                "Authorization": `Bearer ${access_token}`,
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

        // 3. Fonction pour créer un plan
        async function createPlan(name, price) {
            const planRes = await fetch(`https://api-m.sandbox.paypal.com/v1/billing/plans`, {
                method: "POST",
                headers: {
                    "Authorization": `Bearer ${access_token}`,
                    "Content-Type": "application/json",
                    "PayPal-Request-Id": `PLAN-${name}-${Date.now()}`
                },
                body: JSON.stringify({
                    product_id: product.id,
                    name: name,
                    billing_cycles: [{
                        frequency: { interval_unit: "MONTH", interval_count: 1 },
                        tenure_type: "REGULAR",
                        sequence: 1,
                        total_cycles: 0, // 0 = Infini
                        pricing_scheme: { fixed_price: { value: price, currency_code: "USD" } }
                    }],
                    payment_preferences: { auto_bill_outstanding: true, payment_failure_threshold: 1 }
                })
            });
            return await planRes.json();
        }

        // 4. Créer PRO et ULTRA
        const planPro = await createPlan("AITHER PRO", "3.00");
        const planUltra = await createPlan("AITHER ULTRA", "5.00");

        // 5. Afficher le résultat
        return res.status(200).json({
            success: true,
            message: "Copie ces identifiants dans tes variables Vercel !",
            PRO_ID: planPro.id,
            ULTRA_ID: planUltra.id
        });

    } catch (error) {
        console.error(error);
        return res.status(500).json({ error: error.message });
    }
}