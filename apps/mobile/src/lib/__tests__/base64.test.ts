import { describe, expect, it } from '@jest/globals';
import { base64ToArrayBuffer } from '../base64';

describe('base64ToArrayBuffer', () => {
  it('decodes to the exact original bytes', () => {
    // JPEG magic bytes FF D8 FF E0 + "JFIF"
    const bytes = new Uint8Array(base64ToArrayBuffer('/9j/4EpGSUY='));
    expect(Array.from(bytes)).toEqual([0xff, 0xd8, 0xff, 0xe0, 0x4a, 0x46, 0x49, 0x46]);
  });

  it('strips a data-URL prefix and whitespace', () => {
    const bytes = new Uint8Array(base64ToArrayBuffer('data:image/jpeg;base64,/9j/\n4A=='));
    expect(Array.from(bytes)).toEqual([0xff, 0xd8, 0xff, 0xe0]);
  });

  it('returns an ArrayBuffer whose length is the decoded size', () => {
    const buf = base64ToArrayBuffer(btoa(String.fromCharCode(...new Uint8Array(5000).fill(7))));
    expect(buf).toBeInstanceOf(ArrayBuffer);
    expect(buf.byteLength).toBe(5000);
  });
});
