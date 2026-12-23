-- Data for the token dashboard (admin/token-dashboard.html): Ask Anything
-- token use per user per day, readable only by admins.
--
--   1. admin_users: who counts as an admin. RLS is on with no policies, so
--      nobody can read or change it through the API - add yourself from the
--      SQL editor:
--        insert into public.admin_users (user_id)
--        select id from auth.users where email = 'you@example.com';
--   2. admin_ai_token_usage(from, to): one row per user per day (UTC) with
--      any Ask Anything request in that range. Any signed-in user may call
--      it, but it raises an error unless they're in admin_users.
--
-- Needs 0039_ai_token_limit.sql (the token columns) first.

-- 1. Admins --------------------------------------------------------------------
create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.admin_users enable row level security;
revoke all on public.admin_users from anon, authenticated;

-- 2. Per user per day token usage ---------------------------------------------
create or replace function public.admin_ai_token_usage(p_from date, p_to date)
returns table (
  day date,
  user_id uuid,
  email text,
  plan text,
  requests bigint,
  input_tokens bigint,
  cached_input_tokens bigint,
  output_tokens bigint,
  reasoning_tokens bigint,
  total_tokens bigint
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or not exists (select 1 from public.admin_users a where a.user_id = auth.uid()) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if p_from is null or p_to is null or p_to < p_from then
    raise exception 'Give a valid date range (from <= to)';
  end if;
  if p_to - p_from > 366 then
    raise exception 'Date range is limited to one year';
  end if;

  return query
  select
    (u.used_at at time zone 'utc')::date as day,
    u.user_id,
    au.email::text,
    coalesce(p.plan, 'free') as plan,
    count(*) as requests,
    coalesce(sum(u.input_tokens), 0)::bigint,
    coalesce(sum(u.cached_input_tokens), 0)::bigint,
    coalesce(sum(u.output_tokens), 0)::bigint,
    coalesce(sum(u.reasoning_tokens), 0)::bigint,
    coalesce(sum(u.total_tokens), 0)::bigint
  from public.ai_usage u
  left join auth.users au on au.id = u.user_id
  left join public.profiles p on p.user_id = u.user_id
  where u.kind = 'chat'
    and u.used_at >= (p_from::timestamp at time zone 'utc')
    and u.used_at < ((p_to + 1)::timestamp at time zone 'utc')
  group by 1, 2, 3, 4
  order by 1 desc, 10 desc;
end;
$$;

revoke all on function public.admin_ai_token_usage(date, date) from public, anon;
grant execute on function public.admin_ai_token_usage(date, date) to authenticated;
