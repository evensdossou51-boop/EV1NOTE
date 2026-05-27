create table if not exists public.user_contacts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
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

alter table public.user_contacts enable row level security;
alter table public.item_recipients enable row level security;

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
