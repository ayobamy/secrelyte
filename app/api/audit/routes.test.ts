import { beforeEach, describe, expect, it, vi } from 'vitest';

const getUser = vi.fn();
const rpc = vi.fn();

vi.mock('@/lib/supabase/server', () => ({
  createServerSupabase: async () => ({
    auth: { getUser },
    rpc,
  }),
}));

import { GET as auditGet } from './route';
import { POST as verifyPost } from './verify/route';
import { GET as exportGet } from './export/route';
import { GENESIS_PREV_HASH_HEX, computeEntryHashHex } from '@/services/audit';

describe('audit API routes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('refuses unauthenticated GET /api/audit and export with 401 and Cache-Control: no-store', async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: null });

    const listRes = await auditGet(new Request('http://127.0.0.1:3000/api/audit'));
    expect(listRes.status).toBe(401);
    expect(listRes.headers.get('cache-control')).toBe('no-store');

    const expRes = await exportGet(
      new Request('http://127.0.0.1:3000/api/audit/export?format=json'),
    );
    expect(expRes.status).toBe(401);
  });

  it('refuses cross-site POST /api/audit/verify with 403 and invalid export format with 400', async () => {
    const crossSite = new Request('http://127.0.0.1:3000/api/audit/verify', {
      method: 'POST',
      headers: { 'sec-fetch-site': 'cross-site' },
    });
    expect((await verifyPost(crossSite)).status).toBe(403);

    const badFormat = new Request('http://127.0.0.1:3000/api/audit/export?format=xml');
    expect((await exportGet(badFormat)).status).toBe(400);
  });

  it('returns verified timeline entries, filters, verify output, and JSON/CSV downloads', async () => {
    getUser.mockResolvedValue({
      data: { user: { id: '11111111-1111-4111-8111-111111111111' } },
      error: null,
    });
    const ts = new Date(Date.now() - 60_000).toISOString().replace(/\.(\d{3})Z$/, '.$1000Z');
    const actor = { type: 'user' as const, label: 'a***@secrelyte.app' };
    const payload = { method: 'password' };
    const entryHash = await computeEntryHashHex({
      prevHash: GENESIS_PREV_HASH_HEX,
      eventType: 'auth.signup',
      resourceType: 'account',
      resourceId: '11111111-1111-4111-8111-111111111111',
      actor,
      payload,
      createdAt: ts,
    });
    const hexBytea = (h: string) => `\\x${h}`;

    rpc.mockResolvedValue({
      data: [
        {
          id: 1,
          event_type: 'auth.signup',
          resource_type: 'account',
          resource_id: '11111111-1111-4111-8111-111111111111',
          actor,
          payload,
          prev_hash: hexBytea(GENESIS_PREV_HASH_HEX),
          entry_hash: hexBytea(entryHash),
          created_at_iso: ts,
        },
      ],
      error: null,
    });

    const listRes = await auditGet(
      new Request('http://127.0.0.1:3000/api/audit?category=auth&actor=user&days=30'),
    );
    expect(listRes.status).toBe(200);
    const listJson = (await listRes.json()) as {
      totalCount: number;
      verification: { ok: boolean; checkedCount: number };
      entries: Array<{ entryHash: string }>;
    };
    expect(listJson.totalCount).toBe(1);
    expect(listJson.verification.ok).toBe(true);
    expect(listJson.entries[0]?.entryHash).toBe(entryHash);

    const verRes = await verifyPost(
      new Request('http://127.0.0.1:3000/api/audit/verify', { method: 'POST' }),
    );
    expect(verRes.status).toBe(200);
    await expect(verRes.json()).resolves.toMatchObject({
      verification: { ok: true, checkedCount: 1 },
    });

    const jsonExp = await exportGet(
      new Request('http://127.0.0.1:3000/api/audit/export?format=json'),
    );
    expect(jsonExp.status).toBe(200);
    expect(jsonExp.headers.get('content-disposition')).toContain('.json');
    expect(jsonExp.headers.get('x-content-type-options')).toBe('nosniff');

    const csvExp = await exportGet(
      new Request('http://127.0.0.1:3000/api/audit/export?format=csv'),
    );
    expect(csvExp.status).toBe(200);
    expect(csvExp.headers.get('content-type')).toContain('text/csv');
    expect(await csvExp.text()).toContain(entryHash);
  });
});
