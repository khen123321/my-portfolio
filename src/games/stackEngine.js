export const STAGE_WIDTH = 360;
export const STAGE_HEIGHT = 400;
export const GROUND_HEIGHT = 38;
export const BLOCK_HEIGHT = 24;
export const INITIAL_BLOCK_WIDTH = 160;
export const MIN_BLOCK_WIDTH = 8;
export const STAGE_PADDING = 18;
export const PERFECT_TOLERANCE = 4.5;
export const BASE_SPEED = 128; // px per second at score 0
export const MAX_SPEED = 320; // px per second ceiling
export const SPEED_INCREMENT = 6.5; // progressive speed increase per stacked block
export const DROP_GAP = 42; // vertical distance above the top stacked block while moving
export const VISIBLE_ROWS_THRESHOLD = 5;

export const DROP_DURATION_SEC = 0.115; // 115ms crisp vertical descent
export const IMPACT_DURATION_SEC = 0.11; // 110ms landing squash/flash settle
export const INTRO_DURATION_SEC = 0.42; // 420ms READY -> GO! intro banner
export const MAX_DEBRIS_PIECES = 12;
export const MAX_PARTICLES = 40;

const TEXTURE_PATTERNS = ["dots", "checker", "hatch", "sparse"];

export function getBlockTexture(levelIndex) {
  return TEXTURE_PATTERNS[Math.abs(levelIndex) % TEXTURE_PATTERNS.length];
}

export function getBlockSpeed(score) {
  const safeScore = Math.max(0, Number(score) || 0);
  const progressive = BASE_SPEED + safeScore * SPEED_INCREMENT;
  return Math.min(MAX_SPEED, progressive);
}

export function getTargetCameraY(stackCount) {
  const extraRows = Math.max(0, stackCount - VISIBLE_ROWS_THRESHOLD);
  return extraRows * BLOCK_HEIGHT;
}

export function createBaseBlock() {
  const x = Math.round((STAGE_WIDTH - INITIAL_BLOCK_WIDTH) / 2);
  return {
    index: 0,
    x,
    width: INITIAL_BLOCK_WIDTH,
    level: 0,
    texture: getBlockTexture(0),
    isBase: true,
  };
}

export function spawnMovingBlock(topBlock, score = 0) {
  const level = topBlock.level + 1;
  const width = topBlock.width;
  const spawnFromLeft = level % 2 === 1;
  const minX = STAGE_PADDING;
  const maxX = STAGE_WIDTH - STAGE_PADDING - width;
  const startX = spawnFromLeft ? minX : Math.max(minX, maxX);

  return {
    x: startX,
    width,
    level,
    direction: spawnFromLeft ? 1 : -1,
    speed: getBlockSpeed(score),
    texture: getBlockTexture(level),
    entryProgress: 0,
  };
}

function createTrimParticles(cutX, level, side, count = 7) {
  const dir = side === "left" ? -1 : 1;
  const particles = [];

  for (let i = 0; i < count; i += 1) {
    const spread = (i + 1) / count;
    particles.push({
      kind: "crumb",
      x: cutX + dir * (1 + (i % 3) * 2),
      level,
      offsetY: (i % 3) * 5,
      vx: dir * (22 + spread * 54),
      vy: -(24 + (i % 4) * 18),
      size: i % 2 === 0 ? 3 : 2,
      alpha: 1,
      life: 0,
      maxLife: 0.42 + (i % 3) * 0.08,
    });
  }

  return particles;
}

function createPerfectSparkles(placedBlock, streak = 1) {
  const count = Math.min(18, 8 + streak * 2);
  const particles = [];

  for (let i = 0; i < count; i += 1) {
    const ratio = count > 1 ? i / (count - 1) : 0.5;
    const x = placedBlock.x - 4 + ratio * (placedBlock.width + 8);
    const angleBias = (ratio - 0.5) * 85;
    particles.push({
      kind: i % 3 === 0 ? "cross" : "pixel",
      x,
      level: placedBlock.level,
      offsetY: -2 - (i % 3) * 3,
      vx: angleBias,
      vy: -(38 + (i % 4) * 18 + Math.min(28, streak * 5)),
      size: i % 3 === 0 ? 4 : 2,
      alpha: 1,
      life: 0,
      maxLife: 0.52 + (i % 3) * 0.1,
    });
  }

  return particles;
}

export function createInitialGameState() {
  const baseBlock = createBaseBlock();
  return {
    status: "idle", // "idle" | "playing" | "game-over"
    score: 0,
    streak: 0,
    stack: [baseBlock],
    movingBlock: spawnMovingBlock(baseBlock, 0),
    droppingBlock: null,
    landingImpact: null,
    debris: [],
    particles: [],
    perfectNotice: null,
    introBanner: null,
    shakeTime: 0,
    shakeMagnitude: 0,
    cameraY: 0,
    targetCameraY: 0,
    lastOutcome: null,
  };
}

export function startNewRound(nowMs = Date.now()) {
  const baseBlock = createBaseBlock();
  return {
    status: "playing",
    score: 0,
    streak: 0,
    stack: [baseBlock],
    movingBlock: spawnMovingBlock(baseBlock, 0),
    droppingBlock: null,
    landingImpact: null,
    debris: [],
    particles: [],
    perfectNotice: null,
    introBanner: {
      createdAt: nowMs,
      durationSec: INTRO_DURATION_SEC,
      elapsedSec: 0,
    },
    shakeTime: 0,
    shakeMagnitude: 0,
    cameraY: 0,
    targetCameraY: 0,
    lastOutcome: null,
  };
}

export function stepMovingBlock(movingBlock, dtSeconds) {
  if (!movingBlock || dtSeconds <= 0) return movingBlock;

  const minX = STAGE_PADDING;
  const maxX = Math.max(minX, STAGE_WIDTH - STAGE_PADDING - movingBlock.width);
  const nextEntryProgress = Math.min(1, (movingBlock.entryProgress ?? 1) + dtSeconds * 6.5);

  if (maxX <= minX) {
    return { ...movingBlock, x: minX, entryProgress: nextEntryProgress };
  }

  let nextX = movingBlock.x + movingBlock.direction * movingBlock.speed * dtSeconds;
  let nextDirection = movingBlock.direction;

  if (nextX >= maxX) {
    const overshoot = nextX - maxX;
    nextX = Math.max(minX, maxX - overshoot);
    nextDirection = -1;
  } else if (nextX <= minX) {
    const overshoot = minX - nextX;
    nextX = Math.min(maxX, minX + overshoot);
    nextDirection = 1;
  }

  return {
    ...movingBlock,
    x: nextX,
    direction: nextDirection,
    entryProgress: nextEntryProgress,
  };
}

export function calculatePlacement(movingBlock, targetBlock, tolerance = PERFECT_TOLERANCE) {
  const delta = movingBlock.x - targetBlock.x;
  const absDelta = Math.abs(delta);

  if (absDelta <= tolerance) {
    return {
      outcome: "perfect",
      placedX: targetBlock.x,
      placedWidth: targetBlock.width,
      overhang: null,
      delta: 0,
    };
  }

  const overlapLeft = Math.max(movingBlock.x, targetBlock.x);
  const overlapRight = Math.min(
    movingBlock.x + movingBlock.width,
    targetBlock.x + targetBlock.width,
  );
  const overlapWidth = overlapRight - overlapLeft;

  if (overlapWidth <= 0 || overlapWidth < MIN_BLOCK_WIDTH) {
    return {
      outcome: "miss",
      placedX: null,
      placedWidth: 0,
      overhang: {
        x: movingBlock.x,
        width: movingBlock.width,
        side: delta < 0 ? "left" : "right",
      },
      delta,
    };
  }

  const isLeftOverhang = movingBlock.x < targetBlock.x;
  const overhangX = isLeftOverhang ? movingBlock.x : targetBlock.x + targetBlock.width;
  const overhangWidth = movingBlock.width - overlapWidth;

  return {
    outcome: "trimmed",
    placedX: Math.round(overlapLeft * 100) / 100,
    placedWidth: Math.round(overlapWidth * 100) / 100,
    overhang:
      overhangWidth > 0.5
        ? {
            x: Math.round(overhangX * 100) / 100,
            width: Math.round(overhangWidth * 100) / 100,
            side: isLeftOverhang ? "left" : "right",
          }
        : null,
    delta,
  };
}

function finalizeBlockLanding(state, dropping, nowMs = Date.now()) {
  const { moving, placement } = dropping;

  if (placement.outcome === "miss") {
    const sideDir = placement.overhang.side === "left" ? -1 : 1;
    const missDebris = {
      id: `miss-${moving.level}-${nowMs}`,
      x: moving.x,
      width: moving.width,
      level: moving.level,
      vy: 45,
      vx: sideDir * 32,
      rotation: 0,
      vRot: sideDir * 2.4,
      offsetY: 0,
      alpha: 1,
      texture: moving.texture,
    };

    const cutX =
      placement.overhang.side === "left"
        ? moving.x + moving.width
        : moving.x;

    return {
      ...state,
      status: "game-over",
      movingBlock: null,
      droppingBlock: null,
      landingImpact: null,
      debris: [...state.debris, missDebris].slice(-MAX_DEBRIS_PIECES),
      particles: [
        ...(state.particles || []),
        ...createTrimParticles(cutX, moving.level, placement.overhang.side, 8),
      ].slice(-MAX_PARTICLES),
      perfectNotice: null,
      shakeTime: 0.24,
      shakeMagnitude: 3.5,
      lastOutcome: "miss",
    };
  }

  const nextScore = state.score + 1;
  const isPerfect = placement.outcome === "perfect";
  const nextStreak = isPerfect ? state.streak + 1 : 0;

  const placedBlock = {
    index: state.stack.length,
    x: placement.placedX,
    width: placement.placedWidth,
    level: moving.level,
    texture: moving.texture,
    isPerfect,
  };

  const nextStack = [...state.stack, placedBlock];
  const nextTargetCameraY = getTargetCameraY(nextStack.length);

  let nextDebris = state.debris;
  let spawnedParticles = [];

  if (placement.overhang) {
    const sideDir = placement.overhang.side === "left" ? -1 : 1;
    const cutX =
      placement.overhang.side === "left"
        ? placement.placedX
        : placement.placedX + placement.placedWidth;

    nextDebris = [
      ...state.debris,
      {
        id: `trim-${moving.level}-${nowMs}`,
        x: placement.overhang.x,
        width: placement.overhang.width,
        level: moving.level,
        vy: 34,
        vx: sideDir * 44,
        rotation: 0,
        vRot: sideDir * 3.2,
        offsetY: 0,
        alpha: 1,
        texture: moving.texture,
      },
    ].slice(-MAX_DEBRIS_PIECES);

    spawnedParticles = createTrimParticles(cutX, moving.level, placement.overhang.side, 6);
  } else if (isPerfect) {
    spawnedParticles = createPerfectSparkles(placedBlock, nextStreak);
  }

  const nextPerfectNotice = isPerfect
    ? {
        id: `perfect-${moving.level}-${nowMs}`,
        x: placedBlock.x + placedBlock.width / 2,
        width: placedBlock.width,
        level: placedBlock.level,
        streak: nextStreak,
        createdAt: nowMs,
        elapsedSec: 0,
        durationSec: 0.85,
      }
    : null;

  return {
    ...state,
    score: nextScore,
    streak: nextStreak,
    stack: nextStack,
    movingBlock: spawnMovingBlock(placedBlock, nextScore),
    droppingBlock: null,
    landingImpact: {
      level: placedBlock.level,
      x: placedBlock.x,
      width: placedBlock.width,
      isPerfect,
      streak: nextStreak,
      elapsedSec: 0,
      durationSec: IMPACT_DURATION_SEC,
    },
    debris: nextDebris,
    particles: [...(state.particles || []), ...spawnedParticles].slice(-MAX_PARTICLES),
    perfectNotice: nextPerfectNotice,
    targetCameraY: nextTargetCameraY,
    lastOutcome: placement.outcome,
  };
}

export function dropActiveBlock(state, nowMs = Date.now(), options = {}) {
  if (!state || state.status !== "playing" || !state.movingBlock || state.droppingBlock) {
    return state;
  }

  const topBlock = state.stack[state.stack.length - 1];
  const moving = state.movingBlock;
  const placement = calculatePlacement(moving, topBlock);

  const dropping = {
    moving,
    placement,
    nowMs,
    elapsedSec: 0,
    durationSec: DROP_DURATION_SEC,
    progress: 0,
  };

  if (options.instant !== false) {
    return finalizeBlockLanding(state, dropping, nowMs);
  }

  return {
    ...state,
    movingBlock: null,
    droppingBlock: dropping,
  };
}

export function stepGameFrame(state, dtSeconds, options = {}) {
  if (!state) return state;
  const clampedDt = Math.min(0.064, Math.max(0, Number(dtSeconds) || 0));
  if (clampedDt === 0) return state;

  const reducedMotion = Boolean(options.reducedMotion);
  const nowMs = options.nowMs ?? Date.now();
  let nextState = state;

  // 1. Advance active descending block if a drop animation is in flight
  if (nextState.droppingBlock) {
    if (reducedMotion) {
      nextState = finalizeBlockLanding(nextState, nextState.droppingBlock, nowMs);
    } else {
      const elapsedSec = nextState.droppingBlock.elapsedSec + clampedDt;
      if (elapsedSec >= nextState.droppingBlock.durationSec) {
        nextState = finalizeBlockLanding(nextState, nextState.droppingBlock, nowMs);
      } else {
        const rawT = elapsedSec / nextState.droppingBlock.durationSec;
        // Gravity ease-in curve (t^1.85) so the block accelerates crisply onto the stack
        const easedProgress = Math.pow(rawT, 1.85);
        nextState = {
          ...nextState,
          droppingBlock: {
            ...nextState.droppingBlock,
            elapsedSec,
            progress: easedProgress,
          },
        };
      }
    }
  } else if (nextState.status === "playing" && nextState.movingBlock) {
    // 2. Step horizontally oscillating block
    nextState = {
      ...nextState,
      movingBlock: stepMovingBlock(nextState.movingBlock, clampedDt),
    };
  }

  // 3. Step landing impact compression / flash
  let nextLandingImpact = nextState.landingImpact;
  if (nextLandingImpact) {
    const elapsedSec = nextLandingImpact.elapsedSec + clampedDt;
    nextLandingImpact =
      reducedMotion || elapsedSec >= nextLandingImpact.durationSec
        ? null
        : { ...nextLandingImpact, elapsedSec };
  }

  // 4. Step intro READY -> GO! banner
  let nextIntroBanner = nextState.introBanner;
  if (nextIntroBanner) {
    const elapsedSec = (nextIntroBanner.elapsedSec || 0) + clampedDt;
    nextIntroBanner =
      reducedMotion || elapsedSec >= nextIntroBanner.durationSec
        ? null
        : { ...nextIntroBanner, elapsedSec };
  }

  // 5. Step perfect stack floating notice
  let nextPerfectNotice = nextState.perfectNotice;
  if (nextPerfectNotice) {
    const elapsedSec = (nextPerfectNotice.elapsedSec || 0) + clampedDt;
    const durationSec = nextPerfectNotice.durationSec || 0.85;
    nextPerfectNotice =
      elapsedSec >= durationSec
        ? null
        : { ...nextPerfectNotice, elapsedSec };
  }

  // 6. Smooth exponential camera follow (frame-rate independent damping)
  const cameraLerp = reducedMotion ? 1 : 1 - Math.exp(-9.5 * clampedDt);
  const nextCameraY =
    Math.abs(nextState.targetCameraY - nextState.cameraY) < 0.2
      ? nextState.targetCameraY
      : nextState.cameraY + (nextState.targetCameraY - nextState.cameraY) * cameraLerp;

  // 7. Step screen shake timer on miss
  const nextShakeTime = reducedMotion
    ? 0
    : Math.max(0, (nextState.shakeTime || 0) - clampedDt);

  // 8. Step falling overhang debris with gravity and subtle rotation
  const nextDebris = reducedMotion
    ? []
    : nextState.debris
        .map((piece) => ({
          ...piece,
          x: piece.x + piece.vx * clampedDt,
          offsetY: piece.offsetY + piece.vy * clampedDt,
          vy: piece.vy + 540 * clampedDt,
          rotation: (piece.rotation || 0) + (piece.vRot || 0) * clampedDt,
          alpha: Math.max(0, piece.alpha - clampedDt * 1.55),
        }))
        .filter((piece) => piece.alpha > 0.04 && piece.offsetY < STAGE_HEIGHT);

  // 9. Step pixel particles (sparkles & trim crumbs)
  const nextParticles = reducedMotion
    ? []
    : (nextState.particles || [])
        .map((p) => {
          const nextLife = p.life + clampedDt;
          const lifeRatio = Math.min(1, nextLife / p.maxLife);
          return {
            ...p,
            life: nextLife,
            x: p.x + p.vx * clampedDt,
            offsetY: p.offsetY + p.vy * clampedDt,
            vy: p.vy + (p.kind === "crumb" ? 380 : 120) * clampedDt,
            alpha: Math.max(0, 1 - lifeRatio),
          };
        })
        .filter((p) => p.life < p.maxLife && p.alpha > 0.04);

  return {
    ...nextState,
    landingImpact: nextLandingImpact,
    introBanner: nextIntroBanner,
    perfectNotice: nextPerfectNotice,
    cameraY: nextCameraY,
    shakeTime: nextShakeTime,
    debris: nextDebris,
    particles: nextParticles,
  };
}
