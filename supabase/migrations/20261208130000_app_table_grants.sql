-- Explicit table privileges for the signed-in app role.
--
-- Earlier migrations relied on Supabase's automatic default grants, which this
-- project does not apply consistently (admins had no SELECT; clinic_profiles
-- had INSERT but no UPDATE -> 42501 "permission denied" on submit-for-review).
-- Declare exactly what the app needs. Row access is still enforced by the own-row
-- RLS policies (and the admin policies); no DELETE is granted.
grant usage on schema public to authenticated;

grant select, insert, update on table public.profiles            to authenticated;
grant select, insert, update on table public.clinic_profiles     to authenticated;
grant select, insert, update on table public.consultant_profiles to authenticated;

-- Defensive: RLS must stay on for every app table.
alter table public.profiles            enable row level security;
alter table public.clinic_profiles     enable row level security;
alter table public.consultant_profiles enable row level security;

-- Verify (run separately; expect SELECT, INSERT, UPDATE for each table):
--   select table_name, string_agg(privilege_type, ', ' order by privilege_type)
--   from information_schema.role_table_grants
--   where table_schema = 'public' and grantee = 'authenticated'
--     and table_name in ('profiles', 'clinic_profiles', 'consultant_profiles')
--   group by table_name;
