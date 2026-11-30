-- Adds body data so the app can calculate daily calorie and macro targets automatically.
-- Run once in Supabase: SQL Editor -> New query -> paste -> Run. Safe to run more than once.
-- (schema.sql already contains these lines for new projects.)

alter table public.user_goals add column if not exists sex text check (sex in ('male', 'female'));
alter table public.user_goals add column if not exists birth_year integer check (birth_year between 1900 and 2100);
alter table public.user_goals add column if not exists height_cm numeric(4,1) check (height_cm between 100 and 250);
alter table public.user_goals add column if not exists activity text check (activity in ('sedentary', 'light', 'moderate', 'active', 'very_active'));
alter table public.user_goals add column if not exists pace_kg_week numeric(3,2) not null default 0.5 check (pace_kg_week between 0.1 and 1.0);
alter table public.user_goals add column if not exists auto_targets boolean not null default true;

-- Make the API see the new columns immediately.
notify pgrst, 'reload schema';
