-- ============================================================================
-- Consultation requests (clinic -> specialist).
--
-- Two ways a request reaches specialists (product decision):
--   * DIRECT: sent from a specialist's profile; only that specialist sees it.
--   * OPEN:   sent from Home -> New Request; shown live to every verified
--             specialist of that specialty whose service area (base + live
--             "Available now" point, or same city) covers the clinic and who
--             offers the requested mode. The first to accept gets the case.
--
-- Case photos / X-rays live in the PRIVATE R2 bucket; only object keys are
-- stored here. Keys must sit under the clinic's own folder (cases/<clinic id>/),
-- and the r2-presign function signs short-lived GET URLs only for users that
-- consultation_attachment_keys() authorises.
--
-- All writes go through security-definer RPCs; clients can only SELECT the
-- rows they are a party to.
-- ============================================================================

do $$ begin
  create type public.consultation_status as enum ('pending', 'accepted', 'declined', 'cancelled', 'completed');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.consultation_mode as enum ('online', 'onsite');
exception when duplicate_object then null; end $$;

create table if not exists public.consultation_requests (
  id             uuid primary key default gen_random_uuid(),
  clinic_id      uuid not null references public.profiles (id) on delete cascade,
  -- Direct target, or whoever accepted an open request.
  consultant_id  uuid references public.profiles (id) on delete set null,
  is_open        boolean not null default false,
  specialty      text not null,
  treatment      text not null,
  description    text not null check (char_length(description) between 10 and 2000),
  preferred_at   timestamptz not null,
  mode           public.consultation_mode not null,
  clinic_address text not null,
  photo_keys     text[] not null default '{}' check (cardinality(photo_keys) <= 10),
  xray_keys      text[] not null default '{}' check (cardinality(xray_keys) <= 10),
  status         public.consultation_status not null default 'pending',
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  responded_at   timestamptz
);

create index if not exists consultation_requests_clinic_idx on public.consultation_requests (clinic_id, created_at desc);
create index if not exists consultation_requests_consultant_idx on public.consultation_requests (consultant_id, created_at desc);
create index if not exists consultation_requests_open_idx on public.consultation_requests (specialty, created_at desc)
  where is_open and status = 'pending' and consultant_id is null;

-- A specialist hiding an open request from their feed ("Decline" on an open case).
create table if not exists public.consultation_dismissals (
  request_id    uuid not null references public.consultation_requests (id) on delete cascade,
  consultant_id uuid not null references public.profiles (id) on delete cascade,
  created_at    timestamptz not null default now(),
  primary key (request_id, consultant_id)
);

alter table public.consultation_requests enable row level security;
alter table public.consultation_dismissals enable row level security;

drop policy if exists consultation_requests_select_party on public.consultation_requests;
create policy consultation_requests_select_party on public.consultation_requests
  for select to authenticated using (clinic_id = auth.uid() or consultant_id = auth.uid());

drop policy if exists consultation_dismissals_select_own on public.consultation_dismissals;
create policy consultation_dismissals_select_own on public.consultation_dismissals
  for select to authenticated using (consultant_id = auth.uid());

grant select on table public.consultation_requests to authenticated;
grant select on table public.consultation_dismissals to authenticated;

-- ---------------------------------------------------------------------------
-- Matching helpers (internal)
-- ---------------------------------------------------------------------------

-- Same service-area rule as discovery: clinic within the specialist's radius of
-- their base OR fresh live point; no coordinates on either side -> same city.
create or replace function public.dc_consultant_serves_clinic(p_consultant_id uuid, p_clinic_id uuid)
returns boolean
  language sql
  stable
  security definer
  set search_path = public, extensions
as $$
  select coalesce((
    select case
      when least(x.base_km, x.live_km) is null then x.same_city
      else coalesce(x.base_km <= x.radius, false) or coalesce(x.live_km <= x.radius, false)
    end
    from (
      select
        coalesce(cp.travel_radius_km, 20) as radius,
        public.dc_distance_km(c.latitude, c.longitude, cp.base_latitude, cp.base_longitude) as base_km,
        case when pr.available and pr.expires_at > now()
          then public.dc_distance_km(c.latitude, c.longitude, pr.latitude, pr.longitude)
        end as live_km,
        lower(trim(cp.current_city)) = lower(trim(c.city)) as same_city
      from public.consultant_profiles cp
      cross join public.clinic_profiles c
      left join public.consultant_presence pr on pr.consultant_id = cp.profile_id
      where cp.profile_id = p_consultant_id and c.profile_id = p_clinic_id
    ) x
  ), false);
$$;

create or replace function public.dc_offers_mode(p_modes text[], p_mode public.consultation_mode)
returns boolean
  language sql
  immutable
as $$
  select case p_mode
    when 'online' then 'Online case consultation' = any (coalesce(p_modes, '{}'))
    else 'On-site clinic visit' = any (coalesce(p_modes, '{}'))
  end;
$$;

-- Can this specialist see (and accept) this open request right now?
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
-- Read model shared by the RPCs below (both parties' display names, never
-- contact details or coordinates).
-- ---------------------------------------------------------------------------
create or replace function public.dc_consultation_view(p_viewer uuid)
returns table (
  id                   uuid,
  clinic_id            uuid,
  consultant_id        uuid,
  is_open              boolean,
  specialty            text,
  treatment            text,
  description          text,
  preferred_at         timestamptz,
  mode                 public.consultation_mode,
  clinic_address       text,
  status               public.consultation_status,
  created_at           timestamptz,
  responded_at         timestamptz,
  photo_count          integer,
  xray_count           integer,
  clinic_name          text,
  clinic_city          text,
  consultant_name      text,
  consultant_avatar    text,
  consultant_specialty text,
  viewer_role          text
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
    case when r.clinic_id = p_viewer then 'clinic' else 'consultant' end
  from public.consultation_requests r
  left join public.clinic_profiles c on c.profile_id = r.clinic_id
  left join public.profiles sp on sp.id = r.consultant_id
  left join public.consultant_profiles scp on scp.profile_id = r.consultant_id
  where r.clinic_id = p_viewer
     or r.consultant_id = p_viewer
     or public.dc_open_request_visible_to(r.id, p_viewer);
$$;

-- ---------------------------------------------------------------------------
-- Client-facing RPCs
-- ---------------------------------------------------------------------------

-- Clinic: send a request (direct when p_consultant_id is given, else open).
create or replace function public.create_consultation_request(
  p_specialty      text,
  p_treatment      text,
  p_description    text,
  p_preferred_at   timestamptz,
  p_mode           public.consultation_mode,
  p_clinic_address text,
  p_consultant_id  uuid   default null,
  p_photo_keys     text[] default '{}',
  p_xray_keys      text[] default '{}'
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
     clinic_address, photo_keys, xray_keys)
  values
    (me, p_consultant_id, p_consultant_id is null, trim(p_specialty), trim(p_treatment),
     trim(p_description), p_preferred_at, p_mode, trim(p_clinic_address),
     coalesce(p_photo_keys, '{}'), coalesce(p_xray_keys, '{}'))
  returning id into new_id;

  return new_id;
end;
$$;

-- Both roles: my consultations (clinic: sent; specialist: assigned to me).
create or replace function public.list_my_consultations()
returns table (
  id uuid, clinic_id uuid, consultant_id uuid, is_open boolean, specialty text, treatment text,
  description text, preferred_at timestamptz, mode public.consultation_mode, clinic_address text,
  status public.consultation_status, created_at timestamptz, responded_at timestamptz,
  photo_count integer, xray_count integer, clinic_name text, clinic_city text,
  consultant_name text, consultant_avatar text, consultant_specialty text, viewer_role text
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

-- Specialist: open requests near me that I can still accept.
create or replace function public.list_open_requests()
returns table (
  id uuid, clinic_id uuid, consultant_id uuid, is_open boolean, specialty text, treatment text,
  description text, preferred_at timestamptz, mode public.consultation_mode, clinic_address text,
  status public.consultation_status, created_at timestamptz, responded_at timestamptz,
  photo_count integer, xray_count integer, clinic_name text, clinic_city text,
  consultant_name text, consultant_avatar text, consultant_specialty text, viewer_role text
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

create or replace function public.get_consultation(p_id uuid)
returns table (
  id uuid, clinic_id uuid, consultant_id uuid, is_open boolean, specialty text, treatment text,
  description text, preferred_at timestamptz, mode public.consultation_mode, clinic_address text,
  status public.consultation_status, created_at timestamptz, responded_at timestamptz,
  photo_count integer, xray_count integer, clinic_name text, clinic_city text,
  consultant_name text, consultant_avatar text, consultant_specialty text, viewer_role text
)
  language sql
  stable
  security definer
  set search_path = public
as $$
  select v.* from public.dc_consultation_view(auth.uid()) v where v.id = p_id;
$$;

-- Specialist: accept or decline. Accepting an open request is first-come:
-- the row is locked and must still be unassigned.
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

  if r.consultant_id = me and r.status = 'pending' then
    -- Direct request to me.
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
      update public.consultation_requests
        set consultant_id = me, status = 'accepted', responded_at = now(), updated_at = now()
        where id = p_id;
      return 'accepted';
    end if;
    insert into public.consultation_dismissals (request_id, consultant_id)
      values (p_id, me) on conflict do nothing;
    return 'pending';
  end if;

  if r.is_open and r.consultant_id is not null and r.consultant_id <> me then
    raise exception 'Another specialist has already accepted this request' using errcode = 'P0001';
  end if;
  raise exception 'This request can no longer be answered' using errcode = 'P0001';
end;
$$;

-- Clinic: withdraw a request that nobody has accepted yet.
create or replace function public.cancel_consultation(p_id uuid)
returns void
  language plpgsql
  security definer
  set search_path = public
as $$
begin
  update public.consultation_requests
    set status = 'cancelled', updated_at = now()
    where id = p_id and clinic_id = auth.uid() and status = 'pending';
  if not found then
    raise exception 'Only pending requests can be cancelled' using errcode = 'P0001';
  end if;
end;
$$;

-- Specialist: mark an accepted case as done.
create or replace function public.complete_consultation(p_id uuid)
returns void
  language plpgsql
  security definer
  set search_path = public
as $$
begin
  update public.consultation_requests
    set status = 'completed', updated_at = now()
    where id = p_id and consultant_id = auth.uid() and status = 'accepted';
  if not found then
    raise exception 'Only accepted consultations can be completed' using errcode = 'P0001';
  end if;
end;
$$;

-- r2-presign "view": attachment keys the caller may see (empty set otherwise).
create or replace function public.consultation_attachment_keys(p_id uuid)
returns table (kind text, key text)
  language sql
  stable
  security definer
  set search_path = public
as $$
  select 'photo', unnest(r.photo_keys) from public.consultation_requests r
  where r.id = p_id
    and (r.clinic_id = auth.uid() or r.consultant_id = auth.uid()
         or public.dc_open_request_visible_to(r.id, auth.uid()))
  union all
  select 'xray', unnest(r.xray_keys) from public.consultation_requests r
  where r.id = p_id
    and (r.clinic_id = auth.uid() or r.consultant_id = auth.uid()
         or public.dc_open_request_visible_to(r.id, auth.uid()));
$$;

-- ---------------------------------------------------------------------------
-- Execute rights: internal helpers are not callable by clients.
-- ---------------------------------------------------------------------------
revoke all on function public.dc_consultant_serves_clinic(uuid, uuid) from public, anon, authenticated;
revoke all on function public.dc_open_request_visible_to(uuid, uuid) from public, anon, authenticated;
revoke all on function public.dc_consultation_view(uuid) from public, anon, authenticated;

revoke all on function public.create_consultation_request(text, text, text, timestamptz, public.consultation_mode, text, uuid, text[], text[]) from public, anon;
revoke all on function public.list_my_consultations() from public, anon;
revoke all on function public.list_open_requests() from public, anon;
revoke all on function public.get_consultation(uuid) from public, anon;
revoke all on function public.respond_to_consultation(uuid, boolean) from public, anon;
revoke all on function public.cancel_consultation(uuid) from public, anon;
revoke all on function public.complete_consultation(uuid) from public, anon;
revoke all on function public.consultation_attachment_keys(uuid) from public, anon;

grant execute on function public.create_consultation_request(text, text, text, timestamptz, public.consultation_mode, text, uuid, text[], text[]) to authenticated;
grant execute on function public.list_my_consultations() to authenticated;
grant execute on function public.list_open_requests() to authenticated;
grant execute on function public.get_consultation(uuid) to authenticated;
grant execute on function public.respond_to_consultation(uuid, boolean) to authenticated;
grant execute on function public.cancel_consultation(uuid) to authenticated;
grant execute on function public.complete_consultation(uuid) to authenticated;
grant execute on function public.consultation_attachment_keys(uuid) to authenticated;

notify pgrst, 'reload schema';
