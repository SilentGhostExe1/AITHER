/* =====================================================
   AITHER — SUBSCRIPTION + ADMIN API
   Version 1.2.0
   Admin endpoints are multiplexed here to stay within
   the Vercel Hobby serverless-function limit.
===================================================== */

"use strict";

export const config = { maxDuration: 30 };

const VALID_PLANS = new Set(["FREE", "PRO", "ULTRA"]);
const VALID_ROLES = new Set(["USER", "ADMIN", "OWNER"]);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function createError(message, status = 500, code = "BACKEND_ERROR") {
    const e = new Error(message);
    e.status = status;
    e.code = code;
    return e;
}

function getSupabaseConfig() {
    const url = process.env.SUPABASE_URL;
    const anonKey = process.env.SUPABASE_ANON_KEY;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !anonKey || !serviceKey) {
        throw createError("SUPABASE_CONFIGURATION_ERROR", 500);
    }
    let parsed;
    try { parsed = new URL(url); } catch {
        throw createError("SUPABASE_CONFIGURATION_ERROR", 500);
    }
    if (parsed.protocol !== "https:") {
        throw createError("SUPABASE_CONFIGURATION_ERROR", 500);
    }
    return { url: url.replace(/\/+$/, ""), anonKey, serviceKey };
}

async function supabase(path, options = {}) {
    const cfg = getSupabaseConfig();
    const res = await fetch(`${cfg.url}/rest/v1/${path}`, {
        ...options,
        headers: {
            "apikey": cfg.serviceKey,
            "Authorization": `Bearer ${cfg.serviceKey}`,
            "Content-Type": "application/json",
            ...options.headers
        },
        cache: "no-store",
        signal: AbortSignal.timeout(12000)
    });
    const text = await res.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch {}
    if (!res.ok) {
        console.error("[AITHER SUB] Supabase error", res.status, data?.code);
        throw createError("SUPABASE_REQUEST_FAILED", 502);
    }
    return data;
}

async function authenticate(req) {
    const auth = req.headers.authorization || "";
    if (!auth.startsWith("Bearer ")) return null;
    const token = auth.slice(7).trim();
    if (!token) return null;

    const cfg = getSupabaseConfig();
    const res = await fetch(`${cfg.url}/auth/v1/user`, {
        headers: {
            "apikey": cfg.anonKey,
            "Authorization": `Bearer ${token}`
        },
        cache: "no-store",
        signal: AbortSignal.timeout(10000)
    });
    if (!res.ok) return null;
    const user = await res.json();
    return user?.id ? user : null;
}

async function getUserPlan(userId) {
    const rows = await supabase(
        `user_plans?user_id=eq.${encodeURIComponent(userId)}&select=plan,pending_plan`,
        { method: "GET" }
    );
    if (!Array.isArray(rows) || rows.length === 0) {
        return { plan: "FREE", pendingPlan: null };
    }
    const plan = VALID_PLANS.has(String(rows[0].plan || "").toUpperCase())
        ? String(rows[0].plan).toUpperCase() : "FREE";
    const pendingPlan = VALID_PLANS.has(String(rows[0].pending_plan || "").toUpperCase())
        ? String(rows[0].pending_plan).toUpperCase() : null;
    return { plan, pendingPlan };
}

async function setUserPlan(userId, plan, clearPending = false) {
    const body = { user_id: userId, plan, updated_at: new Date().toISOString() };
    if (clearPending) body.pending_plan = null;
    await supabase("user_plans", {
        method: "POST",
        headers: { "Prefer": "resolution=merge-duplicates,return=minimal" },
        body: JSON.stringify(body)
    });
}

async function setPendingPlan(userId, plan) {
    const existing = await supabase(
        `user_plans?user_id=eq.${encodeURIComponent(userId)}&select=user_id`,
        { method: "GET" }
    );

    if (Array.isArray(existing) && existing.length > 0) {
        await supabase(
            `user_plans?user_id=eq.${encodeURIComponent(userId)}`,
            {
                method: "PATCH",
                headers: { "Prefer": "return=minimal" },
                body: JSON.stringify({
                    pending_plan: plan,
                    pending_at: new Date().toISOString(),
                    updated_at: new Date().toISOString()
                })
            }
        );
    } else {
        await supabase("user_plans", {
            method: "POST",
            headers: { "Prefer": "return=minimal" },
            body: JSON.stringify({
                user_id: userId,
                plan: "FREE",
                pending_plan: plan,
                pending_at: new Date().toISOString(),
                updated_at: new Date().toISOString()
            })
        });
    }
}

/* ===== ADMIN API — rôle vérifié côté serveur ===== */

function roleOf(user) {
    const role = String(user?.app_metadata?.role || "USER").trim().toUpperCase();
    return VALID_ROLES.has(role) ? role : "USER";
}

async function authAdminRequest(path, method = "GET", body = null) {
    const cfg = getSupabaseConfig();
    const response = await fetch(`${cfg.url}/auth/v1/admin/${path}`, {
        method,
        headers: {
            "apikey": cfg.serviceKey,
            "Authorization": `Bearer ${cfg.serviceKey}`,
            "Content-Type": "application/json"
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
        cache: "no-store",
        signal: AbortSignal.timeout(12000)
    });
    const text = await response.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch {}
    if (!response.ok) {
        console.error("[AITHER ADMIN AUTH]", response.status, data?.code || "REQUEST_FAILED");
        throw createError("ADMIN_AUTH_REQUEST_FAILED", 502);
    }
    return data;
}

async function listAdminUsers() {
    const data = await authAdminRequest("users?page=1&per_page=1000");
    return Array.isArray(data?.users) ? data.users : [];
}

async function getAdminDirectory() {
    const [authUsers, profiles, plans] = await Promise.all([
        listAdminUsers(),
        supabase("profiles?select=id,display_name,email,plan,credits_balance,created_at,updated_at&order=created_at.desc"),
        supabase("user_plans?select=user_id,plan,pending_plan,pending_at,updated_at")
    ]);

    const profileMap = new Map((Array.isArray(profiles) ? profiles : []).map(row => [row.id, row]));
    const planMap = new Map((Array.isArray(plans) ? plans : []).map(row => [row.user_id, row]));

    return authUsers.map(user => {
        const profile = profileMap.get(user.id) || {};
        const plan = planMap.get(user.id) || {};
        const email = String(user.email || profile.email || "").toLowerCase();
        return {
            id: user.id,
            email: user.email || profile.email || "",
            display_name: profile.display_name || user.user_metadata?.display_name || "",
            role: roleOf(user),
            plan: VALID_PLANS.has(String(plan.plan || profile.plan || "FREE").toUpperCase())
                ? String(plan.plan || profile.plan || "FREE").toUpperCase()
                : "FREE",
            pending_plan: plan.pending_plan || null,
            credits_balance: Number(profile.credits_balance || 0),
            created_at: user.created_at || profile.created_at || null,
            last_sign_in_at: user.last_sign_in_at || null,
            email_confirmed_at: user.email_confirmed_at || null,
            banned_until: user.banned_until || null
        };
    }).sort((a, b) => String(b.created_at || "").localeCompare(String(a.created_at || "")));
}

function requireUserId(value) {
    if (typeof value !== "string" || !UUID_RE.test(value)) {
        throw createError("INVALID_USER_ID", 400);
    }
    return value;
}

async function handleAdmin(req, res) {
    const user = await authenticate(req);
    if (!user) {
        return res.status(401).json({ success: false, error: "Session invalide." });
    }

    const callerRole = roleOf(user);
    if (!["OWNER", "ADMIN"].includes(callerRole)) {
        return res.status(403).json({ success: false, error: "Accès réservé au personnel AITHER." });
    }

    if (req.method === "GET") {
        const users = await getAdminDirectory();
        return res.status(200).json({
            success: true,
            role: callerRole,
            users,
            totals: {
                users: users.length,
                free: users.filter(item => item.plan === "FREE").length,
                pro: users.filter(item => item.plan === "PRO").length,
                ultra: users.filter(item => item.plan === "ULTRA").length,
                admins: users.filter(item => item.role === "ADMIN").length,
                owners: users.filter(item => item.role === "OWNER").length
            }
        });
    }

    if (req.method !== "POST") {
        res.setHeader("Allow", "GET, POST");
        return res.status(405).json({ success: false, error: "Méthode non autorisée." });
    }

    // Les actions administratives modifient des données sensibles :
    // elles doivent provenir de l'origine AITHER et inclure le Bearer token.
    const originHeader = req.headers.origin;
    const hostHeader = req.headers.host;
    const forwardedProto = String(req.headers["x-forwarded-proto"] || "https").split(",")[0].trim();
    if (!originHeader || !hostHeader) {
        return res.status(403).json({ success: false, error: "Origine de requête non vérifiée." });
    }
    try {
        const origin = new URL(originHeader);
        const expectedProtocol = forwardedProto === "http" ? "http:" : "https:";
        if (origin.host.toLowerCase() !== String(hostHeader).toLowerCase() ||
            origin.protocol !== expectedProtocol) {
            return res.status(403).json({ success: false, error: "Origine de requête refusée." });
        }
    } catch {
        return res.status(403).json({ success: false, error: "Origine de requête invalide." });
    }

    const body = req.body && typeof req.body === "object" ? req.body : {};
    const action = String(body.action || "");
    const targetId = requireUserId(body.userId);
    const users = await listAdminUsers();
    const target = users.find(item => item.id === targetId);
    if (!target) return res.status(404).json({ success: false, error: "Compte introuvable." });

    if (action === "set_plan") {
        const plan = String(body.plan || "").toUpperCase();
        if (!VALID_PLANS.has(plan)) {
            return res.status(400).json({ success: false, error: "Forfait invalide." });
        }
        if (roleOf(target) === "OWNER" && callerRole !== "OWNER") {
            return res.status(403).json({ success: false, error: "Un ADMIN ne peut pas modifier le compte OWNER." });
        }
        await supabase("rpc/admin_set_user_plan", {
            method: "POST",
            body: JSON.stringify({ p_user_id: targetId, p_plan: plan })
        });
        console.info("[AITHER ADMIN AUDIT]", JSON.stringify({
            actor: user.id, actorRole: callerRole, action, target: targetId, plan
        }));
        return res.status(200).json({ success: true, action, userId: targetId, plan });
    }

    if (action === "set_role") {
        if (callerRole !== "OWNER") {
            return res.status(403).json({ success: false, error: "Seul OWNER peut modifier les rôles." });
        }

        const requestedRole = String(body.role || "").toUpperCase();
        if (!VALID_ROLES.has(requestedRole)) {
            return res.status(400).json({ success: false, error: "Rôle invalide." });
        }

        const currentRole = roleOf(target);
        const ownerCount = users.filter(item => roleOf(item) === "OWNER").length;
        if (currentRole === "OWNER" && requestedRole !== "OWNER" && ownerCount <= 1) {
            return res.status(409).json({ success: false, error: "Le dernier OWNER ne peut pas être rétrogradé." });
        }

        const metadata = target.app_metadata && typeof target.app_metadata === "object"
            ? target.app_metadata : {};
        await authAdminRequest(`users/${encodeURIComponent(targetId)}`, "PUT", {
            app_metadata: { ...metadata, role: requestedRole }
        });

        console.info("[AITHER ADMIN AUDIT]", JSON.stringify({
            actor: user.id, actorRole: callerRole, action, target: targetId, role: requestedRole
        }));
        return res.status(200).json({ success: true, action, userId: targetId, role: requestedRole });
    }

    return res.status(400).json({ success: false, error: "Action administrative inconnue." });
}

function isAdminRequest(req) {
    try {
        const url = new URL(req.url || "/", "https://aither.invalid");
        return url.searchParams.get("admin") === "1";
    } catch {
        return false;
    }
}

/* ===== HANDLER ===== */

export default async function handler(req, res) {
    res.setHeader("Cache-Control", "no-store, max-age=0");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");

    try {
        // Réutilise cette fonction existante pour ne pas ajouter une 13e
        // Serverless Function au déploiement Vercel Hobby.
        if (isAdminRequest(req)) {
            return await handleAdmin(req, res);
        }

        if (req.method !== "GET" && req.method !== "POST") {
            res.setHeader("Allow", "GET, POST");
            return res.status(405).json({ success: false, error: "Méthode non autorisée." });
        }

        const user = await authenticate(req);
        if (!user) {
            return res.status(401).json({ success: false, error: "Session invalide." });
        }

        const { plan: currentPlan, pendingPlan } = await getUserPlan(user.id);

        if (req.method === "GET") {
            return res.status(200).json({
                success: true,
                plan: currentPlan,
                pendingPlan: pendingPlan || null
            });
        }

        const body = req.body || {};
        const requested = String(body.plan || "").toUpperCase();

        if (!VALID_PLANS.has(requested)) {
            return res.status(400).json({ success: false, error: "Plan inconnu." });
        }

        if (requested === currentPlan) {
            return res.status(200).json({
                success: true,
                status: "unchanged",
                plan: currentPlan
            });
        }

        if (requested === "FREE") {
            await setUserPlan(user.id, "FREE", true);
            return res.status(200).json({
                success: true,
                status: "activated",
                plan: "FREE"
            });
        }

        const autoActivate = process.env.AITHER_AUTO_ACTIVATE === "1";
        if (autoActivate) {
            await setUserPlan(user.id, requested, true);
            console.warn("[AITHER SUB] AUTO-ACTIVATE:", user.id, "→", requested);
            return res.status(200).json({
                success: true,
                status: "activated",
                plan: requested
            });
        }

        await setPendingPlan(user.id, requested);
        console.log("[AITHER SUB] Pending request:", user.id, "→", requested);

        return res.status(200).json({
            success: true,
            status: "pending",
            plan: requested
        });
    } catch (error) {
        console.error("[AITHER SUB ERROR]", {
            code: error.code || "UNKNOWN",
            status: error.status || 500
        });
        return res.status(error.status || 500).json({
            success: false,
            code: error.code || "BACKEND_ERROR",
            error: error.message || "Erreur interne."
        });
    }
}
