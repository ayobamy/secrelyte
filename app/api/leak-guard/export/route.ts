import { NextResponse } from 'next/server';
import { refuseShareJson } from '@/lib/share-http';
import { readErrorBits, sessionRefusalStatus } from '@/lib/signup-errors';
import { createServerSupabase } from '@/lib/supabase/server';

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

    const [projRes, evRes] = await Promise.all([
      supabase.rpc('list_own_guard_projects'),
      supabase.rpc('list_own_guard_events', { p_limit: 200 }),
    ]);

    if (projRes.error) throw projRes.error;
    if (evRes.error) throw evRes.error;

    const summary = {
      format: 'secrelyte-leak-guard-summary-v1',
      exportedAt: new Date().toISOString(),
      plaintextValuesLogged: 0,
      guardedProjects: Array.isArray(projRes.data) ? projRes.data : [],
      events: Array.isArray(evRes.data) ? evRes.data : [],
    };

    return new NextResponse(JSON.stringify(summary, null, 2), {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': 'attachment; filename="secrelyte-leak-guard-summary.json"',
        'Cache-Control': 'no-store',
      },
    });
  } catch (err) {
    const bits = readErrorBits(err);
    console.error('leak-guard: export failed', bits.code || 'no-code', bits.status);
    return refuseShareJson(500, 'GUARD_EXPORT_FAILED');
  }
}
