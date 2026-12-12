import { z } from 'zod';
import { B64Url, Envelope, Uuid } from './primitives';

export const CreateShareInput = z.object({
  // Made in the browser: the payload and the wrapped SDEK are bound to it (AAD), so the
  // server stores the share under the id the ciphertext already names.
  // Lowercase: Postgres stores uuids lowercase, and the recipient rebuilds the AAD from the
  // stored id, so an uppercase id here would seal a share nobody could open.
  shareId: Uuid.regex(/^[0-9a-f-]+$/, 'must be lowercase'),
  tokenHash: B64Url, // SHA-256(token). Never the token
  payload: Envelope,
  wrappedSdek: B64Url, // nonce || ciphertext of the SDEK under the wrap key
  passphraseSalt: B64Url.nullable(),
  // The server computes the blind index with its pepper and never stores this address; it is
  // needed anyway to send the share email. The owner reads it back from recipientCiphertext.
  recipientEmail: z.string().email().max(254),
  recipientCiphertext: B64Url, // nonce || ciphertext, sealed under the owner's vault key
  secretIds: z.array(Uuid).min(1).max(50), // re-authorized server-side
  expiresInHours: z.number().int().min(1).max(720),
  maxViews: z.number().int().min(1).max(20),
});
export type CreateShareInput = z.infer<typeof CreateShareInput>;

export const CreateShareResult = z.object({
  shareId: Uuid,
  expiresAt: z.string().datetime(),
});
export type CreateShareResult = z.infer<typeof CreateShareResult>;

export const ShareState = z.discriminatedUnion('state', [
  z.object({
    state: z.literal('verify_required'),
    shareId: Uuid,
    hasPassphrase: z.boolean(),
    itemCount: z.number().int().min(1).max(50).optional(),
    expiresAt: z.string().datetime().optional(),
  }),
  z.object({ state: z.literal('unavailable') }),
  z.object({ state: z.literal('locked') }),
]);
export type ShareState = z.infer<typeof ShareState>;

export const ShareOtpRequestInput = z.object({
  email: z.string().email().max(254),
});
export type ShareOtpRequestInput = z.infer<typeof ShareOtpRequestInput>;

export const ShareOtpVerifyInput = z.object({
  code: z.string().regex(/^\d{6}$/, 'must be 6 digits'),
});
export type ShareOtpVerifyInput = z.infer<typeof ShareOtpVerifyInput>;

export const SharePayloadResult = z.object({
  shareId: Uuid,
  payload: Envelope,
  wrappedSdek: B64Url,
  passphraseSalt: B64Url.nullable(),
  viewCount: z.number().int().min(1).max(20),
  maxViews: z.number().int().min(1).max(20),
  expiresAt: z.string().datetime(),
});
export type SharePayloadResult = z.infer<typeof SharePayloadResult>;

export const ShareRevokeResult = z.object({
  shareId: Uuid,
  revokedAt: z.string().datetime(),
});
export type ShareRevokeResult = z.infer<typeof ShareRevokeResult>;
