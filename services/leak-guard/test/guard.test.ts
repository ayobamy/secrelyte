import { describe, expect, it } from 'vitest';
import {
  buildGuardIndex,
  generateGuardKey,
  redactTextWithIndex,
  scanTextWithIndex,
} from '../index';

describe('exact-match leak guard', () => {
  it('builds a zero-plaintext HMAC index and skips trivially short strings', async () => {
    const key = generateGuardKey();
    const secretVal = 'custom_no_prefix_value_99481723';
    const index = await buildGuardIndex(key, [
      { keyName: 'CUSTOM_SECRET', product: 'acme-api', value: secretVal },
      { keyName: 'TOO_SHORT', product: 'acme-api', value: '12345' },
    ]);

    expect(index.version).toBe(1);
    expect(index.algorithm).toBe('hmac-sha256');
    expect(index.keyCount).toBe(1);
    expect(index.projectCount).toBe(1);

    const serialized = JSON.stringify(index);
    expect(serialized).not.toContain(secretVal);
    expect(index.entries[0]?.hmacHex).toMatch(/^[0-9a-f]{64}$/);
  });

  it('catches exact matches across git diffs, .env lines, JSON, and URLs with zero false positives', async () => {
    const key = generateGuardKey();
    const stripeKey = 'demo_stripe_fixture_exact_884129';
    const dbUrl = 'postgres://admin:p4ssw0rd_99@db.acme.internal:5432/prod';
    const noPrefix = 'z9q8w7e6r5t4y3u2i1o0';

    const index = await buildGuardIndex(key, [
      { keyName: 'STRIPE_SECRET_KEY', product: 'acme-api', value: stripeKey },
      { keyName: 'DATABASE_URL', product: 'staging-db', value: dbUrl },
      { keyName: 'SIGNING_TOKEN', product: 'acme-api', value: noPrefix },
    ]);

    const diff = [
      '+++ b/.env.bak',
      `+STRIPE_SECRET_KEY="${stripeKey}"`,
      `+DATABASE_URL=${dbUrl}`,
      `+const header = "Bearer:${noPrefix}";`,
      '+STRIPE_SECRET_KEY="demo_stripe_fixture_exact_884120"',
    ].join('\n');

    const matches = await scanTextWithIndex(key, index, diff);
    expect(matches.map((m) => m.keyName).sort()).toEqual([
      'DATABASE_URL',
      'SIGNING_TOKEN',
      'STRIPE_SECRET_KEY',
    ]);

    // Near-miss string (1 char different) must not trigger a false positive
    const nearMiss = await scanTextWithIndex(
      key,
      index,
      'STRIPE_SECRET_KEY="demo_stripe_fixture_exact_884120"',
    );
    expect(nearMiss).toEqual([]);
  });

  it('redacts exact matches locally without leaking plaintext in tool output', async () => {
    const key = generateGuardKey();
    const secretVal = 'demo_resend_fixture_output_7711';
    const index = await buildGuardIndex(key, [
      { keyName: 'RESEND_API_KEY', product: 'acme-api', value: secretVal },
    ]);

    const { redactedText, matches } = await redactTextWithIndex(
      key,
      index,
      `Tool output: {"apiKey": "${secretVal}"}`,
    );

    expect(matches).toHaveLength(1);
    expect(redactedText).toBe('Tool output: {"apiKey": "[REDACTED:RESEND_API_KEY]"}');
    expect(redactedText).not.toContain(secretVal);
  });

  it('rejects a wrong key cleanly with zero matches', async () => {
    const keyA = generateGuardKey();
    const keyB = generateGuardKey();
    const fixtureValue = 'example-bound-value-aaaa';
    const index = await buildGuardIndex(keyA, [
      { keyName: 'API_KEY', product: 'acme-api', value: fixtureValue },
    ]);

    const matches = await scanTextWithIndex(keyB, index, `API_KEY=${fixtureValue}`);
    expect(matches).toEqual([]);
  });
});
