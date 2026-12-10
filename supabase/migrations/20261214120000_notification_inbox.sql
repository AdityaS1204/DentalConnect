-- ============================================================================
-- In-app notification inbox (behind the header bell).
--
-- Every stored notification already lives in notification_outbox (one row per
-- recipient). The inbox reads those rows; it adds only a read marker:
--
--   * notification_outbox.read_at       null = unread
--   * list_my_notifications(before, n)   newest first, keyset paged by id
--   * unread_notification_count()        for the bell badge
--   * mark_notifications_read(up_to)     marks my rows with id <= up_to read
--                                        (rows that arrived after the screen
--                                        loaded stay unread)
--   * account.verified notification      sent when admin verifies a profile
--   * daily cleanup of rows older than 60 days (if pg_cron is enabled)
--
-- Silent realtime pings are not stored, so they never appear here.
-- Clients still have no direct table access: everything goes through RPCs.
-- ============================================================================

alter table public.notification_outbox add column if not exists read_at timestamptz;

create index if not exists notification_outbox_user_idx on public.notification_outbox (user_id, id desc);
create index if not exists notification_outbox_unread_idx on public.notification_outbox (user_id)
  where read_at is null;

-- ---------------------------------------------------------------------------
-- Client RPCs
-- ---------------------------------------------------------------------------
create or replace function public.list_my_notifications(p_before bigint default null, p_limit int default 30)
returns table (
  id         bigint,
  kind       text,
  title      text,
  body       text,
  data       jsonb,
  created_at timestamptz,
  read_at    timestamptz
)
  language sql
  stable
  security definer
  set search_path = public
as $$
  select o.id, o.kind, o.title, o.body, o.data, o.created_at, o.read_at
  from public.notification_outbox o
  where o.user_id = auth.uid()
    and (p_before is null or o.id < p_before)
  order by o.id desc
  limit least(greatest(coalesce(p_limit, 30), 1), 100);
$$;

create or replace function public.unread_notification_count()
returns int
  language sql
  stable
  security definer
  set search_path = public
as $$
  select count(*)::int from public.notification_outbox o
  where o.user_id = auth.uid() and o.read_at is null;
$$;

create or replace function public.mark_notifications_read(p_up_to bigint)
returns void
  language plpgsql
  security definer
  set search_path = public
as $$
declare
  me uuid := auth.uid();
  n  int;
begin
  if me is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;
  update public.notification_outbox
     set read_at = now()
   where user_id = me and read_at is null and id <= p_up_to;
  get diagnostics n = row_count;
  -- Other signed-in devices refresh their badge.
  if n > 0 then
    perform public.dc_realtime_ping(me, null, 'notifications.read');
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Account verified (PRD §9.2 "Verification status update")
-- ---------------------------------------------------------------------------
create or replace function public.dc_profile_verified_notify()
returns trigger
  language plpgsql
  security definer
  set search_path = public
as $$
begin
  perform public.dc_enqueue_notification(
    new.id, 'account.verified', 'You''re verified',
    case new.role
      when 'clinic' then 'Your clinic is approved. You can now find specialists and send consultation requests.'
      else 'Your profile is approved. Clinics near you can now find you and send you cases.'
    end,
    jsonb_build_object('url', case new.role when 'clinic' then '/clinic-dashboard' else '/consultant-dashboard' end));
  return null;
end;
$$;

drop trigger if exists profiles_verified_notify on public.profiles;
create trigger profiles_verified_notify
  after update of status on public.profiles
  for each row when (new.status = 'verified' and old.status is distinct from new.status)
  execute function public.dc_profile_verified_notify();

-- ---------------------------------------------------------------------------
-- Retention: drop rows older than 60 days, daily (only if pg_cron is enabled).
-- ---------------------------------------------------------------------------
create or replace function public.dc_prune_notifications()
returns void
  language sql
  security definer
  set search_path = public
as $$
  delete from public.notification_outbox where created_at < now() - interval '60 days';
$$;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('notification-prune', '17 3 * * *', 'select public.dc_prune_notifications()');
  end if;
exception when others then
  raise warning '[notifications] could not schedule prune: %', sqlerrm;
end;
$$;

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------
revoke all on function public.dc_profile_verified_notify() from public, anon, authenticated;
revoke all on function public.dc_prune_notifications() from public, anon, authenticated;

revoke all on function public.list_my_notifications(bigint, int) from public, anon;
revoke all on function public.unread_notification_count() from public, anon;
revoke all on function public.mark_notifications_read(bigint) from public, anon;
grant execute on function public.list_my_notifications(bigint, int) to authenticated;
grant execute on function public.unread_notification_count() to authenticated;
grant execute on function public.mark_notifications_read(bigint) to authenticated;
