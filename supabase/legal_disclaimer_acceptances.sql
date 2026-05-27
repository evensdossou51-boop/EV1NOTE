create table if not exists public.legal_disclaimer_acceptances (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  disclaimer_key text not null
    check (disclaimer_key in ('billing_upgrade', 'billing_downgrade')),
  disclaimer_version text not null default 'v1',
  disclaimer_text text not null,
  context jsonb not null default '{}'::jsonb,
  ip_address text,
  user_agent text,
  accepted_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists legal_disclaimer_acceptances_user_id_idx
  on public.legal_disclaimer_acceptances (user_id, accepted_at desc);

alter table public.legal_disclaimer_acceptances enable row level security;

drop policy if exists "legal_disclaimer_select_own" on public.legal_disclaimer_acceptances;
create policy "legal_disclaimer_select_own"
  on public.legal_disclaimer_acceptances
  for select
  using (auth.uid() = user_id);

drop policy if exists "legal_disclaimer_insert_own" on public.legal_disclaimer_acceptances;
create policy "legal_disclaimer_insert_own"
  on public.legal_disclaimer_acceptances
  for insert
  with check (auth.uid() = user_id);

