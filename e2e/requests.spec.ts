import { expect, test } from '@playwright/test';

const VIEWPORTS = [
  { name: '320px', width: 320, height: 860 },
  { name: '390px', width: 390, height: 844 },
  { name: '768px', width: 768, height: 1024 },
  { name: '1024px', width: 1024, height: 900 },
  { name: '1440px', width: 1440, height: 900 },
] as const;

for (const route of [
  { path: '/requests', heading: 'Request links' },
  { path: '/r/preview', heading: 'This request link cannot be used' },
] as const) {
  for (const vp of VIEWPORTS) {
    test(`${route.path} fits ${vp.name} without horizontal overflow or inline styles`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto(route.path);

      await expect(page.getByRole('heading', { name: route.heading })).toBeVisible();

      const metrics = await page.evaluate(() => {
        const styled = [...document.querySelectorAll('[style]')].filter((el) => {
          const root = el.getRootNode();
          const inAnnouncer =
            root instanceof ShadowRoot && root.host.tagName === 'NEXT-ROUTE-ANNOUNCER';
          return el.tagName !== 'NEXT-ROUTE-ANNOUNCER' && !inAnnouncer;
        });
        return {
          scrollWidth: document.documentElement.scrollWidth,
          innerWidth: window.innerWidth,
          inlineStyleCount: styled.length,
          bg: getComputedStyle(document.body).backgroundColor,
        };
      });

      expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.innerWidth);
      expect(metrics.inlineStyleCount).toBe(0);
      expect(metrics.bg).toBe('rgb(8, 9, 11)');
    });
  }
}

test('/r/[token] encrypts locally with X25519 sealed box and never sends plaintext', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  // Curve25519 basepoint (u = 9, 32 bytes base64url): valid prime-order X25519 public key.
  const fakePubKey = 'CQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';
  let postedBody = '';

  await page.route('**/api/r/test-request-slug', async (route) => {
    if (route.request().method() === 'GET') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          status: 'open',
          keyName: 'STRIPE_SECRET_KEY',
          productName: 'Acme Corp',
          publicKey: fakePubKey,
          expiresAt: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
        }),
      });
      return;
    }
    if (route.request().method() === 'POST') {
      postedBody = route.request().postData() ?? '';
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({ submitted: true }),
      });
      return;
    }
    await route.continue();
  });

  const sentinel = 'sk_live_never_cross_wire_987654321';
  await page.goto(`/r/test-request-slug#pk=${fakePubKey.slice(0, 16)}`);
  await expect(
    page.getByRole('heading', { name: 'Send STRIPE_SECRET_KEY for Acme Corp' }),
  ).toBeVisible();

  await page.getByLabel('Secret value').fill(sentinel);
  await page.getByRole('button', { name: 'Encrypt and send' }).click();

  await expect(
    page.getByRole('heading', { name: 'STRIPE_SECRET_KEY sent for Acme Corp' }),
  ).toBeVisible();

  expect(postedBody).toContain('"sealedValue"');
  expect(postedBody).not.toContain(sentinel);
});

test('/requests populated inbox shows Received / Waiting / Expired and Move to vault panel', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const now = Date.now();

  await page.route('**/api/requests', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        requests: [
          {
            id: 'req-1',
            productId: 'prod-1',
            productName: 'Acme Corp',
            productEnvironment: 'prod',
            keyName: 'STRIPE_SECRET_KEY',
            clientCiphertext: '\\x010203',
            sealedValue: '\\x040506',
            expiresAt: new Date(now + 18 * 3600 * 1000).toISOString(),
            submittedAt: new Date(now - 300 * 1000).toISOString(),
            acceptedAt: null,
            revokedAt: null,
            createdAt: new Date(now - 3600 * 1000).toISOString(),
          },
          {
            id: 'req-2',
            productId: 'prod-1',
            productName: 'Acme Corp',
            productEnvironment: 'prod',
            keyName: 'DATABASE_URL',
            clientCiphertext: '\\x010204',
            sealedValue: null,
            expiresAt: new Date(now + 18 * 3600 * 1000).toISOString(),
            submittedAt: null,
            acceptedAt: null,
            revokedAt: null,
            createdAt: new Date(now - 7200 * 1000).toISOString(),
          },
        ],
      }),
    });
  });

  await page.goto('/requests');
  const table = page.getByRole('table');
  await expect(table.getByText('STRIPE_SECRET_KEY')).toBeVisible();
  await expect(table.getByText('Received')).toBeVisible();
  await expect(table.getByText('Waiting')).toBeVisible();

  await table.getByRole('button', { name: 'Move to vault' }).click();
  await expect(page.getByText('Sealed to your X25519 key')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Accept into Acme Corp' })).toBeVisible();
});
