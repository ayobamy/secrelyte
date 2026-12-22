import { NextResponse } from 'next/server';
import { Uuid } from '@/contracts/primitives';
import { MarkRotatedInput } from '@/contracts/engagements';
import { actorFromRequest, safeAppendAuditEvent } from '@/services/audit/server';
import { fromThisSite, readBoundedJson, refuseShareJson } from '@/lib/share-http';
import { readErrorBits, sessionRefusalStatus } from '@/lib/signup-errors';
import { createServerSupabase } from '@/lib/supabase/server';

export const runtime = 'nodejs';

export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  if (!fromThisSite(req)) return refuseShareJson(403, 'FORBIDDEN');
  const { id } = await context.params;
  if (!Uuid.safeParse(id).success) return refuseShareJson(400, 'INVALID_ENGAGEMENT_ID');

  const body = await readBoundedJson(req, 2_048);
  if (!body.ok) return refuseShareJson(body.status, body.error);
  const parsed = MarkRotatedInput.safeParse(body.body);
  if (!parsed.success) return refuseShareJson(400, 'INVALID_BODY');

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

    const { data, error } = await supabase.rpc('mark_engagement_item_rotated', {
      p_item_id: parsed.data.engagementItemId,
    });
    if (error?.code === 'P0001' && error.message === 'NOT_FOUND') {
      return refuseShareJson(404, 'NOT_FOUND');
    }
    if (error) throw error;

    const rotatedAt = new Date(String(data)).toISOString();
    await safeAppendAuditEvent({
      userId: user.id,
      eventType: 'engagement.item_rotated',
      resourceType: 'engagement',
      resourceId: id,
      actor: await actorFromRequest(req, { type: 'user', id: user.id, label: user.email }),
      payload: {
        engagementId: id,
        engagementItemId: parsed.data.engagementItemId,
      },
    });

    return NextResponse.json(
      { rotatedAt },
      { status: 200, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (err) {
    const bits = readErrorBits(err);
    console.error('engagements: mark rotated failed', bits.code || 'no-code', bits.status);
    return refuseShareJson(500, 'ENGAGEMENT_ROTATE_FAILED');
  }
}
