import { NextResponse } from 'next/server';
import { Uuid } from '@/contracts/primitives';
import { AttachEngagementItemInput } from '@/contracts/engagements';
import { fromThisSite, readBoundedJson, refuseShareJson } from '@/lib/share-http';
import { readErrorBits, sessionRefusalStatus } from '@/lib/signup-errors';
import { createServerSupabase } from '@/lib/supabase/server';

export const runtime = 'nodejs';

export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  if (!fromThisSite(req)) return refuseShareJson(403, 'FORBIDDEN');
  const { id } = await context.params;
  if (!Uuid.safeParse(id).success) return refuseShareJson(400, 'INVALID_ENGAGEMENT_ID');

  const body = await readBoundedJson(req, 4_096);
  if (!body.ok) return refuseShareJson(body.status, body.error);
  const parsed = AttachEngagementItemInput.safeParse(body.body);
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

    const { data, error } = await supabase.rpc('attach_engagement_item', {
      p_engagement_id: id,
      p_item_type: parsed.data.itemType,
      p_item_id: parsed.data.itemId,
      p_key_label: parsed.data.keyLabel,
      p_provider_label: parsed.data.providerLabel,
    });
    if (error?.code === 'P0001' && error.message === 'NOT_FOUND') {
      return refuseShareJson(404, 'NOT_FOUND');
    }
    if (error) throw error;

    return NextResponse.json(
      { id: String(data) },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (err) {
    const bits = readErrorBits(err);
    console.error('engagements: attach item failed', bits.code || 'no-code', bits.status);
    return refuseShareJson(500, 'ENGAGEMENT_ATTACH_FAILED');
  }
}
