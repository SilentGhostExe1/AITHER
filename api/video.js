"use strict";
export const config = { maxDuration: 60 };
const MODEL_NAME = "NEXORA OMNI V1.LITE";

// Configuration des plans
const PLANS = {
  FREE: { label: "FREE", videos_per_day: 0 },
  PRO: { label: "PRO 3$", videos_per_day: 10 },
  ULTRA: { label: "ULTRA 5$", videos_per_day: 100 }
};

// Configuration Supabase
function supabaseConfig(){
  const url = process.env.SUPABASE_URL;
  const anonKey = process.env.SUPABASE_ANON_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if(!url || !anonKey || !serviceKey) throw new Error("Configuration Supabase manquante");
  return { url: url.replace(/\/+$/, ""), anonKey, serviceKey };
}

async function supabaseRest(path, options = {}){
  const config = supabaseConfig();
  const response = await fetch(`${config.url}/rest/v1/${path}`, { ...options, headers: { "apikey": config.serviceKey, "Authorization": `Bearer ${config.serviceKey}`, "Content-Type": "application/json", ...options.headers }, cache: "no-store", signal: AbortSignal.timeout(15000) });
  const text = await response.text();
  let data = null;
  try{ data = text ? JSON.parse(text) : null; }catch{ data = null; }
  if(!response.ok) throw new Error(`Supabase ${response.status}`);
  return { data, headers: response.headers };
}

async function authenticateUser(req){
  const authorization = req.headers.authorization || "";
  if(!authorization.startsWith("Bearer ")) return null;
  const token = authorization.slice(7).trim();
  if(!token) return null;
  const config = supabaseConfig();
  const response = await fetch(`${config.url}/auth/v1/user`, { headers: { "apikey": config.anonKey, "Authorization": `Bearer ${token}` }, cache: "no-store", signal: AbortSignal.timeout(10000) });
  if(!response.ok) return null;
  const user = await response.json().catch(()=>null);
  return user?.id ? user : null;
}

async function getPlanName(user){
  try{
    const { data } = await supabaseRest(`user_plans?user_id=eq.${encodeURIComponent(user.id)}&select=plan`, { method: "GET" });
    const plan = String(data?.[0]?.plan || "FREE").toUpperCase();
    return PLANS[plan] ? plan : "FREE";
  }catch(error){ return "FREE"; }
}

export default async function handler(req, res){
  res.setHeader("Cache-Control", "no-store");
  if(req.method !== "POST"){ res.setHeader("Allow", "POST"); return res.status(405).json({ success: false, error: "POST uniquement." }); }

  try {
    const user = await authenticateUser(req);
    if(!user) return res.status(401).json({ success: false, error: "Session invalide." });
    
    const body = req.body || {};
    
    if(body.action === "start") {
      const planName = await getPlanName(user);
      
      if (planName === "FREE") {
        return res.status(403).json({ 
          success: false, 
          code: "FEATURE_REQUIRES_PLAN", 
          error: "La génération de vidéo est réservée aux abonnés PRO et ULTRA." 
        });
      }

      // MESSAGE PROPRE : On ne fait plus planter l'app, on met en maintenance
      return res.status(200).json({ 
        success: false, 
        code: "VIDEO_MAINTENANCE",
        error: "🎬 La génération de vidéo (OMNI V1.lite) est en cours de mise à jour sur nos serveurs. Nous activons les nouveaux modèles vidéo très bientôt ! En attendant, tu peux générer des images et discuter avec moi sur WhatsApp. 🚀"
      });
    }
    
    return res.status(400).json({ success: false, error: "Action inconnue." });
    
  } catch(error) { 
    console.error("[VIDEO ERROR]", error.message); 
    return res.status(200).json({ success: false, error: "Le service vidéo est momentanément indisponible." }); 
  }
}