
/* AITHER — NEXORA OMNI V1.LITE video API
 * v3.1.0 — AI video routing, duration handling, idempotency
 * Gemini primary + secondary key fallback.
 * OWNER/ADMIN entitlement uses trusted Supabase app_metadata.role.
 * Commercial plan remains unchanged.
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

const PROVIDERS = new Set([
  "pollinations-seedance",
  "replicate-minimax",
  "replicate-wan",
  "magichour-t2v",
  "zai-cogvideox",
  "agnes-t2v"
]);

const SAFE_ID = /^[0-9a-zA-Z_-]{1,100}$/;

function fail(res, status, code, error, extra = {}) {
  return res.status(status).json({
    success: false,
    code,
    error,
    ...extra
  });
}

function cfg() {
  const c = {
    url: process.env.SUPABASE_URL,
    anon: process.env.SUPABASE_ANON_KEY,
    service: process.env.SUPABASE_SERVICE_ROLE_KEY
  };

  if (!c.url || !c.anon || !c.service) {
    throw new Error("Configuration Supabase manquante");
  }

  c.url = c.url.replace(/\/+$/, "");
  return c;
}

async function fetchTimed(url, options = {}, ms = 15000) {
  return fetch(url, {
    ...options,
    cache: "no-store",
    signal: AbortSignal.timeout(ms)
  });
}

async function readJson(r) {
  return r.json().catch(() => null);
}

async function db(path, options = {}) {
  const c = cfg();

  const r = await fetchTimed(`${c.url}/rest/v1/${path}`, {
    ...options,
    headers: {
      apikey: c.service,
      Authorization: `Bearer ${c.service}`,
      "Content-Type": "application/json",
      ...options.headers
    }
  });

  const raw = await r.text();
  let data = null;

  try {
    data = raw ? JSON.parse(raw) : null;
  } catch {}

  if (!r.ok) {
    throw new Error(
      `Supabase ${r.status}: ${String(data?.message || raw || "").slice(0, 160)}`
    );
  }

  return { data, headers: r.headers };
}

async function auth(req) {
  const bearer = req.headers.authorization || "";

  if (!bearer.startsWith("Bearer ")) return null;

  const c = cfg();
  const token = bearer.slice(7).trim();

  if (!token) return null;

  const r = await fetchTimed(
    `${c.url}/auth/v1/user`,
    {
      headers: {
        apikey: c.anon,
        Authorization: `Bearer ${token}`
      }
    },
    10000
  );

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

  if (role) {
    return {
      role,
      fullAccess: true,
      planName: "FREE",
      plan: PLANS.FREE
    };
  }

  const email = String(user.email || "").toLowerCase();
  const legacyUltra = new Set(["hello.aithergroup@gmail.com"]);

  let planName = legacyUltra.has(email) ? "ULTRA" : "FREE";

  if (planName !== "ULTRA") {
    try {
      const { data } = await db(
        `user_plans?user_id=eq.${encodeURIComponent(user.id)}&select=plan&limit=1`
      );

      const p = String(data?.[0]?.plan || "FREE").toUpperCase();
      planName = PLANS[p] ? p : "FREE";
    } catch (e) {
      console.error("[VIDEO] plan lookup:", e.message);
      planName = "FREE";
    }
  }

  return {
    role: null,
    fullAccess: false,
    planName,
    plan: PLANS[planName]
  };
}

async function countToday(userId) {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);

  const { headers } = await db(
    `videos?user_id=eq.${encodeURIComponent(userId)}&created_at=gte.${encodeURIComponent(d.toISOString())}&select=id`,
    {
      headers: {
        Prefer: "count=exact",
        Range: "0-0"
      }
    }
  );

  const n = Number(
    String(headers.get("content-range") || "").split("/")[1]
  );

  return Number.isFinite(n) ? n : 0;
}

const VIDEO_MODELS = {
  "pollinations-seedance": {
    label: "Seedance",
    maxDuration: 10,
    strengths: "scènes cinématiques, paysages, ambiance, mouvement général"
  },

  "replicate-minimax": {
    label: "MiniMax Video",
    maxDuration: 6,
    strengths: "mouvement humain, danse, scènes dynamiques"
  },

  "replicate-wan": {
    label: "Wan 2.5",
    maxDuration: 10,
    strengths: "mouvement complexe, caméra, scènes détaillées"
  },

  "magichour-t2v": {
    label: "Magic Hour Text-to-Video",
    maxDuration: 10,
    strengths: "texte vers vidéo, style visuel et scènes narratives"
  },

  "zai-cogvideox": {
    label: "CogVideoX",
    maxDuration: 5,
    strengths: "clips courts, scènes simples"
  },

  "agnes-t2v": {
    label: "Agnes Video",
    maxDuration: 8,
    strengths: "clips courts, rendu polyvalent"
  }
};

function orderFor(prompt) {
  const p = prompt.toLowerCase();

  return p.includes("danse") ||
    p.includes("dance") ||
    p.includes("combat") ||
    p.includes("fight") ||
    p.includes("chante") ||
    p.includes("sing") ||
    p.length > 100
    ? [
        "replicate-wan",
        "replicate-minimax",
        "magichour-t2v",
        "pollinations-seedance",
        "agnes-t2v",
        "zai-cogvideox"
      ]
    : [
        "pollinations-seedance",
        "magichour-t2v",
        "replicate-wan",
        "agnes-t2v",
        "replicate-minimax",
        "zai-cogvideox"
      ];
}

function availableVideoModels(duration) {
  const enabled = ["pollinations-seedance"];

  if (process.env.REPLICATE_API_TOKEN) {
    enabled.push("replicate-minimax", "replicate-wan");
  }

  if (process.env.MAGICHOUR_API_KEY) enabled.push("magichour-t2v");
  if (process.env.ZAI_API_KEY) enabled.push("zai-cogvideox");
  if (process.env.AGNES_API_KEY) enabled.push("agnes-t2v");

  return enabled.filter(id => VIDEO_MODELS[id].maxDuration >= duration);
}

function requestedDuration(prompt, maxDuration) {
  const match = String(prompt).match(
    /\b(\d{1,2})\s*(?:s|sec|secs|secondes?|seconds?)\b/i
  );

  const requested = match ? Number(match[1]) : maxDuration;

  return Math.max(
    3,
    Math.min(
      Number.isFinite(requested) ? requested : maxDuration,
      maxDuration
    )
  );
}

/*
 * Gemini router:
 * Primary key: GEMINI_API_KEY
 * Secondary key: GEMINI_API_KEY_2
 *
 * If the primary key fails, the second key is tried.
 * If both fail, AITHER uses its local routing fallback.
 */
async function chooseVideoModel(prompt, duration) {
  const available = availableVideoModels(duration);

  if (!available.length) {
    throw new Error(
      "Aucun moteur vidéo configuré ne prend en charge cette durée."
    );
  }

  const fallback = orderFor(prompt).filter(id =>
    available.includes(id)
  );

  const keys = [
    process.env.GEMINI_API_KEY,
    process.env.GEMINI_API_KEY_2
  ].filter(Boolean);

  if (!keys.length) {
    return {
      order: fallback,
      selected: fallback[0],
      reason: "routage de secours"
    };
  }

  const choices = available.map(id => ({
    id,
    model: VIDEO_MODELS[id].label,
    strengths: VIDEO_MODELS[id].strengths,
    maxDuration: VIDEO_MODELS[id].maxDuration
  }));

  const instruction = `Tu es le routeur de moteurs vidéo d'AITHER.
Choisis le meilleur moteur parmi cette liste.
Tu ne peux choisir qu'un id présent dans la liste.
Priorise la fidélité au prompt, le type de mouvement, le style et la durée.
Retourne uniquement un JSON compact:
{"provider":"id","reason":"raison courte"}.

Durée demandée: ${duration} secondes.
Moteurs disponibles: ${JSON.stringify(choices)}
Demande utilisateur: ${String(prompt).slice(0, 1800)}`;

  for (let i = 0; i < keys.length; i++) {
    const key = keys[i];

    try {
      const r = await fetchTimed(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent?key=${encodeURIComponent(key)}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            contents: [
              {
                role: "user",
                parts: [{ text: instruction }]
              }
            ],
            generationConfig: {
              temperature: 0.1,
              responseMimeType: "application/json"
            }
          })
        },
        8500
      );

      const d = await readJson(r);

      if (!r.ok) {
        const message =
          d?.error?.message ||
          d?.message ||
          `HTTP ${r.status}`;

        throw new Error(message);
      }

      const raw =
        d?.candidates?.[0]?.content?.parts
          ?.map(p => p.text || "")
          .join(" ") || "";

      if (!raw) {
        throw new Error("Réponse Gemini vide");
      }

      const parsed = JSON.parse(
        raw
          .replace(/^```json\s*/i, "")
          .replace(/```$/i, "")
          .trim()
      );

      const selected = available.includes(parsed.provider)
        ? parsed.provider
        : fallback[0];

      const ordered = [
        selected,
        ...fallback.filter(id => id !== selected)
      ];

      return {
        order: ordered,
        selected,
        reason: String(parsed.reason || "choix IA").slice(0, 120)
      };

    } catch (err) {
      console.warn(
        `[VIDEO ROUTER] Gemini key ${i + 1} failed:`,
        err.message
      );
    }
  }

  return {
    order: fallback,
    selected: fallback[0],
    reason: "routage de secours après échec Gemini"
  };
}

function providerErr(name, r, d) {
  return new Error(
    `${name} ${r.status}: ${String(
      d?.error?.message ||
      d?.message ||
      d?.msg ||
      d?.detail ||
      r.statusText ||
      "provider error"
    ).slice(0, 160)}`
  );
}

async function startReplicate(slug, input) {
  const token = process.env.REPLICATE_API_TOKEN;

  if (!token) {
    throw new Error("REPLICATE_API_TOKEN manquant");
  }

  const r = await fetchTimed(
    `${URLS.replicate}/models/${slug}/predictions`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ input })
    },
    18000
  );

  const d = await readJson(r);

  if (!r.ok || !d?.id) {
    throw providerErr("Replicate", r, d);
  }

  return {
    status: "processing",
    jobId: String(d.id)
  };
}

async function startPollinations(prompt, duration) {
  const seed = Math.floor(Math.random() * 1000000);

  const url =
    `https://gen.pollinations.ai/image/${encodeURIComponent(prompt)}` +
    `?model=seedance&duration=${duration}&seed=${seed}`;

  const r = await fetchTimed(url, {}, 35000);

  const type = String(
    r.headers.get("content-type") || ""
  ).toLowerCase();

  try {
    await r.body?.cancel();
  } catch {}

  if (!r.ok || !type.startsWith("video/")) {
    throw new Error(
      `Pollinations: résultat vidéo non confirmé (${r.status}, ${type || "type inconnu"})`
    );
  }

  return {
    status: "succeeded",
    videoUrl: url
  };
}

async function startMagic(prompt, duration) {
  const key = process.env.MAGICHOUR_API_KEY;

  if (!key) {
    throw new Error("MAGICHOUR_API_KEY manquant");
  }

  const r = await fetchTimed(
    `${URLS.magic}/text-to-video`,
    {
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
    },
    18000
  );

  const d = await readJson(r);

  const id =
    d?.id ||
    d?.data?.id ||
    d?.video_project?.id;

  if (!r.ok || !id) {
    throw providerErr("Magic Hour", r, d);
  }

  return {
    status: "processing",
    jobId: String(id)
  };
}

async function startZai(prompt) {
  const key = process.env.ZAI_API_KEY;

  if (!key) {
    throw new Error("ZAI_API_KEY manquant");
  }

  const r = await fetchTimed(
    `${URLS.zai}/videos/generations`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: "cogvideox-flash",
        prompt,
        size: "1280x720",
        fps: 30
      })
    },
    18000
  );

  const d = await readJson(r);

  const id =
    d?.id ||
    d?.task_id ||
    d?.data?.id ||
    d?.data?.task_id;

  if (!r.ok || !id) {
    throw providerErr("Z.ai", r, d);
  }

  return {
    status: "processing",
    jobId: String(id)
  };
}

async function startAgnes(prompt, duration) {
  const key = process.env.AGNES_API_KEY;

  if (!key) {
    throw new Error("AGNES_API_KEY manquant");
  }

  const r = await fetchTimed(
    `${URLS.agnes}/videos`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: process.env.AGNES_VIDEO_MODEL || "agnes-video-2.5-flash",
        prompt,
        seconds: Math.min(Number(duration) || 5, 8),
        mode: "text",
        size: "720P",
        aspect_ratio: "9:16"
      })
    },
    18000
  );

  const d = await readJson(r);

  const id =
    d?.video_id ||
    d?.job_id ||
    d?.id ||
    d?.data?.video_id ||
    d?.data?.id;

  if (!r.ok || !id) {
    throw providerErr("Agnes", r, d);
  }

  return {
    status: "processing",
    jobId: String(id)
  };
}

const START = {
  "pollinations-seedance": startPollinations,

  "replicate-minimax": p =>
    startReplicate("minimax/video-01", {
      prompt: p,
      prompt_optimizer: true
    }),

  "replicate-wan": (p, d) =>
    startReplicate("wan-video/wan-2.5-t2v", {
      prompt: p,
      duration: d,
      aspect_ratio: "9:16"
    }),

  "magichour-t2v": startMagic,
  "zai-cogvideox": startZai,
  "agnes-t2v": startAgnes
};

async function checkReplicate(id) {
  const t = process.env.REPLICATE_API_TOKEN;

  if (!t) {
    throw new Error("REPLICATE_API_TOKEN manquant");
  }

  const r = await fetchTimed(
    `${URLS.replicate}/predictions/${encodeURIComponent(id)}`,
    {
      headers: {
        Authorization: `Bearer ${t}`
      }
    },
    12000
  );

  const d = await readJson(r);

  if (!r.ok || !d) {
    throw providerErr("Replicate status", r, d);
  }

  if (d.status === "succeeded") {
    const o = Array.isArray(d.output) ? d.output[0] : d.output;

    return typeof o === "string" && o
      ? { status: "succeeded", videoUrl: o }
      : { status: "failed" };
  }

  if (["failed", "canceled"].includes(d.status)) {
    return { status: "failed" };
  }

  return { status: "processing" };
}

async function checkMagic(id) {
  const key = process.env.MAGICHOUR_API_KEY;

  if (!key) {
    throw new Error("MAGICHOUR_API_KEY manquant");
  }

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

  if (!r.ok || !d) {
    throw providerErr("Magic Hour status", r, d);
  }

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

  if (
    ["complete", "completed", "succeeded", "done", "success"].includes(status)
  ) {
    if (!videoUrl) {
      console.warn(
        "[VIDEO] Magic Hour completed but URL not present:",
        Object.keys(x || {})
      );

      return { status: "processing" };
    }

    return {
      status: "succeeded",
      videoUrl
    };
  }

  if (
    ["failed", "error", "cancelled", "canceled"].includes(status)
  ) {
    console.error("[VIDEO] Magic Hour task failed:", x.error || status);

    return { status: "failed" };
  }

  return { status: "processing" };
}

async function checkZai(id) {
  const k = process.env.ZAI_API_KEY;

  if (!k) {
    throw new Error("ZAI_API_KEY manquant");
  }

  const r = await fetchTimed(
    `${URLS.zai}/videos/${encodeURIComponent(id)}`,
    {
      headers: {
        Authorization: `Bearer ${k}`
      }
    },
    12000
  );

  const d = await readJson(r);

  if (!r.ok || !d) {
    throw providerErr("Z.ai status", r, d);
  }

  const x = d.data || d;
  const s = String(x.task_status || x.status || "").toLowerCase();

  const u =
    x.video_result?.[0]?.url ||
    x.video_url ||
    x.url;

  if (["success", "succeeded", "completed"].includes(s)) {
    return u
      ? { status: "succeeded", videoUrl: u }
      : { status: "failed" };
  }

  if (["fail", "failed", "error"].includes(s)) {
    return { status: "failed" };
  }

  return { status: "processing" };
}

async function checkAgnes(id) {
  const k = process.env.AGNES_API_KEY;

  if (!k) {
    throw new Error("AGNES_API_KEY manquant");
  }

  const model =
    process.env.AGNES_VIDEO_MODEL || "agnes-video-2.5-flash";

  const r = await fetchTimed(
    `${URLS.agnes}/agnesapi?video_id=${encodeURIComponent(id)}&model_name=${encodeURIComponent(model)}`,
    {
      headers: {
        Authorization: `Bearer ${k}`
      }
    },
    12000
  );

  const d = await readJson(r);

  if (!r.ok || !d) {
    throw providerErr("Agnes status", r, d);
  }

  const x = d.data || d;
  const s = String(x.status || x.task_status || "").toLowerCase();

  const u =
    x.video_url ||
    x.url ||
    x.video_result?.[0]?.url ||
    x.result?.url;

  if (["succeeded", "completed", "done", "success"].includes(s)) {
    return u
      ? { status: "succeeded", videoUrl: u }
      : { status: "failed" };
  }

  if (["failed", "error", "fail"].includes(s)) {
    return { status: "failed" };
  }

  return { status: "processing" };
}

const CHECK = {
  "replicate-minimax": checkReplicate,
  "replicate-wan": checkReplicate,
  "magichour-t2v": checkMagic,
  "zai-cogvideox": checkZai,
  "agnes-t2v": checkAgnes
};

async function patchRow(id, uid, patch) {
  return db(
    `videos?id=eq.${encodeURIComponent(id)}&user_id=eq.${encodeURIComponent(uid)}`,
    {
      method: "PATCH",
      headers: {
        Prefer: "return=minimal"
      },
      body: JSON.stringify(patch)
    }
  );
}

async function start(user, body, res) {
  const prompt =
    typeof body.prompt === "string"
      ? body.prompt.trim()
      : "";

  if (prompt.length < 3 || prompt.length > 800) {
    return fail(
      res,
      400,
      "INVALID_PROMPT",
      "Décris la vidéo en 3 à 800 caractères."
    );
  }

  const e = await entitlement(user);
  const { plan, planName, role, fullAccess } = e;

  if (!fullAccess && plan.videos_per_day === 0) {
    return fail(
      res,
      403,
      "FEATURE_REQUIRES_PLAN",
      "La génération vidéo nécessite un abonnement PRO ou ULTRA.",
      { requiredPlan: "PRO", plan: planName }
    );
  }

  let used = 0;

  if (!fullAccess) {
    try {
      used = await countToday(user.id);
    } catch (err) {
      console.error("[VIDEO] quota lookup:", err.message);

      return fail(
        res,
        503,
        "QUOTA_CHECK_UNAVAILABLE",
        "Impossible de vérifier ton quota. Réessaie plus tard."
      );
    }

    if (used >= plan.videos_per_day) {
      return fail(
        res,
        402,
        "LIMITE_ATTEINTE",
        `Tu es en ${plan.label}, tu as déjà fait ${used} vidéo(s) aujourd'hui.`,
        { plan: planName }
      );
    }
  }

  const maxDuration = fullAccess ? 15 : plan.duration;
  const requestedSeconds = requestedDuration(prompt, maxDuration);

  const configuredMax = Math.max(
    ...availableVideoModels(3).map(id => VIDEO_MODELS[id].maxDuration)
  );

  const duration = Math.min(requestedSeconds, configuredMax);
  const durationAdjusted = duration !== requestedSeconds;

  const idempotencyKey =
    typeof body.idempotencyKey === "string" &&
    /^[0-9a-zA-Z_-]{8,128}$/.test(body.idempotencyKey)
      ? body.idempotencyKey
      : null;

  if (!idempotencyKey) {
    return fail(
      res,
      400,
      "IDEMPOTENCY_KEY_REQUIRED",
      "Identifiant de génération manquant. Réessaie depuis le chat."
    );
  }

  const finalPrompt = prompt
    .replace(/\bfoot\b/gi, "soccer")
    .replace(/\bfootball\b/gi, "soccer");

  let route;

  try {
    route = await chooseVideoModel(prompt, duration);
  } catch (err) {
    return fail(
      res,
      503,
      "VIDEO_ROUTER_UNAVAILABLE",
      err.message || "Aucun moteur vidéo disponible."
    );
  }

  const order = route.order;

  console.log(
    `[VIDEO] role=${role || "USER"} plan=${planName} duration=${duration}s aiModel=${route.selected} reason=${route.reason}; order=${order.join(" -> ")}`
  );

  let inserted;

  try {
    inserted = (
      await db("videos?on_conflict=user_id,idempotency_key", {
        method: "POST",
        headers: {
          Prefer: "resolution=ignore-duplicates,return=representation"
        },
        body: JSON.stringify({
          user_id: user.id,
          idempotency_key: idempotencyKey,
          prompt,
          prompt_final: finalPrompt,
          status: "starting",
          model_used: VIDEO_MODELS[route.selected].label,
          ai_chose_model: true,
          plan_used: planName,
          duration,
          quality: fullAccess ? "1080p" : plan.quality
        })
      })
    ).data;

  } catch (err) {
    console.error("[VIDEO] insert:", err.message);

    return fail(
      res,
      503,
      "VIDEO_RECORD_FAILED",
      "Impossible d'enregistrer cette génération. Vérifie que la migration SQL est installée."
    );
  }

  let rowId = inserted?.[0]?.id || null;

  if (!rowId) {
    try {
      const existing = (
        await db(
          `videos?user_id=eq.${encodeURIComponent(user.id)}&idempotency_key=eq.${encodeURIComponent(idempotencyKey)}&select=id,status,provider_used,provider_job_id,video_url,duration,model_used&limit=1`
        )
      ).data?.[0];

      if (existing?.status === "succeeded" && existing.video_url) {
        return res.status(200).json({
          success: true,
          status: "succeeded",
          videoUrl: existing.video_url,
          rowId: existing.id,
          provider: existing.provider_used,
          plan: planName,
          duplicate: true
        });
      }

      if (existing?.provider_job_id && existing?.provider_used) {
        return res.status(200).json({
          success: true,
          status: "processing",
          jobId: existing.provider_job_id,
          rowId: existing.id,
          provider: existing.provider_used,
          plan: planName,
          duplicate: true
        });
      }

      return fail(
        res,
        409,
        "VIDEO_REQUEST_IN_PROGRESS",
        "Cette génération est déjà en cours. Patiente quelques instants.",
        { rowId: existing?.id || null }
      );

    } catch (err) {
      return fail(
        res,
        503,
        "VIDEO_IDEMPOTENCY_CHECK_FAILED",
        "Impossible de vérifier cette demande vidéo."
      );
    }
  }

  let job = null;
  let provider = null;
  let last = null;

  for (const name of order) {
    try {
      job = await START[name](finalPrompt, duration);
      provider = name;
      break;

    } catch (err) {
      last = err;
      console.error(`[VIDEO] ${name}:`, err.message);
    }
  }

  if (!job) {
    if (rowId) {
      await patchRow(rowId, user.id, {
        status: "failed"
      }).catch(() => {});
    }

    console.error(
      "[VIDEO] providers exhausted:",
      last?.message || "unknown"
    );

    return fail(
      res,
      502,
      "VIDEO_GENERATION_FAILED",
      "Les fournisseurs vidéo sont temporairement indisponibles. Réessaie plus tard."
    );
  }

  if (rowId) {
    await patchRow(rowId, user.id, {
      provider_used: provider,
      provider_job_id: job.jobId || null,
      status: job.status,
      video_url: job.videoUrl || null,
      model_used: VIDEO_MODELS[provider].label
    }).catch(err =>
      console.error("[VIDEO] row update:", err.message)
    );
  }

  return res.status(200).json({
    success: true,
    model: VIDEO_MODELS[provider].label,
    selectedVideoModel: VIDEO_MODELS[provider].label,
    routerReason: route.reason,
    status: job.status,
    videoUrl: job.videoUrl || null,
    jobId: job.jobId || null,
    rowId,
    provider,
    duration,
    requestedDuration: requestedSeconds,
    durationAdjusted,
    plan: planName,
    role,
    fullAccess,
    creditsLeftToday: fullAccess
      ? null
      : Math.max(0, plan.videos_per_day - used - 1),
    captionAbove:
      "Voilà ta vidéo générée 🎬\nDis-moi si tu veux une autre version.",
    captionBelow:
      `Création IA • ${VIDEO_MODELS[provider].label} | AITHER Intelligence`
  });
}

async function status(user, body, res) {
  const { jobId, rowId, provider } = body;

  if (
    typeof jobId !== "string" ||
    !SAFE_ID.test(jobId) ||
    typeof rowId !== "string" ||
    !SAFE_ID.test(rowId) ||
    typeof provider !== "string" ||
    !PROVIDERS.has(provider)
  ) {
    return fail(
      res,
      400,
      "INVALID_STATUS_REQUEST",
      "Suivi invalide."
    );
  }

  let rows;

  try {
    rows = (
      await db(
        `videos?id=eq.${encodeURIComponent(rowId)}&user_id=eq.${encodeURIComponent(user.id)}&select=id,provider_used,provider_job_id,status,video_url,model_used&limit=1`
      )
    ).data;

  } catch (err) {
    console.error("[VIDEO] status lookup:", err.message);

    return fail(
      res,
      503,
      "STATUS_LOOKUP_FAILED",
      "Impossible de vérifier cette tâche."
    );
  }

  const row = rows?.[0];

  if (
    !row ||
    row.provider_used !== provider ||
    (row.provider_job_id && row.provider_job_id !== jobId)
  ) {
    return fail(
      res,
      404,
      "VIDEO_TASK_NOT_FOUND",
      "Cette tâche vidéo est introuvable."
    );
  }

  if (row.status === "succeeded" && row.video_url) {
    return res.status(200).json({
      success: true,
      status: "succeeded",
      videoUrl: row.video_url,
      selectedVideoModel: row.model_used
    });
  }

  if (!CHECK[provider]) {
    return fail(
      res,
      400,
      "PROVIDER_NOT_POLLABLE",
      "Ce fournisseur ne prend pas en charge le suivi."
    );
  }

  let result;

  try {
    result = await CHECK[provider](jobId);

  } catch (err) {
    console.error(`[VIDEO] poll ${provider}:`, err.message);

    return fail(
      res,
      502,
      "VIDEO_STATUS_UNAVAILABLE",
      "Le statut de la vidéo est temporairement indisponible."
    );
  }

  if (result.status === "succeeded") {
    await patchRow(rowId, user.id, {
      status: "succeeded",
      video_url: result.videoUrl || null
    }).catch(err =>
      console.error("[VIDEO] status update:", err.message)
    );
  }

  if (result.status === "failed") {
    await patchRow(rowId, user.id, {
      status: "failed"
    }).catch(err =>
      console.error("[VIDEO] failed update:", err.message)
    );
  }

  return res.status(200).json({
    success: true,
    status: result.status,
    videoUrl: result.videoUrl || null,
    selectedVideoModel: row.model_used,
    captionAbove:
      "Voilà ta vidéo générée 🎬\nDis-moi si tu veux une autre version.",
    captionBelow:
      `Création IA • ${row.model_used || MODEL_NAME} | AITHER Intelligence`
  });
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");

  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");

    return fail(
      res,
      405,
      "METHOD_NOT_ALLOWED",
      "POST uniquement."
    );
  }

  try {
    const user = await auth(req);

    if (!user) {
      return fail(
        res,
        401,
        "UNAUTHENTICATED",
        "Session invalide. Veuillez vous reconnecter."
      );
    }

    const body =
      req.body && typeof req.body === "object"
        ? req.body
        : {};

    if (body.action === "start") {
      return await start(user, body, res);
    }

    if (body.action === "status") {
      return await status(user, body, res);
    }

    return fail(
      res,
      400,
      "UNKNOWN_ACTION",
      "Action inconnue."
    );

  } catch (err) {
    console.error("[VIDEO ERROR]", err.message);

    return fail(
      res,
      500,
      "INTERNAL_ERROR",
      "Une erreur interne est survenue. Réessaie plus tard."
    );
  }
}
