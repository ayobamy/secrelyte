import { NextResponse } from 'next/server';
import { CreateEngagementInput, type EngagementDto } from '@/contracts/engagements';
import { actorFromRequest, safeAppendAuditEvent } from '@/services/audit/server';
import { fromThisSite, readBoundedJson, refuseShareJson } from '@/lib/share-http';
import { readErrorBits, sessionRefusalStatus } from '@/lib/signup-errors';
import { createServerSupabase } from '@/lib/supabase/server';

export const runtime = 'nodejs';

const MAX_BODY_CHARS = 4_096;

export async function GET() {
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
      supabase.rpc('list_own_audit_chain', { p_limit: 1 }),
    ]);
    if (engRes.error) throw engRes.error;
    const data = engRes.data;
    const rows: EngagementDto[] = (Array.isArray(data) ? data : []).map((row) => ({
      id: String(row.id),
      name: String(row.name),
      clientLabel: String(row.client_label),
      status: row.status === 'ended' ? 'ended' : 'active',
      endedAt: row.ended_at ? new Date(String(row.ended_at)).toISOString() : null,
      createdAt: new Date(String(row.created_at)).toISOString(),
      items: Array.isArray(row.items) ? row.items : [],
    }));
    const latestAudit = Array.isArray(auditRes.data) ? auditRes.data[0] : null;
    const chainHeadHash = latestAudit?.entry_hash
      ? String(latestAudit.entry_hash).replace(/^\\x/, '')
      : null;
    return NextResponse.json(
      { engagements: rows, chainHeadHash },
      { status: 200, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (err) {
    const bits = readErrorBits(err);
    console.error('engagements: list failed', bits.code || 'no-code', bits.status);
    return refuseShareJson(500, 'ENGAGEMENT_LIST_FAILED');
  }
}

export async function POST(req: Request) {
  if (!fromThisSite(req)) return refuseShareJson(403, 'FORBIDDEN');
  const body = await readBoundedJson(req, MAX_BODY_CHARS);
  if (!body.ok) return refuseShareJson(body.status, body.error);
  const parsed = CreateEngagementInput.safeParse(body.body);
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

    const { data, error } = await supabase.rpc('create_engagement', {
      p_id: parsed.data.id,
      p_name: parsed.data.name,
      p_client_label: parsed.data.clientLabel,
    });
    if (error?.code === '23505') return refuseShareJson(409, 'ENGAGEMENT_CONFLICT');
    if (error) throw error;

    await safeAppendAuditEvent({
      userId: user.id,
      eventType: 'engagement.created',
      resourceType: 'engagement',
      resourceId: parsed.data.id,
      actor: await actorFromRequest(req, { type: 'user', id: user.id, label: user.email }),
      payload: {
        engagementId: parsed.data.id,
        name: parsed.data.name,
        clientLabel: parsed.data.clientLabel,
      },
    });

    return NextResponse.json(
      { id: parsed.data.id, createdAt: new Date(String(data)).toISOString() },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (err) {
    const bits = readErrorBits(err);
    console.error('engagements: create failed', bits.code || 'no-code', bits.status);
    return refuseShareJson(500, 'ENGAGEMENT_CREATE_FAILED');
  }
}
