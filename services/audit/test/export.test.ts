import { describe, expect, it } from 'vitest';
import {
  buildChainedEntry,
  buildJsonAuditExport,
  formatCsvAuditExport,
  verifyAuditChain,
  verifyExportedJsonBundle,
} from '../src';

describe('audit verifiable export (6.6)', () => {
  it('round-trips JSON bundles through the offline verifier and rejects tampering', async () => {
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
      payload: { productName: '=CMD()', keyName: 'STRIPE_SECRET_KEY', itemCount: 1 },
      createdAt: '2026-12-10T10:05:00.000002Z',
    });

    const verification = await verifyAuditChain([e1, e2]);
    const bundle = buildJsonAuditExport([e1, e2], verification, '2026-12-10T10:15:00.000Z');
    const json = JSON.stringify(bundle);

    const verified = await verifyExportedJsonBundle(json);
    expect(verified.ok).toBe(true);
    expect(verified.checkedCount).toBe(2);

    const tampered = json.replace('"itemCount":1', '"itemCount":2');
    const tamperedResult = await verifyExportedJsonBundle(tampered);
    expect(tamperedResult.ok).toBe(false);
    expect(tamperedResult.firstBrokenId).toBe(2);

    const csv = formatCsvAuditExport([e1, e2]);
    expect(csv).toContain('prev_hash,entry_hash');
    expect(csv).toContain(e2.entryHash);
  });
});
