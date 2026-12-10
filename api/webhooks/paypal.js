export default async function handler(req, res) {
    if (req.method !== "POST") return res.status(405).end();

    const event = req.body;
    console.log("[PAYPAL WEBHOOK REÇU]", event.event_type);

    if (
        event.event_type === "PAYMENT.SALE.COMPLETED" || 
        event.event_type === "BILLING.SUBSCRIPTION.ACTIVATED"
    ) {
        const resource = event.resource || {};
        
        // On cherche l'ID utilisateur à tous les endroits possibles
        const userId = 
            resource.custom_id || 
            resource.custom || 
            (resource.billing_agreement_id && resource.billing_agreement_id.custom_id) ||
            (resource.subscriber && resource.subscriber.payer_id);

        // Si on ne trouve vraiment pas l'ID, on log tout pour comprendre
        if (!userId || !userId.includes("-")) { 
            console.error("[PAYPAL WEBHOOK] ⚠️ Impossible de trouver un ID utilisateur valide.");
            console.log("Données reçues de PayPal:", JSON.stringify(resource, null, 2));
            return res.status(400).json({ error: "No user ID" });
        }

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