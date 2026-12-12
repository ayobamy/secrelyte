import 'server-only';
import { safeAppendAuditEvent } from '@/services/audit/server';
import {
  sendOwnerShareAlertEmail,
  sendShareOtpEmail,
  type OwnerShareAlertEvent,
} from '@/services/notify';
import { bytesToPgHex, pgHexToBytes } from '@/lib/bytea';
import {
  getBlindIndexPepper,
  getResendConfig,
  getShareSessionSecret,
  getUpstashConfig,
} from '@/lib/env.server';
import { createAdminSupabase } from '@/lib/supabase/admin';
import {
  readSharePayloadWithSession,
  requestShareOtp,
  resolveShareState,
  revokeShareById,
  verifyShareOtp,
  type ReadWithSessionDbResult,
  type ResolvedShareRow,
  type ShareAccessDeps,
  type VerifyOtpDbResult,
} from './src/access';
import {
  createFailClosedRateLimiter,
  createMemoryRateLimiter,
  createUpstashRateLimiter,
  type RateLimiter,
} from './src/rate-limit';

export * from './src/access';
export * from './src/rate-limit';
export * from './src/session';

const globalForRateLimit = globalThis as typeof globalThis & {
  __secrelyteMemoryRateLimiter?: RateLimiter;
};

function runtimeRateLimiter(): RateLimiter {
  const upstash = getUpstashConfig();
  if (upstash) return createUpstashRateLimiter(upstash);
  if (process.env.SECRELYTE_ALLOW_MEMORY_RATE_LIMIT === '1') {
    globalForRateLimit.__secrelyteMemoryRateLimiter ??= createMemoryRateLimiter();
    return globalForRateLimit.__secrelyteMemoryRateLimiter;
  }
  return createFailClosedRateLimiter();
}

type RawMetaRow = {
  id: string;
  owner_id: string;
  owner_email: string | null;
  item_count: number;
  expires_at: string;
  max_views: number;
  view_count: number;
  revoked_at: string | null;
  locked_at: string | null;
  has_passphrase: boolean;
  recipient_blind_index: string;
};

function mapMetaRow(row: RawMetaRow): ResolvedShareRow {
  return {
    id: row.id,
    ownerId: row.owner_id,
    ownerEmail: row.owner_email,
    itemCount: row.item_count,
    expiresAt: new Date(row.expires_at).toISOString(),
    maxViews: row.max_views,
    viewCount: row.view_count,
    revokedAt: row.revoked_at ? new Date(row.revoked_at).toISOString() : null,
    lockedAt: row.locked_at ? new Date(row.locked_at).toISOString() : null,
    hasPassphrase: Boolean(row.has_passphrase),
    recipientBlindIndex: pgHexToBytes(row.recipient_blind_index),
  };
}

function runtimeNotifier() {
  const resend = getResendConfig();
  if (!resend) return null;
  return {
    sendOtp: async (to: string, code: string, ttlMinutes: number) => {
      await sendShareOtpEmail(resend, { to, code, ttlMinutes });
    },
    sendOwnerAlert: async (input: {
      to: string;
      event: OwnerShareAlertEvent;
      shareId: string;
      occurredAt: string;
      viewCount?: number;
      maxViews?: number;
    }) => {
      await sendOwnerShareAlertEmail(resend, input);
    },
  };
}

/** Wires server-only sharing deps against the service-role RPC boundary, fail-closed limits, and Resend. */
export function createRuntimeShareAccessDeps(): ShareAccessDeps {
  const admin = createAdminSupabase();
  return {
    pepper: getBlindIndexPepper(),
    sessionSecret: getShareSessionSecret(),
    rateLimiter: runtimeRateLimiter(),
    notifier: runtimeNotifier(),
    onAudit: async (event) => {
      await safeAppendAuditEvent({
        userId: event.userId,
        eventType: event.eventType,
        resourceType: 'share',
        resourceId: event.resourceId,
        actor: {
          type: 'recipient',
          ipTrunc: event.ipTrunc,
        },
        payload: event.payload ?? {},
      });
    },
    resolveByTokenHash: async (tokenHash) => {
      const { data, error } = await admin.rpc('resolve_share_by_token_hash', {
        p_token_hash: bytesToPgHex(tokenHash),
      });
      if (error) throw error;
      const rows = (Array.isArray(data) ? data : []) as RawMetaRow[];
      return rows[0] ? mapMetaRow(rows[0]) : null;
    },
    resolveById: async (shareId) => {
      const { data, error } = await admin.rpc('resolve_share_by_id', {
        p_share_id: shareId,
      });
      if (error) throw error;
      const rows = (Array.isArray(data) ? data : []) as RawMetaRow[];
      return rows[0] ? mapMetaRow(rows[0]) : null;
    },
    issueOtp: async (shareId, codeHash, ttlSeconds) => {
      const { data, error } = await admin.rpc('issue_share_otp', {
        p_share_id: shareId,
        p_code_hash: bytesToPgHex(codeHash),
        p_ttl_seconds: ttlSeconds,
      });
      if (error) throw error;
      return Boolean(data);
    },
    verifyOtp: async (
      shareId,
      codeHash,
      sessionTokenHash,
      sessionTtlSeconds,
    ): Promise<VerifyOtpDbResult> => {
      const { data, error } = await admin.rpc('verify_share_otp', {
        p_share_id: shareId,
        p_code_hash: bytesToPgHex(codeHash),
        p_session_token_hash: bytesToPgHex(sessionTokenHash),
        p_session_ttl_seconds: sessionTtlSeconds,
      });
      if (error) throw error;
      const rows = (Array.isArray(data) ? data : []) as Array<{
        status: string;
        remaining_attempts: number;
        locked_now: boolean;
        payload_ciphertext: string | null;
        payload_nonce: string | null;
        wrapped_sdek: string | null;
        passphrase_salt: string | null;
        view_count: number | null;
        max_views: number | null;
        expires_at: string | null;
      }>;
      const row = rows[0];
      if (!row || row.status === 'unavailable') return { status: 'unavailable' };
      if (row.status === 'locked') return { status: 'locked', lockedNow: Boolean(row.locked_now) };
      if (row.status === 'invalid_code') {
        return { status: 'invalid_code', remainingAttempts: Number(row.remaining_attempts ?? 0) };
      }
      return {
        status: 'ok',
        payloadCiphertext: pgHexToBytes(row.payload_ciphertext ?? '\\x'),
        payloadNonce: pgHexToBytes(row.payload_nonce ?? '\\x'),
        wrappedSdek: pgHexToBytes(row.wrapped_sdek ?? '\\x'),
        passphraseSalt: row.passphrase_salt ? pgHexToBytes(row.passphrase_salt) : null,
        viewCount: Number(row.view_count ?? 1),
        maxViews: Number(row.max_views ?? 1),
        expiresAt: new Date(String(row.expires_at)).toISOString(),
      };
    },
    readWithSession: async (shareId, sessionTokenHash): Promise<ReadWithSessionDbResult | null> => {
      const { data, error } = await admin.rpc('read_share_with_session', {
        p_share_id: shareId,
        p_session_token_hash: bytesToPgHex(sessionTokenHash),
      });
      if (error) throw error;
      const rows = (Array.isArray(data) ? data : []) as Array<{
        payload_ciphertext: string;
        payload_nonce: string;
        wrapped_sdek: string;
        passphrase_salt: string | null;
        view_count: number;
        max_views: number;
        expires_at: string;
      }>;
      const row = rows[0];
      if (!row) return null;
      return {
        payloadCiphertext: pgHexToBytes(row.payload_ciphertext),
        payloadNonce: pgHexToBytes(row.payload_nonce),
        wrappedSdek: pgHexToBytes(row.wrapped_sdek),
        passphraseSalt: row.passphrase_salt ? pgHexToBytes(row.passphrase_salt) : null,
        viewCount: Number(row.view_count),
        maxViews: Number(row.max_views),
        expiresAt: new Date(String(row.expires_at)).toISOString(),
      };
    },
  };
}

export {
  readSharePayloadWithSession,
  requestShareOtp,
  resolveShareState,
  revokeShareById,
  verifyShareOtp,
};
