create extension if not exists "pgcrypto";

create table if not exists public.notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  content text not null,
  title text not null,
  category text,
  priority text not null default 'normal' check (priority in ('low', 'normal', 'high')),
  created_at timestamptz not null default now()
);

create table if not exists public.calendar_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  description text,
  location text,
  start_time timestamptz not null,
  end_time timestamptz not null,
  reminder_minutes integer not null default 15,
  google_calendar_id text default 'primary',
  status text not null default 'pending' check (status in ('pending', 'completed')),
  google_calendar_event_id text,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create table if not exists public.task_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  notes text,
  due_at timestamptz,
  status text not null default 'needsAction' check (status in ('needsAction', 'completed')),
  google_task_id text,
  google_task_list_id text,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create table if not exists public.billing_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  customer_email text not null default '',
  stripe_customer_id text,
  stripe_subscription_id text not null unique,
  plan_tier text not null default 'starter'
    check (plan_tier in ('starter', 'pro')),
  status text not null default 'trialing',
  phase text not null default 'trial'
    check (phase in ('trial', 'intro', 'standard', 'canceled')),
  intro_paid_cycles integer not null default 0,
  current_period_end timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.calendar_items
  add column if not exists reminder_channel text not null default 'google'
    check (reminder_channel in ('google', 'whatsapp')),
  add column if not exists reminder_target text,
  add column if not exists reminder_status text not null default 'pending'
    check (reminder_status in ('pending', 'queued', 'sending', 'sent', 'delivered', 'failed', 'undelivered', 'skipped')),
  add column if not exists reminder_sent_at timestamptz,
  add column if not exists reminder_error text,
  add column if not exists reminder_attempt_count integer not null default 0,
  add column if not exists reminder_next_retry_at timestamptz,
  add column if not exists reminder_last_attempt_at timestamptz,
  add column if not exists reminder_provider text
    check (reminder_provider in ('twilio', 'dialog360')),
  add column if not exists reminder_external_id text,
  add column if not exists twilio_message_sid text,
  add column if not exists reminder_delivery_status_updated_at timestamptz;

alter table public.calendar_items
  add column if not exists google_calendar_id text default 'primary';

alter table public.calendar_items
  add column if not exists recurrence_rule text;

alter table public.billing_subscriptions
  add column if not exists plan_tier text not null default 'starter'
    check (plan_tier in ('starter', 'pro'));

alter table public.calendar_items
  drop constraint if exists calendar_items_reminder_channel_check,
  add constraint calendar_items_reminder_channel_check
  check (reminder_channel in ('google', 'whatsapp'));

alter table public.calendar_items
  drop constraint if exists calendar_items_reminder_status_check,
  add constraint calendar_items_reminder_status_check
  check (reminder_status in ('pending', 'queued', 'sending', 'sent', 'delivered', 'failed', 'undelivered', 'skipped'));

alter table public.calendar_items
  drop constraint if exists calendar_items_reminder_provider_check,
  add constraint calendar_items_reminder_provider_check
  check (reminder_provider in ('twilio', 'dialog360') or reminder_provider is null);

create table if not exists public.user_notification_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  default_channel text not null default 'google'
    check (default_channel in ('google', 'whatsapp')),
  whatsapp_number text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.user_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  first_name text,
  last_name text,
  phone_number text,
  avatar_data_url text,
  active_workspace_id uuid,
  onboarding_completed_at timestamptz,
  dashboard_tutorial_completed_at timestamptz,
  google_connected_at timestamptz,
  google_account_email text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.assistant_workspaces (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  workspace_name text not null,
  boss_name text,
  boss_email text,
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists assistant_workspaces_default_idx
  on public.assistant_workspaces (user_id)
  where is_default = true;

create index if not exists assistant_workspaces_user_idx
  on public.assistant_workspaces (user_id, created_at desc);

create table if not exists public.user_contacts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  workspace_id uuid references public.assistant_workspaces(id) on delete set null,
  display_name text not null,
  whatsapp_number text,
  aliases text[],
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists user_contacts_user_display_name_idx
  on public.user_contacts (user_id, lower(display_name));

create table if not exists public.item_recipients (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  workspace_id uuid references public.assistant_workspaces(id) on delete set null,
  source_type text not null
    check (source_type in ('calendar_item', 'task_item', 'note')),
  source_id uuid not null,
  display_name text,
  mention_handle text,
  channel text not null
    check (channel in ('whatsapp')),
  phone_number text not null,
  send_mode text not null
    check (send_mode in ('scheduled', 'immediate')),
  reminder_due_at timestamptz not null default now(),
  message_text text not null,
  delivery_status text not null default 'pending'
    check (delivery_status in ('pending', 'queued', 'sending', 'sent', 'delivered', 'failed', 'undelivered', 'skipped')),
  delivery_sent_at timestamptz,
  delivery_error text,
  attempt_count integer not null default 0,
  next_retry_at timestamptz,
  last_attempt_at timestamptz,
  reminder_provider text
    check (reminder_provider in ('twilio', 'dialog360')),
  reminder_external_id text,
  twilio_message_sid text,
  delivery_status_updated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, source_type, source_id, phone_number, channel, send_mode)
);

create index if not exists item_recipients_dispatch_idx
  on public.item_recipients (delivery_status, reminder_due_at, next_retry_at);
create index if not exists item_recipients_user_idx
  on public.item_recipients (user_id, created_at desc);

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

alter table public.notes enable row level security;
alter table public.calendar_items enable row level security;
alter table public.user_notification_settings enable row level security;
alter table public.task_items enable row level security;
alter table public.billing_subscriptions enable row level security;
alter table public.user_profiles enable row level security;
alter table public.legal_disclaimer_acceptances enable row level security;
alter table public.assistant_workspaces enable row level security;
alter table public.user_contacts enable row level security;
alter table public.item_recipients enable row level security;

alter table public.notes
  add column if not exists workspace_id uuid references public.assistant_workspaces(id) on delete set null;
alter table public.calendar_items
  add column if not exists workspace_id uuid references public.assistant_workspaces(id) on delete set null;
alter table public.task_items
  add column if not exists workspace_id uuid references public.assistant_workspaces(id) on delete set null;

drop policy if exists "notes_select_own" on public.notes;
create policy "notes_select_own"
  on public.notes
  for select
  using (auth.uid() = user_id);

drop policy if exists "notes_insert_own" on public.notes;
create policy "notes_insert_own"
  on public.notes
  for insert
  with check (auth.uid() = user_id);

drop policy if exists "notes_update_own" on public.notes;
create policy "notes_update_own"
  on public.notes
  for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "notes_delete_own" on public.notes;
create policy "notes_delete_own"
  on public.notes
  for delete
  using (auth.uid() = user_id);

drop policy if exists "calendar_select_own" on public.calendar_items;
create policy "calendar_select_own"
  on public.calendar_items
  for select
  using (auth.uid() = user_id);

drop policy if exists "calendar_insert_own" on public.calendar_items;
create policy "calendar_insert_own"
  on public.calendar_items
  for insert
  with check (auth.uid() = user_id);

drop policy if exists "calendar_update_own" on public.calendar_items;
create policy "calendar_update_own"
  on public.calendar_items
  for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "calendar_delete_own" on public.calendar_items;
create policy "calendar_delete_own"
  on public.calendar_items
  for delete
  using (auth.uid() = user_id);

drop policy if exists "task_select_own" on public.task_items;
create policy "task_select_own"
  on public.task_items
  for select
  using (auth.uid() = user_id);

drop policy if exists "task_insert_own" on public.task_items;
create policy "task_insert_own"
  on public.task_items
  for insert
  with check (auth.uid() = user_id);

drop policy if exists "task_update_own" on public.task_items;
create policy "task_update_own"
  on public.task_items
  for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "task_delete_own" on public.task_items;
create policy "task_delete_own"
  on public.task_items
  for delete
  using (auth.uid() = user_id);

drop policy if exists "notification_settings_select_own" on public.user_notification_settings;
create policy "notification_settings_select_own"
  on public.user_notification_settings
  for select
  using (auth.uid() = user_id);

drop policy if exists "notification_settings_insert_own" on public.user_notification_settings;
create policy "notification_settings_insert_own"
  on public.user_notification_settings
  for insert
  with check (auth.uid() = user_id);

drop policy if exists "notification_settings_update_own" on public.user_notification_settings;
create policy "notification_settings_update_own"
  on public.user_notification_settings
  for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "notification_settings_delete_own" on public.user_notification_settings;
create policy "notification_settings_delete_own"
  on public.user_notification_settings
  for delete
  using (auth.uid() = user_id);

drop policy if exists "billing_subscriptions_select_own" on public.billing_subscriptions;
create policy "billing_subscriptions_select_own"
  on public.billing_subscriptions
  for select
  using (auth.uid() = user_id);

drop policy if exists "billing_subscriptions_insert_own" on public.billing_subscriptions;
create policy "billing_subscriptions_insert_own"
  on public.billing_subscriptions
  for insert
  with check (auth.uid() = user_id);

drop policy if exists "billing_subscriptions_update_own" on public.billing_subscriptions;
create policy "billing_subscriptions_update_own"
  on public.billing_subscriptions
  for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "billing_subscriptions_delete_own" on public.billing_subscriptions;
create policy "billing_subscriptions_delete_own"
  on public.billing_subscriptions
  for delete
  using (auth.uid() = user_id);

drop policy if exists "profiles_select_own" on public.user_profiles;
create policy "profiles_select_own"
  on public.user_profiles
  for select
  using (auth.uid() = user_id);

drop policy if exists "profiles_insert_own" on public.user_profiles;
create policy "profiles_insert_own"
  on public.user_profiles
  for insert
  with check (auth.uid() = user_id);

drop policy if exists "profiles_update_own" on public.user_profiles;
create policy "profiles_update_own"
  on public.user_profiles
  for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "profiles_delete_own" on public.user_profiles;
create policy "profiles_delete_own"
  on public.user_profiles
  for delete
  using (auth.uid() = user_id);

drop policy if exists "assistant_workspaces_select_own" on public.assistant_workspaces;
create policy "assistant_workspaces_select_own"
  on public.assistant_workspaces
  for select
  using (auth.uid() = user_id);

drop policy if exists "assistant_workspaces_insert_own" on public.assistant_workspaces;
create policy "assistant_workspaces_insert_own"
  on public.assistant_workspaces
  for insert
  with check (auth.uid() = user_id);

drop policy if exists "assistant_workspaces_update_own" on public.assistant_workspaces;
create policy "assistant_workspaces_update_own"
  on public.assistant_workspaces
  for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "assistant_workspaces_delete_own" on public.assistant_workspaces;
create policy "assistant_workspaces_delete_own"
  on public.assistant_workspaces
  for delete
  using (auth.uid() = user_id);

drop policy if exists "contacts_select_own" on public.user_contacts;
create policy "contacts_select_own"
  on public.user_contacts
  for select
  using (auth.uid() = user_id);

drop policy if exists "contacts_insert_own" on public.user_contacts;
create policy "contacts_insert_own"
  on public.user_contacts
  for insert
  with check (auth.uid() = user_id);

drop policy if exists "contacts_update_own" on public.user_contacts;
create policy "contacts_update_own"
  on public.user_contacts
  for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "contacts_delete_own" on public.user_contacts;
create policy "contacts_delete_own"
  on public.user_contacts
  for delete
  using (auth.uid() = user_id);

drop policy if exists "item_recipients_select_own" on public.item_recipients;
create policy "item_recipients_select_own"
  on public.item_recipients
  for select
  using (auth.uid() = user_id);

drop policy if exists "item_recipients_insert_own" on public.item_recipients;
create policy "item_recipients_insert_own"
  on public.item_recipients
  for insert
  with check (auth.uid() = user_id);

drop policy if exists "item_recipients_update_own" on public.item_recipients;
create policy "item_recipients_update_own"
  on public.item_recipients
  for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "item_recipients_delete_own" on public.item_recipients;
create policy "item_recipients_delete_own"
  on public.item_recipients
  for delete
  using (auth.uid() = user_id);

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
