import { execFileSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import {
  LIVE_VAULT,
  LIVE_VAULT_REASON,
  VAULT_FLOW_TIMEOUT_MS,
  signUpAndOpenVault,
  storeSecret,
} from './helpers/vault';

/**
 * POST /api/shares against local Supabase: the real session cookie, row-level security
 * deciding ownership, and the stored row read back with the service key (test matrix row 9).
 *
 * The server cannot check what a ciphertext says (that is the point), so random bytes of the
 * exact shapes the browser sends exercise everything it does check. The real builder, and that
 * its request carries no secret, is tested in services/sharing/test.
 */

test.beforeEach(() => {
  test.skip(!LIVE_VAULT, LIVE_VAULT_REASON);
  test.setTimeout(VAULT_FLOW_TIMEOUT_MS);
});

const VALUE = 'sk_live_share_create_e2e_0001';
const RECIPIENT = 'dana@agency.example';

const DB_URL =
  process.env.DATABASE_URL ?? 'postgresql://postgres:postgres@127.0.0.1:54322/postgres';
const SAFE = /^[A-Za-z0-9_-]+$/;

/**
 * Reads rows straight from the local database, as the other database tests do. The service
 * key cannot: the schema grants it nothing on these tables, by design. Values put into SQL
 * here are test-made ids and names, checked against SAFE first.
 */
function dbRows(sql: string): Record<string, unknown>[] {
  const out = execFileSync(
    'psql',
    [
      DB_URL,
      '-At',
      '-v',
      'ON_ERROR_STOP=1',
      '-c',
      `select coalesce(json_agg(t), '[]') from (${sql}) t`,
    ],
    { encoding: 'utf8' },
  );
  return JSON.parse(out) as Record<string, unknown>[];
}

/** Runs a statement as the database owner: test fixtures only (see dbRows). */
function dbExec(sql: string): void {
  execFileSync('psql', [DB_URL, '-At', '-v', 'ON_ERROR_STOP=1', '-c', sql], { encoding: 'utf8' });
}

function literal(value: string): string {
  if (!SAFE.test(value)) throw new Error(`not a safe SQL literal: ${value}`);
  return `'${value}'`;
}

function storedSecretId(keyName: string): string {
  const rows = dbRows(`select id from public.secrets where key_name = ${literal(keyName)}`);
  expect(rows).toHaveLength(1);
  return String(rows[0]!.id);
}

function ownerOf(secretId: string): string {
  const [row] = dbRows(
    `select p.user_id from public.secrets s join public.products p on p.id = s.product_id where s.id = ${literal(secretId)}`,
  );
  return String(row!.user_id);
}

function shareRow(shareId: string): Record<string, unknown> | undefined {
  return dbRows(`select * from public.shared_links where id = ${literal(shareId)}`)[0];
}

const b64 = (bytes: Uint8Array) => Buffer.from(bytes).toString('base64url');

/** A share request of the shapes buildShare produces, and the token only the browser keeps. */
function share(secretIds: string[], ciphertextBytes = 80) {
  const shareId = crypto.randomUUID();
  const token = randomBytes(32);
  const request = {
    shareId,
    tokenHash: b64(createHash('sha256').update(token).digest()),
    payload: {
      v: 1,
      alg: 'xchacha20poly1305',
      n: b64(randomBytes(24)),
      ct: b64(randomBytes(ciphertextBytes)),
      aad: `share:v1|${shareId}`,
    },
    wrappedSdek: b64(randomBytes(24 + 32 + 16)),
    passphraseSalt: null,
    recipientEmail: RECIPIENT,
    recipientCiphertext: b64(randomBytes(24 + RECIPIENT.length + 16)),
    secretIds,
    expiresInHours: 24,
    maxViews: 3,
  };
  return { request, tokenPath: b64(token) };
}

function post(page: Page, body: unknown, headers: Record<string, string> = {}) {
  return page.request.post('/api/shares', { data: body, headers });
}

function noShareRow(shareId: string): void {
  expect(shareRow(shareId)).toBeUndefined();
}

/** Signs up, stores one secret, and returns its id. */
async function ownerWithSecret(page: Page): Promise<string> {
  await signUpAndOpenVault(page);
  const keyName = `share_key_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  await storeSecret(page, { product: 'Shared', name: keyName, value: VALUE });
  return storedSecretId(keyName);
}

test('a signed-out request is refused', async ({ page }) => {
  const built = share([crypto.randomUUID()]);
  const res = await post(page, built.request);
  expect(res.status()).toBe(401);
  noShareRow(built.request.shareId);
});

test('an owner shares a secret, and the server keeps ciphertext and hashes only', async ({
  page,
}) => {
  const secretId = await ownerWithSecret(page);
  const built = share([secretId]);
  const res = await post(page, built.request);
  expect(res.status()).toBe(201);
  const result = (await res.json()) as { shareId: string; expiresAt: string };
  expect(result.shareId).toBe(built.request.shareId);

  const row = shareRow(result.shareId);
  expect(row).toBeDefined();
  // The owner is the session user, the one whose product holds the secret.
  expect(row!.owner_id).toBe(ownerOf(secretId));
  expect(row!.item_count).toBe(1);
  expect(row!.max_views).toBe(3);

  // Only the token's hash is stored, and the blind index is 32 bytes.
  const tokenHash = createHash('sha256')
    .update(Buffer.from(built.tokenPath, 'base64url'))
    .digest('hex');
  expect(row!.token_hash).toBe(`\\x${tokenHash}`);
  expect(String(row!.recipient_blind_index)).toMatch(/^\\x[0-9a-f]{64}$/);

  // The address reaches the server (to index it and, later, to send the email); the token
  // never does. Neither is stored: not in text, not inside any bytea column.
  const decoded = Object.values(row!)
    .map((v) =>
      typeof v === 'string' && v.startsWith('\\x')
        ? Buffer.from(v.slice(2), 'hex').toString('latin1')
        : String(v),
    )
    .join('|');
  for (const plain of [RECIPIENT, built.tokenPath]) {
    expect(JSON.stringify(row)).not.toContain(plain);
    expect(decoded).not.toContain(plain);
  }
  expect(b64(Buffer.from(String(row!.payload_nonce).slice(2), 'hex'))).toBe(
    built.request.payload.n,
  );
});

test('a secret the caller does not own is refused like one that does not exist', async ({
  page,
  browser,
}) => {
  const othersSecret = await ownerWithSecret(page);

  const intruder = await browser.newContext();
  const intruderPage = await intruder.newPage();
  await signUpAndOpenVault(intruderPage);
  const stolen = share([othersSecret]);
  const missing = share([crypto.randomUUID()]);
  const stolenRes = await post(intruderPage, stolen.request);
  const missingRes = await post(intruderPage, missing.request);
  expect(stolenRes.status()).toBe(404);
  expect(missingRes.status()).toBe(404);
  // Same answer for both: no way to learn whether someone else's secret id exists.
  expect(await stolenRes.json()).toEqual(await missingRes.json());
  noShareRow(stolen.request.shareId);
  await intruder.close();
});

test('a share over the payload cap is refused before anything is written', async ({ page }) => {
  const secretId = await ownerWithSecret(page);
  const built = share([secretId]);
  const over = b64(new Uint8Array(64 * 1024 + 17));
  const res = await post(page, {
    ...built.request,
    payload: { ...built.request.payload, ct: over },
  });
  expect(res.status()).toBe(413);
  expect(await res.json()).toEqual({ error: 'PAYLOAD_TOO_LARGE' });
  noShareRow(built.request.shareId);
});

test('a post from another site, or not as JSON, is refused', async ({ page }) => {
  const secretId = await ownerWithSecret(page);
  const built = share([secretId]);
  const crossSite = await post(page, built.request, { Origin: 'https://attacker.example' });
  expect(crossSite.status()).toBe(403);
  const form = await page.request.post('/api/shares', {
    headers: { 'content-type': 'text/plain' },
    data: JSON.stringify(built.request),
  });
  expect(form.status()).toBe(415);
  // A sandboxed or file page sends the literal Origin "null": refused like any other site.
  const opaque = await post(page, built.request, { Origin: 'null' });
  expect(opaque.status()).toBe(403);
  noShareRow(built.request.shareId);

  // Behind chained proxies the forwarded host is a list; the first entry is the browser's.
  const host = new URL(page.url()).host;
  const proxied = share([secretId]);
  const res = await post(page, proxied.request, {
    Origin: `http://${host}`,
    'x-forwarded-host': `${host}, internal-proxy.example`,
  });
  expect(res.status()).toBe(201);
});

// One stolen id among owned ones used to be the easy miss: a count that only checked for
// "some rows" would pass it.
test('one stolen secret in a list of owned ones is refused', async ({ page, browser }) => {
  const victim = await browser.newContext();
  const victimPage = await victim.newPage();
  const stolen = await ownerWithSecret(victimPage);
  const own = await ownerWithSecret(page);
  const mixed = share([own, stolen]);
  const res = await post(page, mixed.request);
  expect(res.status()).toBe(404);
  expect(await res.json()).toEqual({ error: 'NOT_FOUND' });
  noShareRow(mixed.request.shareId);
  await victim.close();
});

// The quota is enforced by create_share under a per-owner lock, counting the last hour only.
test('the 20th share in an hour is allowed and the 21st is refused', async ({ page }) => {
  const secretId = await ownerWithSecret(page);
  const owner = literal(ownerOf(secretId));
  // 19 shares in the last hour and one from 61 minutes ago, written as the database owner.
  dbExec(`
    insert into public.shared_links (
      owner_id, token_hash, payload_ciphertext, payload_nonce, wrapped_sdek,
      recipient_blind_index, recipient_ciphertext, item_count, created_at, expires_at, max_views
    )
    select ${owner}, extensions.gen_random_bytes(32), extensions.gen_random_bytes(40),
      extensions.gen_random_bytes(24), extensions.gen_random_bytes(72),
      extensions.gen_random_bytes(32), extensions.gen_random_bytes(60), 1,
      now() - case when n = 0 then interval '61 minutes' else interval '5 minutes' end,
      now() + interval '1 hour', 3
    from generate_series(0, 19) as n`);
  const twentieth = share([secretId]);
  expect((await post(page, twentieth.request)).status()).toBe(201);
  const twentyFirst = share([secretId]);
  const res = await post(page, twentyFirst.request);
  expect(res.status()).toBe(429);
  expect(await res.json()).toEqual({ error: 'SHARE_QUOTA' });
  noShareRow(twentyFirst.request.shareId);
});

// Test matrix row 14, through the real route: exactly 64 KiB plus the tag is accepted.
test('a share at the payload cap is accepted, and an oversized body is refused early', async ({
  page,
}) => {
  const secretId = await ownerWithSecret(page);
  const atCap = share([secretId], 64 * 1024 + 16);
  expect((await post(page, atCap.request)).status()).toBe(201);
  expect(shareRow(atCap.request.shareId)).toBeDefined();

  const huge = share([secretId], 120 * 1024);
  const res = await post(page, huge.request);
  expect(res.status()).toBe(413);
  expect(await res.json()).toEqual({ error: 'BODY_TOO_LARGE' });
  noShareRow(huge.request.shareId);
});
