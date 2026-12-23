import { expect, test } from '@playwright/test';

const VIEWPORTS = [
  { name: '320px', width: 320, height: 860 },
  { name: '390px', width: 390, height: 844 },
  { name: '768px', width: 768, height: 1024 },
  { name: '1024px', width: 1024, height: 900 },
  { name: '1440px', width: 1440, height: 900 },
] as const;

for (const vp of VIEWPORTS) {
  test(`/agents fits ${vp.name} without horizontal overflow or inline styles`, async ({ page }) => {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.goto('/agents');

    await expect(page.getByRole('heading', { name: 'Agent grants', exact: true })).toBeVisible();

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

test('/agents renders active grants, pending approval, and expired mobile state cleanly', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });

  const now = Date.now();
  const futureApproval = new Date(now + 4 * 60_000).toISOString();
  const futureLease = new Date(now + 11 * 60_000).toISOString();
  const pastApproval = new Date(now - 10 * 60_000).toISOString();

  await page.route('**/api/agent-grants', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        activeCount: 1,
        pendingCount: 1,
        grants: [
          {
            id: '00000000-0000-4000-8000-000000000101',
            agentName: 'Claude Code',
            projectSlug: 'acme-api',
            keyNames: ['STRIPE_SECRET_KEY', 'RESEND_API_KEY'],
            status: 'approved',
            leaseMinutes: 15,
            approvalExpiresAt: pastApproval,
            approvedAt: new Date(now - 4 * 60_000).toISOString(),
            leaseExpiresAt: futureLease,
            revokedAt: null,
            approvalSource: 'web',
            createdAt: new Date(now - 5 * 60_000).toISOString(),
          },
          {
            id: '00000000-0000-4000-8000-000000000102',
            agentName: 'Codex CLI',
            projectSlug: 'acme-api',
            keyNames: ['STRIPE_SECRET_KEY', 'RESEND_API_KEY'],
            status: 'pending',
            leaseMinutes: 15,
            approvalExpiresAt: futureApproval,
            approvedAt: null,
            leaseExpiresAt: null,
            revokedAt: null,
            approvalSource: null,
            createdAt: new Date(now - 30_000).toISOString(),
          },
          {
            id: '00000000-0000-4000-8000-000000000103',
            agentName: 'Codex CLI',
            projectSlug: 'staging-db',
            keyNames: ['DATABASE_URL'],
            status: 'expired',
            leaseMinutes: 15,
            approvalExpiresAt: pastApproval,
            approvedAt: null,
            leaseExpiresAt: null,
            revokedAt: null,
            approvalSource: null,
            createdAt: new Date(now - 15 * 60_000).toISOString(),
          },
        ],
      }),
    });
  });

  await page.goto('/agents');
  await expect(page.getByText('Claude Code').first()).toBeVisible();
  await expect(page.getByText('Charge humans, never agents')).toBeVisible();

  await page.getByRole('tab', { name: /Approval & access log/ }).click();
  await expect(page.getByText('Pending grant request · Codex CLI')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Approve for 15m' })).toBeVisible();

  // Expired mobile approval route must disable approval and show zero Approve/Deny controls
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/agents/00000000-0000-4000-8000-000000000103');
  await expect(page.getByText('Request expired · Codex CLI')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Approval unavailable (expired)' })).toBeDisabled();
  await expect(page.getByRole('button', { name: /Approve for/ })).toHaveCount(0);
});
