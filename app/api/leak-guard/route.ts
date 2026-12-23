import { NextResponse } from 'next/server';
import type { PlanId } from '@/contracts/billing';
import {
  UpsertGuardProjectInput,
  type GuardEventDto,
  type GuardProjectDto,
  type GuardStateDto,
} from '@/contracts/leak-guard';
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

    const [planRes, projRes, evRes] = await Promise.all([
      supabase.rpc('get_own_plan_usage'),
      supabase.rpc('list_own_guard_projects'),
      supabase.rpc('list_own_guard_events', { p_limit: 50 }),
    ]);

    if (planRes.error) throw planRes.error;
    if (projRes.error) throw projRes.error;
    if (evRes.error) throw evRes.error;

    const planRow = Array.isArray(planRes.data) ? planRes.data[0] : planRes.data;
    const plan = (planRow?.plan ?? 'free') as PlanId;
    const projectLimit = plan === 'free' ? 1 : null;

    const projects: GuardProjectDto[] = (Array.isArray(projRes.data) ? projRes.data : []).map(
      (r: Record<string, unknown>) => ({
        id: String(r.id),
        productSlug: String(r.product_slug),
        keysIndexed: Number(r.keys_indexed ?? 0),
        gitHookActive: Boolean(r.git_hook_active),
        claudeHookActive: Boolean(r.claude_hook_active),
        codexHookActive: Boolean(r.codex_hook_active),
        clipboardOptIn: Boolean(r.clipboard_opt_in),
        lastSyncedAt: new Date(String(r.last_synced_at)).toISOString(),
      }),
    );

    const events: GuardEventDto[] = (Array.isArray(evRes.data) ? evRes.data : []).map(
      (r: Record<string, unknown>) => ({
        id: String(r.id),
        projectSlug: String(r.project_slug),
        sourceSurface: String(r.source_surface),
        matchedKeyName: String(r.matched_key_name),
        matchHashPrefix: String(r.match_hash_prefix),
        actionTaken: String(r.action_taken) as GuardEventDto['actionTaken'],
        detectedAt: new Date(String(r.detected_at)).toISOString(),
      }),
    );

    const now = new Date();
    const monthStartMs = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1);
    let blockedThisMonth = 0;
    let gitBlockedThisMonth = 0;
    let agentBlockedThisMonth = 0;

    for (const ev of events) {
      if (Date.parse(ev.detectedAt) >= monthStartMs) {
        blockedThisMonth += 1;
        if (ev.actionTaken === 'blocked_commit') gitBlockedThisMonth += 1;
        if (ev.actionTaken === 'redacted_locally') agentBlockedThisMonth += 1;
      }
    }

    const totalKeysIndexed = projects.reduce((sum, p) => sum + p.keysIndexed, 0);

    const payload: GuardStateDto = {
      plan,
      projectLimit,
      projects,
      events,
      blockedThisMonth,
      gitBlockedThisMonth,
      agentBlockedThisMonth,
      totalKeysIndexed,
    };

    return NextResponse.json(payload, {
      status: 200,
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (err) {
    const bits = readErrorBits(err);
    console.error('leak-guard: state failed', bits.code || 'no-code', bits.status);
    return refuseShareJson(500, 'GUARD_STATE_FAILED');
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

    const parsed = UpsertGuardProjectInput.safeParse(body);
    if (!parsed.success) {
      return refuseShareJson(400, 'INVALID_GUARD_PROJECT');
    }

    const { data, error } = await supabase.rpc('upsert_guard_project', {
      p_product_slug: parsed.data.productSlug,
      p_keys_indexed: parsed.data.keysIndexed,
      p_git_hook_active: parsed.data.gitHookActive,
      p_claude_hook_active: parsed.data.claudeHookActive,
      p_codex_hook_active: parsed.data.codexHookActive,
      p_clipboard_opt_in: parsed.data.clipboardOptIn,
    });

    if (error) {
      if (String(error.message).includes('GUARD_PROJECT_CAP_REACHED')) {
        return refuseShareJson(403, 'GUARD_PROJECT_CAP_REACHED');
      }
      throw error;
    }

    await safeAppendAuditEvent({
      userId: user.id,
      eventType: 'guard.project_synced',
      resourceType: 'guard_project',
      resourceId: data?.id ? String(data.id) : null,
      actor: { type: 'user', id: user.id },
      payload: {
        productSlug: parsed.data.productSlug,
        keysIndexed: parsed.data.keysIndexed,
      },
    });

    return NextResponse.json(
      {
        id: String(data.id),
        productSlug: String(data.product_slug),
        keysIndexed: Number(data.keys_indexed ?? 0),
        gitHookActive: Boolean(data.git_hook_active),
        claudeHookActive: Boolean(data.claude_hook_active),
        codexHookActive: Boolean(data.codex_hook_active),
        clipboardOptIn: Boolean(data.clipboard_opt_in),
        lastSyncedAt: new Date(String(data.last_synced_at)).toISOString(),
      } satisfies GuardProjectDto,
      { status: 200, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (err) {
    const bits = readErrorBits(err);
    console.error('leak-guard: upsert failed', bits.code || 'no-code', bits.status);
    return refuseShareJson(500, 'GUARD_UPSERT_FAILED');
  }
}
