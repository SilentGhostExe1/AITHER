export default async function handler(req, res) {
    if (req.method !== "POST") return res.status(405).end();

    const event = req.body;

    // On ne traite que les paiements réussis
    if (event.event_type === "PAYMENT.SALE.COMPLETED" || event.event_type === "BILLING.SUBSCRIPTION.ACTIVATED") {
        const resource = event.resource;
        
        // On récupère le custom_id (qui est en fait l'ID de l'utilisateur Supabase)
        const userId = resource.custom || resource.custom_id;
        
        if (!userId) {
            console.error("[PAYPAL WEBHOOK] Pas d'ID utilisateur trouvé.");
            return res.status(400).json({ error: "No user ID" });
        }

        // Déterminer le plan (basé sur le montant ou l'ID du plan)
        // (Pour faire simple, on suppose qu'on met tout le monde en ULTRA pour le test)
        const newPlan = "ULTRA"; // À adapter selon le planId réel

        // Mise à jour dans Supabase (via l'API REST)
        const supabaseUrl = process.env.SUPABASE_URL;
        const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

        try {
            await fetch(`${supabaseUrl}/rest/v1/user_plans`, {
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
            console.log(`[PAYPAL WEBHOOK] Utilisateur ${userId} passé en ${newPlan} !`);
        } catch (e) {
            console.error("[PAYPAL WEBHOOK] Erreur Supabase:", e);
        }
    }

    res.status(200).json({ received: true });
}