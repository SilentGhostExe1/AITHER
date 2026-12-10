export default async function handler(req, res) {
    if (req.method !== "POST") return res.status(405).end();

    const event = req.body;
    console.log("[PAYPAL WEBHOOK REÇU]", event.event_type);

    if (
        event.event_type === "PAYMENT.SALE.COMPLETED" || 
        event.event_type === "BILLING.SUBSCRIPTION.ACTIVATED"
    ) {
        const resource = event.resource || {};
        
        // On cherche l'ID utilisateur (custom_id) à plusieurs endroits possibles
        const userId = 
            resource.custom || 
            resource.custom_id || 
            resource.billing_agreement_id || 
            (resource.plan && resource.plan.custom_id);

        if (!userId) {
            console.error("[PAYPAL WEBHOOK] ⚠️ Impossible de trouver l'ID utilisateur dans la requête.", resource);
            return res.status(400).json({ error: "No user ID" });
        }

        // Pour faire simple, on met tout le monde en ULTRA pour ce test.
        // Plus tard, on pourra checker si c'est PRO ou ULTRA selon le montant.
        const newPlan = "ULTRA"; 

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
                console.error("[PAYPAL WEBHOOK] Erreur Supabase:", errText);
            } else {
                console.log(`[PAYPAL WEBHOOK] ✅ Utilisateur ${userId} passé en ${newPlan} !`);
            }
        } catch (e) {
            console.error("[PAYPAL WEBHOOK] Erreur réseau:", e);
        }
    }

    res.status(200).json({ received: true });
}