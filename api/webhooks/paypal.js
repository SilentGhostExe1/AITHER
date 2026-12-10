export default async function handler(req, res) {
    if (req.method !== "POST") return res.status(405).end();

    const event = req.body;
    console.log("[PAYPAL WEBHOOK REÇU]", event.event_type);

    if (
        event.event_type === "PAYMENT.SALE.COMPLETED" || 
        event.event_type === "BILLING.SUBSCRIPTION.ACTIVATED"
    ) {
        const resource = event.resource || {};
        
        const userId = 
            resource.custom_id || 
            resource.custom || 
            (resource.billing_agreement_id && resource.billing_agreement_id.custom_id) ||
            (resource.subscriber && resource.subscriber.payer_id);

        if (!userId) {
            console.error("[PAYPAL WEBHOOK] ⚠️ Impossible de trouver l'ID utilisateur.");
            return res.status(400).json({ error: "No user ID" });
        }

        // =====================================================
        // CORRECTION ICI : On détecte si c'est PRO ou ULTRA
        // =====================================================
        let newPlan = "ULTRA"; // Par défaut

        // Si c'est l'activation de l'abonnement, on a le plan_id
        if (resource.plan_id) {
            if (resource.plan_id === process.env.PAYPAL_PLAN_PRO_ID) {
                newPlan = "PRO";
            } else if (resource.plan_id === process.env.PAYPAL_PLAN_ULTRA_ID) {
                newPlan = "ULTRA";
            }
        } 
        // Si c'est le paiement, on regarde le montant
        else if (resource.amount && resource.amount.total) {
            if (resource.amount.total === "3.00") {
                newPlan = "PRO";
            } else if (resource.amount.total === "5.00") {
                newPlan = "ULTRA";
            }
        }

        console.log(`[PAYPAL WEBHOOK] Détection du plan : ${newPlan}`);

        const supabaseUrl = process.env.SUPABASE_URL;
        const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

        try {
            const response = await fetch(`${supabaseUrl}/rest/v1/user_plans`, {
                method: "POST",
                headers: {
                    "apikey": supabaseKey,
                    "Authorization": `Bearer ${supabaseKey}`,
                    "Content-Type": "application/json",
                    "Prefer": "resolution=merge-duplicates"
                },
                body: JSON.stringify({
                    user_id: userId,
                    plan: newPlan,
                    updated_at: new Date().toISOString()
                })
            });

            if (!response.ok) {
                const errText = await response.text();
                console.error("[PAYPAL WEBHOOK] ❌ Erreur Supabase:", errText);
            } else {
                console.log(`[PAYPAL WEBHOOK] ✅ SUCCÈS : Utilisateur ${userId} passé en ${newPlan} !`);
            }
        } catch (e) {
            console.error("[PAYPAL WEBHOOK] Erreur réseau:", e);
        }
    }

    res.status(200).json({ received: true });
} 