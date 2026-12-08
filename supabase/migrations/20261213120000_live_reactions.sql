-- ============================================================================
-- Live (open) requests per PRD §6.5–6.7: specialists react, the clinic selects.
-- Replaces "first specialist to accept wins". Also adds realtime pings so both
-- apps refresh instantly.
--
--   * consultation_reactions  one row per (request, specialist):
--       interested -> withdrawn (by the specialist, before selection)
--       interested -> selected | filled (when the clinic assigns someone)
--   * assign_consultant_to_request: the clinic picks one interested specialist;
--     the request row is locked FOR UPDATE so two taps can't assign twice.
--   * Realtime: dc_realtime_ping() broadcasts a tiny "consultation changed"
--     message on the private topic user:<uid>. The app then re-fetches through
--     the RPCs; no case data goes over the socket. Every outbox notification
--     pings its recipient; silent changes ping directly.
--
-- After applying: Supabase dashboard -> Realtime -> Settings -> turn OFF
-- "Allow public access" so private channels are enforced.
-- ============================================================================

do $$ begin
  create type public.reaction_status as enum ('interested', 'withdrawn', 'selected', 'filled');
exception when duplicate_object then null; end $$;

create table if not exists public.consultation_reactions (
  request_id    uuid not null references public.consultation_requests (id) on delete cascade,
  consultant_id uuid not null references public.profiles (id) on delete cascade,
  status        public.reaction_status not null default 'interested',
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  primary key (request_id, consultant_id)
);
create index if not exists consultation_reactions_consultant_idx
  on public.consultation_reactions (consultant_id, updated_at desc);

alter table public.consultation_reactions enable row level security;

drop policy if exists consultation_reactions_select_party on public.consultation_reactions;
create policy consultation_reactions_select_party on public.consultation_reactions
  for select to authenticated using (
    consultant_id = auth.uid()
    or exists (
      select 1 from public.consultation_requests r
      where r.id = request_id and r.clinic_id = auth.uid()
    )
  );

grant select on table public.consultation_reactions to authenticated;
grant all on table public.consultation_reactions to service_role;

-- ---------------------------------------------------------------------------
-- Realtime pings (internal). Never raises: realtime is a nicety, the write
-- that caused it must not fail because of it (e.g. no partition yet today).
-- ---------------------------------------------------------------------------
create or replace function public.dc_realtime_ping(p_user_id uuid, p_consultation_id uuid, p_kind text)
returns void
  language plpgsql
  security definer
  set search_path = public
as $$
begin
  perform realtime.send(
    jsonb_build_object('consultation_id', p_consultation_id, 'kind', p_kind),
    'changed',
    'user:' || p_user_id::text,
    true
  );
exception when others then
  raise warning '[realtime] ping failed: %', sqlerrm;
end;
$$;

-- Every notification also pings its recipient's open screens.
create or replace function public.dc_enqueue_notification(
  p_user_id uuid, p_kind text, p_title text, p_body text, p_data jsonb default '{}'::jsonb
)
returns void
  language plpgsql
  security definer
  set search_path = public
as $$
begin
  insert into public.notification_outbox (user_id, kind, title, body, data)
  values (p_user_id, p_kind, p_title, p_body, coalesce(p_data, '{}'::jsonb) || jsonb_build_object('kind', p_kind));
  perform public.dc_realtime_ping(p_user_id, nullif(p_data ->> 'consultation_id', '')::uuid, p_kind);
end;
$$;

-- Specialists who were told about an open request (so its removal from their
-- feed can be pushed live too).
create or replace function public.dc_open_request_audience(p_request_id uuid)
returns setof uuid
  language sql
  stable
  security definer
  set search_path = public
as $$
  select distinct o.user_id from public.notification_outbox o
  where o.kind = 'consultation.open_new' and o.data ->> 'consultation_id' = p_request_id::text;
$$;

-- ---------------------------------------------------------------------------
-- Specialist RPCs
-- ---------------------------------------------------------------------------
create or replace function public.react_to_request(p_id uuid)
returns public.reaction_status
  language plpgsql
  security definer
  set search_path = public
as $$
declare
  me uuid := auth.uid();
begin
  -- Lock so a reaction can't slip in while the clinic is assigning.
  perform 1 from public.consultation_requests where id = p_id for update;
  if not found then
    raise exception 'Request not found' using errcode = 'P0002';
  end if;
  if not public.dc_open_request_visible_to(p_id, me) then
    raise exception 'This request is no longer open' using errcode = 'P0001';
  end if;
  insert into public.consultation_reactions (request_id, consultant_id, status)
  values (p_id, me, 'interested')
  on conflict (request_id, consultant_id) do update
    set status = 'interested', updated_at = now()
    where consultation_reactions.status = 'withdrawn';
  return 'interested';
end;
$$;

create or replace function public.withdraw_reaction(p_id uuid)
returns void
  language plpgsql
  security definer
  set search_path = public
as $$
begin
  update public.consultation_reactions
    set status = 'withdrawn', updated_at = now()
    where request_id = p_id and consultant_id = auth.uid() and status = 'interested';
  if not found then
    raise exception 'There is no interest to withdraw' using errcode = 'P0001';
  end if;
end;
$$;

-- My responses to open requests, consultation-shaped so the app can show a
-- card even after the case went to someone else (when get_consultation no
-- longer returns it). p_id narrows to one request.
create or replace function public.list_my_reactions(p_id uuid default null)
returns table (
  id uuid, clinic_id uuid, consultant_id uuid, is_open boolean, specialty text, treatment text,
  description text, preferred_at timestamptz, mode public.consultation_mode, clinic_address text,
  status public.consultation_status, created_at timestamptz, responded_at timestamptz,
  photo_count integer, xray_count integer, clinic_name text, clinic_city text,
  consultant_name text, consultant_avatar text, consultant_specialty text, viewer_role text,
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
    x.status, x.updated_at
  from public.consultation_reactions x
  join public.consultation_requests r on r.id = x.request_id
  left join public.clinic_profiles c on c.profile_id = r.clinic_id
  where x.consultant_id = auth.uid()
    and (p_id is null or x.request_id = p_id)
  order by x.updated_at desc;
$$;

-- Older app builds call respond_to_consultation: on an open request "accept"
-- now means "I'm interested"; "decline" still hides it.
create or replace function public.respond_to_consultation(p_id uuid, p_accept boolean)
returns public.consultation_status
  language plpgsql
  security definer
  set search_path = public
as $$
declare
  me uuid := auth.uid();
  r public.consultation_requests;
begin
  select * into r from public.consultation_requests where id = p_id for update;
  if not found then
    raise exception 'Request not found' using errcode = 'P0002';
  end if;

  if r.consultant_id = me and r.status = 'pending' and not r.is_open then
    update public.consultation_requests
      set status = case when p_accept then 'accepted' else 'declined' end::public.consultation_status,
          responded_at = now(), updated_at = now()
      where id = p_id;
    return case when p_accept then 'accepted' else 'declined' end::public.consultation_status;
  end if;

  if r.is_open and r.status = 'pending' and r.consultant_id is null then
    if not public.dc_open_request_visible_to(p_id, me) then
      raise exception 'This request is not available to you' using errcode = '42501';
    end if;
    if p_accept then
      perform public.react_to_request(p_id);
      return 'pending';
    end if;
    insert into public.consultation_dismissals (request_id, consultant_id)
      values (p_id, me) on conflict do nothing;
    return 'pending';
  end if;

  raise exception 'This request can no longer be answered' using errcode = 'P0001';
end;
$$;

-- ---------------------------------------------------------------------------
-- Clinic RPCs
-- ---------------------------------------------------------------------------
-- Interested specialists on my open request, with the same card fields as
-- Search (distance from my clinic, service area, modes...).
create or replace function public.list_request_reactions(p_id uuid)
returns table (
  id                 uuid,
  full_name          text,
  avatar_url         text,
  specialty          text,
  qualifications     text,
  experience_years   integer,
  consultation_modes text[],
  services           text[],
  bio                text,
  current_city       text,
  travel_radius_km   integer,
  distance_km        double precision,
  in_service_area    boolean,
  available_now      boolean,
  nearby_now         boolean,
  is_saved           boolean,
  reaction_status    public.reaction_status,
  reacted_at         timestamptz
)
  language sql
  stable
  security definer
  set search_path = public, extensions
as $$
  select d.*, x.status, x.updated_at
  from public.consultation_requests r
  join public.consultation_reactions x on x.request_id = r.id
  join public.consultant_directory_for(r.clinic_id) d on d.id = x.consultant_id
  where r.id = p_id and r.clinic_id = auth.uid()
    and x.status in ('interested', 'selected')
  order by (x.status = 'selected') desc, x.updated_at asc;
$$;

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

  -- Reactions first, so the status trigger below sees the final picture.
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
-- Notifications for reactions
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

  case new.status
    when 'interested' then
      perform public.dc_enqueue_notification(
        r.clinic_id, 'reaction.interested', 'New interest in your case',
        v_consultant || ' is interested in your ' || r.treatment || ' request.',
        jsonb_build_object('url', '/clinic-requests/' || r.id, 'consultation_id', r.id));
    when 'withdrawn' then
      perform public.dc_realtime_ping(r.clinic_id, r.id, 'reaction.withdrawn');
    when 'selected' then
      perform public.dc_enqueue_notification(
        new.consultant_id, 'reaction.selected', 'You''ve been selected',
        v_clinic || ' chose you for ' || r.treatment || '.',
        jsonb_build_object('url', '/consultant-requests/' || r.id, 'consultation_id', r.id));
    when 'filled' then
      perform public.dc_enqueue_notification(
        new.consultant_id, 'reaction.filled', 'Case filled',
        v_clinic || ' went with another specialist for ' || r.treatment
          || '. Thanks for your interest — more cases near you are on the way.',
        jsonb_build_object('url', '/consultant-requests/' || r.id, 'consultation_id', r.id));
  end case;
  return null;
end;
$$;

drop trigger if exists consultation_reactions_notify on public.consultation_reactions;
create trigger consultation_reactions_notify
  after insert or update of status on public.consultation_reactions
  for each row execute function public.dc_reaction_notify();

-- Consultation events (replaces the version from 20261212120000):
--   * open request accepted = the clinic assigned it -> no push to the clinic;
--     reaction triggers tell the specialists. Silent ping to the rest of the
--     audience so the case leaves their feed.
--   * open request cancelled -> tell interested specialists; ping the rest.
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
-- Realtime authorization: receive only your own user:<uid> topic.
-- (realtime.messages already has RLS on; don't ALTER it.)
-- ---------------------------------------------------------------------------
do $$
begin
  if to_regclass('realtime.messages') is not null then
    execute 'drop policy if exists dc_receive_own_user_topic on realtime.messages';
    execute $p$
      create policy dc_receive_own_user_topic on realtime.messages
        for select to authenticated
        using (
          (select realtime.topic()) = 'user:' || (select auth.uid())::text
          and realtime.messages.extension in ('broadcast')
        )
    $p$;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------
revoke all on function public.dc_realtime_ping(uuid, uuid, text) from public, anon, authenticated;
revoke all on function public.dc_enqueue_notification(uuid, text, text, text, jsonb) from public, anon, authenticated;
revoke all on function public.dc_open_request_audience(uuid) from public, anon, authenticated;
revoke all on function public.dc_reaction_notify() from public, anon, authenticated;
revoke all on function public.dc_consultation_notify() from public, anon, authenticated;

revoke all on function public.react_to_request(uuid) from public, anon;
revoke all on function public.withdraw_reaction(uuid) from public, anon;
revoke all on function public.list_my_reactions(uuid) from public, anon;
revoke all on function public.respond_to_consultation(uuid, boolean) from public, anon;
revoke all on function public.list_request_reactions(uuid) from public, anon;
revoke all on function public.assign_consultant_to_request(uuid, uuid) from public, anon;
grant execute on function public.react_to_request(uuid) to authenticated;
grant execute on function public.withdraw_reaction(uuid) to authenticated;
grant execute on function public.list_my_reactions(uuid) to authenticated;
grant execute on function public.respond_to_consultation(uuid, boolean) to authenticated;
grant execute on function public.list_request_reactions(uuid) to authenticated;
grant execute on function public.assign_consultant_to_request(uuid, uuid) to authenticated;
