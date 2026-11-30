import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import {
  BLOCK_HEIGHT,
  createInitialGameState,
  dropActiveBlock,
  DROP_GAP,
  GROUND_HEIGHT,
  STAGE_HEIGHT,
  STAGE_WIDTH,
  startNewRound,
  stepGameFrame,
} from "../games/stackEngine.js";
import {
  isGameplayPaused,
  isValidPlayerName,
  MAX_NAME_LENGTH,
  normalizePlayerName,
  resolveStartGameIntent,
  TUTORIAL_ACK_KEY,
} from "../games/stackUiFlow.js";

const PERSONAL_BEST_KEY = "kjv_stack_personal_best";
const SAVED_NICKNAME_KEY = "kjv_stack_nickname";
const MODAL_EXIT_MS = 170;

const SKYLINE_FAR = [
  { x: 4, w: 26, h: 86 },
  { x: 52, w: 30, h: 124 },
  { x: 86, w: 22, h: 74 },
  { x: 252, w: 26, h: 92 },
  { x: 284, w: 32, h: 128 },
  { x: 320, w: 34, h: 78 },
];

const SKYLINE_NEAR = [
  { x: 10, w: 22, h: 68, windows: [[14, 14, 0], [22, 14, 1], [14, 26, 2], [22, 26, 3]] },
  {
    x: 34,
    w: 28,
    h: 108,
    spire: true,
    windows: [[40, 20, 4], [50, 20, 5], [40, 34, 6], [50, 34, 7], [40, 48, 8], [50, 48, 9]],
  },
  { x: 66, w: 24, h: 56, windows: [[72, 16, 10], [80, 16, 11], [72, 30, 12]] },
  { x: 94, w: 20, h: 80, windows: [[100, 18, 13], [100, 34, 14], [100, 50, 15]] },
  { x: 244, w: 22, h: 74, windows: [[250, 18, 16], [256, 34, 17], [250, 50, 18]] },
  {
    x: 270,
    w: 30,
    h: 112,
    spire: true,
    windows: [[276, 22, 19], [288, 22, 20], [276, 38, 21], [288, 38, 22], [276, 54, 23], [288, 54, 24]],
  },
  { x: 304, w: 22, h: 62, windows: [[310, 16, 25], [316, 30, 26]] },
  { x: 328, w: 24, h: 86, windows: [[334, 18, 27], [342, 18, 28], [334, 34, 29], [342, 34, 30]] },
];

const PIXEL_CLOUDS = [
  { x: 28, y: 42, scale: 1, speed: 4.2, parallax: 0.08 },
  { x: 266, y: 48, scale: 1, speed: 3.1, parallax: 0.06 },
  { x: 64, y: 158, scale: 0.78, speed: 5.4, parallax: 0.12 },
];

const GUIDE_STEPS = [
  { num: "01", title: "WATCH", copy: "A block moves from side to side." },
  { num: "02", title: "DROP", copy: "Tap, click, or press Space to place it." },
  { num: "03", title: "ALIGN", copy: "Line up each block with the tower below it." },
  { num: "04", title: "STACK", copy: "Build the tallest tower possible." },
];

function getStoredBest() {
  if (typeof window === "undefined") return 0;
  try {
    const raw = window.localStorage.getItem(PERSONAL_BEST_KEY);
    const parsed = Number(raw);
    return Number.isInteger(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

function getStoredNickname() {
  if (typeof window === "undefined") return "";
  try {
    return window.localStorage.getItem(SAVED_NICKNAME_KEY) || "";
  } catch {
    return "";
  }
}

function getSessionTutorialSeen() {
  if (typeof window === "undefined") return false;
  try {
    return window.sessionStorage.getItem(TUTORIAL_ACK_KEY) === "true";
  } catch {
    return false;
  }
}

function markSessionTutorialSeen() {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(TUTORIAL_ACK_KEY, "true");
  } catch {
    // Ignore storage errors in restricted environments
  }
}

function getCanvasPalette() {
  if (typeof document === "undefined") {
    return {
      bg: "#f7f5f0",
      fg: "#141414",
      cardBg: "#ffffff",
      skylineFar: "#eae8e2",
      skyline: "#dcdad4",
      skylineWindow: "#f7f5f0",
      skylineWindowDim: "#ceccc5",
      cloudFill: "#ffffff",
      cloudShadow: "#d4d2cc",
      cloudBorder: "#6e6e6e",
      groundFill: "#efede7",
      groundDot: "#c8c5bc",
      blockFill: "#ffffff",
      blockShade: "#cbc8bf",
      blockPattern: "#8d8a82",
      perfectFlash: "#141414",
    };
  }

  const isDark = document.documentElement.dataset.theme === "dark";
  if (isDark) {
    return {
      bg: "#121216",
      fg: "#f4f4f5",
      cardBg: "#18181d",
      skylineFar: "#1a1a21",
      skyline: "#23232b",
      skylineWindow: "#121216",
      skylineWindowDim: "#2d2d37",
      cloudFill: "#1b1b22",
      cloudShadow: "#2c2c36",
      cloudBorder: "#8a8a94",
      groundFill: "#191920",
      groundDot: "#353540",
      blockFill: "#1e1e26",
      blockShade: "#343442",
      blockPattern: "#787886",
      perfectFlash: "#ffffff",
    };
  }

  return {
    bg: "#f7f5f0",
    fg: "#141414",
    cardBg: "#ffffff",
    skylineFar: "#ebe9e3",
    skyline: "#dfddd7",
    skylineWindow: "#f7f5f0",
    skylineWindowDim: "#cfcdc6",
    cloudFill: "#ffffff",
    cloudShadow: "#d4d2cc",
    cloudBorder: "#72706a",
    groundFill: "#efede7",
    groundDot: "#c5c2b8",
    blockFill: "#ffffff",
    blockShade: "#c9c6bd",
    blockPattern: "#8b887f",
    perfectFlash: "#141414",
  };
}

function drawPixelCloud(ctx, x, y, scale, palette) {
  const s = scale;
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));

  ctx.fillStyle = palette.cloudBorder;
  ctx.fillRect(Math.round(8 * s), Math.round(10 * s), Math.round(48 * s), Math.round(14 * s));
  ctx.fillRect(Math.round(16 * s), Math.round(4 * s), Math.round(18 * s), Math.round(10 * s));
  ctx.fillRect(Math.round(30 * s), Math.round(6 * s), Math.round(16 * s), Math.round(8 * s));
  ctx.fillRect(Math.round(4 * s), Math.round(14 * s), Math.round(56 * s), Math.round(8 * s));

  ctx.fillStyle = palette.cloudFill;
  ctx.fillRect(Math.round(10 * s), Math.round(12 * s), Math.round(44 * s), Math.round(10 * s));
  ctx.fillRect(Math.round(18 * s), Math.round(6 * s), Math.round(14 * s), Math.round(8 * s));
  ctx.fillRect(Math.round(32 * s), Math.round(8 * s), Math.round(12 * s), Math.round(6 * s));
  ctx.fillRect(Math.round(6 * s), Math.round(15 * s), Math.round(52 * s), Math.round(5 * s));

  ctx.fillStyle = palette.cloudShadow;
  ctx.fillRect(Math.round(8 * s), Math.round(19 * s), Math.round(48 * s), Math.round(3 * s));

  ctx.restore();
}

function drawSkylineAndGround(ctx, palette, cameraY, ambientSec, reducedMotion) {
  const groundTop = STAGE_HEIGHT - GROUND_HEIGHT;
  const farParallaxY = Math.round(Math.min(54, cameraY * 0.14));
  const nearParallaxY = Math.round(Math.min(72, cameraY * 0.25));
  const groundOffset = Math.round(Math.min(96, cameraY * 0.45));

  ctx.fillStyle = palette.skylineFar;
  for (const b of SKYLINE_FAR) {
    const topY = groundTop - b.h + farParallaxY;
    ctx.fillRect(b.x, topY, b.w, b.h + 20);
  }

  const windowCycle = reducedMotion ? 0 : Math.floor(ambientSec * 0.85);
  for (const b of SKYLINE_NEAR) {
    const topY = groundTop - b.h + nearParallaxY;
    ctx.fillStyle = palette.skyline;
    ctx.fillRect(b.x, topY, b.w, b.h + 24);
    if (b.spire) {
      ctx.fillRect(b.x + Math.floor(b.w / 2) - 4, topY - 8, 8, 8);
      ctx.fillRect(b.x + Math.floor(b.w / 2) - 1, topY - 16, 2, 8);
    }

    for (const [wx, wyOffset, wId] of b.windows) {
      const isDimmed = !reducedMotion && (wId * 7 + windowCycle) % 13 === 0;
      ctx.fillStyle = isDimmed ? palette.skylineWindowDim : palette.skylineWindow;
      ctx.fillRect(wx, topY + wyOffset, 3, 4);
    }
  }

  const visibleGroundTop = groundTop + groundOffset;
  if (visibleGroundTop < STAGE_HEIGHT + 12) {
    ctx.fillStyle = palette.fg;
    const tufts = [22, 326];
    for (const tx of tufts) {
      ctx.fillRect(tx, visibleGroundTop - 4, 2, 4);
      ctx.fillRect(tx - 3, visibleGroundTop - 7, 2, 5);
      ctx.fillRect(tx + 3, visibleGroundTop - 7, 2, 5);
      ctx.fillRect(tx - 5, visibleGroundTop - 9, 2, 3);
      ctx.fillRect(tx + 5, visibleGroundTop - 9, 2, 3);
    }

    ctx.fillStyle = palette.groundFill;
    ctx.fillRect(0, visibleGroundTop, STAGE_WIDTH, STAGE_HEIGHT - visibleGroundTop + 20);

    ctx.fillStyle = palette.groundDot;
    for (let gy = visibleGroundTop + 6; gy < STAGE_HEIGHT - 2; gy += 6) {
      const offset = Math.floor((gy - visibleGroundTop) / 6) % 2 === 0 ? 4 : 7;
      for (let gx = offset; gx < STAGE_WIDTH - 4; gx += 8) {
        ctx.fillRect(gx, gy, 2, 2);
      }
    }

    ctx.fillStyle = palette.fg;
    ctx.fillRect(0, visibleGroundTop, STAGE_WIDTH, 2);
    ctx.fillRect(0, visibleGroundTop + 4, STAGE_WIDTH, 1);
  }
}

function drawPixelBlock(ctx, x, y, width, height, texture, palette, options = {}) {
  const { alpha = 1, rotation = 0, scaleX = 1, scaleY = 1, flashAmount = 0 } = options;
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.max(4, Math.round(width));
  const rh = Math.round(height);

  ctx.save();
  if (alpha < 1) ctx.globalAlpha = alpha;

  if (rotation !== 0 || scaleX !== 1 || scaleY !== 1) {
    const cx = rx + rw / 2;
    const by = ry + rh;
    ctx.translate(cx, by);
    if (rotation !== 0) ctx.rotate(rotation);
    if (scaleX !== 1 || scaleY !== 1) ctx.scale(scaleX, scaleY);
    ctx.translate(-cx, -by);
  }

  ctx.fillStyle = palette.fg;
  ctx.fillRect(rx, ry, rw, rh);

  const innerX = rx + 2;
  const innerY = ry + 2;
  const innerW = Math.max(1, rw - 4);
  const innerH = Math.max(1, rh - 4);

  ctx.fillStyle = palette.blockFill;
  ctx.fillRect(innerX, innerY, innerW, innerH);

  const shadeW = Math.min(5, Math.max(2, Math.floor(innerW * 0.08)));
  ctx.fillStyle = palette.blockShade;
  if (innerW > shadeW + 2) {
    ctx.fillRect(innerX + innerW - shadeW, innerY, shadeW, innerH);
  }
  ctx.fillRect(innerX, innerY + innerH - 3, innerW, 3);

  ctx.fillStyle = palette.blockPattern;
  const patternW = Math.max(0, innerW - shadeW - 2);
  const patternH = Math.max(0, innerH - 5);

  if (texture === "checker") {
    for (let py = 2; py < patternH; py += 3) {
      for (let px = 2 + (py % 2 === 0 ? 0 : 2); px < patternW; px += 4) {
        ctx.fillRect(innerX + px, innerY + py, 2, 2);
      }
    }
  } else if (texture === "hatch") {
    for (let py = 2; py < patternH; py += 4) {
      for (let px = 2; px < patternW; px += 6) {
        ctx.fillRect(innerX + px, innerY + py, 3, 1);
      }
    }
  } else if (texture === "sparse") {
    for (let py = 3; py < patternH; py += 5) {
      for (let px = 4; px < patternW; px += 8) {
        ctx.fillRect(innerX + px, innerY + py, 2, 2);
      }
    }
  } else {
    for (let py = 3; py < patternH; py += 4) {
      const rowShift = (py / 4) % 2 === 0 ? 3 : 5;
      for (let px = rowShift; px < patternW; px += 6) {
        ctx.fillRect(innerX + px, innerY + py, 1, 1);
      }
    }
  }

  if (flashAmount > 0.02) {
    ctx.globalAlpha = alpha * Math.min(0.45, flashAmount * 0.5);
    ctx.fillStyle = palette.perfectFlash;
    ctx.fillRect(innerX, innerY, innerW, innerH);
  }

  ctx.restore();
}

function drawMotionBrackets(ctx, block, y, palette, alpha = 1) {
  const rx = Math.round(block.x);
  const ry = Math.round(y);
  const rw = Math.round(block.width);
  const rh = BLOCK_HEIGHT;

  ctx.save();
  if (alpha < 1) ctx.globalAlpha = alpha;
  ctx.fillStyle = palette.fg;

  if (rx > 16) {
    ctx.fillRect(rx - 10, ry + 3, 3, rh - 6);
    ctx.fillRect(rx - 16, ry + 7, 2, rh - 14);
  }

  if (rx + rw < STAGE_WIDTH - 16) {
    ctx.fillRect(rx + rw + 7, ry + 3, 3, rh - 6);
    ctx.fillRect(rx + rw + 14, ry + 7, 2, rh - 14);
  }
  ctx.restore();
}

function drawParticles(ctx, particles, groundTop, cameraY, palette) {
  if (!particles || particles.length === 0) return;

  for (const p of particles) {
    const baseY = groundTop - (p.level + 1) * BLOCK_HEIGHT + cameraY;
    const px = Math.round(p.x);
    const py = Math.round(baseY + p.offsetY);

    ctx.save();
    ctx.globalAlpha = p.alpha;
    ctx.fillStyle = palette.fg;

    if (p.kind === "cross") {
      ctx.fillRect(px - 2, py, 5, 1);
      ctx.fillRect(px, py - 2, 1, 5);
    } else {
      const sz = p.size || 2;
      ctx.fillRect(px, py, sz, sz);
    }
    ctx.restore();
  }
}

function renderGameStage(ctx, state, ambientSec = 0, reducedMotion = false) {
  const palette = getCanvasPalette();
  const cameraY = state.cameraY || 0;

  ctx.save();
  ctx.clearRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT);

  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT);

  if (!reducedMotion && state.shakeTime > 0) {
    const intensity = (state.shakeTime / 0.24) * (state.shakeMagnitude || 3);
    const shakeX = Math.round(Math.sin(ambientSec * 90) * intensity);
    const shakeY = Math.round(Math.cos(ambientSec * 75) * (intensity * 0.5));
    ctx.translate(shakeX, shakeY);
  }

  for (const cloud of PIXEL_CLOUDS) {
    const drift = reducedMotion ? 0 : ambientSec * cloud.speed;
    const span = STAGE_WIDTH + 90;
    const wrappedX = ((cloud.x + drift + 70) % span) - 70;
    const parallaxY = cloud.y + Math.min(36, cameraY * cloud.parallax);
    drawPixelCloud(ctx, wrappedX, parallaxY, cloud.scale, palette);
  }

  drawSkylineAndGround(ctx, palette, cameraY, ambientSec, reducedMotion);

  const groundTop = STAGE_HEIGHT - GROUND_HEIGHT;

  for (const block of state.stack) {
    const blockY = groundTop - (block.level + 1) * BLOCK_HEIGHT + cameraY;
    if (blockY > STAGE_HEIGHT + BLOCK_HEIGHT || blockY + BLOCK_HEIGHT < -BLOCK_HEIGHT) {
      continue;
    }

    let scaleX = 1;
    let scaleY = 1;
    let flashAmount = 0;

    if (
      !reducedMotion &&
      state.landingImpact &&
      state.landingImpact.level === block.level
    ) {
      const t = Math.min(
        1,
        state.landingImpact.elapsedSec / state.landingImpact.durationSec,
      );
      const pulse = Math.sin(t * Math.PI);
      scaleX = 1 + pulse * 0.045;
      scaleY = 1 - pulse * 0.11;
      if (state.landingImpact.isPerfect) {
        flashAmount = 1 - t;
      }
    }

    drawPixelBlock(ctx, block.x, blockY, block.width, BLOCK_HEIGHT, block.texture, palette, {
      scaleX,
      scaleY,
      flashAmount,
    });
  }

  if (!reducedMotion && state.landingImpact && state.landingImpact.isPerfect) {
    const imp = state.landingImpact;
    const t = Math.min(1, imp.elapsedSec / imp.durationSec);
    const expand = Math.round(2 + t * (6 + Math.min(8, imp.streak * 2)));
    const impY = groundTop - (imp.level + 1) * BLOCK_HEIGHT + cameraY;

    ctx.save();
    ctx.globalAlpha = Math.max(0, (1 - t) * 0.8);
    ctx.strokeStyle = palette.fg;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(
      Math.round(imp.x - expand),
      Math.round(impY - Math.round(expand * 0.45)),
      Math.round(imp.width + expand * 2),
      Math.round(BLOCK_HEIGHT + expand * 0.9),
    );
    ctx.restore();
  }

  for (const piece of state.debris) {
    const baseLevelY = groundTop - (piece.level + 1) * BLOCK_HEIGHT + cameraY;
    const pieceY = baseLevelY + piece.offsetY;
    drawPixelBlock(
      ctx,
      piece.x,
      pieceY,
      piece.width,
      BLOCK_HEIGHT,
      piece.texture,
      palette,
      {
        alpha: piece.alpha,
        rotation: piece.rotation || 0,
      },
    );
  }

  drawParticles(ctx, state.particles, groundTop, cameraY, palette);

  if (state.droppingBlock) {
    const { moving, progress } = state.droppingBlock;
    const topBlock = state.stack[state.stack.length - 1];
    const topBlockY = groundTop - (topBlock.level + 1) * BLOCK_HEIGHT + cameraY;
    const startY = Math.max(44, topBlockY - BLOCK_HEIGHT - DROP_GAP);
    const targetY = groundTop - (moving.level + 1) * BLOCK_HEIGHT + cameraY;
    const currentY = startY + (targetY - startY) * progress;

    if (!reducedMotion && progress > 0.12) {
      ctx.save();
      ctx.globalAlpha = (1 - progress) * 0.45;
      ctx.fillStyle = palette.fg;
      const leftLineX = Math.round(moving.x + 6);
      const rightLineX = Math.round(moving.x + moving.width - 8);
      ctx.fillRect(leftLineX, Math.round(startY), 1, Math.max(2, Math.round(currentY - startY)));
      ctx.fillRect(rightLineX, Math.round(startY), 1, Math.max(2, Math.round(currentY - startY)));
      ctx.restore();
    }

    drawPixelBlock(
      ctx,
      moving.x,
      currentY,
      moving.width,
      BLOCK_HEIGHT,
      moving.texture,
      palette,
    );
  } else if (state.status === "playing" && state.movingBlock) {
    const topBlock = state.stack[state.stack.length - 1];
    const topBlockY = groundTop - (topBlock.level + 1) * BLOCK_HEIGHT + cameraY;
    const baseMovingY = Math.max(44, topBlockY - BLOCK_HEIGHT - DROP_GAP);
    const entry = state.movingBlock.entryProgress ?? 1;
    const entryEase = 1 - Math.pow(1 - entry, 3);
    const movingY = baseMovingY - (1 - entryEase) * 10;
    const entryAlpha = 0.4 + 0.6 * entryEase;

    drawPixelBlock(
      ctx,
      state.movingBlock.x,
      movingY,
      state.movingBlock.width,
      BLOCK_HEIGHT,
      state.movingBlock.texture,
      palette,
      { alpha: entryAlpha },
    );
    drawMotionBrackets(ctx, state.movingBlock, movingY, palette, entryAlpha);
  }

  if (state.introBanner) {
    const t = Math.min(1, state.introBanner.elapsedSec / state.introBanner.durationSec);
    const fade = t < 0.7 ? 1 : (1 - t) / 0.3;
    const label = t < 0.38 ? "READY_" : "GO!";

    ctx.save();
    ctx.globalAlpha = Math.max(0, fade);
    ctx.fillStyle = palette.fg;
    ctx.font = "700 13px 'Geist Mono', monospace";
    ctx.textAlign = "center";
    ctx.fillText(label, STAGE_WIDTH / 2, 118 - t * 8);
    ctx.restore();
  }

  if (state.perfectNotice) {
    const durationSec = state.perfectNotice.durationSec || 0.85;
    const progress = Math.min(1, (state.perfectNotice.elapsedSec || 0) / durationSec);
    const floatY =
      groundTop -
      (state.perfectNotice.level + 1) * BLOCK_HEIGHT +
      cameraY -
      14 -
      progress * 20;

    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - Math.pow(progress, 1.5));
    ctx.fillStyle = palette.fg;
    ctx.font = "700 11px 'Geist Mono', monospace";
    ctx.textAlign = "center";
    const label =
      state.perfectNotice.streak > 1
        ? `PERFECT! x${state.perfectNotice.streak}`
        : "PERFECT!";
    ctx.fillText(label, Math.round(state.perfectNotice.x), Math.round(floatY));
    ctx.restore();
  }

  ctx.restore();
}

function PixelStackIcon({ withSparkles = false }) {
  return (
    <svg
      className="stack-pixel-icon"
      viewBox="0 0 64 52"
      aria-hidden="true"
      focusable="false"
    >
      {withSparkles && (
        <g className="stack-icon-sparkles">
          <rect x="6" y="16" width="3" height="3" />
          <rect x="14" y="6" width="2" height="2" />
          <rect x="50" y="8" width="3" height="3" />
          <rect x="55" y="20" width="2" height="2" />
        </g>
      )}
      <rect className="pixel-stroke" x="23" y="6" width="18" height="11" rx="1" />
      <rect className="pixel-fill" x="25" y="8" width="14" height="7" />
      <rect className="pixel-shade" x="36" y="8" width="3" height="7" />
      <rect className="pixel-stroke" x="15" y="19" width="34" height="12" rx="1" />
      <rect className="pixel-fill" x="17" y="21" width="30" height="8" />
      <rect className="pixel-shade" x="43" y="21" width="4" height="8" />
      <rect className="pixel-stroke" x="7" y="33" width="50" height="13" rx="1" />
      <rect className="pixel-fill" x="9" y="35" width="46" height="9" />
      <rect className="pixel-shade" x="50" y="35" width="5" height="9" />
    </svg>
  );
}

function PixelTrophyIcon() {
  return (
    <svg className="stack-inline-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path
        fill="currentColor"
        d="M5 3h14v3h3v5h-3v2a6 6 0 0 1-5 5.91V20h4v2H6v-2h4v-1.09A6 6 0 0 1 5 13v-2H2V6h3V3Zm-1 5v1h1V8H4Zm15 0v1h1V8h-1ZM7 5v8a4 4 0 0 0 8 0V5H7Z"
      />
    </svg>
  );
}

function PixelQuestionIcon() {
  return (
    <svg className="stack-inline-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path
        fill="currentColor"
        d="M6 3h12v2h2v14h-2v2H6v-2H4V5h2V3Zm0 2v14h12V5H6Zm3 3h6v2h1v3h-2v1h-2v2h-2v-3h2v-1h1v-2H9V8Zm2 8h2v2h-2v-2Z"
      />
    </svg>
  );
}

function PixelReplayIcon() {
  return (
    <svg className="stack-btn-icon" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
      <path
        fill="currentColor"
        d="M10 3a7 7 0 1 0 6.32 4H14.1A5 5 0 1 1 10 5c1.38 0 2.63.56 3.54 1.46L11 9h6V3l-2.05 2.05A6.96 6.96 0 0 0 10 3Z"
      />
    </svg>
  );
}

function PixelHomeIcon() {
  return (
    <svg className="stack-btn-icon" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
      <path
        fill="currentColor"
        d="M10 2.5 2.5 9h2v8.5h4.5v-5h2v5h4.5V9h2L10 2.5Zm3.5 13h-1v-5h-5v5h-1V7.8L10 4.8l3.5 3v7.7Z"
      />
    </svg>
  );
}

function useModalDialogBehavior({ isOpen, onDismiss, dialogRef, initialFocusRef }) {
  useEffect(() => {
    if (!isOpen) return undefined;

    const previousOverflow = document.body.style.overflow;
    const previousPaddingRight = document.body.style.paddingRight;
    const scrollbarWidth = Math.max(0, window.innerWidth - document.documentElement.clientWidth);
    if (scrollbarWidth > 0) {
      const computedPaddingRight =
        Number.parseFloat(window.getComputedStyle(document.body).paddingRight) || 0;
      document.body.style.paddingRight = `${computedPaddingRight + scrollbarWidth}px`;
    }
    document.body.style.overflow = "hidden";

    const focusTimer = window.setTimeout(() => {
      if (initialFocusRef?.current) {
        initialFocusRef.current.focus();
      } else {
        dialogRef.current?.focus();
      }
    }, 20);

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        onDismiss();
        return;
      }

      if (event.key !== "Tab" || !dialogRef.current) return;

      const focusable = dialogRef.current.querySelectorAll(
        'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])',
      );
      if (focusable.length === 0) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown, true);
    return () => {
      window.clearTimeout(focusTimer);
      document.body.style.overflow = previousOverflow;
      document.body.style.paddingRight = previousPaddingRight;
      document.removeEventListener("keydown", handleKeyDown, true);
    };
  }, [dialogRef, initialFocusRef, isOpen, onDismiss]);
}

function LeaderboardModal({
  isClosing,
  leaderboard,
  leaderboardError,
  isLoading,
  onRetry,
  onClose,
}) {
  const dialogRef = useRef(null);
  const closeButtonRef = useRef(null);

  useModalDialogBehavior({
    isOpen: true,
    onDismiss: onClose,
    dialogRef,
    initialFocusRef: closeButtonRef,
  });

  return (
    <div
      className={`stack-modal-backdrop ${isClosing ? "is-closing" : ""}`}
      onPointerDown={(event) => {
        event.stopPropagation();
      }}
      onClick={(event) => {
        event.stopPropagation();
        onClose();
      }}
    >
      <div
        ref={dialogRef}
        className={`stack-modal-card stack-leaderboard-modal ${isClosing ? "is-closing" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="stack-leaderboard-modal-title"
        tabIndex={-1}
        onClick={(event) => event.stopPropagation()}
      >
        <header className="stack-modal-header">
          <div className="stack-modal-header-title">
            <PixelTrophyIcon />
            <h2 id="stack-leaderboard-modal-title" className="stack-modal-title">
              GLOBAL TOP 3<span className="cursor-mark">_</span>
            </h2>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            className="stack-modal-close"
            onClick={onClose}
            aria-label="Close global leaderboard"
          >
            X
          </button>
        </header>

        <div className="stack-card-divider" aria-hidden="true" />

        <div className="stack-modal-body">
          {isLoading ? (
            <p className="stack-card-status" role="status">
              Loading leaderboard...
            </p>
          ) : leaderboardError ? (
            <div className="stack-modal-error-state" role="status">
              <p className="stack-card-status stack-card-status-error">
                {leaderboardError}
              </p>
              <button
                type="button"
                className="stack-btn stack-btn-outline stack-retry-btn"
                onClick={onRetry}
              >
                <PixelReplayIcon />
                <span>RETRY</span>
              </button>
            </div>
          ) : leaderboard.length === 0 ? (
            <p className="stack-card-status" role="status">
              No scores yet. Be the first to set a record!
            </p>
          ) : (
            <ol className="stack-leaderboard-list">
              {[0, 1, 2].map((index) => {
                const entry = leaderboard[index];
                const rankLabel = String(index + 1).padStart(2, "0");
                return (
                  <li key={rankLabel} className="stack-leaderboard-row">
                    <span className="stack-rank-num">{rankLabel}</span>
                    {entry ? (
                      <>
                        <strong className="stack-rank-name">{entry.playerName}</strong>
                        <span className="stack-rank-score">{entry.score}</span>
                      </>
                    ) : (
                      <>
                        <strong className="stack-rank-name stack-rank-empty">---</strong>
                        <span className="stack-rank-score">-</span>
                      </>
                    )}
                  </li>
                );
              })}
            </ol>
          )}
        </div>

        <footer className="stack-modal-footer">
          <button type="button" className="stack-btn stack-btn-outline" onClick={onClose}>
            CLOSE
          </button>
        </footer>
      </div>
    </div>
  );
}

function HowToPlayModal({
  isClosing,
  mode,
  isPlayingGame,
  onConfirmPlay,
  onDismiss,
}) {
  const dialogRef = useRef(null);
  const primaryButtonRef = useRef(null);

  useModalDialogBehavior({
    isOpen: true,
    onDismiss,
    dialogRef,
    initialFocusRef: primaryButtonRef,
  });

  const isOnboarding = mode === "onboarding";
  const showCloseCta = !isOnboarding && isPlayingGame;

  return (
    <div
      className={`stack-modal-backdrop ${isClosing ? "is-closing" : ""}`}
      onPointerDown={(event) => {
        event.stopPropagation();
      }}
      onClick={(event) => {
        event.stopPropagation();
        onDismiss();
      }}
    >
      <div
        ref={dialogRef}
        className={`stack-modal-card stack-guide-modal ${isClosing ? "is-closing" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="stack-howto-modal-title"
        tabIndex={-1}
        onClick={(event) => event.stopPropagation()}
      >
        <header className="stack-modal-header">
          <div className="stack-modal-header-title">
            <PixelQuestionIcon />
            <h2 id="stack-howto-modal-title" className="stack-modal-title">
              HOW TO PLAY<span className="cursor-mark">_</span>
            </h2>
          </div>
          <button
            type="button"
            className="stack-modal-close"
            onClick={onDismiss}
            aria-label="Close How to Play guide"
          >
            X
          </button>
        </header>

        <div className="stack-card-divider" aria-hidden="true" />

        <div className="stack-modal-diagram" aria-hidden="true">
          <div className="diagram-moving">
            <span className="diagram-bracket">||</span>
            <span className="diagram-block" />
            <span className="diagram-bracket">||</span>
          </div>
          <span className="diagram-arrow">-&gt;</span>
          <div className="diagram-tower">
            <span className="diagram-spark">\ | /</span>
            <span className="diagram-block" />
            <span className="diagram-block" />
            <span className="diagram-block" />
          </div>
        </div>

        <ol className="stack-guide-steps">
          {GUIDE_STEPS.map((step) => (
            <li key={step.num} className="stack-guide-step">
              <div className="stack-guide-step-head">
                <span className="stack-guide-step-num">{step.num}</span>
                <span className="stack-guide-step-sep">&mdash;</span>
                <strong className="stack-guide-step-title">{step.title}</strong>
              </div>
              <p className="stack-guide-step-copy">{step.copy}</p>
            </li>
          ))}
        </ol>

        <div className="stack-perfect-callout">
          <strong>PERFECT STACK</strong>
          <p>Align blocks precisely to preserve their full width.</p>
        </div>

        <footer className="stack-modal-footer">
          <button
            ref={primaryButtonRef}
            type="button"
            className="stack-btn stack-btn-primary"
            onClick={isOnboarding ? onConfirmPlay : onDismiss}
          >
            {showCloseCta ? "CLOSE" : "GOT IT! \u2014 PLAY"}
          </button>
        </footer>
      </div>
    </div>
  );
}

export default function Play() {
  const [playerName, setPlayerName] = useState(getStoredNickname);
  const [nameError, setNameError] = useState("");
  const [gameState, setGameState] = useState(createInitialGameState);
  const [personalBest, setPersonalBest] = useState(getStoredBest);
  const [isScorePopping, setIsScorePopping] = useState(false);
  const [isBestPopping, setIsBestPopping] = useState(false);
  const [leaderboard, setLeaderboard] = useState([]);
  const [isLeaderboardLoading, setIsLeaderboardLoading] = useState(true);
  const [leaderboardError, setLeaderboardError] = useState("");
  const [submitError, setSubmitError] = useState("");
  const [hasSeenTutorial, setHasSeenTutorial] = useState(getSessionTutorialSeen);

  // activeModal: null | { type: "leaderboard" | "guide", mode?: "onboarding" | "manual" }
  const [activeModal, setActiveModal] = useState(null);
  const [isModalClosing, setIsModalClosing] = useState(false);

  const canvasRef = useRef(null);
  const trophyButtonRef = useRef(null);
  const guideButtonRef = useRef(null);
  const startButtonRef = useRef(null);
  const stageFrameRef = useRef(null);
  const returnFocusRef = useRef(null);
  const modalCloseTimerRef = useRef(0);
  const suppressInputUntilRef = useRef(0);

  const gameStateRef = useRef(gameState);
  const activeModalRef = useRef(activeModal);
  const scoreSubmittedRef = useRef(false);
  const lastFrameTimeRef = useRef(0);
  const ambientTimeRef = useRef(0);
  const prevScoreRef = useRef(0);

  const normalizedPlayerName = normalizePlayerName(playerName);
  const isPausedByModal = isGameplayPaused({
    status: gameState.status,
    activeModal,
  });

  useEffect(() => {
    activeModalRef.current = activeModal;
    // Reset frame clock whenever modal opens/closes so resuming never creates a delta jump
    lastFrameTimeRef.current = 0;
  }, [activeModal]);

  useEffect(
    () => () => {
      if (modalCloseTimerRef.current) {
        window.clearTimeout(modalCloseTimerRef.current);
      }
    },
    [],
  );

  const fetchLeaderboard = useCallback(async () => {
    try {
      setIsLeaderboardLoading(true);
      setLeaderboardError("");
      const response = await fetch("/api/stack", {
        headers: { Accept: "application/json" },
      });

      const contentType = response.headers.get("content-type") || "";
      if (!response.ok || !contentType.includes("application/json")) {
        throw new Error(`HTTP ${response.status}`);
      }

      const data = await response.json();
      if (!Array.isArray(data?.leaderboard)) {
        throw new Error("Invalid leaderboard payload");
      }

      setLeaderboard(data.leaderboard);
    } catch {
      setLeaderboardError("Leaderboard temporarily unavailable.");
    } finally {
      setIsLeaderboardLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchLeaderboard();
  }, [fetchLeaderboard]);

  // Trigger score & personal best pop animations when score increments
  useEffect(() => {
    if (gameState.score > prevScoreRef.current) {
      setIsScorePopping(true);
      const scoreTimer = window.setTimeout(() => setIsScorePopping(false), 220);

      if (gameState.score > personalBest) {
        setPersonalBest(gameState.score);
        setIsBestPopping(true);
        try {
          window.localStorage.setItem(PERSONAL_BEST_KEY, String(gameState.score));
        } catch {
          // Ignore storage errors in private browsing
        }
      }

      prevScoreRef.current = gameState.score;
      return () => window.clearTimeout(scoreTimer);
    }

    prevScoreRef.current = gameState.score;
    return undefined;
  }, [gameState.score, personalBest]);

  useEffect(() => {
    if (!isBestPopping) return undefined;
    const bestTimer = window.setTimeout(() => setIsBestPopping(false), 380);
    return () => window.clearTimeout(bestTimer);
  }, [isBestPopping]);

  // Main requestAnimationFrame loop for Retina-sharp canvas rendering & frame-time physics
  useEffect(() => {
    let animationFrameId = 0;
    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const handleVisibilityChange = () => {
      if (document.hidden) {
        lastFrameTimeRef.current = 0;
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);

    const renderLoop = (timestamp) => {
      if (!lastFrameTimeRef.current) {
        lastFrameTimeRef.current = timestamp;
      }
      const rawDt = (timestamp - lastFrameTimeRef.current) / 1000;
      lastFrameTimeRef.current = timestamp;

      const modalOpen = Boolean(activeModalRef.current);
      const dtSeconds = modalOpen ? 0 : Math.min(0.064, Math.max(0, rawDt));
      ambientTimeRef.current += dtSeconds;

      const prev = gameStateRef.current;
      const hasActiveAnimations =
        !modalOpen &&
        (prev.status === "playing" ||
          Boolean(prev.droppingBlock) ||
          Boolean(prev.landingImpact) ||
          Boolean(prev.introBanner) ||
          Boolean(prev.perfectNotice) ||
          prev.shakeTime > 0 ||
          prev.debris.length > 0 ||
          (prev.particles && prev.particles.length > 0) ||
          Math.abs(prev.targetCameraY - prev.cameraY) > 0.2);

      if (hasActiveAnimations) {
        const next = stepGameFrame(prev, dtSeconds, {
          reducedMotion: prefersReducedMotion,
        });
        gameStateRef.current = next;

        if (next.score !== prev.score || next.status !== prev.status) {
          setGameState(next);
        }
      }

      const canvas = canvasRef.current;
      if (canvas) {
        const dpr = Math.min(2, Math.max(1, Math.round(window.devicePixelRatio || 1)));
        const targetW = STAGE_WIDTH * dpr;
        const targetH = STAGE_HEIGHT * dpr;
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
        }
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.save();
          ctx.scale(dpr, dpr);
          ctx.imageSmoothingEnabled = false;
          renderGameStage(
            ctx,
            gameStateRef.current,
            ambientTimeRef.current,
            prefersReducedMotion,
          );
          ctx.restore();
        }
      }

      animationFrameId = window.requestAnimationFrame(renderLoop);
    };

    animationFrameId = window.requestAnimationFrame(renderLoop);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.cancelAnimationFrame(animationFrameId);
    };
  }, []);

  const closeModalWithTransition = useCallback((afterClose) => {
    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    suppressInputUntilRef.current = performance.now() + 260;
    lastFrameTimeRef.current = 0;

    if (prefersReducedMotion) {
      setActiveModal(null);
      setIsModalClosing(false);
      afterClose?.();
      return;
    }

    setIsModalClosing(true);
    if (modalCloseTimerRef.current) {
      window.clearTimeout(modalCloseTimerRef.current);
    }

    modalCloseTimerRef.current = window.setTimeout(() => {
      setActiveModal(null);
      setIsModalClosing(false);
      lastFrameTimeRef.current = 0;
      afterClose?.();
    }, MODAL_EXIT_MS);
  }, []);

  const openLeaderboardModal = () => {
    if (activeModal) return;
    returnFocusRef.current = trophyButtonRef.current;
    setIsModalClosing(false);
    setActiveModal({ type: "leaderboard" });
    fetchLeaderboard();
  };

  const openManualGuideModal = () => {
    if (activeModal) return;
    returnFocusRef.current = guideButtonRef.current;
    setIsModalClosing(false);
    setActiveModal({ type: "guide", mode: "manual" });
  };

  const handleDismissModal = useCallback(() => {
    const targetFocusEl = returnFocusRef.current;
    closeModalWithTransition(() => {
      targetFocusEl?.focus?.();
    });
  }, [closeModalWithTransition]);

  const launchPlayableRound = useCallback((cleanedName) => {
    setPlayerName(cleanedName);
    setNameError("");
    setSubmitError("");
    scoreSubmittedRef.current = false;
    lastFrameTimeRef.current = 0;
    suppressInputUntilRef.current = performance.now() + 220;

    try {
      window.localStorage.setItem(SAVED_NICKNAME_KEY, cleanedName);
    } catch {
      // Ignore storage errors
    }

    const next = startNewRound(Date.now());
    gameStateRef.current = next;
    setGameState(next);
    window.setTimeout(() => stageFrameRef.current?.focus?.(), 30);
  }, []);

  const handleDropAction = useCallback(() => {
    if (activeModalRef.current) return;
    if (performance.now() < suppressInputUntilRef.current) return;

    const current = gameStateRef.current;
    if (current.status !== "playing" || current.droppingBlock) return;

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const nextState = dropActiveBlock(current, Date.now(), {
      instant: prefersReducedMotion,
    });
    gameStateRef.current = nextState;

    if (nextState.score !== current.score || nextState.status !== current.status) {
      setGameState(nextState);
    }
  }, []);

  const handleStartGame = (event) => {
    if (event) event.preventDefault();
    if (activeModal) return;

    const intent = resolveStartGameIntent({
      playerName,
      hasSeenTutorial,
    });

    if (intent.action === "invalid_name") {
      setNameError(intent.error);
      return;
    }

    setPlayerName(intent.cleanedName);
    setNameError("");

    try {
      window.localStorage.setItem(SAVED_NICKNAME_KEY, intent.cleanedName);
    } catch {
      // Ignore storage errors
    }

    if (intent.action === "open_onboarding") {
      returnFocusRef.current = startButtonRef.current;
      setIsModalClosing(false);
      setActiveModal({ type: "guide", mode: "onboarding" });
      return;
    }

    launchPlayableRound(intent.cleanedName);
  };

  const handleConfirmOnboardingPlay = () => {
    markSessionTutorialSeen();
    setHasSeenTutorial(true);
    const cleaned = normalizePlayerName(playerName);
    closeModalWithTransition(() => {
      if (isValidPlayerName(cleaned)) {
        launchPlayableRound(cleaned);
      }
    });
  };

  const handleRestartGame = useCallback(() => {
    if (activeModalRef.current) return;
    if (!isValidPlayerName(normalizedPlayerName)) {
      const idle = createInitialGameState();
      gameStateRef.current = idle;
      setGameState(idle);
      return;
    }
    setSubmitError("");
    scoreSubmittedRef.current = false;
    lastFrameTimeRef.current = 0;
    suppressInputUntilRef.current = performance.now() + 140;
    const next = startNewRound(Date.now());
    gameStateRef.current = next;
    setGameState(next);
  }, [normalizedPlayerName]);

  // Global keyboard Space listener while playing (disabled whenever any modal or overlay is active)
  useEffect(() => {
    const handleKeyDown = (event) => {
      if (activeModalRef.current) return;
      if (
        document.documentElement.classList.contains("chat-active") ||
        document.documentElement.classList.contains("mobile-menu-active")
      ) {
        return;
      }

      const activeTag = document.activeElement?.tagName;
      if (activeTag === "INPUT" || activeTag === "TEXTAREA") {
        return;
      }

      if (event.code === "Space" || event.key === " ") {
        if (gameStateRef.current.status === "playing") {
          event.preventDefault();
          handleDropAction();
        } else if (
          gameStateRef.current.status === "game-over" &&
          isValidPlayerName(normalizedPlayerName)
        ) {
          event.preventDefault();
          handleRestartGame();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleDropAction, handleRestartGame, normalizedPlayerName]);

  // Submit score to /api/stack on game over when score > 0
  useEffect(() => {
    if (
      gameState.status !== "game-over" ||
      scoreSubmittedRef.current ||
      !isValidPlayerName(normalizedPlayerName)
    ) {
      return undefined;
    }

    scoreSubmittedRef.current = true;

    if (gameState.score <= 0) {
      return undefined;
    }

    const controller = new AbortController();

    async function submitScore() {
      try {
        setSubmitError("");
        const response = await fetch("/api/stack", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify({
            playerName: normalizedPlayerName,
            score: gameState.score,
          }),
          signal: controller.signal,
        });

        const contentType = response.headers.get("content-type") || "";
        if (!response.ok || !contentType.includes("application/json")) {
          throw new Error(`HTTP ${response.status}`);
        }

        const data = await response.json();
        if (Array.isArray(data?.leaderboard)) {
          setLeaderboard(data.leaderboard);
          setLeaderboardError("");
        }
      } catch (error) {
        if (error.name !== "AbortError") {
          setSubmitError("Leaderboard temporarily unavailable.");
        }
      }
    }

    submitScore();
    return () => controller.abort();
  }, [gameState.score, gameState.status, normalizedPlayerName]);

  const handleStagePointerDown = (event) => {
    if (activeModalRef.current) return;
    if (gameStateRef.current.status !== "playing") return;
    if (event.button !== undefined && event.button !== 0) return;
    event.preventDefault();
    handleDropAction();
  };

  const achievedRankIndex =
    !leaderboardError &&
    gameState.score > 0 &&
    leaderboard.findIndex(
      (entry) =>
        entry.playerName === normalizedPlayerName && entry.score === gameState.score,
    );

  const qualifiesForTopThree =
    !leaderboardError &&
    gameState.score > 0 &&
    (leaderboard.length < 3 ||
      leaderboard.some((entry) => gameState.score > entry.score));

  return (
    <section className="section play-section stack-page">
      <div className="site-container stack-container">
        {/* Compact Arcade Header:
            1. Title & subtitle
            2. Score & Best side-by-side + Trophy & Guide icon buttons */}
        <header className="stack-topbar">
          <div className="stack-brand">
            <PixelStackIcon />
            <div className="stack-brand-copy">
              <span className="section-kicker stack-kicker">06 / Play</span>
              <h1 className="stack-main-title">
                STACK
                <br />
                THE BLOCKS<span className="cursor-mark">_</span>
              </h1>
              <p className="stack-subtitle">
                A simple stacking game. Build the tallest tower!
              </p>
            </div>
          </div>

          <div className="stack-hud-cluster">
            <div className="stack-stats-pair" aria-label="Score and Personal Best">
              <div className={`stack-stat-pill ${isScorePopping ? "is-popping" : ""}`}>
                <span className="stack-stat-label">SCORE</span>
                <strong className="stack-stat-value" data-testid="stack-current-score">
                  {gameState.score}
                </strong>
              </div>
              <div className={`stack-stat-pill ${isBestPopping ? "is-best-popping" : ""}`}>
                <span className="stack-stat-label">BEST</span>
                <strong className="stack-stat-value" data-testid="stack-best-score">
                  {personalBest}
                </strong>
              </div>
            </div>

            <div className="stack-utility-actions" role="group" aria-label="Leaderboard and game guide">
              <button
                ref={trophyButtonRef}
                type="button"
                className="stack-icon-btn"
                onClick={openLeaderboardModal}
                aria-label="View global leaderboard"
                aria-haspopup="dialog"
                aria-expanded={activeModal?.type === "leaderboard"}
                title="View global leaderboard"
              >
                <PixelTrophyIcon />
                <span className="stack-icon-btn-label">TOP 3</span>
              </button>
              <button
                ref={guideButtonRef}
                type="button"
                className="stack-icon-btn"
                onClick={openManualGuideModal}
                aria-label="How to play guide"
                aria-haspopup="dialog"
                aria-expanded={activeModal?.type === "guide"}
                title="How to play"
              >
                <PixelQuestionIcon />
                <span className="stack-icon-btn-label">GUIDE</span>
              </button>
            </div>
          </div>
        </header>

        {/* Centered Focused Stage Column */}
        <div className="stack-stage-shell">
          <div
            ref={stageFrameRef}
            className={`stack-stage-frame ${
              gameState.status === "playing" && !activeModal ? "is-playing" : ""
            }`}
            onPointerDown={handleStagePointerDown}
            role={gameState.status === "playing" ? "button" : undefined}
            tabIndex={gameState.status === "playing" && !activeModal ? 0 : -1}
            aria-label={
              gameState.status === "playing"
                ? `Stack the Blocks game area. Current score ${gameState.score}. Tap, click, or press Space to drop block.`
                : "Stack the Blocks game area"
            }
          >
            <canvas
              ref={canvasRef}
              width={STAGE_WIDTH}
              height={STAGE_HEIGHT}
              className="stack-canvas"
            />

            {gameState.status === "playing" && !isPausedByModal && (
              <div className="stack-hud-hint" aria-hidden="true">
                TAP / CLICK / SPACE TO DROP
              </div>
            )}

            {isPausedByModal && (
              <div className="stack-hud-hint stack-hud-paused" aria-live="polite">
                PAUSED_
              </div>
            )}

            {/* Start Screen Overlay */}
            {gameState.status === "idle" && (
              <form className="stack-overlay-card" onSubmit={handleStartGame}>
                <PixelStackIcon withSparkles />
                <h2 className="stack-overlay-title">
                  READY?<span className="cursor-mark">_</span>
                </h2>
                <p className="stack-overlay-subtitle">
                  Enter your nickname for the global Top 3.
                </p>
                <label className="sr-only" htmlFor="stack-player-name">
                  Enter a nickname
                </label>
                <input
                  id="stack-player-name"
                  className="stack-name-input"
                  type="text"
                  value={playerName}
                  maxLength={MAX_NAME_LENGTH}
                  placeholder="NICKNAME_"
                  autoComplete="off"
                  inputMode="text"
                  disabled={Boolean(activeModal)}
                  onChange={(event) => {
                    setPlayerName(event.target.value);
                    setNameError("");
                  }}
                />
                {nameError && (
                  <p className="stack-inline-error" role="alert">
                    {nameError}
                  </p>
                )}
                <button
                  ref={startButtonRef}
                  type="submit"
                  className="stack-btn stack-btn-primary"
                  disabled={Boolean(activeModal)}
                >
                  START GAME
                </button>
              </form>
            )}

            {/* Game Over Overlay Card */}
            {gameState.status === "game-over" && (
              <div className="stack-overlay-card stack-gameover-card" role="status">
                <h2 className="stack-overlay-title">
                  GAME OVER<span className="cursor-mark">_</span>
                </h2>
                <PixelStackIcon withSparkles />

                <div className="stack-gameover-metrics">
                  <div className="stack-gameover-score-block">
                    <span className="stack-stat-label">SCORE</span>
                    <strong className="stack-gameover-score">{gameState.score}</strong>
                  </div>
                  <div className="stack-gameover-best-block">
                    <span className="stack-stat-label">BEST</span>
                    <strong className="stack-gameover-best">{personalBest}</strong>
                  </div>
                </div>

                {achievedRankIndex !== false && achievedRankIndex >= 0 ? (
                  <p className="stack-rank-badge">
                    GLOBAL RANK #{achievedRankIndex + 1}_
                  </p>
                ) : qualifiesForTopThree ? (
                  <p className="stack-rank-badge">TOP 3 SCORE_</p>
                ) : null}

                {submitError && <p className="stack-inline-error">{submitError}</p>}

                <div className="stack-gameover-actions">
                  <button
                    type="button"
                    className="stack-btn stack-btn-primary"
                    onClick={handleRestartGame}
                    disabled={Boolean(activeModal)}
                  >
                    <PixelReplayIcon />
                    <span>PLAY AGAIN</span>
                  </button>
                  <button
                    type="button"
                    className="stack-btn stack-btn-outline"
                    onClick={openLeaderboardModal}
                  >
                    <PixelTrophyIcon />
                    <span>VIEW TOP 3</span>
                  </button>
                  <Link to="/" className="stack-btn stack-btn-ghost">
                    <PixelHomeIcon />
                    <span>BACK TO PORTFOLIO</span>
                  </Link>
                </div>
              </div>
            )}
          </div>

          {/* Thumb-Friendly Controls Bar */}
          <div className="stack-controls-bar">
            {gameState.status === "playing" ? (
              <button
                type="button"
                className="stack-btn stack-btn-primary stack-mobile-drop-btn"
                disabled={Boolean(activeModal)}
                onPointerDown={(event) => {
                  if (activeModalRef.current) return;
                  event.preventDefault();
                  handleDropAction();
                }}
              >
                DROP BLOCK (TAP / SPACE)
              </button>
            ) : (
              <button
                type="button"
                className="stack-btn stack-btn-primary"
                disabled={Boolean(activeModal)}
                onClick={
                  gameState.status === "game-over"
                    ? handleRestartGame
                    : handleStartGame
                }
              >
                <PixelReplayIcon />
                <span>
                  {gameState.status === "game-over" ? "PLAY AGAIN" : "START GAME"}
                </span>
              </button>
            )}
          </div>
        </div>
      </div>

      {activeModal?.type === "leaderboard" &&
        createPortal(
          <LeaderboardModal
            isClosing={isModalClosing}
            leaderboard={leaderboard}
            leaderboardError={leaderboardError}
            isLoading={isLeaderboardLoading}
            onRetry={fetchLeaderboard}
            onClose={handleDismissModal}
          />,
          document.body,
        )}

      {activeModal?.type === "guide" &&
        createPortal(
          <HowToPlayModal
            isClosing={isModalClosing}
            mode={activeModal.mode}
            isPlayingGame={gameState.status === "playing"}
            onConfirmPlay={handleConfirmOnboardingPlay}
            onDismiss={handleDismissModal}
          />,
          document.body,
        )}
    </section>
  );
}
