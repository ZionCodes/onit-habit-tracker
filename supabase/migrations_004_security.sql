-- 004: lock down error_logs now that the repo (with the publishable key) is public.
-- Run once in the Supabase SQL editor. Safe to re-run.

-- Only signed-in users can report errors, and only as themselves. Before this, anyone holding
-- the publishable key could insert unlimited anonymous rows.
revoke insert on public.error_logs from anon;

drop policy if exists "Insert own errors" on public.error_logs;
create policy "Insert own errors" on public.error_logs
  for insert to authenticated
  with check (user_id = (select auth.uid()));

-- Cap row sizes (the app already trims message and stack to these lengths).
-- NOT VALID: existing rows are left alone; only new inserts are checked.
alter table public.error_logs drop constraint if exists error_logs_size_limits;
alter table public.error_logs add constraint error_logs_size_limits check (
  length(message) <= 1000
  and length(stack) <= 4000
  and length(app_version) <= 50
  and length(update_id) <= 100
  and length(platform) <= 100
  and pg_column_size(context) <= 4000
) not valid;
