-- ============================================================================
-- Notifications: push tokens + a generic outbox dispatched to the Expo push API.
--
--   * push_tokens          one row per device (Expo push token), owned by a user;
--                          written only through register/unregister RPCs.
--   * notification_outbox  every server-side notification is a row here. Any
--                          future event (reminders, messages, admin notices)
--                          enqueues with dc_enqueue_notification(). Service role
--                          only; clients never read it.
--   * An outbox insert "kicks" the notify-dispatch Edge Function via pg_net
--     (URL + shared secret from Vault). The function claims pending rows, sends
--     them, and marks the results. Unsent rows are retried on the next kick
--     (and every minute if pg_cron is enabled), up to 5 attempts.
--
-- One-time setup (SQL editor, values NOT committed):
--   select vault.create_secret('https://<project-ref>.supabase.co/functions/v1/notify-dispatch', 'notify_dispatch_url');
--   select vault.create_secret('<long random string>', 'notify_dispatch_secret');
-- and the same secret on the function:  supabase secrets set NOTIFY_DISPATCH_SECRET=<same string>
--
-- Consultation events (this migration):
--   new direct request -> that specialist      new open request -> every specialist who can see it
--   accepted / declined / completed -> clinic  cancelled (direct) -> specialist
-- ============================================================================

create extension if not exists pg_net;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table if not exists public.push_tokens (
  token      text primary key check (token ~ '^Expo(nent)?PushToken\[.+\]$'),
  user_id    uuid not null references public.profiles (id) on delete cascade,
  platform   text not null check (platform in ('ios', 'android')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists push_tokens_user_idx on public.push_tokens (user_id);

create table if not exists public.notification_outbox (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  kind       text not null,
  title      text not null,
  body       text not null,
  data       jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  claimed_at timestamptz,
  sent_at    timestamptz,
  attempts   int not null default 0,
  last_error text
);
create index if not exists notification_outbox_pending_idx on public.notification_outbox (id)
  where sent_at is null;

alter table public.push_tokens enable row level security;
alter table public.notification_outbox enable row level security;

-- No client policies or grants: all access is via the RPCs below.
grant all on table public.push_tokens to service_role;
grant all on table public.notification_outbox to service_role;

-- ---------------------------------------------------------------------------
-- Client RPCs: register / unregister this device
-- ---------------------------------------------------------------------------
create or replace function public.register_push_token(p_token text, p_platform text)
returns void
  language plpgsql
  security definer
  set search_path = public
as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;
  -- A device that changes hands (sign out, sign in as someone else) moves to
  -- the new owner.
  insert into public.push_tokens (token, user_id, platform)
  values (p_token, me, p_platform)
  on conflict (token) do update
    set user_id = excluded.user_id, platform = excluded.platform, updated_at = now();
end;
$$;

create or replace function public.unregister_push_token(p_token text)
returns void
  language sql
  security definer
  set search_path = public
as $$
  delete from public.push_tokens where token = p_token and user_id = auth.uid();
$$;

-- ---------------------------------------------------------------------------
-- Enqueue + kick (internal)
-- ---------------------------------------------------------------------------
create or replace function public.dc_enqueue_notification(
  p_user_id uuid, p_kind text, p_title text, p_body text, p_data jsonb default '{}'::jsonb
)
returns void
  language sql
  security definer
  set search_path = public
as $$
  insert into public.notification_outbox (user_id, kind, title, body, data)
  values (p_user_id, p_kind, p_title, p_body, coalesce(p_data, '{}'::jsonb) || jsonb_build_object('kind', p_kind));
$$;

-- Ask notify-dispatch to drain the outbox. Never raises: a missing secret or a
-- pg_net hiccup must not roll back the write that produced the notification.
create or replace function public.dc_kick_notify_dispatch()
returns void
  language plpgsql
  security definer
  set search_path = public
as $$
declare
  v_url text;
  v_secret text;
begin
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'notify_dispatch_url';
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'notify_dispatch_secret';
  if v_url is null or v_secret is null then
    raise warning '[notifications] vault secrets notify_dispatch_url / notify_dispatch_secret not set';
    return;
  end if;
  perform net.http_post(
    url := v_url,
    body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-dispatch-secret', v_secret),
    timeout_milliseconds := 10000
  );
exception when others then
  raise warning '[notifications] kick failed: %', sqlerrm;
end;
$$;

create or replace function public.dc_outbox_after_insert()
returns trigger
  language plpgsql
  security definer
  set search_path = public
as $$
begin
  perform public.dc_kick_notify_dispatch();
  return null;
end;
$$;

drop trigger if exists notification_outbox_kick on public.notification_outbox;
create trigger notification_outbox_kick
  after insert on public.notification_outbox
  for each statement execute function public.dc_outbox_after_insert();

-- Retry pass (used by pg_cron below): kick only when something is waiting.
create or replace function public.dc_kick_notify_dispatch_if_pending()
returns void
  language plpgsql
  security definer
  set search_path = public
as $$
begin
  if exists (
    select 1 from public.notification_outbox
    where sent_at is null and attempts < 5
      and (claimed_at is null or claimed_at < now() - interval '5 minutes')
  ) then
    perform public.dc_kick_notify_dispatch();
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Dispatcher RPCs (service role only)
-- ---------------------------------------------------------------------------
-- Claims up to p_limit pending rows (skipping ones another dispatcher holds),
-- with the recipient's device tokens.
create or replace function public.claim_notifications(p_limit int default 100)
returns table (id bigint, user_id uuid, title text, body text, data jsonb, tokens text[])
  language sql
  volatile
  security definer
  set search_path = public
as $$
  with picked as (
    select o.id
    from public.notification_outbox o
    where o.sent_at is null and o.attempts < 5
      and (o.claimed_at is null or o.claimed_at < now() - interval '5 minutes')
    order by o.id
    limit greatest(1, least(coalesce(p_limit, 100), 500))
    for update skip locked
  ), claimed as (
    update public.notification_outbox o
      set claimed_at = now(), attempts = o.attempts + 1
      from picked
      where o.id = picked.id
      returning o.id, o.user_id, o.title, o.body, o.data
  )
  select c.id, c.user_id, c.title, c.body, c.data,
         coalesce((select array_agg(t.token order by t.token) from public.push_tokens t where t.user_id = c.user_id), '{}')
  from claimed c
  order by c.id;
$$;

-- Marks delivered rows sent; releases failed rows for a retry and records why.
create or replace function public.finish_notifications(p_sent bigint[], p_failed bigint[], p_error text default null)
returns void
  language sql
  security definer
  set search_path = public
as $$
  update public.notification_outbox
    set sent_at = now(), last_error = null
    where id = any (coalesce(p_sent, '{}'));
  update public.notification_outbox
    set claimed_at = null, last_error = left(coalesce(p_error, 'send failed'), 500)
    where id = any (coalesce(p_failed, '{}'));
$$;

-- Drops tokens Expo reports as DeviceNotRegistered (app uninstalled, etc.).
create or replace function public.remove_push_tokens(p_tokens text[])
returns void
  language sql
  security definer
  set search_path = public
as $$
  delete from public.push_tokens where token = any (coalesce(p_tokens, '{}'));
$$;

-- ---------------------------------------------------------------------------
-- Consultation events -> outbox
-- ---------------------------------------------------------------------------
create or replace function public.dc_consultation_notify()
returns trigger
  language plpgsql
  security definer
  set search_path = public
as $$
declare
  v_clinic text;
  v_consultant text;
  v_data jsonb;
  v_specialist uuid;
begin
  select coalesce(nullif(trim(c.clinic_name), ''), 'A clinic') into v_clinic
    from public.clinic_profiles c where c.profile_id = new.clinic_id;
  v_clinic := coalesce(v_clinic, 'A clinic');

  if tg_op = 'INSERT' then
    v_data := jsonb_build_object('url', '/consultant-requests/' || new.id, 'consultation_id', new.id);
    if new.is_open then
      for v_specialist in
        select p.id
        from public.profiles p
        join public.consultant_profiles cp on cp.profile_id = p.id
        where p.role = 'consultant' and p.status = 'verified' and cp.specialty = new.specialty
          and public.dc_open_request_visible_to(new.id, p.id)
      loop
        perform public.dc_enqueue_notification(
          v_specialist, 'consultation.open_new', 'New open case near you',
          v_clinic || ' needs help with ' || new.treatment || '.', v_data);
      end loop;
    elsif new.consultant_id is not null then
      perform public.dc_enqueue_notification(
        new.consultant_id, 'consultation.new', 'New consultation request',
        v_clinic || ' requested you for ' || new.treatment || '.', v_data);
    end if;
    return null;
  end if;

  -- UPDATE of status
  if new.status is not distinct from old.status then
    return null;
  end if;

  select coalesce(nullif(trim(p.full_name), ''), 'Your specialist') into v_consultant
    from public.profiles p where p.id = new.consultant_id;
  v_consultant := coalesce(v_consultant, 'Your specialist');

  if new.status in ('accepted', 'declined', 'completed') then
    v_data := jsonb_build_object('url', '/clinic-requests/' || new.id, 'consultation_id', new.id);
    perform public.dc_enqueue_notification(
      new.clinic_id,
      'consultation.' || new.status::text,
      case new.status
        when 'accepted' then 'Request accepted'
        when 'declined' then 'Request declined'
        else 'Consultation completed'
      end,
      case new.status
        when 'accepted' then v_consultant || ' accepted your ' || new.treatment || ' request.'
        when 'declined' then v_consultant || ' declined your ' || new.treatment || ' request. You can send it to another specialist.'
        else v_consultant || ' marked your ' || new.treatment || ' consultation as complete.'
      end,
      v_data);
  elsif new.status = 'cancelled' and new.consultant_id is not null then
    perform public.dc_enqueue_notification(
      new.consultant_id, 'consultation.cancelled', 'Request cancelled',
      v_clinic || ' cancelled the ' || new.treatment || ' request.',
      jsonb_build_object('url', '/consultant-requests/' || new.id, 'consultation_id', new.id));
  end if;
  return null;
end;
$$;

drop trigger if exists consultation_requests_notify_insert on public.consultation_requests;
create trigger consultation_requests_notify_insert
  after insert on public.consultation_requests
  for each row execute function public.dc_consultation_notify();

drop trigger if exists consultation_requests_notify_status on public.consultation_requests;
create trigger consultation_requests_notify_status
  after update of status on public.consultation_requests
  for each row when (old.status is distinct from new.status)
  execute function public.dc_consultation_notify();

-- ---------------------------------------------------------------------------
-- Optional retry sweep every minute (only if pg_cron is enabled).
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('notify-dispatch-retry', '* * * * *',
      'select public.dc_kick_notify_dispatch_if_pending()');
  end if;
exception when others then
  raise warning '[notifications] could not schedule retry sweep: %', sqlerrm;
end;
$$;

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------
revoke all on function public.register_push_token(text, text) from public, anon;
revoke all on function public.unregister_push_token(text) from public, anon;
grant execute on function public.register_push_token(text, text) to authenticated;
grant execute on function public.unregister_push_token(text) to authenticated;

revoke all on function public.dc_enqueue_notification(uuid, text, text, text, jsonb) from public, anon, authenticated;
revoke all on function public.dc_kick_notify_dispatch() from public, anon, authenticated;
revoke all on function public.dc_kick_notify_dispatch_if_pending() from public, anon, authenticated;
revoke all on function public.dc_outbox_after_insert() from public, anon, authenticated;
revoke all on function public.dc_consultation_notify() from public, anon, authenticated;
revoke all on function public.claim_notifications(int) from public, anon, authenticated;
revoke all on function public.finish_notifications(bigint[], bigint[], text) from public, anon, authenticated;
revoke all on function public.remove_push_tokens(text[]) from public, anon, authenticated;
grant execute on function public.claim_notifications(int) to service_role;
grant execute on function public.finish_notifications(bigint[], bigint[], text) to service_role;
grant execute on function public.remove_push_tokens(text[]) to service_role;
