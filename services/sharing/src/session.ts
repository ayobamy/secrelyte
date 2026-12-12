import { createHash, createHmac, randomBytes } from 'node:crypto';
import { b64urlToBytes } from '@/lib/b64url';
import { timingSafeEqual } from './token';

export const SHARE_SESSION_COOKIE = 'secrelyte_share_session';
export const SHARE_SESSION_TTL_SECONDS = 900;

const COOKIE_VERSION = 'v1';

export type MintedShareSession = {
  cookieValue: string;
  sessionTokenHash: Uint8Array;
  expiresAt: string;
};

function toB64url(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString('base64url');
}

function sha256(bytes: Uint8Array): Uint8Array {
  return Uint8Array.from(createHash('sha256').update(bytes).digest());
}

function signPayload(secret: Uint8Array, payload: string): Uint8Array {
  return Uint8Array.from(createHmac('sha256', secret).update(payload, 'utf8').digest());
}

/**
 * Mints an HMAC-signed, single-share capability cookie carrying zero Postgres role. Only the
 * SHA-256 hash of the session secret is stored in public.share_sessions.
 */
export function mintShareSession(
  secret: Uint8Array,
  shareId: string,
  nowSec: number = Math.floor(Date.now() / 1000),
): MintedShareSession {
  if (secret.byteLength !== 32) throw new Error('share session secret must be 32 bytes');
  if (!shareId) throw new Error('shareId is required');
  const sessionSecret = Uint8Array.from(randomBytes(32));
  const exp = nowSec + SHARE_SESSION_TTL_SECONDS;
  const payload = `${COOKIE_VERSION}.${shareId}.${toB64url(sessionSecret)}.${exp}`;
  const signature = signPayload(secret, payload);
  return {
    cookieValue: `${payload}.${toB64url(signature)}`,
    sessionTokenHash: sha256(sessionSecret),
    expiresAt: new Date(exp * 1000).toISOString(),
  };
}

export type VerifiedShareSession = { ok: true; sessionTokenHash: Uint8Array } | { ok: false };

/** Verifies signature, expiry, and exact share_link_id scope without an early byte comparison exit. */
export function verifyShareSessionCookie(
  secret: Uint8Array,
  expectedShareId: string,
  cookieValue: string | null | undefined,
  nowSec: number = Math.floor(Date.now() / 1000),
): VerifiedShareSession {
  if (!cookieValue || secret.byteLength !== 32) return { ok: false };
  const parts = cookieValue.split('.');
  if (parts.length !== 5) return { ok: false };
  const [version, shareId, secretPart, expStr, macPart] = parts as [
    string,
    string,
    string,
    string,
    string,
  ];
  if (version !== COOKIE_VERSION || shareId !== expectedShareId) return { ok: false };
  if (!/^\d+$/.test(expStr)) return { ok: false };
  const exp = Number(expStr);
  if (!Number.isSafeInteger(exp) || exp <= nowSec) return { ok: false };

  let sessionSecret: Uint8Array;
  let actualMac: Uint8Array;
  try {
    sessionSecret = b64urlToBytes(secretPart);
    actualMac = b64urlToBytes(macPart);
  } catch {
    return { ok: false };
  }
  if (sessionSecret.byteLength !== 32 || actualMac.byteLength !== 32) return { ok: false };

  const expectedMac = signPayload(secret, `${version}.${shareId}.${secretPart}.${expStr}`);
  if (!timingSafeEqual(actualMac, expectedMac)) return { ok: false };

  return { ok: true, sessionTokenHash: sha256(sessionSecret) };
}

export function formatShareSessionSetCookie(cookieValue: string, secure: boolean): string {
  const attrs = [
    `${SHARE_SESSION_COOKIE}=${cookieValue}`,
    'Path=/',
    `Max-Age=${SHARE_SESSION_TTL_SECONDS}`,
    'HttpOnly',
    'SameSite=Strict',
  ];
  if (secure) attrs.push('Secure');
  return attrs.join('; ');
}

export function readCookieFromHeader(cookieHeader: string | null, name: string): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    if (key === name) return part.slice(idx + 1).trim();
  }
  return null;
}
