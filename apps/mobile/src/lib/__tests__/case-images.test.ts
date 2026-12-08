import { beforeEach, describe, expect, it, jest } from '@jest/globals';

const mockInvoke = jest.fn<(name: string, opts: { body: unknown }) => Promise<{ data: unknown; error: unknown }>>();
jest.mock('@/lib/supabase', () => ({ supabase: { functions: { invoke: (...a: unknown[]) => mockInvoke(...(a as [string, { body: unknown }])) } } }));

const mockLaunch = jest.fn<(opts: unknown) => Promise<unknown>>();
jest.mock('expo-image-picker', () => ({
  launchImageLibraryAsync: (o: unknown) => mockLaunch(o),
  UIImagePickerPreferredAssetRepresentationMode: { Compatible: 'compatible' },
}));

// eslint-disable-next-line import/first
import { caseImageMime, fetchCaseAttachments, pickCaseImages, uploadCaseImages } from '../case-images';

const fetchMock = jest.fn<(url: string, init?: RequestInit) => Promise<unknown>>();
globalThis.fetch = fetchMock as unknown as typeof fetch;

beforeEach(() => {
  mockInvoke.mockReset();
  mockLaunch.mockReset();
  fetchMock.mockReset();
});

describe('caseImageMime', () => {
  it('accepts jpeg/png (from MIME or extension) and rejects others', () => {
    expect(caseImageMime({ mimeType: 'image/jpeg', uri: 'x' })).toBe('image/jpeg');
    expect(caseImageMime({ mimeType: 'image/jpg', uri: 'x' })).toBe('image/jpeg');
    expect(caseImageMime({ mimeType: 'image/png', uri: 'x' })).toBe('image/png');
    expect(caseImageMime({ mimeType: null, uri: 'file:///a/IMG.JPG' })).toBe('image/jpeg');
    expect(caseImageMime({ uri: 'file:///a/b.png' })).toBe('image/png');
    expect(caseImageMime({ mimeType: 'image/heic', uri: 'x.heic' })).toBeNull();
    expect(caseImageMime({ mimeType: 'image/webp', uri: 'x.webp' })).toBeNull();
  });
});

describe('pickCaseImages', () => {
  it('limits selection, keeps valid images and explains skipped ones', async () => {
    mockLaunch.mockResolvedValue({
      canceled: false,
      assets: [
        { uri: 'a.jpg', mimeType: 'image/jpeg', fileSize: 1000 },
        { uri: 'b.heic', mimeType: 'image/heic', fileSize: 1000 },
        { uri: 'c.png', mimeType: 'image/png', fileSize: 7 * 1024 * 1024 },
      ],
    });
    const r = await pickCaseImages(3);
    expect(mockLaunch).toHaveBeenCalledWith(expect.objectContaining({ allowsMultipleSelection: true, selectionLimit: 3 }));
    expect(r.images).toEqual([{ uri: 'a.jpg', mimeType: 'image/jpeg', size: 1000 }]);
    expect(r.skipped).toBe('Skipped 1 not JPG/PNG, 1 larger than 6 MB.');
  });

  it('does nothing when full or cancelled', async () => {
    await expect(pickCaseImages(0)).resolves.toEqual({ images: [], skipped: null });
    expect(mockLaunch).not.toHaveBeenCalled();
    mockLaunch.mockResolvedValue({ canceled: true, assets: null });
    await expect(pickCaseImages(5)).resolves.toEqual({ images: [], skipped: null });
  });
});

describe('uploadCaseImages', () => {
  it('presigns as a case image, PUTs the bytes and returns keys in order', async () => {
    let n = 0;
    mockInvoke.mockImplementation(async () => ({ data: { uploadUrl: `https://r2/put${n}`, key: `cases/u/${n++}.jpg` }, error: null }));
    fetchMock.mockImplementation(async (url) =>
      url.startsWith('file:') ? { blob: async () => 'BLOB' } : { ok: true, status: 200 },
    );
    const progress: string[] = [];
    const keys = await uploadCaseImages(
      [
        { uri: 'file:///1.jpg', mimeType: 'image/jpeg' },
        { uri: 'file:///2.png', mimeType: 'image/png' },
      ],
      (d, t) => progress.push(`${d}/${t}`),
    );
    expect(keys).toEqual(['cases/u/0.jpg', 'cases/u/1.jpg']);
    expect(mockInvoke).toHaveBeenCalledWith('r2-presign', { body: { purpose: 'case', contentType: 'image/jpeg' } });
    expect(fetchMock).toHaveBeenCalledWith('https://r2/put1', {
      method: 'PUT',
      headers: { 'Content-Type': 'image/png' },
      body: 'BLOB',
    });
    expect(progress).toEqual(['0/2', '1/2', '2/2']);
  });

  it('fails clearly when R2 rejects the upload', async () => {
    mockInvoke.mockResolvedValue({ data: { uploadUrl: 'https://r2/put', key: 'k' }, error: null });
    fetchMock.mockImplementation(async (url) =>
      url.startsWith('file:') ? { blob: async () => 'B' } : { ok: false, status: 403 },
    );
    await expect(uploadCaseImages([{ uri: 'file:///1.jpg', mimeType: 'image/jpeg' }])).rejects.toThrow(
      'Image upload failed (HTTP 403).',
    );
  });
});

describe('fetchCaseAttachments', () => {
  it('asks the function to sign view links for the request', async () => {
    const attachments = [{ kind: 'xray', key: 'cases/c/a.png', url: 'https://signed' }];
    mockInvoke.mockResolvedValue({ data: { attachments }, error: null });
    await expect(fetchCaseAttachments('req-1')).resolves.toEqual(attachments);
    expect(mockInvoke).toHaveBeenCalledWith('r2-presign', { body: { action: 'view', requestId: 'req-1' } });
  });
});
