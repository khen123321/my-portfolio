-- =============================================================================
-- Idempotent Historical Score Import Template (Supabase -> Neon PostgreSQL)
-- =============================================================================
-- Instructions (DO NOT EXECUTE UNTIL PRODUCTION CUTOVER PREPARATION):
--
-- Step 1: Export existing records from Supabase SQL Editor (read-only):
--   SELECT id, player_name, score, created_at
--   FROM public.snake_scores
--   ORDER BY created_at ASC;
--
-- Step 2: Replace the example placeholder row below with the exported rows
--   and run against your Neon database after applying `db/schema.sql`.
--   `ON CONFLICT (id) DO NOTHING` guarantees idempotency so re-running the
--   import will never duplicate rows or overwrite original timestamps.
--
-- Optional Game Separation Strategy (Snake vs. Whack-a-Mole):
--   If historical Snake scores (e.g. scores > 35) exist in Supabase and should
--   be preserved without permanently locking out Whack-a-Mole players, you can
--   either:
--     A) Archive historical Snake records into `snake_scores_legacy` with the
--        exact same schema before starting fresh for Whack-a-Mole, OR
--     B) Add a `game_mode TEXT NOT NULL DEFAULT 'whack-a-mole'` column (marking
--        imported legacy rows as `'snake'`) and filter the Top 3 query by
--        `WHERE game_mode = 'whack-a-mole'`.
-- =============================================================================

BEGIN;

-- Example idempotent insert (uncomment and populate with exported Supabase rows):
-- INSERT INTO snake_scores (id, player_name, score, created_at)
-- VALUES
--   ('00000000-0000-4000-8000-000000000001', 'PLAYER_ONE', 25, '2026-08-28T15:08:13.000Z'::timestamptz)
-- ON CONFLICT (id) DO NOTHING;

COMMIT;

-- Verification query (must match current Top 3 ordering):
-- SELECT id, player_name, score, created_at
-- FROM snake_scores
-- ORDER BY score DESC, created_at ASC
-- LIMIT 3;
