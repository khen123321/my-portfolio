import React, { useCallback, useEffect, useRef, useState } from "react";

const ROUND_SECONDS = 30;
const MOBILE_HOLES = 9;
const DESKTOP_HOLES = 12;
const MAX_NAME_LENGTH = 16;
const NAME_PATTERN = /^[A-Za-z0-9 _.-]{1,16}$/;

function formatNumber(value) {
  return String(value).padStart(3, "0");
}

function normalizeName(value) {
  return value.trim().replace(/\s+/g, " ");
}

function isValidName(value) {
  const normalized = normalizeName(value);
  return normalized.length > 0 && normalized.length <= MAX_NAME_LENGTH && NAME_PATTERN.test(normalized);
}

function getLevel(timeLeft) {
  const elapsed = ROUND_SECONDS - timeLeft;
  return Math.min(6, Math.floor(elapsed / 5) + 1);
}

function getMoleTiming(level) {
  return {
    visibleMs: Math.max(430, 1020 - (level - 1) * 90),
    restMs: Math.max(230, 640 - (level - 1) * 65),
    bombChance: Math.min(0.32, Math.max(0, (level - 2) * 0.055)),
  };
}

function useHoleCount() {
  const [holeCount, setHoleCount] = useState(() => {
    if (typeof window === "undefined") return DESKTOP_HOLES;
    return window.matchMedia("(max-width: 640px)").matches ? MOBILE_HOLES : DESKTOP_HOLES;
  });

  useEffect(() => {
    if (typeof window === "undefined") return undefined;

    const mediaQuery = window.matchMedia("(max-width: 640px)");
    const handleChange = () => setHoleCount(mediaQuery.matches ? MOBILE_HOLES : DESKTOP_HOLES);
    handleChange();
    mediaQuery.addEventListener("change", handleChange);
    return () => mediaQuery.removeEventListener("change", handleChange);
  }, []);

  return holeCount;
}

function MoleIcon() {
  return (
    <svg className="whack-target-icon" viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      <path className="target-fill" d="M17 31c0-11 6-20 15-20s15 9 15 20v12c0 8-6 13-15 13s-15-5-15-13V31Z" />
      <path d="M18 30c-7-2-10-8-6-12 4-4 11 0 12 7" />
      <path d="M46 30c7-2 10-8 6-12-4-4-11 0-12 7" />
      <path d="M22 36c2 4 5 6 10 6s8-2 10-6" />
      <path d="M27 30h.01M37 30h.01" />
      <path d="M29 36c1.5 1 4.5 1 6 0" />
    </svg>
  );
}

function BombIcon() {
  return (
    <svg className="whack-target-icon" viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      <path className="target-fill" d="M18 35c0-10 8-18 18-18s18 8 18 18-8 18-18 18-18-8-18-18Z" />
      <path className="bomb-fuse" d="M43 21l6-6" />
      <path className="bomb-fuse" d="M48 14c3 0 5-1 7-4" />
      <path className="bomb-fuse" d="M39 17l5-5" />
      <path className="bomb-mark" d="M28 34h16" />
      <path className="bomb-mark" d="M36 26v16" />
    </svg>
  );
}

function MoleHole({ index, target, gameState, onPress }) {
  const isActive = target?.hole === index;
  const isBomb = isActive && target.type === "bomb";

  return (
    <button
      className={[
        "whack-hole",
        isActive ? "is-active" : "",
        isBomb ? "is-bomb" : "is-mole",
      ].filter(Boolean).join(" ")}
      type="button"
      onClick={() => onPress(index)}
      disabled={gameState !== "playing"}
      aria-label={isActive ? (isBomb ? "Bomb target" : "Mole target") : `Empty hole ${index + 1}`}
    >
      <span className="whack-hole-shadow" aria-hidden="true" />
      <span className="whack-target" aria-hidden="true">
        {isBomb ? <BombIcon /> : <MoleIcon />}
      </span>
    </button>
  );
}

function WhackAMoleBoard({ holeCount, activeTarget, gameState, playerName, nameError, submitError, lastResult, onNameChange, onStart, onPress, onRestart }) {
  return (
    <div className={`whack-board ${holeCount === DESKTOP_HOLES ? "is-wide" : "is-compact"}`} aria-label="Whack-a-Mole board">
      {Array.from({ length: holeCount }, (_, index) => (
        <MoleHole
          key={index}
          index={index}
          target={activeTarget}
          gameState={gameState}
          onPress={onPress}
        />
      ))}

      {gameState === "idle" && (
        <form className="whack-overlay whack-start" onSubmit={onStart}>
          <h2>ready?<span className="cursor-mark">_</span></h2>
          <label htmlFor="whack-player-name">Enter a nickname</label>
          <input
            id="whack-player-name"
            type="text"
            value={playerName}
            maxLength={MAX_NAME_LENGTH}
            autoComplete="off"
            inputMode="text"
            onChange={onNameChange}
          />
          {nameError && <p className="whack-error">{nameError}</p>}
          <button className="btn-secondary whack-action" type="submit">Start -&gt;</button>
        </form>
      )}

      {gameState === "game-over" && (
        <div className="whack-overlay whack-status" role="status">
          <h2>time<span className="cursor-mark">_</span></h2>
          <p>score {formatNumber(lastResult?.score ?? 0)}</p>
          {lastResult?.wasTopThree && <p className="whack-top-note">top 3 score_</p>}
          {submitError && <p className="whack-error">{submitError}</p>}
          <button className="btn-secondary whack-action" type="button" onClick={onRestart}>
            Play again -&gt;
          </button>
        </div>
      )}
    </div>
  );
}

function StatPanel({ score, timeLeft, level }) {
  return (
    <div className="whack-stat-grid" aria-label="Game status">
      <div>
        <span>Score</span>
        <strong>{formatNumber(score)}</strong>
      </div>
      <div>
        <span>Timer</span>
        <strong>{String(timeLeft).padStart(2, "0")}</strong>
      </div>
      <div>
        <span>Level</span>
        <strong>{String(level).padStart(2, "0")}</strong>
      </div>
    </div>
  );
}

function LeaderboardPanel({ leaderboard, leaderboardError }) {
  return (
    <div className="whack-leaderboard">
      <h2>Top 3</h2>
      {leaderboardError ? (
        <p className="whack-error">{leaderboardError}</p>
      ) : (
        <ol>
          {[0, 1, 2].map((index) => {
            const entry = leaderboard[index];
            return (
              <li key={index}>
                <span>{String(index + 1).padStart(2, "0")}</span>
                {entry ? (
                  <>
                    <strong>{entry.playerName}</strong>
                    <em>{formatNumber(entry.score)}</em>
                  </>
                ) : (
                  <strong className="whack-empty">-</strong>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}

export default function Play() {
  const [playerName, setPlayerName] = useState("");
  const [nameError, setNameError] = useState("");
  const [gameState, setGameState] = useState("idle");
  const [score, setScore] = useState(0);
  const [timeLeft, setTimeLeft] = useState(ROUND_SECONDS);
  const [activeTarget, setActiveTarget] = useState(null);
  const [leaderboard, setLeaderboard] = useState([]);
  const [leaderboardError, setLeaderboardError] = useState("");
  const [submitError, setSubmitError] = useState("");
  const [lastResult, setLastResult] = useState(null);
  const scoreSubmittedRef = useRef(false);
  const targetIdRef = useRef(0);
  const scoreRef = useRef(0);
  const timeLeftRef = useRef(ROUND_SECONDS);
  const holeCount = useHoleCount();
  const normalizedPlayerName = normalizeName(playerName);
  const level = getLevel(timeLeft);

  const fetchLeaderboard = useCallback(async () => {
    try {
      setLeaderboardError("");
      const response = await fetch("/api/snake", {
        headers: { Accept: "application/json" },
      });

      if (!response.ok) {
        throw new Error("Leaderboard request failed");
      }

      const data = await response.json();
      setLeaderboard(Array.isArray(data.leaderboard) ? data.leaderboard : []);
    } catch {
      setLeaderboardError("leaderboard offline_");
    }
  }, []);

  useEffect(() => {
    fetchLeaderboard();
  }, [fetchLeaderboard]);

  useEffect(() => {
    scoreRef.current = score;
  }, [score]);

  useEffect(() => {
    timeLeftRef.current = timeLeft;
  }, [timeLeft]);

  const resetRound = useCallback((nextState = "playing") => {
    scoreSubmittedRef.current = false;
    targetIdRef.current += 1;
    scoreRef.current = 0;
    timeLeftRef.current = ROUND_SECONDS;
    setScore(0);
    setTimeLeft(ROUND_SECONDS);
    setActiveTarget(null);
    setSubmitError("");
    setLastResult(null);
    setGameState(nextState);
  }, []);

  const startGame = (event) => {
    event.preventDefault();
    const nextName = normalizeName(playerName);

    if (!isValidName(nextName)) {
      setNameError("Use 1-16 letters, numbers, spaces, _, -, or .");
      return;
    }

    setPlayerName(nextName);
    setNameError("");
    resetRound("playing");
  };

  const finishRound = useCallback(() => {
    setGameState("game-over");
    setActiveTarget(null);
    setLastResult({
      score: scoreRef.current,
      wasTopThree: !leaderboardError && scoreRef.current > 0 && (
        leaderboard.length < 3 ||
        leaderboard.some((entry) => scoreRef.current > entry.score)
      ),
    });
  }, [leaderboard, leaderboardError]);

  useEffect(() => {
    if (gameState !== "playing") return undefined;

    const timer = window.setInterval(() => {
      setTimeLeft((current) => {
        if (current <= 1) {
          window.clearInterval(timer);
          finishRound();
          return 0;
        }

        return current - 1;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [finishRound, gameState]);

  useEffect(() => {
    if (gameState !== "playing") return undefined;

    let visibleTimer = 0;
    let restTimer = 0;
    let isCancelled = false;

    const scheduleTarget = () => {
      if (isCancelled || gameState !== "playing" || timeLeftRef.current <= 0) return;

      const currentLevel = getLevel(timeLeftRef.current);
      const currentTiming = getMoleTiming(currentLevel);
      const id = targetIdRef.current + 1;
      const isBomb = Math.random() < currentTiming.bombChance;

      targetIdRef.current = id;
      setActiveTarget({
        id,
        hole: Math.floor(Math.random() * holeCount),
        type: isBomb ? "bomb" : "mole",
      });

      visibleTimer = window.setTimeout(() => {
        setActiveTarget((target) => (target?.id === id ? null : target));
        restTimer = window.setTimeout(scheduleTarget, currentTiming.restMs);
      }, currentTiming.visibleMs);
    };

    restTimer = window.setTimeout(scheduleTarget, 260);

    return () => {
      isCancelled = true;
      window.clearTimeout(visibleTimer);
      window.clearTimeout(restTimer);
    };
  }, [gameState, holeCount]);

  useEffect(() => {
    if (gameState !== "game-over" || scoreSubmittedRef.current || !isValidName(normalizedPlayerName)) {
      return undefined;
    }

    const controller = new AbortController();
    scoreSubmittedRef.current = true;

    async function submitScore() {
      try {
        setSubmitError("");
        const response = await fetch("/api/snake", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify({
            playerName: normalizedPlayerName,
            score: scoreRef.current,
          }),
          signal: controller.signal,
        });

        if (!response.ok) {
          throw new Error("Score submission failed");
        }

        const data = await response.json();
        setLeaderboard(Array.isArray(data.leaderboard) ? data.leaderboard : []);
      } catch (error) {
        if (error.name !== "AbortError") {
          setSubmitError("score could not be saved_");
        }
      }
    }

    submitScore();
    return () => controller.abort();
  }, [gameState, normalizedPlayerName]);

  const handleHolePress = (holeIndex) => {
    if (gameState !== "playing" || activeTarget?.hole !== holeIndex) return;

    const target = activeTarget;
    setActiveTarget(null);
    setScore((current) => {
      const nextScore = target.type === "bomb" ? Math.max(0, current - 1) : current + 1;
      scoreRef.current = nextScore;
      return nextScore;
    });
  };

  return (
    <section className="section play-section">
      <div className="site-container">
        <div className="section-header play-header">
          <span className="section-kicker">06 / Play</span>
          <h1 className="section-title">whack-a-mole<span className="cursor-mark">_</span></h1>
          <p className="section-copy">Hit moles. Avoid bombs. Thirty seconds.</p>
        </div>

        <div className="play-layout whack-layout">
          <div className="whack-panel">
            <WhackAMoleBoard
              holeCount={holeCount}
              activeTarget={activeTarget}
              gameState={gameState}
              playerName={playerName}
              nameError={nameError}
              submitError={submitError}
              lastResult={lastResult}
              onNameChange={(event) => {
                setPlayerName(event.target.value);
                setNameError("");
              }}
              onStart={startGame}
              onPress={handleHolePress}
              onRestart={() => resetRound("playing")}
            />
          </div>

          <aside className="whack-side">
            <StatPanel score={score} timeLeft={timeLeft} level={level} />
            <div className="whack-controls">
              {gameState === "idle" ? (
                <span className="whack-muted">enter nickname to start_</span>
              ) : (
                <button className="btn-secondary whack-action" type="button" onClick={() => resetRound("playing")}>
                  Restart -&gt;
                </button>
              )}
              <p>Mole +1. Bomb -1. Faster targets as the timer drops.</p>
            </div>

            <LeaderboardPanel leaderboard={leaderboard} leaderboardError={leaderboardError} />
          </aside>
        </div>
      </div>
    </section>
  );
}
