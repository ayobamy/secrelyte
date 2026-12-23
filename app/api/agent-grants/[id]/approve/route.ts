import { NextResponse } from 'next/server';
import { ApproveAgentGrantInput } from '@/contracts/agent-grants';
import { Uuid } from '@/contracts/primitives';
import { mapAgentGrantRow } from '@/lib/agent-grants-dto';
import { refuseShareJson } from '@/lib/share-http';
import { readErrorBits, sessionRefusalStatus } from '@/lib/signup-errors';
import { createServerSupabase } from '@/lib/supabase/server';
import { safeAppendAuditEvent } from '@/services/audit/server';

export const runtime = 'nodejs';

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    if (!Uuid.safeParse(id).success) {
      return refuseShareJson(400, 'INVALID_GRANT_ID');
    }

    const supabase = await createServerSupabase();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();
    if (!user) {
      const status = sessionRefusalStatus(authError);
      return refuseShareJson(status, status === 503 ? 'AUTH_UNAVAILABLE' : 'AUTH_REQUIRED');
    }

    let rawBody: unknown = {};
    try {
      rawBody = await request.json();
    } catch {
      rawBody = {};
    }
    const parsed = ApproveAgentGrantInput.safeParse(rawBody);
    const source = parsed.success ? parsed.data.approvalSource : 'web';

    const { data, error } = await supabase.rpc('approve_agent_grant', {
      p_grant_id: id,
      p_approval_source: source,
    });
    if (error) {
      const msg = String(error.message);
      if (msg.includes('GRANT_APPROVAL_EXPIRED')) {
        return refuseShareJson(410, 'GRANT_APPROVAL_EXPIRED');
      }
      if (msg.includes('GRANT_NOT_PENDING') || msg.includes('GRANT_NOT_FOUND')) {
        return refuseShareJson(409, 'GRANT_NOT_PENDING');
      }
      throw error;
    }

    const grant = mapAgentGrantRow(data as Record<string, unknown>);
    await safeAppendAuditEvent({
      userId: user.id,
      eventType: 'agent.grant_approved',
      resourceType: 'agent_grant',
      resourceId: grant.id,
      actor: { type: 'user', id: user.id },
      payload: {
        agentName: grant.agentName,
        projectSlug: grant.projectSlug,
        approvalSource: source,
      },
    });

    return NextResponse.json(grant, { status: 200, headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    const bits = readErrorBits(err);
    console.error('agent-grants: approve failed', bits.code || 'no-code', bits.status);
    return refuseShareJson(500, 'AGENT_GRANT_APPROVE_FAILED');
  }
}
