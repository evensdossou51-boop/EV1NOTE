create table if not exists public.security_audit_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  event_type text not null,
  severity text not null default 'info'
    check (severity in ('info', 'warning', 'error', 'critical')),
  message text not null,
  metadata jsonb not null default '{}'::jsonb,
  ip_address text,
  user_agent text,
  path text,
  method text,
  created_at timestamptz not null default now()
);

create index if not exists security_audit_logs_user_id_idx
  on public.security_audit_logs (user_id, created_at desc);
create index if not exists security_audit_logs_event_type_idx
  on public.security_audit_logs (event_type, created_at desc);

create table if not exists public.security_rate_limit_counters (
  identifier text primary key,
  window_started_at timestamptz not null,
  request_count integer not null default 0,
  updated_at timestamptz not null default now()
);

alter table public.security_audit_logs enable row level security;
alter table public.security_rate_limit_counters enable row level security;

drop policy if exists "security_audit_logs_select_own" on public.security_audit_logs;
create policy "security_audit_logs_select_own"
  on public.security_audit_logs
  for select
  using (auth.uid() = user_id);

create or replace function public.enforce_api_rate_limit(
  p_identifier text,
  p_max_requests integer,
  p_window_seconds integer default 60
)
returns table (
  allowed boolean,
  remaining integer,
  reset_at timestamptz,
  count integer
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := now();
  v_window_start timestamptz;
  v_row public.security_rate_limit_counters%rowtype;
  v_new_count integer;
begin
  if p_identifier is null or length(trim(p_identifier)) = 0 then
    raise exception 'p_identifier is required';
  end if;
  if p_max_requests is null or p_max_requests < 1 then
    raise exception 'p_max_requests must be >= 1';
  end if;
  if p_window_seconds is null or p_window_seconds < 1 then
    raise exception 'p_window_seconds must be >= 1';
  end if;

  v_window_start :=
    to_timestamp(floor(extract(epoch from v_now) / p_window_seconds) * p_window_seconds);

  insert into public.security_rate_limit_counters as c (
    identifier,
    window_started_at,
    request_count,
    updated_at
  ) values (
    p_identifier,
    v_window_start,
    1,
    v_now
  )
  on conflict (identifier)
  do update set
    window_started_at = case
      when c.window_started_at = excluded.window_started_at then c.window_started_at
      else excluded.window_started_at
    end,
    request_count = case
      when c.window_started_at = excluded.window_started_at then c.request_count + 1
      else 1
    end,
    updated_at = v_now
  returning * into v_row;

  v_new_count := v_row.request_count;

  allowed := v_new_count <= p_max_requests;
  remaining := greatest(0, p_max_requests - v_new_count);
  reset_at := v_window_start + make_interval(secs => p_window_seconds);
  count := v_new_count;
  return next;
end;
$$;

revoke all on function public.enforce_api_rate_limit(text, integer, integer) from public;

