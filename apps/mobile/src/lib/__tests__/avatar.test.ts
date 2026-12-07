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
const bytes = new ArrayBuffer(8);

beforeEach(() => {
  launch.mockReset();
  upload.mockClear();
  (globalThis as { fetch: unknown }).fetch = jest.fn(async () => ({ arrayBuffer: async () => bytes }));
});

describe('pickAndUploadAvatar', () => {
  it('opens a square-cropping image picker and uploads the chosen photo', async () => {
    launch.mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'file:///photo.png', mimeType: 'image/png' }],
    });

    await expect(pickAndUploadAvatar(client)).resolves.toBe('https://cdn.test/avatars/u/avatar?v=1');
    expect(launch).toHaveBeenCalledWith(
      expect.objectContaining({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1] }),
    );
    expect(globalThis.fetch).toHaveBeenCalledWith('file:///photo.png');
    expect(upload).toHaveBeenCalledWith(client, { body: bytes, contentType: 'image/png' });
  });

  it('defaults to image/jpeg when the picker gives no mime type', async () => {
    launch.mockResolvedValue({ canceled: false, assets: [{ uri: 'file:///p', mimeType: undefined }] });
    await pickAndUploadAvatar(client);
    expect(upload).toHaveBeenCalledWith(client, { body: bytes, contentType: 'image/jpeg' });
  });

  it('returns null and uploads nothing when the user cancels', async () => {
    launch.mockResolvedValue({ canceled: true, assets: null });
    await expect(pickAndUploadAvatar(client)).resolves.toBeNull();
    expect(upload).not.toHaveBeenCalled();
  });
});
