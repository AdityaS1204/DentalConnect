-- Extended specialist onboarding fields (Stitch "Specialist Onboarding" design).
-- dci_doc_key / mds_doc_key hold R2 object keys for verification documents
-- uploaded post-sign-up (bucket stays private).
alter table public.consultant_profiles
  add column if not exists specialty text,
  add column if not exists qualifications text,
  add column if not exists experience_years integer,
  add column if not exists consultation_modes text[] not null default '{}',
  add column if not exists travel_radius_km integer,
  add column if not exists dci_registration_no text,
  add column if not exists dci_doc_key text,
  add column if not exists mds_doc_key text;
