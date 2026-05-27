alter table public.user_profiles
  add column if not exists active_workspace_id uuid;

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

insert into public.assistant_workspaces (user_id, workspace_name, is_default)
select u.id, 'Personal Workspace', true
from auth.users u
where not exists (
  select 1 from public.assistant_workspaces w
  where w.user_id = u.id
);

alter table public.notes
  add column if not exists workspace_id uuid references public.assistant_workspaces(id) on delete set null;
alter table public.calendar_items
  add column if not exists workspace_id uuid references public.assistant_workspaces(id) on delete set null;
alter table public.calendar_items
  add column if not exists recurrence_rule text;
alter table public.task_items
  add column if not exists workspace_id uuid references public.assistant_workspaces(id) on delete set null;
alter table public.user_contacts
  add column if not exists workspace_id uuid references public.assistant_workspaces(id) on delete set null;
alter table public.item_recipients
  add column if not exists workspace_id uuid references public.assistant_workspaces(id) on delete set null;

update public.user_profiles p
set active_workspace_id = w.id
from public.assistant_workspaces w
where p.user_id = w.user_id
  and w.is_default = true
  and (p.active_workspace_id is null);

update public.notes n
set workspace_id = w.id
from public.assistant_workspaces w
where n.user_id = w.user_id
  and w.is_default = true
  and n.workspace_id is null;

update public.calendar_items c
set workspace_id = w.id
from public.assistant_workspaces w
where c.user_id = w.user_id
  and w.is_default = true
  and c.workspace_id is null;

update public.task_items t
set workspace_id = w.id
from public.assistant_workspaces w
where t.user_id = w.user_id
  and w.is_default = true
  and t.workspace_id is null;

update public.user_contacts uc
set workspace_id = w.id
from public.assistant_workspaces w
where uc.user_id = w.user_id
  and w.is_default = true
  and uc.workspace_id is null;

update public.item_recipients ir
set workspace_id = w.id
from public.assistant_workspaces w
where ir.user_id = w.user_id
  and w.is_default = true
  and ir.workspace_id is null;

alter table public.assistant_workspaces enable row level security;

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
