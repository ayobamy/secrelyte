import { expect, test } from '@playwright/test';

const VIEWPORTS = [
  { name: '320px', width: 320, height: 860 },
  { name: '390px', width: 390, height: 844 },
  { name: '768px', width: 768, height: 1024 },
  { name: '1024px', width: 1024, height: 900 },
  { name: '1440px', width: 1440, height: 900 },
] as const;

for (const vp of VIEWPORTS) {
  test(`/audit fits ${vp.name} without horizontal overflow or inline styles`, async ({ page }) => {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.goto('/audit');

    // Wait for loading skeleton -> unauthenticated state (when no backend session exists)
    await expect(page.getByRole('heading', { name: 'Hash-chained audit timeline' })).toBeVisible();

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
