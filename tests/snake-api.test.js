/* global process */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { createSnakeHandler, resetRateLimits } from "../api/snake.js";

function createMockSql(initialRows = [], options = {}) {
  const rows = initialRows.map((row, index) => ({
    id: row.id || `00000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`,
    player_name: row.player_name,
    score: row.score,
    created_at: row.created_at || new Date(1_700_000_000_000 + index * 1000).toISOString(),
  }));
  const queries = [];
  let clock = 1_800_000_000_000;

  async function sql(strings, ...values) {
    const queryText = strings.join("?").replace(/\s+/g, " ").trim();
    queries.push({ queryText, values });

    if (queryText.startsWith("INSERT INTO snake_scores")) {
      if (options.failInsert) {
        const err = new Error("Simulated Neon insert failure");
        err.code = "XX000";
        throw err;
      }

      const [playerName, score] = values;
      clock += 1000;
      rows.push({
        id: `00000000-0000-4000-8000-${String(rows.length + 1).padStart(12, "0")}`,
        player_name: playerName,
        score,
        created_at: new Date(clock).toISOString(),
      });
      return [];
    }

    if (queryText.startsWith("SELECT player_name, score FROM snake_scores")) {
      if (options.failSelect) {
        const err = new Error("Simulated Neon select failure");
        err.code = "08006";
        throw err;
      }

      return [...rows]
        .sort((a, b) => {
          if (b.score !== a.score) return b.score - a.score;
          return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
        })
        .slice(0, 3)
        .map(({ player_name, score }) => ({ player_name, score }));
    }

    throw new Error(`Unexpected SQL query: ${queryText}`);
  }

  sql.rows = rows;
  sql.queries = queries;
  return sql;
}

function createMockReqRes({ method = "GET", body, ip = "127.0.0.1" } = {}) {
  const headers = {};
  const req = {
    method,
    body,
    headers: { "x-forwarded-for": ip },
    socket: { remoteAddress: ip },
  };
  const res = {
    statusCode: 200,
    headers,
    body: null,
    setHeader(name, value) {
      headers[name.toLowerCase()] = value;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };

  return { req, res };
}

test("1. Empty leaderboard returns 200 and empty array", async () => {
  resetRateLimits();
  const mockSql = createMockSql([]);
  const handler = createSnakeHandler({ sqlClient: mockSql });
  const { req, res } = createMockReqRes({ method: "GET" });

  await handler(req, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.headers["cache-control"], "no-store");
  assert.deepEqual(res.body, { leaderboard: [] });
});

test("2. Top 3 ordering returns highest 3 scores in descending order", async () => {
  resetRateLimits();
  const mockSql = createMockSql([
    { player_name: "ALICE", score: 12, created_at: "2026-08-28T10:00:00Z" },
    { player_name: "BOB", score: 25, created_at: "2026-08-28T10:01:00Z" },
    { player_name: "CHARLIE", score: 19, created_at: "2026-08-28T10:02:00Z" },
    { player_name: "DAVE", score: 8, created_at: "2026-08-28T10:03:00Z" },
    { player_name: "EVE", score: 31, created_at: "2026-08-28T10:04:00Z" },
  ]);
  const handler = createSnakeHandler({ sqlClient: mockSql });
  const { req, res } = createMockReqRes({ method: "GET" });

  await handler(req, res);

  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body, {
    leaderboard: [
      { playerName: "EVE", score: 31 },
      { playerName: "BOB", score: 25 },
      { playerName: "CHARLIE", score: 19 },
    ],
  });
});

test("3. Tie-breaking ranks earlier created_at timestamps higher for identical scores", async () => {
  resetRateLimits();
  const mockSql = createMockSql([
    { player_name: "LATE_TIE", score: 22, created_at: "2026-08-28T12:05:00Z" },
    { player_name: "FIRST_TIE", score: 22, created_at: "2026-08-28T12:01:00Z" },
    { player_name: "MID_TIE", score: 22, created_at: "2026-08-28T12:03:00Z" },
    { player_name: "FOURTH_TIE", score: 22, created_at: "2026-08-28T12:09:00Z" },
  ]);
  const handler = createSnakeHandler({ sqlClient: mockSql });
  const { req, res } = createMockReqRes({ method: "GET" });

  await handler(req, res);

  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body, {
    leaderboard: [
      { playerName: "FIRST_TIE", score: 22 },
      { playerName: "MID_TIE", score: 22 },
      { playerName: "LATE_TIE", score: 22 },
    ],
  });
});

test("4. Valid insertion uses parameterized SQL and returns 201 with updated Top 3", async () => {
  resetRateLimits();
  const mockSql = createMockSql([
    { player_name: "KHEN", score: 20, created_at: "2026-08-28T10:00:00Z" },
    { player_name: "JOSH", score: 15, created_at: "2026-08-28T10:01:00Z" },
  ]);
  const handler = createSnakeHandler({ sqlClient: mockSql });
  const { req, res } = createMockReqRes({
    method: "POST",
    body: { playerName: "  VERSON_01  ", score: 24 },
  });

  await handler(req, res);

  assert.equal(res.statusCode, 201);
  assert.deepEqual(mockSql.queries[0].values, ["VERSON_01", 24]);
  assert.deepEqual(res.body, {
    leaderboard: [
      { playerName: "VERSON_01", score: 24 },
      { playerName: "KHEN", score: 20 },
      { playerName: "JOSH", score: 15 },
    ],
  });
});

test("5. Invalid submissions return 400 without executing database queries", async () => {
  resetRateLimits();
  const mockSql = createMockSql([]);
  const handler = createSnakeHandler({ sqlClient: mockSql });

  const invalidPayloads = [
    { body: "not-json", expectedError: "Invalid request body" },
    { body: [], expectedError: "Invalid request body" },
    { body: { playerName: "", score: 10 }, expectedError: "Invalid player name" },
    { body: { playerName: "NAME_TOO_LONG_12345", score: 10 }, expectedError: "Invalid player name" },
    { body: { playerName: "BAD<SCRIPT>", score: 10 }, expectedError: "Invalid player name" },
    { body: { playerName: "BAD\u0007CTRL", score: 10 }, expectedError: "Invalid player name" },
    { body: { playerName: "VALID", score: -1 }, expectedError: "Invalid score" },
    { body: { playerName: "VALID", score: 401 }, expectedError: "Invalid score" },
    { body: { playerName: "VALID", score: 12.5 }, expectedError: "Invalid score" },
    { body: { playerName: "VALID", score: "15" }, expectedError: "Invalid score" },
  ];

  for (const item of invalidPayloads) {
    const { req, res } = createMockReqRes({ method: "POST", body: item.body });
    await handler(req, res);
    assert.equal(res.statusCode, 400);
    assert.deepEqual(res.body, { error: item.expectedError });
  }

  assert.equal(mockSql.queries.length, 0);
});

test("6. Missing DATABASE_URL returns 503 Leaderboard unavailable", async () => {
  resetRateLimits();
  const previousDatabaseUrl = process.env.DATABASE_URL;
  delete process.env.DATABASE_URL;

  try {
    const handler = createSnakeHandler();

    const getCall = createMockReqRes({ method: "GET" });
    await handler(getCall.req, getCall.res);
    assert.equal(getCall.res.statusCode, 503);
    assert.deepEqual(getCall.res.body, { error: "Leaderboard unavailable" });

    const postCall = createMockReqRes({
      method: "POST",
      body: { playerName: "KHEN", score: 10 },
    });
    await handler(postCall.req, postCall.res);
    assert.equal(postCall.res.statusCode, 503);
    assert.deepEqual(postCall.res.body, { error: "Leaderboard unavailable" });
  } finally {
    if (previousDatabaseUrl !== undefined) {
      process.env.DATABASE_URL = previousDatabaseUrl;
    }
  }
});

test("7. Database errors return 502 on GET/INSERT failure and 200 empty array on refresh failure", async () => {
  resetRateLimits();

  // GET failure -> 502
  const failGetHandler = createSnakeHandler({
    sqlClient: createMockSql([], { failSelect: true }),
  });
  const getCall = createMockReqRes({ method: "GET" });
  await failGetHandler(getCall.req, getCall.res);
  assert.equal(getCall.res.statusCode, 502);
  assert.deepEqual(getCall.res.body, { error: "Leaderboard unavailable" });

  // POST insert failure -> 502
  const failInsertHandler = createSnakeHandler({
    sqlClient: createMockSql([], { failInsert: true }),
  });
  const insertCall = createMockReqRes({
    method: "POST",
    body: { playerName: "KHEN", score: 10 },
  });
  await failInsertHandler(insertCall.req, insertCall.res);
  assert.equal(insertCall.res.statusCode, 502);
  assert.deepEqual(insertCall.res.body, { error: "Score could not be submitted" });

  // POST insert succeeds, refresh select fails -> 200 { leaderboard: [] }
  const failRefreshHandler = createSnakeHandler({
    sqlClient: createMockSql([], { failSelect: true }),
  });
  const refreshCall = createMockReqRes({
    method: "POST",
    body: { playerName: "KHEN", score: 10 },
  });
  await failRefreshHandler(refreshCall.req, refreshCall.res);
  assert.equal(refreshCall.res.statusCode, 200);
  assert.deepEqual(refreshCall.res.body, { leaderboard: [] });
});

test("8. HTTP method restrictions and POST rate limiting return 405 and 429", async () => {
  resetRateLimits();
  const mockSql = createMockSql([]);
  const handler = createSnakeHandler({ sqlClient: mockSql });

  const putCall = createMockReqRes({ method: "PUT" });
  await handler(putCall.req, putCall.res);
  assert.equal(putCall.res.statusCode, 405);
  assert.deepEqual(putCall.res.body, { error: "Method not allowed" });

  for (let i = 1; i <= 8; i += 1) {
    const postCall = createMockReqRes({
      method: "POST",
      ip: "203.0.113.50",
      body: { playerName: `P${i}`, score: i },
    });
    await handler(postCall.req, postCall.res);
    assert.equal(postCall.res.statusCode, 201);
  }

  const ninthCall = createMockReqRes({
    method: "POST",
    ip: "203.0.113.50",
    body: { playerName: "P9", score: 9 },
  });
  await handler(ninthCall.req, ninthCall.res);
  assert.equal(ninthCall.res.statusCode, 429);
  assert.deepEqual(ninthCall.res.body, {
    error: "Too many score submissions. Please try again soon.",
  });
});

test("9. Browser bundle safety: no DATABASE_URL or SUPABASE secrets referenced in src/", () => {
  const srcDir = path.resolve("src");
  const stack = [srcDir];

  while (stack.length > 0) {
    const current = stack.pop();
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const fullPath = path.join(current, entry.name);
      if (entry.isDirectory()) {
        stack.push(fullPath);
      } else if (/\.(js|jsx|ts|tsx)$/.test(entry.name)) {
        const content = fs.readFileSync(fullPath, "utf8");
        assert.equal(content.includes("DATABASE_URL"), false, `DATABASE_URL found in ${fullPath}`);
        assert.equal(content.includes("SUPABASE_SECRET_KEY"), false, `SUPABASE_SECRET_KEY found in ${fullPath}`);
        assert.equal(content.includes("VITE_DATABASE_URL"), false, `VITE_DATABASE_URL found in ${fullPath}`);
      }
    }
  }
});
