import { NextResponse } from 'next/server';
import {
  buildJsonAuditExport,
  formatCsvAuditExport,
  readOwnAuditChain,
  verifyAuditChain,
} from '@/services/audit/server';
import { readErrorBits, sessionRefusalStatus } from '@/lib/signup-errors';
import { createServerSupabase } from '@/lib/supabase/server';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  const url = new URL(req.url);
  const format = url.searchParams.get('format') ?? 'json';
  if (format !== 'json' && format !== 'csv') {
    return NextResponse.json(
      { error: 'INVALID_FORMAT' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } },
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
    const dateStamp = new Date().toISOString().slice(0, 10);

    if (format === 'csv') {
      const csv = formatCsvAuditExport(entries);
      return new NextResponse(csv, {
        status: 200,
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="secrelyte-audit-${dateStamp}.csv"`,
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
        },
      });
    }

    const bundle = buildJsonAuditExport(entries, verification);
    return new NextResponse(JSON.stringify(bundle, null, 2), {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': `attachment; filename="secrelyte-audit-${dateStamp}.json"`,
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (err) {
    const bits = readErrorBits(err);
    console.error('audit: export failed', bits.code || 'no-code', bits.status);
    return NextResponse.json(
      { error: 'AUDIT_EXPORT_FAILED' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}
