-- One-way submissions from the Support page (Account > Support): bug
-- reports and feedback/suggestions. There's no in-app "view my past
-- submissions" UI, so users can only insert their own rows, never read,
-- update, or delete them back - reviewed directly via the Supabase
-- dashboard instead.

create table if not exists public.support_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  type text not null check (type in ('bug', 'feedback')),
  message text not null,
  -- Helpful context for triaging a bug report; not shown anywhere in the
  -- app, just captured automatically alongside the message.
  app_version text,
  platform text,
  created_at timestamptz not null default now()
);

alter table public.support_messages enable row level security;

create policy "Users submit their own support messages" on public.support_messages
  for insert with check (auth.uid() = user_id);
