/* =====================================================
   api/video.js — NEXORA OMNI V1.LITE
   Génération de vidéos

   - Connexion obligatoire (jeton Supabase), plan lu côté serveur
   - Plans PRO / ULTRA uniquement
   - Quotas quotidiens (table "videos")
   - Génération en deux temps : "start" lance, "status" suit l'avancement
     (une vidéo prend souvent plus de 60 secondes)
   - Pas de dépendance npm : appels REST comme api/chat.js
   - FALLBACK : Tes modèles d'abord, puis Magic Hour -> Z.ai -> Agnes AI
===================================================== */

"use strict";

export const config = { maxDuration: 60 };

const MODEL_NAME = "NEXORA OMNI V1.LITE";

/* Emails toujours ULTRA (comme dans api/chat.js) */
const ULTRA_EMAILS = new Set([
    "hello.aithergroup@gmail.com",
    "odsonbidonne@gmail.com",
    "freeflix.api.support@gmail.com"
]);

/* =====================================================
   1. LES PLANS (même nomenclature que ton webhook PayPal)
===================================================== */
const PLANS = {
    FREE:  { label: "FREE",     videos_per_day: 0,   duration: 5,  quality: "720p" },
    PRO:   { label: "PRO 3$",   videos_per_day: 10,  duration: 8,  quality: "1080p" },
    ULTRA: { label: "ULTRA 5$", videos_per_day: 100, duration: 15, quality: "1080p" }
};

/* =====================================================
   2. MODÈLES DE VIDÉO
   Tes modèles d'origine + 3 FALLBACKS
===================================================== */
const REPLICATE_MINIMAX = "minimax/video-01";
const REPLICATE_WAN = "wan-video/wan-2.5-t2v";

const REPLICATE_API = "https://api.replicate.com/v1";
const MAGICHOUR_API = "https://api.magichour.ai/v1";
const ZAI_API = "https://api.z.ai/api/paas/v4";
const AGNES_API = "https://apihub.agnes-ai.com/v1";

const VIDEO_MODELS = {
    // ===== TES MODÈLES D'ORIGINE - INCHANGÉS =====
    "pollinations-seedance": {
        cost: "GRATUIT",
        mode: "sync",
        async start(prompt, duration) {
            const seed = Math.floor(Math.random() * 1000000);
            const url =
                `https://gen.pollinations.ai/image/${encodeURIComponent(prompt)}` +
                `?model=seedance&duration=${duration}&seed=${seed}`;
            const response = await fetch(url, {
                signal: AbortSignal.timeout(40000)
            });
            const type = String(response.headers.get("content-type") || "").toLowerCase();
            try { await response.body?.cancel(); } catch {}
            if (!response.ok || type.startsWith("image/") || type.startsWith("text/")) {
                throw new Error("Pollinations a échoué");
            }
            return { status: "succeeded", videoUrl: url };
        }
    },

    "replicate-minimax": {
        cost: "PAYANT",
        mode: "async",
        start: (prompt) => startReplicate(REPLICATE_MINIMAX, {
            prompt,
            prompt_optimizer: true
        })
    },

    "replicate-wan": {
        cost: "PAYANT",
        mode: "async",
        start: (prompt, duration) => startReplicate(REPLICATE_WAN, {
            prompt,
            duration,
            aspect_ratio: "9:16"
        })
    },

    // ===== FALLBACK 1 : MAGIC HOUR =====
    "magichour-t2v": {
        cost: "FALLBACK 1",
        mode: "async",
        start: async (prompt, duration) => {
            const key = process.env.MAGICHOUR_API_KEY;
            if (!key) throw new Error("MAGICHOUR_API_KEY manquant");
            const response = await fetch(`${MAGICHOUR_API}/text-to-video/create`, {
                method: "POST",
                headers: {
                    "Authorization": `Bearer ${key}`,
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    name: `nexora-${Date.now()}`,
                    prompt,
                    seconds: Math.min(duration || 5, 10),
                    orientation: "portrait"
                }),
                signal: AbortSignal.timeout(20000)
            });
            const data = await response.json().catch(() => null);
            const id = data?.id || data?.data?.id;
            if (!response.ok || !id) throw new Error(`Magic Hour : ${response.status} ${String(data?.message || "").slice(0,120)}`);
            return { status: "processing", jobId: String(id) };
        }
    },

    // ===== FALLBACK 2 : Z.AI (Zhipu CogVideoX-Flash) =====
    "zai-cogvideox": {
        cost: "FALLBACK 2 - GRATUIT",
        mode: "async",
        start: async (prompt, duration) => {
            const key = process.env.ZAI_API_KEY;
            if (!key) throw new Error("ZAI_API_KEY manquant");
            const response = await fetch(`${ZAI_API}/videos/generations`, {
                method: "POST",
                headers: {
                    "Authorization": `Bearer ${key}`,
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    model: "cogvideox-flash",
                    prompt,
                    size: "720x1280",
                    fps: 30
                }),
                signal: AbortSignal.timeout(20000)
            });
            const data = await response.json().catch(() => null);
            const id = data?.id || data?.data?.id;
            if (!response.ok || !id) throw new Error(`Z.ai : ${response.status} ${String(data?.error?.message || data?.msg || "").slice(0,120)}`);
            return { status: "processing", jobId: String(id) };
        }
    },

    // ===== FALLBACK 3 : AGNES AI - VERSION OFFICIELLE DOC =====
    "agnes-t2v": {
        cost: "FALLBACK 3",
        mode: "async",
        start: async (prompt, duration) => {
            const key = process.env.AGNES_API_KEY;
            if (!key) throw new Error("AGNES_API_KEY manquant");
            const response = await fetch(`${AGNES_API}/videos`, {
                method: "POST",
                headers: {
                    "Authorization": `Bearer ${key}`,
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    model: "agnes-video-2.5-flash",
                    prompt,
                    seconds: String(Math.min(duration || 5, 8)),
                    mode: "text",
                    size: "720P",
                    aspect_ratio: "9:16"
                }),
                signal: AbortSignal.timeout(20000)
            });
            const data = await response.json().catch(() => null);
            const id = data?.id || data?.data?.id || data?.job_id || data?.video_id;
            if (!response.ok || !id) throw new Error(`Agnes : ${response.status} ${JSON.stringify(data).slice(0,200)}`);
            return { status: "processing", jobId: String(id) };
        }
    }
};

async function startReplicate(slug, input) {
    const token = process.env.REPLICATE_API_TOKEN;
    if (!token) throw new Error("REPLICATE_API_TOKEN manquant");
    const response = await fetch(`${REPLICATE_API}/models/${slug}/predictions`, {
        method: "POST",
        headers: {
            "Authorization": `Bearer ${token}`,
            "Content-Type": "application/json"
        },
        body: JSON.stringify({ input }),
        signal: AbortSignal.timeout(20000)
    });
    const data = await response.json().catch(() => null);
    if (!response.ok || !data?.id) {
        throw new Error(
            `Replicate ${slug} : ${response.status} ${String(data?.detail || data?.title || "").slice(0, 120)}`
        );
    }
    return { status: "processing", jobId: data.id };
}

async function checkReplicate(jobId) {
    const token = process.env.REPLICATE_API_TOKEN;
    if (!token) throw new Error("REPLICATE_API_TOKEN manquant");
    const response = await fetch(
        `${REPLICATE_API}/predictions/${encodeURIComponent(jobId)}`,
        {
            headers: { "Authorization": `Bearer ${token}` },
            signal: AbortSignal.timeout(15000)
        }
    );
    const data = await response.json().catch(() => null);
    if (!response.ok || !data) {
        throw new Error(`Replicate statut : ${response.status}`);
    }
    if (data.status === "succeeded") {
        const output = Array.isArray(data.output) ? data.output[0] : data.output;
        if (typeof output !== "string" || !output) {
            return { status: "failed" };
        }
        return { status: "succeeded", videoUrl: output };
    }
    if (data.status === "failed" || data.status === "canceled") {
        return { status: "failed" };
    }
    return { status: "processing" };
}

// ===== CHECKERS POUR LES 3 FALLBACKS =====
async function checkMagicHour(jobId) {
    const key = process.env.MAGICHOUR_API_KEY;
    const response = await fetch(`${MAGICHOUR_API}/text-to-video/${encodeURIComponent(jobId)}`, {
        headers: { "Authorization": `Bearer ${key}` },
        signal: AbortSignal.timeout(15000)
    });
    const data = await response.json().catch(() => null);
    const status = String(data?.status || data?.data?.status || "").toLowerCase();
    const url = data?.video_url || data?.data?.video_url || data?.downloads?.[0]?.url || data?.url;
    if (["complete","completed","succeeded","done"].includes(status)) {
        return url ? { status: "succeeded", videoUrl: url } : { status: "failed" };
    }
    if (["failed","error","cancelled"].includes(status)) return { status: "failed" };
    return { status: "processing" };
}

async function checkZai(jobId) {
    const key = process.env.ZAI_API_KEY;
    const response = await fetch(`${ZAI_API}/videos/${encodeURIComponent(jobId)}`, {
        headers: { "Authorization": `Bearer ${key}` },
        signal: AbortSignal.timeout(15000)
    });
    const data = await response.json().catch(() => null);
    const task = data?.data || data || {};
    const status = String(task.task_status || task.status || "").toLowerCase();
    const url = task.video_result?.[0]?.url || task.video_url;
    if (status === "success" || status === "succeeded") {
        return url ? { status: "succeeded", videoUrl: url } : { status: "failed" };
    }
    if (status === "fail" || status === "failed") return { status: "failed" };
    return { status: "processing" };
}

async function checkAgnes(jobId) {
    const key = process.env.AGNES_API_KEY;
    const response = await fetch(`${AGNES_API}/videos/${encodeURIComponent(jobId)}`, {
        headers: { "Authorization": `Bearer ${key}` },
        signal: AbortSignal.timeout(15000)
    });
    const data = await response.json().catch(() => null);
    const d = data?.data || data || {};
    const status = String(d.status || d.task_status || "").toLowerCase();
    const url = d.video_url || d.url || d.video_result?.[0]?.url || d.data?.video_url;
    if (["succeeded","completed","done","success"].includes(status)) {
        return url ? { status: "succeeded", videoUrl: url } : { status: "failed" };
    }
    if (["failed","error","fail"].includes(status)) return { status: "failed" };
    return { status: "processing" };
}

const VIDEO_CHECKERS = {
    "replicate-": checkReplicate,
    "magichour-": checkMagicHour,
    "zai-": checkZai,
    "agnes-": checkAgnes
};

/* =====================================================
   3. L'IA CHOISIT LE MODÈLE + FALLBACKS
===================================================== */
function aiChooseModel(prompt) {
    const fallbacks = ["magichour-t2v", "zai-cogvideox", "agnes-t2v"];
    const p = prompt.toLowerCase();
    if (
        p.includes("danse") || p.includes("dance") ||
        p.includes("combat") || p.includes("fight") ||
        p.includes("chante") || p.includes("sing") ||
        p.length > 100
    ) {
        return ["replicate-wan", "replicate-minimax", "pollinations-seedance", ...fallbacks];
    }
    return ["pollinations-seedance", "replicate-minimax", "replicate-wan", ...fallbacks];
}

/* =====================================================
   4. SUPABASE (REST) - INCHANGÉ
===================================================== */
function supabaseConfig() {
    const url = process.env.SUPABASE_URL;
    const anonKey = process.env.SUPABASE_ANON_KEY;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !anonKey || !serviceKey) {
        throw new Error("Configuration Supabase manquante");
    }
    return { url: url.replace(/\/+$/, ""), anonKey, serviceKey };
}

async function supabaseRest(path, options = {}) {
    const config = supabaseConfig();
    const response = await fetch(`${config.url}/rest/v1/${path}`, {
        ...options,
        headers: {
            "apikey": config.serviceKey,
            "Authorization": `Bearer ${config.serviceKey}`,
            "Content-Type": "application/json",
            ...options.headers
        },
        cache: "no-store",
        signal: AbortSignal.timeout(15000)
    });
    const text = await response.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch { data = null; }
    if (!response.ok) {
        throw new Error(`Supabase ${response.status} ${String(data?.message || "").slice(0, 120)}`);
    }
    return { data, headers: response.headers };
}

async function authenticateUser(req) {
    const authorization = req.headers.authorization || "";
    if (!authorization.startsWith("Bearer ")) return null;
    const token = authorization.slice(7).trim();
    if (!token) return null;
    const config = supabaseConfig();
    const response = await fetch(`${config.url}/auth/v1/user`, {
        headers: {
            "apikey": config.anonKey,
            "Authorization": `Bearer ${token}`
        },
        cache: "no-store",
        signal: AbortSignal.timeout(10000)
    });
    if (!response.ok) return null;
    const user = await response.json().catch(() => null);
    return user?.id ? user : null;
}

async function getPlanName(user) {
    if (user.email && ULTRA_EMAILS.has(String(user.email).toLowerCase())) {
        return "ULTRA";
    }
    try {
        const { data } = await supabaseRest(
            `user_plans?user_id=eq.${encodeURIComponent(user.id)}&select=plan`,
            { method: "GET" }
        );
        const plan = String(data?.[0]?.plan || "FREE").toUpperCase();
        return PLANS[plan] ? plan : "FREE";
    } catch (error) {
        console.error("[VIDEO] plan illisible :", error.message);
        return "FREE";
    }
}

async function countVideosToday(userId) {
    const day = new Date().toISOString().split("T")[0];
    const { headers } = await supabaseRest(
        `videos?user_id=eq.${encodeURIComponent(userId)}` +
        `&created_at=gte.${day}T00:00:00Z&select=id`,
        {
            method: "GET",
            headers: { "Prefer": "count=exact", "Range": "0-0" }
        }
    );
    const total = Number(String(headers.get("content-range") || "").split("/")[1]);
    return Number.isFinite(total) ? total : 0;
}

/* =====================================================
   5. ACTIONS
===================================================== */
const SAFE_ID = /^[0-9a-zA-Z_-]{1,80}$/;

async function handleStart(user, body, res) {
    const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
    if (prompt.length < 3 || prompt.length > 800) {
        return res.status(400).json({
            success: false,
            error: "Décris la vidéo en 3 à 800 caractères."
        });
    }
    const planName = await getPlanName(user);
    const plan = PLANS[planName];
    if (plan.videos_per_day === 0) {
        return res.status(403).json({
            success: false,
            code: "FEATURE_REQUIRES_PLAN",
            error: "La génération de vidéos nécessite un abonnement PRO ou ULTRA.",
            requiredPlan: "PRO",
            plan: planName
        });
    }
    const usedToday = await countVideosToday(user.id);
    if (usedToday >= plan.videos_per_day) {
        return res.status(402).json({
            success: false,
            code: "LIMITE_ATTEINTE",
            model: MODEL_NAME,
            plan: planName,
            error:
                `Tu es en ${plan.label}, tu as déjà fait ${usedToday} vidéo(s) aujourd'hui. ` +
                (planName === "PRO"
                    ? "Passe en ULTRA 5$ pour plus."
                    : "Reviens demain.")
        });
    }
    const cleanPrompt = prompt
        .replace(/\bfoot\b/gi, "soccer")
        .replace(/\bfootball\b/gi, "soccer");
    const finalPrompt =
        `${cleanPrompt}, cinematic, purple and blue neon glow, AITHER style, vertical video`;
    const order = aiChooseModel(prompt);
    console.log(`[VIDEO] ordre choisi : ${order.join(" -> ")}`);
    const { data: inserted } = await supabaseRest("videos", {
        method: "POST",
        headers: { "Prefer": "return=representation" },
        body: JSON.stringify({
            user_id: user.id,
            prompt,
            prompt_final: finalPrompt,
            status: "processing",
            model_used: MODEL_NAME,
            ai_chose_model: true,
            plan_used: planName,
            duration: plan.duration,
            quality: plan.quality
        })
    });
    const rowId = inserted?.[0]?.id;
    let started = null;
    let providerUsed = null;
    let lastError = null;
    for (const name of order) {
        try {
            started = await VIDEO_MODELS[name].start(finalPrompt, plan.duration);
            providerUsed = name;
            break;
        } catch (error) {
            lastError = error;
            console.error(`[VIDEO] ${name} a échoué :`, error.message);
        }
    }
    if (!started) {
        if (rowId !== undefined) {
            await supabaseRest(
                `videos?id=eq.${encodeURIComponent(rowId)}&user_id=eq.${encodeURIComponent(user.id)}`,
                { method: "DELETE" }
            ).catch(() => {});
        }
        return res.status(502).json({
            success: false,
            code: "VIDEO_GENERATION_FAILED",
            error: "La création de la vidéo a échoué. Réessaie dans quelques instants."
        });
    }
    if (rowId !== undefined) {
        await supabaseRest(
            `videos?id=eq.${encodeURIComponent(rowId)}&user_id=eq.${encodeURIComponent(user.id)}`,
            {
                method: "PATCH",
                headers: { "Prefer": "return=minimal" },
                body: JSON.stringify({
                    provider_used: providerUsed,
                    status: started.status,
                    video_url: started.videoUrl || null
                })
            }
        ).catch(error => console.error("[VIDEO] mise à jour :", error.message));
    }
    return res.status(200).json({
        success: true,
        model: MODEL_NAME,
        status: started.status,
        videoUrl: started.videoUrl || null,
        jobId: started.jobId || null,
        rowId: rowId ?? null,
        provider: providerUsed,
        plan: planName,
        creditsLeftToday: plan.videos_per_day - (usedToday + 1),
        captionAbove: "Voilà ta vidéo générée 🎬\nDis-moi si tu veux une autre version.",
        captionBelow: `Création IA • ${MODEL_NAME} | AITHER Intelligence`
    });
}

async function handleStatus(user, body, res) {
    const { jobId, rowId, provider } = body;
    if (
        typeof jobId !== "string" || !SAFE_ID.test(jobId) ||
        typeof provider !== "string"
    ) {
        return res.status(400).json({ success: false, error: "Suivi invalide." });
    }
    const prefix = Object.keys(VIDEO_CHECKERS).find(p => provider.startsWith(p));
    if (!prefix) {
        return res.status(400).json({ success: false, error: "Provider inconnu pour le suivi." });
    }
    const result = await VIDEO_CHECKERS[prefix](jobId);
    const rowFilter =
        rowId !== undefined && rowId !== null && SAFE_ID.test(String(rowId))
            ? `videos?id=eq.${encodeURIComponent(rowId)}&user_id=eq.${encodeURIComponent(user.id)}`
            : null;
    if (rowFilter && result.status === "succeeded") {
        await supabaseRest(rowFilter, {
            method: "PATCH",
            headers: { "Prefer": "return=minimal" },
            body: JSON.stringify({ status: "succeeded", video_url: result.videoUrl })
        }).catch(error => console.error("[VIDEO] mise à jour :", error.message));
    }
    if (rowFilter && result.status === "failed") {
        await supabaseRest(rowFilter, { method: "DELETE" }).catch(() => {});
    }
    return res.status(200).json({
        success: true,
        status: result.status,
        videoUrl: result.videoUrl || null,
        captionAbove: "Voilà ta vidéo générée 🎬\nDis-moi si tu veux une autre version.",
        captionBelow: `Création IA • ${MODEL_NAME} | AITHER Intelligence`
    });
}

/* =====================================================
   6. HANDLER
===================================================== */
export default async function handler(req, res) {
    res.setHeader("Cache-Control", "no-store");
    if (req.method !== "POST") {
        res.setHeader("Allow", "POST");
        return res.status(405).json({ success: false, error: "POST uniquement." });
    }
    try {
        const user = await authenticateUser(req);
        if (!user) {
            return res.status(401).json({
                success: false,
                error: "Session invalide. Veuillez vous reconnecter."
            });
        }
        const body = req.body || {};
        if (body.action === "start") return await handleStart(user, body, res);
        if (body.action === "status") return await handleStatus(user, body, res);
        return res.status(400).json({ success: false, error: "Action inconnue." });
    } catch (error) {
        console.error("[VIDEO ERROR]", error.message);
        return res.status(500).json({
            success: false,
            error: "Une erreur interne est survenue. Réessaie plus tard."
        });
    }
}