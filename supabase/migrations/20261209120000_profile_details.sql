-- Profile tab ("Profile & Verification" Stitch screen): profile photo + optional
-- details users can fill in after onboarding (progressive profiling).

-- 1) New optional columns -----------------------------------------------------
alter table public.profiles            add column if not exists avatar_url text;
alter table public.consultant_profiles add column if not exists bio        text;
alter table public.consultant_profiles add column if not exists services   text[] not null default '{}';
alter table public.clinic_profiles     add column if not exists about      text;

-- Column-level grants follow the table grants from 20261208130000, but be explicit.
grant select, insert, update on table public.profiles            to authenticated;
grant select, insert, update on table public.clinic_profiles     to authenticated;
grant select, insert, update on table public.consultant_profiles to authenticated;

-- 2) Avatars bucket -----------------------------------------------------------
-- Public-read: profile photos are shown to other users (search results, request
-- cards). KYC documents stay in the private R2 bucket — never put them here.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Users may only write inside their own folder: avatars/<auth.uid()>/...
drop policy if exists "avatars_insert_own" on storage.objects;
create policy "avatars_insert_own" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "avatars_update_own" on storage.objects;
create policy "avatars_update_own" on storage.objects
  for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "avatars_delete_own" on storage.objects;
create policy "avatars_delete_own" on storage.objects
  for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

-- (upsert needs SELECT on the existing object to overwrite it)
drop policy if exists "avatars_select_own" on storage.objects;
create policy "avatars_select_own" on storage.objects
  for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

notify pgrst, 'reload schema';
