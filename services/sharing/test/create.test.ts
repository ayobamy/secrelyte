import { describe, expect, it, vi } from 'vitest';
import { generateVaultKey, toB64url } from '@/services/crypto';
import type { CreateShareInput } from '@/contracts/sharing';
import {
  SHARE_MAX_PAYLOAD_BYTES,
  buildShare,
  createShare,
  recipientBlindIndex,
  type CreateShareDeps,
  type CreateShareRecordResult,
  type ShareRecord,
} from '../src/index';

const USER = '0b6f5c2a-9d1e-4f3a-8b7c-6d5e4f3a2b1c';
const SECRET = '5f2b8c1e-3a4d-4e6f-9a0b-1c2d3e4f5a6b';
const EXPIRES = '2026-10-15T12:00:00.000Z';
const pepper = new Uint8Array(32).fill(5);

async function request(overrides: Partial<CreateShareInput> = {}): Promise<CreateShareInput> {
  const built = await buildShare({
    items: [{ keyName: 'STRIPE_SECRET_KEY', value: 'sk_live_create_test_0001' }],
    secretIds: [SECRET],
    recipientEmail: 'dana@agency.example',
    ownerVaultKey: await generateVaultKey(),
    expiresInHours: 24,
    maxViews: 3,
  });
  return { ...built.request, ...overrides };
}

function deps(answer: CreateShareRecordResult = { ok: true, expiresAt: EXPIRES }) {
  const records: ShareRecord[] = [];
  const createShareRecord = vi.fn(async (record: ShareRecord) => {
    records.push(record);
    return answer;
  });
  const d: CreateShareDeps = { pepper, createShareRecord };
  return { d, records, createShareRecord };
}

describe('createShare', () => {
  it('hands create_share the share and returns the expiry the database set', async () => {
    const input = await request();
    const { d, records } = deps();
    expect(await createShare(d, USER, input)).toEqual({
      ok: true,
      result: { shareId: input.shareId, expiresAt: EXPIRES },
    });
    const record = records[0]!;
    expect(record.id).toBe(input.shareId);
    expect(record.secret_ids).toEqual([SECRET]);
    expect(record.expires_in_hours).toBe(24);
    expect(record.max_views).toBe(3);
    expect(record.token_hash.byteLength).toBe(32);
    expect(record.payload_nonce.byteLength).toBe(24);
    expect(record.wrapped_sdek.byteLength).toBe(72);
    // No owner, no timestamps: the database takes those from the session and its own clock.
    expect(Object.keys(record)).not.toEqual(expect.arrayContaining(['owner_id']));
    expect(Object.keys(record)).not.toContain('created_at');
  });

  // Test matrix row 9, and the owner binding: the record carries the index, never the address.
  it('sends an owner-bound blind index and never the address', async () => {
    const { d, records } = deps();
    await createShare(d, USER, await request());
    const record = records[0]!;
    expect(Buffer.from(record.recipient_blind_index)).toEqual(
      Buffer.from(await recipientBlindIndex(pepper, USER, 'dana@agency.example')),
    );
    const everything = Object.values(record)
      .map((value) =>
        value instanceof Uint8Array ? Buffer.from(value).toString('latin1') : String(value),
      )
      .join('|');
    for (const plain of ['dana@agency.example', 'STRIPE_SECRET_KEY', 'sk_live_create_test_0001']) {
      expect(everything).not.toContain(plain);
    }
  });

  it('fails closed without a pepper, before touching the database', async () => {
    const { d, createShareRecord } = deps();
    expect(await createShare({ ...d, pepper: null }, USER, await request())).toEqual({
      ok: false,
      status: 503,
      error: 'SHARING_UNAVAILABLE',
    });
    expect(createShareRecord).not.toHaveBeenCalled();
  });

  it('passes on what create_share refuses, with its status', async () => {
    const cases: Array<[CreateShareRecordResult, number]> = [
      [{ ok: false, error: 'NOT_FOUND' }, 404],
      [{ ok: false, error: 'SHARE_QUOTA' }, 429],
      [{ ok: false, error: 'SHARE_CONFLICT' }, 409],
      [{ ok: false, error: 'AUTH_REQUIRED' }, 401],
      [{ ok: false, error: 'INVALID_SHARE' }, 400],
      [{ ok: false, error: 'PAYLOAD_TOO_LARGE' }, 413],
    ];
    for (const [answer, status] of cases) {
      const { d } = deps(answer);
      const outcome = await createShare(d, USER, await request());
      expect(outcome).toEqual({ ok: false, status, error: answer.ok ? '' : answer.error });
    }
  });

  // Test matrix row 14, server side: 64 KiB of plaintext plus the 16-byte tag.
  it('accepts ciphertext at the cap and refuses one byte more before any database call', async () => {
    const base = await request();
    const atCap = await toB64url(new Uint8Array(SHARE_MAX_PAYLOAD_BYTES + 16));
    const ok = deps();
    expect(
      (await createShare(ok.d, USER, { ...base, payload: { ...base.payload, ct: atCap } })).ok,
    ).toBe(true);
    const over = await toB64url(new Uint8Array(SHARE_MAX_PAYLOAD_BYTES + 17));
    const big = deps();
    expect(
      await createShare(big.d, USER, { ...base, payload: { ...base.payload, ct: over } }),
    ).toEqual({ ok: false, status: 413, error: 'PAYLOAD_TOO_LARGE' });
    expect(big.createShareRecord).not.toHaveBeenCalled();
  });

  it('refuses malformed or out-of-bounds shares before any database call', async () => {
    const base = await request();
    const bad: Array<Partial<CreateShareInput>> = [
      { payload: { ...base.payload, aad: 'share:v1|00000000-0000-4000-8000-000000000000' } },
      { secretIds: [SECRET, SECRET] },
      { secretIds: [SECRET, SECRET.toUpperCase()] },
      { secretIds: [] },
      { expiresInHours: 0 },
      { expiresInHours: 721 },
      { maxViews: 0 },
      { maxViews: 21 },
      { tokenHash: await toB64url(new Uint8Array(31)) },
      { wrappedSdek: await toB64url(new Uint8Array(71)) },
      { payload: { ...base.payload, n: await toB64url(new Uint8Array(23)) } },
      { passphraseSalt: await toB64url(new Uint8Array(15)) },
      { recipientCiphertext: await toB64url(new Uint8Array(40)) },
      { recipientCiphertext: await toB64url(new Uint8Array(295)) },
    ];
    for (const overrides of bad) {
      const { d, createShareRecord } = deps();
      const outcome = await createShare(d, USER, { ...base, ...overrides });
      expect(outcome, JSON.stringify(Object.keys(overrides))).toEqual({
        ok: false,
        status: 400,
        error: 'INVALID_SHARE',
      });
      expect(createShareRecord).not.toHaveBeenCalled();
    }
  });
});
