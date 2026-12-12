import {
  AuditExportBundle,
  type AuditEntry,
  type AuditVerificationResult,
} from '@/contracts/audit';
import { canonicalJson } from './canonical';
import { verifyAuditChain } from './chain';

const PREIMAGE_FORMAT =
  'prev_hash_32b || utf8(eventType|resourceType|resourceId|canonicalActor|canonicalPayload|createdAtUtcMicros)' as const;

export function buildJsonAuditExport(
  entries: readonly AuditEntry[],
  verification: AuditVerificationResult,
  exportedAt = new Date().toISOString(),
): AuditExportBundle {
  return {
    version: 1,
    format: 'secrelyte-audit-bundle-v1',
    exportedAt,
    hashAlgorithm: 'sha256',
    preimageFormat: PREIMAGE_FORMAT,
    verification,
    entries: [...entries],
  };
}

function escapeCsvCell(raw: string): string {
  // Neutralize spreadsheet formula prefixes (=, +, -, @, tab, cr) before RFC 4180 quoting.
  const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

export function formatCsvAuditExport(entries: readonly AuditEntry[]): string {
  const header = [
    'id',
    'created_at',
    'event_type',
    'resource_type',
    'resource_id',
    'actor_json',
    'payload_json',
    'prev_hash',
    'entry_hash',
  ].join(',');

  const lines = entries.map((e) =>
    [
      String(e.id),
      e.createdAt,
      e.eventType,
      e.resourceType ?? '',
      e.resourceId ?? '',
      canonicalJson(e.actor),
      canonicalJson(e.payload),
      e.prevHash,
      e.entryHash,
    ]
      .map(escapeCsvCell)
      .join(','),
  );

  return [header, ...lines].join('\r\n') + '\r\n';
}

/**
 * Offline verifier for exported audit bundles: parses schema strictly, checks the full
 * SHA-256 chain from genesis, and confirms the bundle's headHash matches.
 */
export async function verifyExportedJsonBundle(jsonText: string): Promise<AuditVerificationResult> {
  let raw: unknown;
  try {
    raw = JSON.parse(jsonText);
  } catch {
    return {
      ok: false,
      checkedCount: 0,
      headHash: '0'.repeat(64),
      reason: 'invalid_json',
    };
  }
  const parsed = AuditExportBundle.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      checkedCount: 0,
      headHash: '0'.repeat(64),
      reason: 'invalid_bundle_schema',
    };
  }
  const check = await verifyAuditChain(parsed.data.entries);
  if (!check.ok) return check;
  if (check.headHash !== parsed.data.verification.headHash) {
    return {
      ok: false,
      checkedCount: check.checkedCount,
      headHash: check.headHash,
      firstBrokenId: parsed.data.entries[parsed.data.entries.length - 1]?.id,
      reason: 'declared_head_hash_mismatch',
    };
  }
  return check;
}
