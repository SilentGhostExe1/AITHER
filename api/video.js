"use strict";
export const config = { maxDuration: 60 };
const MODEL_NAME = "NEXORA OMNI V1.LITE";
const ULTRA_EMAILS = new Set(["hello.aithergroup@gmail.com","odsonbidonne@gmail.com","freeflix.api.support@gmail.com"]);
const PLANS = {
  FREE: { label: "FREE", videos_per_day: 0, duration: 5, quality: "720p" },
  PRO: { label: "PRO 3$", videos_per_day: 10, duration: 8, quality: "1080p" },
  ULTRA: { label: "ULTRA 5$", videos_per_day: 100, duration: 15, quality: "1080p" }
};
const REPLICATE_MINIMAX = "minimax/video-01";
const REPLICATE_WAN = "wan-video/wan-2.5-t2v";
const REPLICATE_API = "https://api.replicate.com/v1";
const FAL_API = "https://queue.fal.run";

function falKey(){ return process.env.FAL_KEY || process.env.FAL_API_KEY || process.env.FAL_TOKEN || ""; }
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

async function startFal(modelPath, input){
  const key = falKey();
  if(!key) throw new Error("FAL_KEY manquante dans Vercel");
  const response = await fetch(`${FAL_API}/${modelPath}`, { method: "POST", headers: { "Authorization": `Key ${key}`, "Content-Type": "application/json" }, body: JSON.stringify(input), signal: AbortSignal.timeout(20000) });
  const data = await response.json().catch(()=>null);
  if(!response.ok || !data?.request_id) throw new Error(`fal ${modelPath} : ${response.status} ${String(data?.detail || data?.message || "").slice(0,200)}`);
  return { status: "processing", jobId: data.request_id, falModel: modelPath };
}

async function checkFal(modelPath, requestId){
  const key = falKey();
  if(!key) throw new Error("FAL_KEY manquante dans Vercel");
  const response = await fetch(`${FAL_API}/${modelPath}/requests/${encodeURIComponent(requestId)}/status`, { headers: { "Authorization": `Key ${key}` }, signal: AbortSignal.timeout(15000) });
  const data = await response.json().catch(()=>null);
  if(!response.ok || !data) throw new Error(`fal statut : ${response.status}`);
  if(data.status === "COMPLETED"){
    const res2 = await fetch(`${FAL_API}/${modelPath}/requests/${encodeURIComponent(requestId)}`, { headers: { "Authorization": `Key ${key}` }, signal: AbortSignal.timeout(15000) });
    const full = await res2.json().catch(()=>null);
    const video = full?.video?.url || full?.video_url || (Array.isArray(full?.videos) ? full.videos[0]?.url : null) || full?.output?.[0] || null;
    if(!video) return { status: "failed" };
    return { status: "succeeded", videoUrl: video };
  }
  if(data.status === "FAILED" || data.status === "CANCELLED") return { status: "failed" };
  return { status: "processing" };
}

const VIDEO_MODELS = {
  "pollinations-seedance": {
    cost: "POLLINATIONS", mode: "sync",
    async start(prompt, duration){
      const seed = Math.floor(Math.random()*1000000);
      const modelsToTry = ["wan", "seedance-pro"];
      let lastErr = null;
      for(const model of modelsToTry){
        const keysToTry = ["", process.env.POLLINATIONS_API_KEY || process.env.POLLINATIONS_KEY || ""];
        for(const key of keysToTry){
          try{
            const url = `https://gen.pollinations.ai/video/${encodeURIComponent(prompt)}?model=${model}&duration=${Math.min(Math.max(duration||5,4),8)}&seed=${seed}&aspectRatio=9:16` + (key ? `&key=${encodeURIComponent(key)}` : "");
            const response = await fetch(url, { headers: key ? { "Authorization": `Bearer ${key}` } : {}, signal: AbortSignal.timeout(45000) }); // Réduit à 45s pour Vercel
            const type = String(response.headers.get("content-type")||"").toLowerCase();
            const len = Number(response.headers.get("content-length") || "0");
            if(!response.ok) throw new Error(`Pollinations ${model} ${key ? "avec cle" : "sans cle"} HTTP ${response.status}`);
            if(!type.includes("video")) throw new Error(`Pollinations ${model} pas une video, c'est ${type} -> ECHEC`);
            if(len > 0 && len < 50000) throw new Error(`Pollinations ${model} video trop petite -> ECHEC`);
            try{ await response.body?.cancel(); }catch{}
            return { status: "succeeded", videoUrl: url };
          }catch(e){ lastErr = e; console.error(`[VIDEO] Pollinations ${model} ECHEC:`, e.message); }
        }
      }
      throw lastErr || new Error("Pollinations a echoue");
    }
  },
  "replicate-minimax": { cost: "PAYANT", mode: "async", start: (prompt) => startReplicate(REPLICATE_MINIMAX, { prompt, prompt_optimizer: true }) },
  "replicate-wan": { cost: "PAYANT", mode: "async", start: (prompt, duration) => startReplicate(REPLICATE_WAN, { prompt, duration, aspect_ratio: "9:16" }) },
  "fal-wan-2-2": { cost: "FAL", mode: "async", start: (prompt) => startFal("fal-ai/wan/v2.2/text-to-video", { prompt, duration: "5", aspect_ratio: "9:16" }) },
  "fal-ltx-2": { cost: "FAL", mode: "async", start: (prompt) => startFal("fal-ai/ltx-2-19b/text-to-video", { prompt, duration_seconds: 5, aspect_ratio: "9:16" }) },
  "fal-minimax-hailuo": { cost: "FAL", mode: "async", start: (prompt) => startFal("fal-ai/minimax/hailuo-02/text-to-video", { prompt, duration: "6", aspect_ratio: "9:16" }) },
  "fal-kling-2-1": { cost: "FAL", mode: "async", start: (prompt) => startFal("fal-ai/kling-video/v2.1/standard/text-to-video", { prompt, duration: "5", aspect_ratio: "9:16" }) },
  "hf-wan-gratuit": {
    cost: "GRATUIT", mode: "sync",
    async start(prompt, duration){
      const token = process.env.HF_TOKEN || process.env.HUGGINGFACE_API_KEY || process.env.HF_API_KEY || "";
      const space = "Wan-AI/Wan2.1-T2V-1.3B";
      const base = `https://huggingface.co/spaces/${space}`;
      const session = `aither-${Date.now()}-${Math.floor(Math.random()*1000)}`;
      const join = await fetch(`${base}/gradio_api/queue/join`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(token ? { "Authorization": `Bearer ${token}` } : {}) },
        body: JSON.stringify({ data: [prompt, 5, 9, 16, 42, 1], fn_index: 0, session_hash: session }),
        signal: AbortSignal.timeout(15000)
      });
      if(!join.ok) throw new Error(`HF Space join ${join.status} ${(await join.text().catch(()=> "")).slice(0,200)}`);
      const { event_id } = await join.json();
      
      // RÉDUIT À 8 ESSAIS (40 secondes max) POUR NE PAS DÉPASSER LE TIMEOUT VERCEL DE 60S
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

async function startReplicate(slug, input){
  const token = process.env.REPLICATE_API_TOKEN;
  if(!token) throw new Error("REPLICATE_API_TOKEN manquant dans Vercel");
  const response = await fetch(`${REPLICATE_API}/models/${slug}/predictions`, { method: "POST", headers: { "Authorization": `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ input }), signal: AbortSignal.timeout(20000) });
  const data = await response.json().catch(()=>null);
  if(!response.ok || !data?.id) throw new Error(`Replicate ${slug} : ${response.status} ${String(data?.detail || data?.title || "").slice(0,120)}`);
  return { status: "processing", jobId: data.id };
}

async function checkReplicate(jobId){
  const token = process.env.REPLICATE_API_TOKEN;
  if(!token) throw new Error("REPLICATE_API_TOKEN manquant dans Vercel");
  const response = await fetch(`${REPLICATE_API}/predictions/${encodeURIComponent(jobId)}`, { headers: { "Authorization": `Bearer ${token}` }, signal: AbortSignal.timeout(15000) });
  const data = await response.json().catch(()=>null);
  if(!response.ok || !data) throw new Error(`Replicate statut : ${response.status}`);
  if(data.status === "succeeded"){
    const output = Array.isArray(data.output) ? data.output[0] : data.output;
    if(typeof output !== "string" || !output) return { status: "failed" };
    return { status: "succeeded", videoUrl: output };
  }
  if(data.status === "failed" || data.status === "canceled") return { status: "failed" };
  return { status: "processing" };
}

const ALL_MODELS = ["pollinations-seedance","fal-kling-2-1","fal-minimax-hailuo","fal-wan-2-2","fal-ltx-2","replicate-minimax","replicate-wan","hf-wan-gratuit"];

async function aiChooseModel(prompt){
  const groqKey = process.env.GROQ_API_KEY || process.env.MODERATION_API_KEY || "";
  if(!groqKey) return [...ALL_MODELS];
  try{
    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { "Authorization": `Bearer ${groqKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "llama-3.1-8b-instant",
        messages: [{ role: "user", content: `Tu es le routeur video de NEXORA. Prompt utilisateur: "${prompt.replace(/"/g,'')}". Modeles dispo: ${ALL_MODELS.join(", ")}. Classe-les du meilleur au pire pour ce prompt. Reponds UNIQUEMENT {"order":["...","..."]}` }],
        temperature: 0, max_tokens: 200
      }),
      signal: AbortSignal.timeout(6000)
    });
    if(!res.ok) throw new Error("Groq "+res.status);
    const data = await res.json();
    const parsed = JSON.parse(data?.choices?.[0]?.message?.content || "{}");
    const order = Array.isArray(parsed.order) ? parsed.order.filter(m => ALL_MODELS.includes(m)) : [];
    if(order.length === 0) throw new Error("ordre vide");
    for(const m of ALL_MODELS) if(!order.includes(m)) order.push(m);
    console.log(`[VIDEO] IA a choisi seule l'ordre: ${order.join(" -> ")}`);
    return order;
  }catch(e){
    console.log(`[VIDEO] IA routeur echoue (${e.message}), ordre par defaut`);
    return [...ALL_MODELS];
  }
}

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
  if(usedToday >= plan.videos_per_day) return res.status(402).json({ success: false, code: "LIMITE_ATTEINTE", model: MODEL_NAME, plan: planName, error: `Tu es en ${plan.label}, tu as deja fait ${usedToday} video(s) aujourd'hui. ` + (planName === "PRO" ? "Passe en ULTRA 5$ pour plus." : "Reviens demain.") });
  
  const cleanPrompt = prompt.replace(/\bfoot\b/gi, "soccer").replace(/\bfootball\b/gi, "soccer");
  const finalPrompt = `${cleanPrompt}, cinematic, purple and blue neon glow, AITHER style, vertical video`;
  
  const order = await aiChooseModel(prompt);
  console.log(`[VIDEO] ordre choisi par l'IA : ${order.join(" -> ")}`);
  
  const { data: inserted } = await supabaseRest("videos", { method: "POST", headers: { "Prefer": "return=representation" }, body: JSON.stringify({ user_id: user.id, prompt, prompt_final: finalPrompt, status: "processing", model_used: MODEL_NAME, ai_chose_model: true, plan_used: planName, duration: plan.duration, quality: plan.quality }) });
  const rowId = inserted?.[0]?.id;

  let started = null; let providerUsed = null;
  for(const name of order){
    try{
      started = await VIDEO_MODELS[name].start(finalPrompt, plan.duration);
      providerUsed = name;
      if(started?.falModel) started.falModel = started.falModel;
      console.log(`[VIDEO] ✅ ${name} a reussi, on s'arrete la`);
      break;
    }catch(error){
      console.error(`[VIDEO] ❌ ${name} a echoue, on passe au suivant :`, error.message);
      await sleep(1000); // Réduit à 1s pour ne pas exploser le timeout
    }
  }

  if(!started){
    if(rowId !== undefined) await supabaseRest(`videos?id=eq.${encodeURIComponent(rowId)}&user_id=eq.${encodeURIComponent(user.id)}`, { method: "DELETE" }).catch(()=>{});
    return res.status(502).json({ success: false, code: "VIDEO_GENERATION_FAILED", error: "La creation de la video a echoue. Reessaie dans quelques instants ou vérifie tes clés API." });
  }

  if(rowId !== undefined){
    const isHF = providerUsed === "hf-wan-gratuit";
    await supabaseRest(`videos?id=eq.${encodeURIComponent(rowId)}&user_id=eq.${encodeURIComponent(user.id)}`, { method: "PATCH", headers: { "Prefer": "return=minimal" }, body: JSON.stringify({ provider_used: providerUsed, status: started.status, video_url: isHF ? null : (started.videoUrl || null) }) }).catch(error => console.error("[VIDEO] mise a jour :", error.message));
  }

  return res.status(200).json({ success: true, model: MODEL_NAME, status: started.status, videoUrl: started.videoUrl || null, jobId: started.jobId || null, falModel: started.falModel || null, rowId: rowId ?? null, provider: providerUsed, plan: planName, creditsLeftToday: plan.videos_per_day - (usedToday + 1), captionAbove: "Voila ta video generee 🎬\nDis-moi si tu veux une autre version.", captionBelow: `Creation IA • ${MODEL_NAME} | AITHER Intelligence` });
}

async function handleStatus(user, body, res){
  const { jobId, rowId, provider } = body;
  if(typeof jobId !== "string" || !SAFE_ID.test(jobId) || typeof provider !== "string" || !(provider.startsWith("replicate-") || provider.startsWith("fal-"))) return res.status(400).json({ success: false, error: "Suivi invalide." });
  
  let result;
  if(provider.startsWith("fal-")){
    const falModelMap = { "fal-wan-2-2": "fal-ai/wan/v2.2/text-to-video", "fal-ltx-2": "fal-ai/ltx-2-19b/text-to-video", "fal-minimax-hailuo": "fal-ai/minimax/hailuo-02/text-to-video", "fal-cogvideox": "fal-ai/wan-2.1/text-to-video", "fal-kling-2-1": "fal-ai/kling-video/v2.1/standard/text-to-video" };
    const falModel = body.falModel || falModelMap[provider];
    if(!falModel) return res.status(400).json({ success: false, error: "Modele fal inconnu." });
    result = await checkFal(falModel, jobId);
  } else {
    result = await checkReplicate(jobId);
  }

  const rowFilter = rowId !== undefined && rowId !== null && SAFE_ID.test(String(rowId)) ? `videos?id=eq.${encodeURIComponent(rowId)}&user_id=eq.${encodeURIComponent(user.id)}` : null;
  
  if(rowFilter && result.status === "succeeded") await supabaseRest(rowFilter, { method: "PATCH", headers: { "Prefer": "return=minimal" }, body: JSON.stringify({ status: "succeeded", video_url: result.videoUrl }) }).catch(error => console.error("[VIDEO] mise a jour :", error.message));
  if(rowFilter && result.status === "failed") await supabaseRest(rowFilter, { method: "DELETE" }).catch(()=>{});
  
  return res.status(200).json({ success: true, status: result.status, videoUrl: result.videoUrl || null, captionAbove: "Voila ta video generee 🎬\nDis-moi si tu veux une autre version.", captionBelow: `Creation IA • ${MODEL_NAME} | AITHER Intelligence` });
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