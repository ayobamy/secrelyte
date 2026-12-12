import { NextResponse } from 'next/server';
import {
  evaluateDetectionRules,
  readOwnAuditChain,
  verifyAuditChain,
} from '@/services/audit/server';
import { fromThisSite } from '@/lib/share-http';
import { readErrorBits, sessionRefusalStatus } from '@/lib/signup-errors';
import { createServerSupabase } from '@/lib/supabase/server';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  if (!fromThisSite(req)) {
    return NextResponse.json(
      { error: 'FORBIDDEN' },
      { status: 403, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  try {
    const supabase = await createServerSupabase();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();
    if (!user) {
      const status = sessionRefusalStatus(authError);
      return NextResponse.json(
        { error: status === 503 ? 'AUTH_UNAVAILABLE' : 'AUTH_REQUIRED' },
        { status, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    const entries = await readOwnAuditChain(supabase, 10000);
    const verification = await verifyAuditChain(entries);
    const alerts = evaluateDetectionRules(entries, verification);

    return NextResponse.json(
      {
        verification,
        alerts,
        checkedAt: new Date().toISOString(),
      },
      { status: 200, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (err) {
    const bits = readErrorBits(err);
    console.error('audit: verify failed', bits.code || 'no-code', bits.status);
    return NextResponse.json(
      { error: 'AUDIT_VERIFY_FAILED' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}
