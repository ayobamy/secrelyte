import { NextResponse } from 'next/server';
import { Uuid } from '@/contracts/primitives';
import { actorFromRequest, safeAppendAuditEvent } from '@/services/audit/server';
import { revokeShareById } from '@/services/sharing/server';
import { fromThisSite, refuseShareJson } from '@/lib/share-http';
import { readErrorBits, sessionRefusalStatus } from '@/lib/signup-errors';
import { createServerSupabase } from '@/lib/supabase/server';

export const runtime = 'nodejs';

export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  if (!fromThisSite(req)) return refuseShareJson(403, 'FORBIDDEN');
  const { id } = await context.params;
  if (!Uuid.safeParse(id).success) return refuseShareJson(400, 'INVALID_SHARE_ID');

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

    const outcome = await revokeShareById(
      {
        revokeShareRpc: async (shareId) => {
          const { data, error } = await supabase.rpc('revoke_share', { p_share_id: shareId });
          if (
            error?.code === 'P0001' &&
            (error.message === 'AUTH_REQUIRED' || error.message === 'NOT_FOUND')
          ) {
            return { ok: false, error: error.message };
          }
          if (error) throw error;
          return { ok: true, revokedAt: new Date(String(data)).toISOString() };
        },
      },
      id,
    );
    if (!outcome.ok) return refuseShareJson(outcome.status, outcome.error);
    await safeAppendAuditEvent({
      userId: user.id,
      eventType: 'share.revoked',
      resourceType: 'share',
      resourceId: id,
      actor: await actorFromRequest(req, { type: 'user', id: user.id, label: user.email }),
      payload: { shareId: id, reason: 'owner_revoked' },
    });
    return NextResponse.json(outcome.result, {
      status: 200,
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (err) {
    const bits = readErrorBits(err);
    console.error('shares: revoke failed', bits.code || 'no-code', bits.status);
    return refuseShareJson(500, 'SHARE_REVOKE_FAILED');
  }
}
