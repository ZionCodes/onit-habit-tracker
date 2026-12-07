-- Onit: what went wrong lately? Paste into Supabase Dashboard -> SQL Editor -> Run.
-- Read-only: it changes nothing. Shows errors the app reported since the 1.5 design update
-- (Oct 7, 2026), grouped so repeats appear once, then the latest few in full.

-- 1. Summary: each distinct error, how often, and who/where it happened.
select
  e.message,
  count(*)                             as times,
  bool_or(e.fatal)                     as ever_fatal,
  count(distinct e.user_id)            as accounts,
  max(e.created_at)                    as last_seen,
  string_agg(distinct e.app_version, ', ') as app_versions,
  string_agg(distinct coalesce(u.email, 'signed out'), ', ') as who,
  (array_agg(e.context ->> 'where' order by e.created_at desc))[1] as last_where
from public.error_logs e
left join auth.users u on u.id = e.user_id
where e.created_at >= '2026-10-07'
group by e.message
order by last_seen desc;

-- 2. The 10 most recent errors in full (stack traces for debugging).
-- Run this one on its own (select it, then Run) if the editor only shows the first result.
select e.created_at, coalesce(u.email, 'signed out') as who, e.app_version, e.update_id, e.platform,
       e.fatal, e.message, e.context, left(e.stack, 1500) as stack
from public.error_logs e
left join auth.users u on u.id = e.user_id
order by e.created_at desc
limit 10;
