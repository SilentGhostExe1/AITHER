"use strict";
export const config = { maxDuration: 60 };
const MODEL_NAME = "NEXORA OMNI V1.LITE";
const ULTRA_EMAILS = new Set(["hello.aithergroup@gmail.com","odsonbidonne@gmail.com","freeflix.api.support@gmail.com"]);
const PLANS = {
  FREE: { label: "FREE", videos_per_day: 0, duration: 5, quality: "720p" },
  PRO: { label: "PRO 3$", videos_per_day: 10, duration: 8, quality: "1080p" },
  ULTRA: { label: "ULTRA 5$", videos_per_day: 100, duration: 15, quality: "1080p" }
};
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

const VIDEO_MODELS = {
  "hf-ltx-turbo": {
    cost: "GRATUIT", mode: "sync",
    async start(prompt, duration){
      const token = process.env.HF_TOKEN || "";
      // Space Image-to-Video actif
      const space = "alexnasa/ltx-2-TURBO"; 
      const base = `https://alexnasa-ltx-2-turbo.hf.space`;
      const session = `aither-${Date.now()}-${Math.floor(Math.random()*1000)}`;
      
      console.log(`[VIDEO] Tentative sur HF Space: ${space}`);
      
      const join = await fetch(`${base}/gradio_api/queue/join`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(token ? { "Authorization": `Bearer ${token}` } : {}) },
        // Paramètres pour LTX-Video (Image-to-Video) : [image, prompt, duration, ...]
        // Note : il faudra fournir une image. Pour l'instant, on envoie une image vide ou on génère une image d'abord.
        body: JSON.stringify({ data: [null, prompt, 5], fn_index: 0, session_hash: session }), 
        signal: AbortSignal.timeout(15000)
      });
      if(!join.ok) throw new Error(`HF Space join ${join.status} - Le Space est peut-etre en train de dormir. Va sur huggingface.co/spaces/${space} pour le reveiller.`);
      
      const { event_id } = await join.json();
      
      for(let i=0; i<8; i++){
        await sleep(5000);
        const stream = await fetch(`${base}/gradio_api/queue/data?session_hash=${session}&event_id=${event_id}`, {
          headers: token ? { "Authorization": `Bearer ${token}` } : {},
          signal: AbortSignal.timeout(10000)
        });
        const txt = await stream.text().catch(()=> "");
        if(txt.includes(".mp4")){
          const m = txt.match(/https:\/\/[^"\\]+\.mp4/);
          if(m) return { status: "succeeded", videoUrl: m[0] };
          const m2 = txt.match(/\/file\/[^"\\]+/);
          if(m2) return { status: "succeeded", videoUrl: `${base}${m2[0]}` };
        }
        if(txt.toLowerCase().includes("error")) throw new Error(`HF Space erreur ${txt.slice(0,200)}`);
      }
      throw new Error("HF Space timeout 40s (Vercel limit), reessaie - le Space dort peut-etre");
    }
  }
};

// Les autres modèles (payants) sont gardés pour plus tard
const ALL_MODELS = ["hf-ltx-turbo"];

async function aiChooseModel(prompt){ return [...ALL_MODELS]; }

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
  if(!response.ok) throw new Error(`Supabase ${response.status} ${String(data?.message || "").slice(0,120)}`);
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
  if(user.email && ULTRA_EMAILS.has(String(user.email).toLowerCase())) return "ULTRA";
  try{
    const { data } = await supabaseRest(`user_plans?user_id=eq.${encodeURIComponent(user.id)}&select=plan`, { method: "GET" });
    const plan = String(data?.[0]?.plan || "FREE").toUpperCase();
    return PLANS[plan] ? plan : "FREE";
  }catch(error){ console.error("[VIDEO] plan illisible :", error.message); return "FREE"; }
}

async function countVideosToday(userId){
  const day = new Date().toISOString().split("T")[0];
  const { headers } = await supabaseRest(`videos?user_id=eq.${encodeURIComponent(userId)}&created_at=gte.${day}T00:00:00Z&select=id`, { method: "GET", headers: { "Prefer": "count=exact", "Range": "0-0" } });
  const total = Number(String(headers.get("content-range") || "").split("/")[1]);
  return Number.isFinite(total) ? total : 0;
}

const SAFE_ID = /^[0-9a-zA-Z_-]{1,80}$/;

async function handleStart(user, body, res){
  const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
  if(prompt.length < 3 || prompt.length > 800) return res.status(400).json({ success: false, error: "Decris la video en 3 a 800 caracteres." });
  
  const planName = await getPlanName(user);
  const plan = PLANS[planName];
  if(plan.videos_per_day === 0) return res.status(403).json({ success: false, code: "FEATURE_REQUIRES_PLAN", error: "La generation de videos necessite un abonnement PRO ou ULTRA.", requiredPlan: "PRO", plan: planName });
  
  const usedToday = await countVideosToday(user.id);
  if(usedToday >= plan.videos_per_day) return res.status(402).json({ success: false, code: "LIMITE_ATTEINTE", model: MODEL_NAME, plan: planName, error: `Tu es en ${plan.label}, tu as deja fait ${usedToday} video(s) aujourd'hui. Reviens demain.` });
  
  const cleanPrompt = prompt.replace(/\bfoot\b/gi, "soccer").replace(/\bfootball\b/gi, "soccer");
  const finalPrompt = `${cleanPrompt}, cinematic, purple and blue neon glow, AITHER style, vertical video`;
  
  const order = await aiChooseModel(prompt);
  
  const { data: inserted } = await supabaseRest("videos", { method: "POST", headers: { "Prefer": "return=representation" }, body: JSON.stringify({ user_id: user.id, prompt, prompt_final: finalPrompt, status: "processing", model_used: MODEL_NAME, ai_chose_model: true, plan_used: planName, duration: plan.duration, quality: plan.quality }) });
  const rowId = inserted?.[0]?.id;

  let started = null; let providerUsed = null;
  for(const name of order){
    try{
      started = await VIDEO_MODELS[name].start(finalPrompt, plan.duration);
      providerUsed = name;
      console.log(`[VIDEO] ✅ ${name} a reussi, on s'arrete la`);
      break;
    }catch(error){
      console.error(`[VIDEO] ❌ ${name} a echoue, on passe au suivant :`, error.message);
    }
  }

  if(!started){
    if(rowId !== undefined) await supabaseRest(`videos?id=eq.${encodeURIComponent(rowId)}&user_id=eq.${encodeURIComponent(user.id)}`, { method: "DELETE" }).catch(()=>{});
    return res.status(502).json({ success: false, code: "VIDEO_GENERATION_FAILED", error: "La creation de la video a echoue. Le serveur gratuit est peut-etre endormi. Va sur huggingface.co/spaces/alexnasa/ltx-2-TURBO pour le reveiller et reessaie." });
  }

  if(rowId !== undefined){
    await supabaseRest(`videos?id=eq.${encodeURIComponent(rowId)}&user_id=eq.${encodeURIComponent(user.id)}`, { method: "PATCH", headers: { "Prefer": "return=minimal" }, body: JSON.stringify({ provider_used: providerUsed, status: started.status, video_url: started.videoUrl || null }) }).catch(error => console.error("[VIDEO] mise a jour :", error.message));
  }

  return res.status(200).json({ success: true, model: MODEL_NAME, status: started.status, videoUrl: started.videoUrl || null, rowId: rowId ?? null, provider: providerUsed, plan: planName, creditsLeftToday: plan.videos_per_day - (usedToday + 1), captionAbove: "Voila ta video generee 🎬\nDis-moi si tu veux une autre version.", captionBelow: `Creation IA • ${MODEL_NAME} | AITHER Intelligence` });
}

async function handleStatus(user, body, res){
  const { jobId, rowId, provider } = body;
  
  if (provider && (provider.startsWith("replicate-") || provider.startsWith("fal-"))) {
    // ... (code pour les providers asynchrones, gardé pour plus tard)
  }
  
  return res.status(200).json({ success: true, status: "succeeded", videoUrl: body.videoUrl || null });
}

export default async function handler(req, res){
  res.setHeader("Cache-Control", "no-store");
  if(req.method !== "POST"){ res.setHeader("Allow", "POST"); return res.status(405).json({ success: false, error: "POST uniquement." }); }
  try{
    const user = await authenticateUser(req);
    if(!user) return res.status(401).json({ success: false, error: "Session invalide. Veuillez vous reconnecter." });
    const body = req.body || {};
    if(body.action === "start") return await handleStart(user, body, res);
    if(body.action === "status") return await handleStatus(user, body, res);
    return res.status(400).json({ success: false, error: "Action inconnue." });
  }catch(error){ console.error("[VIDEO ERROR]", error.message); return res.status(500).json({ success: false, error: "Une erreur interne est survenue. Reessaie plus tard." }); }
}