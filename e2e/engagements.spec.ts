import { expect, test } from '@playwright/test';

const VIEWPORTS = [
  { name: '320px', width: 320, height: 860 },
  { name: '390px', width: 390, height: 844 },
  { name: '768px', width: 768, height: 1024 },
  { name: '1024px', width: 1024, height: 900 },
  { name: '1440px', width: 1440, height: 900 },
] as const;

for (const vp of VIEWPORTS) {
  test(`/engagements fits ${vp.name} without horizontal overflow or inline styles`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.goto('/engagements');

    await expect(page.getByRole('heading', { name: 'Engagements' })).toBeVisible();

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

test('/engagements one-click offboarding and rotation checklist flow', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const now = Date.now();

  await page.route('**/api/engagements', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        engagements: [
          {
            id: '00000000-0000-0000-0000-000000000010',
            name: 'Acme Corp Q4 Launch',
            clientLabel: 'Acme Corp',
            status: 'active',
            endedAt: null,
            createdAt: new Date(now - 86_400 * 1000).toISOString(),
            items: [
              {
                id: '00000000-0000-0000-0000-000000000011',
                itemType: 'share',
                itemId: '00000000-0000-0000-0000-000000000012',
                keyLabel: 'STRIPE_SECRET_KEY',
                providerLabel: 'Stripe',
                rotatedAt: null,
                createdAt: new Date(now - 7200 * 1000).toISOString(),
                viewCount: 1,
                revokedAt: null,
                expiresAt: new Date(now + 86_400 * 1000).toISOString(),
              },
            ],
          },
        ],
      }),
    });
  });

  await page.route('**/api/engagements/00000000-0000-0000-0000-000000000010/end', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        ended: true,
        revokedShares: 1,
        revokedRequests: 0,
        endedAt: new Date().toISOString(),
      }),
    });
  });

  await page.route(
    '**/api/engagements/00000000-0000-0000-0000-000000000010/rotate',
    async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ rotatedAt: new Date().toISOString() }),
      });
    },
  );

  await page.goto('/engagements');
  await expect(page.getByRole('heading', { name: 'Acme Corp Q4 Launch' })).toBeVisible();
  await expect(page.getByText('STRIPE_SECRET_KEY')).toBeVisible();

  await page.getByRole('button', { name: 'End engagement' }).click();
  await page.getByRole('button', { name: 'Confirm offboarding' }).click();

  await expect(page.getByText('Offboarding complete: Acme Corp Q4 Launch')).toBeVisible();
  await expect(page.getByRole('link', { name: /Open Stripe/ })).toBeVisible();

  await page.getByRole('button', { name: 'Mark rotated' }).click();
  await expect(page.getByText('Rotated', { exact: true })).toBeVisible();
});
