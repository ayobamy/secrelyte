import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { generateShareToken, hashShareToken, timingSafeEqual } from '../src/index';

describe('share tokens', () => {
  it('are 32 random bytes, different every time', async () => {
    const a = await generateShareToken();
    const b = await generateShareToken();
    expect(a.byteLength).toBe(32);
    expect(Buffer.from(a).equals(Buffer.from(b))).toBe(false);
  });

  it('hash to SHA-256, the only form the server stores', async () => {
    const token = await generateShareToken();
    const expected = createHash('sha256').update(token).digest();
    expect(Buffer.from(await hashShareToken(token)).equals(expected)).toBe(true);
  });

  it('compare by length and every byte', () => {
    const a = Uint8Array.from([1, 2, 3]);
    expect(timingSafeEqual(a, Uint8Array.from([1, 2, 3]))).toBe(true);
    expect(timingSafeEqual(a, Uint8Array.from([1, 2, 4]))).toBe(false);
    expect(timingSafeEqual(a, Uint8Array.from([1, 2]))).toBe(false);
  });
});
