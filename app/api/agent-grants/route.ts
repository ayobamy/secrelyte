import { NextResponse } from 'next/server';
import { CreateAgentGrantInput, type AgentGrantsStateDto } from '@/contracts/agent-grants';
import { mapAgentGrantRow } from '@/lib/agent-grants-dto';
import { refuseShareJson } from '@/lib/share-http';
import { readErrorBits, sessionRefusalStatus } from '@/lib/signup-errors';
import { createServerSupabase } from '@/lib/supabase/server';
import { safeAppendAuditEvent } from '@/services/audit/server';

export const runtime = 'nodejs';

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

    const { data, error } = await supabase.rpc('list_own_agent_grants', { p_limit: 50 });
    if (error) throw error;

    const grants = (Array.isArray(data) ? data : []).map((r) =>
      mapAgentGrantRow(r as Record<string, unknown>),
    );
    const activeCount = grants.filter((g) => g.status === 'approved').length;
    const pendingCount = grants.filter((g) => g.status === 'pending').length;

    const payload: AgentGrantsStateDto = { grants, activeCount, pendingCount };
    return NextResponse.json(payload, {
      status: 200,
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (err) {
    const bits = readErrorBits(err);
    console.error('agent-grants: list failed', bits.code || 'no-code', bits.status);
    return refuseShareJson(500, 'AGENT_GRANTS_LIST_FAILED');
  }
}

export async function POST(request: Request) {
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

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return refuseShareJson(400, 'INVALID_JSON');
    }

    const parsed = CreateAgentGrantInput.safeParse(body);
    if (!parsed.success) {
      return refuseShareJson(400, 'INVALID_AGENT_GRANT');
    }

    const { data, error } = await supabase.rpc('create_agent_grant', {
      p_agent_name: parsed.data.agentName,
      p_project_slug: parsed.data.projectSlug,
      p_key_names: parsed.data.keyNames,
      p_lease_minutes: parsed.data.leaseMinutes,
    });
    if (error) throw error;

    const grant = mapAgentGrantRow(data as Record<string, unknown>);
    await safeAppendAuditEvent({
      userId: user.id,
      eventType: 'agent.grant_requested',
      resourceType: 'agent_grant',
      resourceId: grant.id,
      actor: { type: 'user', id: user.id },
      payload: {
        agentName: grant.agentName,
        projectSlug: grant.projectSlug,
        keyCount: grant.keyNames.length,
        leaseMinutes: grant.leaseMinutes,
      },
    });

    return NextResponse.json(grant, {
      status: 201,
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (err) {
    const bits = readErrorBits(err);
    console.error('agent-grants: create failed', bits.code || 'no-code', bits.status);
    return refuseShareJson(500, 'AGENT_GRANT_CREATE_FAILED');
  }
}
