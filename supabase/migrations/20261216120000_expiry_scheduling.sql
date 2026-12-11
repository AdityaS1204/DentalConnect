-- ============================================================================
-- Live request expiry (PRD §6.2) + confirm scheduling / reschedule (PRD §8.3).
-- Design: docs/superpowers/specs/2026-12-11-expiry-scheduling-design.md
--
--   * Open requests get expires_at (clinic picks 6h/12h/24h/3d, capped at the
--     preferred time). Visibility and selection are cut off by time; a pg_cron
--     job flips due requests (and their pending reactions) to 'expired' and the
--     consultation trigger notifies the clinic + interested specialists.
--   * Accepted consultations carry a schedule beside the status: scheduled_at,
--     schedule_confirmed_at (null = awaiting the specialist) and an optional
--     open reschedule proposal from either side.
--
-- The new enum values are only referenced inside plpgsql bodies (resolved at
-- run time) or as text, because a value added in this transaction can't be
-- used before it commits.
-- Requires pg_cron for the expiry job (Database -> Extensions); without it the
-- time-based checks still hold, but no "expired" notifications are sent.
-- ============================================================================

alter type public.consultation_status add value if not exists 'expired';
alter type public.reaction_status add value if not exists 'expired';

alter table public.consultation_requests
  add column if not exists expires_at             timestamptz,
  add column if not exists scheduled_at           timestamptz,
  add column if not exists schedule_confirmed_at  timestamptz,
  add column if not exists reschedule_proposed_at timestamptz,
  add column if not exists reschedule_proposed_by uuid references public.profiles (id) on delete set null,
  add column if not exists reschedule_note        text check (reschedule_note is null or char_length(reschedule_note) <= 300);

create index if not exists consultation_requests_expiry_idx
  on public.consultation_requests (expires_at)
  where is_open and status = 'pending' and consultant_id is null;

-- Existing accepted cases: keep them as they were (time = preferred, confirmed).
update public.consultation_requests
   set scheduled_at = preferred_at,
       schedule_confirmed_at = coalesce(responded_at, updated_at)
 where status = 'accepted' and scheduled_at is null;

-- Existing open requests: 24 h from publishing, capped at the preferred time.
update public.consultation_requests
   set expires_at = least(created_at + interval '24 hours', preferred_at)
 where is_open and expires_at is null;

-- ---------------------------------------------------------------------------
-- Schedule starts when a request is accepted (direct accept or clinic select).
-- ---------------------------------------------------------------------------
create or replace function public.dc_consultation_schedule_on_accept()
returns trigger
  language plpgsql
as $$
begin
  if new.status = 'accepted' and old.status is distinct from new.status then
    new.scheduled_at := coalesce(new.scheduled_at, new.preferred_at);
    new.schedule_confirmed_at := null;
    new.reschedule_proposed_at := null;
    new.reschedule_proposed_by := null;
    new.reschedule_note := null;
  end if;
  return new;
end;
$$;

drop trigger if exists consultation_requests_schedule_on_accept on public.consultation_requests;
create trigger consultation_requests_schedule_on_accept
  before update of status on public.consultation_requests
  for each row execute function public.dc_consultation_schedule_on_accept();

-- ---------------------------------------------------------------------------
-- Visibility: an open request disappears from feeds the moment it expires.
-- ---------------------------------------------------------------------------
create or replace function public.dc_open_request_visible_to(p_request_id uuid, p_consultant_id uuid)
returns boolean
  language sql
  stable
  security definer
  set search_path = public
as $$
  select exists (
    select 1
    from public.consultation_requests r
    join public.profiles p on p.id = p_consultant_id and p.role = 'consultant' and p.status = 'verified'
    join public.consultant_profiles cp on cp.profile_id = p_consultant_id
    where r.id = p_request_id
      and r.is_open and r.status = 'pending' and r.consultant_id is null
      and (r.expires_at is null or r.expires_at > now())
      and r.clinic_id <> p_consultant_id
      and cp.specialty = r.specialty
      and public.dc_offers_mode(cp.consultation_modes, r.mode)
      and public.dc_consultant_serves_clinic(p_consultant_id, r.clinic_id)
      and not exists (
        select 1 from public.consultation_dismissals d
        where d.request_id = r.id and d.consultant_id = p_consultant_id
      )
  );
$$;

-- ---------------------------------------------------------------------------
-- Read model: new columns appended (return type changes -> drop + recreate).
-- ---------------------------------------------------------------------------
drop function if exists public.list_my_consultations();
drop function if exists public.list_open_requests();
drop function if exists public.get_consultation(uuid);
drop function if exists public.list_my_reactions(uuid);
drop function if exists public.dc_consultation_view(uuid);

create function public.dc_consultation_view(p_viewer uuid)
returns table (
  id                     uuid,
  clinic_id              uuid,
  consultant_id          uuid,
  is_open                boolean,
  specialty              text,
  treatment              text,
  description            text,
  preferred_at           timestamptz,
  mode                   public.consultation_mode,
  clinic_address         text,
  status                 public.consultation_status,
  created_at             timestamptz,
  responded_at           timestamptz,
  photo_count            integer,
  xray_count             integer,
  clinic_name            text,
  clinic_city            text,
  consultant_name        text,
  consultant_avatar      text,
  consultant_specialty   text,
  viewer_role            text,
  expires_at             timestamptz,
  scheduled_at           timestamptz,
  schedule_confirmed_at  timestamptz,
  reschedule_proposed_at timestamptz,
  reschedule_proposed_by text,
  reschedule_note        text
)
  language sql
  stable
  security definer
  set search_path = public
as $$
  select
    r.id, r.clinic_id, r.consultant_id, r.is_open, r.specialty, r.treatment, r.description,
    r.preferred_at, r.mode, r.clinic_address, r.status, r.created_at, r.responded_at,
    cardinality(r.photo_keys), cardinality(r.xray_keys),
    c.clinic_name, c.city,
    sp.full_name, sp.avatar_url, scp.specialty,
    case when r.clinic_id = p_viewer then 'clinic' else 'consultant' end,
    r.expires_at,
    coalesce(r.scheduled_at, r.preferred_at),
    r.schedule_confirmed_at,
    r.reschedule_proposed_at,
    case
      when r.reschedule_proposed_by is null then null
      when r.reschedule_proposed_by = r.clinic_id then 'clinic'
      else 'consultant'
    end,
    r.reschedule_note
  from public.consultation_requests r
  left join public.clinic_profiles c on c.profile_id = r.clinic_id
  left join public.profiles sp on sp.id = r.consultant_id
  left join public.consultant_profiles scp on scp.profile_id = r.consultant_id
  where r.clinic_id = p_viewer
     or r.consultant_id = p_viewer
     or public.dc_open_request_visible_to(r.id, p_viewer);
$$;

create function public.list_my_consultations()
returns table (
  id uuid, clinic_id uuid, consultant_id uuid, is_open boolean, specialty text, treatment text,
  description text, preferred_at timestamptz, mode public.consultation_mode, clinic_address text,
  status public.consultation_status, created_at timestamptz, responded_at timestamptz,
  photo_count integer, xray_count integer, clinic_name text, clinic_city text,
  consultant_name text, consultant_avatar text, consultant_specialty text, viewer_role text,
  expires_at timestamptz, scheduled_at timestamptz, schedule_confirmed_at timestamptz,
  reschedule_proposed_at timestamptz, reschedule_proposed_by text, reschedule_note text
)
  language sql
  stable
  security definer
  set search_path = public
as $$
  select v.* from public.dc_consultation_view(auth.uid()) v
  where v.clinic_id = auth.uid() or v.consultant_id = auth.uid()
  order by v.created_at desc;
$$;

create function public.list_open_requests()
returns table (
  id uuid, clinic_id uuid, consultant_id uuid, is_open boolean, specialty text, treatment text,
  description text, preferred_at timestamptz, mode public.consultation_mode, clinic_address text,
  status public.consultation_status, created_at timestamptz, responded_at timestamptz,
  photo_count integer, xray_count integer, clinic_name text, clinic_city text,
  consultant_name text, consultant_avatar text, consultant_specialty text, viewer_role text,
  expires_at timestamptz, scheduled_at timestamptz, schedule_confirmed_at timestamptz,
  reschedule_proposed_at timestamptz, reschedule_proposed_by text, reschedule_note text
)
  language sql
  stable
  security definer
  set search_path = public
as $$
  select v.* from public.dc_consultation_view(auth.uid()) v
  where v.is_open and v.status = 'pending' and v.consultant_id is null
    and v.clinic_id <> auth.uid()
  order by v.created_at desc;
$$;

create function public.get_consultation(p_id uuid)
returns table (
  id uuid, clinic_id uuid, consultant_id uuid, is_open boolean, specialty text, treatment text,
  description text, preferred_at timestamptz, mode public.consultation_mode, clinic_address text,
  status public.consultation_status, created_at timestamptz, responded_at timestamptz,
  photo_count integer, xray_count integer, clinic_name text, clinic_city text,
  consultant_name text, consultant_avatar text, consultant_specialty text, viewer_role text,
  expires_at timestamptz, scheduled_at timestamptz, schedule_confirmed_at timestamptz,
  reschedule_proposed_at timestamptz, reschedule_proposed_by text, reschedule_note text
)
  language sql
  stable
  security definer
  set search_path = public
as $$
  select v.* from public.dc_consultation_view(auth.uid()) v where v.id = p_id;
$$;

create function public.list_my_reactions(p_id uuid default null)
returns table (
  id uuid, clinic_id uuid, consultant_id uuid, is_open boolean, specialty text, treatment text,
  description text, preferred_at timestamptz, mode public.consultation_mode, clinic_address text,
  status public.consultation_status, created_at timestamptz, responded_at timestamptz,
  photo_count integer, xray_count integer, clinic_name text, clinic_city text,
  consultant_name text, consultant_avatar text, consultant_specialty text, viewer_role text,
  expires_at timestamptz, scheduled_at timestamptz, schedule_confirmed_at timestamptz,
  reschedule_proposed_at timestamptz, reschedule_proposed_by text, reschedule_note text,
  reaction_status public.reaction_status, reacted_at timestamptz
)
  language sql
  stable
  security definer
  set search_path = public
as $$
  select
    r.id, r.clinic_id,
    -- Don't reveal who got the case.
    case when r.consultant_id = auth.uid() then r.consultant_id end,
    r.is_open, r.specialty, r.treatment, r.description, r.preferred_at, r.mode,
    -- Address only once the case is mine (same rule as the detail screen).
    case when r.consultant_id = auth.uid() or r.mode = 'onsite' then r.clinic_address else '' end,
    r.status, r.created_at, r.responded_at,
    cardinality(r.photo_keys), cardinality(r.xray_keys),
    c.clinic_name, c.city,
    null::text, null::text, null::text, 'consultant',
    r.expires_at,
    case when r.consultant_id = auth.uid() then coalesce(r.scheduled_at, r.preferred_at) else r.preferred_at end,
    case when r.consultant_id = auth.uid() then r.schedule_confirmed_at end,
    case when r.consultant_id = auth.uid() then r.reschedule_proposed_at end,
    case when r.consultant_id = auth.uid() and r.reschedule_proposed_by is not null then
      case when r.reschedule_proposed_by = r.clinic_id then 'clinic' else 'consultant' end
    end,
    case when r.consultant_id = auth.uid() then r.reschedule_note end,
    x.status, x.updated_at
  from public.consultation_reactions x
  join public.consultation_requests r on r.id = x.request_id
  left join public.clinic_profiles c on c.profile_id = r.clinic_id
  where x.consultant_id = auth.uid()
    and (p_id is null or x.request_id = p_id)
  order by x.updated_at desc;
$$;

-- ---------------------------------------------------------------------------
-- Create: open requests get an expiry (older clients -> 24 h).
-- ---------------------------------------------------------------------------
drop function if exists public.create_consultation_request(text, text, text, timestamptz, public.consultation_mode, text, uuid, text[], text[]);

create function public.create_consultation_request(
  p_specialty        text,
  p_treatment        text,
  p_description      text,
  p_preferred_at     timestamptz,
  p_mode             public.consultation_mode,
  p_clinic_address   text,
  p_consultant_id    uuid   default null,
  p_photo_keys       text[] default '{}',
  p_xray_keys        text[] default '{}',
  p_expires_in_hours int    default null
) returns uuid
  language plpgsql
  security definer
  set search_path = public
as $$
declare
  me uuid := auth.uid();
  prefix text := 'cases/' || auth.uid()::text || '/';
  new_id uuid;
  k text;
  v_hours int := coalesce(p_expires_in_hours, 24);
begin
  if not exists (select 1 from public.profiles where id = me and role = 'clinic' and status = 'verified') then
    raise exception 'Only verified clinics can send consultation requests' using errcode = '42501';
  end if;
  if coalesce(trim(p_treatment), '') = '' or coalesce(trim(p_specialty), '') = '' then
    raise exception 'Choose the required treatment' using errcode = '22023';
  end if;
  if coalesce(trim(p_clinic_address), '') = '' then
    raise exception 'Clinic address is required' using errcode = '22023';
  end if;
  if p_preferred_at < now() - interval '5 minutes' then
    raise exception 'Preferred date and time must be in the future' using errcode = '22023';
  end if;
  if v_hours < 1 or v_hours > 168 then
    raise exception 'Choose how long the request stays open (1 hour to 7 days)' using errcode = '22023';
  end if;

  foreach k in array coalesce(p_photo_keys, '{}') || coalesce(p_xray_keys, '{}') loop
    if left(k, length(prefix)) <> prefix or k like '%..%' then
      raise exception 'Invalid attachment' using errcode = '22023';
    end if;
  end loop;

  if p_consultant_id is not null and not exists (
    select 1
    from public.profiles p
    join public.consultant_profiles cp on cp.profile_id = p.id
    where p.id = p_consultant_id and p.role = 'consultant' and p.status = 'verified'
      and public.dc_offers_mode(cp.consultation_modes, p_mode)
  ) then
    raise exception 'This specialist is not available for that consultation mode' using errcode = '22023';
  end if;

  insert into public.consultation_requests
    (clinic_id, consultant_id, is_open, specialty, treatment, description, preferred_at, mode,
     clinic_address, photo_keys, xray_keys, expires_at)
  values
    (me, p_consultant_id, p_consultant_id is null, trim(p_specialty), trim(p_treatment),
     trim(p_description), p_preferred_at, p_mode, trim(p_clinic_address),
     coalesce(p_photo_keys, '{}'), coalesce(p_xray_keys, '{}'),
     case when p_consultant_id is null
       then least(now() + make_interval(hours => v_hours), p_preferred_at)
     end)
  returning id into new_id;

  return new_id;
end;
$$;

-- Clinic: publish an expired open request again (same case and attachments).
create or replace function public.republish_request(
  p_id uuid, p_preferred_at timestamptz, p_expires_in_hours int default null
) returns uuid
  language plpgsql
  security definer
  set search_path = public
as $$
declare
  r public.consultation_requests;
begin
  select * into r from public.consultation_requests where id = p_id and clinic_id = auth.uid();
  if not found then
    raise exception 'Request not found' using errcode = 'P0002';
  end if;
  if not r.is_open or not (
    r.status::text = 'expired'
    or (r.status = 'pending' and r.consultant_id is null and r.expires_at <= now())
  ) then
    raise exception 'Only expired open requests can be published again' using errcode = 'P0001';
  end if;
  return public.create_consultation_request(
    r.specialty, r.treatment, r.description, p_preferred_at, r.mode, r.clinic_address,
    null, r.photo_keys, r.xray_keys, p_expires_in_hours);
end;
$$;

-- ---------------------------------------------------------------------------
-- Selection is refused once the request has expired.
-- ---------------------------------------------------------------------------
create or replace function public.assign_consultant_to_request(p_id uuid, p_consultant_id uuid)
returns void
  language plpgsql
  security definer
  set search_path = public
as $$
declare
  r public.consultation_requests;
begin
  select * into r from public.consultation_requests where id = p_id for update;
  if not found or r.clinic_id <> auth.uid() then
    raise exception 'Request not found' using errcode = 'P0002';
  end if;
  if r.status::text = 'expired' or (r.expires_at is not null and r.expires_at <= now()) then
    raise exception 'This request has expired. Publish it again to find a specialist.' using errcode = 'P0001';
  end if;
  if not r.is_open or r.status <> 'pending' or r.consultant_id is not null then
    raise exception 'A specialist has already been chosen for this request' using errcode = 'P0001';
  end if;
  if not exists (
    select 1
    from public.consultation_reactions x
    join public.profiles p on p.id = x.consultant_id and p.role = 'consultant' and p.status = 'verified'
    where x.request_id = p_id and x.consultant_id = p_consultant_id and x.status = 'interested'
  ) then
    raise exception 'This specialist is no longer available for this request' using errcode = 'P0001';
  end if;

  update public.consultation_reactions
    set status = case when consultant_id = p_consultant_id then 'selected' else 'filled' end::public.reaction_status,
        updated_at = now()
    where request_id = p_id and status = 'interested';

  update public.consultation_requests
    set consultant_id = p_consultant_id, status = 'accepted', responded_at = now(), updated_at = now()
    where id = p_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Expiry job
-- ---------------------------------------------------------------------------
create or replace function public.dc_expire_requests()
returns int
  language plpgsql
  security definer
  set search_path = public
as $$
declare
  v_ids uuid[];
begin
  -- Status first: the consultation trigger reads the 'interested' reactions to
  -- know whom to tell; then close those reactions.
  with due as (
    update public.consultation_requests
       set status = 'expired', updated_at = now()
     where is_open and status = 'pending' and consultant_id is null
       and expires_at is not null and expires_at <= now()
    returning id
  )
  select coalesce(array_agg(id), '{}') into v_ids from due;

  if cardinality(v_ids) > 0 then
    update public.consultation_reactions
       set status = 'expired', updated_at = now()
     where request_id = any (v_ids) and status = 'interested';
  end if;
  return cardinality(v_ids);
end;
$$;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('request-expiry', '* * * * *', 'select public.dc_expire_requests()');
  end if;
exception when others then
  raise warning '[expiry] could not schedule the expiry job: %', sqlerrm;
end;
$$;

-- ---------------------------------------------------------------------------
-- Scheduling RPCs
-- ---------------------------------------------------------------------------
-- "26 Dec, 5:30 PM" in India time, for notification text.
create or replace function public.dc_fmt_time(p_at timestamptz)
returns text
  language sql
  immutable
as $$
  select trim(to_char(p_at at time zone 'Asia/Kolkata', 'FMDD Mon, FMHH12:MI AM'));
$$;

-- Lock an accepted consultation the caller is a party to.
create or replace function public.dc_lock_my_accepted(p_id uuid)
returns public.consultation_requests
  language plpgsql
  security definer
  set search_path = public
as $$
declare
  r public.consultation_requests;
begin
  select * into r from public.consultation_requests where id = p_id for update;
  if not found or auth.uid() is null or auth.uid() not in (r.clinic_id, coalesce(r.consultant_id, r.clinic_id)) then
    raise exception 'Consultation not found' using errcode = 'P0002';
  end if;
  if r.status <> 'accepted' or r.consultant_id is null then
    raise exception 'Only accepted consultations can be scheduled' using errcode = 'P0001';
  end if;
  return r;
end;
$$;

-- Party names + detail URL for the other side of a consultation.
create or replace function public.dc_schedule_notify(
  r public.consultation_requests, p_to uuid, p_kind text, p_title text, p_body text
) returns void
  language plpgsql
  security definer
  set search_path = public
as $$
begin
  perform public.dc_enqueue_notification(
    p_to, p_kind, p_title, p_body,
    jsonb_build_object(
      'url', case when p_to = r.clinic_id then '/clinic-requests/' else '/consultant-requests/' end || r.id,
      'consultation_id', r.id));
end;
$$;

create or replace function public.dc_party_name(r public.consultation_requests, p_user uuid)
returns text
  language sql
  stable
  security definer
  set search_path = public
as $$
  select case when p_user = r.clinic_id
    then coalesce((select nullif(trim(c.clinic_name), '') from public.clinic_profiles c where c.profile_id = r.clinic_id), 'The clinic')
    else coalesce((select nullif(trim(p.full_name), '') from public.profiles p where p.id = r.consultant_id), 'Your specialist')
  end;
$$;

-- Specialist: confirm the proposed (clinic's preferred) time.
create or replace function public.confirm_consultation_schedule(p_id uuid)
returns void
  language plpgsql
  security definer
  set search_path = public
as $$
declare
  r public.consultation_requests := public.dc_lock_my_accepted(p_id);
begin
  if auth.uid() <> r.consultant_id then
    raise exception 'Only the specialist confirms the time' using errcode = '42501';
  end if;
  if r.schedule_confirmed_at is not null then
    return; -- already confirmed
  end if;
  if r.reschedule_proposed_at is not null then
    raise exception 'Answer the open reschedule request first' using errcode = 'P0001';
  end if;
  update public.consultation_requests
     set schedule_confirmed_at = now(), updated_at = now()
   where id = p_id;
  perform public.dc_schedule_notify(r, r.clinic_id, 'schedule.confirmed', 'Time confirmed',
    public.dc_party_name(r, r.consultant_id) || ' confirmed ' || r.treatment || ' for '
      || public.dc_fmt_time(coalesce(r.scheduled_at, r.preferred_at)) || '.');
end;
$$;

-- Either party: propose a new time (replaces any open proposal).
create or replace function public.request_reschedule(p_id uuid, p_new_time timestamptz, p_note text default null)
returns void
  language plpgsql
  security definer
  set search_path = public
as $$
declare
  r public.consultation_requests := public.dc_lock_my_accepted(p_id);
  me uuid := auth.uid();
  v_other uuid;
  v_note text := nullif(trim(coalesce(p_note, '')), '');
begin
  if p_new_time is null or p_new_time <= now() then
    raise exception 'Pick a new time in the future' using errcode = '22023';
  end if;
  if p_new_time = coalesce(r.scheduled_at, r.preferred_at) then
    raise exception 'That is already the scheduled time' using errcode = '22023';
  end if;
  if v_note is not null and char_length(v_note) > 300 then
    raise exception 'Keep the note under 300 characters' using errcode = '22023';
  end if;
  v_other := case when me = r.clinic_id then r.consultant_id else r.clinic_id end;

  update public.consultation_requests
     set reschedule_proposed_at = p_new_time, reschedule_proposed_by = me,
         reschedule_note = v_note, updated_at = now()
   where id = p_id;
  perform public.dc_schedule_notify(r, v_other, 'schedule.reschedule_requested', 'Reschedule requested',
    public.dc_party_name(r, me) || ' asked to move ' || r.treatment || ' to '
      || public.dc_fmt_time(p_new_time) || '.' || coalesce(' "' || v_note || '"', ''));
end;
$$;

-- The other party: accept (time moves, schedule confirmed) or decline (unchanged).
create or replace function public.respond_to_reschedule(p_id uuid, p_accept boolean)
returns void
  language plpgsql
  security definer
  set search_path = public
as $$
declare
  r public.consultation_requests := public.dc_lock_my_accepted(p_id);
  me uuid := auth.uid();
begin
  if r.reschedule_proposed_at is null then
    raise exception 'There is no reschedule request to answer' using errcode = 'P0001';
  end if;
  if r.reschedule_proposed_by = me then
    raise exception 'Waiting for the other side to answer your request' using errcode = 'P0001';
  end if;

  if p_accept then
    update public.consultation_requests
       set scheduled_at = r.reschedule_proposed_at, schedule_confirmed_at = now(),
           reschedule_proposed_at = null, reschedule_proposed_by = null, reschedule_note = null,
           updated_at = now()
     where id = p_id;
    perform public.dc_schedule_notify(r, r.reschedule_proposed_by, 'schedule.reschedule_accepted', 'New time confirmed',
      public.dc_party_name(r, me) || ' accepted: ' || r.treatment || ' is now on '
        || public.dc_fmt_time(r.reschedule_proposed_at) || '.');
  else
    update public.consultation_requests
       set reschedule_proposed_at = null, reschedule_proposed_by = null, reschedule_note = null,
           updated_at = now()
     where id = p_id;
    perform public.dc_schedule_notify(r, r.reschedule_proposed_by, 'schedule.reschedule_declined', 'Reschedule declined',
      public.dc_party_name(r, me) || ' kept ' || r.treatment || ' at '
        || public.dc_fmt_time(coalesce(r.scheduled_at, r.preferred_at)) || '.');
  end if;
end;
$$;

-- Proposer: take back an open reschedule request.
create or replace function public.withdraw_reschedule(p_id uuid)
returns void
  language plpgsql
  security definer
  set search_path = public
as $$
declare
  r public.consultation_requests := public.dc_lock_my_accepted(p_id);
begin
  if r.reschedule_proposed_by is distinct from auth.uid() then
    raise exception 'There is no reschedule request of yours to withdraw' using errcode = 'P0001';
  end if;
  update public.consultation_requests
     set reschedule_proposed_at = null, reschedule_proposed_by = null, reschedule_note = null,
         updated_at = now()
   where id = p_id;
  perform public.dc_realtime_ping(
    case when auth.uid() = r.clinic_id then r.consultant_id else r.clinic_id end, r.id, 'schedule.withdrawn');
end;
$$;

-- ---------------------------------------------------------------------------
-- Notifications: reactions may now be 'expired' (told by the consultation
-- trigger), and consultations may expire.
-- ---------------------------------------------------------------------------
create or replace function public.dc_reaction_notify()
returns trigger
  language plpgsql
  security definer
  set search_path = public
as $$
declare
  r public.consultation_requests;
  v_clinic text;
  v_consultant text;
begin
  if tg_op = 'UPDATE' and new.status is not distinct from old.status then
    return null;
  end if;
  select * into r from public.consultation_requests where id = new.request_id;
  select coalesce(nullif(trim(c.clinic_name), ''), 'The clinic') into v_clinic
    from public.clinic_profiles c where c.profile_id = r.clinic_id;
  v_clinic := coalesce(v_clinic, 'The clinic');
  select coalesce(nullif(trim(p.full_name), ''), 'A specialist') into v_consultant
    from public.profiles p where p.id = new.consultant_id;
  v_consultant := coalesce(v_consultant, 'A specialist');

  if new.status = 'interested' then
    perform public.dc_enqueue_notification(
      r.clinic_id, 'reaction.interested', 'New interest in your case',
      v_consultant || ' is interested in your ' || r.treatment || ' request.',
      jsonb_build_object('url', '/clinic-requests/' || r.id, 'consultation_id', r.id));
  elsif new.status = 'withdrawn' then
    perform public.dc_realtime_ping(r.clinic_id, r.id, 'reaction.withdrawn');
  elsif new.status = 'selected' then
    perform public.dc_enqueue_notification(
      new.consultant_id, 'reaction.selected', 'You''ve been selected',
      v_clinic || ' chose you for ' || r.treatment || '. Please confirm the time.',
      jsonb_build_object('url', '/consultant-requests/' || r.id, 'consultation_id', r.id));
  elsif new.status = 'filled' then
    perform public.dc_enqueue_notification(
      new.consultant_id, 'reaction.filled', 'Case filled',
      v_clinic || ' went with another specialist for ' || r.treatment
        || '. Thanks for your interest — more cases near you are on the way.',
      jsonb_build_object('url', '/consultant-requests/' || r.id, 'consultation_id', r.id));
  end if;
  -- 'expired': the consultation trigger already told them.
  return null;
end;
$$;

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
  elsif new.status::text = 'expired' then
    perform public.dc_enqueue_notification(
      new.clinic_id, 'consultation.expired', 'Your request expired',
      'Your ' || new.treatment || ' request closed before a specialist was chosen. You can publish it again.',
      jsonb_build_object('url', '/clinic-requests/' || new.id, 'consultation_id', new.id));
    v_data := jsonb_build_object('url', '/consultant-requests/' || new.id, 'consultation_id', new.id);
    for v_user in
      select x.consultant_id from public.consultation_reactions x
      where x.request_id = new.id and x.status = 'interested'
    loop
      perform public.dc_enqueue_notification(
        v_user, 'consultation.expired', 'Request expired',
        'The ' || new.treatment || ' request from ' || v_clinic
          || ' closed before the clinic chose a specialist. Thanks for your interest.', v_data);
    end loop;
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
-- Admin: "live" excludes expired requests; expired counts as closed.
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
    (select count(*) from public.consultation_requests r
      where r.status = 'accepted'
         or (r.status = 'pending' and (r.expires_at is null or r.expires_at > now())))::int,
    (select count(*) from public.consultation_requests r
      where r.is_open and r.status = 'pending' and r.consultant_id is null
        and (r.expires_at is null or r.expires_at > now()))::int,
    (select count(*) from public.consultation_requests r where r.status = 'completed')::int
  from public.profiles p;
end;
$$;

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
  select r.id, r.is_open, r.specialty, r.treatment,
         -- Past its deadline but not yet swept by the job: show it as expired.
         case when r.status = 'pending' and r.expires_at <= now()
           then 'expired'::text::public.consultation_status else r.status end,
         r.mode, r.preferred_at, r.created_at,
         r.clinic_id, c.clinic_name, c.city, r.consultant_id, sp.full_name,
         (select count(*) from public.consultation_reactions x
           where x.request_id = r.id and x.status in ('interested', 'selected'))::int,
         r.admin_closed_at
  from public.consultation_requests r
  left join public.clinic_profiles c on c.profile_id = r.clinic_id
  left join public.profiles sp on sp.id = r.consultant_id
  where case coalesce(p_filter, 'all')
    when 'live'      then r.is_open and r.status = 'pending' and r.consultant_id is null
                          and (r.expires_at is null or r.expires_at > now())
    when 'active'    then r.status = 'accepted'
                          or (r.status = 'pending' and (r.expires_at is null or r.expires_at > now()))
    when 'completed' then r.status = 'completed'
    when 'cancelled' then r.status::text in ('cancelled', 'declined', 'expired')
                          or (r.status = 'pending' and r.expires_at <= now())
    else true
  end
  order by r.created_at desc
  limit least(greatest(coalesce(p_limit, 100), 1), 500);
end;
$$;

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------
revoke all on function public.dc_consultation_schedule_on_accept() from public, anon, authenticated;
revoke all on function public.dc_open_request_visible_to(uuid, uuid) from public, anon, authenticated;
revoke all on function public.dc_consultation_view(uuid) from public, anon, authenticated;
revoke all on function public.dc_expire_requests() from public, anon, authenticated;
revoke all on function public.dc_fmt_time(timestamptz) from public, anon, authenticated;
revoke all on function public.dc_lock_my_accepted(uuid) from public, anon, authenticated;
revoke all on function public.dc_schedule_notify(public.consultation_requests, uuid, text, text, text) from public, anon, authenticated;
revoke all on function public.dc_party_name(public.consultation_requests, uuid) from public, anon, authenticated;
revoke all on function public.dc_reaction_notify() from public, anon, authenticated;
revoke all on function public.dc_consultation_notify() from public, anon, authenticated;

revoke all on function public.list_my_consultations() from public, anon;
revoke all on function public.list_open_requests() from public, anon;
revoke all on function public.get_consultation(uuid) from public, anon;
revoke all on function public.list_my_reactions(uuid) from public, anon;
revoke all on function public.create_consultation_request(text, text, text, timestamptz, public.consultation_mode, text, uuid, text[], text[], int) from public, anon;
revoke all on function public.republish_request(uuid, timestamptz, int) from public, anon;
revoke all on function public.assign_consultant_to_request(uuid, uuid) from public, anon;
revoke all on function public.confirm_consultation_schedule(uuid) from public, anon;
revoke all on function public.request_reschedule(uuid, timestamptz, text) from public, anon;
revoke all on function public.respond_to_reschedule(uuid, boolean) from public, anon;
revoke all on function public.withdraw_reschedule(uuid) from public, anon;
revoke all on function public.admin_dashboard_stats() from public, anon;
revoke all on function public.admin_list_requests(text, int) from public, anon;

grant execute on function public.list_my_consultations() to authenticated;
grant execute on function public.list_open_requests() to authenticated;
grant execute on function public.get_consultation(uuid) to authenticated;
grant execute on function public.list_my_reactions(uuid) to authenticated;
grant execute on function public.create_consultation_request(text, text, text, timestamptz, public.consultation_mode, text, uuid, text[], text[], int) to authenticated;
grant execute on function public.republish_request(uuid, timestamptz, int) to authenticated;
grant execute on function public.assign_consultant_to_request(uuid, uuid) to authenticated;
grant execute on function public.confirm_consultation_schedule(uuid) to authenticated;
grant execute on function public.request_reschedule(uuid, timestamptz, text) to authenticated;
grant execute on function public.respond_to_reschedule(uuid, boolean) to authenticated;
grant execute on function public.withdraw_reschedule(uuid) to authenticated;
grant execute on function public.admin_dashboard_stats() to authenticated;
grant execute on function public.admin_list_requests(text, int) to authenticated;

notify pgrst, 'reload schema';
