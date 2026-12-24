-- =============================================================================
-- CalorieMate — Initial Schema Migration
-- Version: 001
-- Description: Creates all core tables, indexes, constraints and RLS policies.
-- =============================================================================

-- Enable UUID generation
create extension if not exists "pgcrypto";

-- =============================================================================
-- ENUMS
-- =============================================================================

create type unit_system as enum ('metric', 'imperial');
create type biological_sex as enum ('male', 'female');
create type activity_level as enum (
  'sedentary',
  'lightly_active',
  'moderately_active',
  'very_active',
  'extremely_active'
);
create type fitness_goal_type as enum ('lose_weight', 'gain_muscle', 'maintain_weight');
create type meal_type as enum ('breakfast', 'lunch', 'dinner', 'snack');
create type nutrition_source as enum ('usda', 'curated_indian', 'user_created', 'ai_estimated');

-- =============================================================================
-- TABLE: profiles
-- One row per auth.users entry. Created automatically via trigger on sign-up.
-- =============================================================================

create table public.profiles (
  id                    uuid primary key references auth.users(id) on delete cascade,
  first_name            text not null default '',
  date_of_birth         date,
  biological_sex        biological_sex,
  height_cm             numeric(5, 1) check (height_cm > 0 and height_cm < 300),
  weight_kg             numeric(5, 2) check (weight_kg > 0 and weight_kg < 700),
  unit_system           unit_system not null default 'metric',
  dietary_preferences   text[] not null default '{}',
  allergies             text[] not null default '{}',
  food_preferences      text[] not null default '{}',
  onboarding_completed  boolean not null default false,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);

comment on table public.profiles is 'Extended user profile data. id matches auth.users.id.';

-- =============================================================================
-- TABLE: fitness_goals
-- Tracks the user's current and historical goals.
-- =============================================================================

create table public.fitness_goals (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references public.profiles(id) on delete cascade,
  goal_type       fitness_goal_type not null,
  target_weight_kg numeric(5, 2) check (target_weight_kg > 0 and target_weight_kg < 700),
  activity_level  activity_level not null default 'sedentary',
  is_active       boolean not null default true,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

comment on table public.fitness_goals is 'User fitness goals. Only one is_active = true per user at any time.';

create index idx_fitness_goals_user_id on public.fitness_goals(user_id);
create index idx_fitness_goals_active on public.fitness_goals(user_id, is_active) where is_active = true;

-- =============================================================================
-- TABLE: daily_targets
-- Personalized calorie and macro targets. Revised whenever the user updates
-- their goal or stats.
-- =============================================================================

create table public.daily_targets (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references public.profiles(id) on delete cascade,
  calories_kcal   numeric(7, 1) not null check (calories_kcal > 0),
  protein_g       numeric(6, 1) not null check (protein_g >= 0),
  carbs_g         numeric(6, 1) not null check (carbs_g >= 0),
  fat_g           numeric(6, 1) not null check (fat_g >= 0),
  fiber_g         numeric(5, 1) not null default 25 check (fiber_g >= 0),
  water_ml        integer not null default 2000 check (water_ml >= 0),
  effective_date  date not null default current_date,
  created_at      timestamptz not null default now(),
  unique (user_id, effective_date)
);

comment on table public.daily_targets is 'Personalized daily nutrition targets per user per date.';

create index idx_daily_targets_user_date on public.daily_targets(user_id, effective_date desc);

-- =============================================================================
-- TABLE: food_items
-- Global food database + user-created private foods.
-- is_public = true  → shared across all users (USDA / curated data)
-- is_public = false → private to created_by user
-- =============================================================================

create table public.food_items (
  id                        uuid primary key default gen_random_uuid(),
  name                      text not null,
  name_aliases              text[] not null default '{}',
  brand                     text,
  calories_per_100g         numeric(7, 2) not null check (calories_per_100g >= 0),
  protein_per_100g          numeric(6, 2) not null default 0 check (protein_per_100g >= 0),
  carbs_per_100g            numeric(6, 2) not null default 0 check (carbs_per_100g >= 0),
  fat_per_100g              numeric(6, 2) not null default 0 check (fat_per_100g >= 0),
  fiber_per_100g            numeric(6, 2) not null default 0 check (fiber_per_100g >= 0),
  sugar_per_100g            numeric(6, 2) not null default 0 check (sugar_per_100g >= 0),
  saturated_fat_per_100g    numeric(6, 2) not null default 0 check (saturated_fat_per_100g >= 0),
  sodium_per_100g           numeric(7, 2) not null default 0 check (sodium_per_100g >= 0),
  serving_size_g            numeric(6, 1) check (serving_size_g > 0),
  serving_description       text,
  source                    nutrition_source not null default 'user_created',
  source_id                 text,            -- e.g. USDA FDC ID
  is_public                 boolean not null default true,
  created_by                uuid references public.profiles(id) on delete set null,
  created_at                timestamptz not null default now(),
  updated_at                timestamptz not null default now()
);

comment on table public.food_items is 'Food nutrition database. Public rows are global; private rows belong to created_by.';

create index idx_food_items_name on public.food_items using gin (to_tsvector('english', name));
create index idx_food_items_source_id on public.food_items(source, source_id) where source_id is not null;
create index idx_food_items_public on public.food_items(is_public);
create index idx_food_items_created_by on public.food_items(created_by) where created_by is not null;

-- =============================================================================
-- TABLE: meals
-- A meal is a container (Breakfast, Lunch, etc.) for a given user on a date.
-- Denormalized totals are kept in sync via trigger.
-- =============================================================================

create table public.meals (
  id                    uuid primary key default gen_random_uuid(),
  user_id               uuid not null references public.profiles(id) on delete cascade,
  meal_type             meal_type not null,
  meal_date             date not null default current_date,
  name                  text,
  image_path            text,              -- Supabase Storage object path
  notes                 text,
  total_calories_kcal   numeric(7, 1) not null default 0,
  total_protein_g       numeric(6, 1) not null default 0,
  total_carbs_g         numeric(6, 1) not null default 0,
  total_fat_g           numeric(6, 1) not null default 0,
  total_fiber_g         numeric(6, 1) not null default 0,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);

comment on table public.meals is 'User meal containers with denormalized nutrition totals.';

create index idx_meals_user_date on public.meals(user_id, meal_date desc);
create index idx_meals_user_type_date on public.meals(user_id, meal_type, meal_date desc);

-- =============================================================================
-- TABLE: meal_items
-- Individual food entries within a meal.
-- =============================================================================

create table public.meal_items (
  id                    uuid primary key default gen_random_uuid(),
  meal_id               uuid not null references public.meals(id) on delete cascade,
  user_id               uuid not null references public.profiles(id) on delete cascade,
  food_item_id          uuid references public.food_items(id) on delete set null,
  food_name             text not null,         -- snapshot at log time
  quantity_g            numeric(7, 2) not null check (quantity_g > 0),
  preparation_notes     text,
  -- Calculated nutrition (quantity_g / 100 × per_100g values)
  calories_kcal         numeric(7, 2) not null check (calories_kcal >= 0),
  protein_g             numeric(6, 2) not null default 0 check (protein_g >= 0),
  carbs_g               numeric(6, 2) not null default 0 check (carbs_g >= 0),
  fat_g                 numeric(6, 2) not null default 0 check (fat_g >= 0),
  fiber_g               numeric(6, 2) not null default 0 check (fiber_g >= 0),
  sugar_g               numeric(6, 2) not null default 0 check (sugar_g >= 0),
  saturated_fat_g       numeric(6, 2) not null default 0 check (saturated_fat_g >= 0),
  sodium_mg             numeric(7, 2) not null default 0 check (sodium_mg >= 0),
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);

comment on table public.meal_items is 'Individual food items within a meal with computed nutrition values.';

create index idx_meal_items_meal_id on public.meal_items(meal_id);
create index idx_meal_items_user_id on public.meal_items(user_id);
create index idx_meal_items_food_item_id on public.meal_items(food_item_id) where food_item_id is not null;

-- =============================================================================
-- TRIGGER: update meals totals when meal_items change
-- =============================================================================

create or replace function public.update_meal_totals()
returns trigger language plpgsql security definer as $$
declare
  v_meal_id uuid;
begin
  -- Determine which meal to update
  if (tg_op = 'DELETE') then
    v_meal_id := old.meal_id;
  else
    v_meal_id := new.meal_id;
  end if;

  update public.meals
  set
    total_calories_kcal = coalesce((select sum(calories_kcal) from public.meal_items where meal_id = v_meal_id), 0),
    total_protein_g     = coalesce((select sum(protein_g)     from public.meal_items where meal_id = v_meal_id), 0),
    total_carbs_g       = coalesce((select sum(carbs_g)       from public.meal_items where meal_id = v_meal_id), 0),
    total_fat_g         = coalesce((select sum(fat_g)         from public.meal_items where meal_id = v_meal_id), 0),
    total_fiber_g       = coalesce((select sum(fiber_g)       from public.meal_items where meal_id = v_meal_id), 0),
    updated_at          = now()
  where id = v_meal_id;

  return coalesce(new, old);
end;
$$;

create trigger trg_meal_items_update_totals
  after insert or update or delete on public.meal_items
  for each row execute function public.update_meal_totals();

-- =============================================================================
-- TABLE: weight_logs
-- =============================================================================

create table public.weight_logs (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  weight_kg   numeric(5, 2) not null check (weight_kg > 0 and weight_kg < 700),
  logged_at   date not null default current_date,
  notes       text,
  created_at  timestamptz not null default now(),
  unique (user_id, logged_at)
);

comment on table public.weight_logs is 'Daily weight entries per user.';

create index idx_weight_logs_user_date on public.weight_logs(user_id, logged_at desc);

-- =============================================================================
-- TABLE: activity_logs
-- =============================================================================

create table public.activity_logs (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid not null references public.profiles(id) on delete cascade,
  activity_name       text not null,
  duration_minutes    integer not null check (duration_minutes > 0),
  calories_burned     integer check (calories_burned >= 0),
  logged_at           date not null default current_date,
  notes               text,
  created_at          timestamptz not null default now()
);

comment on table public.activity_logs is 'User physical activity entries.';

create index idx_activity_logs_user_date on public.activity_logs(user_id, logged_at desc);

-- =============================================================================
-- TABLE: saved_meals
-- =============================================================================

create table public.saved_meals (
  id                    uuid primary key default gen_random_uuid(),
  user_id               uuid not null references public.profiles(id) on delete cascade,
  name                  text not null,
  meal_items            jsonb not null default '[]',
  total_calories_kcal   numeric(7, 1) not null default 0,
  total_protein_g       numeric(6, 1) not null default 0,
  total_carbs_g         numeric(6, 1) not null default 0,
  total_fat_g           numeric(6, 1) not null default 0,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);

comment on table public.saved_meals is 'User-saved meal templates for quick re-logging.';

create index idx_saved_meals_user_id on public.saved_meals(user_id);

-- =============================================================================
-- TABLE: water_logs
-- =============================================================================

create table public.water_logs (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  amount_ml   integer not null check (amount_ml > 0),
  logged_at   timestamptz not null default now(),
  created_at  timestamptz not null default now()
);

comment on table public.water_logs is 'Water intake entries.';

create index idx_water_logs_user_date on public.water_logs(user_id, logged_at desc);

-- =============================================================================
-- TABLE: nutrition_analysis_logs
-- Records every AI analysis request for auditing and cost tracking.
-- =============================================================================

create table public.nutrition_analysis_logs (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid not null references public.profiles(id) on delete cascade,
  image_path          text,
  prompt_text         text,
  ai_model            text not null,
  ai_response_raw     jsonb not null default '{}',
  items_identified    integer not null default 0,
  confidence_avg      numeric(4, 3) check (confidence_avg >= 0 and confidence_avg <= 1),
  tokens_used         integer check (tokens_used >= 0),
  processing_ms       integer check (processing_ms >= 0),
  meal_id             uuid references public.meals(id) on delete set null,
  created_at          timestamptz not null default now()
);

comment on table public.nutrition_analysis_logs is 'Audit log of every OpenAI food analysis request.';

create index idx_analysis_logs_user_id on public.nutrition_analysis_logs(user_id);
create index idx_analysis_logs_meal_id on public.nutrition_analysis_logs(meal_id) where meal_id is not null;

-- =============================================================================
-- TRIGGER: auto-create profile on new user sign-up
-- =============================================================================

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer as $$
begin
  insert into public.profiles (id, first_name)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'first_name', '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger trg_on_new_user
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- =============================================================================
-- TRIGGER: update updated_at timestamps automatically
-- =============================================================================

create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

create trigger trg_fitness_goals_updated_at
  before update on public.fitness_goals
  for each row execute function public.set_updated_at();

create trigger trg_meals_updated_at
  before update on public.meals
  for each row execute function public.set_updated_at();

create trigger trg_meal_items_updated_at
  before update on public.meal_items
  for each row execute function public.set_updated_at();

create trigger trg_food_items_updated_at
  before update on public.food_items
  for each row execute function public.set_updated_at();

create trigger trg_saved_meals_updated_at
  before update on public.saved_meals
  for each row execute function public.set_updated_at();

-- =============================================================================
-- ROW LEVEL SECURITY
-- =============================================================================

-- Enable RLS on every user-owned table
alter table public.profiles            enable row level security;
alter table public.fitness_goals       enable row level security;
alter table public.daily_targets       enable row level security;
alter table public.meals               enable row level security;
alter table public.meal_items          enable row level security;
alter table public.weight_logs         enable row level security;
alter table public.activity_logs       enable row level security;
alter table public.saved_meals         enable row level security;
alter table public.water_logs          enable row level security;
alter table public.nutrition_analysis_logs enable row level security;

-- food_items: public rows readable by anyone authenticated; private rows only by creator
alter table public.food_items          enable row level security;

-- ─── profiles ────────────────────────────────────────────────────────────────

create policy "profiles: users can read own profile"
  on public.profiles for select
  using (auth.uid() = id);

create policy "profiles: users can update own profile"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- Insert is handled by the trigger (service role); users cannot directly insert.

-- ─── fitness_goals ───────────────────────────────────────────────────────────

create policy "fitness_goals: users can read own goals"
  on public.fitness_goals for select
  using (auth.uid() = user_id);

create policy "fitness_goals: users can insert own goals"
  on public.fitness_goals for insert
  with check (auth.uid() = user_id);

create policy "fitness_goals: users can update own goals"
  on public.fitness_goals for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "fitness_goals: users can delete own goals"
  on public.fitness_goals for delete
  using (auth.uid() = user_id);

-- ─── daily_targets ───────────────────────────────────────────────────────────

create policy "daily_targets: users can read own targets"
  on public.daily_targets for select
  using (auth.uid() = user_id);

create policy "daily_targets: users can insert own targets"
  on public.daily_targets for insert
  with check (auth.uid() = user_id);

create policy "daily_targets: users can update own targets"
  on public.daily_targets for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ─── food_items ──────────────────────────────────────────────────────────────

create policy "food_items: authenticated users can read public foods"
  on public.food_items for select
  using (auth.uid() is not null and (is_public = true or created_by = auth.uid()));

create policy "food_items: users can insert own private foods"
  on public.food_items for insert
  with check (auth.uid() = created_by and is_public = false);

create policy "food_items: users can update own private foods"
  on public.food_items for update
  using (auth.uid() = created_by and is_public = false)
  with check (auth.uid() = created_by);

create policy "food_items: users can delete own private foods"
  on public.food_items for delete
  using (auth.uid() = created_by and is_public = false);

-- ─── meals ───────────────────────────────────────────────────────────────────

create policy "meals: users can read own meals"
  on public.meals for select
  using (auth.uid() = user_id);

create policy "meals: users can insert own meals"
  on public.meals for insert
  with check (auth.uid() = user_id);

create policy "meals: users can update own meals"
  on public.meals for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "meals: users can delete own meals"
  on public.meals for delete
  using (auth.uid() = user_id);

-- ─── meal_items ──────────────────────────────────────────────────────────────

create policy "meal_items: users can read own items"
  on public.meal_items for select
  using (auth.uid() = user_id);

create policy "meal_items: users can insert own items"
  on public.meal_items for insert
  with check (auth.uid() = user_id);

create policy "meal_items: users can update own items"
  on public.meal_items for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "meal_items: users can delete own items"
  on public.meal_items for delete
  using (auth.uid() = user_id);

-- ─── weight_logs ─────────────────────────────────────────────────────────────

create policy "weight_logs: users can read own logs"
  on public.weight_logs for select
  using (auth.uid() = user_id);

create policy "weight_logs: users can insert own logs"
  on public.weight_logs for insert
  with check (auth.uid() = user_id);

create policy "weight_logs: users can update own logs"
  on public.weight_logs for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "weight_logs: users can delete own logs"
  on public.weight_logs for delete
  using (auth.uid() = user_id);

-- ─── activity_logs ───────────────────────────────────────────────────────────

create policy "activity_logs: users can read own logs"
  on public.activity_logs for select
  using (auth.uid() = user_id);

create policy "activity_logs: users can insert own logs"
  on public.activity_logs for insert
  with check (auth.uid() = user_id);

create policy "activity_logs: users can delete own logs"
  on public.activity_logs for delete
  using (auth.uid() = user_id);

-- ─── saved_meals ─────────────────────────────────────────────────────────────

create policy "saved_meals: users can read own saved meals"
  on public.saved_meals for select
  using (auth.uid() = user_id);

create policy "saved_meals: users can insert own saved meals"
  on public.saved_meals for insert
  with check (auth.uid() = user_id);

create policy "saved_meals: users can update own saved meals"
  on public.saved_meals for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "saved_meals: users can delete own saved meals"
  on public.saved_meals for delete
  using (auth.uid() = user_id);

-- ─── water_logs ──────────────────────────────────────────────────────────────

create policy "water_logs: users can read own logs"
  on public.water_logs for select
  using (auth.uid() = user_id);

create policy "water_logs: users can insert own logs"
  on public.water_logs for insert
  with check (auth.uid() = user_id);

create policy "water_logs: users can delete own logs"
  on public.water_logs for delete
  using (auth.uid() = user_id);

-- ─── nutrition_analysis_logs ─────────────────────────────────────────────────

create policy "analysis_logs: users can read own logs"
  on public.nutrition_analysis_logs for select
  using (auth.uid() = user_id);

create policy "analysis_logs: users can insert own logs"
  on public.nutrition_analysis_logs for insert
  with check (auth.uid() = user_id);

-- =============================================================================
-- STORAGE BUCKET: food-images
-- =============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'food-images',
  'food-images',
  false,                              -- private bucket; use signed URLs
  10485760,                           -- 10 MB limit per file
  array['image/jpeg', 'image/png', 'image/webp', 'image/heic']
)
on conflict (id) do nothing;

-- Users can upload to their own folder: food-images/{user_id}/...
create policy "food_images: users can upload own images"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'food-images' and
    (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "food_images: users can read own images"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'food-images' and
    (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "food_images: users can delete own images"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'food-images' and
    (storage.foldername(name))[1] = auth.uid()::text
  );
