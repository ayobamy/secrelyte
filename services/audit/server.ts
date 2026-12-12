import 'server-only';
import type { AuditActor, AuditEntry, AuditEventType } from '@/contracts/audit';
import { pgHexToBytes } from '@/lib/bytea';
import { clientIpFromRequest } from '@/lib/share-http';
import { readErrorBits } from '@/lib/signup-errors';
import { createAdminSupabase } from '@/lib/supabase/admin';
import type { createServerSupabase } from '@/lib/supabase/server';
import {
  hashUserAgent,
  maskEmailForDisplay,
  redactActor,
  redactPayload,
  truncateIp,
} from './src/redaction';
import { canonicalJson, normalizeUtcMicros } from './src/index';

export * from './src/index';
export * from './src/redaction';

type ServerSupabase = Awaited<ReturnType<typeof createServerSupabase>>;

export type AppendAuditInput = {
  userId: string;
  eventType: AuditEventType;
  resourceType?: string | null;
  resourceId?: string | null;
  actor: AuditActor;
  payload?: Record<string, unknown>;
};

export type AppendAuditResult = {
  id: number;
  prevHash: string;
  entryHash: string;
  createdAt: string;
};

function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.byteLength; i += 1) {
    out += bytes[i]!.toString(16).padStart(2, '0');
  }
  return out;
}

/** Derives redacted actor metadata from a Next request without retaining raw IP or UA strings. */
export async function actorFromRequest(
  req: Request,
  opts: { type: AuditActor['type']; id?: string; label?: string },
): Promise<AuditActor> {
  const ua = req.headers.get('user-agent') ?? '';
  const uaHash = ua ? await hashUserAgent(ua) : undefined;
  return redactActor({
    type: opts.type,
    id: opts.id,
    label: opts.label ? maskEmailForDisplay(opts.label) : undefined,
    ipTrunc: truncateIp(clientIpFromRequest(req)),
    uaHash,
  });
}

/** Appends a single serialized, hash-chained audit row through the SECURITY DEFINER RPC. */
export async function appendAuditEvent(input: AppendAuditInput): Promise<AppendAuditResult> {
  const cleanActor = redactActor(input.actor);
  const cleanPayload = redactPayload(input.eventType, input.payload ?? {});
  const canonicalActor = canonicalJson(cleanActor);
  const canonicalPayload = canonicalJson(cleanPayload);

  const admin = createAdminSupabase();
  const { data, error } = await admin.rpc('append_audit_event', {
    p_user_id: input.userId,
    p_event_type: input.eventType,
    p_resource_type: input.resourceType ?? null,
    p_resource_id: input.resourceId ?? null,
    p_canonical_actor: canonicalActor,
    p_canonical_payload: canonicalPayload,
  });
  if (error) throw error;

  const row = (Array.isArray(data) ? data[0] : data) as
    | {
        id: number | string;
        prev_hash: string;
        entry_hash: string;
        created_at_iso: string;
      }
    | undefined;
  if (!row) throw new Error('AUDIT_APPEND_EMPTY');

  return {
    id: Number(row.id),
    prevHash: bytesToHex(pgHexToBytes(row.prev_hash)),
    entryHash: bytesToHex(pgHexToBytes(row.entry_hash)),
    createdAt: normalizeUtcMicros(row.created_at_iso),
  };
}

/** Best-effort wrapper: audit storage failure never breaks primary auth or sharing paths. */
export async function safeAppendAuditEvent(input: AppendAuditInput): Promise<void> {
  try {
    await appendAuditEvent(input);
  } catch (err) {
    const bits = readErrorBits(err);
    console.error('audit: append failed', bits.code || 'no-code', bits.status);
  }
}

type RawAuditChainRow = {
  id: number | string;
  event_type: string;
  resource_type: string | null;
  resource_id: string | null;
  actor: AuditActor;
  payload: Record<string, unknown>;
  prev_hash: string;
  entry_hash: string;
  created_at_iso: string;
};

/** Reads the signed-in owner's audit chain via `list_own_audit_chain` (RLS + auth.uid()). */
export async function readOwnAuditChain(
  supabase: ServerSupabase,
  limit = 5000,
): Promise<AuditEntry[]> {
  const { data, error } = await supabase.rpc('list_own_audit_chain', { p_limit: limit });
  if (error) throw error;
  const rows = (Array.isArray(data) ? data : []) as RawAuditChainRow[];
  return rows.map((row) => ({
    id: Number(row.id),
    eventType: row.event_type as AuditEventType,
    resourceType: row.resource_type,
    resourceId: row.resource_id,
    actor: row.actor,
    payload: row.payload,
    prevHash: bytesToHex(pgHexToBytes(row.prev_hash)),
    entryHash: bytesToHex(pgHexToBytes(row.entry_hash)),
    createdAt: normalizeUtcMicros(row.created_at_iso),
  }));
}
