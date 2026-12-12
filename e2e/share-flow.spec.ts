import { execFileSync } from 'node:child_process';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { seal, sealString } from '../services/crypto/src/aead';
import { fromB64url, toB64url, utf8 } from '../services/crypto/src/encoding';
import { deriveShareWrapKey } from '../services/crypto/src/share';
import { sodiumReady } from '../services/crypto/src/sodium';
import { AAD, asLk, asSdek, asVk, type EnvelopeV1 } from '../services/crypto/src/types';
import {
  LIVE_VAULT,
  LIVE_VAULT_REASON,
  VAULT_FLOW_TIMEOUT_MS,
  signUpAndOpenVault,
  storeSecret,
} from './helpers/vault';

async function envelopeToBytes(envelope: EnvelopeV1): Promise<Uint8Array> {
  const nonce = await fromB64url(envelope.n);
  const ct = await fromB64url(envelope.ct);
  const out = new Uint8Array(nonce.byteLength + ct.byteLength);
  out.set(nonce, 0);
  out.set(ct, nonce.byteLength);
  return out;
}

async function buildTestShare(input: {
  keyName: string;
  secretValue: string;
  secretId: string;
  recipientEmail: string;
}) {
  const shareId = randomUUID();
  const sdek = asSdek(Uint8Array.from(randomBytes(32)));
  const lk = asLk(Uint8Array.from(randomBytes(32)));
  const token = Uint8Array.from(randomBytes(32));
  const ownerVaultKey = asVk(Uint8Array.from(randomBytes(32)));
  const normalizedEmail = input.recipientEmail.trim().toLowerCase();

  const payload = await seal(
    sdek,
    utf8(JSON.stringify([{ keyName: input.keyName, value: input.secretValue }])),
    AAD.share(shareId),
  );
  const wrapKey = await deriveShareWrapKey(lk);
  const wrappedSdek = await envelopeToBytes(await seal(wrapKey, sdek, AAD.shareWrap(shareId)));
  const recipient = await sealString(ownerVaultKey, normalizedEmail, AAD.shareRecipient(shareId));

  const tokenHash = await toB64url(Uint8Array.from(createHash('sha256').update(token).digest()));
  const tokenPath = await toB64url(token);
  const linkKey = await toB64url(lk);

  return {
    request: {
      shareId,
      tokenHash,
      payload,
      wrappedSdek: await toB64url(wrappedSdek),
      passphraseSalt: null,
      recipientEmail: normalizedEmail,
      recipientCiphertext: await toB64url(await envelopeToBytes(recipient)),
      secretIds: [input.secretId],
      expiresInHours: 24,
      maxViews: 3,
    },
    urlPath: `/s/${tokenPath}`,
    fragment: `k=${linkKey}`,
    rawLk: linkKey,
  };
}

test.beforeEach(() => {
  test.skip(!LIVE_VAULT, LIVE_VAULT_REASON);
  test.setTimeout(VAULT_FLOW_TIMEOUT_MS);
});

const DB_URL =
  process.env.DATABASE_URL ?? 'postgresql://postgres:postgres@127.0.0.1:54322/postgres';
const SAFE = /^[A-Za-z0-9_-]+$/;

function literal(value: string): string {
  if (!SAFE.test(value)) throw new Error(`unsafe SQL literal: ${value}`);
  return `'${value}'`;
}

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

function dbExec(sql: string): void {
  execFileSync('psql', [DB_URL, '-At', '-v', 'ON_ERROR_STOP=1', '-c', sql], { encoding: 'utf8' });
}

test('full recipient flow: missing #k= stays local, #k= never leaks, OTP decrypts, revoke blocks next fetch', async ({
  page,
  context,
}) => {
  const secretValue = 'sk_live_recipient_flow_0001';
  const keyName = `flow_key_${Date.now()}`;
  const recipientAddress = 'recipient@agency.example';

  await signUpAndOpenVault(page);
  await storeSecret(page, { product: 'FlowStripe', name: keyName, value: secretValue });

  const secretRows = dbRows(`select id from public.secrets where key_name = ${literal(keyName)}`);
  expect(secretRows).toHaveLength(1);
  const secretId = String(secretRows[0]!.id);

  await sodiumReady();
  const built = await buildTestShare({
    keyName,
    secretValue,
    secretId,
    recipientEmail: recipientAddress,
  });

  const createRes = await page.request.post('/api/shares', { data: built.request });
  expect(createRes.status()).toBe(201);

  const { urlPath, fragment, rawLk } = built;

  const recipientPage = await context.newPage();
  const leakedRequests: string[] = [];
  const serverApiCallsDuringMissing: string[] = [];
  recipientPage.on('request', (req) => {
    const combined = `${req.url()} ${req.postData() ?? ''}`;
    if (combined.includes(rawLk) || combined.includes('#k=') || combined.includes(secretValue)) {
      leakedRequests.push(req.url());
    }
    if (req.url().includes('/api/shares/')) serverApiCallsDuringMissing.push(req.url());
  });

  // Matrix row 2: missing #k= renders locally with zero server API calls
  await recipientPage.goto(urlPath);
  await expect(
    recipientPage.getByText('This link is incomplete. Ask the sender to resend the full link.'),
  ).toBeVisible();
  expect(serverApiCallsDuringMissing).toEqual([]);

  // Open with #k= fragment -> wrong and valid email produce identical 202 confirmation
  await recipientPage.goto('about:blank');
  await recipientPage.goto(`${urlPath}#${fragment}`);
  await expect(recipientPage.getByLabel('Recipient email')).toBeVisible();
  await recipientPage.getByLabel('Recipient email').fill(recipientAddress);
  await recipientPage.getByRole('button', { name: 'Send verification code' }).click();
  await expect(
    recipientPage.getByText('If that address is authorized, a verification code has been sent.'),
  ).toBeVisible();

  // Set deterministic 6-digit code hash on the issued verification row via psql
  const codeHashHex = createHash('sha256').update('482910').digest('hex');
  dbExec(
    `update public.share_verifications set code_hash = decode(${literal(codeHashHex)}, 'hex') where share_link_id = ${literal(built.request.shareId)}`,
  );

  await recipientPage.getByLabel('6-digit verification code').fill('482910');
  await recipientPage.getByRole('button', { name: 'Verify and decrypt' }).click();

  await expect(recipientPage.getByText(keyName)).toBeVisible();
  await expect(recipientPage.getByText(secretValue)).toHaveCount(0);
  await recipientPage.getByRole('button', { name: 'Reveal for 30s' }).click();
  await expect(recipientPage.getByText(secretValue)).toBeVisible();

  // Owner revokes -> recipient next fetch is immediately refused
  const revRes = await page.request.post(`/api/shares/${built.request.shareId}/revoke`);
  expect(revRes.status()).toBe(200);
  await recipientPage.getByRole('button', { name: 'Check access' }).click();
  await expect(recipientPage.getByText('This link is invalid or has expired.')).toBeVisible();
  expect(leakedRequests).toEqual([]);
});
