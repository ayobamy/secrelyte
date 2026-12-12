import type {
  AuditActor,
  AuditEntry,
  AuditEventType,
  AuditVerificationResult,
} from '@/contracts/audit';
import { canonicalJson, normalizeUtcMicros } from './canonical';

export const GENESIS_PREV_HASH_HEX = '0'.repeat(64);
const HEX_64_RE = /^[0-9a-f]{64}$/;

export type ChainHashInput = {
  prevHash: string;
  eventType: AuditEventType;
  resourceType: string | null;
  resourceId: string | null;
  actor: AuditActor;
  payload: Record<string, unknown>;
  createdAt: string;
};

function hexToBytes(hex: string): Uint8Array<ArrayBuffer> {
  if (!HEX_64_RE.test(hex)) {
    throw new RangeError('hash must be 64 lowercase hex characters');
  }
  const out = new Uint8Array(32);
  for (let i = 0; i < 32; i += 1) {
    out[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.byteLength; i += 1) {
    out += bytes[i]!.toString(16).padStart(2, '0');
  }
  return out;
}

/**
 * Computes `SHA256(prev_hash_32b || utf8(eventType|resourceType|resourceId|canonicalActor|canonicalPayload|createdAtUtcMicros))`
 * matching PostgreSQL `append_audit_event` byte-for-byte.
 */
export async function computeEntryHashHex(input: ChainHashInput): Promise<string> {
  const prevBytes = hexToBytes(input.prevHash);
  const tsIso = normalizeUtcMicros(input.createdAt);
  const text = `${input.eventType}|${input.resourceType ?? ''}|${input.resourceId ?? ''}|${canonicalJson(input.actor)}|${canonicalJson(input.payload)}|${tsIso}`;
  const textBytes = new TextEncoder().encode(text);
  const preimage = new Uint8Array(prevBytes.byteLength + textBytes.byteLength);
  preimage.set(prevBytes, 0);
  preimage.set(textBytes, prevBytes.byteLength);
  const digest = await crypto.subtle.digest('SHA-256', preimage);
  return bytesToHex(new Uint8Array(digest));
}

export async function buildChainedEntry(opts: {
  id: number;
  prevHash?: string;
  eventType: AuditEventType;
  resourceType?: string | null;
  resourceId?: string | null;
  actor: AuditActor;
  payload: Record<string, unknown>;
  createdAt?: string;
}): Promise<AuditEntry> {
  const prevHash = opts.prevHash ?? GENESIS_PREV_HASH_HEX;
  const resourceType = opts.resourceType ?? null;
  const resourceId = opts.resourceId ?? null;
  const createdAt = normalizeUtcMicros(opts.createdAt ?? new Date().toISOString());
  const entryHash = await computeEntryHashHex({
    prevHash,
    eventType: opts.eventType,
    resourceType,
    resourceId,
    actor: opts.actor,
    payload: opts.payload,
    createdAt,
  });
  return {
    id: opts.id,
    eventType: opts.eventType,
    resourceType,
    resourceId,
    actor: opts.actor,
    payload: opts.payload,
    prevHash,
    entryHash,
    createdAt,
  };
}

/** Verifies monotonic IDs, unbroken prevHash linking from genesis, and SHA-256 entry commitments. */
export async function verifyAuditChain(
  entries: readonly AuditEntry[],
  opts?: { expectedGenesisPrevHash?: string },
): Promise<AuditVerificationResult> {
  const genesis = opts?.expectedGenesisPrevHash ?? GENESIS_PREV_HASH_HEX;
  if (entries.length === 0) {
    return { ok: true, checkedCount: 0, headHash: genesis };
  }

  let expectedPrevHash = genesis;
  let lastId = -1;

  for (const entry of entries) {
    if (entry.id <= lastId) {
      return {
        ok: false,
        checkedCount: 0,
        headHash: entry.entryHash,
        firstBrokenId: entry.id,
        reason: 'sequence_order_violation',
      };
    }
    if (!HEX_64_RE.test(entry.prevHash) || !HEX_64_RE.test(entry.entryHash)) {
      return {
        ok: false,
        checkedCount: 0,
        headHash: entry.entryHash,
        firstBrokenId: entry.id,
        reason: 'malformed_hash',
      };
    }
    if (entry.prevHash !== expectedPrevHash) {
      return {
        ok: false,
        checkedCount: entries.indexOf(entry),
        headHash: expectedPrevHash,
        firstBrokenId: entry.id,
        reason: 'prev_hash_mismatch',
      };
    }
    let expectedHash: string;
    try {
      expectedHash = await computeEntryHashHex({
        prevHash: entry.prevHash,
        eventType: entry.eventType,
        resourceType: entry.resourceType,
        resourceId: entry.resourceId,
        actor: entry.actor,
        payload: entry.payload,
        createdAt: entry.createdAt,
      });
    } catch {
      return {
        ok: false,
        checkedCount: entries.indexOf(entry),
        headHash: expectedPrevHash,
        firstBrokenId: entry.id,
        reason: 'hash_computation_failed',
      };
    }
    if (entry.entryHash !== expectedHash) {
      return {
        ok: false,
        checkedCount: entries.indexOf(entry),
        headHash: expectedPrevHash,
        firstBrokenId: entry.id,
        reason: 'entry_hash_mismatch',
      };
    }
    expectedPrevHash = entry.entryHash;
    lastId = entry.id;
  }

  return {
    ok: true,
    checkedCount: entries.length,
    headHash: expectedPrevHash,
  };
}
