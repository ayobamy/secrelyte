import { expect, test } from '@playwright/test';

const VIEWPORTS = [
  { name: '320px', width: 320, height: 860 },
  { name: '390px', width: 390, height: 844 },
  { name: '768px', width: 768, height: 1024 },
  { name: '1024px', width: 1024, height: 900 },
  { name: '1440px', width: 1440, height: 900 },
] as const;

for (const vp of VIEWPORTS) {
  test(`/billing fits ${vp.name} without horizontal overflow or inline styles`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.goto('/billing');

    await expect(page.getByRole('heading', { name: 'Billing & plan limits' })).toBeVisible();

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

test('/billing renders Free usage caps and honest checkout notice when unconfigured', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });

  await page.route('**/api/billing', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        plan: 'free',
        status: 'active',
        billingInterval: 'monthly',
        currentPeriodEnd: null,
        cancelAtPeriodEnd: false,
        sharesUsedMonth: 5,
        sharesLimit: 5,
        requestsUsedMonth: 2,
        requestsLimit: 2,
        periodResetsAt: '2027-01-01T00:00:00.000Z',
        checkoutConfigured: false,
        portalUrl: null,
      }),
    });
  });

  await page.route('**/api/billing/checkout', async (route) => {
    await route.fulfill({
      status: 503,
      contentType: 'application/json',
      body: JSON.stringify({ error: 'BILLING_PROVIDER_NOT_CONFIGURED' }),
    });
  });

  await page.goto('/billing');
  await expect(page.getByText('2 monthly caps reached')).toBeVisible();
  await expect(page.getByText('5 of 5 used (cap reached)')).toBeVisible();
  await expect(page.getByText('2 of 2 used (cap reached)')).toBeVisible();

  await page.getByRole('button', { name: 'Upgrade to Pro' }).click();
  await expect(
    page.getByText(/Checkout opens once Merchant of Record billing keys are configured/),
  ).toBeVisible();
});
