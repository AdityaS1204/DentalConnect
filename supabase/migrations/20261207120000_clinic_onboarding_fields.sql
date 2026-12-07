-- Extended clinic onboarding fields (Stitch "Clinic Onboarding" design) plus
-- geolocation captured from the live-location autofill. latitude/longitude also
-- feed the later PostGIS-based specialist discovery.
alter table public.clinic_profiles
  add column if not exists num_chairs text,
  add column if not exists equipment text[] not null default '{}',
  add column if not exists registration_id text,
  add column if not exists certificate_url text,
  add column if not exists latitude double precision,
  add column if not exists longitude double precision;
