-- Fix: the admins table (20261207140000) was created without a table-level
-- privilege for the authenticated role, so the admin app's own-row lookup
-- (select from admins where user_id = auth.uid()) failed with 42501
-- permission denied. RLS policy admins_select_own still restricts visible rows
-- to the caller's own row, so this only lets a signed-in user learn whether
-- THEY are an admin.
grant select on table public.admins to authenticated;

-- Defensive: ensure authenticated can execute the gate used by the admin RLS
-- policies (idempotent with the grant in 20261207140000).
grant execute on function public.is_admin() to authenticated;
