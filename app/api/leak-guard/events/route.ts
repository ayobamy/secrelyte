import { NextResponse } from 'next/server';
import { RecordGuardEventInput, type GuardEventDto } from '@/contracts/leak-guard';
import { refuseShareJson } from '@/lib/share-http';
import { readErrorBits, sessionRefusalStatus } from '@/lib/signup-errors';
import { createServerSupabase } from '@/lib/supabase/server';
import { safeAppendAuditEvent } from '@/services/audit/server';

export const runtime = 'nodejs';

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

    const parsed = RecordGuardEventInput.safeParse(body);
    if (!parsed.success) {
      return refuseShareJson(400, 'INVALID_GUARD_EVENT');
    }

    const { data, error } = await supabase.rpc('record_guard_event', {
      p_project_slug: parsed.data.projectSlug,
      p_source_surface: parsed.data.sourceSurface,
      p_matched_key_name: parsed.data.matchedKeyName,
      p_match_hash_prefix: parsed.data.matchHashPrefix,
      p_action_taken: parsed.data.actionTaken,
    });

    if (error) throw error;

    await safeAppendAuditEvent({
      userId: user.id,
      eventType: 'guard.leak_blocked',
      resourceType: 'guard_event',
      resourceId: data?.id ? String(data.id) : null,
      actor: { type: 'user', id: user.id },
      payload: {
        projectSlug: parsed.data.projectSlug,
        matchedKeyName: parsed.data.matchedKeyName,
        matchHashPrefix: parsed.data.matchHashPrefix,
        actionTaken: parsed.data.actionTaken,
      },
    });

    return NextResponse.json(
      {
        id: String(data.id),
        projectSlug: String(data.project_slug),
        sourceSurface: String(data.source_surface),
        matchedKeyName: String(data.matched_key_name),
        matchHashPrefix: String(data.match_hash_prefix),
        actionTaken: String(data.action_taken) as GuardEventDto['actionTaken'],
        detectedAt: new Date(String(data.detected_at)).toISOString(),
      } satisfies GuardEventDto,
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (err) {
    const bits = readErrorBits(err);
    console.error('leak-guard: record event failed', bits.code || 'no-code', bits.status);
    return refuseShareJson(500, 'GUARD_EVENT_FAILED');
  }
}
