-- ============================================================================
-- Admin panel (PRD §10): account actions with an immutable audit log,
-- dashboard stats, and live-request monitoring.
--
--   * profiles.status gains 'suspended'; profiles.review_note carries the
--     admin's note to the user (cleared when they resubmit).
--   * SECURITY FIX: users could set their own status (even to 'verified').
--     A guard trigger now lets ordinary sessions only insert as 'incomplete'
--     and move 'incomplete' -> 'pending'. Everything else is admin RPCs only;
--     the direct admin UPDATE policy is dropped.
--   * admin_actions: append-only log written by the same transaction as the
--     change it records.
--   * admin_set_profile_status: approve / reject / request_documents /
--     suspend / reinstate.
--   * admin_dashboard_stats, admin_list_requests, admin_get_request,
--     admin_request_reactions, admin_close_request.
--
-- Note: the new enum value is only referenced inside plpgsql bodies (checked
-- at run time), so this file can run as one transaction.
-- ============================================================================

alter type public.verification_status add value if not exists 'suspended';

alter table public.profiles add column if not exists review_note text;

alter table public.consultation_requests
  add column if not exists admin_closed_at  timestamptz,
  add column if not exists admin_close_note text;

-- ---------------------------------------------------------------------------
-- Guard: who may set profiles.status / review_note
-- ---------------------------------------------------------------------------
-- Inside security-definer functions current_user is the function owner, so
-- admin RPCs and triggers pass; direct client writes run as 'authenticated'.
create or replace function public.dc_guard_profile_status()
returns trigger
  language plpgsql
as $$
begin
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.status := 'incomplete';
    new.review_note := null;
    return new;
  end if;

  if new.review_note is distinct from old.review_note then
    raise exception 'Only the Dental Connect team can change review notes' using errcode = '42501';
  end if;
  if new.status is distinct from old.status then
    if not (old.status::text = 'incomplete' and new.status::text = 'pending') then
      raise exception 'Only the Dental Connect team can change account status' using errcode = '42501';
    end if;
    new.review_note := null; -- resubmitted: the old request no longer applies
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_guard_status on public.profiles;
create trigger profiles_guard_status
  before insert or update on public.profiles
  for each row execute function public.dc_guard_profile_status();

drop policy if exists profiles_update_admin on public.profiles;

-- ---------------------------------------------------------------------------
-- Audit log
-- ---------------------------------------------------------------------------
create table if not exists public.admin_actions (
  id          bigint generated always as identity primary key,
  admin_id    uuid not null,
  admin_email text,
  action      text not null check (action in (
                'approve', 'reject', 'request_documents', 'suspend', 'reinstate', 'close_request')),
  target_type text not null check (target_type in ('profile', 'consultation')),
  target_id   uuid not null,
  target_name text,
  from_status text,
  to_status   text,
  note        text,
  created_at  timestamptz not null default now()
);
create index if not exists admin_actions_target_idx on public.admin_actions (target_id, id desc);
create index if not exists admin_actions_recent_idx on public.admin_actions (id desc);

alter table public.admin_actions enable row level security;
drop policy if exists admin_actions_select_admin on public.admin_actions;
create policy admin_actions_select_admin on public.admin_actions
  for select to authenticated using (public.is_admin());
grant select on table public.admin_actions to authenticated;
grant all on table public.admin_actions to service_role;

create or replace function public.dc_admin_actions_immutable()
returns trigger
  language plpgsql
as $$
begin
  raise exception 'admin_actions is append-only' using errcode = '42501';
end;
$$;

drop trigger if exists admin_actions_no_update on public.admin_actions;
create trigger admin_actions_no_update
  before update or delete on public.admin_actions
  for each row execute function public.dc_admin_actions_immutable();
drop trigger if exists admin_actions_no_truncate on public.admin_actions;
create trigger admin_actions_no_truncate
  before truncate on public.admin_actions
  for each statement execute function public.dc_admin_actions_immutable();

create or replace function public.dc_require_admin()
returns void
  language plpgsql
  stable
  security definer
  set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Admins only' using errcode = '42501';
  end if;
end;
$$;

create or replace function public.dc_log_admin_action(
  p_action text, p_target_type text, p_target_id uuid, p_target_name text,
  p_from text, p_to text, p_note text
)
returns void
  language plpgsql
  security definer
  set search_path = public
as $$
begin
  insert into public.admin_actions
    (admin_id, admin_email, action, target_type, target_id, target_name, from_status, to_status, note)
  values
    (auth.uid(), (select u.email from auth.users u where u.id = auth.uid()),
     p_action, p_target_type, p_target_id, p_target_name, p_from, p_to, nullif(trim(p_note), ''));
end;
$$;

-- ---------------------------------------------------------------------------
-- Account actions
-- ---------------------------------------------------------------------------
create or replace function public.admin_set_profile_status(p_profile_id uuid, p_action text, p_note text default null)
returns text
  language plpgsql
  security definer
  set search_path = public
as $$
declare
  v_old  text;
  v_new  text;
  v_name text;
  v_note text := nullif(trim(coalesce(p_note, '')), '');
begin
  perform public.dc_require_admin();

  select p.status::text, coalesce(c.clinic_name, p.full_name)
    into v_old, v_name
    from public.profiles p
    left join public.clinic_profiles c on c.profile_id = p.id
    where p.id = p_profile_id
    for update of p;
  if not found then
    raise exception 'Account not found' using errcode = 'P0002';
  end if;

  v_new := case p_action
    when 'approve'           then case when v_old in ('pending', 'rejected') then 'verified' end
    when 'reject'            then case when v_old = 'pending' then 'rejected' end
    when 'request_documents' then case when v_old in ('pending', 'rejected') then 'incomplete' end
    when 'suspend'           then case when v_old = 'verified' then 'suspended' end
    when 'reinstate'         then case when v_old = 'suspended' then 'verified' end
  end;
  if p_action not in ('approve', 'reject', 'request_documents', 'suspend', 'reinstate') then
    raise exception 'Unknown action %', p_action using errcode = '22023';
  end if;
  if v_new is null then
    raise exception 'Cannot % an account that is %', replace(p_action, '_', ' '), v_old using errcode = 'P0001';
  end if;
  if p_action in ('reject', 'request_documents', 'suspend') and v_note is null then
    raise exception 'Add a note for the user' using errcode = '22023';
  end if;

  update public.profiles
     set status = v_new::public.verification_status,
         review_note = case when v_new = 'verified' then null else v_note end,
         updated_at = now()
   where id = p_profile_id;

  perform public.dc_log_admin_action(p_action, 'profile', p_profile_id, v_name, v_old, v_new, v_note);

  if p_action = 'suspend' then
    perform public.dc_enqueue_notification(
      p_profile_id, 'account.suspended', 'Account suspended',
      'Your Dental Connect account has been suspended: ' || v_note || '.', '{}'::jsonb);
  end if;
  -- Signed-in apps re-read the profile (and leave or enter the main app).
  perform public.dc_realtime_ping(p_profile_id, null, 'account.status');
  return v_new;
end;
$$;

-- Verified notice: also covers reinstatement (replaces 20261214120000 version).
create or replace function public.dc_profile_verified_notify()
returns trigger
  language plpgsql
  security definer
  set search_path = public
as $$
begin
  if old.status::text = 'suspended' then
    perform public.dc_enqueue_notification(
      new.id, 'account.reinstated', 'Your account is active again',
      'Thanks for your patience — you have full access to Dental Connect again.',
      jsonb_build_object('url', case new.role when 'clinic' then '/clinic-dashboard' else '/consultant-dashboard' end));
    return null;
  end if;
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

-- ---------------------------------------------------------------------------
-- Dashboard
-- ---------------------------------------------------------------------------
create or replace function public.admin_dashboard_stats()
returns table (
  clinics_total       int,
  clinics_pending     int,
  clinics_verified    int,
  consultants_total   int,
  consultants_pending int,
  consultants_verified int,
  suspended           int,
  requests_active     int,
  requests_live       int,
  requests_completed  int
)
  language plpgsql
  stable
  security definer
  set search_path = public
as $$
begin
  perform public.dc_require_admin();
  return query
  select
    count(*) filter (where p.role = 'clinic')::int,
    count(*) filter (where p.role = 'clinic' and p.status::text = 'pending')::int,
    count(*) filter (where p.role = 'clinic' and p.status::text = 'verified')::int,
    count(*) filter (where p.role = 'consultant')::int,
    count(*) filter (where p.role = 'consultant' and p.status::text = 'pending')::int,
    count(*) filter (where p.role = 'consultant' and p.status::text = 'verified')::int,
    count(*) filter (where p.status::text = 'suspended')::int,
    (select count(*) from public.consultation_requests r where r.status in ('pending', 'accepted'))::int,
    (select count(*) from public.consultation_requests r
      where r.is_open and r.status = 'pending' and r.consultant_id is null)::int,
    (select count(*) from public.consultation_requests r where r.status = 'completed')::int
  from public.profiles p;
end;
$$;

-- ---------------------------------------------------------------------------
-- Live-request monitoring
-- ---------------------------------------------------------------------------
create or replace function public.admin_list_requests(p_filter text default 'all', p_limit int default 100)
returns table (
  id               uuid,
  is_open          boolean,
  specialty        text,
  treatment        text,
  status           public.consultation_status,
  mode             public.consultation_mode,
  preferred_at     timestamptz,
  created_at       timestamptz,
  clinic_id        uuid,
  clinic_name      text,
  clinic_city      text,
  consultant_id    uuid,
  consultant_name  text,
  interested_count int,
  admin_closed_at  timestamptz
)
  language plpgsql
  stable
  security definer
  set search_path = public
as $$
begin
  perform public.dc_require_admin();
  return query
  select r.id, r.is_open, r.specialty, r.treatment, r.status, r.mode, r.preferred_at, r.created_at,
         r.clinic_id, c.clinic_name, c.city, r.consultant_id, sp.full_name,
         (select count(*) from public.consultation_reactions x
           where x.request_id = r.id and x.status in ('interested', 'selected'))::int,
         r.admin_closed_at
  from public.consultation_requests r
  left join public.clinic_profiles c on c.profile_id = r.clinic_id
  left join public.profiles sp on sp.id = r.consultant_id
  where case coalesce(p_filter, 'all')
    when 'live'      then r.is_open and r.status = 'pending' and r.consultant_id is null
    when 'active'    then r.status in ('pending', 'accepted')
    when 'completed' then r.status = 'completed'
    when 'cancelled' then r.status in ('cancelled', 'declined')
    else true
  end
  order by r.created_at desc
  limit least(greatest(coalesce(p_limit, 100), 1), 500);
end;
$$;

create or replace function public.admin_get_request(p_id uuid)
returns table (
  id               uuid,
  is_open          boolean,
  specialty        text,
  treatment        text,
  description      text,
  status           public.consultation_status,
  mode             public.consultation_mode,
  preferred_at     timestamptz,
  created_at       timestamptz,
  responded_at     timestamptz,
  clinic_address   text,
  photo_keys       text[],
  xray_keys        text[],
  clinic_id        uuid,
  clinic_name      text,
  clinic_city      text,
  consultant_id    uuid,
  consultant_name  text,
  admin_closed_at  timestamptz,
  admin_close_note text
)
  language plpgsql
  stable
  security definer
  set search_path = public
as $$
begin
  perform public.dc_require_admin();
  return query
  select r.id, r.is_open, r.specialty, r.treatment, r.description, r.status, r.mode, r.preferred_at,
         r.created_at, r.responded_at, r.clinic_address, r.photo_keys, r.xray_keys,
         r.clinic_id, c.clinic_name, c.city, r.consultant_id, sp.full_name,
         r.admin_closed_at, r.admin_close_note
  from public.consultation_requests r
  left join public.clinic_profiles c on c.profile_id = r.clinic_id
  left join public.profiles sp on sp.id = r.consultant_id
  where r.id = p_id;
end;
$$;

create or replace function public.admin_request_reactions(p_id uuid)
returns table (
  consultant_id uuid,
  full_name     text,
  specialty     text,
  city          text,
  status        public.reaction_status,
  updated_at    timestamptz
)
  language plpgsql
  stable
  security definer
  set search_path = public
as $$
begin
  perform public.dc_require_admin();
  return query
  select x.consultant_id, p.full_name, cp.specialty, cp.current_city, x.status, x.updated_at
  from public.consultation_reactions x
  join public.profiles p on p.id = x.consultant_id
  left join public.consultant_profiles cp on cp.profile_id = x.consultant_id
  where x.request_id = p_id
  order by x.updated_at asc;
end;
$$;

create or replace function public.admin_close_request(p_id uuid, p_note text)
returns void
  language plpgsql
  security definer
  set search_path = public
as $$
declare
  r public.consultation_requests;
  v_note text := nullif(trim(coalesce(p_note, '')), '');
begin
  perform public.dc_require_admin();
  if v_note is null then
    raise exception 'Add a reason — the clinic will see it' using errcode = '22023';
  end if;
  select * into r from public.consultation_requests where id = p_id for update;
  if not found then
    raise exception 'Request not found' using errcode = 'P0002';
  end if;
  if r.status not in ('pending', 'accepted') then
    raise exception 'Only pending or accepted requests can be closed' using errcode = 'P0001';
  end if;

  update public.consultation_requests
     set status = 'cancelled', admin_closed_at = now(), admin_close_note = v_note, updated_at = now()
   where id = p_id;
  perform public.dc_log_admin_action('close_request', 'consultation', p_id, r.treatment, r.status::text, 'cancelled', v_note);
end;
$$;

-- Consultation events (replaces the 20261213120000 version; adds admin closes).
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
  v_user uuid;
begin
  select coalesce(nullif(trim(c.clinic_name), ''), 'A clinic') into v_clinic
    from public.clinic_profiles c where c.profile_id = new.clinic_id;
  v_clinic := coalesce(v_clinic, 'A clinic');

  if tg_op = 'INSERT' then
    v_data := jsonb_build_object('url', '/consultant-requests/' || new.id, 'consultation_id', new.id);
    if new.is_open then
      for v_user in
        select p.id
        from public.profiles p
        join public.consultant_profiles cp on cp.profile_id = p.id
        where p.role = 'consultant' and p.status = 'verified' and cp.specialty = new.specialty
          and public.dc_open_request_visible_to(new.id, p.id)
      loop
        perform public.dc_enqueue_notification(
          v_user, 'consultation.open_new', 'New open case near you',
          v_clinic || ' needs help with ' || new.treatment || '.', v_data);
      end loop;
    elsif new.consultant_id is not null then
      perform public.dc_enqueue_notification(
        new.consultant_id, 'consultation.new', 'New consultation request',
        v_clinic || ' requested you for ' || new.treatment || '.', v_data);
    end if;
    return null;
  end if;

  if new.status is not distinct from old.status then
    return null;
  end if;

  select coalesce(nullif(trim(p.full_name), ''), 'Your specialist') into v_consultant
    from public.profiles p where p.id = new.consultant_id;
  v_consultant := coalesce(v_consultant, 'Your specialist');

  -- Open request leaving the feed: ping everyone who was told about it but
  -- isn't getting a push about it below / from the reaction trigger.
  if new.is_open and old.status = 'pending' then
    for v_user in
      select a from public.dc_open_request_audience(new.id) a
      where not exists (
        select 1 from public.consultation_reactions x
        where x.request_id = new.id and x.consultant_id = a and x.status in ('interested', 'selected', 'filled')
      )
    loop
      perform public.dc_realtime_ping(v_user, new.id, 'consultation.closed');
    end loop;
  end if;

  if new.status = 'accepted' and new.is_open then
    null; -- clinic assigned it; reaction trigger notified the specialists
  elsif new.status in ('accepted', 'declined', 'completed') then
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
  elsif new.status = 'cancelled' and new.admin_closed_at is not null then
    -- Closed by the Dental Connect team: tell the clinic why, and the
    -- specialists involved that it wasn't the clinic's doing.
    perform public.dc_enqueue_notification(
      new.clinic_id, 'consultation.admin_closed', 'Request closed by Dental Connect',
      'Our team closed your ' || new.treatment || ' request: ' || coalesce(new.admin_close_note, 'policy review'),
      jsonb_build_object('url', '/clinic-requests/' || new.id, 'consultation_id', new.id));
    v_data := jsonb_build_object('url', '/consultant-requests/' || new.id, 'consultation_id', new.id);
    for v_user in
      select new.consultant_id where new.consultant_id is not null
      union
      select x.consultant_id from public.consultation_reactions x
      where x.request_id = new.id and x.status = 'interested'
    loop
      perform public.dc_enqueue_notification(
        v_user, 'consultation.admin_closed', 'Request closed',
        'The ' || new.treatment || ' request from ' || v_clinic || ' was closed by Dental Connect.', v_data);
    end loop;
  elsif new.status = 'cancelled' then
    v_data := jsonb_build_object('url', '/consultant-requests/' || new.id, 'consultation_id', new.id);
    if new.consultant_id is not null then
      perform public.dc_enqueue_notification(
        new.consultant_id, 'consultation.cancelled', 'Request cancelled',
        v_clinic || ' cancelled the ' || new.treatment || ' request.', v_data);
    end if;
    if new.is_open then
      for v_user in
        select x.consultant_id from public.consultation_reactions x
        where x.request_id = new.id and x.status = 'interested'
      loop
        perform public.dc_enqueue_notification(
          v_user, 'consultation.cancelled', 'Request cancelled',
          v_clinic || ' cancelled the ' || new.treatment || ' request you were interested in.', v_data);
      end loop;
    end if;
  end if;
  return null;
end;
$$;

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------
revoke all on function public.dc_guard_profile_status() from public, anon, authenticated;
revoke all on function public.dc_admin_actions_immutable() from public, anon, authenticated;
revoke all on function public.dc_require_admin() from public, anon, authenticated;
revoke all on function public.dc_log_admin_action(text, text, uuid, text, text, text, text) from public, anon, authenticated;

revoke all on function public.admin_set_profile_status(uuid, text, text) from public, anon;
revoke all on function public.admin_dashboard_stats() from public, anon;
revoke all on function public.admin_list_requests(text, int) from public, anon;
revoke all on function public.admin_get_request(uuid) from public, anon;
revoke all on function public.admin_request_reactions(uuid) from public, anon;
revoke all on function public.admin_close_request(uuid, text) from public, anon;
grant execute on function public.admin_set_profile_status(uuid, text, text) to authenticated;
grant execute on function public.admin_dashboard_stats() to authenticated;
grant execute on function public.admin_list_requests(text, int) to authenticated;
grant execute on function public.admin_get_request(uuid) to authenticated;
grant execute on function public.admin_request_reactions(uuid) to authenticated;
grant execute on function public.admin_close_request(uuid, text) to authenticated;
