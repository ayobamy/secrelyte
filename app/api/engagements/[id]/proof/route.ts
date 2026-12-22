import { NextResponse } from 'next/server';
import { Uuid } from '@/contracts/primitives';
import { verifyAuditChain } from '@/services/audit';
import { refuseShareJson } from '@/lib/share-http';
import { readErrorBits, sessionRefusalStatus } from '@/lib/signup-errors';
import { createServerSupabase } from '@/lib/supabase/server';

export const runtime = 'nodejs';

export async function GET(_req: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!Uuid.safeParse(id).success) return refuseShareJson(400, 'INVALID_ENGAGEMENT_ID');

  try {
    const supabase = await createServerSupabase();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();
    if (!user) {
      const status = sessionRefusalStatus(authError);
      return refuseShareJson(status, status === 503 ? 'AUTH_UNAVAILABLE' : 'AUTH_REQUIRED');
    }

    const [engRes, auditRes] = await Promise.all([
      supabase.rpc('list_own_engagements'),
      supabase.rpc('list_own_audit_chain', { p_limit: 500 }),
    ]);
    if (engRes.error) throw engRes.error;
    const engagements = Array.isArray(engRes.data) ? engRes.data : [];
    const target = engagements.find((e) => String(e.id) === id);
    if (!target) return refuseShareJson(404, 'NOT_FOUND');

    const rawAudit = Array.isArray(auditRes.data) ? auditRes.data : [];
    const mappedAudit = rawAudit.map((r) => ({
      id: Number(r.id),
      eventType: String(r.event_type) as never,
      resourceType: r.resource_type ? String(r.resource_type) : null,
      resourceId: r.resource_id ? String(r.resource_id) : null,
      actor: (r.actor ?? { type: 'system' }) as never,
      payload: (r.payload ?? {}) as Record<string, unknown>,
      prevHash: String(r.prev_hash).replace(/^\\x/, ''),
      entryHash: String(r.entry_hash).replace(/^\\x/, ''),
      createdAt: String(r.created_at),
    }));
    const verification = await verifyAuditChain(mappedAudit);

    const proof = {
      version: 1,
      format: 'secrelyte-offboarding-proof-v1',
      exportedAt: new Date().toISOString(),
      engagement: {
        id: String(target.id),
        name: String(target.name),
        clientLabel: String(target.client_label),
        status: String(target.status),
        endedAt: target.ended_at ? new Date(String(target.ended_at)).toISOString() : null,
        items: Array.isArray(target.items) ? target.items : [],
      },
      auditChain: {
        verified: verification.ok,
        checkedCount: verification.checkedCount,
        headHash: verification.headHash,
      },
      notice:
        'This proof contains zero plaintext secret values. Revoking a link stops future opens; rotate any viewed credential at its provider.',
    };

    return new NextResponse(JSON.stringify(proof, null, 2), {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': `attachment; filename="secrelyte-offboarding-${id.slice(0, 8)}.json"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (err) {
    const bits = readErrorBits(err);
    console.error('engagements: proof export failed', bits.code || 'no-code', bits.status);
    return refuseShareJson(500, 'ENGAGEMENT_PROOF_FAILED');
  }
}
