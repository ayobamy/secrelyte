import { z } from 'zod';
import { Uuid } from './primitives';

export const AUDIT_EVENT_TYPES = [
  'auth.signup',
  'auth.login',
  'auth.login_failed',
  'auth.password_changed',
  'auth.recovery_used',
  'auth.mfa_enrolled',
  'auth.mfa_removed',
  'vault.product_created',
  'vault.product_updated',
  'vault.product_deleted',
  'vault.secret_created',
  'vault.secret_updated',
  'vault.secret_deleted',
  'vault.secret_revealed',
  'share.created',
  'share.otp_sent',
  'share.otp_failed',
  'share.locked',
  'share.viewed',
  'share.revoked',
  'share.expired_access_attempt',
  'request.created',
  'request.submitted',
  'request.accepted',
  'request.revoked',
  'engagement.created',
  'engagement.ended',
  'engagement.item_rotated',
  'guard.project_synced',
  'guard.leak_blocked',
  'agent.grant_requested',
  'agent.grant_approved',
  'agent.grant_denied',
  'agent.grant_revoked',
  'agent.tool_proposed',
  'agent.tool_confirmed',
  'agent.tool_rejected',
  'agent.injection_suspected',
  'security.rate_limited',
  'security.tamper_detected',
] as const;

export const AuditEventType = z.enum(AUDIT_EVENT_TYPES);
export type AuditEventType = z.infer<typeof AuditEventType>;

export const AuditActorType = z.enum(['user', 'recipient', 'system']);
export type AuditActorType = z.infer<typeof AuditActorType>;

export const AuditActor = z.object({
  type: AuditActorType,
  id: z.string().min(1).max(128).optional(),
  label: z.string().min(1).max(128).optional(),
  ipTrunc: z.string().min(1).max(64).optional(),
  uaHash: z.string().min(1).max(64).optional(),
});
export type AuditActor = z.infer<typeof AuditActor>;

export const Hex64 = z.string().regex(/^[0-9a-f]{64}$/, 'must be 64 lowercase hex chars');

export const AuditEntry = z.object({
  id: z.number().int().nonnegative(),
  eventType: AuditEventType,
  resourceType: z.string().min(1).max(64).nullable(),
  resourceId: Uuid.nullable(),
  actor: AuditActor,
  payload: z.record(z.string(), z.unknown()),
  prevHash: Hex64,
  entryHash: Hex64,
  createdAt: z.string().min(20).max(40),
});
export type AuditEntry = z.infer<typeof AuditEntry>;

export const AuditVerificationResult = z.object({
  ok: z.boolean(),
  checkedCount: z.number().int().nonnegative(),
  headHash: Hex64,
  firstBrokenId: z.number().int().nonnegative().optional(),
  reason: z.string().min(1).max(200).optional(),
});
export type AuditVerificationResult = z.infer<typeof AuditVerificationResult>;

export const AuditDetectionRule = z.enum([
  'share_burst',
  'new_domain_burst',
  'failed_otp_flood',
  'impossible_travel',
  'mass_reveal',
  'injection_pattern',
  'chain_break',
  'expired_link_probing',
]);
export type AuditDetectionRule = z.infer<typeof AuditDetectionRule>;

export const AuditDetectionAlert = z.object({
  rule: AuditDetectionRule,
  severity: z.enum(['high', 'medium']),
  title: z.string().min(1).max(160),
  detail: z.string().min(1).max(300),
  occurredAt: z.string().min(1),
  resourceId: Uuid.optional(),
});
export type AuditDetectionAlert = z.infer<typeof AuditDetectionAlert>;

export const AuditExportBundle = z.object({
  version: z.literal(1),
  format: z.literal('secrelyte-audit-bundle-v1'),
  exportedAt: z.string().min(20).max(40),
  hashAlgorithm: z.literal('sha256'),
  preimageFormat: z.literal(
    'prev_hash_32b || utf8(eventType|resourceType|resourceId|canonicalActor|canonicalPayload|createdAtUtcMicros)',
  ),
  verification: AuditVerificationResult,
  entries: z.array(AuditEntry),
});
export type AuditExportBundle = z.infer<typeof AuditExportBundle>;

export const AuditTimelineResponse = z.object({
  entries: z.array(AuditEntry),
  totalCount: z.number().int().nonnegative(),
  verification: AuditVerificationResult,
  alerts: z.array(AuditDetectionAlert),
});
export type AuditTimelineResponse = z.infer<typeof AuditTimelineResponse>;
