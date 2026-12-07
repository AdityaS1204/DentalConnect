import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { MAX_DOCUMENT_BYTES, uploadVerificationDocument } from '../uploads';

jest.mock('../supabase', () => ({
  supabase: {
    functions: {
      invoke: jest.fn(async () => ({
        data: { uploadUrl: 'https://r2.example/put', key: 'verification/u1/x.pdf' },
        error: null,
      })),
    },
  },
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { supabase } = require('../supabase') as any;

const doc = { uri: 'file:///tmp/cert.pdf', name: 'cert.pdf', mimeType: 'application/pdf', size: 1000 };
const fileBlob = { size: 1000, type: 'application/pdf' };

let fetchMock: jest.Mock<(...args: any[]) => Promise<any>>;
const originalFetch = globalThis.fetch;

beforeEach(() => {
  // 1st call reads the local file as a blob; 2nd call PUTs it to R2.
  fetchMock = jest.fn(async (input: unknown) =>
    input === doc.uri ? { ok: true, status: 200, blob: async () => fileBlob } : { ok: true, status: 200 },
  );
  globalThis.fetch = fetchMock as unknown as typeof fetch;
});
afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe('uploadVerificationDocument', () => {
  it('presigns, reads the local file as a blob, PUTs it to R2 and returns the object key', async () => {
    const key = await uploadVerificationDocument(doc);

    expect(supabase.functions.invoke).toHaveBeenCalledWith('r2-presign', {
      body: { fileName: 'cert.pdf', contentType: 'application/pdf' },
    });
    // Read via RN fetch (not expo-file-system): works for Expo Go's shared
    // DocumentPicker cache, which the legacy FileSystem refuses to read.
    expect(fetchMock).toHaveBeenNthCalledWith(1, 'file:///tmp/cert.pdf');
    expect(fetchMock).toHaveBeenNthCalledWith(2, 'https://r2.example/put', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/pdf' },
      body: fileBlob,
    });
    expect(key).toBe('verification/u1/x.pdf');
  });

  it('rejects a file larger than the cap before calling the network', async () => {
    await expect(
      uploadVerificationDocument({ ...doc, size: MAX_DOCUMENT_BYTES + 1 }),
    ).rejects.toThrow('larger than 5 MB');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('surfaces the edge function status + error body instead of the generic message', async () => {
    // supabase-js FunctionsHttpError: generic message, real Response on .context.
    const httpError = Object.assign(new Error('Edge Function returned a non-2xx status code'), {
      context: new Response(JSON.stringify({ error: 'Unsupported file type (pdf, jpg or png only)' }), {
        status: 400,
      }),
    });
    supabase.functions.invoke.mockResolvedValueOnce({ data: null, error: httpError });

    await expect(uploadVerificationDocument(doc)).rejects.toThrow(
      'Could not get an upload URL (HTTP 400): Unsupported file type (pdf, jpg or png only)',
    );
  });

  it('throws a clear error when the picked file cannot be read', async () => {
    fetchMock.mockRejectedValueOnce(new Error('File not found'));
    await expect(uploadVerificationDocument(doc)).rejects.toThrow(
      'Could not read the selected file: File not found',
    );
  });

  it('throws on a non-2xx upload response from R2', async () => {
    fetchMock.mockImplementation(async (input: unknown) =>
      input === doc.uri ? { ok: true, status: 200, blob: async () => fileBlob } : { ok: false, status: 403 },
    );
    await expect(uploadVerificationDocument(doc)).rejects.toThrow('Upload failed (HTTP 403)');
  });
});
