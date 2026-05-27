create table if not exists public.assistant_conversations (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.assistant_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.assistant_conversations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  model text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.assistant_conversations enable row level security;
alter table public.assistant_messages enable row level security;

create index if not exists assistant_conversations_user_updated_idx
  on public.assistant_conversations(user_id, updated_at desc);

create index if not exists assistant_messages_conversation_created_idx
  on public.assistant_messages(conversation_id, created_at);

drop policy if exists "assistant_conversations_owner_access" on public.assistant_conversations;
create policy "assistant_conversations_owner_access"
  on public.assistant_conversations
  for all
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "assistant_messages_owner_access" on public.assistant_messages;
create policy "assistant_messages_owner_access"
  on public.assistant_messages
  for all
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

notify pgrst, 'reload schema';
