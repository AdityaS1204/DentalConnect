-- Profile photos: raise the per-image limit from 5 MB to 6 MB (6 * 1024 * 1024 bytes).
-- Keep in sync with AVATAR_MAX_BYTES in packages/shared/src/data/profile.ts.
update storage.buckets
set file_size_limit = 6291456
where id = 'avatars';

-- Verify (expect 6291456):
--   select id, file_size_limit from storage.buckets where id = 'avatars';
