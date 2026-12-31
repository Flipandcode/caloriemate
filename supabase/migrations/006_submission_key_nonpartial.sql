-- =============================================================================
-- MIGRATION 006: Replace partial submission_key index with a non-partial one.
--
-- The partial index from 005 (`WHERE submission_key IS NOT NULL`) is
-- incompatible with PostgREST upsert — Supabase rejects the ON CONFLICT
-- target because it cannot match a partial index.
--
-- A non-partial unique index on (user_id, submission_key) lets the upsert
-- work correctly. NULL values in submission_key are never considered equal
-- by Postgres unique indexes, so rows with NULL do not conflict with each
-- other — the NULL case is naturally safe without a WHERE predicate.
-- =============================================================================

drop index if exists uq_meal_items_user_submission_key;

create unique index uq_meal_items_user_submission_key
  on public.meal_items(user_id, submission_key);
