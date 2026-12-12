import { describe, expect, it } from 'vitest';
import type { AuditEntry } from '@/contracts/audit';
import {
  GENESIS_PREV_HASH_HEX,
  buildChainedEntry,
  canonicalJson,
  computeEntryHashHex,
  verifyAuditChain,
} from '../src';

describe('hash-chained audit log (6.1, 6.3)', () => {
  it('canonicalizes JSON keys deterministically regardless of insertion order', () => {
    const a = canonicalJson({ z: 1, a: { d: 4, b: 2 }, u: undefined });
    const b = canonicalJson({ a: { b: 2, d: 4 }, z: 1 });
    expect(a).toBe('{"a":{"b":2,"d":4},"z":1}');
    expect(a).toBe(b);
  });

  it('verifies a 10,000-entry chain cleanly (plan 6.1)', async () => {
    const entries: AuditEntry[] = [];
    let prevHash = GENESIS_PREV_HASH_HEX;
    const baseMs = Date.parse('2026-12-01T00:00:00.000Z');

    for (let i = 1; i <= 10_000; i += 1) {
      const createdAt = new Date(baseMs + i * 1000).toISOString();
      const actor = { type: 'user' as const, label: 'a***@secrelyte.app' };
      const payload = { step: i, itemCount: 1 };
      const entryHash = await computeEntryHashHex({
        prevHash,
        eventType: i === 1 ? 'auth.signup' : 'share.created',
        resourceType: i === 1 ? 'account' : 'share',
        resourceId: '11111111-1111-4111-8111-111111111111',
        actor,
        payload,
        createdAt,
      });
      entries.push({
        id: i,
        eventType: i === 1 ? 'auth.signup' : 'share.created',
        resourceType: i === 1 ? 'account' : 'share',
        resourceId: '11111111-1111-4111-8111-111111111111',
        actor,
        payload,
        prevHash,
        entryHash,
        createdAt: createdAt.replace(/\.(\d{3})Z$/, '.$1000Z'),
      });
      prevHash = entryHash;
    }

    const res = await verifyAuditChain(entries);
    expect(res.ok).toBe(true);
    expect(res.checkedCount).toBe(10_000);
    expect(res.headHash).toBe(prevHash);
  }, 15_000);

  it('detects tampered payload, missing row deletion, and timestamp alteration (plan 6.3)', async () => {
    const e1 = await buildChainedEntry({
      id: 1,
      eventType: 'auth.signup',
      resourceType: 'account',
      resourceId: '11111111-1111-4111-8111-111111111111',
      actor: { type: 'user', label: 'a***@secrelyte.app' },
      payload: { method: 'password' },
      createdAt: '2026-12-10T10:00:00.000001Z',
    });
    const e2 = await buildChainedEntry({
      id: 2,
      prevHash: e1.entryHash,
      eventType: 'share.created',
      resourceType: 'share',
      resourceId: '22222222-2222-4222-8222-222222222222',
      actor: { type: 'user', label: 'a***@secrelyte.app' },
      payload: { itemCount: 1, maxViews: 3 },
      createdAt: '2026-12-10T10:05:00.000002Z',
    });
    const e3 = await buildChainedEntry({
      id: 3,
      prevHash: e2.entryHash,
      eventType: 'share.revoked',
      resourceType: 'share',
      resourceId: '22222222-2222-4222-8222-222222222222',
      actor: { type: 'user', label: 'a***@secrelyte.app' },
      payload: { reason: 'owner_revoked' },
      createdAt: '2026-12-10T10:10:00.000003Z',
    });

    expect((await verifyAuditChain([e1, e2, e3])).ok).toBe(true);

    // Tamper payload on entry 2
    const tamperedPayload = [e1, { ...e2, payload: { itemCount: 99, maxViews: 3 } }, e3];
    const rPayload = await verifyAuditChain(tamperedPayload);
    expect(rPayload.ok).toBe(false);
    expect(rPayload.firstBrokenId).toBe(2);

    // Delete middle entry 2
    const deletedRow = [e1, e3];
    const rDeleted = await verifyAuditChain(deletedRow);
    expect(rDeleted.ok).toBe(false);
    expect(rDeleted.firstBrokenId).toBe(3);

    // Edit timestamp on entry 1
    const tamperedTime = [{ ...e1, createdAt: '2026-12-10T10:00:00.000009Z' }, e2, e3];
    const rTime = await verifyAuditChain(tamperedTime);
    expect(rTime.ok).toBe(false);
    expect(rTime.firstBrokenId).toBe(1);
  });
});
