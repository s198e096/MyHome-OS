-- Ask Anything is limited by tokens instead of questions, and every
-- request's token use is recorded for monitoring.
--
--   1. ai_usage gets the tokens each chat request used (filled in by the
--      ask-assistant function once the answer is done) and the model.
--   2. claim_ai_use('chat') allows a Free user while their tokens over the
--      last rolling 24 hours are under 100,000 (was: 10 questions). The
--      request that crosses the line still finishes, since its size isn't
--      known until it's done. Paid plans are still unlimited, but their chat
--      requests are now recorded too, so monitoring covers every user.
--      "fill" (AI auto-fill) is unchanged: 10 in total on Free.
--   3. A "monitoring" schema with daily and rolling-24-hour token views per
--      user. It isn't exposed by the API (only "public" is), and anon /
--      authenticated get no access: query it from the SQL editor.
--
-- Run this once in the Supabase SQL Editor, then redeploy ask-assistant.

-- 1. Token columns -------------------------------------------------------------
alter table public.ai_usage
  add column if not exists model text,
  add column if not exists input_tokens integer,
  add column if not exists cached_input_tokens integer,
  add column if not exists output_tokens integer,
  add column if not exists reasoning_tokens integer,
  add column if not exists total_tokens integer;

create index if not exists ai_usage_used_at_idx on public.ai_usage (used_at desc);

-- 2. Token-based chat limit ----------------------------------------------------
--   -> { allowed: true,  unlimited: true, claimId? }             paid plan
--   -> { allowed: true,  limit, used, claimId }                  recorded
--   -> { allowed: false, limit, used, resetsAt }                 over the limit
-- For "chat", limit and used are tokens over the last 24 hours, and
-- resetsAt is when enough of them age out to be under the limit again. For
-- "fill" they are counts, as before, and resetsAt is null.
create or replace function public.claim_ai_use(p_user_id uuid, p_kind text)
returns jsonb as $$
declare
  v_plan text;
  v_fill_limit constant integer := 10;
  v_chat_token_limit constant integer := 100000;
  v_used bigint;
  v_resets timestamptz;
  v_id uuid;
begin
  if p_kind not in ('chat', 'fill') then
    raise exception 'Unknown AI usage kind: %', p_kind;
  end if;

  select plan into v_plan from public.profiles where user_id = p_user_id;
  if v_plan is not null and v_plan <> 'free' then
    if p_kind = 'chat' then
      -- Recorded for monitoring only; never limited.
      insert into public.ai_usage (user_id, kind) values (p_user_id, 'chat') returning id into v_id;
      return jsonb_build_object('allowed', true, 'unlimited', true, 'claimId', v_id);
    end if;
    return jsonb_build_object('allowed', true, 'unlimited', true);
  end if;

  -- Serialize this user's claims so two requests sent at once can't both slip
  -- in under the limit.
  perform pg_advisory_xact_lock(hashtextextended(p_user_id::text || ':' || p_kind, 0));

  if p_kind = 'chat' then
    select coalesce(sum(coalesce(total_tokens, 0)), 0) into v_used
      from public.ai_usage
      where user_id = p_user_id and kind = 'chat' and used_at > now() - interval '24 hours';

    if v_used >= v_chat_token_limit then
      -- The oldest request whose expiry brings the total under the limit:
      -- the tokens of everything newer than it must be under the limit.
      select min(used_at) + interval '24 hours' into v_resets
      from (
        select used_at,
               coalesce(sum(coalesce(total_tokens, 0)) over (
                 order by used_at desc rows between unbounded preceding and 1 preceding
               ), 0) as newer_tokens
        from public.ai_usage
        where user_id = p_user_id and kind = 'chat' and used_at > now() - interval '24 hours'
      ) w
      where newer_tokens < v_chat_token_limit;

      return jsonb_build_object('allowed', false, 'limit', v_chat_token_limit, 'used', v_used, 'resetsAt', v_resets);
    end if;

    insert into public.ai_usage (user_id, kind) values (p_user_id, 'chat') returning id into v_id;
    return jsonb_build_object('allowed', true, 'limit', v_chat_token_limit, 'used', v_used, 'claimId', v_id);
  end if;

  select count(*) into v_used from public.ai_usage where user_id = p_user_id and kind = 'fill';
  if v_used >= v_fill_limit then
    return jsonb_build_object('allowed', false, 'limit', v_fill_limit, 'used', v_used, 'resetsAt', null);
  end if;
  insert into public.ai_usage (user_id, kind) values (p_user_id, 'fill') returning id into v_id;
  return jsonb_build_object('allowed', true, 'limit', v_fill_limit, 'used', v_used + 1, 'claimId', v_id);
end;
$$ language plpgsql security definer set search_path = public;

revoke all on function public.claim_ai_use(uuid, text) from public, anon, authenticated;
grant execute on function public.claim_ai_use(uuid, text) to service_role;

-- 3. Monitoring views ----------------------------------------------------------
create schema if not exists monitoring;
revoke all on schema monitoring from public, anon, authenticated;

-- Tokens per user per day (UTC), newest day first. One row per user and day
-- with any Ask Anything request.
create or replace view monitoring.ai_tokens_daily as
select
  (u.used_at at time zone 'utc')::date as day,
  u.user_id,
  au.email,
  coalesce(p.plan, 'free') as plan,
  count(*) as requests,
  coalesce(sum(u.input_tokens), 0) as input_tokens,
  coalesce(sum(u.cached_input_tokens), 0) as cached_input_tokens,
  coalesce(sum(u.output_tokens), 0) as output_tokens,
  coalesce(sum(u.reasoning_tokens), 0) as reasoning_tokens,
  coalesce(sum(u.total_tokens), 0) as total_tokens,
  round(coalesce(sum(u.total_tokens), 0)::numeric / count(*)) as avg_tokens_per_request
from public.ai_usage u
left join auth.users au on au.id = u.user_id
left join public.profiles p on p.user_id = u.user_id
where u.kind = 'chat'
group by 1, 2, 3, 4
order by day desc, total_tokens desc;

-- Each user's tokens over the last rolling 24 hours: what the Free limit is
-- checked against, and how close they are to it.
create or replace view monitoring.ai_tokens_last_24h as
select
  u.user_id,
  au.email,
  coalesce(p.plan, 'free') as plan,
  count(*) as requests,
  coalesce(sum(u.total_tokens), 0) as total_tokens,
  case when coalesce(p.plan, 'free') = 'free'
    then round(100.0 * coalesce(sum(u.total_tokens), 0) / 100000, 1)
  end as pct_of_free_limit,
  max(u.used_at) as last_request_at
from public.ai_usage u
left join auth.users au on au.id = u.user_id
left join public.profiles p on p.user_id = u.user_id
where u.kind = 'chat' and u.used_at > now() - interval '24 hours'
group by 1, 2, 3
order by total_tokens desc;

-- All users together, per day: the whole app's token use.
create or replace view monitoring.ai_tokens_daily_total as
select
  (used_at at time zone 'utc')::date as day,
  count(distinct user_id) as users,
  count(*) as requests,
  coalesce(sum(input_tokens), 0) as input_tokens,
  coalesce(sum(cached_input_tokens), 0) as cached_input_tokens,
  coalesce(sum(output_tokens), 0) as output_tokens,
  coalesce(sum(total_tokens), 0) as total_tokens
from public.ai_usage
where kind = 'chat'
group by 1
order by day desc;

revoke all on all tables in schema monitoring from public, anon, authenticated;
