import { z } from 'zod';
import { B64Url, Uuid } from './primitives';

export const REQUEST_MAX_EXPIRY_HOURS = 168;
export const REQUEST_MAX_SEALED_BYTES = 65_536;

export const CreateSecretRequestInput = z.object({
  requestId: Uuid,
  productId: Uuid,
  tokenHash: B64Url.max(64),
  keyName: z.string().trim().min(1).max(120),
  clientCiphertext: B64Url.max(6_000),
  publicKey: B64Url.max(64),
  expiresInHours: z.number().int().min(1).max(REQUEST_MAX_EXPIRY_HOURS),
});
export type CreateSecretRequestInput = z.infer<typeof CreateSecretRequestInput>;

export const SubmitSecretRequestInput = z.object({
  sealedValue: B64Url.min(64).max(90_000),
});
export type SubmitSecretRequestInput = z.infer<typeof SubmitSecretRequestInput>;
