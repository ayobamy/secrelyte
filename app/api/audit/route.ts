import { NextResponse } from 'next/server';
import type { AuditActorType, AuditEntry } from '@/contracts/audit';
import {
  evaluateDetectionRules,
  readOwnAuditChain,
  verifyAuditChain,
} from '@/services/audit/server';
import { readErrorBits, sessionRefusalStatus } from '@/lib/signup-errors';
import { createServerSupabase } from '@/lib/supabase/server';

export const runtime = 'nodejs';

const VALID_CATEGORIES = new Set(['all', 'auth', 'vault', 'share', 'agent', 'security']);
const VALID_ACTORS = new Set<string>(['all', 'user', 'recipient', 'system']);
const DAYS_MAP = new Map<string, number>([
  ['7', 7],
  ['30', 30],
  ['90', 90],
]);

function filterEntries(entries: readonly AuditEntry[], params: URLSearchParams): AuditEntry[] {
  const category = params.get('category') ?? 'all';
  const actor = params.get('actor') ?? 'all';
  const daysParam = params.get('days') ?? '30';
  const days = DAYS_MAP.get(daysParam) ?? null;
  const cutoffMs = days ? Date.now() - days * 86_400_000 : null;

  return entries
    .filter((entry) => {
      if (category !== 'all' && VALID_CATEGORIES.has(category)) {
        if (!entry.eventType.startsWith(`${category}.`)) return false;
      }
      if (actor !== 'all' && VALID_ACTORS.has(actor)) {
        if (entry.actor.type !== (actor as AuditActorType)) return false;
      }
      if (cutoffMs !== null && Date.parse(entry.createdAt) < cutoffMs) {
        return false;
      }
      return true;
    })
    .reverse();
}

export async function GET(req: Request) {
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

    const allEntries = await readOwnAuditChain(supabase, 5000);
    const verification = await verifyAuditChain(allEntries);
    const alerts = evaluateDetectionRules(allEntries, verification);
    const url = new URL(req.url);
    const filtered = filterEntries(allEntries, url.searchParams);

    return NextResponse.json(
      {
        entries: filtered,
        totalCount: allEntries.length,
        verification,
        alerts,
      },
      { status: 200, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (err) {
    const bits = readErrorBits(err);
    console.error('audit: list failed', bits.code || 'no-code', bits.status);
    return NextResponse.json(
      { error: 'AUDIT_LIST_FAILED' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}
