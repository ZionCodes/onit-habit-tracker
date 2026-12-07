-- Habit Tracker schema. Paste into Supabase Dashboard -> SQL Editor -> Run.
-- Safe to re-run. Existing projects: also run migrations_002_schedules_metrics.sql and migrations_003_notes_skips_limits.sql.

create table if not exists public.habits (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null,
  description text not null default '',
  emoji text not null default '✅',
  color text not null default '#22C55E',
  type text not null default 'simple' check (type in ('simple', 'goal', 'count')),
  metric text not null default '',
  target numeric not null default 1,
  step numeric not null default 1,
  unit text not null default '',
  schedule jsonb not null default '{"kind":"days","days":[0,1,2,3,4,5,6]}'::jsonb,
  reminders jsonb not null default '[]'::jsonb,
  sort_order integer not null default 0,
  archived boolean not null default false,
  deleted boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.check_ins (
  habit_id uuid not null references public.habits (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  date date not null,
  value numeric not null default 0,
  updated_at timestamptz not null default now(),
  primary key (habit_id, date)
);

create index if not exists habits_user_updated_idx on public.habits (user_id, updated_at);
create index if not exists check_ins_user_updated_idx on public.check_ins (user_id, updated_at);

-- The server clock stamps every change; the app pulls rows newer than its last sync.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists habits_set_updated_at on public.habits;
create trigger habits_set_updated_at
  before insert or update on public.habits
  for each row execute function public.set_updated_at();

drop trigger if exists check_ins_set_updated_at on public.check_ins;
create trigger check_ins_set_updated_at
  before insert or update on public.check_ins
  for each row execute function public.set_updated_at();

-- Row level security: each user only sees and changes their own rows.
alter table public.habits enable row level security;
alter table public.check_ins enable row level security;

drop policy if exists "Own habits" on public.habits;
create policy "Own habits" on public.habits
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Own check-ins" on public.check_ins;
create policy "Own check-ins" on public.check_ins
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.habits h
      where h.id = habit_id and h.user_id = (select auth.uid())
    )
  );

grant select, insert, update, delete on public.habits to authenticated;
grant select, insert, update, delete on public.check_ins to authenticated;
