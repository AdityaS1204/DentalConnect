-- Fix drift: an earlier copy of 20261207120000 created clinic_profiles.certificate_url,
-- but the app writes certificate_key (we store the private R2 object key, not a URL).
-- Rename the old column if present (keeps any data); otherwise make sure
-- certificate_key exists. Safe to run on any state.
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'clinic_profiles' and column_name = 'certificate_url'
  ) and not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'clinic_profiles' and column_name = 'certificate_key'
  ) then
    alter table public.clinic_profiles rename column certificate_url to certificate_key;
  end if;
end $$;

alter table public.clinic_profiles add column if not exists certificate_key text;

-- Make PostgREST pick up the renamed column immediately.
notify pgrst, 'reload schema';
