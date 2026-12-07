import { describe, expect, it, jest } from '@jest/globals';
import { MAX_DOCUMENT_BYTES, uploadVerificationDocument } from '../uploads';

jest.mock('expo-file-system/legacy', () => ({
  FileSystemUploadType: { BINARY_CONTENT: 1 },
  uploadAsync: jest.fn(async () => ({ status: 200 })),
}));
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
const FileSystem = require('expo-file-system/legacy') as any;
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { supabase } = require('../supabase') as any;

const doc = { uri: 'file:///tmp/cert.pdf', name: 'cert.pdf', mimeType: 'application/pdf', size: 1000 };

describe('uploadVerificationDocument', () => {
  it('presigns then PUTs the file and returns the public URL', async () => {
    const url = await uploadVerificationDocument(doc);

    expect(supabase.functions.invoke).toHaveBeenCalledWith('r2-presign', {
      body: { fileName: 'cert.pdf', contentType: 'application/pdf' },
    });
    expect(FileSystem.uploadAsync).toHaveBeenCalledWith(
      'https://r2.example/put',
      'file:///tmp/cert.pdf',
      expect.objectContaining({ httpMethod: 'PUT', headers: { 'Content-Type': 'application/pdf' } }),
    );
    expect(url).toBe('verification/u1/x.pdf');
  });

  it('rejects a file larger than the cap before calling the network', async () => {
    FileSystem.uploadAsync.mockClear();
    await expect(
      uploadVerificationDocument({ ...doc, size: MAX_DOCUMENT_BYTES + 1 }),
    ).rejects.toThrow('larger than 5 MB');
    expect(FileSystem.uploadAsync).not.toHaveBeenCalled();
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

  it('throws on a non-2xx upload response', async () => {
    FileSystem.uploadAsync.mockResolvedValueOnce({ status: 403 });
    await expect(uploadVerificationDocument(doc)).rejects.toThrow('Upload failed');
  });
});
