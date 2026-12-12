import { describe, expect, it } from 'vitest';
import type { AuditEntry, AuditEventType } from '@/contracts/audit';
import { GENESIS_PREV_HASH_HEX, evaluateDetectionRules } from '../src';

function makeEntry(
  id: number,
  eventType: AuditEventType,
  createdAt: string,
  opts?: { payload?: Record<string, unknown>; ipTrunc?: string },
): AuditEntry {
  return {
    id,
    eventType,
    resourceType: 'share',
    resourceId: '11111111-1111-4111-8111-111111111111',
    actor: { type: 'user', ipTrunc: opts?.ipTrunc ?? '203.0.113.0/24' },
    payload: opts?.payload ?? {},
    prevHash: GENESIS_PREV_HASH_HEX,
    entryHash: 'a'.repeat(64),
    createdAt,
  };
}

describe('audit detection rules (6.4)', () => {
  it('returns no alerts for normal low-volume traffic', () => {
    const entries = [
      makeEntry(1, 'auth.signup', '2026-12-10T10:00:00.000000Z'),
      makeEntry(2, 'share.created', '2026-12-10T10:01:00.000000Z', {
        payload: { recipientDomainHash: '1111111111111111' },
      }),
    ];
    expect(
      evaluateDetectionRules(entries, { ok: true, checkedCount: 2, headHash: 'a'.repeat(64) }),
    ).toEqual([]);
  });

  it('triggers all 8 synthetic detection rules', () => {
    const base = Date.parse('2026-12-10T12:00:00.000Z');
    const ts = (offsetMs: number) =>
      new Date(base + offsetMs).toISOString().replace(/\.(\d{3})Z$/, '.$1000Z');

    const entries: AuditEntry[] = [];
    let id = 1;

    // 1 + 2: 11 share.created within 10m across 4 distinct domains
    for (let i = 0; i < 11; i += 1) {
      entries.push(
        makeEntry(id++, 'share.created', ts(i * 15_000), {
          payload: { recipientDomainHash: `domain${i % 4}`.padEnd(16, '0') },
        }),
      );
    }

    // 3: 21 failed OTPs within 1 hour
    for (let i = 0; i < 21; i += 1) {
      entries.push(makeEntry(id++, 'share.otp_failed', ts(i * 10_000)));
    }

    // 4: Impossible travel (> 1000 km within 1 hour)
    entries.push(makeEntry(id++, 'auth.login', ts(0), { payload: { lat: 51.5072, lon: -0.1276 } }));
    entries.push(
      makeEntry(id++, 'auth.login', ts(300_000), { payload: { lat: 40.7128, lon: -74.006 } }),
    );

    // 5: 21 secret reveals within 5 minutes
    for (let i = 0; i < 21; i += 1) {
      entries.push(makeEntry(id++, 'vault.secret_revealed', ts(i * 5_000)));
    }

    // 6: Injection marker
    entries.push(
      makeEntry(id++, 'agent.injection_suspected', ts(100_000), {
        payload: { patternClass: 'system_override' },
      }),
    );

    // 8: 6 expired-link probes from one subnet
    for (let i = 0; i < 6; i += 1) {
      entries.push(
        makeEntry(id++, 'share.expired_access_attempt', ts(i * 5_000), {
          ipTrunc: '198.51.100.0/24',
        }),
      );
    }

    // 7: chain_break via failed verification object
    const alerts = evaluateDetectionRules(entries, {
      ok: false,
      checkedCount: 5,
      headHash: '0'.repeat(64),
      firstBrokenId: 6,
      reason: 'entry_hash_mismatch',
    });

    const rules = new Set(alerts.map((a) => a.rule));
    expect(rules).toEqual(
      new Set([
        'share_burst',
        'new_domain_burst',
        'failed_otp_flood',
        'impossible_travel',
        'mass_reveal',
        'injection_pattern',
        'chain_break',
        'expired_link_probing',
      ]),
    );
  });
});
