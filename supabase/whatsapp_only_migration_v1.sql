begin;

-- 1) Preserve data by moving any SMS numbers into WhatsApp fields when missing.
update public.user_notification_settings
set whatsapp_number = sms_number
where whatsapp_number is null
  and sms_number is not null;

update public.user_contacts
set whatsapp_number = sms_number
where whatsapp_number is null
  and sms_number is not null;

-- 2) Normalize existing channel values from sms -> whatsapp.
update public.user_notification_settings
set default_channel = 'whatsapp'
where default_channel = 'sms';

update public.calendar_items
set reminder_channel = 'whatsapp'
where reminder_channel = 'sms';

update public.item_recipients
set channel = 'whatsapp'
where channel = 'sms';

-- 3) Remove SMS columns now that data has been migrated.
alter table public.user_notification_settings
  drop column if exists sms_number;

alter table public.user_contacts
  drop column if exists sms_number;

-- 4) Rebuild check constraints to allow WhatsApp-only messaging channels.
do $$
declare
  c record;
begin
  -- calendar_items.reminder_channel checks
  for c in
    select conname
    from pg_constraint
    where conrelid = 'public.calendar_items'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%reminder_channel%'
  loop
    execute format('alter table public.calendar_items drop constraint if exists %I', c.conname);
  end loop;

  execute $q$
    alter table public.calendar_items
    add constraint calendar_items_reminder_channel_check
    check (reminder_channel in ('google', 'whatsapp'))
  $q$;

  -- user_notification_settings.default_channel checks
  for c in
    select conname
    from pg_constraint
    where conrelid = 'public.user_notification_settings'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%default_channel%'
  loop
    execute format('alter table public.user_notification_settings drop constraint if exists %I', c.conname);
  end loop;

  execute $q$
    alter table public.user_notification_settings
    add constraint user_notification_settings_default_channel_check
    check (default_channel in ('google', 'whatsapp'))
  $q$;

  -- item_recipients.channel checks
  for c in
    select conname
    from pg_constraint
    where conrelid = 'public.item_recipients'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%channel%'
  loop
    execute format('alter table public.item_recipients drop constraint if exists %I', c.conname);
  end loop;

  execute $q$
    alter table public.item_recipients
    add constraint item_recipients_channel_check
    check (channel in ('whatsapp'))
  $q$;
end
$$;

commit;

