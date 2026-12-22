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
  if (!Uuid.safeParse(id).success) return refuseShareJson(400, 'INVALID_REQUEST_ID');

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

    const { data, error } = await supabase.rpc('accept_secret_request', { p_request_id: id });
    if (error) throw error;
    if (!data) return refuseShareJson(404, 'NOT_FOUND');

    await safeAppendAuditEvent({
      userId: user.id,
      eventType: 'request.accepted',
      resourceType: 'secret_request',
      resourceId: id,
      actor: await actorFromRequest(req, { type: 'user', id: user.id, label: user.email }),
      payload: { requestId: id },
    });

    return NextResponse.json(
      { accepted: true },
      { status: 200, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (err) {
    const bits = readErrorBits(err);
    console.error('requests: accept failed', bits.code || 'no-code', bits.status);
    return refuseShareJson(500, 'REQUEST_ACCEPT_FAILED');
  }
}
