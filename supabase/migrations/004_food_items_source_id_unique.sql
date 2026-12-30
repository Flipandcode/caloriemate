-- =============================================================================
-- CalorieMate — Migration 004
-- Adds unique constraint on (source, source_id) for food_items
-- Required for USDA cache upsert to work correctly
-- =============================================================================

-- Remove any duplicates before adding the constraint
delete from public.food_items a
using public.food_items b
where a.id > b.id
  and a.source = b.source
  and a.source_id = b.source_id
  and a.source_id is not null;

-- Add unique constraint
alter table public.food_items
  add constraint food_items_source_source_id_unique
  unique (source, source_id);
