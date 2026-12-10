import { hkdfSync } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  AAD,
  AuthenticationError,
  asLk,
  deriveShareWrapKey,
  fromB64url,
  generateLinkKey,
  getSodium,
  generateVaultKey,
  open,
  openString,
  utf8String,
} from '@/services/crypto';
import { bytesToEnvelope } from '@/services/vault';
import {
  InvalidShareError,
  SHARE_MAX_PAYLOAD_BYTES,
  ShareTooLargeError,
  SharePassphraseRequiredError,
  buildShare,
  hashShareToken,
  openShare,
  type BuildShareOptions,
  type BuiltShare,
} from '../src/index';

const SECRET_ID = '5f2b8c1e-3a4d-4e6f-9a0b-1c2d3e4f5a6b';
const SECOND_SECRET_ID = '6a3c9d2f-4b5e-4f70-8b1c-2d3e4f5a6b7c';
const items = [
  { keyName: 'STRIPE_SECRET_KEY', value: 'sk_live_share_test_value_0001' },
  { keyName: 'DATABASE_URL', value: 'postgres://user:pw@db.example:5432/app' },
];

async function build(overrides: Partial<BuildShareOptions> = {}): Promise<BuiltShare> {
  return buildShare({
    items,
    secretIds: [SECRET_ID, SECOND_SECRET_ID],
    recipientEmail: 'Dana@Agency.Example',
    ownerVaultKey: await generateVaultKey(),
    expiresInHours: 24,
    maxViews: 3,
    ...overrides,
  });
}

/** What a recipient's browser holds: the token from the path and the Link Key from #k=. */
async function fromUrl(url: string) {
  const match = /\/s\/([A-Za-z0-9_-]+)#k=([A-Za-z0-9_-]+)$/.exec(url);
  if (!match) throw new Error(`not a share URL: ${url}`);
  return { tokenPath: match[1]!, lkPath: match[2]!, linkKey: asLk(await fromB64url(match[2]!)) };
}

async function openWith(built: BuiltShare, linkKey: Uint8Array, passphrase?: string) {
  const { request } = built;
  return openShare({
    shareId: request.shareId,
    linkKey: asLk(linkKey),
    passphrase,
    payload: request.payload,
    wrappedSdek: await fromB64url(request.wrappedSdek),
    passphraseSalt: request.passphraseSalt ? await fromB64url(request.passphraseSalt) : null,
  });
}

describe('buildShare and openShare', () => {
  it('round-trips the exact items for whoever holds the URL', async () => {
    const built = await build();
    const { linkKey } = await fromUrl(built.url('https://secrelyte.space'));
    expect(await openWith(built, linkKey)).toEqual(items);
  });

  // The server must be structurally unable to read a share (cryptography spec section 4).
  it('sends no Link Key, token, plaintext value or key name in the request', async () => {
    const built = await build();
    const { tokenPath, lkPath } = await fromUrl(built.url('https://secrelyte.space'));
    const body = JSON.stringify(built.request);
    for (const leaked of [tokenPath, lkPath, ...items.flatMap((i) => [i.keyName, i.value])]) {
      expect(body).not.toContain(leaked);
    }
    const token = await fromB64url(tokenPath);
    expect(built.request.tokenHash).toBe(
      Buffer.from(await hashShareToken(token)).toString('base64url'),
    );
  });

  it('puts the Link Key only in the fragment and the token only in the path', async () => {
    const built = await build();
    const url = new URL(built.url('https://secrelyte.space/'));
    expect(url.pathname).toMatch(/^\/s\/[A-Za-z0-9_-]{43}$/);
    expect(url.hash).toMatch(/^#k=[A-Za-z0-9_-]{43}$/);
    expect(url.search).toBe('');
  });

  it('uses a fresh Link Key and token for every share of the same items', async () => {
    const a = await build();
    const b = await build();
    expect(a.request.shareId).not.toBe(b.request.shareId);
    expect(a.request.payload.ct).not.toBe(b.request.payload.ct);
    expect(a.request.wrappedSdek).not.toBe(b.request.wrappedSdek);
    expect(a.request.tokenHash).not.toBe(b.request.tokenHash);
    const { linkKey } = await fromUrl(b.url('https://secrelyte.space'));
    await expect(openWith(a, linkKey)).rejects.toBeInstanceOf(AuthenticationError);
  });

  // Cryptography spec section 4, step 1. Differing ciphertexts prove nothing (the nonce is random)
  // and a foreign Link Key fails at the wrap either way, so this unwraps each share's own SDEK.
  // A reused SDEK would let one recipient read every other share from a copy of the database.
  it('seals every share under its own SDEK', async () => {
    const sdekOf = async (built: BuiltShare) => {
      const { linkKey } = await fromUrl(built.url('https://secrelyte.space'));
      const wrapAad = AAD.shareWrap(built.request.shareId);
      return open(
        await deriveShareWrapKey(linkKey),
        await bytesToEnvelope(await fromB64url(built.request.wrappedSdek), wrapAad),
        wrapAad,
      );
    };
    const a = await build();
    const b = await build();
    const sdekA = await sdekOf(a);
    const sdekB = await sdekOf(b);
    expect(Buffer.from(sdekA).equals(Buffer.from(sdekB))).toBe(false);
    // And B's SDEK cannot open A's payload, even relabelled to B's share id.
    await expect(
      open(
        sdekB,
        { ...a.request.payload, aad: AAD.share(b.request.shareId) },
        AAD.share(b.request.shareId),
      ),
    ).rejects.toBeInstanceOf(AuthenticationError);
  });

  it('binds the wrapped SDEK to its share id', async () => {
    const built = await build();
    const { linkKey } = await fromUrl(built.url('https://secrelyte.space'));
    const moved = { ...built, request: { ...built.request, shareId: crypto.randomUUID() } };
    await expect(openWith(moved, linkKey)).rejects.toBeInstanceOf(AuthenticationError);
  });

  // The wrap opens, so this reaches the payload's own AAD check.
  it('binds the payload to its share id', async () => {
    const built = await build();
    expect(built.request.payload.aad).toBe(AAD.share(built.request.shareId));
    const { linkKey } = await fromUrl(built.url('https://secrelyte.space'));
    const relabelled = {
      ...built,
      request: {
        ...built.request,
        payload: { ...built.request.payload, aad: `share:v1|${crypto.randomUUID()}` },
      },
    };
    await expect(openWith(relabelled, linkKey)).rejects.toThrow('aad mismatch');
  });

  // Cryptography spec section 4, written out with the literal strings: a recipient that follows
  // the spec, not this code, must be able to open the share.
  it('follows the protocol strings, so a spec-following recipient can open it', async () => {
    const built = await build();
    const { request } = built;
    const { linkKey } = await fromUrl(built.url('https://secrelyte.space'));
    const wrapAad = `share:wrap|${request.shareId}`;
    const wrapKey = await deriveShareWrapKey(linkKey);
    const sdek = await open(
      wrapKey,
      await bytesToEnvelope(await fromB64url(request.wrappedSdek), wrapAad),
      wrapAad,
    );
    expect(sdek.byteLength).toBe(32);
    const plaintext = await open(sdek, request.payload, `share:v1|${request.shareId}`);
    expect(JSON.parse(utf8String(plaintext))).toEqual(items);
  });

  it('fails closed on a tampered wrapped SDEK', async () => {
    const built = await build();
    const { linkKey } = await fromUrl(built.url('https://secrelyte.space'));
    const wrapped = await fromB64url(built.request.wrappedSdek);
    wrapped[wrapped.length - 1] = wrapped[wrapped.length - 1]! ^ 1;
    const tampered = {
      ...built,
      request: { ...built.request, wrappedSdek: Buffer.from(wrapped).toString('base64url') },
    };
    await expect(openWith(tampered, linkKey)).rejects.toBeInstanceOf(AuthenticationError);
  });

  it('fails closed on a wrong Link Key or a tampered payload', async () => {
    const built = await build();
    await expect(openWith(built, await generateLinkKey())).rejects.toBeInstanceOf(
      AuthenticationError,
    );
    const { linkKey } = await fromUrl(built.url('https://secrelyte.space'));
    const ct = await fromB64url(built.request.payload.ct);
    ct[0] = ct[0]! ^ 1;
    const tampered = {
      ...built,
      request: {
        ...built.request,
        payload: { ...built.request.payload, ct: Buffer.from(ct).toString('base64url') },
      },
    };
    await expect(openWith(tampered, linkKey)).rejects.toBeInstanceOf(AuthenticationError);
  });

  it('needs the passphrase as well as the Link Key when one is set', async () => {
    const built = await build({ passphrase: 'orchard-lantern-41' });
    expect(built.request.passphraseSalt).not.toBeNull();
    const { linkKey } = await fromUrl(built.url('https://secrelyte.space'));
    await expect(openWith(built, linkKey)).rejects.toBeInstanceOf(SharePassphraseRequiredError);
    await expect(openWith(built, linkKey, 'orchard-lantern-42')).rejects.toBeInstanceOf(
      AuthenticationError,
    );
    expect(await openWith(built, linkKey, 'orchard-lantern-41')).toEqual(items);
  }, 30_000);

  it('seals the recipient address so only the owner can read it back', async () => {
    const ownerVaultKey = await generateVaultKey();
    const built = await build({ ownerVaultKey });
    const aad = AAD.shareRecipient(built.request.shareId);
    const sealed = await bytesToEnvelope(await fromB64url(built.request.recipientCiphertext), aad);
    expect(await openString(ownerVaultKey, sealed, aad)).toBe('dana@agency.example');
    await expect(openString(await generateVaultKey(), sealed, aad)).rejects.toBeInstanceOf(
      AuthenticationError,
    );
    expect(built.request.recipientEmail).toBe('dana@agency.example');
  });

  // Test matrix row 14, browser side: the cap is on the plaintext.
  it('accepts a payload at the 64 KiB cap and refuses one byte more', async () => {
    const overhead = JSON.stringify([{ keyName: 'K', value: '' }]).length;
    const atCap = [{ keyName: 'K', value: 'x'.repeat(SHARE_MAX_PAYLOAD_BYTES - overhead) }];
    await expect(build({ items: atCap, secretIds: [SECRET_ID] })).resolves.toBeDefined();
    const overCap = [{ keyName: 'K', value: 'x'.repeat(SHARE_MAX_PAYLOAD_BYTES - overhead + 1) }];
    await expect(build({ items: overCap, secretIds: [SECRET_ID] })).rejects.toBeInstanceOf(
      ShareTooLargeError,
    );
  });

  // Criterion 2 names the SDEK and the wrap key too: recover both as a recipient would, then
  // look for them in every encoding in the request.
  it('sends neither the SDEK nor the wrap key, in any encoding', async () => {
    const built = await build();
    const { linkKey } = await fromUrl(built.url('https://secrelyte.space'));
    const wrapKey = await deriveShareWrapKey(linkKey);
    const wrapAad = AAD.shareWrap(built.request.shareId);
    const sdek = await open(
      wrapKey,
      await bytesToEnvelope(await fromB64url(built.request.wrappedSdek), wrapAad),
      wrapAad,
    );
    const body = JSON.stringify(built.request);
    for (const key of [sdek, wrapKey]) {
      for (const encoding of ['base64url', 'base64', 'hex'] as const) {
        expect(body).not.toContain(Buffer.from(key).toString(encoding).replace(/=+$/, ''));
      }
    }
  });

  // "Both LK and the passphrase are required" (cryptography spec section 4): the URL alone
  // must not open the payload, whichever key it is tried as.
  it('cannot be opened with the URL alone when a passphrase is set', async () => {
    const built = await build({ passphrase: 'orchard-lantern-41' });
    const { linkKey } = await fromUrl(built.url('https://secrelyte.space'));
    const aad = AAD.share(built.request.shareId);
    await expect(open(linkKey, built.request.payload, aad)).rejects.toBeInstanceOf(
      AuthenticationError,
    );
    await expect(
      open(await deriveShareWrapKey(linkKey), built.request.payload, aad),
    ).rejects.toBeInstanceOf(AuthenticationError);
  }, 30_000);

  // Step 6 with a passphrase, written out from the spec rather than through our derivation
  // code: pk = Argon2id(pass, pSalt, m=65536 KiB, t=3, p=1, 32 bytes), called on libsodium with
  // the literal parameters (Node 22 has no Argon2), then HKDF from node:crypto.
  it('follows the passphrase formula, so a spec-following recipient can open it', async () => {
    const passphrase = 'orchard-lantern-41';
    const built = await build({ passphrase });
    const { request } = built;
    const { linkKey } = await fromUrl(built.url('https://secrelyte.space'));
    const sodium = await getSodium();
    const passphraseKey = sodium.crypto_pwhash(
      32,
      passphrase,
      await fromB64url(request.passphraseSalt!),
      3,
      65536 * 1024,
      sodium.crypto_pwhash_ALG_ARGON2ID13,
    );
    const wrapKey = new Uint8Array(
      hkdfSync(
        'sha256',
        Buffer.concat([linkKey, passphraseKey]),
        Buffer.alloc(0),
        'secrelyte:sharewrap:v2',
        32,
      ),
    );
    const wrapAad = `share:wrap|${request.shareId}`;
    const sdek = await open(
      wrapKey,
      await bytesToEnvelope(await fromB64url(request.wrappedSdek), wrapAad),
      wrapAad,
    );
    const plaintext = await open(sdek, request.payload, `share:v1|${request.shareId}`);
    expect(JSON.parse(utf8String(plaintext))).toEqual(items);
  }, 30_000);

  it('salts every passphrase share separately', async () => {
    const a = await build({ passphrase: 'orchard-lantern-41' });
    const b = await build({ passphrase: 'orchard-lantern-41' });
    expect(a.request.passphraseSalt).not.toBe(b.request.passphraseSalt);
  }, 60_000);

  // One item per shared secret, within the protocol's 1 to 50.
  it('refuses items that do not match the secrets they came from', async () => {
    await expect(build({ items: [], secretIds: [] })).rejects.toBeInstanceOf(InvalidShareError);
    await expect(build({ secretIds: [SECRET_ID] })).rejects.toBeInstanceOf(InvalidShareError);
    const many = Array.from({ length: 51 }, (_, i) => ({ keyName: `K${i}`, value: 'v' }));
    const ids = Array.from({ length: 51 }, () => crypto.randomUUID());
    await expect(build({ items: many, secretIds: ids })).rejects.toBeInstanceOf(InvalidShareError);
  });
});
