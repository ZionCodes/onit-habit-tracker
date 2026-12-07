-- Update 3 (app v1.2): notes and skip days on check-ins, "at most" habits, error log.
-- Paste into Supabase Dashboard -> SQL Editor -> Run. Safe to re-run.

-- "atLeast" (read 20+ pages) or "atMost" (screen time under 120 min).
alter table public.habits add column if not exists goal_dir text not null default 'atLeast';

-- A short note per day, a skipped (excused) flag, and whether an amount was logged at all
-- (needed for "at most" habits, where logging 0 is a success).
alter table public.check_ins add column if not exists note text not null default '';
alter table public.check_ins add column if not exists skipped boolean not null default false;
alter table public.check_ins add column if not exists logged boolean not null default true;

-- App errors, so crashes on the phone can be investigated. Readable in Table Editor.
create table if not exists public.error_logs (
  id bigint generated always as identity primary key,
  user_id uuid default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  app_version text not null default '',
  update_id text not null default '',
  platform text not null default '',
  fatal boolean not null default false,
  message text not null default '',
  stack text not null default '',
  context jsonb not null default '{}'::jsonb
);

alter table public.error_logs enable row level security;

-- The app can only add error reports, never read them.
drop policy if exists "Insert own errors" on public.error_logs;
create policy "Insert own errors" on public.error_logs
  for insert to authenticated, anon
  with check (user_id is null or user_id = (select auth.uid()));

grant insert on public.error_logs to authenticated, anon;
