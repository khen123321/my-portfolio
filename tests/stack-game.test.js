/* global process */
import assert from "node:assert/strict";
import test from "node:test";
import { createStackHandler, resetStackRateLimits } from "../api/stack.js";
import {
  BASE_SPEED,
  BLOCK_HEIGHT,
  calculatePlacement,
  createInitialGameState,
  dropActiveBlock,
  getBlockSpeed,
  INITIAL_BLOCK_WIDTH,
  MAX_SPEED,
  PERFECT_TOLERANCE,
  STAGE_PADDING,
  STAGE_WIDTH,
  startNewRound,
  stepGameFrame,
  stepMovingBlock,
} from "../src/games/stackEngine.js";
import {
  isGameplayPaused,
  resolveStartGameIntent,
} from "../src/games/stackUiFlow.js";

function createMockStackSql(initialRows = [], options = {}) {
  const rows = initialRows.map((row, index) => ({
    id: row.id || `00000000-0000-4000-9000-${String(index + 1).padStart(12, "0")}`,
    player_name: row.player_name,
    score: row.score,
    created_at: row.created_at || new Date(1_700_000_000_000 + index * 1000).toISOString(),
  }));
  const queries = [];
  let clock = 1_800_000_000_000;

  async function sql(strings, ...values) {
    const queryText = strings.join("?").replace(/\s+/g, " ").trim();
    queries.push({ queryText, values });

    if (queryText.startsWith("INSERT INTO stack_scores")) {
      if (options.failInsert) {
        const err = new Error("Simulated Neon stack insert failure");
        err.code = "XX000";
        throw err;
      }

      const [playerName, score] = values;
      clock += 1000;
      rows.push({
        id: `00000000-0000-4000-9000-${String(rows.length + 1).padStart(12, "0")}`,
        player_name: playerName,
        score,
        created_at: new Date(clock).toISOString(),
      });
      return [];
    }

    if (queryText.startsWith("SELECT player_name, score FROM stack_scores")) {
      if (options.failSelect) {
        const err = new Error("Simulated Neon stack select failure");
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

test("1. Block movement: moves horizontally and bounces cleanly at stage bounds", () => {
  const round = startNewRound();
  const initialX = round.movingBlock.x;
  assert.equal(initialX, STAGE_PADDING);
  assert.equal(round.movingBlock.direction, 1);

  const movedRight = stepMovingBlock(round.movingBlock, 0.25);
  assert.equal(movedRight.x > initialX, true);
  assert.equal(movedRight.direction, 1);

  // Step past the right boundary to verify bounce reversal
  const maxX = STAGE_WIDTH - STAGE_PADDING - round.movingBlock.width;
  const nearRightEdge = { ...round.movingBlock, x: maxX - 5, direction: 1, speed: 100 };
  const bouncedLeft = stepMovingBlock(nearRightEdge, 0.2);
  assert.equal(bouncedLeft.direction, -1);
  assert.equal(bouncedLeft.x <= maxX, true);

  // Step past the left boundary to verify bounce reversal back to +1
  const nearLeftEdge = { ...round.movingBlock, x: STAGE_PADDING + 4, direction: -1, speed: 100 };
  const bouncedRight = stepMovingBlock(nearLeftEdge, 0.2);
  assert.equal(bouncedRight.direction, 1);
  assert.equal(bouncedRight.x >= STAGE_PADDING, true);
});

test("2. Overlap calculation & overhang trimming: trims overhanging portion and spawns narrower next block", () => {
  const target = { x: 100, width: 160, level: 0 };
  const movingRightOverhang = { x: 140, width: 160, level: 1 };

  const placement = calculatePlacement(movingRightOverhang, target);
  assert.equal(placement.outcome, "trimmed");
  assert.equal(placement.placedX, 140);
  assert.equal(placement.placedWidth, 120);
  assert.deepEqual(placement.overhang, {
    x: 260,
    width: 40,
    side: "right",
  });

  // Left overhang test
  const movingLeftOverhang = { x: 70, width: 160, level: 1 };
  const leftPlacement = calculatePlacement(movingLeftOverhang, target);
  assert.equal(leftPlacement.outcome, "trimmed");
  assert.equal(leftPlacement.placedX, 100);
  assert.equal(leftPlacement.placedWidth, 130);
  assert.deepEqual(leftPlacement.overhang, {
    x: 70,
    width: 30,
    side: "left",
  });
});

test("3. Perfect alignment: snaps within tolerance, preserves full block width, and records perfect notice", () => {
  let state = startNewRound();
  const baseBlock = state.stack[0];

  // Position moving block within PERFECT_TOLERANCE of baseBlock.x
  state = {
    ...state,
    movingBlock: {
      ...state.movingBlock,
      x: baseBlock.x + PERFECT_TOLERANCE - 0.5,
    },
  };

  const afterDrop = dropActiveBlock(state, 1000);
  assert.equal(afterDrop.status, "playing");
  assert.equal(afterDrop.score, 1);
  assert.equal(afterDrop.streak, 1);
  assert.equal(afterDrop.lastOutcome, "perfect");

  const topBlock = afterDrop.stack[afterDrop.stack.length - 1];
  assert.equal(topBlock.x, baseBlock.x);
  assert.equal(topBlock.width, INITIAL_BLOCK_WIDTH);
  assert.equal(afterDrop.debris.length, 0);
  assert.equal(Boolean(afterDrop.perfectNotice), true);
});

test("4. No-overlap game over: triggers game-over state and spawns falling miss debris", () => {
  let state = startNewRound();
  const baseBlock = state.stack[0];

  // Position completely outside the base block's horizontal span
  state = {
    ...state,
    movingBlock: {
      ...state.movingBlock,
      x: baseBlock.x + baseBlock.width + 12,
    },
  };

  const afterMiss = dropActiveBlock(state, 2000);
  assert.equal(afterMiss.status, "game-over");
  assert.equal(afterMiss.score, 0);
  assert.equal(afterMiss.movingBlock, null);
  assert.equal(afterMiss.lastOutcome, "miss");
  assert.equal(afterMiss.debris.length, 1);
});

test("5. Score incrementing, camera progression, and restart behavior", () => {
  let state = startNewRound();

  for (let i = 1; i <= 7; i += 1) {
    const topBlock = state.stack[state.stack.length - 1];
    state = {
      ...state,
      movingBlock: {
        ...state.movingBlock,
        x: topBlock.x + 10, // trimmed by 10px each drop
      },
    };
    state = dropActiveBlock(state, 1000 + i * 100);
    assert.equal(state.score, i);
    assert.equal(state.stack.length, i + 1);
  }

  // Camera target shifts upward once tower exceeds visible threshold (5 blocks)
  assert.equal(state.targetCameraY > 0, true);
  const stepped = stepGameFrame(state, 0.05);
  assert.equal(stepped.cameraY > 0, true);
  assert.equal(stepped.stack[stepped.stack.length - 1].width, INITIAL_BLOCK_WIDTH - 70);

  // Restart resets score, tower, debris, and camera
  const restarted = startNewRound();
  assert.equal(restarted.status, "playing");
  assert.equal(restarted.score, 0);
  assert.equal(restarted.stack.length, 1);
  assert.equal(restarted.stack[0].width, INITIAL_BLOCK_WIDTH);
  assert.equal(restarted.cameraY, 0);
  assert.equal(restarted.targetCameraY, 0);

  const idleReset = createInitialGameState();
  assert.equal(idleReset.status, "idle");
  assert.equal(idleReset.score, 0);
  assert.equal(BLOCK_HEIGHT > 0, true);
});

test("6. Difficulty progression: speed increases progressively with score and caps at MAX_SPEED", () => {
  const speed0 = getBlockSpeed(0);
  const speed5 = getBlockSpeed(5);
  const speed15 = getBlockSpeed(15);
  const speed999 = getBlockSpeed(999);

  assert.equal(speed0, BASE_SPEED);
  assert.equal(speed5 > speed0, true);
  assert.equal(speed15 > speed5, true);
  assert.equal(speed999, MAX_SPEED);
});

test("7. /api/stack leaderboard ordering and tie-breaking by created_at ASC", async () => {
  resetStackRateLimits();
  const mockSql = createMockStackSql([
    { player_name: "PixelPro", score: 37, created_at: "2026-11-29T01:00:00Z" },
    { player_name: "LateTie", score: 32, created_at: "2026-11-29T01:05:00Z" },
    { player_name: "DevKhen", score: 32, created_at: "2026-11-29T01:02:00Z" },
    { player_name: "CodeCat", score: 28, created_at: "2026-11-29T01:03:00Z" },
  ]);
  const handler = createStackHandler({ sqlClient: mockSql });

  const { req, res } = createMockReqRes({ method: "GET" });
  await handler(req, res);

  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body, {
    leaderboard: [
      { playerName: "PixelPro", score: 37 },
      { playerName: "DevKhen", score: 32 },
      { playerName: "LateTie", score: 32 },
    ],
  });

  // Valid insertion updates Top 3
  const postCall = createMockReqRes({
    method: "POST",
    body: { playerName: "TowerMaster", score: 41 },
  });
  await handler(postCall.req, postCall.res);
  assert.equal(postCall.res.statusCode, 201);
  assert.deepEqual(postCall.res.body, {
    leaderboard: [
      { playerName: "TowerMaster", score: 41 },
      { playerName: "PixelPro", score: 37 },
      { playerName: "DevKhen", score: 32 },
    ],
  });
});

test("8. /api/stack invalid score and player name rejection (400)", async () => {
  resetStackRateLimits();
  const mockSql = createMockStackSql([]);
  const handler = createStackHandler({ sqlClient: mockSql });

  const invalidCases = [
    { body: "invalid-json", error: "Invalid request body" },
    { body: { playerName: "", score: 12 }, error: "Invalid player name" },
    { body: { playerName: "TOO_LONG_NAME_12345", score: 12 }, error: "Invalid player name" },
    { body: { playerName: "BAD<XSS>", score: 12 }, error: "Invalid player name" },
    { body: { playerName: "PixelPro", score: -1 }, error: "Invalid score" },
    { body: { playerName: "PixelPro", score: 501 }, error: "Invalid score" },
    { body: { playerName: "PixelPro", score: 4.5 }, error: "Invalid score" },
  ];

  for (const item of invalidCases) {
    const { req, res } = createMockReqRes({ method: "POST", body: item.body });
    await handler(req, res);
    assert.equal(res.statusCode, 400);
    assert.deepEqual(res.body, { error: item.error });
  }

  assert.equal(mockSql.queries.length, 0);
});

test("9. /api/stack missing DATABASE_URL (503) and database error handling (502/200)", async () => {
  resetStackRateLimits();
  const previousDatabaseUrl = process.env.DATABASE_URL;
  delete process.env.DATABASE_URL;

  try {
    const unconfiguredHandler = createStackHandler();
    const getCall = createMockReqRes({ method: "GET" });
    await unconfiguredHandler(getCall.req, getCall.res);
    assert.equal(getCall.res.statusCode, 503);
    assert.deepEqual(getCall.res.body, { error: "Leaderboard unavailable" });
  } finally {
    if (previousDatabaseUrl !== undefined) {
      process.env.DATABASE_URL = previousDatabaseUrl;
    }
  }

  // Simulated GET DB failure -> 502
  const failSelectHandler = createStackHandler({
    sqlClient: createMockStackSql([], { failSelect: true }),
  });
  const failGetCall = createMockReqRes({ method: "GET" });
  await failSelectHandler(failGetCall.req, failGetCall.res);
  assert.equal(failGetCall.res.statusCode, 502);
  assert.deepEqual(failGetCall.res.body, { error: "Leaderboard unavailable" });

  // Simulated POST insert failure -> 502
  const failInsertHandler = createStackHandler({
    sqlClient: createMockStackSql([], { failInsert: true }),
  });
  const failPostCall = createMockReqRes({
    method: "POST",
    body: { playerName: "PixelPro", score: 15 },
  });
  await failInsertHandler(failPostCall.req, failPostCall.res);
  assert.equal(failPostCall.res.statusCode, 502);
  assert.deepEqual(failPostCall.res.body, { error: "Score could not be submitted" });
});

test("10. Animated drop lifecycle: prevents duplicate input during descent, triggers landingImpact, particles, and cleans up", () => {
  let state = startNewRound(1000);
  const baseBlock = state.stack[0];

  // Align within perfect tolerance and trigger an animated (non-instant) drop
  state = {
    ...state,
    movingBlock: {
      ...state.movingBlock,
      x: baseBlock.x + 1,
    },
  };

  const droppingState = dropActiveBlock(state, 1050, { instant: false });
  assert.equal(droppingState.status, "playing");
  assert.equal(droppingState.score, 0); // Score does not increment until block touches the tower
  assert.equal(droppingState.movingBlock, null);
  assert.equal(Boolean(droppingState.droppingBlock), true);

  // Duplicate drop input while a block is descending must be ignored
  const duplicateDropAttempt = dropActiveBlock(droppingState, 1060, { instant: false });
  assert.equal(duplicateDropAttempt, droppingState);

  // Advance halfway through the 115ms drop (60ms)
  const midDrop = stepGameFrame(droppingState, 0.06, { nowMs: 1110 });
  assert.equal(Boolean(midDrop.droppingBlock), true);
  assert.equal(midDrop.droppingBlock.progress > 0 && midDrop.droppingBlock.progress < 1, true);

  // Advance past the end of the 115ms drop (another 64ms -> total 124ms)
  const landedState = stepGameFrame(midDrop, 0.064, { nowMs: 1174 });
  assert.equal(landedState.droppingBlock, null);
  assert.equal(landedState.score, 1);
  assert.equal(landedState.stack.length, 2);
  assert.equal(Boolean(landedState.movingBlock), true);
  assert.equal(Boolean(landedState.landingImpact), true);
  assert.equal(landedState.landingImpact.isPerfect, true);
  assert.equal(landedState.particles.length > 0, true);

  // Step frames until landingImpact and particles expire cleanly (no memory leaks)
  let settledState = landedState;
  for (let i = 0; i < 20; i += 1) {
    settledState = stepGameFrame(settledState, 0.05, { nowMs: 1200 + i * 50 });
  }
  assert.equal(settledState.landingImpact, null);
  assert.equal(settledState.particles.length, 0);
  assert.equal(settledState.perfectNotice, null);
});

test("11. Onboarding & modal flow: validates nickname before onboarding, skips guide after acknowledgement, and pauses safely during modals", () => {
  // Invalid nickname rejected before onboarding opens
  const invalidIntent = resolveStartGameIntent({
    playerName: "   ",
    hasSeenTutorial: false,
  });
  assert.equal(invalidIntent.action, "invalid_name");
  assert.equal(Boolean(invalidIntent.error), true);

  // First-time valid nickname triggers onboarding guide instead of immediate start
  const firstStart = resolveStartGameIntent({
    playerName: "  PixelPro  ",
    hasSeenTutorial: false,
  });
  assert.equal(firstStart.action, "open_onboarding");
  assert.equal(firstStart.cleanedName, "PixelPro");
  assert.equal(firstStart.error, "");

  // Subsequent starts after session tutorial acknowledgement start immediately
  const repeatStart = resolveStartGameIntent({
    playerName: "PixelPro",
    hasSeenTutorial: true,
  });
  assert.equal(repeatStart.action, "start_immediately");
  assert.equal(repeatStart.cleanedName, "PixelPro");

  // Gameplay pauses safely when any modal is open during active play
  assert.equal(
    isGameplayPaused({ status: "playing", activeModal: { type: "guide", mode: "manual" } }),
    true,
  );
  assert.equal(
    isGameplayPaused({ status: "playing", activeModal: { type: "leaderboard" } }),
    true,
  );
  assert.equal(
    isGameplayPaused({ status: "playing", activeModal: null }),
    false,
  );
  assert.equal(
    isGameplayPaused({ status: "idle", activeModal: { type: "guide", mode: "onboarding" } }),
    false,
  );

  // Zero-dt frame step while paused preserves exact moving block position
  const activeRound = startNewRound(5000);
  const movedOnce = stepGameFrame(activeRound, 0.25, { nowMs: 5250 });
  const xBeforePause = movedOnce.movingBlock.x;
  const pausedStep = stepGameFrame(movedOnce, 0, { nowMs: 8000 });
  assert.equal(pausedStep.movingBlock.x, xBeforePause);
  assert.equal(pausedStep.score, movedOnce.score);
});
