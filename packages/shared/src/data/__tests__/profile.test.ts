import {
  AVATARS_BUCKET,
  AVATAR_MAX_BYTES,
  getMyClinicProfile,
  getMyConsultantProfile,
  updateMyClinicProfile,
  updateMyConsultantProfile,
  updateMyProfile,
  uploadMyAvatar,
} from '../profile';
import type { DentalConnectClient } from '../../client';

interface Opts {
  user?: { id: string } | null;
  row?: Record<string, unknown> | null;
  rows?: number;
  error?: { message: string } | null;
  uploadError?: { message: string } | null;
}

function makeClient(opts: Opts = {}) {
  const user = opts.user === undefined ? { id: 'user-1' } : opts.user;
  const calls = {
    selects: [] as { table: string; eq: [string, unknown] }[],
    updates: [] as { table: string; patch: Record<string, unknown>; eq: [string, unknown] }[],
    uploads: [] as { bucket: string; path: string; body: unknown; options: Record<string, unknown> }[],
  };
  const client = {
    auth: { getUser: jest.fn(async () => ({ data: { user }, error: null })) },
    from: jest.fn((table: string) => ({
      select: jest.fn(() => ({
        eq: jest.fn((col: string, val: unknown) => ({
          maybeSingle: jest.fn(async () => {
            calls.selects.push({ table, eq: [col, val] });
            return { data: opts.error ? null : (opts.row ?? null), error: opts.error ?? null };
          }),
        })),
      })),
      update: jest.fn((patch: Record<string, unknown>) => ({
        eq: jest.fn((col: string, val: unknown) => ({
          select: jest.fn(async () => {
            calls.updates.push({ table, patch, eq: [col, val] });
            const n = opts.rows ?? 1;
            return {
              data: opts.error ? null : Array.from({ length: n }, () => ({})),
              error: opts.error ?? null,
            };
          }),
        })),
      })),
    })),
    storage: {
      from: jest.fn((bucket: string) => ({
        upload: jest.fn(async (path: string, body: unknown, options: Record<string, unknown>) => {
          calls.uploads.push({ bucket, path, body, options });
          return { data: opts.uploadError ? null : { path }, error: opts.uploadError ?? null };
        }),
        getPublicUrl: jest.fn((path: string) => ({
          data: { publicUrl: `https://cdn.test/${bucket}/${path}` },
        })),
      })),
    },
  } as unknown as DentalConnectClient;
  return { client, calls };
}

describe('getMy*Profile', () => {
  it('reads the consultant row for the signed-in user', async () => {
    const { client, calls } = makeClient({ row: { profile_id: 'user-1', bio: 'Hi' } });
    await expect(getMyConsultantProfile(client)).resolves.toEqual({ profile_id: 'user-1', bio: 'Hi' });
    expect(calls.selects).toEqual([{ table: 'consultant_profiles', eq: ['profile_id', 'user-1'] }]);
  });

  it('reads the clinic row; null when signed out', async () => {
    const { client } = makeClient({ user: null });
    await expect(getMyClinicProfile(client)).resolves.toBeNull();
  });
});

describe('update helpers', () => {
  it('updates only the caller’s consultant row', async () => {
    const { client, calls } = makeClient();
    await updateMyConsultantProfile(client, { bio: 'About me' });
    expect(calls.updates).toEqual([
      { table: 'consultant_profiles', patch: { bio: 'About me' }, eq: ['profile_id', 'user-1'] },
    ]);
  });

  it('updates the clinic row', async () => {
    const { client, calls } = makeClient();
    await updateMyClinicProfile(client, { about: 'We are...' });
    expect(calls.updates[0]).toMatchObject({ table: 'clinic_profiles', eq: ['profile_id', 'user-1'] });
  });

  it('updates profiles by id', async () => {
    const { client, calls } = makeClient();
    await updateMyProfile(client, { full_name: 'Dr. A' });
    expect(calls.updates[0]).toEqual({ table: 'profiles', patch: { full_name: 'Dr. A' }, eq: ['id', 'user-1'] });
  });

  it('throws when no row was updated', async () => {
    const { client } = makeClient({ rows: 0 });
    await expect(updateMyConsultantProfile(client, { bio: 'x' })).rejects.toThrow('not saved');
  });

  it('throws when signed out', async () => {
    const { client } = makeClient({ user: null });
    await expect(updateMyProfile(client, { full_name: 'x' })).rejects.toThrow('Not signed in');
  });

  it('surfaces a database error', async () => {
    const { client } = makeClient({ error: { message: 'permission denied' } });
    await expect(updateMyClinicProfile(client, { about: 'x' })).rejects.toMatchObject({
      message: 'permission denied',
    });
  });
});

describe('uploadMyAvatar', () => {
  it('uploads into the user folder, then saves a cache-busted public URL on the profile', async () => {
    const { client, calls } = makeClient();
    const body = new ArrayBuffer(4096);
    const url = await uploadMyAvatar(client, { body, contentType: 'image/jpeg' }, () => 1700);

    expect(calls.uploads).toEqual([
      {
        bucket: AVATARS_BUCKET,
        path: 'user-1/avatar',
        body,
        options: { contentType: 'image/jpeg', upsert: true },
      },
    ]);
    expect(url).toBe('https://cdn.test/avatars/user-1/avatar?v=1700');
    expect(calls.updates).toEqual([
      { table: 'profiles', patch: { avatar_url: url }, eq: ['id', 'user-1'] },
    ]);
  });

  it('rejects an empty / truncated image before uploading (regression: 14-byte avatar)', async () => {
    const { client, calls } = makeClient();
    await expect(
      uploadMyAvatar(client, { body: new ArrayBuffer(14), contentType: 'image/jpeg' }),
    ).rejects.toThrow('could not be read');
    expect(calls.uploads).toHaveLength(0);
    expect(calls.updates).toHaveLength(0);
  });

  it('accepts a photo of exactly 6 MB', async () => {
    const { client, calls } = makeClient();
    await uploadMyAvatar(client, { body: new ArrayBuffer(AVATAR_MAX_BYTES), contentType: 'image/jpeg' });
    expect(AVATAR_MAX_BYTES).toBe(6 * 1024 * 1024);
    expect(calls.uploads).toHaveLength(1);
  });

  it('rejects a photo over 6 MB before uploading', async () => {
    const { client, calls } = makeClient();
    await expect(
      uploadMyAvatar(client, { body: new ArrayBuffer(AVATAR_MAX_BYTES + 1), contentType: 'image/jpeg' }),
    ).rejects.toThrow('6 MB');
    expect(calls.uploads).toHaveLength(0);
  });

  it('rejects unsupported image types before uploading', async () => {
    const { client, calls } = makeClient();
    await expect(
      uploadMyAvatar(client, { body: new ArrayBuffer(4096), contentType: 'image/gif' }),
    ).rejects.toThrow('JPG, PNG or WebP');
    expect(calls.uploads).toHaveLength(0);
  });

  it('surfaces a storage error and does not touch the profile', async () => {
    const { client, calls } = makeClient({ uploadError: { message: 'Bucket not found' } });
    await expect(
      uploadMyAvatar(client, { body: new ArrayBuffer(4096), contentType: 'image/png' }),
    ).rejects.toMatchObject({ message: 'Bucket not found' });
    expect(calls.updates).toHaveLength(0);
  });
});
