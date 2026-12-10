import { AAD, fromB64url } from '@/services/crypto';
import type { CreateShareInput, CreateShareResult } from '@/contracts/sharing';
import { recipientBlindIndex } from './blind-index';
import {
  SHARE_MAX_CIPHERTEXT_BYTES,
  SHARE_MAX_EXPIRY_HOURS,
  SHARE_MAX_ITEMS,
  SHARE_MAX_VIEWS,
} from './limits';

/**
 * What create_share (migration 0015) receives. The database sets the owner from the session,
 * both timestamps from its own clock and the item count from the secret ids; it re-checks
 * every rule below, takes a per-owner lock for the hourly quota, and is the only way to write
 * a share.
 */
export type ShareRecord = {
  id: string;
  token_hash: Uint8Array;
  payload_ciphertext: Uint8Array;
  payload_nonce: Uint8Array;
  wrapped_sdek: Uint8Array;
  passphrase_salt: Uint8Array | null;
  recipient_blind_index: Uint8Array;
  recipient_ciphertext: Uint8Array;
  secret_ids: string[];
  expires_in_hours: number;
  max_views: number;
};

export type CreateShareError =
  | 'SHARING_UNAVAILABLE'
  | 'AUTH_REQUIRED'
  | 'INVALID_SHARE'
  | 'PAYLOAD_TOO_LARGE'
  | 'NOT_FOUND'
  | 'SHARE_QUOTA'
  | 'SHARE_CONFLICT';

export type CreateShareRecordResult =
  | { ok: true; expiresAt: string }
  | { ok: false; error: Exclude<CreateShareError, 'SHARING_UNAVAILABLE'> };

export type CreateShareDeps = {
  /** EMAIL_BLIND_INDEX_PEPPER as bytes, or null when it is not configured. */
  pepper: Uint8Array | null;
  /** Calls create_share as the signed-in user. */
  createShareRecord: (record: ShareRecord) => Promise<CreateShareRecordResult>;
};

export type CreateShareOutcome =
  { ok: true; result: CreateShareResult } | { ok: false; status: number; error: CreateShareError };

const STATUS: Record<CreateShareError, number> = {
  SHARING_UNAVAILABLE: 503,
  AUTH_REQUIRED: 401,
  INVALID_SHARE: 400,
  PAYLOAD_TOO_LARGE: 413,
  NOT_FOUND: 404,
  SHARE_QUOTA: 429,
  SHARE_CONFLICT: 409,
};

const NONCE_BYTES = 24;
const TAG_BYTES = 16;
// A sealed 32-byte SDEK: nonce, 32 bytes of ciphertext, the tag.
const WRAPPED_SDEK_BYTES = NONCE_BYTES + 32 + TAG_BYTES;
// A sealed address of 1 to 254 bytes, under the same envelope layout.
const MIN_RECIPIENT_CT_BYTES = NONCE_BYTES + 1 + TAG_BYTES;
const MAX_RECIPIENT_CT_BYTES = NONCE_BYTES + 254 + TAG_BYTES;

const fail = (error: CreateShareError): CreateShareOutcome => ({
  ok: false,
  status: STATUS[error],
  error,
});

async function bytes(value: string): Promise<Uint8Array | null> {
  try {
    return await fromB64url(value);
  } catch {
    return null;
  }
}

function withinBounds(input: CreateShareInput, secretIds: string[]): boolean {
  return (
    input.expiresInHours >= 1 &&
    input.expiresInHours <= SHARE_MAX_EXPIRY_HOURS &&
    input.maxViews >= 1 &&
    input.maxViews <= SHARE_MAX_VIEWS &&
    secretIds.length >= 1 &&
    secretIds.length <= SHARE_MAX_ITEMS &&
    secretIds.length === input.secretIds.length &&
    // The recipient rebuilds this AAD from the share id, so the payload must name it.
    input.payload.aad === AAD.share(input.shareId)
  );
}

/**
 * The server half of creating a share (sharing protocol section 3, steps 5 and 6). The input
 * has passed the contract. This refuses what it can cheaply and with a precise code (byte
 * lengths, bounds, the payload bound to this share id, a missing pepper), computes the blind
 * index, and hands the row to create_share, which enforces ownership, the quota and every cap
 * again where a direct database call cannot skip them. The owner is userId, from the session.
 */
export async function createShare(
  deps: CreateShareDeps,
  userId: string,
  input: CreateShareInput,
): Promise<CreateShareOutcome> {
  if (!deps.pepper) return fail('SHARING_UNAVAILABLE');

  const secretIds = [...new Set(input.secretIds.map((id) => id.toLowerCase()))];
  if (!withinBounds(input, secretIds)) return fail('INVALID_SHARE');

  const [tokenHash, nonce, ciphertext, wrappedSdek, recipient] = await Promise.all([
    bytes(input.tokenHash),
    bytes(input.payload.n),
    bytes(input.payload.ct),
    bytes(input.wrappedSdek),
    bytes(input.recipientCiphertext),
  ]);
  const salt = input.passphraseSalt === null ? null : await bytes(input.passphraseSalt);
  if (!tokenHash || !nonce || !ciphertext || !wrappedSdek || !recipient) {
    return fail('INVALID_SHARE');
  }
  if (ciphertext.byteLength > SHARE_MAX_CIPHERTEXT_BYTES) return fail('PAYLOAD_TOO_LARGE');
  if (
    tokenHash.byteLength !== 32 ||
    nonce.byteLength !== NONCE_BYTES ||
    ciphertext.byteLength <= TAG_BYTES ||
    wrappedSdek.byteLength !== WRAPPED_SDEK_BYTES ||
    recipient.byteLength < MIN_RECIPIENT_CT_BYTES ||
    recipient.byteLength > MAX_RECIPIENT_CT_BYTES ||
    (input.passphraseSalt !== null && salt?.byteLength !== 16)
  ) {
    return fail('INVALID_SHARE');
  }

  const written = await deps.createShareRecord({
    id: input.shareId,
    token_hash: tokenHash,
    payload_ciphertext: ciphertext,
    payload_nonce: nonce,
    wrapped_sdek: wrappedSdek,
    passphrase_salt: salt,
    recipient_blind_index: await recipientBlindIndex(deps.pepper, userId, input.recipientEmail),
    recipient_ciphertext: recipient,
    secret_ids: secretIds,
    expires_in_hours: input.expiresInHours,
    max_views: input.maxViews,
  });
  if (!written.ok) return fail(written.error);
  return { ok: true, result: { shareId: input.shareId, expiresAt: written.expiresAt } };
}
