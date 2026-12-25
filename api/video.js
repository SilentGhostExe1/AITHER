/* AITHER — NEXORA OMNI V1.LITE video API
 * v4.0.0 — WaveSpeed Veo 3.1 Lite en premier, Pollinations en dernier
 * Plans en crédits par mois (1 crédit = 1 vidéo)
 * OWNER/ADMIN entitlement uses trusted Supabase app_metadata.role.
 */
"use strict";
export const config = { maxDuration: 60 };

const MODEL_NAME = "NEXORA OMNI V1.LITE";
const PLANS = {
  FREE:    { label: "FREE",        credits_per_month: 0,  duration: 8, quality: "720p" },
  PRO:     { label: "PRO 3$",      credits_per_month: 3,  duration: 8, quality: "720p" },
  ULTRA:   { label: "ULTRA 5$",    credits_per_month: 5,  duration: 8, quality: "720p" },
  PREMIUM: { label: "PREMIUM 10$", credits_per_month: 12, duration: 8, quality: "720p" },
  STUDIO:  { label: "STUDIO 20$",  credits_per_month: 30, duration: 8, quality: "720p" }
};
const URLS = {
  wavespeed: "https://api.wavespeed.ai/api/v3",
  replicate: "https://api.replicate.com/v1",
  magic: "https://api.magichour.ai/v1",
  zai: "https://api.z.ai/api/paas/v4",
  agnes: "https://apihub.agnes-ai.com/v1"
};
const PROVIDERS = new Set(["wavespeed-veo","pollinations-seedance","replicate-minimax","replicate-wan","magichour-t2v","magichour-wan22","magichour-minimaxh3","zai-cogvideox","agnes-t2v"]);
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
/* Crédits utilisés ce mois-ci. Les vidéos en échec ne comptent pas. */
async function countThisMonth(userId) {
  const d = new Date(); d.setUTCDate(1); d.setUTCHours(0,0,0,0);
  const { headers } = await db(`videos?user_id=eq.${encodeURIComponent(userId)}&created_at=gte.${encodeURIComponent(d.toISOString())}&status=neq.failed&select=id`, {
    headers: { Prefer: "count=exact", Range: "0-0" }
  });
  const n = Number(String(headers.get("content-range") || "").split("/")[1]);
  return Number.isFinite(n) ? n : 0;
}
const VIDEO_MODELS = {
  "wavespeed-veo": { label: "Veo 3.1 Lite", maxDuration: 8, strengths: "vidéo avec son natif, dialogues, réalisme, scènes cinématiques" },
  "pollinations-seedance": { label: "Seedance", maxDuration: 10, strengths: "scènes cinématiques, paysages, ambiance, mouvement général" },
  "replicate-minimax": { label: "MiniMax Video", maxDuration: 6, strengths: "mouvement humain, danse, scènes dynamiques" },
  "replicate-wan": { label: "Wan 2.5", maxDuration: 10, strengths: "mouvement complexe, caméra, scènes détaillées" },
  "magichour-t2v": { label: "Magic Hour Legacy", maxDuration: 10, strengths: "ancien endpoint Magic Hour conservé en compatibilité" },
  "magichour-wan22": { label: "Magic Hour WAN 2.2", maxDuration: 15, strengths: "mouvements physiques, action, mouvements de caméra, scènes cinématiques" },
  "magichour-minimaxh3": { label: "Magic Hour MiniMax H3", maxDuration: 30, strengths: "scènes narratives, mouvements humains, références visuelles et audio natif disponible" },
  "zai-cogvideox": { label: "CogVideoX", maxDuration: 5, strengths: "clips courts, scènes simples" },
  "agnes-t2v": { label: "Agnes Video", maxDuration: 8, strengths: "clips courts, rendu polyvalent" }
};
function orderFor(prompt) {
  const p = prompt.toLowerCase();
  const expressive = p.includes("danse") || p.includes("dance") || p.includes("combat") ||
    p.includes("fight") || p.includes("chante") || p.includes("sing") || p.length > 100;
  const preferred = expressive
    ? ["magichour-minimaxh3","magichour-wan22","replicate-wan","replicate-minimax","agnes-t2v"]
    : ["magichour-wan22","magichour-minimaxh3","replicate-wan","agnes-t2v","replicate-minimax"];
  return ["wavespeed-veo", ...preferred, "zai-cogvideox", "pollinations-seedance"];
}
/* WaveSpeed toujours premier, Pollinations toujours dernier, peu importe le choix de Gemini. */
function forcePriority(order) {
  const rank = id => id === "wavespeed-veo" ? 0 : id === "pollinations-seedance" ? 2 : 1;
  return [...order].sort((a, b) => rank(a) - rank(b));
}
function availableVideoModels(duration) {
  const enabled = [];
  if (process.env.WAVESPEED_API_KEY) enabled.push("wavespeed-veo");
  if (process.env.POLLINATIONS_API_KEY) enabled.push("pollinations-seedance");
  if (process.env.REPLICATE_API_TOKEN) enabled.push("replicate-minimax", "replicate-wan");
  if (process.env.MAGICHOUR_API_KEY) enabled.push("magichour-wan22", "magichour-minimaxh3");
  if (process.env.ZAI_API_KEY && process.env.ZAI_VIDEO_MODEL) enabled.push("zai-cogvideox");
  if (process.env.AGNES_API_KEY) enabled.push("agnes-t2v");
  return enabled.filter(id => VIDEO_MODELS[id].maxDuration >= duration);
}

const PROVIDER_COOLDOWN_MS = {
  402: 6 * 60 * 60 * 1000,
  401: 6 * 60 * 60 * 1000,
  403: 6 * 60 * 60 * 1000,
  404: 6 * 60 * 60 * 1000,
  429: 90 * 1000,
  503: 60 * 1000,
  502: 60 * 1000,
  504: 60 * 1000,
  408: 30 * 1000
};
function providerFailureStatus(error) {
  const match = String(error?.message || error || "").match(/\b(400|401|402|403|404|408|429|500|502|503|504)\b/);
  return match ? Number(match[1]) : null;
}
function providerCooldownMs(error) {
  const status = providerFailureStatus(error);
  if (status && PROVIDER_COOLDOWN_MS[status]) return PROVIDER_COOLDOWN_MS[status];
  if (/timeout|timed out|aborted|fetch failed|ECONNRESET|ETIMEDOUT/i.test(String(error?.message || error || ""))) return 30 * 1000;
  return 0;
}
async function healthyVideoModels(duration) {
  const configured = availableVideoModels(duration);
  if (!configured.length) return [];
  try {
    const filter = configured.join(",");
    const rows = (await db(`video_provider_health?provider=in.(${filter})&select=provider,disabled_until`)).data || [];
    const now = Date.now();
    const paused = new Map(rows.filter(row => row.disabled_until && Date.parse(row.disabled_until) > now)
      .map(row => [row.provider, Date.parse(row.disabled_until)]));
    const healthy = configured.filter(id => !paused.has(id));
    if (paused.size) {
      console.warn("[VIDEO ROUTER] Providers temporarily paused:",
        [...paused.entries()].map(([id, until]) => `${id} until ${new Date(until).toISOString()}`).join(", "));
    }
    return healthy;
  } catch (error) {
    console.warn("[VIDEO ROUTER] provider health lookup unavailable; using configured providers:", error.message);
    return configured;
  }
}
async function recordProviderFailure(provider, error) {
  const cooldown = providerCooldownMs(error);
  if (!cooldown) return;
  const status = providerFailureStatus(error);
  const now = new Date();
  const row = {
    provider,
    disabled_until: new Date(now.getTime() + cooldown).toISOString(),
    last_status: status,
    last_error: String(error?.message || error || "provider error").slice(0, 240),
    updated_at: now.toISOString()
  };
  try {
    await db("video_provider_health?on_conflict=provider", {
      method: "POST",
      headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify(row)
    });
    console.warn(`[VIDEO ROUTER] ${provider} paused for ${Math.round(cooldown / 1000)}s after ${status || "network"} failure.`);
  } catch (writeError) {
    console.error("[VIDEO ROUTER] could not persist provider cooldown:", writeError.message);
  }
}
async function clearProviderFailure(provider) {
  try {
    await db(`video_provider_health?provider=eq.${encodeURIComponent(provider)}`, {
      method: "PATCH",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify({ disabled_until: null, last_status: null, last_error: null, updated_at: new Date().toISOString() })
    });
  } catch (error) {
    console.warn("[VIDEO ROUTER] could not clear provider cooldown:", error.message);
  }
}
function requestedDuration(prompt, maxDuration) {
  const match = String(prompt).match(/\b(\d{1,2})\s*(?:s|sec|secs|secondes?|seconds?)\b/i);
  const requested = match ? Number(match[1]) : maxDuration;
  return Math.max(3, Math.min(Number.isFinite(requested) ? requested : maxDuration, maxDuration));
}
function magicDuration(model, seconds) {
  const n = Math.max(3, Math.floor(Number(seconds) || 5));
  if (model === "minimax-h3") return Math.min(n, 30);
  const allowed = [3,4,5,6,7,8,9,10,15];
  return allowed.reduce((best, value) => Math.abs(value - n) < Math.abs(best - n) ? value : best, allowed[0]);
}

async function chooseVideoModel(prompt, duration, healthyCandidates = null) {
  const configured = availableVideoModels(duration);
  if (!configured.length) throw new Error("Aucun moteur vidéo configuré ne prend en charge cette durée.");
  const candidates = healthyCandidates || await healthyVideoModels(duration);
  const available = candidates.filter(id => configured.includes(id));
  if (!available.length) throw new Error("Tous les fournisseurs vidéo configurés sont temporairement en pause après des erreurs récentes. Réessaie dans quelques minutes.");
  const fallback = orderFor(prompt).filter(id => available.includes(id));
  const keys = [process.env.GEMINI_API_KEY, process.env.GEMINI_API_KEY_2]
    .map(value => String(value || "").trim()).filter(Boolean);
  if (!keys.length) {
    console.warn("[VIDEO ROUTER] Aucune clé Gemini configurée; utilisation du routage de secours.");
    return { order: forcePriority(fallback), selected: forcePriority(fallback)[0], reason: "routage de secours (Gemini non configuré)" };
  }
  const choices = available.map(id => ({
    id, model: VIDEO_MODELS[id].label, strengths: VIDEO_MODELS[id].strengths,
    maxDuration: VIDEO_MODELS[id].maxDuration
  }));
  const instruction = `Tu es le routeur de moteurs vidéo d'AITHER. Choisis le meilleur moteur parmi cette liste pour répondre à la demande. Tu ne peux choisir qu'un id présent dans la liste. Priorise la fidélité au prompt, le type de mouvement, le style et la durée. Retourne uniquement un JSON compact: {"provider":"id","reason":"raison courte"}.\nDurée demandée: ${duration} secondes.\nMoteurs disponibles: ${JSON.stringify(choices)}\nDemande utilisateur: ${String(prompt).slice(0,1800)}`;
  for (let index = 0; index < keys.length; index++) {
    try {
      const r = await fetchTimed(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent?key=${encodeURIComponent(keys[index])}`,
        { method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: instruction }] }],
            generationConfig: { temperature: 0.1, responseMimeType: "application/json" } }) },
        8500
      );
      const d = await readJson(r);
      if (!r.ok) {
        const providerMessage = d?.error?.message || d?.message || `HTTP ${r.status}`;
        console.warn(`[VIDEO ROUTER] Gemini key ${index + 1} rejected (${r.status}); ${index + 1 < keys.length ? "trying next key" : "using fallback"}.`);
        console.warn("[VIDEO ROUTER] Gemini response:", String(providerMessage).slice(0, 180));
        continue;
      }
      const raw = d?.candidates?.[0]?.content?.parts?.map(p => p.text || "").join(" ") || "";
      if (!raw.trim()) continue;
      const cleaned = raw.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/i, "").trim();
      const parsed = JSON.parse(cleaned);
      const selected = available.includes(parsed.provider) ? parsed.provider : fallback[0];
      const order = forcePriority([selected, ...fallback.filter(id => id !== selected)]);
      return { order, selected: order[0],
        reason: String(parsed.reason || "choix IA").slice(0, 120) };
    } catch (err) {
      console.warn(`[VIDEO ROUTER] Gemini key ${index + 1} failed:`, String(err?.message || err).slice(0, 180));
    }
  }
  console.warn("[VIDEO ROUTER] Les deux tentatives Gemini ont échoué; routage de secours activé.");
  return { order: forcePriority(fallback), selected: forcePriority(fallback)[0], reason: "routage de secours (Gemini indisponible)" };
}

function providerErr(name, r, d) {
  return new Error(`${name} ${r.status}: ${String(d?.error?.message || d?.message || d?.msg || d?.detail || r.statusText || "provider error").slice(0,160)}`);
}
/* WaveSpeed Veo 3.1 Lite : durées acceptées 4, 6 ou 8 secondes. */
async function startWaveSpeed(prompt, duration) {
  const key = process.env.WAVESPEED_API_KEY;
  if (!key) throw new Error("WAVESPEED_API_KEY manquant");
  const seconds = duration <= 4 ? 4 : duration <= 6 ? 6 : 8;
  const r = await fetchTimed(`${URLS.wavespeed}/google/veo3.1-lite/text-to-video`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ prompt, aspect_ratio: "9:16", duration: seconds, resolution: "720p" })
  }, 18000);
  const d = await readJson(r);
  const id = d?.data?.id || d?.id;
  if (!r.ok || !id) throw providerErr("WaveSpeed", r, d);
  return { status: "processing", jobId: String(id) };
}
async function checkWaveSpeed(id) {
  const key = process.env.WAVESPEED_API_KEY;
  if (!key) throw new Error("WAVESPEED_API_KEY manquant");
  const r = await fetchTimed(`${URLS.wavespeed}/predictions/${encodeURIComponent(id)}/result`, {
    headers: { Authorization: `Bearer ${key}` }
  }, 12000);
  const d = await readJson(r);
  if (!r.ok || !d) throw providerErr("WaveSpeed status", r, d);
  const x = d.data || d;
  const status = String(x.status || "").toLowerCase();
  if (status === "completed") {
    const url = Array.isArray(x.outputs) ? x.outputs[0] : null;
    return url ? { status: "succeeded", videoUrl: url } : { status: "failed" };
  }
  if (["failed", "cancelled", "canceled", "timeout", "deleted"].includes(status)) return { status: "failed" };
  return { status: "processing" };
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
function encodeStoragePath(path) {
  return String(path).split("/").map(encodeURIComponent).join("/");
}
async function uploadGeneratedVideo(userId, idempotencyKey, response) {
  const bytes = new Uint8Array(await response.arrayBuffer());
  const maxBytes = 50 * 1024 * 1024;
  if (!bytes.length || bytes.byteLength > maxBytes) {
    throw new Error(`Pollinations: taille vidéo invalide (${bytes.byteLength} octets; maximum 50 Mo)`);
  }
  const c = cfg();
  const path = `${userId}/${idempotencyKey}.mp4`;
  const r = await fetchTimed(`${c.url}/storage/v1/object/aither-videos/${encodeStoragePath(path)}`, {
    method: "POST",
    headers: { apikey: c.service, Authorization: `Bearer ${c.service}`, "Content-Type": "video/mp4",
      "x-upsert": "true", "cache-control": "3600" },
    body: bytes
  }, 15000);
  const d = await readJson(r);
  if (!r.ok) throw new Error(`Supabase Storage ${r.status}: ${String(d?.message || d?.error || "upload vidéo impossible").slice(0, 160)}`);
  return path;
}
async function createSignedVideoUrl(path) {
  const c = cfg();
  const r = await fetchTimed(`${c.url}/storage/v1/object/sign/aither-videos/${encodeStoragePath(path)}`, {
    method: "POST", headers: { apikey: c.service, Authorization: `Bearer ${c.service}`, "Content-Type": "application/json" },
    body: JSON.stringify({ expiresIn: 604800 })
  }, 10000);
  const d = await readJson(r);
  if (!r.ok) throw new Error(`Supabase Storage signed URL ${r.status}: ${String(d?.message || d?.error || "URL vidéo indisponible").slice(0, 140)}`);
  const signed = d?.signedURL || d?.signedUrl;
  if (!signed) throw new Error("Supabase Storage: URL signée absente");
  if (/^https?:\/\//i.test(signed)) return signed;
  if (signed.startsWith("/storage/v1/")) return `${c.url}${signed}`;
  return `${c.url}/storage/v1${signed.startsWith("/") ? "" : "/"}${signed}`;
}
async function startPollinations(prompt, duration, context = {}) {
  const key = process.env.POLLINATIONS_API_KEY;
  if (!key) throw new Error("POLLINATIONS_API_KEY manquant");
  const url = `https://gen.pollinations.ai/video/${encodeURIComponent(prompt)}?model=bytedance%2Fseedance-2.5-flash&duration=${duration}&aspectRatio=9%3A16`;
  const r = await fetchTimed(url, { headers: { Authorization: `Bearer ${key}`, Accept: "video/mp4" } }, 38000);
  const type = String(r.headers.get("content-type") || "").toLowerCase();
  if (!r.ok || (!type.startsWith("video/") && !type.includes("application/octet-stream"))) {
    const detail = (await r.text().catch(() => "")).slice(0, 180);
    throw new Error(`Pollinations ${r.status}: ${detail || type || "réponse vidéo invalide"}`);
  }
  const storagePath = await uploadGeneratedVideo(context.userId, context.idempotencyKey, r);
  const videoUrl = await createSignedVideoUrl(storagePath);
  return { status: "succeeded", videoUrl, storagePath };
}
async function startMagic(prompt, duration, model = "wan-2.2") {
  const key = process.env.MAGICHOUR_API_KEY;
  if (!key) throw new Error("MAGICHOUR_API_KEY manquant");
  const seconds = magicDuration(model, duration);
  const r = await fetchTimed(`${URLS.magic}/text-to-video`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      name: `AITHER-${model}-${Date.now()}`,
      model,
      style: { prompt },
      end_seconds: seconds,
      resolution: "480p",
      aspect_ratio: "9:16",
      audio: false
    })
  }, 18000);
  const d = await readJson(r);
  const id = d?.id || d?.data?.id || d?.video_project?.id;
  if (!r.ok || !id) throw providerErr(`Magic Hour ${model}`, r, d);
  return { status: "processing", jobId: String(id) };
}
async function startZai(prompt) {
  const key=process.env.ZAI_API_KEY;
  const model=process.env.ZAI_VIDEO_MODEL;
  if(!key || !model) throw new Error("ZAI_API_KEY ou ZAI_VIDEO_MODEL manquant");
  const r=await fetchTimed(`${URLS.zai}/videos/generations`,{method:"POST",headers:{Authorization:`Bearer ${key}`,"Content-Type":"application/json"},body:JSON.stringify({model,prompt,size:"1280x720",fps:30})},18000);
  const d=await readJson(r), id=d?.id||d?.task_id||d?.data?.id||d?.data?.task_id;
  if(!r.ok||!id) throw providerErr("Z.ai",r,d);
  return {status:"processing",jobId:String(id)};
}
async function startAgnes(prompt,duration) {
  const key=process.env.AGNES_API_KEY;
  if(!key) throw new Error("AGNES_API_KEY manquant");
  const r=await fetchTimed(`${URLS.agnes}/videos`,{method:"POST",headers:{Authorization:`Bearer ${key}`,"Content-Type":"application/json"},body:JSON.stringify({model:process.env.AGNES_VIDEO_MODEL||"agnes-video-2.5-flash",prompt,seconds:Math.min(Number(duration)||5,8),mode:"text",size:"720P",aspect_ratio:"9:16"})},18000);
  const d=await readJson(r), id=d?.video_id||d?.job_id||d?.id||d?.data?.video_id||d?.data?.id;
  if(!r.ok||!id) throw providerErr("Agnes",r,d);
  return {status:"processing",jobId:String(id)};
}
const START = {
  "wavespeed-veo":startWaveSpeed,
  "pollinations-seedance":startPollinations,
  "replicate-minimax":p=>startReplicate("minimax/video-01",{prompt:p,prompt_optimizer:true}),
  "replicate-wan":(p,d)=>startReplicate("wan-video/wan-2.5-t2v",{prompt:p,duration:d,aspect_ratio:"9:16"}),
  "magichour-t2v":(p,d)=>startMagic(p,d,"wan-2.2"),
  "magichour-wan22":(p,d)=>startMagic(p,d,"wan-2.2"),
  "magichour-minimaxh3":(p,d)=>startMagic(p,d,"minimax-h3"),
  "zai-cogvideox":startZai,
  "agnes-t2v":startAgnes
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
async function checkMagic(id) {
  const key = process.env.MAGICHOUR_API_KEY;
  if (!key) throw new Error("MAGICHOUR_API_KEY manquant");
  const r = await fetchTimed(`${URLS.magic}/video-projects/${encodeURIComponent(id)}`, { headers: { Authorization: `Bearer ${key}`, Accept: "application/json" } }, 12000);
  const d = await readJson(r);
  if (!r.ok || !d) throw providerErr("Magic Hour status", r, d);
  const x = d.data || d.video_project || d;
  const status = String(x.status || x.state || "").toLowerCase();
  const videoUrl = x.downloads?.[0]?.url || x.download?.url || x.video_url || x.download_url || x.url || x.output?.url || x.result?.url || null;
  if (["complete", "completed", "succeeded", "done", "success"].includes(status)) {
    if (!videoUrl) { console.warn("[VIDEO] Magic Hour completed but URL not present; response keys:", Object.keys(x || {})); return { status: "processing" }; }
    return { status: "succeeded", videoUrl };
  }
  if (["failed", "error", "cancelled", "canceled"].includes(status)) { console.error("[VIDEO] Magic Hour task failed:", x.error || status); return { status: "failed" }; }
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
  "wavespeed-veo":checkWaveSpeed,
  "replicate-minimax":checkReplicate,"replicate-wan":checkReplicate,
  "magichour-t2v":checkMagic,"magichour-wan22":checkMagic,"magichour-minimaxh3":checkMagic,
  "zai-cogvideox":checkZai,"agnes-t2v":checkAgnes
};
async function patchRow(id,uid,patch) {
  return db(`videos?id=eq.${encodeURIComponent(id)}&user_id=eq.${encodeURIComponent(uid)}`,{method:"PATCH",headers:{Prefer:"return=minimal"},body:JSON.stringify(patch)});
}
async function start(user,body,res) {
  const prompt=typeof body.prompt==="string"?body.prompt.trim():"";
  if(prompt.length<3||prompt.length>800)return fail(res,400,"INVALID_PROMPT","Décris la vidéo en 3 à 800 caractères.");
  const e=await entitlement(user),{plan,planName,role,fullAccess}=e;
  if(!fullAccess&&plan.credits_per_month===0)return fail(res,403,"FEATURE_REQUIRES_PLAN","La génération vidéo nécessite un abonnement PRO ou supérieur.",{requiredPlan:"PRO",plan:planName});
  let used=0;
  if(!fullAccess){
    try{used=await countThisMonth(user.id);}catch(err){console.error("[VIDEO] quota lookup:",err.message);return fail(res,503,"QUOTA_CHECK_UNAVAILABLE","Impossible de vérifier ton quota. Réessaie plus tard.");}
    if(used>=plan.credits_per_month)return fail(res,402,"LIMITE_ATTEINTE",`Tu es en ${plan.label}, tu as utilisé tes ${plan.credits_per_month} crédits vidéo ce mois-ci.`,{plan:planName,creditsLeft:0});
  }
  const maxDuration = 8;
  const requestedSeconds = requestedDuration(prompt, maxDuration);
  const availableForDuration = await healthyVideoModels(3);
  if (!availableForDuration.length) return fail(res,503,"NO_VIDEO_PROVIDER_AVAILABLE","Aucun fournisseur vidéo n'est actuellement disponible. Réessaie plus tard.");
  const configuredMax = Math.max(...availableForDuration.map(id => VIDEO_MODELS[id].maxDuration));
  const duration = Math.min(requestedSeconds, configuredMax, 8);
  const durationAdjusted = duration !== requestedSeconds;
  const idempotencyKey = typeof body.idempotencyKey === "string" && /^[0-9a-zA-Z_-]{8,128}$/.test(body.idempotencyKey) ? body.idempotencyKey : null;
  if(!idempotencyKey)return fail(res,400,"IDEMPOTENCY_KEY_REQUIRED","Identifiant de génération manquant. Réessaie depuis le chat.");
  const finalPrompt=prompt.replace(/\bfoot\b/gi,"soccer").replace(/\bfootball\b/gi,"soccer");
  let route;
  try{route=await chooseVideoModel(prompt,duration,availableForDuration);}catch(err){return fail(res,503,"VIDEO_ROUTER_UNAVAILABLE",err.message||"Aucun moteur vidéo disponible.");}
  const order=forcePriority(route.order);
  console.log(`[VIDEO] role=${role||"USER"} plan=${planName} duration=${duration}s aiModel=${route.selected} reason=${route.reason}; order=${order.join(" -> ")}`);
  let inserted;
  try{
    inserted=(await db("videos?on_conflict=user_id,idempotency_key",{method:"POST",headers:{Prefer:"resolution=ignore-duplicates,return=representation"},body:JSON.stringify({
      user_id:user.id,idempotency_key:idempotencyKey,prompt,prompt_final:finalPrompt,status:"starting",model_used:VIDEO_MODELS[order[0]].label,
      ai_chose_model:true,plan_used:planName,duration,quality:plan.quality
    })})).data;
  }catch(err){console.error("[VIDEO] insert:",err.message);return fail(res,503,"VIDEO_RECORD_FAILED","Impossible d'enregistrer cette génération. Vérifie que la migration SQL est installée.");}
  let rowId=inserted?.[0]?.id||null;
  if(!rowId){
    try{
      const existing=(await db(`videos?user_id=eq.${encodeURIComponent(user.id)}&idempotency_key=eq.${encodeURIComponent(idempotencyKey)}&select=id,status,provider_used,provider_job_id,video_url,storage_path,duration,model_used&limit=1`)).data?.[0];
      if(existing?.status==="succeeded"&&(existing.storage_path||existing.video_url)){
        const videoUrl=existing.storage_path?await createSignedVideoUrl(existing.storage_path):existing.video_url;
        return res.status(200).json({success:true,model:MODEL_NAME,selectedVideoModel:MODEL_NAME,status:"succeeded",videoUrl,rowId:existing.id,provider:existing.provider_used,plan:planName,duplicate:true,captionAbove:"Voilà ta vidéo générée 🎬\nDis-moi si tu veux une autre version.",captionBelow:`Création IA • ${MODEL_NAME} | AITHER Intelligence`});
      }
      if(existing?.provider_job_id&&existing?.provider_used)return res.status(200).json({success:true,model:MODEL_NAME,selectedVideoModel:MODEL_NAME,status:"processing",jobId:existing.provider_job_id,rowId:existing.id,provider:existing.provider_used,plan:planName,duplicate:true,captionAbove:"Voilà ta vidéo générée 🎬\nDis-moi si tu veux une autre version.",captionBelow:`Création IA • ${MODEL_NAME} | AITHER Intelligence`});
      return fail(res,409,"VIDEO_REQUEST_IN_PROGRESS","Cette génération est déjà en cours. Patiente quelques instants.",{rowId:existing?.id||null});
    }catch(err){return fail(res,503,"VIDEO_IDEMPOTENCY_CHECK_FAILED","Impossible de vérifier cette demande vidéo.");}
  }
  let job=null,provider=null,last=null;
  const providerContext = { userId: user.id, idempotencyKey };
  for(const name of order){
    try{
      job=await START[name](finalPrompt,duration,providerContext);
      provider=name;
      await clearProviderFailure(name);
      break;
    }catch(err){
      last=err;
      console.error(`[VIDEO] ${name}:`,err.message);
      await recordProviderFailure(name,err);
    }
  }
  if(!job){
    if(rowId)await patchRow(rowId,user.id,{status:"failed"}).catch(()=>{});
    console.error("[VIDEO] providers exhausted:",last?.message||"unknown");
    return fail(res,502,"VIDEO_GENERATION_FAILED","Les fournisseurs vidéo sont temporairement indisponibles. Réessaie plus tard.");
  }
  if(rowId)await patchRow(rowId,user.id,{provider_used:provider,provider_job_id:job.jobId||null,status:job.status,video_url:job.videoUrl||null,storage_path:job.storagePath||null,model_used:VIDEO_MODELS[provider].label}).catch(err=>console.error("[VIDEO] row update:",err.message));
  return res.status(200).json({success:true,model:MODEL_NAME,selectedVideoModel:MODEL_NAME,routerReason:route.reason,status:job.status,videoUrl:job.videoUrl||null,jobId:job.jobId||null,rowId,provider,duration,requestedDuration:requestedSeconds,durationAdjusted,plan:planName,role,fullAccess,creditsLeft:fullAccess?null:Math.max(0,plan.credits_per_month-used-1),captionAbove:"Voilà ta vidéo générée 🎬\nDis-moi si tu veux une autre version.",captionBelow:`Création IA • ${MODEL_NAME} | AITHER Intelligence`});
}
async function status(user,body,res) {
  const {jobId,rowId,provider}=body;
  if(typeof jobId!=="string"||!SAFE_ID.test(jobId)||typeof rowId!=="string"||!SAFE_ID.test(rowId)||typeof provider!=="string"||!PROVIDERS.has(provider))
    return fail(res,400,"INVALID_STATUS_REQUEST","Suivi invalide.");
  let rows;
  try{rows=(await db(`videos?id=eq.${encodeURIComponent(rowId)}&user_id=eq.${encodeURIComponent(user.id)}&select=id,provider_used,provider_job_id,status,video_url,storage_path,model_used&limit=1`)).data;}
  catch(err){console.error("[VIDEO] status lookup:",err.message);return fail(res,503,"STATUS_LOOKUP_FAILED","Impossible de vérifier cette tâche.");}
  const row=rows?.[0];
  if(!row||row.provider_used!==provider||(row.provider_job_id&&row.provider_job_id!==jobId))
    return fail(res,404,"VIDEO_TASK_NOT_FOUND","Cette tâche vidéo est introuvable.");
  if(row.status==="succeeded"&&(row.storage_path||row.video_url)){
    const videoUrl=row.storage_path?await createSignedVideoUrl(row.storage_path):row.video_url;
    return res.status(200).json({success:true,model:MODEL_NAME,selectedVideoModel:MODEL_NAME,status:"succeeded",videoUrl,captionAbove:"Voilà ta vidéo générée 🎬\nDis-moi si tu veux une autre version.",captionBelow:`Création IA • ${MODEL_NAME} | AITHER Intelligence`});
  }
  if(!CHECK[provider])return fail(res,400,"PROVIDER_NOT_POLLABLE","Ce fournisseur ne prend pas en charge le suivi.");
  let result;
  try{result=await CHECK[provider](jobId);}catch(err){console.error(`[VIDEO] poll ${provider}:`,err.message);return fail(res,502,"VIDEO_STATUS_UNAVAILABLE","Le statut de la vidéo est temporairement indisponible.");}
  if(result.status==="succeeded")await patchRow(rowId,user.id,{status:"succeeded",video_url:result.videoUrl||null}).catch(err=>console.error("[VIDEO] status update:",err.message));
  if(result.status==="failed")await patchRow(rowId,user.id,{status:"failed"}).catch(err=>console.error("[VIDEO] failed update:",err.message));
  return res.status(200).json({success:true,model:MODEL_NAME,selectedVideoModel:MODEL_NAME,status:result.status,videoUrl:result.videoUrl||null,captionAbove:"Voilà ta vidéo générée 🎬\nDis-moi si tu veux une autre version.",captionBelow:`Création IA • ${MODEL_NAME} | AITHER Intelligence`});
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