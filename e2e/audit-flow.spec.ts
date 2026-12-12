import { execFileSync } from 'node:child_process';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { seal, sealString } from '../services/crypto/src/aead';
import { fromB64url, toB64url, utf8 } from '../services/crypto/src/encoding';
import { deriveShareWrapKey } from '../services/crypto/src/share';
import { sodiumReady } from '../services/crypto/src/sodium';
import { AAD, asLk, asSdek, asVk, type EnvelopeV1 } from '../services/crypto/src/types';
import { verifyAuditChain } from '../services/audit/src/chain';
import {
  LIVE_VAULT,
  LIVE_VAULT_REASON,
  VAULT_FLOW_TIMEOUT_MS,
  signUpAndOpenVault,
  storeSecret,
} from './helpers/vault';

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

  return {
    request: {
      shareId,
      tokenHash: await toB64url(Uint8Array.from(createHash('sha256').update(token).digest())),
      payload,
      wrappedSdek: await toB64url(wrappedSdek),
      passphraseSalt: null,
      recipientEmail: normalizedEmail,
      recipientCiphertext: await toB64url(await envelopeToBytes(recipient)),
      secretIds: [input.secretId],
      expiresInHours: 24,
      maxViews: 3,
    },
    urlPath: `/s/${await toB64url(token)}`,
    fragment: `k=${await toB64url(lk)}`,
  };
}

test('audit timeline verifies hash chain end-to-end across signup, share, verify, revoke, and export', async ({
  page,
  context,
}) => {
  const secretValue = 'sk_live_audit_e2e_secret_987654';
  const keyName = `audit_key_${Date.now()}`;
  const recipientAddress = 'recipient@agency.example';

  await signUpAndOpenVault(page);
  await storeSecret(page, { product: 'AuditStripe', name: keyName, value: secretValue });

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

  const recipientPage = await context.newPage();
  await recipientPage.goto(`${built.urlPath}#${built.fragment}`);
  await recipientPage.getByLabel('Recipient email').fill(recipientAddress);
  await recipientPage.getByRole('button', { name: 'Send verification code' }).click();
  await expect(
    recipientPage.getByText('If that address is authorized, a verification code has been sent.'),
  ).toBeVisible();

  const codeHashHex = createHash('sha256').update('482910').digest('hex');
  dbExec(
    `update public.share_verifications set code_hash = decode(${literal(codeHashHex)}, 'hex') where share_link_id = ${literal(built.request.shareId)}`,
  );
  await recipientPage.getByLabel('6-digit verification code').fill('482910');
  await recipientPage.getByRole('button', { name: 'Verify and decrypt' }).click();
  await expect(recipientPage.getByText(keyName)).toBeVisible();

  const revokeRes = await page.request.post(`/api/shares/${built.request.shareId}/revoke`);
  expect(revokeRes.status()).toBe(200);

  await page.goto('/audit');
  await expect(page.getByText(/Chain verified/)).toBeVisible();
  await expect(page.getByText('Account created').first()).toBeVisible();
  await expect(page.getByText('Share link created').first()).toBeVisible();
  await expect(page.getByText('Verification code sent').first()).toBeVisible();
  await expect(page.getByText('Share decrypted').first()).toBeVisible();
  await expect(page.getByText('Share revoked').first()).toBeVisible();

  const pageText = await page.locator('main').innerText();
  expect(pageText).not.toContain(secretValue);
  expect(pageText).not.toContain(recipientAddress);
  expect(pageText).not.toContain('482910');

  await page.getByRole('button', { name: 'Run integrity check' }).click();
  await expect(page.getByText(/Verified \d+ chained entries cleanly\./)).toBeVisible();

  const exportRes = await page.request.get('/api/audit/export?format=json');
  expect(exportRes.status()).toBe(200);
  const rawExport = await exportRes.text();
  expect(rawExport).not.toContain(secretValue);
  expect(rawExport).not.toContain(recipientAddress);
  expect(rawExport).not.toContain('482910');

  const bundle = JSON.parse(rawExport) as {
    format: string;
    verification: { ok: boolean; headHash: string };
    entries: Parameters<typeof verifyAuditChain>[0];
  };
  expect(bundle.format).toBe('secrelyte-audit-bundle-v1');
  expect(bundle.entries.length).toBeGreaterThanOrEqual(5);
  const offlineCheck = await verifyAuditChain(bundle.entries);
  expect(offlineCheck.ok).toBe(true);
  expect(offlineCheck.headHash).toBe(bundle.verification.headHash);
});
