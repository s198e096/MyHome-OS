-- One place for "complete a task": marks it done and, for a recurring task,
-- schedules the next occurrence as a new row, in a single transaction.
-- Replaces three hand-written copies of this (mobile app-data-context.js
-- toggleTask, ask-assistant tools.ts, mcp-server index.ts), each of which
-- did two separate writes, so a failed insert left a recurring task
-- completed with no next occurrence.
--
-- Next due date: the same rule as nextDueAfterCompletion in
-- mobile/src/lib/forecast.js. Normally one period after the task's own due
-- date; if that is still on or before the completion date (the task sat
-- overdue through several periods), one period after the completion date
-- instead. Postgres' "date + interval 'N months'" clamps to the target
-- month's length (Jan 31 + 1 month = Feb 28/29), matching advanceDueDate.
--
-- Security: SECURITY INVOKER, so RLS still applies. A signed-in user can
-- only complete their own tasks. The service role (mcp-server) bypasses
-- RLS, so it must pass p_user_id, which is then required to match the
-- task's owner.
--
-- Completing a task that's already completed changes nothing and returns
-- already_completed = true, so a double tap or a retried request can't
-- schedule the next occurrence twice. The row is locked first, so two
-- simultaneous calls can't both get past that check.
--
-- Returns: { task, next_task, already_completed } with task and next_task
-- as full tasks rows (next_task is null when nothing was scheduled).

create or replace function public.next_task_due_date(
  p_due_date date,
  p_recurrence text,
  p_completed_on date
) returns date
language plpgsql
immutable
set search_path = public
as $$
declare
  step interval;
  next_due date;
begin
  step := case p_recurrence
    when 'daily' then interval '1 day'
    when 'weekly' then interval '7 days'
    when 'monthly' then interval '1 month'
    when 'quarterly' then interval '3 months'
    when 'semiannually' then interval '6 months'
    when 'annually' then interval '12 months'
  end;
  if step is null or p_due_date is null then
    return null;
  end if;

  next_due := (p_due_date + step)::date;
  if p_completed_on is not null and next_due <= p_completed_on then
    next_due := (p_completed_on + step)::date;
  end if;
  return next_due;
end;
$$;

create or replace function public.complete_task(
  p_task_id uuid,
  p_completed_date date default current_date,
  p_user_id uuid default null
) returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  t public.tasks;
  next_t public.tasks;
  next_due date;
  completed_on date := coalesce(p_completed_date, current_date);
begin
  select * into t
  from public.tasks
  where id = p_task_id
    and (p_user_id is null or user_id = p_user_id)
  for update;

  if not found then
    raise exception 'No task found with id "%".', p_task_id using errcode = 'P0002';
  end if;

  if t.completed then
    return jsonb_build_object('task', to_jsonb(t), 'next_task', null, 'already_completed', true);
  end if;

  update public.tasks
  set completed = true, completed_date = completed_on, reopened_at = null
  where id = t.id
  returning * into t;

  if t.recurrence is not null then
    next_due := public.next_task_due_date(t.due_date, t.recurrence, completed_on);
    if next_due is not null then
      -- user_id is set explicitly: its column default is auth.uid(), which
      -- is null when the service role calls this.
      insert into public.tasks (user_id, title, due_date, system_id, completed, recurrence)
      values (t.user_id, t.title, next_due, t.system_id, false, t.recurrence)
      returning * into next_t;
    end if;
  end if;

  return jsonb_build_object(
    'task', to_jsonb(t),
    'next_task', case when next_t.id is null then null else to_jsonb(next_t) end,
    'already_completed', false
  );
end;
$$;

revoke all on function public.complete_task(uuid, date, uuid) from public, anon;
grant execute on function public.complete_task(uuid, date, uuid) to authenticated, service_role;
grant execute on function public.next_task_due_date(date, text, date) to authenticated, service_role;
