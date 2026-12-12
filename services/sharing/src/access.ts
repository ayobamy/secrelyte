import { createHash, createHmac, randomInt } from 'node:crypto';
import type { AuditEventType } from '@/contracts/audit';
import type { OwnerShareAlertEvent } from '@/services/notify';
import type { SharePayloadResult, ShareRevokeResult, ShareState } from '@/contracts/sharing';
import { AAD, normalizeEmail, toB64url, utf8, type EnvelopeV1 } from '@/services/crypto';
import { b64urlToBytes } from '@/lib/b64url';
import { recipientBlindIndex } from './blind-index';
import {
  OTP_SENDS_PER_ADDRESS_PER_DAY,
  OTP_SENDS_PER_LINK,
  OTP_VERIFY_PER_IP_PER_10M,
  OTP_VERIFY_PER_LINK_PER_10M,
  TOKEN_LOOKUP_PER_IP_PER_MIN,
  WRONG_EMAIL_ALERT_THRESHOLD,
  type RateLimiter,
} from './rate-limit';
import {
  mintShareSession,
  readCookieFromHeader,
  SHARE_SESSION_COOKIE,
  SHARE_SESSION_TTL_SECONDS,
  verifyShareSessionCookie,
} from './session';
import { timingSafeEqual } from './token';

export const DEFAULT_TIMING_FLOOR_MS = 150;
const OTP_TTL_SECONDS = 600;
const DUMMY_OWNER_ID = '00000000-0000-4000-8000-000000000000';
const DUMMY_HASH = new Uint8Array(32);

export type ResolvedShareRow = {
  id: string;
  ownerId: string;
  ownerEmail: string | null;
  itemCount: number;
  expiresAt: string;
  maxViews: number;
  viewCount: number;
  revokedAt: string | null;
  lockedAt: string | null;
  hasPassphrase: boolean;
  recipientBlindIndex: Uint8Array;
};

export type VerifyOtpDbResult =
  | {
      status: 'ok';
      payloadCiphertext: Uint8Array;
      payloadNonce: Uint8Array;
      wrappedSdek: Uint8Array;
      passphraseSalt: Uint8Array | null;
      viewCount: number;
      maxViews: number;
      expiresAt: string;
    }
  | { status: 'invalid_code'; remainingAttempts: number }
  | { status: 'locked'; lockedNow: boolean }
  | { status: 'unavailable' };

export type ReadWithSessionDbResult = {
  payloadCiphertext: Uint8Array;
  payloadNonce: Uint8Array;
  wrappedSdek: Uint8Array;
  passphraseSalt: Uint8Array | null;
  viewCount: number;
  maxViews: number;
  expiresAt: string;
};

export type ShareNotifier = {
  sendOtp: (to: string, code: string, ttlMinutes: number) => Promise<void>;
  sendOwnerAlert: (input: {
    to: string;
    event: OwnerShareAlertEvent;
    shareId: string;
    occurredAt: string;
    viewCount?: number;
    maxViews?: number;
  }) => Promise<void>;
};

export type ShareAccessDeps = {
  pepper: Uint8Array | null;
  sessionSecret: Uint8Array | null;
  rateLimiter: RateLimiter;
  notifier: ShareNotifier | null;
  resolveByTokenHash: (tokenHash: Uint8Array) => Promise<ResolvedShareRow | null>;
  resolveById: (shareId: string) => Promise<ResolvedShareRow | null>;
  issueOtp: (shareId: string, codeHash: Uint8Array, ttlSeconds: number) => Promise<boolean>;
  verifyOtp: (
    shareId: string,
    codeHash: Uint8Array,
    sessionTokenHash: Uint8Array,
    sessionTtlSeconds: number,
  ) => Promise<VerifyOtpDbResult>;
  readWithSession: (
    shareId: string,
    sessionTokenHash: Uint8Array,
  ) => Promise<ReadWithSessionDbResult | null>;
  onAudit?: (event: {
    userId: string;
    eventType: AuditEventType;
    resourceId: string;
    ipTrunc?: string;
    payload?: Record<string, unknown>;
  }) => Promise<void>;
  timingFloorMs?: number;
  clock?: () => number;
  sleep?: (ms: number) => Promise<void>;
  generateOtpCode?: () => string;
};

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function defaultOtpCode(): string {
  return randomInt(0, 1_000_000).toString().padStart(6, '0');
}

function sha256(bytes: Uint8Array): Uint8Array {
  return Uint8Array.from(createHash('sha256').update(bytes).digest());
}

function addressRateBucket(pepper: Uint8Array, email: string): string {
  const mac = createHmac('sha256', pepper)
    .update(normalizeEmail(email), 'utf8')
    .digest('base64url');
  return `otp:addr:${mac}`;
}

function isUnavailable(row: ResolvedShareRow, nowMs: number): boolean {
  return (
    row.revokedAt !== null || Date.parse(row.expiresAt) <= nowMs || row.viewCount >= row.maxViews
  );
}

async function finishAfter<T>(
  startedAt: number,
  floorMs: number,
  clock: () => number,
  sleep: (ms: number) => Promise<void>,
  value: T,
): Promise<T> {
  if (floorMs > 0) {
    const remaining = floorMs - (clock() - startedAt);
    if (remaining > 0) await sleep(remaining);
  }
  return value;
}

async function safeAlert(
  deps: ShareAccessDeps,
  input: Parameters<ShareNotifier['sendOwnerAlert']>[0],
): Promise<void> {
  if (!deps.notifier || !input.to) return;
  try {
    await deps.notifier.sendOwnerAlert(input);
  } catch {
    // Owner alerts are best-effort so downstream email issues never break verification state.
  }
}

async function safeAudit(
  deps: ShareAccessDeps,
  event: Parameters<NonNullable<ShareAccessDeps['onAudit']>>[0],
): Promise<void> {
  if (!deps.onAudit) return;
  try {
    await deps.onAudit(event);
  } catch {
    // Audit logging must not block share access flows.
  }
}

async function formatSharePayload(
  shareId: string,
  row: ReadWithSessionDbResult,
): Promise<SharePayloadResult> {
  const aad = AAD.share(shareId);
  const [n, ct, wrappedSdek, passphraseSalt] = await Promise.all([
    toB64url(row.payloadNonce),
    toB64url(row.payloadCiphertext),
    toB64url(row.wrappedSdek),
    row.passphraseSalt ? toB64url(row.passphraseSalt) : Promise.resolve(null),
  ]);
  const payload: EnvelopeV1 = { v: 1, alg: 'xchacha20poly1305', n, ct, aad };
  return {
    shareId,
    payload,
    wrappedSdek,
    passphraseSalt,
    viewCount: row.viewCount,
    maxViews: row.maxViews,
    expiresAt: row.expiresAt,
  };
}

/**
 * Resolves GET /s/[token] state without distinguishing missing, expired, revoked, or view-spent
 * links (task 4.7). Equalizes timing to avoid leaking link validity on probe requests.
 */
export async function resolveShareState(
  deps: ShareAccessDeps,
  linkToken: string,
  clientIp: string,
): Promise<ShareState> {
  const clock = deps.clock ?? Date.now;
  const sleep = deps.sleep ?? defaultSleep;
  const floorMs = deps.timingFloorMs ?? DEFAULT_TIMING_FLOOR_MS;
  const startedAt = clock();

  const limit = await deps.rateLimiter.hit(
    `lookup:ip:${clientIp}`,
    TOKEN_LOOKUP_PER_IP_PER_MIN,
    60,
  );
  if (!limit.allowed) {
    return finishAfter(startedAt, floorMs, clock, sleep, { state: 'unavailable' });
  }

  let tokenBytes: Uint8Array;
  try {
    tokenBytes = b64urlToBytes(linkToken);
  } catch {
    return finishAfter(startedAt, floorMs, clock, sleep, { state: 'unavailable' });
  }
  if (tokenBytes.byteLength !== 32) {
    return finishAfter(startedAt, floorMs, clock, sleep, { state: 'unavailable' });
  }

  const row = await deps.resolveByTokenHash(sha256(tokenBytes));
  if (!row) {
    return finishAfter(startedAt, floorMs, clock, sleep, { state: 'unavailable' });
  }
  if (isUnavailable(row, clock())) {
    if (row.ownerEmail) {
      await safeAlert(deps, {
        to: row.ownerEmail,
        event: 'unavailable_attempt',
        shareId: row.id,
        occurredAt: new Date(clock()).toISOString(),
      });
    }
    await safeAudit(deps, {
      userId: row.ownerId,
      eventType: 'share.expired_access_attempt',
      resourceId: row.id,
      ipTrunc: clientIp,
      payload: { shareId: row.id, reason: 'lookup_unavailable' },
    });
    return finishAfter(startedAt, floorMs, clock, sleep, { state: 'unavailable' });
  }
  if (row.lockedAt !== null) {
    return finishAfter(startedAt, floorMs, clock, sleep, { state: 'locked' });
  }

  return finishAfter(startedAt, floorMs, clock, sleep, {
    state: 'verify_required',
    shareId: row.id,
    hasPassphrase: row.hasPassphrase,
    itemCount: row.itemCount,
    expiresAt: row.expiresAt,
  });
}

export type RequestOtpOutcome =
  | { ok: true; status: 202; message: string }
  | {
      ok: false;
      status: 429 | 503;
      error: 'RATE_LIMITED' | 'SHARING_UNAVAILABLE';
      retryAfterSeconds?: number;
    };

/**
 * Initiates recipient email verification. Computes the HMAC blind index and waits until the
 * timing floor regardless of address match, returning one identical 202 response (task 4.8).
 */
export async function requestShareOtp(
  deps: ShareAccessDeps,
  shareId: string,
  recipientAddress: string,
  clientIp?: string,
): Promise<RequestOtpOutcome> {
  const clock = deps.clock ?? Date.now;
  const sleep = deps.sleep ?? defaultSleep;
  const floorMs = deps.timingFloorMs ?? DEFAULT_TIMING_FLOOR_MS;
  const startedAt = clock();

  if (!deps.pepper) {
    return finishAfter(startedAt, floorMs, clock, sleep, {
      ok: false,
      status: 503,
      error: 'SHARING_UNAVAILABLE',
    });
  }

  const [linkLimit, addrLimit] = await Promise.all([
    deps.rateLimiter.hit(`otp:link:${shareId}`, OTP_SENDS_PER_LINK, 3600),
    deps.rateLimiter.hit(
      addressRateBucket(deps.pepper, recipientAddress),
      OTP_SENDS_PER_ADDRESS_PER_DAY,
      86400,
    ),
  ]);

  if (!linkLimit.allowed || !addrLimit.allowed) {
    const blocked = !linkLimit.allowed ? linkLimit : addrLimit;
    if (!blocked.allowed && blocked.unavailable) {
      return finishAfter(startedAt, floorMs, clock, sleep, {
        ok: false,
        status: 503,
        error: 'SHARING_UNAVAILABLE',
      });
    }
    return finishAfter(startedAt, floorMs, clock, sleep, {
      ok: false,
      status: 429,
      error: 'RATE_LIMITED',
      retryAfterSeconds: !blocked.allowed ? blocked.retryAfterSeconds : 60,
    });
  }

  const row = await deps.resolveById(shareId);
  const candidate = await recipientBlindIndex(
    deps.pepper,
    row?.ownerId ?? DUMMY_OWNER_ID,
    recipientAddress,
  );
  const stored = row?.recipientBlindIndex ?? DUMMY_HASH;
  const matches = timingSafeEqual(candidate, stored) && row !== null;

  if (row && !isUnavailable(row, clock()) && row.lockedAt === null) {
    if (matches) {
      const code = (deps.generateOtpCode ?? defaultOtpCode)();
      const issued = await deps.issueOtp(row.id, sha256(utf8(code)), OTP_TTL_SECONDS);
      if (issued) {
        await safeAudit(deps, {
          userId: row.ownerId,
          eventType: 'share.otp_sent',
          resourceId: row.id,
          ipTrunc: clientIp,
          payload: { shareId: row.id },
        });
      }
      if (issued && deps.notifier) {
        try {
          await deps.notifier.sendOtp(normalizeEmail(recipientAddress), code, OTP_TTL_SECONDS / 60);
        } catch {
          // Email delivery failures do not leak validity on the OTP request response.
        }
      }
    } else {
      const wrongCount = await deps.rateLimiter.trackDistinct(
        `otp:wrong:${row.id}`,
        await toB64url(candidate),
        86400,
      );
      if (wrongCount === WRONG_EMAIL_ALERT_THRESHOLD && row.ownerEmail) {
        await safeAlert(deps, {
          to: row.ownerEmail,
          event: 'wrong_email_threshold',
          shareId: row.id,
          occurredAt: new Date(clock()).toISOString(),
        });
      }
    }
  } else if (row && isUnavailable(row, clock())) {
    if (row.ownerEmail) {
      await safeAlert(deps, {
        to: row.ownerEmail,
        event: 'unavailable_attempt',
        shareId: row.id,
        occurredAt: new Date(clock()).toISOString(),
      });
    }
    await safeAudit(deps, {
      userId: row.ownerId,
      eventType: 'share.expired_access_attempt',
      resourceId: row.id,
      ipTrunc: clientIp,
      payload: { shareId: row.id, reason: 'otp_request_unavailable' },
    });
  }

  return finishAfter(startedAt, floorMs, clock, sleep, {
    ok: true,
    status: 202,
    message: 'If that address is authorized, a verification code has been sent.',
  });
}

export type VerifyOtpOutcome =
  | { ok: true; status: 200; result: SharePayloadResult; cookieValue: string }
  | { ok: false; status: 401; error: 'INVALID_CODE'; remainingAttempts: number }
  | { ok: false; status: 423; error: 'SHARE_LOCKED' }
  | { ok: false; status: 410; error: 'SHARE_UNAVAILABLE' }
  | {
      ok: false;
      status: 429 | 503;
      error: 'RATE_LIMITED' | 'SHARING_UNAVAILABLE';
      retryAfterSeconds?: number;
    };

/**
 * Verifies the 6-digit OTP once, enforces 5-strike lockout, atomically increments view_count,
 * issues a share-scoped session cookie, and sends a real-time owner notification (tasks 4.9-4.15).
 */
export async function verifyShareOtp(
  deps: ShareAccessDeps,
  shareId: string,
  code: string,
  clientIp: string,
): Promise<VerifyOtpOutcome> {
  if (!deps.sessionSecret) {
    return { ok: false, status: 503, error: 'SHARING_UNAVAILABLE' };
  }

  const [ipLimit, linkLimit] = await Promise.all([
    deps.rateLimiter.hit(`verify:ip:${clientIp}`, OTP_VERIFY_PER_IP_PER_10M, 600),
    deps.rateLimiter.hit(`verify:link:${shareId}`, OTP_VERIFY_PER_LINK_PER_10M, 600),
  ]);
  if (!ipLimit.allowed || !linkLimit.allowed) {
    const blocked = !ipLimit.allowed ? ipLimit : linkLimit;
    if (!blocked.allowed && blocked.unavailable) {
      return { ok: false, status: 503, error: 'SHARING_UNAVAILABLE' };
    }
    return {
      ok: false,
      status: 429,
      error: 'RATE_LIMITED',
      retryAfterSeconds: !blocked.allowed ? blocked.retryAfterSeconds : 60,
    };
  }

  const clock = deps.clock ?? Date.now;
  const minted = mintShareSession(deps.sessionSecret, shareId, Math.floor(clock() / 1000));
  const outcome = await deps.verifyOtp(
    shareId,
    sha256(utf8(code)),
    minted.sessionTokenHash,
    SHARE_SESSION_TTL_SECONDS,
  );

  if (outcome.status === 'invalid_code') {
    if (deps.onAudit) {
      const meta = await deps.resolveById(shareId);
      if (meta) {
        await safeAudit(deps, {
          userId: meta.ownerId,
          eventType: 'share.otp_failed',
          resourceId: shareId,
          ipTrunc: clientIp,
          payload: { shareId, attemptNumber: 5 - outcome.remainingAttempts },
        });
      }
    }
    return {
      ok: false,
      status: 401,
      error: 'INVALID_CODE',
      remainingAttempts: outcome.remainingAttempts,
    };
  }

  if (outcome.status === 'locked') {
    if (outcome.lockedNow && (deps.notifier || deps.onAudit)) {
      const meta = await deps.resolveById(shareId);
      if (meta?.ownerEmail) {
        await safeAlert(deps, {
          to: meta.ownerEmail,
          event: 'locked',
          shareId,
          occurredAt: new Date(clock()).toISOString(),
        });
      }
      if (meta) {
        await safeAudit(deps, {
          userId: meta.ownerId,
          eventType: 'share.locked',
          resourceId: shareId,
          ipTrunc: clientIp,
          payload: { shareId, reason: 'otp_five_strikes' },
        });
      }
    }
    return { ok: false, status: 423, error: 'SHARE_LOCKED' };
  }

  if (outcome.status === 'unavailable') {
    const meta = deps.notifier || deps.onAudit ? await deps.resolveById(shareId) : null;
    if (meta?.ownerEmail) {
      await safeAlert(deps, {
        to: meta.ownerEmail,
        event: 'unavailable_attempt',
        shareId,
        occurredAt: new Date(clock()).toISOString(),
      });
    }
    if (meta) {
      await safeAudit(deps, {
        userId: meta.ownerId,
        eventType: 'share.expired_access_attempt',
        resourceId: shareId,
        ipTrunc: clientIp,
        payload: { shareId, reason: 'verify_unavailable' },
      });
    }
    return { ok: false, status: 410, error: 'SHARE_UNAVAILABLE' };
  }

  const payload = await formatSharePayload(shareId, outcome);
  if (deps.notifier || deps.onAudit) {
    const meta = await deps.resolveById(shareId);
    if (meta?.ownerEmail) {
      await safeAlert(deps, {
        to: meta.ownerEmail,
        event: 'viewed',
        shareId,
        occurredAt: new Date(clock()).toISOString(),
        viewCount: outcome.viewCount,
        maxViews: outcome.maxViews,
      });
    }
    if (meta) {
      await safeAudit(deps, {
        userId: meta.ownerId,
        eventType: 'share.viewed',
        resourceId: shareId,
        ipTrunc: clientIp,
        payload: {
          shareId,
          viewNumber: outcome.viewCount,
          maxViews: outcome.maxViews,
        },
      });
    }
  }
  return { ok: true, status: 200, result: payload, cookieValue: minted.cookieValue };
}

export type ReadPayloadOutcome =
  | { ok: true; status: 200; result: SharePayloadResult }
  | {
      ok: false;
      status: 401 | 410 | 503;
      error: 'SESSION_REQUIRED' | 'SHARE_UNAVAILABLE' | 'SHARING_UNAVAILABLE';
    };

/** Re-reads ciphertext using an active HttpOnly cookie scoped specifically to this shareId. */
export async function readSharePayloadWithSession(
  deps: Pick<ShareAccessDeps, 'sessionSecret' | 'readWithSession' | 'clock'>,
  shareId: string,
  cookieHeader: string | null,
): Promise<ReadPayloadOutcome> {
  if (!deps.sessionSecret) {
    return { ok: false, status: 503, error: 'SHARING_UNAVAILABLE' };
  }
  const clock = deps.clock ?? Date.now;
  const raw = readCookieFromHeader(cookieHeader, SHARE_SESSION_COOKIE);
  const verified = verifyShareSessionCookie(
    deps.sessionSecret,
    shareId,
    raw,
    Math.floor(clock() / 1000),
  );
  if (!verified.ok) {
    return { ok: false, status: 401, error: 'SESSION_REQUIRED' };
  }
  const row = await deps.readWithSession(shareId, verified.sessionTokenHash);
  if (!row) {
    return { ok: false, status: 410, error: 'SHARE_UNAVAILABLE' };
  }
  return { ok: true, status: 200, result: await formatSharePayload(shareId, row) };
}

export type RevokeShareDeps = {
  revokeShareRpc: (
    shareId: string,
  ) => Promise<
    { ok: true; revokedAt: string } | { ok: false; error: 'AUTH_REQUIRED' | 'NOT_FOUND' }
  >;
};

export type RevokeShareOutcome =
  | { ok: true; status: 200; result: ShareRevokeResult }
  | { ok: false; status: 401 | 404; error: 'AUTH_REQUIRED' | 'NOT_FOUND' };

export async function revokeShareById(
  deps: RevokeShareDeps,
  shareId: string,
): Promise<RevokeShareOutcome> {
  const res = await deps.revokeShareRpc(shareId);
  if (!res.ok) {
    return { ok: false, status: res.error === 'AUTH_REQUIRED' ? 401 : 404, error: res.error };
  }
  return { ok: true, status: 200, result: { shareId, revokedAt: res.revokedAt } };
}
