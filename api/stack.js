/* global process */
import { neon } from "@neondatabase/serverless";

export const MAX_STACK_SCORE = 500;
export const PLAYER_NAME_PATTERN = /^[A-Za-z0-9 _.-]{1,16}$/;
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_POSTS = 8;

const postCounts = new Map();

function getClientIp(req) {
  const forwardedFor = req.headers?.["x-forwarded-for"];

  if (typeof forwardedFor === "string" && forwardedFor.trim()) {
    return forwardedFor.split(",")[0].trim();
  }

  return req.socket?.remoteAddress || "unknown";
}

export function resetStackRateLimits() {
  postCounts.clear();
}

function isRateLimited(ip) {
  const now = Date.now();
  const current = postCounts.get(ip);

  if (!current || now > current.resetAt) {
    postCounts.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return false;
  }

  current.count += 1;
  return current.count > RATE_LIMIT_MAX_POSTS;
}

function getSqlClient(customSql) {
  if (typeof customSql === "function") {
    return customSql;
  }

  const databaseUrl = process.env.DATABASE_URL?.trim();

  if (!databaseUrl) {
    return null;
  }

  return neon(databaseUrl);
}

function parseBody(body) {
  if (!body) return {};
  if (typeof body === "object") return body;
  if (typeof body !== "string") return null;

  try {
    return JSON.parse(body);
  } catch {
    return null;
  }
}

export function validateStackScorePayload(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { error: "Invalid request body" };
  }

  const playerName = typeof body.playerName === "string" ? body.playerName.trim().replace(/\s+/g, " ") : "";
  const score = body.score;

  const hasControlCharacter = [...playerName].some((char) => {
    const code = char.charCodeAt(0);
    return code < 32 || code === 127;
  });

  if (!playerName || playerName.length > 16 || hasControlCharacter || !PLAYER_NAME_PATTERN.test(playerName)) {
    return { error: "Invalid player name" };
  }

  if (!Number.isInteger(score) || score < 0 || score > MAX_STACK_SCORE) {
    return { error: "Invalid score" };
  }

  return { playerName, score };
}

function publicLeaderboard(rows = []) {
  return rows.map((row) => ({
    playerName: row.player_name,
    score: Number(row.score),
  }));
}

function sendJson(res, status, body) {
  res.status(status).json(body);
}

async function getLeaderboard(sql) {
  return sql`
    SELECT player_name, score
    FROM stack_scores
    ORDER BY score DESC, created_at ASC
    LIMIT 3
  `;
}

async function insertScore(sql, playerName, score) {
  return sql`
    INSERT INTO stack_scores (player_name, score)
    VALUES (${playerName}, ${score})
  `;
}

export function createStackHandler({ sqlClient } = {}) {
  return async function handler(req, res) {
    res.setHeader("Cache-Control", "no-store");

    if (req.method !== "GET" && req.method !== "POST") {
      return sendJson(res, 405, { error: "Method not allowed" });
    }

    if (req.method === "POST") {
      const body = parseBody(req.body);
      const payload = validateStackScorePayload(body);

      if (payload.error) {
        return sendJson(res, 400, { error: payload.error });
      }

      if (isRateLimited(getClientIp(req))) {
        return sendJson(res, 429, { error: "Too many score submissions. Please try again soon." });
      }

      const sql = getSqlClient(sqlClient);

      if (!sql) {
        console.error("[stack] Neon DATABASE_URL environment variable is missing");
        return sendJson(res, 503, { error: "Leaderboard unavailable" });
      }

      try {
        await insertScore(sql, payload.playerName, payload.score);
      } catch (insertError) {
        console.error("[stack] score insert failed", {
          message: insertError?.message,
          code: insertError?.code,
        });
        return sendJson(res, 502, { error: "Score could not be submitted" });
      }

      try {
        const rows = await getLeaderboard(sql);
        return sendJson(res, 201, { leaderboard: publicLeaderboard(rows) });
      } catch (error) {
        console.error("[stack] leaderboard refresh failed", {
          message: error?.message,
          code: error?.code,
        });
        return sendJson(res, 200, { leaderboard: [] });
      }
    }

    const sql = getSqlClient(sqlClient);

    if (!sql) {
      console.error("[stack] Neon DATABASE_URL environment variable is missing");
      return sendJson(res, 503, { error: "Leaderboard unavailable" });
    }

    try {
      const rows = await getLeaderboard(sql);
      return sendJson(res, 200, { leaderboard: publicLeaderboard(rows) });
    } catch (error) {
      console.error("[stack] leaderboard fetch failed", {
        message: error?.message,
        code: error?.code,
      });
      return sendJson(res, 502, { error: "Leaderboard unavailable" });
    }
  };
}

export default createStackHandler();
