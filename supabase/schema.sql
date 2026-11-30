-- =====================================================================
-- Plate · Nutrition & Expense Tracker — Supabase schema
-- Run this whole file once in Supabase Dashboard -> SQL Editor.
-- Then run supabase/seed.sql to load the predefined food database.
-- Safe to re-run: objects are created with IF NOT EXISTS / OR REPLACE.
-- =====================================================================

-- gen_random_uuid() is built into PostgreSQL 13+ (Supabase uses 15+).

-- ---------------------------------------------------------------------
-- Profiles (one row per auth user)
-- ---------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text check (char_length(display_name) <= 80),
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- User preferences
-- ---------------------------------------------------------------------
create table if not exists public.user_preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,
  theme text not null default 'system' check (theme in ('system', 'light', 'dark')),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Goals (one row per user, editable)
-- ---------------------------------------------------------------------
create table if not exists public.user_goals (
  user_id uuid primary key references auth.users (id) on delete cascade,
  goal_type text not null default 'loss' check (goal_type in ('loss', 'gain', 'maintain')),
  start_weight_kg numeric(5,1) check (start_weight_kg between 20 and 400),
  target_weight_kg numeric(5,1) check (target_weight_kg between 20 and 400),
  target_date date,
  kcal_goal integer check (kcal_goal between 800 and 8000),
  protein_goal_g integer check (protein_goal_g between 0 and 600),
  carbs_goal_g integer check (carbs_goal_g between 0 and 1200),
  fat_goal_g integer check (fat_goal_g between 0 and 500),
  weekly_budget_eur numeric(10,2) check (weekly_budget_eur >= 0),
  monthly_budget_eur numeric(10,2) check (monthly_budget_eur >= 0),
  updated_at timestamptz not null default now()
);

-- Body data for automatic calorie/macro targets (also in migrations/002_auto_targets.sql).
alter table public.user_goals add column if not exists sex text check (sex in ('male', 'female'));
alter table public.user_goals add column if not exists birth_year integer check (birth_year between 1900 and 2100);
alter table public.user_goals add column if not exists height_cm numeric(4,1) check (height_cm between 100 and 250);
alter table public.user_goals add column if not exists activity text check (activity in ('sedentary', 'light', 'moderate', 'active', 'very_active'));
alter table public.user_goals add column if not exists pace_kg_week numeric(3,2) not null default 0.5 check (pace_kg_week between 0.1 and 1.0);
alter table public.user_goals add column if not exists auto_targets boolean not null default true;

-- ---------------------------------------------------------------------
-- Foods: predefined (user_id is null) and custom (user_id = owner)
-- All nutrition values are per 100 g.
-- ---------------------------------------------------------------------
create table if not exists public.foods (
  id uuid primary key default gen_random_uuid(),
  -- null = predefined food (seeded from the SQL editor, where auth.uid() is null)
  user_id uuid default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 120),
  category text not null check (char_length(category) between 1 and 60),
  state text not null default 'na' check (state in ('raw', 'cooked', 'na')),
  kcal_100g numeric(6,1) not null check (kcal_100g >= 0 and kcal_100g <= 900),
  protein_100g numeric(5,1) not null default 0 check (protein_100g >= 0 and protein_100g <= 100),
  carbs_100g numeric(5,1) not null default 0 check (carbs_100g >= 0 and carbs_100g <= 100),
  fat_100g numeric(5,1) not null default 0 check (fat_100g >= 0 and fat_100g <= 100),
  serving_g numeric(7,1) not null default 100 check (serving_g > 0 and serving_g <= 5000),
  -- Optional purchase info for custom foods, used to estimate portion cost
  purchase_price_eur numeric(10,2) check (purchase_price_eur >= 0),
  purchase_qty_g numeric(10,1) check (purchase_qty_g > 0),
  source text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint macros_le_100 check (protein_100g + carbs_100g + fat_100g <= 100.5),
  constraint price_pair check ((purchase_price_eur is null) = (purchase_qty_g is null))
);

create index if not exists foods_user_idx on public.foods (user_id);
create index if not exists foods_name_idx on public.foods (lower(name));
create unique index if not exists foods_predefined_unique
  on public.foods (lower(name), state) where user_id is null;

-- ---------------------------------------------------------------------
-- Food consumption records.
-- Nutrition and cost are SNAPSHOTTED at log time so history never
-- changes if a food is later edited or deleted.
-- ---------------------------------------------------------------------
create table if not exists public.food_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  entry_date date not null,
  meal text not null check (meal in ('breakfast', 'lunch', 'dinner', 'snack')),
  food_id uuid references public.foods (id) on delete set null,
  food_name text not null check (char_length(food_name) between 1 and 120),
  category text not null,
  state text not null default 'na' check (state in ('raw', 'cooked', 'na')),
  quantity_g numeric(7,1) not null check (quantity_g > 0 and quantity_g <= 5000),
  -- per-100 g snapshot
  kcal_100g numeric(6,1) not null check (kcal_100g >= 0),
  protein_100g numeric(5,1) not null check (protein_100g >= 0),
  carbs_100g numeric(5,1) not null check (carbs_100g >= 0),
  fat_100g numeric(5,1) not null check (fat_100g >= 0),
  -- computed totals for this portion (kept in sync by trigger below)
  kcal numeric(8,1) not null default 0,
  protein_g numeric(7,1) not null default 0,
  carbs_g numeric(7,1) not null default 0,
  fat_g numeric(7,1) not null default 0,
  -- estimated cost of this portion (NOT a grocery expense)
  price_per_kg_eur numeric(10,2) check (price_per_kg_eur >= 0),
  cost_eur numeric(10,2) check (cost_eur >= 0),
  created_at timestamptz not null default now()
);

create index if not exists food_entries_user_date_idx on public.food_entries (user_id, entry_date);

-- Totals are always derived server-side from quantity x per-100 g values,
-- so a buggy or tampered client cannot store inconsistent numbers.
create or replace function public.compute_entry_totals()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.kcal := round(new.kcal_100g * new.quantity_g / 100, 1);
  new.protein_g := round(new.protein_100g * new.quantity_g / 100, 1);
  new.carbs_g := round(new.carbs_100g * new.quantity_g / 100, 1);
  new.fat_g := round(new.fat_100g * new.quantity_g / 100, 1);
  if new.price_per_kg_eur is not null then
    new.cost_eur := round(new.price_per_kg_eur * new.quantity_g / 1000, 2);
  else
    new.cost_eur := null;
  end if;
  return new;
end;
$$;

drop trigger if exists food_entries_totals on public.food_entries;
create trigger food_entries_totals
  before insert or update on public.food_entries
  for each row execute function public.compute_entry_totals();

-- ---------------------------------------------------------------------
-- Grocery purchases (actual money spent)
-- ---------------------------------------------------------------------
create table if not exists public.grocery_purchases (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  purchase_date date not null,
  food_id uuid references public.foods (id) on delete set null,
  item_name text not null check (char_length(trim(item_name)) between 1 and 120),
  category text not null default 'Other',
  quantity_g numeric(10,1) not null check (quantity_g > 0 and quantity_g <= 1000000),
  price_eur numeric(10,2) not null check (price_eur >= 0 and price_eur <= 100000),
  store text check (char_length(store) <= 80),
  notes text check (char_length(notes) <= 500),
  created_at timestamptz not null default now()
);

create index if not exists grocery_user_date_idx on public.grocery_purchases (user_id, purchase_date);
create index if not exists grocery_user_food_idx on public.grocery_purchases (user_id, food_id);

-- ---------------------------------------------------------------------
-- Weight history (one reading per day)
-- ---------------------------------------------------------------------
create table if not exists public.weight_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  log_date date not null,
  weight_kg numeric(5,1) not null check (weight_kg between 20 and 400),
  created_at timestamptz not null default now(),
  unique (user_id, log_date)
);

-- ---------------------------------------------------------------------
-- Daily totals view (respects RLS of the caller)
-- ---------------------------------------------------------------------
create or replace view public.daily_totals
with (security_invoker = true) as
select
  user_id,
  entry_date,
  round(sum(kcal), 1) as kcal,
  round(sum(protein_g), 1) as protein_g,
  round(sum(carbs_g), 1) as carbs_g,
  round(sum(fat_g), 1) as fat_g,
  round(coalesce(sum(cost_eur), 0), 2) as cost_eur,
  count(*)::int as entries
from public.food_entries
group by user_id, entry_date;

-- ---------------------------------------------------------------------
-- updated_at helper
-- ---------------------------------------------------------------------
create or replace function public.touch_updated_at()
returns trigger language plpgsql set search_path = public as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists foods_touch on public.foods;
create trigger foods_touch before update on public.foods
  for each row execute function public.touch_updated_at();
drop trigger if exists goals_touch on public.user_goals;
create trigger goals_touch before update on public.user_goals
  for each row execute function public.touch_updated_at();
drop trigger if exists prefs_touch on public.user_preferences;
create trigger prefs_touch before update on public.user_preferences
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------
-- Create profile / goals / preferences rows for every new user
-- ---------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id) values (new.id) on conflict do nothing;
  insert into public.user_goals (user_id) values (new.id) on conflict do nothing;
  insert into public.user_preferences (user_id) values (new.id) on conflict do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- =====================================================================
-- Row Level Security
-- =====================================================================
alter table public.profiles enable row level security;
alter table public.user_preferences enable row level security;
alter table public.user_goals enable row level security;
alter table public.foods enable row level security;
alter table public.food_entries enable row level security;
alter table public.grocery_purchases enable row level security;
alter table public.weight_logs enable row level security;

-- Profiles
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles
  for select to authenticated using (id = (select auth.uid()));
drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own" on public.profiles
  for insert to authenticated with check (id = (select auth.uid()));
drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Preferences, goals, entries, purchases, weights: owner only, all actions
do $$
declare t text;
begin
  foreach t in array array['user_preferences', 'user_goals', 'food_entries', 'grocery_purchases', 'weight_logs']
  loop
    execute format('drop policy if exists "%1$s_owner_all" on public.%1$I', t);
    execute format(
      'create policy "%1$s_owner_all" on public.%1$I for all to authenticated
         using (user_id = (select auth.uid()))
         with check (user_id = (select auth.uid()))', t);
  end loop;
end $$;

-- Foods: everyone signed in can read predefined foods; custom foods are owner-only.
drop policy if exists "foods_select" on public.foods;
create policy "foods_select" on public.foods
  for select to authenticated using (user_id is null or user_id = (select auth.uid()));
drop policy if exists "foods_insert_own" on public.foods;
create policy "foods_insert_own" on public.foods
  for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists "foods_update_own" on public.foods;
create policy "foods_update_own" on public.foods
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "foods_delete_own" on public.foods;
create policy "foods_delete_own" on public.foods
  for delete to authenticated using (user_id = (select auth.uid()));

-- Entries / purchases may only reference foods the user can see.
create or replace function public.food_visible(fid uuid)
returns boolean language sql stable security invoker set search_path = public as $$
  select fid is null or exists (select 1 from public.foods f where f.id = fid);
$$;

drop policy if exists "food_entries_food_visible" on public.food_entries;
create policy "food_entries_food_visible" on public.food_entries
  as restrictive for insert to authenticated with check (public.food_visible(food_id));
drop policy if exists "grocery_food_visible" on public.grocery_purchases;
create policy "grocery_food_visible" on public.grocery_purchases
  as restrictive for insert to authenticated with check (public.food_visible(food_id));

-- No access at all for anonymous (signed-out) visitors.
revoke all on public.profiles, public.user_preferences, public.user_goals, public.foods,
  public.food_entries, public.grocery_purchases, public.weight_logs, public.daily_totals from anon;
grant select, insert, update, delete on public.profiles, public.user_preferences, public.user_goals,
  public.foods, public.food_entries, public.grocery_purchases, public.weight_logs to authenticated;
grant select on public.daily_totals to authenticated;
