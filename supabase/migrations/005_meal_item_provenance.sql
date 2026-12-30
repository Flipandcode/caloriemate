-- =============================================================================
-- MIGRATION 005: Persist nutrition provenance on meal_items
-- Addresses audit findings C1, H1 and H2.
--
-- 1. nutrition_source  — which tier produced the stored nutrition values:
--    'usda'         USDA FoodData Central (live fetch or cached row)
--    'database'     local curated Indian food or user-created food row
--    'ai_estimated'  AI nutrition estimator fallback (NOT verified data)
--    'zero'         no source resolved anything — stored as 0 kcal
--    'unknown'      legacy rows written before this migration
--
-- 2. analysis_input_type — where the item's preparation_notes originated:
--    'image'  notes were written by an AI model from a photo; explicit
--             ingredient quantities in them are model inferences and must not
--             be treated as user-confirmed addon quantities
--    'text'   notes came from the user's typed description
--    'user'   notes were written/edited by the user in the review screen
--
-- Both columns are additive. The update_meal_totals trigger only aggregates
-- numeric nutrition columns, so it is unaffected.
-- =============================================================================

alter table public.meal_items
  add column if not exists nutrition_source text not null default 'unknown',
  add column if not exists analysis_input_type text;

alter table public.meal_items
  drop constraint if exists meal_items_nutrition_source_check;

alter table public.meal_items
  add constraint meal_items_nutrition_source_check
  check (nutrition_source in ('usda', 'database', 'ai_estimated', 'zero', 'unknown'));

alter table public.meal_items
  drop constraint if exists meal_items_analysis_input_type_check;

alter table public.meal_items
  add constraint meal_items_analysis_input_type_check
  check (analysis_input_type is null or analysis_input_type in ('image', 'text', 'user'));

comment on column public.meal_items.nutrition_source is
  'Which lookup tier produced the stored nutrition values: usda | database | ai_estimated | zero | unknown (legacy).';
comment on column public.meal_items.analysis_input_type is
  'Origin of preparation_notes: image (model-authored), text (user description), user (manually edited), null (search-selected item with no notes).';

-- =============================================================================
-- Part 2 — server-side provenance binding and submission idempotency
-- (audit findings H2 and H6)
--
-- nutrition_analysis_logs.input_type records how the logged analysis was
-- produced ('image' | 'text'). Meal creation can then bind an item's
-- provenance to the stored analysis row instead of trusting a client-claimed
-- analysis_input_type.
--
-- meal_items.analysis_log_id links an item to the analysis that produced it.
--
-- meal_items.ingredient_notes stores the review-screen ingredients field
-- separately from preparation_notes so web and mobile submit identical shapes
-- and addon parsing sees one canonical combined string server-side.
--
-- meal_items.submission_key carries a client-generated idempotency key so a
-- retried POST /api/meals (e.g. after a mobile network timeout) cannot
-- duplicate items. The unique partial index makes the guard race-safe.
-- =============================================================================

alter table public.nutrition_analysis_logs
  add column if not exists input_type text;

alter table public.nutrition_analysis_logs
  drop constraint if exists analysis_logs_input_type_check;

alter table public.nutrition_analysis_logs
  add constraint analysis_logs_input_type_check
  check (input_type is null or input_type in ('image', 'text'));

-- Backfill from existing rows: prompt_text is only set for text analyses.
update public.nutrition_analysis_logs
   set input_type = case when prompt_text is null then 'image' else 'text' end
 where input_type is null;

alter table public.nutrition_analysis_logs
  alter column input_type set not null;

comment on column public.nutrition_analysis_logs.input_type is
  'How this analysis was produced: image (photo) or text (typed description).';

alter table public.meal_items
  add column if not exists ingredient_notes text,
  add column if not exists analysis_log_id uuid
    references public.nutrition_analysis_logs(id) on delete set null,
  add column if not exists submission_key text;

alter table public.meal_items
  drop constraint if exists meal_items_submission_key_check;

alter table public.meal_items
  add constraint meal_items_submission_key_check
  check (submission_key is null or (length(submission_key) between 8 and 64));

create unique index if not exists uq_meal_items_user_submission_key
  on public.meal_items(user_id, submission_key)
  where submission_key is not null;

comment on column public.meal_items.ingredient_notes is
  'Ingredients field from the review screen, stored separately from preparation_notes.';
comment on column public.meal_items.analysis_log_id is
  'Analysis log row that produced this item; enables server-side provenance binding.';
comment on column public.meal_items.submission_key is
  'Client-generated idempotency key for the submission that inserted this item.';

