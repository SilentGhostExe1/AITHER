/* AITHER — NEXORA OMNI V1.LITE video API
 * v2.1.0
 * OWNER/ADMIN entitlement uses trusted Supabase app_metadata.role.
 * Commercial plan remains unchanged. No browser-supplied role is trusted.
 * Legacy ULTRA email allowlist contains only hello.aithergroup@gmail.com.
 */
"use strict";
export const config = { maxDuration: 60 };

const MODEL_NAME = "NEXORA OMNI V1.LITE";
const PLANS = {
  FREE: { label: "FREE", videos_per_day: 0, duration: 5, quality: "720p" },
  PRO: { label: "PRO 3$", videos_per_day: 10, duration: 8, quality: "1080p" },
  ULTRA: { label: "ULTRA 5$", videos_per_day: 100, duration: 15, quality: "1080p" }
};
const URLS = {
  replicate: "https://api.replicate.com/v1",
  magic: "https://api.magichour.ai/v1",
  zai: "https://api.z.ai/api/paas/v4",
  agnes: "https://apihub.agnes-ai.com/v1"
};
const PROVIDERS = new Set(["pollinations-seedance","replicate-minimax","replicate-wan","magichour-t2v","zai-cogvideox","agnes-t2v"]);
const SAFE_ID = /^[0-9a-zA-Z_-]{1,100}$/;

function fail(res, status, code, error, extra = {}) {
  return res.status(status).json({ success: false, code, error, ...extra });
}
function cfg() {
  const c = { url: process.env.SUPABASE_URL, anon: process.env.SUPABASE_ANON_KEY, service: process.env.SUPABASE_SERVICE_ROLE_KEY };
  if (!c.url || !c.anon || !c.service) throw new Error("Configuration Supabase manquante");
  c.url = c.url.replace(/\/+$/, "");
  return c;
}
async function fetchTimed(url, options = {}, ms = 15000) {
  return fetch(url, { ...options, cache: "no-store", signal: AbortSignal.timeout(ms) });
}
async function readJson(r) { return r.json().catch(() => null); }
async function db(path, options = {}) {
  const c = cfg();
  const r = await fetchTimed(`${c.url}/rest/v1/${path}`, {
    ...options,
    headers: {
      apikey: c.service, Authorization: `Bearer ${c.service}`,
      "Content-Type": "application/json", ...options.headers
    }
  });
  const raw = await r.text();
  let data = null;
  try { data = raw ? JSON.parse(raw) : null; } catch {}
  if (!r.ok) throw new Error(`Supabase ${r.status}: ${String(data?.message || raw || "").slice(0,160)}`);
  return { data, headers: r.headers };
}
async function auth(req) {
  const bearer = req.headers.authorization || "";
  if (!bearer.startsWith("Bearer ")) return null;
  const c = cfg(), token = bearer.slice(7).trim();
  if (!token) return null;
  const r = await fetchTimed(`${c.url}/auth/v1/user`, { headers: { apikey: c.anon, Authorization: `Bearer ${token}` } }, 10000);
  if (!r.ok) return null;
  const u = await readJson(r);
  return u?.id ? u : null;
}
function trustedRole(user) {
  const role = String(user?.app_metadata?.role || "").toUpperCase();
  return role === "OWNER" || role === "ADMIN" ? role : null;
}
async function entitlement(user) {
  const role = trustedRole(user);
  if (role) return { role, fullAccess: true, planName: "FREE", plan: PLANS.FREE };
  const email = String(user.email || "").toLowerCase();
  const legacyUltra = new Set(["hello.aithergroup@gmail.com"]);
  let planName = legacyUltra.has(email) ? "ULTRA" : "FREE";
  if (planName !== "ULTRA") {
    try {
      const { data } = await db(`user_plans?user_id=eq.${encodeURIComponent(user.id)}&select=plan&limit=1`);
      const p = String(data?.[0]?.plan || "FREE").toUpperCase();
      planName = PLANS[p] ? p : "FREE";
    } catch (e) {
      console.error("[VIDEO] plan lookup:", e.message);
      planName = "FREE";
    }
  }
  return { role: null, fullAccess: false, planName, plan: PLANS[planName] };
}
async function countToday(userId) {
  const d = new Date(); d.setUTCHours(0,0,0,0);
  const { headers } = await db(`videos?user_id=eq.${encodeURIComponent(userId)}&created_at=gte.${encodeURIComponent(d.toISOString())}&select=id`, {
    headers: { Prefer: "count=exact", Range: "0-0" }
  });
  const n = Number(String(headers.get("content-range") || "").split("/")[1]);
  return Number.isFinite(n) ? n : 0;
}
function orderFor(prompt) {
  const fallbacks = ["magichour-t2v","zai-cogvideox","agnes-t2v"];
  const p = prompt.toLowerCase();
  return p.includes("danse") || p.includes("dance") || p.includes("combat") ||
    p.includes("fight") || p.includes("chante") || p.includes("sing") || p.length > 100
    ? ["replicate-wan","replicate-minimax","pollinations-seedance",...fallbacks]
    : ["pollinations-seedance","replicate-minimax","replicate-wan",...fallbacks];
}
function providerErr(name, r, d) {
  return new Error(`${name} ${r.status}: ${String(d?.error?.message || d?.message || d?.msg || d?.detail || r.statusText || "provider error").slice(0,160)}`);
}
async function startReplicate(slug, input) {
  const token = process.env.REPLICATE_API_TOKEN;
  if (!token) throw new Error("REPLICATE_API_TOKEN manquant");
  const r = await fetchTimed(`${URLS.replicate}/models/${slug}/predictions`, {
    method:"POST", headers:{Authorization:`Bearer ${token}`,"Content-Type":"application/json"},
    body:JSON.stringify({input})
  }, 18000);
  const d = await readJson(r);
  if (!r.ok || !d?.id) throw providerErr("Replicate",r,d);
  return {status:"processing",jobId:String(d.id)};
}
async function startPollinations(prompt, duration) {
  const seed = Math.floor(Math.random()*1000000);
  const url = `https://gen.pollinations.ai/image/${encodeURIComponent(prompt)}?model=seedance&duration=${duration}&seed=${seed}`;
  const r = await fetchTimed(url,{},35000);
  const type = String(r.headers.get("content-type")||"").toLowerCase();
  try { await r.body?.cancel(); } catch {}
  if (!r.ok || !type.startsWith("video/")) throw new Error(`Pollinations: résultat vidéo non confirmé (${r.status}, ${type||"type inconnu"})`);
  return {status:"succeeded",videoUrl:url};
}

/* Magic Hour: create a project and retain its provider project ID for polling.
 * Confirm request/response fields against the Magic Hour API version enabled
 * for your account before production use.
 */
async function startMagic(prompt,duration) {
  const key = process.env.MAGICHOUR_API_KEY;
  if (!key) throw new Error("MAGICHOUR_API_KEY manquant");

  const r = await fetchTimed(`${URLS.magic}/text-to-video`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      Accept: "application/json"
    },
    body: JSON.stringify({
      name: `AITHER-${Date.now()}`,
      style: { prompt },
      end_seconds: Math.min(Number(duration) || 5, 10),
      aspect_ratio: "9:16"
    })
  }, 18000);

  const d = await readJson(r);
  const id = d?.id || d?.data?.id || d?.video_project?.id;
  if (!r.ok || !id) throw providerErr("Magic Hour", r, d);

  return { status: "processing", jobId: String(id) };
}
async function startZai(prompt) {
  const key=process.env.ZAI_API_KEY;
  if(!key) throw new Error("ZAI_API_KEY manquant");
  const r=await fetchTimed(`${URLS.zai}/videos/generations`,{
    method:"POST",headers:{Authorization:`Bearer ${key}`,"Content-Type":"application/json"},
    body:JSON.stringify({model:"cogvideox-flash",prompt,size:"1280x720",fps:30})
  },18000);
  const d=await readJson(r), id=d?.id||d?.task_id||d?.data?.id||d?.data?.task_id;
  if(!r.ok||!id) throw providerErr("Z.ai",r,d);
  return {status:"processing",jobId:String(id)};
}
async function startAgnes(prompt,duration) {
  const key=process.env.AGNES_API_KEY;
  if(!key) throw new Error("AGNES_API_KEY manquant");
  const r=await fetchTimed(`${URLS.agnes}/videos`,{
    method:"POST",headers:{Authorization:`Bearer ${key}`,"Content-Type":"application/json"},
    body:JSON.stringify({model:process.env.AGNES_VIDEO_MODEL||"agnes-video-2.5-flash",prompt,seconds:Math.min(Number(duration)||5,8),mode:"text",size:"720P",aspect_ratio:"9:16"})
  },18000);
  const d=await readJson(r), id=d?.video_id||d?.job_id||d?.id||d?.data?.video_id||d?.data?.id;
  if(!r.ok||!id) throw providerErr("Agnes",r,d);
  return {status:"processing",jobId:String(id)};
}
const START = {
  "pollinations-seedance":startPollinations,
  "replicate-minimax":p=>startReplicate("minimax/video-01",{prompt:p,prompt_optimizer:true}),
  "replicate-wan":(p,d)=>startReplicate("wan-video/wan-2.5-t2v",{prompt:p,duration:d,aspect_ratio:"9:16"}),
  "magichour-t2v":startMagic, "zai-cogvideox":startZai, "agnes-t2v":startAgnes
};
async function checkReplicate(id) {
  const t=process.env.REPLICATE_API_TOKEN;
  if(!t) throw new Error("REPLICATE_API_TOKEN manquant");
  const r=await fetchTimed(`${URLS.replicate}/predictions/${encodeURIComponent(id)}`,{headers:{Authorization:`Bearer ${t}`}},12000);
  const d=await readJson(r);
  if(!r.ok||!d) throw providerErr("Replicate status",r,d);
  if(d.status==="succeeded"){const o=Array.isArray(d.output)?d.output[0]:d.output;return typeof o==="string"&&o?{status:"succeeded",videoUrl:o}:{status:"failed"};}
  if(["failed","canceled"].includes(d.status)) return {status:"failed"};
  return {status:"processing"};
}

/* Accept common Magic Hour response shapes, including downloads[].url.
 * A completed task without a returned URL stays processing so AITHER does
 * not incorrectly mark it failed; logs retain status-shape diagnostics.
 */
async function checkMagic(id) {
  const key = process.env.MAGICHOUR_API_KEY;
  if (!key) throw new Error("MAGICHOUR_API_KEY manquant");

  const r = await fetchTimed(
    `${URLS.magic}/video-projects/${encodeURIComponent(id)}`,
    {
      headers: {
        Authorization: `Bearer ${key}`,
        Accept: "application/json"
      }
    },
    12000
  );

  const d = await readJson(r);
  if (!r.ok || !d) throw providerErr("Magic Hour status", r, d);

  const x = d.data || d.video_project || d;
  const status = String(x.status || x.state || "").toLowerCase();
  const videoUrl =
    x.downloads?.[0]?.url ||
    x.download?.url ||
    x.video_url ||
    x.download_url ||
    x.url ||
    x.output?.url ||
    x.result?.url ||
    null;

  if (["complete", "completed", "succeeded", "done", "success"].includes(status)) {
    if (!videoUrl) {
      console.warn("[VIDEO] Magic Hour completed but URL not present; response keys:", Object.keys(x || {}));
      return { status: "processing" };
    }
    return { status: "succeeded", videoUrl };
  }

  if (["failed", "error", "cancelled", "canceled"].includes(status)) {
    console.error("[VIDEO] Magic Hour task failed:", x.error || status);
    return { status: "failed" };
  }

  return { status: "processing" };
}
async function checkZai(id) {
  const k=process.env.ZAI_API_KEY;if(!k)throw new Error("ZAI_API_KEY manquant");
  const r=await fetchTimed(`${URLS.zai}/videos/${encodeURIComponent(id)}`,{headers:{Authorization:`Bearer ${k}`}},12000);
  const d=await readJson(r);if(!r.ok||!d)throw providerErr("Z.ai status",r,d);
  const x=d.data||d,s=String(x.task_status||x.status||"").toLowerCase(),u=x.video_result?.[0]?.url||x.video_url||x.url;
  if(["success","succeeded","completed"].includes(s))return u?{status:"succeeded",videoUrl:u}:{status:"failed"};
  if(["fail","failed","error"].includes(s))return {status:"failed"};return {status:"processing"};
}
async function checkAgnes(id) {
  const k=process.env.AGNES_API_KEY;if(!k)throw new Error("AGNES_API_KEY manquant");
  const model=process.env.AGNES_VIDEO_MODEL||"agnes-video-2.5-flash";
  const r=await fetchTimed(`${URLS.agnes}/agnesapi?video_id=${encodeURIComponent(id)}&model_name=${encodeURIComponent(model)}`,{headers:{Authorization:`Bearer ${k}`}},12000);
  const d=await readJson(r);if(!r.ok||!d)throw providerErr("Agnes status",r,d);
  const x=d.data||d,s=String(x.status||x.task_status||"").toLowerCase(),u=x.video_url||x.url||x.video_result?.[0]?.url||x.result?.url;
  if(["succeeded","completed","done","success"].includes(s))return u?{status:"succeeded",videoUrl:u}:{status:"failed"};
  if(["failed","error","fail"].includes(s))return {status:"failed"};return {status:"processing"};
}
const CHECK = {
  "replicate-minimax":checkReplicate,"replicate-wan":checkReplicate,
  "magichour-t2v":checkMagic,"zai-cogvideox":checkZai,"agnes-t2v":checkAgnes
};
async function patchRow(id,uid,patch) {
  return db(`videos?id=eq.${encodeURIComponent(id)}&user_id=eq.${encodeURIComponent(uid)}`,{
    method:"PATCH",headers:{Prefer:"return=minimal"},body:JSON.stringify(patch)
  });
}
async function start(user,body,res) {
  const prompt=typeof body.prompt==="string"?body.prompt.trim():"";
  if(prompt.length<3||prompt.length>800)return fail(res,400,"INVALID_PROMPT","Décris la vidéo en 3 à 800 caractères.");
  const e=await entitlement(user),{plan,planName,role,fullAccess}=e;
  if(!fullAccess&&plan.videos_per_day===0)return fail(res,403,"FEATURE_REQUIRES_PLAN","La génération vidéo nécessite un abonnement PRO ou ULTRA.",{requiredPlan:"PRO",plan:planName});
  let used=0;
  try{used=await countToday(user.id);}catch(err){console.error("[VIDEO] quota lookup:",err.message);return fail(res,503,"QUOTA_CHECK_UNAVAILABLE","Impossible de vérifier ton quota. Réessaie plus tard.");}
  if(!fullAccess&&used>=plan.videos_per_day)return fail(res,402,"LIMITE_ATTEINTE",`Tu es en ${plan.label}, tu as déjà fait ${used} vidéo(s) aujourd'hui.`,{plan:planName});
  const finalPrompt=`${prompt.replace(/\bfoot\b/gi,"soccer").replace(/\bfootball\b/gi,"soccer")}, cinematic, purple and blue neon glow, AITHER style, vertical video`;
  const order=orderFor(prompt);
  console.log(`[VIDEO] role=${role||"USER"} plan=${planName}; order=${order.join(" -> ")}`);
  let inserted;
  try{inserted=(await db("videos",{method:"POST",headers:{Prefer:"return=representation"},body:JSON.stringify({
    user_id:user.id,prompt,prompt_final:finalPrompt,status:"processing",model_used:MODEL_NAME,
    ai_chose_model:true,plan_used:planName,duration:plan.duration,quality:plan.quality
  })})).data;}catch(err){console.error("[VIDEO] insert:",err.message);return fail(res,503,"VIDEO_RECORD_FAILED","Impossible d'enregistrer cette génération.");}
  const rowId=inserted?.[0]?.id||null;
  let job=null,provider=null,last=null;
  for(const name of order){try{job=await START[name](finalPrompt,plan.duration);provider=name;break;}catch(err){last=err;console.error(`[VIDEO] ${name}:`,err.message);}}
  if(!job){
    if(rowId)await db(`videos?id=eq.${encodeURIComponent(rowId)}&user_id=eq.${encodeURIComponent(user.id)}`,{method:"DELETE"}).catch(()=>{});
    console.error("[VIDEO] providers exhausted:",last?.message||"unknown");
    return fail(res,502,"VIDEO_GENERATION_FAILED","Les fournisseurs vidéo sont temporairement indisponibles. Réessaie plus tard.");
  }
  if(rowId)await patchRow(rowId,user.id,{provider_used:provider,provider_job_id:job.jobId||null,status:job.status,video_url:job.videoUrl||null}).catch(err=>console.error("[VIDEO] row update:",err.message));
  return res.status(200).json({success:true,model:MODEL_NAME,status:job.status,videoUrl:job.videoUrl||null,jobId:job.jobId||null,rowId,provider,plan:planName,role,fullAccess,creditsLeftToday:fullAccess?null:Math.max(0,plan.videos_per_day-used-1),captionAbove:"Voilà ta vidéo générée 🎬\nDis-moi si tu veux une autre version.",captionBelow:`Création IA • ${MODEL_NAME} | AITHER Intelligence`});
}
async function status(user,body,res) {
  const {jobId,rowId,provider}=body;
  if(typeof jobId!=="string"||!SAFE_ID.test(jobId)||typeof rowId!=="string"||!SAFE_ID.test(rowId)||typeof provider!=="string"||!PROVIDERS.has(provider))
    return fail(res,400,"INVALID_STATUS_REQUEST","Suivi invalide.");
  let rows;
  try{rows=(await db(`videos?id=eq.${encodeURIComponent(rowId)}&user_id=eq.${encodeURIComponent(user.id)}&select=id,provider_used,provider_job_id,status,video_url&limit=1`)).data;}
  catch(err){console.error("[VIDEO] status lookup:",err.message);return fail(res,503,"STATUS_LOOKUP_FAILED","Impossible de vérifier cette tâche.");}
  const row=rows?.[0];
  if(!row||row.provider_used!==provider||(row.provider_job_id&&row.provider_job_id!==jobId))
    return fail(res,404,"VIDEO_TASK_NOT_FOUND","Cette tâche vidéo est introuvable.");
  if(row.status==="succeeded"&&row.video_url)return res.status(200).json({success:true,status:"succeeded",videoUrl:row.video_url});
  if(!CHECK[provider])return fail(res,400,"PROVIDER_NOT_POLLABLE","Ce fournisseur ne prend pas en charge le suivi.");
  let result;
  try{result=await CHECK[provider](jobId);}catch(err){console.error(`[VIDEO] poll ${provider}:`,err.message);return fail(res,502,"VIDEO_STATUS_UNAVAILABLE","Le statut de la vidéo est temporairement indisponible.");}
  if(result.status==="succeeded")await patchRow(rowId,user.id,{status:"succeeded",video_url:result.videoUrl||null}).catch(err=>console.error("[VIDEO] status update:",err.message));
  if(result.status==="failed")await patchRow(rowId,user.id,{status:"failed"}).catch(err=>console.error("[VIDEO] failed update:",err.message));
  return res.status(200).json({success:true,status:result.status,videoUrl:result.videoUrl||null,captionAbove:"Voilà ta vidéo générée 🎬\nDis-moi si tu veux une autre version.",captionBelow:`Création IA • ${MODEL_NAME} | AITHER Intelligence`});
}
export default async function handler(req,res) {
  res.setHeader("Cache-Control","no-store");
  if(req.method!=="POST"){res.setHeader("Allow","POST");return fail(res,405,"METHOD_NOT_ALLOWED","POST uniquement.");}
  try{
    const user=await auth(req);
    if(!user)return fail(res,401,"UNAUTHENTICATED","Session invalide. Veuillez vous reconnecter.");
    const body=req.body&&typeof req.body==="object"?req.body:{};
    if(body.action==="start")return await start(user,body,res);
    if(body.action==="status")return await status(user,body,res);
    return fail(res,400,"UNKNOWN_ACTION","Action inconnue.");
  }catch(err){console.error("[VIDEO ERROR]",err.message);return fail(res,500,"INTERNAL_ERROR","Une erreur interne est survenue. Réessaie plus tard.");}
}
