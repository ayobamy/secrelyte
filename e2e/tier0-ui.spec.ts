import { expect, test } from '@playwright/test';

const VIEWPORTS = [
  { name: '320px', width: 320, height: 860 },
  { name: '390px', width: 390, height: 844 },
  { name: '768px', width: 768, height: 1024 },
  { name: '1024px', width: 1024, height: 900 },
  { name: '1440px', width: 1440, height: 900 },
] as const;

for (const route of [
  { path: '/shares', heading: 'Share links' },
  { path: '/account', heading: 'Account settings' },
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

test('/shares populated list and two-step revoke flow', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const now = Date.now();
  await page.route('**/api/shares', async (route) => {
    if (route.request().method() === 'GET') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          shares: [
            {
              id: 'share-active-1',
              recipientCiphertext: '\\x010203',
              itemCount: 2,
              expiresAt: new Date(now + 21 * 3600 * 1000).toISOString(),
              maxViews: 3,
              viewCount: 1,
              revokedAt: null,
              lockedAt: null,
              createdAt: new Date(now - 3600 * 1000).toISOString(),
            },
            {
              id: 'share-used-2',
              recipientCiphertext: '\\x010204',
              itemCount: 1,
              expiresAt: new Date(now + 10 * 3600 * 1000).toISOString(),
              maxViews: 3,
              viewCount: 3,
              revokedAt: null,
              lockedAt: null,
              createdAt: new Date(now - 7200 * 1000).toISOString(),
            },
          ],
        }),
      });
      return;
    }
    await route.continue();
  });

  await page.route('**/api/shares/share-active-1/revoke', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ revoked: true }),
    });
  });

  await page.goto('/shares');
  const table = page.getByRole('table');
  await expect(table.getByText('2 secrets')).toBeVisible();
  await expect(table.getByText('Used up')).toBeVisible();

  await table.getByRole('button', { name: 'Revoke' }).click();
  await expect(page.getByRole('heading', { name: 'Revoke active link' })).toBeVisible();
  await page.getByRole('button', { name: 'Revoke now' }).click();
  await expect(page.getByRole('heading', { name: 'Revoke active link' })).toHaveCount(0);
  await expect(table.getByText(/Revoked/)).toBeVisible();
});
