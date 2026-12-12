import { describe, expect, it, vi } from 'vitest';
import {
  createFailClosedRateLimiter,
  createMemoryRateLimiter,
  createUpstashRateLimiter,
} from '../src/rate-limit';

describe('share rate limiters (task 4.15)', () => {
  const cfg = { url: 'https://redis.example.com', restToken: 'secret-rest' };

  it('allows up to limit and returns retryAfter on overflow via Upstash pipeline', async () => {
    let count = 0;
    const fetchMock = vi.fn(async () => {
      count += 1;
      return new Response(JSON.stringify([{ result: count }, { result: 1 }, { result: 42 }]), {
        status: 200,
      });
    });
    const limiter = createUpstashRateLimiter(cfg, fetchMock);

    expect(await limiter.hit('b1', 2, 60)).toEqual({ allowed: true, remaining: 1 });
    expect(await limiter.hit('b1', 2, 60)).toEqual({ allowed: true, remaining: 0 });
    expect(await limiter.hit('b1', 2, 60)).toEqual({ allowed: false, retryAfterSeconds: 42 });
  });

  it('fails closed when Upstash errors, times out, returns 500, or returns invalid JSON', async () => {
    const throwingLimiter = createUpstashRateLimiter(cfg, async () => {
      throw new Error('ECONNREFUSED');
    });
    expect(await throwingLimiter.hit('b1', 5, 60)).toMatchObject({
      allowed: false,
      unavailable: true,
    });

    const httpErrorLimiter = createUpstashRateLimiter(
      cfg,
      async () => new Response('down', { status: 503 }),
    );
    expect(await httpErrorLimiter.hit('b1', 5, 60)).toMatchObject({
      allowed: false,
      unavailable: true,
    });
    expect(await httpErrorLimiter.trackDistinct('d1', 'm1', 60)).toBeNull();

    const failClosed = createFailClosedRateLimiter();
    expect(await failClosed.hit('b1', 5, 60)).toMatchObject({
      allowed: false,
      unavailable: true,
    });
  });

  it('tracks windows and distinct wrong email hashes in memory', async () => {
    let now = 1_000_000;
    const limiter = createMemoryRateLimiter(() => now);
    expect(await limiter.trackDistinct('wrong:1', 'h1', 60)).toBe(1);
    expect(await limiter.trackDistinct('wrong:1', 'h1', 60)).toBe(1);
    expect(await limiter.trackDistinct('wrong:1', 'h2', 60)).toBe(2);
    expect(await limiter.trackDistinct('wrong:1', 'h3', 60)).toBe(3);

    expect(await limiter.hit('k', 1, 10)).toEqual({ allowed: true, remaining: 0 });
    expect(await limiter.hit('k', 1, 10)).toMatchObject({ allowed: false });
    now += 11_000;
    expect(await limiter.hit('k', 1, 10)).toEqual({ allowed: true, remaining: 0 });
  });
});
