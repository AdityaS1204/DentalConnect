-- ============================================================================
-- Discovery: specialist location (hybrid base + live), saved specialists, and
-- clinic-facing search RPCs.
--
-- Service-area rule (product decision): a specialist serves a clinic when the
-- clinic is within the specialist's travel radius of EITHER their fixed base
-- location OR their live "Available now" position (fresh, max 4 h old).
-- Specialists without coordinates are matched by same city (no distance).
--
-- Privacy: clinics never read consultant tables or live coordinates directly;
-- they only get public fields + a rounded distance through the RPCs below.
-- ============================================================================

create extension if not exists postgis with schema extensions;

-- 1) Base location ------------------------------------------------------------
alter table public.consultant_profiles add column if not exists base_latitude  double precision;
alter table public.consultant_profiles add column if not exists base_longitude double precision;

-- 2) Live presence ("Available now") ----------------------------------------
create table if not exists public.consultant_presence (
  consultant_id uuid primary key references public.profiles (id) on delete cascade,
  available     boolean not null default false,
  latitude      double precision,
  longitude     double precision,
  updated_at    timestamptz not null default now(),
  expires_at    timestamptz
);

alter table public.consultant_presence enable row level security;

-- Own row is readable; all writes go through set_my_presence() (server sets expiry).
drop policy if exists consultant_presence_select_own on public.consultant_presence;
create policy consultant_presence_select_own on public.consultant_presence
  for select to authenticated using (consultant_id = auth.uid());

grant select on table public.consultant_presence to authenticated;

-- 3) Saved specialists (clinic bookmarks) -----------------------------------
create table if not exists public.saved_consultants (
  clinic_id     uuid not null references public.profiles (id) on delete cascade,
  consultant_id uuid not null references public.profiles (id) on delete cascade,
  created_at    timestamptz not null default now(),
  primary key (clinic_id, consultant_id)
);

alter table public.saved_consultants enable row level security;

drop policy if exists saved_consultants_select_own on public.saved_consultants;
create policy saved_consultants_select_own on public.saved_consultants
  for select to authenticated using (clinic_id = auth.uid());

drop policy if exists saved_consultants_insert_own on public.saved_consultants;
create policy saved_consultants_insert_own on public.saved_consultants
  for insert to authenticated with check (
    clinic_id = auth.uid()
    and exists (select 1 from public.profiles p where p.id = consultant_id and p.role = 'consultant')
  );

drop policy if exists saved_consultants_delete_own on public.saved_consultants;
create policy saved_consultants_delete_own on public.saved_consultants
  for delete to authenticated using (clinic_id = auth.uid());

grant select, insert, delete on table public.saved_consultants to authenticated;

-- 4) Distance helper (km, geodesic). NULL if any coordinate is missing. -------
create or replace function public.dc_distance_km(
  lat1 double precision, lng1 double precision,
  lat2 double precision, lng2 double precision
) returns double precision
  language sql
  immutable
  set search_path = public, extensions
as $$
  select case
    when lat1 is null or lng1 is null or lat2 is null or lng2 is null then null
    else extensions.st_distance(
      extensions.st_setsrid(extensions.st_makepoint(lng1, lat1), 4326)::extensions.geography,
      extensions.st_setsrid(extensions.st_makepoint(lng2, lat2), 4326)::extensions.geography
    ) / 1000.0
  end;
$$;

-- 5) "Available now" toggle (verified consultants only) ---------------------
create or replace function public.set_my_presence(
  p_available boolean,
  p_latitude  double precision default null,
  p_longitude double precision default null
) returns public.consultant_presence
  language plpgsql
  security definer
  set search_path = public
as $$
declare
  result public.consultant_presence;
begin
  if not exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'consultant' and status = 'verified'
  ) then
    raise exception 'Only verified specialists can go available' using errcode = '42501';
  end if;

  if p_available and (p_latitude is null or p_longitude is null) then
    raise exception 'Location is required to go available' using errcode = '22023';
  end if;

  insert into public.consultant_presence as cp
    (consultant_id, available, latitude, longitude, updated_at, expires_at)
  values (
    auth.uid(),
    p_available,
    case when p_available then p_latitude end,
    case when p_available then p_longitude end,
    now(),
    case when p_available then now() + interval '4 hours' end
  )
  on conflict (consultant_id) do update
    set available  = excluded.available,
        latitude   = excluded.latitude,
        longitude  = excluded.longitude,
        updated_at = excluded.updated_at,
        expires_at = excluded.expires_at
  returning * into result;

  return result;
end;
$$;

-- 6) Directory (internal): every verified specialist as seen by one clinic ---
create or replace function public.consultant_directory_for(p_clinic_id uuid)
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
  is_saved           boolean
)
  language sql
  stable
  security definer
  set search_path = public, extensions
as $$
  with me as (
    select c.latitude, c.longitude, c.city
    from public.clinic_profiles c
    join public.profiles p on p.id = c.profile_id
    where c.profile_id = p_clinic_id and p.role = 'clinic' and p.status = 'verified'
  ),
  cand as (
    select
      p.id, p.full_name, p.avatar_url,
      cp.specialty, cp.qualifications, cp.experience_years, cp.consultation_modes,
      cp.services, cp.bio, cp.current_city,
      coalesce(cp.travel_radius_km, 20) as radius,
      cp.travel_radius_km,
      public.dc_distance_km(me.latitude, me.longitude, cp.base_latitude, cp.base_longitude) as base_km,
      case when pr.available and pr.expires_at > now()
        then public.dc_distance_km(me.latitude, me.longitude, pr.latitude, pr.longitude)
      end as live_km,
      coalesce(pr.available and pr.expires_at > now(), false) as available_now,
      lower(trim(cp.current_city)) = lower(trim(me.city)) as same_city
    from public.profiles p
    join public.consultant_profiles cp on cp.profile_id = p.id
    cross join me
    left join public.consultant_presence pr on pr.consultant_id = p.id
    where p.role = 'consultant' and p.status = 'verified'
  )
  select
    c.id, c.full_name, c.avatar_url, c.specialty, c.qualifications, c.experience_years,
    c.consultation_modes, c.services, c.bio, c.current_city, c.travel_radius_km,
    round(least(c.base_km, c.live_km)::numeric, 1)::double precision as distance_km,
    case
      when least(c.base_km, c.live_km) is null then c.same_city
      else (c.base_km <= c.radius) or (c.live_km <= c.radius)
    end as in_service_area,
    c.available_now,
    coalesce(c.live_km <= c.radius, false) as nearby_now,
    exists (
      select 1 from public.saved_consultants s
      where s.clinic_id = p_clinic_id and s.consultant_id = c.id
    ) as is_saved
  from cand c;
$$;

-- 7) Clinic-facing RPCs -------------------------------------------------------
create or replace function public.search_consultants(
  p_specialty      text    default null,
  p_query          text    default null,
  p_radius_km      integer default null,
  p_available_only boolean default false
)
returns table (
  id                 uuid,
  full_name          text,
  avatar_url         text,
  specialty          text,
  qualifications     text,
  experience_years   integer,
  consultation_modes text[],
  current_city       text,
  distance_km        double precision,
  available_now      boolean,
  nearby_now         boolean,
  is_saved           boolean
)
  language sql
  stable
  security definer
  set search_path = public
as $$
  select d.id, d.full_name, d.avatar_url, d.specialty, d.qualifications, d.experience_years,
         d.consultation_modes, d.current_city, d.distance_km, d.available_now, d.nearby_now,
         d.is_saved
  from public.consultant_directory_for(auth.uid()) d
  where d.in_service_area
    and (p_radius_km is null or d.distance_km is null or d.distance_km <= p_radius_km)
    and (p_specialty is null or d.specialty = p_specialty)
    and (not p_available_only or d.nearby_now)
    and (
      coalesce(trim(p_query), '') = ''
      or position(lower(trim(p_query)) in lower(d.full_name)) > 0
      or position(lower(trim(p_query)) in lower(coalesce(d.specialty, ''))) > 0
    )
  order by d.distance_km asc nulls last, d.full_name asc;
$$;

create or replace function public.get_consultant_public(p_consultant_id uuid)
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
  available_now      boolean,
  nearby_now         boolean,
  is_saved           boolean
)
  language sql
  stable
  security definer
  set search_path = public
as $$
  select d.id, d.full_name, d.avatar_url, d.specialty, d.qualifications, d.experience_years,
         d.consultation_modes, d.services, d.bio, d.current_city, d.travel_radius_km,
         d.distance_km, d.available_now, d.nearby_now, d.is_saved
  from public.consultant_directory_for(auth.uid()) d
  where d.id = p_consultant_id;
$$;

-- Execute rights: only signed-in users, and never the internal directory directly.
revoke all on function public.dc_distance_km(double precision, double precision, double precision, double precision) from public;
revoke all on function public.consultant_directory_for(uuid) from public, anon, authenticated;
revoke all on function public.set_my_presence(boolean, double precision, double precision) from public, anon;
revoke all on function public.search_consultants(text, text, integer, boolean) from public, anon;
revoke all on function public.get_consultant_public(uuid) from public, anon;
grant execute on function public.dc_distance_km(double precision, double precision, double precision, double precision) to authenticated;
grant execute on function public.set_my_presence(boolean, double precision, double precision) to authenticated;
grant execute on function public.search_consultants(text, text, integer, boolean) to authenticated;
grant execute on function public.get_consultant_public(uuid) to authenticated;

notify pgrst, 'reload schema';

-- Verify (run separately, signed in as a verified clinic via the app, or in the SQL
-- editor with: select set_config('request.jwt.claim.sub', '<clinic uuid>', true);):
--   select * from public.search_consultants();
