/**
 * Decodes base64 (optionally a data URL) into an ArrayBuffer. Supabase Storage
 * needs an ArrayBuffer in React Native; `atob` is built into Hermes.
 */
export function base64ToArrayBuffer(input: string): ArrayBuffer {
  const base64 = input.replace(/^data:[^;]+;base64,/, '').replace(/\s/g, '');
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}
