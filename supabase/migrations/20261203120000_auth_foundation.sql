-- ============================================================================
-- Dental Connect — Auth Foundation (Increment 1)
-- ----------------------------------------------------------------------------
-- Minimal schema needed for registration + login only. Deliberately small:
--   * profiles            : 1:1 with auth.users, holds role + verification status
--   * clinic_profiles     : clinic-specific registration fields
--   * consultant_profiles : consultant-specific registration fields
--
-- RLS is enabled with minimal "own row" policies so a freshly-registered user
-- can create and read their own profile. Verification-driven access control
-- (blocking unverified users from reading live requests / inserting requests),
-- geospatial tables (PostGIS), documents (R2), and realtime "Broadcast from
-- Database" triggers all arrive in LATER increments — not here.
--
-- No handle_new_user() trigger: role + role-specific fields come from the
-- registration form, so the client writes profiles + the role row right after
-- auth.signUp (see packages/shared/src/data/auth.ts).
-- ============================================================================

-- Enums --------------------------------------------------------------------
create type public.user_role as enum ('clinic', 'consultant');

create type public.verification_status as enum (
  'incomplete',   -- account created, profile/KYC not yet submitted
  'pending',      -- submitted, awaiting admin review
  'verified',     -- approved by admin
  'rejected'      -- rejected by admin
);

-- profiles (1:1 with auth.users) -------------------------------------------
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  role        public.user_role not null,
  full_name   text not null,
  mobile      text not null,
  status      public.verification_status not null default 'incomplete',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- clinic-specific details --------------------------------------------------
create table public.clinic_profiles (
  profile_id          uuid primary key references public.profiles (id) on delete cascade,
  clinic_name         text not null,
  owner_dentist_name  text not null,
  address             text not null,   -- plain text for now; Google Places lat/lng added later
  city                text not null,
  state               text not null,
  pin                 text not null
);

-- consultant-specific details ----------------------------------------------
create table public.consultant_profiles (
  profile_id    uuid primary key references public.profiles (id) on delete cascade,
  dob           date,                  -- optional
  gender        text,                  -- optional
  current_city  text not null
);

-- keep profiles.updated_at fresh -------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row
  execute function public.set_updated_at();

-- Row-Level Security -------------------------------------------------------
alter table public.profiles            enable row level security;
alter table public.clinic_profiles     enable row level security;
alter table public.consultant_profiles enable row level security;

-- profiles: a user may read/insert/update only their own row
create policy "profiles_select_own" on public.profiles
  for select using (auth.uid() = id);

create policy "profiles_insert_own" on public.profiles
  for insert with check (auth.uid() = id);

create policy "profiles_update_own" on public.profiles
  for update using (auth.uid() = id) with check (auth.uid() = id);

-- clinic_profiles: keyed to the owning profile
create policy "clinic_profiles_select_own" on public.clinic_profiles
  for select using (auth.uid() = profile_id);

create policy "clinic_profiles_insert_own" on public.clinic_profiles
  for insert with check (auth.uid() = profile_id);

create policy "clinic_profiles_update_own" on public.clinic_profiles
  for update using (auth.uid() = profile_id) with check (auth.uid() = profile_id);

-- consultant_profiles: keyed to the owning profile
create policy "consultant_profiles_select_own" on public.consultant_profiles
  for select using (auth.uid() = profile_id);

create policy "consultant_profiles_insert_own" on public.consultant_profiles
  for insert with check (auth.uid() = profile_id);

create policy "consultant_profiles_update_own" on public.consultant_profiles
  for update using (auth.uid() = profile_id) with check (auth.uid() = profile_id);
