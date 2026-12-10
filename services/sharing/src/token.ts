import { getSodium, toB64url } from '@/services/crypto';

/** 32 random bytes. Only its SHA-256 ever leaves the browser (sharing protocol section 3). */
export async function generateShareToken(): Promise<Uint8Array> {
  const sodium = await getSodium();
  return sodium.randombytes_buf(32);
}

export async function hashShareToken(token: Uint8Array): Promise<Uint8Array> {
  // WebCrypto wants an ArrayBuffer-backed view; the copy is wiped once hashed.
  const copy = Uint8Array.from(token);
  try {
    return new Uint8Array(await crypto.subtle.digest('SHA-256', copy));
  } finally {
    copy.fill(0);
  }
}

/** The token as it appears in the share URL path. */
export async function shareTokenToPath(token: Uint8Array): Promise<string> {
  return toB64url(token);
}

/**
 * Equal length and bytes, without an early exit. Lookups go by hash, and the check after a
 * lookup must not hand back a timing signal of its own.
 */
export function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.byteLength !== b.byteLength) return false;
  let diff = 0;
  for (let i = 0; i < a.byteLength; i += 1) diff |= a[i]! ^ b[i]!;
  return diff === 0;
}
