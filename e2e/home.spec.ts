import { expect, test, type Locator, type Page } from '@playwright/test';
import { HERO_BODY, HERO_HEADLINE } from '../lib/brand/hero-copy';
import {
  DEMO_SECRET,
  REPO,
  V53_CLOSING,
  V53_NEXT_WORKFLOWS,
  V53_PRICING,
  V53_PRIVATE_TODAY,
  V53_SECURITY_ARCH,
} from '../lib/brand/landing-content';
import { pauseClock } from './helpers/clock';

function isFirstParty(url: string) {
  return (
    url.startsWith('http://127.0.0.1') ||
    url.startsWith('http://localhost') ||
    url.startsWith('data:')
  );
}

/**
 * Opens `/` and waits until React has hydrated (RevealOnScroll sets `.motion-ready` on `<html>`).
 */
async function gotoHome(page: Page) {
  await page.goto('/');
  await page.waitForFunction(
    () =>
      window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
      document.documentElement.classList.contains('motion-ready'),
  );
}

/**
 * Scrolls `target` into view and waits for its scroll-reveal transition to complete before
 * clicking or focusing it.
 */
async function settled(target: Locator): Promise<Locator> {
  await target.scrollIntoViewIfNeeded();
  await expect
    .poll(() =>
      target.evaluate((el) => {
        if (!document.documentElement.classList.contains('motion-ready')) return true;
        for (
          let n = el.closest('[data-reveal]');
          n;
          n = n.parentElement?.closest('[data-reveal]') ?? null
        ) {
          if (!n.hasAttribute('data-shown')) return false;
        }
        return true;
      }),
    )
    .toBe(true);
  await target.evaluate(() =>
    Promise.allSettled(
      document
        .getAnimations()
        .filter((a) => a instanceof CSSTransition)
        .map((a) => a.finished),
    ),
  );
  return target;
}

/** Collects CSP violations from both the console and the securitypolicyviolation event. */
async function watchCsp(page: Page) {
  const violations: string[] = [];
  page.on('console', (msg) => {
    if (/Content Security Policy/i.test(msg.text())) violations.push(msg.text());
  });
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (event) => {
      console.error(
        `Content Security Policy violation: ${event.violatedDirective} ${event.blockedURI} @ ${event.sourceFile}:${event.lineNumber} [${event.sample}]`,
      );
    });
  });
  return violations;
}

test('home leads with the v5.3 hero, primary CTA, and source link', async ({ page }) => {
  await gotoHome(page);
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
  await expect(page.getByRole('heading', { level: 1, name: HERO_HEADLINE })).toBeVisible();
  await expect(page.getByRole('main').getByText(HERO_BODY)).toBeVisible();
  await expect(
    page.getByRole('banner').getByRole('link', { name: 'Secrelyte', exact: true }),
  ).toBeVisible();
  await expect(page.getByText(/AI-powered/i)).toHaveCount(0);

  const hero = page.getByRole('region', { name: HERO_HEADLINE });
  await expect(hero.getByRole('link', { name: 'Create a free vault' })).toHaveAttribute(
    'href',
    '/signup',
  );
  await expect(hero.getByRole('link', { name: /View source on GitHub/ })).toHaveAttribute(
    'href',
    REPO.href,
  );
  await expect(
    page.getByRole('banner').getByRole('link', { name: 'Unlock', exact: true }),
  ).toHaveAttribute('href', '/login');
  await expect(page.getByRole('banner')).toBeVisible();
  await expect(page.getByRole('main')).toBeVisible();
  await expect(page.getByRole('contentinfo')).toBeVisible();
});

test('hero copy is visible with reduced motion, and nothing below it is hidden', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await gotoHome(page);
  await expect(page.getByRole('heading', { level: 1, name: HERO_HEADLINE })).toBeVisible();
  await expect(page.locator('html.motion-ready')).toHaveCount(0);
  const lastReveal = page.locator('[data-reveal]').last();
  await lastReveal.scrollIntoViewIfNeeded();
  await expect(lastReveal).toBeVisible();
  await expect(lastReveal).toHaveCSS('opacity', '1');
});

test('hero demo hides on Escape, reveals from keyboard, remasks at 30s, and locks', async ({
  page,
}) => {
  await page.clock.install();
  await gotoHome(page);
  const showcase = page.getByRole('figure', { name: /Authentic vault demonstration/ });

  // Starts in the Figma initial revealed preview state at 28s.
  await expect(showcase.getByText(DEMO_SECRET)).toBeVisible();
  await expect(showcase.getByText('28s')).toBeVisible();

  // Escape hides the revealed value at once.
  await page.keyboard.press('Escape');
  await expect(showcase.getByText(DEMO_SECRET)).toHaveCount(0);

  // Reveal via keyboard, then advance Playwright clock to test 30s auto-mask.
  await pauseClock(page);
  const revealBtn = showcase.getByRole('button', { name: 'Reveal 30s' });
  await revealBtn.focus();
  await page.keyboard.press('Enter');
  await expect(showcase.getByText(DEMO_SECRET)).toBeVisible();
  await page.clock.runFor(29_000);
  await expect(showcase.getByText(DEMO_SECRET)).toBeVisible();
  await page.clock.runFor(1_500);
  await expect(showcase.getByText(DEMO_SECRET)).toHaveCount(0);

  // Lock clears to locked state and Reopen restores sealed state.
  await showcase.getByRole('button', { name: 'Lock' }).click();
  await expect(showcase.getByText('Locked', { exact: true })).toBeVisible();
  await showcase.getByRole('button', { name: 'Reopen demo' }).click();
  await expect(showcase.getByText('Locked', { exact: true })).toHaveCount(0);
});

test('private-today switches products and links public CI evidence', async ({ page }) => {
  await gotoHome(page);
  const section = page.getByRole('region', { name: V53_PRIVATE_TODAY.title });
  await expect(section.getByText('STRIPE_SECRET_KEY')).toBeVisible();

  const postgresTab = await settled(section.getByRole('tab', { name: /Postgres/ }));
  await postgresTab.click();
  await expect(postgresTab).toHaveAttribute('aria-selected', 'true');
  await expect(section.getByText('DATABASE_URL')).toBeVisible();

  const resendTab = section.getByRole('tab', { name: /Resend/ });
  await resendTab.click();
  await expect(resendTab).toHaveAttribute('aria-selected', 'true');
  await expect(section.getByText('RESEND_API_KEY')).toBeVisible();

  await expect(
    section.getByRole('link', { name: new RegExp(V53_PRIVATE_TODAY.securityLink) }),
  ).toHaveAttribute('href', '/security');
  await expect(
    section.getByRole('link', { name: 'e2e/no-plaintext-egress.spec.ts' }),
  ).toHaveAttribute('href', `${REPO.blob}e2e/no-plaintext-egress.spec.ts`);
});

test('security architecture and next workflows stay clearly labelled', async ({ page }) => {
  await gotoHome(page);
  const arch = page.getByRole('region', { name: V53_SECURITY_ARCH.title });
  await arch.scrollIntoViewIfNeeded();
  await expect(arch.getByText(V53_SECURITY_ARCH.stages[1].title)).toBeVisible();
  await expect(arch.getByText(V53_SECURITY_ARCH.metadataGroup.title)).toBeVisible();
  await expect(
    arch.getByRole('link', { name: new RegExp(V53_SECURITY_ARCH.linkLabel) }),
  ).toHaveAttribute('href', '/security#evidence');

  const nextSection = page.getByRole('region', { name: V53_NEXT_WORKFLOWS.title });
  await nextSection.scrollIntoViewIfNeeded();
  await expect(nextSection.getByText('Next', { exact: true })).toHaveCount(
    V53_NEXT_WORKFLOWS.items.length,
  );
  for (const item of V53_NEXT_WORKFLOWS.items) {
    await expect(nextSection.getByRole('heading', { name: item.title })).toBeVisible();
  }
});

test('pricing summary toggles Pro annual discount while Studio stays monthly', async ({ page }) => {
  await gotoHome(page);
  const pricing = page.getByRole('region', { name: V53_PRICING.title });
  await pricing.scrollIntoViewIfNeeded();

  await expect(pricing.getByText('$8', { exact: true })).toBeVisible();
  await expect(pricing.getByText('$24', { exact: true })).toBeVisible();

  const annualBtn = await settled(pricing.getByRole('button', { name: /Annual \(Pro -17%\)/ }));
  await annualBtn.click();
  await expect(annualBtn).toHaveAttribute('aria-pressed', 'true');
  await expect(pricing.getByText('$80', { exact: true })).toBeVisible();
  await expect(pricing.getByText('/ year · $6.67/mo')).toBeVisible();
  await expect(pricing.getByText('$24', { exact: true })).toBeVisible();

  const monthlyBtn = pricing.getByRole('button', { name: 'Monthly', exact: true });
  await monthlyBtn.click();
  await expect(monthlyBtn).toHaveAttribute('aria-pressed', 'true');
  await expect(pricing.getByText('$8', { exact: true })).toBeVisible();
});

test('FAQ has 3 answers open-first on desktop, closed on mobile, with light closing panel', async ({
  page,
}) => {
  await gotoHome(page);
  const faq = page.getByRole('region', { name: 'Questions, answered plainly.' });
  await faq.scrollIntoViewIfNeeded();
  await expect(faq.locator('summary')).toHaveCount(3);
  await expect(
    faq.getByText(/No\. Your master password never leaves your browser\./),
  ).toBeVisible();

  const second = faq.locator('summary').nth(1);
  await expect(second).toContainText('lose my password');
  await (await settled(second)).focus();
  await page.keyboard.press('Enter');
  await expect(faq.getByText(/permanently unrecoverable/)).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(faq.getByText(/permanently unrecoverable/)).toBeHidden();

  await expect(faq.getByRole('heading', { name: /Your secrets, in the light\./ })).toBeVisible();
  await expect(faq.getByText(V53_CLOSING.lead)).toBeVisible();
  await expect(faq.getByRole('link', { name: 'Unlock existing vault' })).toHaveAttribute(
    'href',
    '/login',
  );

  // On mobile (390px), all FAQ answers start closed.
  await page.setViewportSize({ width: 390, height: 844 });
  await gotoHome(page);
  const mobileFaq = page.getByRole('region', { name: 'Questions, answered plainly.' });
  await mobileFaq.scrollIntoViewIfNeeded();
  await expect(mobileFaq.locator('details[open]')).toHaveCount(0);
});

test('mobile navigation drawer opens, lists links, and restores focus on Escape', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await gotoHome(page);
  const menuBtn = page.getByRole('banner').getByRole('button', { name: 'Menu', exact: true });
  await menuBtn.click();

  const dialog = page.getByRole('dialog', { name: 'Site navigation' });
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveCSS('background-color', 'rgb(8, 9, 11)');
  const box = await dialog.boundingBox();
  expect(box?.height ?? 0).toBeGreaterThanOrEqual(800);
  await expect(dialog.getByRole('link', { name: /Security & Limits/ })).toHaveAttribute(
    'href',
    '/security',
  );
  await expect(dialog.getByRole('link', { name: /^Pricing/ })).toHaveAttribute('href', '/pricing');
  await expect(dialog.getByRole('link', { name: /GitHub Source/ })).toHaveAttribute(
    'href',
    REPO.href,
  );
  await expect(dialog.getByRole('link', { name: /Legal Hub/ })).toHaveAttribute('href', '/legal');

  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(menuBtn).toBeFocused();
});

test('home loads with zero CSP violations, zero inline styles, zero third-party requests, and fast DCL', async ({
  page,
}) => {
  const violations = await watchCsp(page);
  const thirdParty: string[] = [];
  const consoleErrors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('request', (req) => {
    if (!isFirstParty(req.url())) thirdParty.push(req.url());
  });

  const response = await page.goto('/', { waitUntil: 'networkidle' });
  expect(response?.status()).toBe(200);
  expect(await response?.text()).not.toMatch(/\sstyle="/);

  const dclMs = await page.evaluate(() => {
    const nav = performance.getEntriesByType('navigation')[0] as
      PerformanceNavigationTiming | undefined;
    return nav ? nav.domContentLoadedEventEnd : 0;
  });
  expect(dclMs).toBeLessThan(2000);

  await page.getByRole('contentinfo').scrollIntoViewIfNeeded();
  await page.waitForLoadState('networkidle');

  const styled = await page.locator('[style]').evaluateAll((els) =>
    els
      .filter((el) => {
        const root = el.getRootNode();
        const inAnnouncer =
          root instanceof ShadowRoot && root.host.tagName === 'NEXT-ROUTE-ANNOUNCER';
        return el.tagName !== 'NEXT-ROUTE-ANNOUNCER' && !inAnnouncer;
      })
      .map((el) => `${el.tagName.toLowerCase()} ${el.getAttribute('style')}`),
  );
  expect(styled).toEqual([]);
  expect(consoleErrors).toEqual([]);
  expect(violations).toEqual([]);
  expect(thirdParty).toEqual([]);
});

for (const width of [320, 390, 768, 1280, 1440, 1920]) {
  test(`home neither scrolls sideways nor clips content at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await gotoHome(page);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBe(0);

    const clipped = await page.evaluate(() => {
      const isSrOnly = (el: Element) => el.getBoundingClientRect().width <= 1;
      const hiders = [...document.querySelectorAll('main *')].filter((el) => {
        const style = getComputedStyle(el);
        return (
          ['hidden', 'clip'].includes(style.overflowX) &&
          style.textOverflow !== 'ellipsis' &&
          !isSrOnly(el)
        );
      });
      const found: string[] = [];
      for (const box of hiders) {
        const edge = box.getBoundingClientRect();
        for (const el of box.querySelectorAll('*')) {
          const style = getComputedStyle(el);
          const skip =
            el.closest('[aria-hidden="true"]') !== null ||
            ['absolute', 'fixed'].includes(style.position) ||
            isSrOnly(el) ||
            (el.parentElement && getComputedStyle(el.parentElement).textOverflow === 'ellipsis');
          if (skip) continue;
          const r = el.getBoundingClientRect();
          if (r.width > 0 && (r.right > edge.right + 1 || r.left < edge.left - 1)) {
            found.push(`${el.tagName.toLowerCase()} "${(el.textContent ?? '').slice(0, 30)}"`);
          }
        }
      }
      return found;
    });
    expect(clipped).toEqual([]);
  });
}

test('/pricing toggles Pro annual savings, stays first-party, and fits mobile + desktop', async ({
  page,
}) => {
  const violations = await watchCsp(page);
  const thirdParty: string[] = [];
  page.on('request', (req) => {
    if (!isFirstParty(req.url())) thirdParty.push(req.url());
  });

  const response = await page.goto('/pricing', { waitUntil: 'networkidle' });
  expect(response?.status()).toBe(200);
  expect(await response?.text()).not.toMatch(/\sstyle="/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
  await expect(
    page.getByRole('heading', { level: 1, name: /Charge humans, never agents\./ }),
  ).toBeVisible();
  await expect(page.getByText(/Founding member pre-sale/)).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: 'Team' })).toBeVisible();

  await page.getByRole('button', { name: /Annual \(Pro -17%\)/ }).click();
  await expect(page.getByText('$80', { exact: true })).toBeVisible();

  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBe(0);
  }
  expect(violations).toEqual([]);
  expect(thirdParty).toEqual([]);
});

test('/security shows every limit, answer and check, with their labels, first-party only', async ({
  page,
}) => {
  const violations = await watchCsp(page);
  const thirdParty: string[] = [];
  page.on('request', (req) => {
    if (!isFirstParty(req.url())) thirdParty.push(req.url());
  });

  const response = await page.goto('/security', { waitUntil: 'networkidle' });
  expect(response?.status()).toBe(200);
  expect(await response?.text()).not.toMatch(/\sstyle="/);
  await expect(
    page.getByRole('heading', {
      level: 1,
      name: 'Inspect the code. Verify every security promise.',
    }),
  ).toBeVisible();

  const limits = page.locator('#limits ol > li');
  await expect(limits).toHaveCount(6);
  await expect(page.locator('#limits .tag')).toHaveCount(6);
  const revoke = limits.filter({ hasText: /Revoking a share/ });
  await expect(revoke.getByText('Next', { exact: true })).toBeVisible();

  const evidence = page.locator('#evidence ol > li');
  await expect(evidence).toHaveCount(4);
  await expect(page.locator('#evidence').getByText('Live', { exact: true })).toHaveCount(4);
  await expect(evidence.getByText('Verification step')).toHaveCount(4);
  await expect(
    evidence.getByRole('link', { name: /e2e\/no-plaintext-egress\.spec\.ts/ }),
  ).toHaveAttribute('href', `${REPO.blob}e2e/no-plaintext-egress.spec.ts`);

  const questions = page.locator('#faq ol > li');
  await expect(questions).toHaveCount(9);
  for (const [anchor, topic] of [
    ['share-links', /share a secret/],
    ['ai-assistant', /AI assistant/],
  ] as const) {
    const row = page.locator(`#${anchor}`);
    await expect(row.getByRole('heading', { name: topic })).toBeVisible();
    await expect(row.getByText(/\bNext\b/).first()).toBeVisible();
    await expect(row.getByRole('link', { name: `#${anchor}` })).toHaveAttribute(
      'href',
      `#${anchor}`,
    );
  }

  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBe(0);
  }
  expect(violations).toEqual([]);
  expect(thirdParty).toEqual([]);
});

test('/legal renders Zero-Knowledge Clause, Terms, EU DPA, and Privacy cleanly', async ({
  page,
}) => {
  const violations = await watchCsp(page);
  const thirdParty: string[] = [];
  page.on('request', (req) => {
    if (!isFirstParty(req.url())) thirdParty.push(req.url());
  });

  const response = await page.goto('/legal', { waitUntil: 'networkidle' });
  expect(response?.status()).toBe(200);
  expect(await response?.text()).not.toMatch(/\sstyle="/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
  await expect(page.locator('#zk-clause')).toBeVisible();
  await expect(page.locator('#terms')).toBeVisible();
  await expect(page.locator('#dpa')).toBeVisible();
  await expect(page.locator('#privacy')).toBeVisible();

  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBe(0);
  }
  expect(violations).toEqual([]);
  expect(thirdParty).toEqual([]);
});

test('the landing and app screens both use the dark canvas', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.landing')).toHaveCSS('background-color', 'rgb(8, 9, 11)');
  for (const path of ['/login', '/signup', '/vault', '/s/preview']) {
    await page.goto(path);
    await expect(page.locator('.landing')).toHaveCount(0);
    await expect(page.locator('.app-dark')).toHaveCSS('background-color', 'rgb(8, 9, 11)');
  }
});

test('vault route renders without third-party requests', async ({ page }) => {
  const thirdParty: string[] = [];
  page.on('request', (req) => {
    const url = req.url();
    if (!url.startsWith('http://127.0.0.1') && !url.startsWith('http://localhost')) {
      thirdParty.push(url);
    }
  });
  await page.goto('/vault');
  await expect(page.getByRole('heading', { name: 'Vault' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Unlock' })).toHaveAttribute('href', '/login');
  await expect(page.getByRole('link', { name: 'Create a vault' })).toHaveAttribute(
    'href',
    '/signup',
  );
  await expect(page.getByLabel('Paste a messy block')).toHaveCount(0);
  const extra = thirdParty.filter((url) => !url.includes('supabase.co'));
  expect(extra).toEqual([]);
});

test('locked vault names the current page and stays locked', async ({ page }) => {
  await page.goto('/vault');
  await expect(page.getByRole('heading', { name: 'Vault' })).toBeVisible();
  await expect(page.getByText('Locked. Keys live in memory on this device only.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Unlock' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Create a vault' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Vault', exact: true })).toHaveAttribute(
    'aria-current',
    'page',
  );
});

test('share route stays first-party', async ({ page }) => {
  const thirdParty: string[] = [];
  page.on('request', (req) => {
    const url = req.url();
    if (!url.startsWith('http://127.0.0.1') && !url.startsWith('http://localhost')) {
      thirdParty.push(url);
    }
  });
  await page.goto('/s/preview');
  await expect(page.getByRole('heading', { name: 'Share' })).toBeVisible();
  await expect(page.getByText('Demo link')).toBeVisible();
  await expect(page.getByText('Link previe')).toHaveCount(0);
  expect(thirdParty).toEqual([]);
});
