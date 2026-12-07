-- Admin access for the verification panel (apps/admin).
-- Admins use their OWN Supabase session (no service-role key). Membership is the
-- `admins` table; `is_admin()` gates admin-only RLS policies. Seed admins manually
-- (see snippet at the bottom) — there is deliberately no self-insert path.

create table if not exists public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.admins enable row level security;

-- A signed-in user may read only their own admins row (enough for the app's gate).
drop policy if exists admins_select_own on public.admins;
create policy admins_select_own on public.admins
  for select using (auth.uid() = user_id);

-- security definer so the check works regardless of the caller's RLS on admins.
create or replace function public.is_admin()
  returns boolean
  language sql
  stable
  security definer
  set search_path = public
as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;

-- Admin read access across the review tables.
drop policy if exists profiles_select_admin on public.profiles;
create policy profiles_select_admin on public.profiles
  for select using (public.is_admin());

drop policy if exists clinic_profiles_select_admin on public.clinic_profiles;
create policy clinic_profiles_select_admin on public.clinic_profiles
  for select using (public.is_admin());

drop policy if exists consultant_profiles_select_admin on public.consultant_profiles;
create policy consultant_profiles_select_admin on public.consultant_profiles
  for select using (public.is_admin());

-- Admin may change verification status (approve / reject).
drop policy if exists profiles_update_admin on public.profiles;
create policy profiles_update_admin on public.profiles
  for update using (public.is_admin()) with check (public.is_admin());

-- Seed an admin (run once per admin, replacing the uuid with the auth user id):
--   insert into public.admins (user_id) values ('00000000-0000-0000-0000-000000000000');
