import { describe, expect, it } from 'vitest';
import {
  AAD,
  AuthenticationError,
  derivePublicKey,
  generateKeypair,
  openFromSealedBox,
  sealToPublicKey,
  utf8,
  utf8String,
} from '@/services/crypto';

describe('X25519 anonymous sealed boxes', () => {
  it('derives the matching public key from a secret key', async () => {
    const pair = await generateKeypair();
    const derived = await derivePublicKey(pair.secretKey);
    expect(derived).toEqual(pair.publicKey);
  });

  it('seals and opens plaintext to an X25519 public key', async () => {
    const pair = await generateKeypair();
    const message = 'sk_live_request_roundtrip_value';
    const sealed = await sealToPublicKey(pair.publicKey, utf8(message));
    expect(sealed.byteLength).toBeGreaterThan(message.length);

    const opened = await openFromSealedBox(pair.publicKey, pair.secretKey, sealed);
    expect(utf8String(opened)).toBe(message);
  });

  it('throws AuthenticationError for wrong key, tampered bytes, or short input', async () => {
    const owner = await generateKeypair();
    const other = await generateKeypair();
    const sealed = await sealToPublicKey(owner.publicKey, utf8('secret-value'));

    await expect(openFromSealedBox(other.publicKey, other.secretKey, sealed)).rejects.toThrow(
      AuthenticationError,
    );

    const tampered = new Uint8Array(sealed);
    tampered[tampered.length - 1] ^= 0xff;
    await expect(openFromSealedBox(owner.publicKey, owner.secretKey, tampered)).rejects.toThrow(
      AuthenticationError,
    );

    await expect(
      openFromSealedBox(owner.publicKey, owner.secretKey, new Uint8Array(10)),
    ).rejects.toThrow(AuthenticationError);
  });

  it('formats request client AAD distinctly per request id', () => {
    expect(AAD.requestClient('req-1')).toBe('request:client|req-1');
  });
});
