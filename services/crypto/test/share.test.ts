import { describe, expect, it } from 'vitest';
import { asLk, deriveShareWrapKey, generateLinkKey } from '../src/index';

// Cryptography spec section 4 step 6, frozen (section 8): computed with node:crypto hkdfSync,
// an implementation independent of ours, for LK = bytes 0..31 and a passphrase key of 32 x 0x07.
// A changed info string, or LK and the passphrase key mixed the other way round, breaks every
// stored share; these vectors are what notices.
const FIXED_LK = asLk(Uint8Array.from({ length: 32 }, (_, i) => i));
const FIXED_PK = new Uint8Array(32).fill(7);
const WK_V1 = 'a9f60bda1f17d3b846882001363070affdc413216f20fcab87cfe7e6d47cdc92';
const WK_V2 = '0d7c8ad5071c2ca3c91b5da46891f34ecaaad5f233ced135ac2086fa28b52020';

const hex = (bytes: Uint8Array) => Buffer.from(bytes).toString('hex');

describe('deriveShareWrapKey', () => {
  it('matches the frozen vectors for the link-only and passphrase wraps', async () => {
    expect(hex(await deriveShareWrapKey(FIXED_LK))).toBe(WK_V1);
    expect(hex(await deriveShareWrapKey(FIXED_LK, FIXED_PK))).toBe(WK_V2);
  });

  it('derives one 32-byte key per Link Key, the same every time', async () => {
    const lk = await generateLinkKey();
    const a = await deriveShareWrapKey(lk);
    const b = await deriveShareWrapKey(asLk(Uint8Array.from(lk)));
    expect(a.byteLength).toBe(32);
    expect(hex(a)).toBe(hex(b));
    expect(hex(a)).not.toBe(hex(lk));
  });

  it('needs both the Link Key and the passphrase key when a passphrase is set', async () => {
    const lk = await generateLinkKey();
    const other = await generateLinkKey();
    const pk = new Uint8Array(32).fill(7);
    const mixed = await deriveShareWrapKey(lk, pk);
    expect(hex(mixed)).not.toBe(hex(await deriveShareWrapKey(lk)));
    expect(hex(mixed)).not.toBe(hex(await deriveShareWrapKey(other, pk)));
    expect(hex(mixed)).not.toBe(hex(await deriveShareWrapKey(lk, new Uint8Array(32).fill(8))));
  });

  it('leaves the caller keys intact', async () => {
    const lk = await generateLinkKey();
    const before = hex(lk);
    const pk = new Uint8Array(32).fill(3);
    await deriveShareWrapKey(lk, pk);
    expect(hex(lk)).toBe(before);
    expect(hex(pk)).toBe(hex(new Uint8Array(32).fill(3)));
  });
});
