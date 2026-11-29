-- =============================================================================
-- Neon PostgreSQL Schema: Global Leaderboard (snake_scores)
-- =============================================================================
-- Purpose:
--   Migrates the portfolio game leaderboard from Supabase to Neon PostgreSQL
--   while preserving existing UUID record identifiers, player names, scores,
--   and original created_at timestamps for deterministic tie-breaking.
--
-- Unverified Live Supabase Details:
--   1. The application queries only `player_name`, `score`, and `created_at`
--      on table `snake_scores` (see api/snake.js).
--   2. Standard Supabase tables use `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`.
--      Whether the live Supabase table contains additional unused metadata
--      columns (e.g. `updated_at`) is unverified in the repository.
--   3. The maximum score constraint is kept at `score <= 400` (matching the
--      existing MAX_SCORE = 400 in api/snake.js) so historical Snake scores
--      from Supabase can be imported without constraint violations before any
--      game-specific score cap is tightened.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS snake_scores (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  player_name TEXT NOT NULL CHECK (
    char_length(btrim(player_name)) BETWEEN 1 AND 16
    AND player_name ~ '^[A-Za-z0-9 _.-]{1,16}$'
  ),
  score INTEGER NOT NULL CHECK (score >= 0 AND score <= 400),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Composite index matching the exact leaderboard query:
-- ORDER BY score DESC, created_at ASC LIMIT 3
CREATE INDEX IF NOT EXISTS idx_snake_scores_leaderboard
  ON snake_scores (score DESC, created_at ASC);
