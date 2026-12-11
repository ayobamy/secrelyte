import { expect, test, type Locator, type Page } from '@playwright/test';
import { HERO_BODY, HERO_HEADLINE } from '../lib/brand/hero-copy';
import { DEMO_SECRET } from '../lib/brand/landing-content';
import { pauseClock } from './helpers/clock';

function isFirstParty(url: string) {
  return (
    url.startsWith('http://127.0.0.1') ||
    url.startsWith('http://localhost') ||
    url.startsWith('data:')
  );
}

/**
 * Opens the home page and waits until React has hydrated, so a click or key press reaches its
 * handler instead of landing on server HTML under load. RevealOnScroll sets .motion-ready on
 * <html> from an effect, which runs only after the root hydrates; with reduced motion it never
 * sets it, and those tests only read the page.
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
 * Scrolls `target` into view and waits for its scroll-reveal to finish, then returns it.
 *
 * Off-screen sections rest 18px low until revealed. Playwright checks an element is stable
 * before scrolling to it, and the scroll then starts the reveal, so a click could land while
 * the element is still sliding up: under parallel load that missed about one click in three.
 * Only CSS transitions are awaited, because the page also runs endless decorative animations
 * that never finish.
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
        `Content Security Policy violation: ${event.violatedDirective} ${event.blockedURI}`,
      );
    });
  });
  return violations;
}

test('home leads with the guarantee, then what to click', async ({ page }) => {
  await gotoHome(page);
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
  await expect(page.getByRole('heading', { level: 1, name: HERO_HEADLINE })).toBeVisible();
  await expect(page.getByRole('main').getByText(HERO_BODY)).toBeVisible();
  await expect(page.getByRole('link', { name: 'Secrelyte', exact: true })).toBeVisible();
  await expect(page.getByText(/AI-powered/i)).toHaveCount(0);

  const hero = page.getByRole('region', { name: HERO_HEADLINE });
  await expect(hero.getByRole('link', { name: 'Create a vault' })).toHaveAttribute(
    'href',
    '/signup',
  );
  // The hero has two actions in the design; Unlock lives in the bar, one click away.
  await expect(
    page.getByRole('banner').getByRole('link', { name: 'Unlock', exact: true }),
  ).toHaveAttribute('href', '/login');
  await expect(hero.getByRole('link', { name: 'See how it works' })).toHaveAttribute(
    'href',
    '#how',
  );
});

test('hero copy is visible with reduced motion, and nothing below it is hidden', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await gotoHome(page);
  await expect(page.getByRole('heading', { level: 1, name: HERO_HEADLINE })).toBeVisible();
  // Scroll reveal must never engage under reduced motion.
  await expect(page.locator('html.motion-ready')).toHaveCount(0);
  const lastReveal = page.locator('[data-reveal]').last();
  await lastReveal.scrollIntoViewIfNeeded();
  await expect(lastReveal).toBeVisible();
  await expect(lastReveal).toHaveCSS('opacity', '1');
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

test('home preview reveals one value from the keyboard and hides it again', async ({ page }) => {
  await gotoHome(page);
  const preview = page.getByRole('figure', { name: /working preview/ });
  await expect(preview.getByText(DEMO_SECRET)).toHaveCount(0);
  const reveal = page.getByRole('button', { name: 'Reveal for 30s' });
  await reveal.focus();
  await page.keyboard.press('Enter');
  await expect(preview.getByText(DEMO_SECRET)).toBeVisible();
  const hide = page.getByRole('button', { name: 'Hide now' });
  await expect(hide).toBeFocused();
  await page.keyboard.press('Space');
  await expect(page.getByRole('button', { name: 'Reveal for 30s' })).toBeVisible();
  await expect(preview.getByText(DEMO_SECRET)).toHaveCount(0);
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

test('home preview remasks at 30s', async ({ page }) => {
  await page.clock.install();
  await gotoHome(page);
  const preview = page.getByRole('figure', { name: /working preview/ });
  await pauseClock(page);
  await page.getByRole('button', { name: 'Reveal for 30s' }).click();
  await expect(preview.getByText(DEMO_SECRET)).toBeVisible();
  await page.clock.runFor(29_000);
  await expect(preview.getByText(DEMO_SECRET)).toBeVisible();
  await page.clock.runFor(1_500);
  await expect(preview.getByText(DEMO_SECRET)).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Reveal for 30s' })).toBeVisible();
});

test('how it works labels every step Live or Next, and the Pick filter works by keyboard', async ({
  page,
}) => {
  await gotoHome(page);
  // Pick and Reveal ship today: their chapter says so and carries no Next label.
  const live = page.getByRole('region', { name: /Pick and reveal\./ });
  await expect(live.getByText(/^Both ship today\./)).toBeVisible();
  for (const label of ['01  Pick', '02  Reveal']) {
    // The phone card and the desktop caption both carry the label; one shows per width.
    await expect(live.getByText(label, { exact: true }).filter({ visible: true })).toHaveCount(1);
  }
  await expect(live.getByText('Next', { exact: true })).toHaveCount(0);

  // Send and Watch are Next: at the chapter and again on each step.
  const next = page.getByRole('region', { name: /Send and watch\./ });
  await expect(
    next.getByText(/^Share links and open alerts are Next, not shipped yet\./),
  ).toBeVisible();
  for (const label of ['03  Send', '04  Watch']) {
    const step = next.getByText(label, { exact: true }).filter({ visible: true });
    await expect(step).toBeVisible();
    await expect(step.locator('xpath=..').getByText('Next', { exact: true })).toBeVisible();
  }
  await expect(next.getByText('Next', { exact: true })).toHaveCount(3);

  // The Pick filter is real: choosing a product lists its keys, each still sealed.
  const filter = live.getByRole('group', { name: 'Filter by product' });
  const postgres = await settled(filter.getByRole('button', { name: 'Postgres' }));
  await postgres.focus();
  await page.keyboard.press('Enter');
  await expect(postgres).toHaveAttribute('aria-pressed', 'true');
  await expect(filter.getByRole('button', { name: 'Stripe' })).toHaveAttribute(
    'aria-pressed',
    'false',
  );
  const keys = live.getByRole('list', { name: 'Keys in Postgres' });
  await expect(keys.getByRole('listitem')).toHaveCount(2);
  await expect(keys.getByText('DATABASE_URL')).toBeVisible();
  await expect(keys.getByText('Sealed')).toBeVisible();
});

test('the assistant section is labelled Next and its confirmation card sends nothing', async ({
  page,
}) => {
  await gotoHome(page);
  const claude = page.getByRole('region', { name: /assistant sees names, never values/ });
  await expect(claude.getByText('Next', { exact: true }).first()).toBeVisible();
  await expect(claude.getByText(/^This part is Next, not live\. When it ships,/)).toBeVisible();
  await (await settled(claude.getByRole('button', { name: 'Confirm share' }))).click();
  await expect(claude.getByText(/nothing was sent/).last()).toBeVisible();
  await expect(claude.getByRole('button', { name: 'Show the card again' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(claude.getByRole('button', { name: 'Cancel' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(claude.getByText('Cancelled. Nothing was sent.').last()).toBeVisible();
});

test('FAQ starts with the first answer open and opens from the keyboard', async ({ page }) => {
  await gotoHome(page);
  const faq = page.getByRole('region', { name: 'Questions, answered plainly.' });
  await expect(faq.getByText(/The server stores ciphertext it cannot open\./)).toBeVisible();
  const second = faq.locator('summary').nth(1);
  await expect(second).toContainText('What is the recovery kit?');
  await (await settled(second)).focus();
  await page.keyboard.press('Enter');
  await expect(faq.getByText(/Twenty-four words \(BIP-39\) in a PDF/)).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(faq.getByText(/Twenty-four words \(BIP-39\) in a PDF/)).toBeHidden();
});

test('on a phone every answer starts closed and the closing buttons share a row', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await gotoHome(page);
  const faq = page.getByRole('region', { name: 'Questions, answered plainly.' });
  await faq.scrollIntoViewIfNeeded();
  await expect(faq.locator('details[open]')).toHaveCount(0);
  await expect(faq.getByText(/The server stores ciphertext it cannot open\./)).toBeHidden();

  const create = page.getByRole('link', { name: 'Create a vault' }).last();
  const unlock = page.getByRole('link', { name: 'Unlock your vault' }).last();
  const [a, b] = [await create.boundingBox(), await unlock.boundingBox()];
  if (!a || !b) throw new Error('closing buttons not rendered');
  // Side by side: the second starts right of the first, on the same row (a wrap drops it 40px+).
  expect(b.x).toBeGreaterThanOrEqual(a.x + a.width);
  expect(Math.abs(a.y - b.y)).toBeLessThan(2);
});

test('home loads with zero CSP violations and zero third-party requests', async ({ page }) => {
  const violations = await watchCsp(page);
  const thirdParty: string[] = [];
  page.on('request', (req) => {
    if (!isFirstParty(req.url())) thirdParty.push(req.url());
  });
  const response = await page.goto('/', { waitUntil: 'networkidle' });
  // style-src has no 'unsafe-inline', so a style attribute in the server HTML is blocked.
  expect(await response?.text()).not.toMatch(/\sstyle="/);
  await page.getByRole('button', { name: 'Reveal for 30s' }).click();
  await page.getByRole('contentinfo').scrollIntoViewIfNeeded();
  await page.waitForLoadState('networkidle');
  // Script-set styles (CSSOM) are allowed by CSP. Only Next's route announcer uses one: the
  // host element and the live region inside its shadow root, which this locator pierces.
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
  expect(violations).toEqual([]);
  expect(thirdParty).toEqual([]);
});

for (const width of [390, 360]) {
  test(`home neither scrolls sideways nor clips content at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await gotoHome(page);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBe(0);
    // Clipped content: an in-flow, visible element that extends past the edge of an ancestor
    // which hides overflow. Excluded on purpose: one-line ellipsis truncation, sr-only text,
    // and absolutely positioned decoration. Every tab panel is checked, inactive ones too.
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
    await expect(
      page.getByRole('banner').getByRole('link', { name: /Create a vault/ }),
    ).toBeVisible();
  });
}

test('the landing is dark and the app screens stay light', async ({ page }) => {
  await page.goto('/');
  // --l-canvas, applied only under .landing.
  await expect(page.locator('.landing')).toHaveCSS('background-color', 'rgb(8, 9, 11)');
  await page.goto('/login');
  await expect(page.locator('.landing')).toHaveCount(0);
  // --base, the light page every app screen sits on.
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(252, 252, 253)');
});

test('the mobile header reaches every section', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await gotoHome(page);
  const sections = page.getByRole('banner').getByRole('navigation', { name: 'Sections' });
  for (const [label, href] of [
    ['How it works', '/#how'],
    ['Security', '/security'],
    ['Limits', '/#limits'],
    ['FAQ', '/#faq'],
  ] as const) {
    await expect(sections.getByRole('link', { name: label })).toBeVisible();
    await expect(sections.getByRole('link', { name: label })).toHaveAttribute('href', href);
  }
});

test('the landing links to /security from the header and from each shortened block', async ({
  page,
}) => {
  await gotoHome(page);
  await expect(
    page.getByRole('banner').getByRole('link', { name: 'Security', exact: true }).first(),
  ).toHaveAttribute('href', '/security');
  const main = page.getByRole('main');
  await expect(
    main.getByRole('link', { name: /How to check each one on \/security/ }),
  ).toHaveAttribute('href', '/security#evidence');
  await expect(main.getByRole('link', { name: /All six limits/ })).toHaveAttribute(
    'href',
    '/security#limits',
  );
  await expect(main.getByRole('link', { name: /All nine answers/ })).toHaveAttribute(
    'href',
    '/security#faq',
  );
  await expect(page.locator('#limits li')).toHaveCount(3);
  await expect(page.locator('#faq summary')).toHaveCount(5);
  await expect(
    page.getByRole('contentinfo').getByRole('link', { name: 'Evidence' }),
  ).toHaveAttribute('href', '/security#evidence');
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
    page.getByRole('heading', { level: 1, name: 'Security, verified in public.' }),
  ).toBeVisible();
  await expect(
    page.getByRole('banner').getByRole('link', { name: 'Security', exact: true }),
  ).toHaveAttribute('aria-current', 'page');

  const limits = page.locator('#limits ol > li');
  await expect(limits).toHaveCount(6);
  const revoke = limits.filter({ hasText: /Revoking a share/ });
  await expect(revoke.getByText('Next', { exact: true })).toBeVisible();

  const evidence = page.locator('#evidence ol > li');
  await expect(evidence).toHaveCount(4);
  await expect(page.locator('#evidence').getByText('Live', { exact: true })).toHaveCount(4);
  await expect(evidence.getByText('Verification step')).toHaveCount(4);
  // Each check links to the file that runs it in the public repo.
  await expect(
    evidence.getByRole('link', { name: /e2e\/no-plaintext-egress\.spec\.ts/ }),
  ).toHaveAttribute(
    'href',
    'https://github.com/ayobamy/secrelyte/blob/main/e2e/no-plaintext-egress.spec.ts',
  );

  // All nine answers are open, each under its own anchor.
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

  await page.getByRole('contentinfo').scrollIntoViewIfNeeded();
  await page.waitForLoadState('networkidle');
  expect(violations).toEqual([]);
  expect(thirdParty).toEqual([]);
});

test('Escape hides a revealed value', async ({ page }) => {
  await gotoHome(page);
  const preview = page.getByRole('figure', { name: /working preview/ });
  await page.getByRole('button', { name: 'Reveal for 30s' }).focus();
  await page.keyboard.press('Enter');
  await expect(preview.getByText(DEMO_SECRET)).toBeVisible();
  await expect(preview.getByText(/Esc hides it now/)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(preview.getByText(DEMO_SECRET)).toHaveCount(0);
});

test('the Next Revoke preview responds without acting', async ({ page }) => {
  await gotoHome(page);
  const next = page.getByRole('region', { name: /Send and watch\./ });
  await (await settled(next.getByRole('button', { name: 'Revoke' }))).click();
  await expect(
    next.getByText('Preview only. Revocation is Next, so nothing changed.').first(),
  ).toBeVisible();
});
