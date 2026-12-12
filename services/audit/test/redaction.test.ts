import { describe, expect, it } from 'vitest';
import { AUDIT_EVENT_TYPES } from '@/contracts/audit';
import {
  hashUserAgent,
  maskEmailForDisplay,
  redactActor,
  redactPayload,
  truncateIp,
} from '../src/redaction';
import { canonicalJson } from '../src';

describe('audit redaction layer (6.2)', () => {
  it('pushes known secrets, OTPs, fragments, and emails through every event type without leaking', () => {
    const canaries = [
      'sk_live_canary_secret_value_99887766',
      'victim@corp.example',
      'correct-horse-battery-master-password',
      '#k=abcdefghijklmnopqrstuvwxyz123456',
      '482910',
    ];

    for (const eventType of AUDIT_EVENT_TYPES) {
      const cleaned = redactPayload(eventType, {
        secretValue: canaries[0],
        plaintextSecret: canaries[0],
        recipientContact: canaries[1],
        masterPassword: canaries[2],
        linkFragment: canaries[3],
        otpCode: canaries[4],
        reason: `attempted ${canaries[0]} by ${canaries[1]}`,
        nested: {
          secretPayload: canaries[0],
          bearerHdr: 'Bearer super_secret_bearer_token_val',
        },
        keyName: 'STRIPE_SECRET_KEY',
        itemCount: 1,
      });

      const serialized = canonicalJson(cleaned);
      for (const canary of canaries) {
        expect(serialized, `${eventType} leaked ${canary}`).not.toContain(canary);
      }
      expect(cleaned.keyName).toBe('STRIPE_SECRET_KEY');
      expect(cleaned.itemCount).toBe(1);
    }
  });

  it('masks email labels and truncates IPs + hashes UAs', async () => {
    expect(maskEmailForDisplay('Dana@Agency.com')).toBe('d***@agency.com');
    expect(truncateIp('203.0.113.42')).toBe('203.0.113.0/24');
    expect(truncateIp('2001:db8:85a3:0:0:8a2e:370:7334')).toBe('2001:0db8:85a3::/48');
    const ua = await hashUserAgent('Mozilla/5.0 Chrome/130');
    expect(ua).toMatch(/^[0-9a-f]{16}$/);

    const actor = redactActor({
      type: 'recipient',
      label: 'Dana@Agency.com',
      ipTrunc: '198.51.100.77',
      uaHash: ua,
    });
    expect(actor.label).toBe('d***@agency.com');
    expect(actor.ipTrunc).toBe('198.51.100.0/24');
  });
});
