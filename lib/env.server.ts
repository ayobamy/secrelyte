import 'server-only';
import { z } from 'zod';
import { getClientEnv, type ClientEnv } from '@/lib/env';

/**
 * Server env surface. `server-only` makes an import from a client component a build error,
 * which is what stops these secret names from reaching a client chunk.
 */
export const serverEnvSchema = z.object({
  SUPABASE_SECRET_KEY: z.string().startsWith('sb_secret_'),
  ANTHROPIC_API_KEY: z.string().startsWith('sk-ant-').optional(),
  RESEND_API_KEY: z.string().startsWith('re_').optional(),
  RESEND_FROM_EMAIL: z.string().min(1).optional(),
  RESEND_WEBHOOK_SECRET: z.string().min(1).optional(),
  SHARE_SESSION_SECRET: z
    .string()
    .length(64)
    .regex(/^[0-9a-fA-F]+$/, 'must be 32 bytes hex')
    .optional(),
  EMAIL_BLIND_INDEX_PEPPER: z
    .string()
    .length(64)
    .regex(/^[0-9a-fA-F]+$/, 'must be 32 bytes hex')
    .optional(),
  UPSTASH_REDIS_REST_URL: z.string().url().optional(),
  UPSTASH_REDIS_REST_TOKEN: z.string().min(1).optional(),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;
export type AppEnv = ServerEnv & ClientEnv;

export const supabaseAdminEnvSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.string().url(),
  SUPABASE_SECRET_KEY: z.string().startsWith('sb_secret_'),
});
export type SupabaseAdminEnv = z.infer<typeof supabaseAdminEnvSchema>;

/** URL + secret key only. Signup must not parse Phase 4 peppers. */
export function getSupabaseAdminEnv(): SupabaseAdminEnv {
  return supabaseAdminEnvSchema.parse({
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    SUPABASE_SECRET_KEY: process.env.SUPABASE_SECRET_KEY,
  });
}

/**
 * The blind-index pepper as bytes, or null when it is not set (sharing then refuses to create
 * shares). A value that is set but malformed throws: a typo must not silently turn sharing off
 * or, worse, index with a different key than the one already stored.
 */
export function getBlindIndexPepper(): Uint8Array | null {
  const { EMAIL_BLIND_INDEX_PEPPER: hex } = serverEnvSchema
    .pick({ EMAIL_BLIND_INDEX_PEPPER: true })
    .parse({ EMAIL_BLIND_INDEX_PEPPER: process.env.EMAIL_BLIND_INDEX_PEPPER || undefined });
  return hex ? Uint8Array.from(Buffer.from(hex, 'hex')) : null;
}

/**
 * 32-byte HMAC signing secret for single-link share session cookies, or null when unset.
 * Malformed hex throws rather than falling back to a predictable signing key.
 */
export function getShareSessionSecret(): Uint8Array | null {
  const { SHARE_SESSION_SECRET: hex } = serverEnvSchema
    .pick({ SHARE_SESSION_SECRET: true })
    .parse({ SHARE_SESSION_SECRET: process.env.SHARE_SESSION_SECRET || undefined });
  return hex ? Uint8Array.from(Buffer.from(hex, 'hex')) : null;
}

export type ResendConfig = {
  apiKey: string;
  from: string;
};

/** Returns Resend configuration when RESEND_API_KEY is configured, otherwise null. */
export function getResendConfig(): ResendConfig | null {
  const parsed = serverEnvSchema.pick({ RESEND_API_KEY: true, RESEND_FROM_EMAIL: true }).parse({
    RESEND_API_KEY: process.env.RESEND_API_KEY || undefined,
    RESEND_FROM_EMAIL: process.env.RESEND_FROM_EMAIL || undefined,
  });
  if (!parsed.RESEND_API_KEY) return null;
  return {
    apiKey: parsed.RESEND_API_KEY,
    from: parsed.RESEND_FROM_EMAIL ?? 'Secrelyte <noreply@secrelyte.com>',
  };
}

export type UpstashConfig = {
  url: string;
  restToken: string;
};

/** Returns Upstash Redis REST config when both env vars are set, null when neither is set. */
export function getUpstashConfig(): UpstashConfig | null {
  const parsed = serverEnvSchema
    .pick({ UPSTASH_REDIS_REST_URL: true, UPSTASH_REDIS_REST_TOKEN: true })
    .parse({
      UPSTASH_REDIS_REST_URL: process.env.UPSTASH_REDIS_REST_URL || undefined,
      UPSTASH_REDIS_REST_TOKEN: process.env.UPSTASH_REDIS_REST_TOKEN || undefined,
    });
  if (!parsed.UPSTASH_REDIS_REST_URL && !parsed.UPSTASH_REDIS_REST_TOKEN) return null;
  if (!parsed.UPSTASH_REDIS_REST_URL || !parsed.UPSTASH_REDIS_REST_TOKEN) {
    throw new Error('Both UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN must be set');
  }
  return {
    url: parsed.UPSTASH_REDIS_REST_URL,
    restToken: parsed.UPSTASH_REDIS_REST_TOKEN,
  };
}

export function getServerEnv(): AppEnv {
  const client = getClientEnv();
  const server = serverEnvSchema.parse({
    SUPABASE_SECRET_KEY: process.env.SUPABASE_SECRET_KEY,
    ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY,
    RESEND_API_KEY: process.env.RESEND_API_KEY,
    RESEND_WEBHOOK_SECRET: process.env.RESEND_WEBHOOK_SECRET,
    SHARE_SESSION_SECRET: process.env.SHARE_SESSION_SECRET,
    EMAIL_BLIND_INDEX_PEPPER: process.env.EMAIL_BLIND_INDEX_PEPPER,
    UPSTASH_REDIS_REST_URL: process.env.UPSTASH_REDIS_REST_URL,
    UPSTASH_REDIS_REST_TOKEN: process.env.UPSTASH_REDIS_REST_TOKEN,
  });
  return { ...server, ...client };
}
