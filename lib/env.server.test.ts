import { afterEach, describe, expect, it, vi } from 'vitest';
import { getBlindIndexPepper, serverEnvSchema, supabaseAdminEnvSchema } from './env.server';

describe('serverEnvSchema', () => {
  it('accepts a secret key with the sb_secret_ prefix', () => {
    expect(
      serverEnvSchema.parse({ SUPABASE_SECRET_KEY: 'sb_secret_testkey' }).SUPABASE_SECRET_KEY,
    ).toMatch(/^sb_secret_/);
  });

  it('rejects a publishable key in the secret slot', () => {
    const result = serverEnvSchema.safeParse({
      SUPABASE_SECRET_KEY: 'sb_publishable_wrong_slot',
    });
    expect(result.success).toBe(false);
  });

  it('rejects a 64-char non-hex SHARE_SESSION_SECRET', () => {
    const result = serverEnvSchema.safeParse({
      SUPABASE_SECRET_KEY: 'sb_secret_testkey',
      SHARE_SESSION_SECRET: 'z'.repeat(64),
    });
    expect(result.success).toBe(false);
  });
});

describe('supabaseAdminEnvSchema', () => {
  it('accepts URL + secret key without Phase 4 peppers', () => {
    const parsed = supabaseAdminEnvSchema.parse({
      NEXT_PUBLIC_SUPABASE_URL: 'https://abcd.supabase.co',
      SUPABASE_SECRET_KEY: 'sb_secret_testkey',
    });
    expect(parsed.SUPABASE_SECRET_KEY).toMatch(/^sb_secret_/);
  });
});

// Sharing fails closed without a pepper; a malformed one must not quietly become a different key.
describe('getBlindIndexPepper', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('is null when the pepper is not set or empty', () => {
    vi.stubEnv('EMAIL_BLIND_INDEX_PEPPER', undefined);
    expect(getBlindIndexPepper()).toBeNull();
    vi.stubEnv('EMAIL_BLIND_INDEX_PEPPER', '');
    expect(getBlindIndexPepper()).toBeNull();
  });

  it('decodes 64 hex characters to 32 bytes', () => {
    vi.stubEnv('EMAIL_BLIND_INDEX_PEPPER', '0f'.repeat(32));
    const pepper = getBlindIndexPepper();
    expect(pepper?.byteLength).toBe(32);
    expect(pepper?.every((byte) => byte === 0x0f)).toBe(true);
  });

  it('throws on a pepper of the wrong length or not hex', () => {
    for (const bad of ['0f'.repeat(31) + '0', '0f'.repeat(32) + '0', 'z'.repeat(64)]) {
      vi.stubEnv('EMAIL_BLIND_INDEX_PEPPER', bad);
      expect(() => getBlindIndexPepper(), bad.length.toString()).toThrow();
    }
  });
});
