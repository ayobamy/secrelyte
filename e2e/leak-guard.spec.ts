import { expect, test } from '@playwright/test';

const VIEWPORTS = [
  { name: '320px', width: 320, height: 860 },
  { name: '390px', width: 390, height: 844 },
  { name: '768px', width: 768, height: 1024 },
  { name: '1024px', width: 1024, height: 900 },
  { name: '1440px', width: 1440, height: 900 },
] as const;

for (const vp of VIEWPORTS) {
  test(`/leak-guard fits ${vp.name} without horizontal overflow or inline styles`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.goto('/leak-guard');

    await expect(page.getByRole('heading', { name: 'Exact-match leak guard' })).toBeVisible();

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

test('/leak-guard renders Free 1/1 cap, hook setup, and blocked leaks report', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });

  await page.route('**/api/leak-guard', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        plan: 'free',
        projectLimit: 1,
        projects: [
          {
            id: '00000000-0000-4000-8000-000000000001',
            productSlug: 'acme-api',
            keysIndexed: 18,
            gitHookActive: true,
            claudeHookActive: true,
            codexHookActive: true,
            clipboardOptIn: false,
            lastSyncedAt: '2026-12-23T08:00:00.000Z',
          },
        ],
        events: [
          {
            id: '00000000-0000-4000-8000-000000000011',
            projectSlug: 'acme-api',
            sourceSurface: 'Staged git diff (.env.bak)',
            matchedKeyName: 'STRIPE_SECRET_KEY',
            matchHashPrefix: 'a1b2c3d4e5f6',
            actionTaken: 'blocked_commit',
            detectedAt: '2026-12-23T08:19:00.000Z',
          },
          {
            id: '00000000-0000-4000-8000-000000000012',
            projectSlug: 'staging-db',
            sourceSurface: 'Claude Code tool output',
            matchedKeyName: 'DATABASE_URL',
            matchHashPrefix: 'f6e5d4c3b2a1',
            actionTaken: 'redacted_locally',
            detectedAt: '2026-12-22T19:44:00.000Z',
          },
        ],
        blockedThisMonth: 2,
        gitBlockedThisMonth: 1,
        agentBlockedThisMonth: 1,
        totalKeysIndexed: 18,
      }),
    });
  });

  await page.goto('/leak-guard');
  await expect(page.getByText('1 of 1 project guarded on Free (acme-api)')).toBeVisible();
  await expect(page.getByText('18 keys indexed')).toBeVisible();

  await page.getByRole('tab', { name: 'Blocked leaks & report' }).click();
  await expect(page.getByRole('heading', { name: 'Blocked leaks & monthly report' })).toBeVisible();
  await expect(page.getByText('STRIPE_SECRET_KEY').first()).toBeVisible();
  await expect(page.getByText('DATABASE_URL').first()).toBeVisible();
  await expect(page.getByText('100% local')).toBeVisible();
});
