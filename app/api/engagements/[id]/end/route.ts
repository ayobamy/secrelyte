import { NextResponse } from 'next/server';
import { Uuid } from '@/contracts/primitives';
import { actorFromRequest, safeAppendAuditEvent } from '@/services/audit/server';
import { fromThisSite, refuseShareJson } from '@/lib/share-http';
import { readErrorBits, sessionRefusalStatus } from '@/lib/signup-errors';
import { createServerSupabase } from '@/lib/supabase/server';

export const runtime = 'nodejs';

export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  if (!fromThisSite(req)) return refuseShareJson(403, 'FORBIDDEN');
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

    const { data, error } = await supabase.rpc('end_engagement', { p_engagement_id: id });
    if (error?.code === 'P0001' && error.message === 'NOT_FOUND') {
      return refuseShareJson(404, 'NOT_FOUND');
    }
    if (error) throw error;
    const row = Array.isArray(data) ? data[0] : data;
    const revokedShares = Number(row?.revoked_shares ?? 0);
    const revokedRequests = Number(row?.revoked_requests ?? 0);
    const endedAt = row?.ended_at
      ? new Date(String(row.ended_at)).toISOString()
      : new Date().toISOString();

    await safeAppendAuditEvent({
      userId: user.id,
      eventType: 'engagement.ended',
      resourceType: 'engagement',
      resourceId: id,
      actor: await actorFromRequest(req, { type: 'user', id: user.id, label: user.email }),
      payload: {
        engagementId: id,
        revokedShares,
        revokedRequests,
      },
    });

    return NextResponse.json(
      { ended: true, revokedShares, revokedRequests, endedAt },
      { status: 200, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (err) {
    const bits = readErrorBits(err);
    console.error('engagements: end failed', bits.code || 'no-code', bits.status);
    return refuseShareJson(500, 'ENGAGEMENT_END_FAILED');
  }
}
