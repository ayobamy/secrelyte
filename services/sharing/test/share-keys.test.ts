import { describe, expect, it, vi } from 'vitest';
import {
  AAD,
  asLk,
  deriveShareWrapKey,
  fromB64url,
  generateVaultKey,
  open,
} from '@/services/crypto';
import { bytesToEnvelope } from '@/services/vault';
import { buildShare } from '../src/index';

/**
 * The SDEK, the Link Key and the token a share uses must be exactly what the random generators
 * returned, not anything derived from what the server sees (the share id) or from each other
 * (an SDEK equal to the Link Key would let the URL alone open a passphrase share). The
 * generators are wrapped to keep a copy of each value, since buildShare wipes the originals.
 * Contributed by the round-4 critic as a probe; kept because it kills mutants nothing else does.
 */
const seen = vi.hoisted(() => ({}) as { sdek?: Uint8Array; lk?: Uint8Array; token?: Uint8Array });

vi.mock('@/services/crypto', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/services/crypto')>();
  return {
    ...real,
    generateSdek: async () => {
      const key = await real.generateSdek();
      seen.sdek = Uint8Array.from(key);
      return key;
    },
    generateLinkKey: async () => {
      const key = await real.generateLinkKey();
      seen.lk = Uint8Array.from(key);
      return key;
    },
  };
});

vi.mock('../src/token', async (importOriginal) => {
  const real = await importOriginal<typeof import('../src/token')>();
  return {
    ...real,
    generateShareToken: async () => {
      const token = await real.generateShareToken();
      seen.token = Uint8Array.from(token);
      return token;
    },
  };
});

const hex = (bytes?: Uint8Array) => (bytes ? Buffer.from(bytes).toString('hex') : 'none');

describe('share keys', () => {
  it('are the generated SDEK, Link Key and token, as they came out of the generators', async () => {
    const built = await buildShare({
      items: [{ keyName: 'K', value: 'v_provenance' }],
      secretIds: ['5f2b8c1e-3a4d-4e6f-9a0b-1c2d3e4f5a6b'],
      recipientEmail: 'dana@agency.example',
      ownerVaultKey: await generateVaultKey(),
      expiresInHours: 24,
      maxViews: 3,
    });
    const match = /\/s\/([A-Za-z0-9_-]+)#k=([A-Za-z0-9_-]+)$/.exec(built.url('https://x'));
    if (!match) throw new Error('not a share URL');
    const lk = asLk(await fromB64url(match[2]!));
    const wrapAad = AAD.shareWrap(built.request.shareId);
    const sdek = await open(
      await deriveShareWrapKey(lk),
      await bytesToEnvelope(await fromB64url(built.request.wrappedSdek), wrapAad),
      wrapAad,
    );
    expect(hex(lk)).toBe(hex(seen.lk));
    expect(hex(sdek)).toBe(hex(seen.sdek));
    expect(hex(await fromB64url(match[1]!))).toBe(hex(seen.token));
    expect(hex(sdek)).not.toBe(hex(lk));
  });
});
