import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { recipientBlindIndex } from '../src/index';

const pepper = new Uint8Array(32).fill(11);
const OWNER = '0b6f5c2a-9d1e-4f3a-8b7c-6d5e4f3a2b1c';
const OTHER = '7a6b5c4d-3e2f-4a1b-9c8d-7e6f5a4b3c2d';
const hex = (bytes: Uint8Array) => Buffer.from(bytes).toString('hex');

describe('recipientBlindIndex', () => {
  it('is HMAC-SHA256 of owner id, a zero byte and the normalized address', async () => {
    const expected = createHmac('sha256', pepper)
      .update(`${OWNER}\u0000dana@agency.example`)
      .digest('hex');
    expect(hex(await recipientBlindIndex(pepper, OWNER, '  Dana@Agency.Example '))).toBe(expected);
  });

  it('matches equal addresses for one owner, and only those', async () => {
    const dana = await recipientBlindIndex(pepper, OWNER, 'dana@agency.example');
    expect(dana.byteLength).toBe(32);
    expect(hex(await recipientBlindIndex(pepper, OWNER, 'DANA@agency.example'))).toBe(hex(dana));
    expect(hex(await recipientBlindIndex(pepper, OWNER.toUpperCase(), 'dana@agency.example'))).toBe(
      hex(dana),
    );
    expect(hex(await recipientBlindIndex(pepper, OWNER, 'dan@agency.example'))).not.toBe(hex(dana));
  });

  // Unbound, the same address would carry the same 32 bytes in every customer's shares.
  it('gives two owners unrelated values for the same address', async () => {
    expect(hex(await recipientBlindIndex(pepper, OTHER, 'dana@agency.example'))).not.toBe(
      hex(await recipientBlindIndex(pepper, OWNER, 'dana@agency.example')),
    );
  });

  it('depends on the pepper, so a database alone cannot test guessed addresses', async () => {
    const other = new Uint8Array(32).fill(12);
    expect(hex(await recipientBlindIndex(other, OWNER, 'dana@agency.example'))).not.toBe(
      hex(await recipientBlindIndex(pepper, OWNER, 'dana@agency.example')),
    );
  });

  it('refuses a pepper that is not 32 bytes', async () => {
    await expect(
      recipientBlindIndex(new Uint8Array(16), OWNER, 'dana@agency.example'),
    ).rejects.toThrow();
  });
});
