
"use strict";

const { timingSafeEqual } = require("crypto");

const TIME_ZONE = "America/Santo_Domingo";
const PAGE_SIZE = 1000;

function json(res, status, data) {
  res.status(status).json(data);
}

function isAuthorized(req) {
  const expected = process.env.AITHER_STATS_ADMIN_TOKEN;
  const authorization = req.headers.authorization || "";
  const supplied = authorization.startsWith("Bearer ")
    ? authorization.slice(7)
    : "";

  if (!expected || !supplied) return false;

  const a = Buffer.from(expected);
  const b = Buffer.from(supplied);

  return a.length === b.length && timingSafeEqual(a, b);
}

function localDateKey(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(date);

  const values = {};
  for (const part of parts) values[part.type] = part.value;

  return `${values.year}-${values.month}-${values.day}`;
}

function addDays(dateKey, amount) {
  const date = new Date(`${dateKey}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
}

function localMidnightUtc(dateKey) {
  // Dominican Republic: UTC-4
  return `${dateKey}T04:00:00.000Z`;
}

function dateKeyInTimezone(value) {
  return localDateKey(new Date(value));
}

async function supabaseRequest(path, options = {}) {
  const base = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!base || !key) {
    throw new Error("Configuration Supabase serveur manquante.");
  }

  const response = await fetch(
    `${base.replace(/\/$/, "")}/rest/v1/${path}`,
    {
      ...options,
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        ...options.headers
      }
    }
  );

  if (!response.ok) {
    const details = await response.text();
    throw new Error(
      `Erreur Supabase (${response.status}): ${details.slice(0, 300)}`
    );
  }

  return response;
}

async function countRows(table) {
  const response = await supabaseRequest(
    `${table}?select=id`,
    {
      method: "HEAD",
      headers: { Prefer: "count=exact" }
    }
  );

  const range = response.headers.get("content-range") || "";
  const match = range.match(/\/(\d+)$/);

  return match ? Number(match[1]) : null;
}

async function fetchRows(table, query) {
  const rows = [];
  let offset = 0;

  while (true) {
    const params = new URLSearchParams(query);
    params.set("limit", String(PAGE_SIZE));

    const response = await supabaseRequest(
      `${table}?${params.toString()}`,
      {
        method: "GET",
        headers: {
          Range: `${offset}-${offset + PAGE_SIZE - 1}`,
          "Range-Unit": "items"
        }
      }
    );

    const batch = await response.json();

    if (!Array.isArray(batch)) {
      throw new Error(`Réponse inattendue pour ${table}.`);
    }

    rows.push(...batch);

    if (batch.length < PAGE_SIZE) break;

    offset += PAGE_SIZE;
  }

  return rows;
}

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader(
    "Access-Control-Allow-Headers",
    "Content-Type, Authorization"
  );

  if (req.method === "OPTIONS") {
    return res.status(204).end();
  }

  if (req.method !== "POST") {
    return json(res, 405, {
      success: false,
      error: "Méthode non autorisée."
    });
  }

  if (!isAuthorized(req)) {
    return json(res, 401, {
      success: false,
      error: "Accès administrateur refusé."
    });
  }

  try {
    const today = localDateKey();
    const weekStart = addDays(today, -6);
    const weekStartUtc = localMidnightUtc(weekStart);

    const [
      totalAppUsers,
      totalConversations,
      recentProfiles,
      recentMessages
    ] = await Promise.all([
      countRows("profiles"),
      countRows("conversations"),

      fetchRows("profiles", {
        select: "created_at",
        created_at: `gte.${weekStartUtc}`,
        order: "created_at.asc"
      }),

      fetchRows("messages", {
        select: "created_at,user_id",
        role: "eq.user",
        created_at: `gte.${weekStartUtc}`,
        order: "created_at.asc"
      })
    ]);

    const newUsersByDay = {};
    const messagesByDay = {};
    const activeUsersToday = new Set();

    for (let i = 0; i < 7; i++) {
      const key = addDays(weekStart, i);
      newUsersByDay[key] = 0;
      messagesByDay[key] = 0;
    }

    for (const profile of recentProfiles) {
      const key = dateKeyInTimezone(profile.created_at);
      if (Object.prototype.hasOwnProperty.call(newUsersByDay, key)) {
        newUsersByDay[key]++;
      }
    }

    for (const message of recentMessages) {
      const key = dateKeyInTimezone(message.created_at);

      if (Object.prototype.hasOwnProperty.call(messagesByDay, key)) {
        messagesByDay[key]++;
      }

      if (key === today && message.user_id) {
        activeUsersToday.add(message.user_id);
      }
    }

    const days = Object.keys(messagesByDay).map(key => ({
      date: key,
      messages: messagesByDay[key],
      newUsers: newUsersByDay[key]
    }));

    const newAppToday = newUsersByDay[today] || 0;
    const newAppWeek = Object.values(newUsersByDay)
      .reduce((sum, value) => sum + value, 0);

    const appToday = messagesByDay[today] || 0;

    return json(res, 200, {
      success: true,
      source: "supabase",
      timeZone: TIME_ZONE,
      updatedAt: new Date().toISOString(),

      totalAppUsers,
      totalConversations,

      newAppToday,
      newAppWeek,

      appToday,
      messagesToday: appToday,
      activeAppUsersToday: activeUsersToday.size,

      onlineAppUsers: null,
      appOnline: true,

      days
    });

  } catch (error) {
    console.error("AITHER ADMIN STATS:", error.message);

    return json(res, 500, {
      success: false,
      error: "Impossible de récupérer les statistiques AITHER."
    });
  }
};
