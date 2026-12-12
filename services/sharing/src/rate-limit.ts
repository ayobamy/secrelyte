export const OTP_SENDS_PER_LINK = 5;
export const OTP_SENDS_PER_ADDRESS_PER_DAY = 20;
export const OTP_VERIFY_PER_IP_PER_10M = 30;
export const OTP_VERIFY_PER_LINK_PER_10M = 20;
export const TOKEN_LOOKUP_PER_IP_PER_MIN = 60;
export const WRONG_EMAIL_ALERT_THRESHOLD = 3;

export type RateLimitResult =
  | { allowed: true; remaining: number }
  | { allowed: false; retryAfterSeconds: number; unavailable?: boolean };

export type RateLimiter = {
  hit: (bucket: string, limit: number, windowSeconds: number) => Promise<RateLimitResult>;
  trackDistinct: (
    bucket: string,
    memberHash: string,
    windowSeconds: number,
  ) => Promise<number | null>;
};

export type UpstashRateLimitConfig = {
  url: string;
  restToken: string;
};

type FetchLike = (input: string, init: RequestInit) => Promise<Response>;

type PipelineEntry = { result?: unknown; error?: unknown };

async function runPipeline(
  config: UpstashRateLimitConfig,
  commands: unknown[][],
  fetchImpl: FetchLike,
): Promise<PipelineEntry[] | null> {
  const endpoint = `${config.url.replace(/\/+$/, '')}/pipeline`;
  try {
    const res = await fetchImpl(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.restToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(commands),
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) return null;
    const parsed: unknown = await res.json();
    if (!Array.isArray(parsed) || parsed.length !== commands.length) return null;
    if (
      parsed.some(
        (item) => typeof item !== 'object' || item === null || ('error' in item && item.error),
      )
    ) {
      return null;
    }
    return parsed as PipelineEntry[];
  } catch {
    return null;
  }
}

/**
 * Upstash REST pipeline limiter. Any transport error, timeout, non-2xx, or malformed reply fails
 * closed with `unavailable: true` so write routes reject rather than allowing unchecked bursts.
 */
export function createUpstashRateLimiter(
  config: UpstashRateLimitConfig,
  fetchImpl: FetchLike = fetch,
): RateLimiter {
  return {
    hit: async (bucket, limit, windowSeconds) => {
      const entries = await runPipeline(
        config,
        [
          ['INCR', bucket],
          ['EXPIRE', bucket, windowSeconds, 'NX'],
          ['TTL', bucket],
        ],
        fetchImpl,
      );
      if (!entries) return { allowed: false, retryAfterSeconds: 30, unavailable: true };
      const count = Number(entries[0]?.result);
      const ttlRaw = Number(entries[2]?.result);
      if (!Number.isFinite(count) || count < 1) {
        return { allowed: false, retryAfterSeconds: 30, unavailable: true };
      }
      if (count > limit) {
        return {
          allowed: false,
          retryAfterSeconds: Number.isFinite(ttlRaw) && ttlRaw > 0 ? ttlRaw : windowSeconds,
        };
      }
      return { allowed: true, remaining: Math.max(0, limit - count) };
    },

    trackDistinct: async (bucket, memberHash, windowSeconds) => {
      const entries = await runPipeline(
        config,
        [
          ['SADD', bucket, memberHash],
          ['EXPIRE', bucket, windowSeconds, 'NX'],
          ['SCARD', bucket],
        ],
        fetchImpl,
      );
      if (!entries) return null;
      const distinct = Number(entries[2]?.result);
      return Number.isFinite(distinct) ? distinct : null;
    },
  };
}

/** Fail-closed fallback used when Redis credentials are not configured in production. */
export function createFailClosedRateLimiter(): RateLimiter {
  return {
    hit: async () => ({ allowed: false, retryAfterSeconds: 60, unavailable: true }),
    trackDistinct: async () => null,
  };
}

/** In-memory limiter strictly for unit tests and local CI E2E harnesses. */
export function createMemoryRateLimiter(clock: () => number = Date.now): RateLimiter {
  const counters = new Map<string, { count: number; expiresAt: number }>();
  const distinctSets = new Map<string, { members: Set<string>; expiresAt: number }>();

  return {
    hit: async (bucket, limit, windowSeconds) => {
      const now = clock();
      const existing = counters.get(bucket);
      if (!existing || existing.expiresAt <= now) {
        counters.set(bucket, { count: 1, expiresAt: now + windowSeconds * 1000 });
        return { allowed: true, remaining: Math.max(0, limit - 1) };
      }
      existing.count += 1;
      if (existing.count > limit) {
        return {
          allowed: false,
          retryAfterSeconds: Math.max(1, Math.ceil((existing.expiresAt - now) / 1000)),
        };
      }
      return { allowed: true, remaining: Math.max(0, limit - existing.count) };
    },

    trackDistinct: async (bucket, memberHash, windowSeconds) => {
      const now = clock();
      const existing = distinctSets.get(bucket);
      if (!existing || existing.expiresAt <= now) {
        const members = new Set([memberHash]);
        distinctSets.set(bucket, { members, expiresAt: now + windowSeconds * 1000 });
        return members.size;
      }
      existing.members.add(memberHash);
      return existing.members.size;
    },
  };
}
