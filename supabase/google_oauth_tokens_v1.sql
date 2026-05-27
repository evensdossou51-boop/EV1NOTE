create table if not exists public.google_oauth_tokens (
  user_id uuid primary key references auth.users(id) on delete cascade,
  google_account_email text,
  access_token text,
  refresh_token text,
  access_token_expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.google_oauth_tokens enable row level security;

drop policy if exists "google_oauth_tokens_no_client_access" on public.google_oauth_tokens;

revoke all on table public.google_oauth_tokens from anon;
revoke all on table public.google_oauth_tokens from authenticated;
grant all on table public.google_oauth_tokens to service_role;
