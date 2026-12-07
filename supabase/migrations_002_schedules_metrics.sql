-- Update 2: schedules, measurable metrics and descriptions.
-- Paste into Supabase Dashboard -> SQL Editor -> Run. Safe to re-run.

alter table public.habits add column if not exists description text not null default '';
alter table public.habits add column if not exists metric text not null default '';
alter table public.habits
  add column if not exists schedule jsonb not null default '{"kind":"days","days":[0,1,2,3,4,5,6]}'::jsonb;
