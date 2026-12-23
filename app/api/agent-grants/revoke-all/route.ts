import { NextResponse } from 'next/server';
import { refuseShareJson } from '@/lib/share-http';
import { readErrorBits, sessionRefusalStatus } from '@/lib/signup-errors';
import { createServerSupabase } from '@/lib/supabase/server';
import { safeAppendAuditEvent } from '@/services/audit/server';

export const runtime = 'nodejs';

export async function POST() {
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

    const { data, error } = await supabase.rpc('revoke_all_active_agent_grants');
    if (error) throw error;

    const revokedCount = Number(data ?? 0);
    await safeAppendAuditEvent({
      userId: user.id,
      eventType: 'agent.grant_revoked',
      resourceType: 'agent_grant',
      resourceId: null,
      actor: { type: 'user', id: user.id },
      payload: { bulk: true, revokedCount },
    });

    return NextResponse.json(
      { revokedCount },
      { status: 200, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (err) {
    const bits = readErrorBits(err);
    console.error('agent-grants: revoke-all failed', bits.code || 'no-code', bits.status);
    return refuseShareJson(500, 'AGENT_GRANT_REVOKE_ALL_FAILED');
  }
}
