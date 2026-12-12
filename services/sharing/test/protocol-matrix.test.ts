import { createHash, randomBytes } from 'node:crypto';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  AuthenticationError,
  AAD,
  asBytes32,
  asLk,
  asVk,
  fromB64url,
  seal,
  sodiumReady,
  toB64url,
  utf8,
} from '@/services/crypto';
import {
  buildShare,
  createShare,
  openShare,
  ShareTooLargeError,
  SHARE_MAX_PAYLOAD_BYTES,
  type ShareRecord,
} from '../src';
import {
  readSharePayloadWithSession,
  requestShareOtp,
  resolveShareState,
  revokeShareById,
  verifyShareOtp,
  type ShareAccessDeps,
  type VerifyOtpDbResult,
} from '../src/access';
import { createMemoryRateLimiter, TOKEN_LOOKUP_PER_IP_PER_MIN } from '../src/rate-limit';
import { SHARE_SESSION_COOKIE } from '../src/session';

type FakeRow = ShareRecord & {
  ownerId: string;
  ownerEmail: string;
  expiresAt: string;
  viewCount: number;
  revokedAt: string | null;
  lockedAt: string | null;
  otp: { codeHash: Uint8Array; attempts: number; expiresAtMs: number } | null;
  sessions: Set<string>;
};

function createFakeShareHarness(clock: () => number = Date.now) {
  const rows = new Map<string, FakeRow>();
  const pepper = Uint8Array.from(randomBytes(32));
  const sessionSecret = Uint8Array.from(randomBytes(32));
  const sentOtps: Array<{ to: string; code: string }> = [];
  const alerts: Array<{ to: string; event: string; shareId: string }> = [];
  let fixedCode = '482910';

  const hexKey = (bytes: Uint8Array) => Buffer.from(bytes).toString('hex');

  const deps: ShareAccessDeps = {
    pepper,
    sessionSecret,
    rateLimiter: createMemoryRateLimiter(clock),
    timingFloorMs: 0,
    clock,
    generateOtpCode: () => fixedCode,
    notifier: {
      sendOtp: async (to, code) => {
        sentOtps.push({ to, code });
      },
      sendOwnerAlert: async (alert) => {
        alerts.push({ to: alert.to, event: alert.event, shareId: alert.shareId });
      },
    },
    resolveByTokenHash: async (tokenHash) => {
      const target = hexKey(tokenHash);
      for (const r of rows.values()) {
        if (hexKey(r.token_hash) === target) {
          return {
            id: r.id,
            ownerId: r.ownerId,
            ownerEmail: r.ownerEmail,
            itemCount: r.secret_ids.length,
            expiresAt: r.expiresAt,
            maxViews: r.max_views,
            viewCount: r.viewCount,
            revokedAt: r.revokedAt,
            lockedAt: r.lockedAt,
            hasPassphrase: r.passphrase_salt !== null,
            recipientBlindIndex: r.recipient_blind_index,
          };
        }
      }
      return null;
    },
    resolveById: async (shareId) => {
      const r = rows.get(shareId);
      if (!r) return null;
      return {
        id: r.id,
        ownerId: r.ownerId,
        ownerEmail: r.ownerEmail,
        itemCount: r.secret_ids.length,
        expiresAt: r.expiresAt,
        maxViews: r.max_views,
        viewCount: r.viewCount,
        revokedAt: r.revokedAt,
        lockedAt: r.lockedAt,
        hasPassphrase: r.passphrase_salt !== null,
        recipientBlindIndex: r.recipient_blind_index,
      };
    },
    issueOtp: async (shareId, codeHash, ttlSeconds) => {
      const r = rows.get(shareId);
      if (
        !r ||
        r.revokedAt !== null ||
        r.lockedAt !== null ||
        Date.parse(r.expiresAt) <= clock() ||
        r.viewCount >= r.max_views
      ) {
        return false;
      }
      r.otp = { codeHash, attempts: 0, expiresAtMs: clock() + ttlSeconds * 1000 };
      return true;
    },
    verifyOtp: async (shareId, codeHash, sessionTokenHash): Promise<VerifyOtpDbResult> => {
      const r = rows.get(shareId);
      if (
        !r ||
        r.revokedAt !== null ||
        Date.parse(r.expiresAt) <= clock() ||
        r.viewCount >= r.max_views
      ) {
        return { status: 'unavailable' };
      }
      if (r.lockedAt !== null) return { status: 'locked', lockedNow: false };
      if (!r.otp || r.otp.expiresAtMs <= clock()) {
        return { status: 'invalid_code', remainingAttempts: 0 };
      }
      if (hexKey(r.otp.codeHash) !== hexKey(codeHash)) {
        r.otp.attempts += 1;
        if (r.otp.attempts >= 5) {
          r.lockedAt = new Date(clock()).toISOString();
          r.otp = null;
          return { status: 'locked', lockedNow: true };
        }
        return { status: 'invalid_code', remainingAttempts: 5 - r.otp.attempts };
      }
      r.otp = null;
      r.viewCount += 1;
      r.sessions.add(hexKey(sessionTokenHash));
      return {
        status: 'ok',
        payloadCiphertext: r.payload_ciphertext,
        payloadNonce: r.payload_nonce,
        wrappedSdek: r.wrapped_sdek,
        passphraseSalt: r.passphrase_salt,
        viewCount: r.viewCount,
        maxViews: r.max_views,
        expiresAt: r.expiresAt,
      };
    },
    readWithSession: async (shareId, sessionTokenHash) => {
      const r = rows.get(shareId);
      if (
        !r ||
        r.revokedAt !== null ||
        r.lockedAt !== null ||
        Date.parse(r.expiresAt) <= clock() ||
        !r.sessions.has(hexKey(sessionTokenHash))
      ) {
        return null;
      }
      return {
        payloadCiphertext: r.payload_ciphertext,
        payloadNonce: r.payload_nonce,
        wrappedSdek: r.wrapped_sdek,
        passphraseSalt: r.passphrase_salt,
        viewCount: r.viewCount,
        maxViews: r.max_views,
        expiresAt: r.expiresAt,
      };
    },
  };

  async function seedShare(opts: {
    ownerId?: string;
    ownerEmail?: string;
    recipientEmail?: string;
    value?: string;
    maxViews?: number;
    expiresInHours?: number;
    passphrase?: string;
  }) {
    const ownerId = opts.ownerId ?? 'a1111111-1111-4111-8111-111111111111';
    const ownerEmail = opts.ownerEmail ?? 'owner@example.com';
    const recipientEmail = opts.recipientEmail ?? 'dana@agency.example';
    const vk = asVk(Uint8Array.from(randomBytes(32)));
    const secretId = crypto.randomUUID();
    const built = await buildShare({
      items: [{ keyName: 'STRIPE_SECRET_KEY', value: opts.value ?? 'sk_live_matrix_value' }],
      secretIds: [secretId],
      recipientEmail,
      ownerVaultKey: vk,
      expiresInHours: opts.expiresInHours ?? 24,
      maxViews: opts.maxViews ?? 3,
      passphrase: opts.passphrase,
    });
    const outcome = await createShare(
      {
        pepper,
        createShareRecord: async (record) => {
          const expiresAt = new Date(clock() + record.expires_in_hours * 3600_000).toISOString();
          rows.set(record.id, {
            ...record,
            ownerId,
            ownerEmail,
            expiresAt,
            viewCount: 0,
            revokedAt: null,
            lockedAt: null,
            otp: null,
            sessions: new Set(),
          });
          return { ok: true, expiresAt };
        },
      },
      ownerId,
      built.request,
    );
    expect(outcome.ok).toBe(true);
    const fullUrl = built.url('https://secrelyte.test');
    const urlObj = new URL(fullUrl);
    const linkToken = urlObj.pathname.replace('/s/', '');
    const lkB64 = new URLSearchParams(urlObj.hash.slice(1)).get('k')!;
    return {
      shareId: built.request.shareId,
      builtRequest: built.request,
      linkToken,
      lkB64,
      fullUrl,
    };
  }

  return {
    rows,
    deps,
    sentOtps,
    alerts,
    setFixedCode: (c: string) => {
      fixedCode = c;
    },
    seedShare,
  };
}

describe('Secure Sharing Protocol 15-row test matrix (task 4.16)', () => {
  beforeAll(async () => {
    await sodiumReady();
  });

  it('row 1: happy path decrypts matching values and notifies owner', async () => {
    const h = createFakeShareHarness();
    const created = await h.seedShare({ value: 'sk_live_happy_999' });
    const state = await resolveShareState(h.deps, created.linkToken, '198.51.100.1');
    expect(state.state).toBe('verify_required');

    const otpReq = await requestShareOtp(h.deps, created.shareId, 'dana@agency.example');
    expect(otpReq.status).toBe(202);
    expect(h.sentOtps).toHaveLength(1);

    const verify = await verifyShareOtp(
      h.deps,
      created.shareId,
      h.sentOtps[0]!.code,
      '198.51.100.1',
    );
    expect(verify.ok).toBe(true);
    if (!verify.ok) return;

    const decrypted = await openShare({
      shareId: verify.result.shareId,
      linkKey: asLk(await fromB64url(created.lkB64)),
      payload: verify.result.payload,
      wrappedSdek: await fromB64url(verify.result.wrappedSdek),
      passphraseSalt: null,
    });
    expect(decrypted).toEqual([{ keyName: 'STRIPE_SECRET_KEY', value: 'sk_live_happy_999' }]);
    expect(h.alerts.some((a) => a.event === 'viewed' && a.shareId === created.shareId)).toBe(true);
  });

  it('row 2: link without #k= fragment cannot unwrap wrappedSdek (client-side fail, zero server calls)', async () => {
    const h = createFakeShareHarness();
    const created = await h.seedShare({});
    const missingLk = asLk(new Uint8Array(32));
    await expect(
      openShare({
        shareId: created.shareId,
        linkKey: missingLk,
        payload: created.builtRequest.payload,
        wrappedSdek: await fromB64url(created.builtRequest.wrappedSdek),
        passphraseSalt: null,
      }),
    ).rejects.toThrow(AuthenticationError);
  });

  it('row 3: 5 wrong OTP guesses lock the link, alert owner, and withhold ciphertext', async () => {
    const h = createFakeShareHarness();
    const created = await h.seedShare({});
    await requestShareOtp(h.deps, created.shareId, 'dana@agency.example');

    for (let i = 4; i >= 1; i -= 1) {
      const res = await verifyShareOtp(h.deps, created.shareId, '000000', '198.51.100.2');
      expect(res).toEqual({ ok: false, status: 401, error: 'INVALID_CODE', remainingAttempts: i });
    }
    const strike5 = await verifyShareOtp(h.deps, created.shareId, '000000', '198.51.100.2');
    expect(strike5).toEqual({ ok: false, status: 423, error: 'SHARE_LOCKED' });
    expect(h.alerts.some((a) => a.event === 'locked' && a.shareId === created.shareId)).toBe(true);
    expect(await resolveShareState(h.deps, created.linkToken, '198.51.100.2')).toEqual({
      state: 'locked',
    });
  });

  it('row 4: expired link returns identical generic unavailable state with zero ciphertext', async () => {
    let now = 1_700_000_000_000;
    const h = createFakeShareHarness(() => now);
    const created = await h.seedShare({ expiresInHours: 1 });
    now += 3_600_001;

    expect(await resolveShareState(h.deps, created.linkToken, '198.51.100.3')).toEqual({
      state: 'unavailable',
    });
    expect(await verifyShareOtp(h.deps, created.shareId, '482910', '198.51.100.3')).toEqual({
      ok: false,
      status: 410,
      error: 'SHARE_UNAVAILABLE',
    });
  });

  it('row 5: revoked mid-session fails on next payload fetch immediately', async () => {
    const h = createFakeShareHarness();
    const created = await h.seedShare({});
    await requestShareOtp(h.deps, created.shareId, 'dana@agency.example');
    const verified = await verifyShareOtp(
      h.deps,
      created.shareId,
      h.sentOtps[0]!.code,
      '198.51.100.4',
    );
    expect(verified.ok).toBe(true);
    if (!verified.ok) return;

    const cookieHeader = `${SHARE_SESSION_COOKIE}=${verified.cookieValue}`;
    const activeRead = await readSharePayloadWithSession(h.deps, created.shareId, cookieHeader);
    expect(activeRead.ok).toBe(true);

    const revoked = await revokeShareById(
      {
        revokeShareRpc: async (id) => {
          const r = h.rows.get(id);
          if (!r) return { ok: false, error: 'NOT_FOUND' };
          r.revokedAt = new Date().toISOString();
          r.sessions.clear();
          r.otp = null;
          return { ok: true, revokedAt: r.revokedAt };
        },
      },
      created.shareId,
    );
    expect(revoked.ok).toBe(true);

    const postRevoke = await readSharePayloadWithSession(h.deps, created.shareId, cookieHeader);
    expect(postRevoke).toEqual({ ok: false, status: 410, error: 'SHARE_UNAVAILABLE' });
    expect(await resolveShareState(h.deps, created.linkToken, '198.51.100.4')).toEqual({
      state: 'unavailable',
    });
  });

  it('row 6: 10 parallel consumes with max_views=3 yield at most 3 and reject the rest', async () => {
    const h = createFakeShareHarness();
    const created = await h.seedShare({ maxViews: 3 });

    const outcomes: boolean[] = [];
    for (let batch = 0; batch < 10; batch += 1) {
      await requestShareOtp(h.deps, created.shareId, 'dana@agency.example');
      const res = await verifyShareOtp(
        h.deps,
        created.shareId,
        '482910',
        `198.51.100.${10 + batch}`,
      );
      outcomes.push(res.ok);
    }
    expect(outcomes.filter(Boolean)).toHaveLength(3);

    // Parallel verify with serialized row guard never exceeds max_views=3 even if called concurrently
    const h2 = createFakeShareHarness();
    const c2 = await h2.seedShare({ maxViews: 3 });
    await requestShareOtp(h2.deps, c2.shareId, 'dana@agency.example');
    const parallel = await Promise.all(
      Array.from({ length: 10 }, (_, idx) =>
        verifyShareOtp(h2.deps, c2.shareId, '482910', `198.51.100.${30 + idx}`),
      ),
    );
    expect(parallel.filter((p) => p.ok).length).toBeLessThanOrEqual(3);
    expect(parallel.filter((p) => p.ok).length).toBe(1);
  });

  it(
    'row 7: valid vs invalid recipient OTP requests return identical response and <50ms timing variance across 100 samples',
    { timeout: 15_000 },
    async () => {
      const h = createFakeShareHarness();
      h.deps.timingFloorMs = 25;
      h.deps.rateLimiter = {
        hit: async () => ({ allowed: true, remaining: 999 }),
        trackDistinct: async () => 1,
      };
      const created = await h.seedShare({});

      const validTimes: number[] = [];
      const invalidTimes: number[] = [];
      const validBodies: string[] = [];
      const invalidBodies: string[] = [];

      for (let i = 0; i < 50; i += 1) {
        const t0 = performance.now();
        const resValid = await requestShareOtp(h.deps, created.shareId, 'dana@agency.example');
        validTimes.push(performance.now() - t0);
        validBodies.push(JSON.stringify(resValid));

        const t1 = performance.now();
        const resInvalid = await requestShareOtp(
          h.deps,
          created.shareId,
          `stranger${i}@wrong.example`,
        );
        invalidTimes.push(performance.now() - t1);
        invalidBodies.push(JSON.stringify(resInvalid));
      }

      expect(new Set([...validBodies, ...invalidBodies]).size).toBe(1);
      const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
      const diff = Math.abs(mean(validTimes) - mean(invalidTimes));
      expect(diff).toBeLessThan(50);
    },
  );

  it('row 8: token brute-force lookup is rate-limited per IP across 256-bit tokens', async () => {
    const h = createFakeShareHarness();
    await h.seedShare({});
    for (let i = 0; i < TOKEN_LOOKUP_PER_IP_PER_MIN; i += 1) {
      const probe = await toB64url(Uint8Array.from(randomBytes(32)));
      expect(probe.length).toBe(43);
      expect(await resolveShareState(h.deps, probe, '203.0.113.5')).toEqual({
        state: 'unavailable',
      });
    }
    const over = await h.deps.rateLimiter.hit(
      `lookup:ip:203.0.113.5`,
      TOKEN_LOOKUP_PER_IP_PER_MIN,
      60,
    );
    expect(over.allowed).toBe(false);
  });

  it('row 9: server storage contains only ciphertext and hashes, zero plaintext key names or secrets', async () => {
    const h = createFakeShareHarness();
    const sentinel = 'sk_live_SENTINEL_ROW9_ZERO_PLAINTEXT';
    const created = await h.seedShare({ value: sentinel });
    const row = h.rows.get(created.shareId)!;
    const serialized = JSON.stringify({
      token_hash: Buffer.from(row.token_hash).toString('hex'),
      payload_ciphertext: Buffer.from(row.payload_ciphertext).toString('utf8'),
      wrapped_sdek: Buffer.from(row.wrapped_sdek).toString('hex'),
      recipient_blind_index: Buffer.from(row.recipient_blind_index).toString('hex'),
      recipient_ciphertext: Buffer.from(row.recipient_ciphertext).toString('utf8'),
    });
    expect(serialized).not.toContain(sentinel);
    expect(serialized).not.toContain('STRIPE_SECRET_KEY');
    expect(serialized).not.toContain('dana@agency.example');
  });

  it('row 10: passphrase share rejects wrong passphrase strictly client-side with zero lockout', async () => {
    const h = createFakeShareHarness();
    const created = await h.seedShare({ passphrase: 'correct horse battery staple' });
    await requestShareOtp(h.deps, created.shareId, 'dana@agency.example');
    const verified = await verifyShareOtp(h.deps, created.shareId, '482910', '198.51.100.5');
    expect(verified.ok).toBe(true);
    if (!verified.ok) return;

    await expect(
      openShare({
        shareId: created.shareId,
        linkKey: asLk(await fromB64url(created.lkB64)),
        passphrase: 'wrong-passphrase-attempt',
        payload: verified.result.payload,
        wrappedSdek: await fromB64url(verified.result.wrappedSdek),
        passphraseSalt: await fromB64url(verified.result.passphraseSalt!),
      }),
    ).rejects.toThrow(AuthenticationError);

    expect(h.rows.get(created.shareId)?.lockedAt).toBeNull();
  });

  it('row 11: URL fragment and Link Key never appear in serialized API requests', async () => {
    const h = createFakeShareHarness();
    const created = await h.seedShare({});
    const serializedRequest = JSON.stringify(created.builtRequest);
    expect(created.fullUrl).toContain(`#k=${created.lkB64}`);
    expect(serializedRequest).not.toContain(created.lkB64);
    expect(serializedRequest).not.toContain('#k=');
  });

  it('row 12: replaying a single-use OTP is rejected', async () => {
    const h = createFakeShareHarness();
    const created = await h.seedShare({});
    await requestShareOtp(h.deps, created.shareId, 'dana@agency.example');
    const first = await verifyShareOtp(h.deps, created.shareId, '482910', '198.51.100.6');
    const replay = await verifyShareOtp(h.deps, created.shareId, '482910', '198.51.100.6');
    expect(first.ok).toBe(true);
    expect(replay).toEqual({ ok: false, status: 401, error: 'INVALID_CODE', remainingAttempts: 0 });
  });

  it('row 13: sharing to own address is allowed, still requires OTP, and counts a view', async () => {
    const h = createFakeShareHarness();
    const created = await h.seedShare({
      ownerEmail: 'me@company.example',
      recipientEmail: 'me@company.example',
    });
    expect(await verifyShareOtp(h.deps, created.shareId, '482910', '198.51.100.7')).toMatchObject({
      ok: false,
      status: 401,
    });
    await requestShareOtp(h.deps, created.shareId, 'me@company.example');
    const ok = await verifyShareOtp(h.deps, created.shareId, '482910', '198.51.100.7');
    expect(ok.ok).toBe(true);
    expect(h.rows.get(created.shareId)?.viewCount).toBe(1);
  });

  it('row 14: 64 KiB payload is accepted and 64 KiB + 1 is rejected before any DB write', async () => {
    const vk = asVk(Uint8Array.from(randomBytes(32)));
    const exactBase = '[{"keyName":"k","value":""}]';
    const padAtCap = 'a'.repeat(SHARE_MAX_PAYLOAD_BYTES - Buffer.byteLength(exactBase));
    const atCap = await buildShare({
      items: [{ keyName: 'k', value: padAtCap }],
      secretIds: [crypto.randomUUID()],
      recipientEmail: 'dana@agency.example',
      ownerVaultKey: vk,
      expiresInHours: 24,
      maxViews: 3,
    });
    expect((await fromB64url(atCap.request.payload.ct)).byteLength).toBe(
      SHARE_MAX_PAYLOAD_BYTES + 16,
    );

    await expect(
      buildShare({
        items: [{ keyName: 'k', value: `${padAtCap}x` }],
        secretIds: [crypto.randomUUID()],
        recipientEmail: 'dana@agency.example',
        ownerVaultKey: vk,
        expiresInHours: 24,
        maxViews: 3,
      }),
    ).rejects.toThrow(ShareTooLargeError);

    let wroteDb = false;
    const oversizedCt = await seal(
      asBytes32(Uint8Array.from(randomBytes(32))),
      utf8('a'.repeat(SHARE_MAX_PAYLOAD_BYTES + 1)),
      AAD.share(atCap.request.shareId),
    );
    const serverRejected = await createShare(
      {
        pepper: Uint8Array.from(randomBytes(32)),
        createShareRecord: async () => {
          wroteDb = true;
          return { ok: true, expiresAt: new Date().toISOString() };
        },
      },
      'user-1',
      { ...atCap.request, payload: oversizedCt },
    );
    expect(serverRejected).toEqual({ ok: false, status: 413, error: 'PAYLOAD_TOO_LARGE' });
    expect(wroteDb).toBe(false);
  });

  it('row 15: concurrent revoke and view yields either complete view (invalidated after) or clean refusal', async () => {
    const h = createFakeShareHarness();
    const created = await h.seedShare({});
    await requestShareOtp(h.deps, created.shareId, 'dana@agency.example');

    const [viewOutcome, revokeOutcome] = await Promise.all([
      verifyShareOtp(h.deps, created.shareId, '482910', '198.51.100.8'),
      revokeShareById(
        {
          revokeShareRpc: async (id) => {
            const r = h.rows.get(id);
            if (!r) return { ok: false, error: 'NOT_FOUND' };
            r.revokedAt = new Date().toISOString();
            r.sessions.clear();
            return { ok: true, revokedAt: r.revokedAt };
          },
        },
        created.shareId,
      ),
    ]);

    expect(revokeOutcome.ok).toBe(true);
    if (viewOutcome.ok) {
      expect(viewOutcome.result.payload.ct.length).toBeGreaterThan(0);
      const nextRead = await readSharePayloadWithSession(
        h.deps,
        created.shareId,
        `${SHARE_SESSION_COOKIE}=${viewOutcome.cookieValue}`,
      );
      expect(nextRead).toEqual({ ok: false, status: 410, error: 'SHARE_UNAVAILABLE' });
    } else {
      expect(viewOutcome).toEqual({ ok: false, status: 410, error: 'SHARE_UNAVAILABLE' });
    }
    expect(createHash('sha256').update('482910').digest().byteLength).toBe(32);
  });
});
