-- Backs the mcp-oauth edge function, which turns the mcp-server MCP
-- connector from a single-user fixed-token setup into a real multi-user
-- OAuth 2.1 (+ PKCE) authorization server, so any MyHouse OS user can
-- connect their own account from claude.ai via "Sign in now" instead of
-- one shared personal token.
--
-- Run this once in the Supabase SQL Editor. Then deploy mcp-oauth and
-- redeploy the updated mcp-server.

-- Clients that have self-registered via POST /mcp-oauth/register
-- (OAuth 2.0 Dynamic Client Registration, RFC 7591) - claude.ai does this
-- automatically the first time a user adds the connector, so there's no
-- manual client setup.
create table if not exists public.mcp_oauth_clients (
  client_id uuid primary key default gen_random_uuid(),
  client_name text,
  redirect_uris text[] not null,
  created_at timestamptz not null default now()
);

-- One-time authorization codes issued by GET/POST /mcp-oauth/authorize
-- after a successful login, exchanged for a token via /mcp-oauth/token.
-- Short-lived and single-use (consumed below sets used_at).
create table if not exists public.mcp_oauth_codes (
  code text primary key,
  client_id uuid not null references public.mcp_oauth_clients(client_id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  redirect_uri text not null,
  code_challenge text not null,
  code_challenge_method text not null default 'S256',
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_at timestamptz
);

-- Issued access/refresh tokens. Only hashes are stored (sha256, hex) -
-- never the raw token - so a database read alone can't impersonate a user.
create table if not exists public.mcp_oauth_tokens (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.mcp_oauth_clients(client_id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  access_token_hash text not null unique,
  refresh_token_hash text not null unique,
  access_token_expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);

create index if not exists mcp_oauth_tokens_access_hash_idx on public.mcp_oauth_tokens(access_token_hash);
create index if not exists mcp_oauth_tokens_refresh_hash_idx on public.mcp_oauth_tokens(refresh_token_hash);

-- All access to these tables happens through the service-role client in
-- the mcp-oauth/mcp-server edge functions, never through a user's own
-- session - so RLS stays enabled with no policies, same as every other
-- table only edge functions touch directly.
alter table public.mcp_oauth_clients enable row level security;
alter table public.mcp_oauth_codes enable row level security;
alter table public.mcp_oauth_tokens enable row level security;
