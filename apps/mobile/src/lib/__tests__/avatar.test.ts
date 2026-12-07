import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import * as ImagePicker from 'expo-image-picker';
import { uploadMyAvatar } from '@dc/shared';
import { pickAndUploadAvatar } from '../avatar';

jest.mock('expo-image-picker', () => ({
  launchImageLibraryAsync: jest.fn(),
}));
jest.mock('@dc/shared', () => ({
  uploadMyAvatar: jest.fn(async () => 'https://cdn.test/avatars/u/avatar?v=1'),
}));

const launch = ImagePicker.launchImageLibraryAsync as unknown as jest.Mock<(...a: unknown[]) => Promise<unknown>>;
const upload = uploadMyAvatar as unknown as jest.Mock<(...a: unknown[]) => Promise<string>>;
const client = {} as never;

// 2 KB of image-ish bytes, as the picker would return them (base64).
const imageBytes = new Uint8Array(2048).map((_, i) => (i * 37) % 256);
const imageBase64 = btoa(String.fromCharCode(...imageBytes));

beforeEach(() => {
  launch.mockReset();
  upload.mockClear();
});

describe('pickAndUploadAvatar', () => {
  it('asks the picker for base64 (square crop) and uploads the decoded bytes', async () => {
    launch.mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'file:///photo.png', mimeType: 'image/png', base64: imageBase64 }],
    });

    await expect(pickAndUploadAvatar(client)).resolves.toBe('https://cdn.test/avatars/u/avatar?v=1');
    expect(launch).toHaveBeenCalledWith(
      expect.objectContaining({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], base64: true }),
    );

    // Regression: the stored object was 14 bytes. The uploaded body must be the full image.
    const [, file] = upload.mock.calls[0] as [unknown, { body: ArrayBuffer; contentType: string }];
    expect(file.contentType).toBe('image/png');
    expect(file.body.byteLength).toBe(2048);
    expect(Array.from(new Uint8Array(file.body))).toEqual(Array.from(imageBytes));
  });

  it('defaults to image/jpeg when the picker gives no mime type', async () => {
    launch.mockResolvedValue({ canceled: false, assets: [{ uri: 'file:///p', base64: imageBase64 }] });
    await pickAndUploadAvatar(client);
    expect(upload).toHaveBeenCalledWith(client, expect.objectContaining({ contentType: 'image/jpeg' }));
  });

  it('fails clearly (no upload) when the picker returns no image data', async () => {
    launch.mockResolvedValue({ canceled: false, assets: [{ uri: 'file:///p', base64: null }] });
    await expect(pickAndUploadAvatar(client)).rejects.toThrow('Could not read the selected photo');
    expect(upload).not.toHaveBeenCalled();
  });

  it('returns null and uploads nothing when the user cancels', async () => {
    launch.mockResolvedValue({ canceled: true, assets: null });
    await expect(pickAndUploadAvatar(client)).resolves.toBeNull();
    expect(upload).not.toHaveBeenCalled();
  });
});
