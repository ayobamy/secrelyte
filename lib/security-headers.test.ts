import { describe, expect, it } from 'vitest';
import { buildCsp, gradeHeaders, isStrictPath, securityHeaders } from './security-headers';

describe('isStrictPath', () => {
  it('treats vault, shares, audit, account, and share routes as the no-third-party zone', () => {
    expect(isStrictPath('/vault')).toBe(true);
    expect(isStrictPath('/vault/p/abc')).toBe(true);
    expect(isStrictPath('/shares')).toBe(true);
    expect(isStrictPath('/shares/new')).toBe(true);
    expect(isStrictPath('/requests')).toBe(true);
    expect(isStrictPath('/requests/new')).toBe(true);
    expect(isStrictPath('/engagements')).toBe(true);
    expect(isStrictPath('/engagements/abc')).toBe(true);
    expect(isStrictPath('/agents')).toBe(true);
    expect(isStrictPath('/agents/abc')).toBe(true);
    expect(isStrictPath('/leak-guard')).toBe(true);
    expect(isStrictPath('/leak-guard/events')).toBe(true);
    expect(isStrictPath('/audit')).toBe(true);
    expect(isStrictPath('/audit/export')).toBe(true);
    expect(isStrictPath('/account')).toBe(true);
    expect(isStrictPath('/account/sessions')).toBe(true);
    expect(isStrictPath('/billing')).toBe(true);
    expect(isStrictPath('/billing/invoices')).toBe(true);
    expect(isStrictPath('/s/token')).toBe(true);
    expect(isStrictPath('/r/token')).toBe(true);
    expect(isStrictPath('/login')).toBe(true);
    expect(isStrictPath('/signup')).toBe(true);
    expect(isStrictPath('/')).toBe(false);
  });
});

describe('buildCsp', () => {
  it('starts from default-src none on strict routes', () => {
    const csp = buildCsp({
      nonce: 'abc',
      isDev: false,
      supabaseOrigin: 'https://abcd.supabase.co',
      tier: 'strict',
    });
    expect(csp.startsWith("default-src 'none';")).toBe(true);
    expect(csp).toContain("script-src 'self' 'nonce-abc' 'strict-dynamic'");
    expect(csp).not.toContain('unsafe-inline');
    expect(csp.includes("'unsafe-eval'")).toBe(false);
    expect(csp).toContain('https://abcd.supabase.co');
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("worker-src 'self'");
  });

  // Pinned rather than left to the script-src fallback, whose 'strict-dynamic' has no
  // documented behaviour for workers. See the comment in buildCsp.
  it('pins worker-src for the argon2 module worker on every tier', () => {
    for (const tier of ['strict', 'marketing'] as const) {
      const csp = buildCsp({ nonce: 'abc', isDev: false, supabaseOrigin: null, tier });
      expect(csp, tier).toContain("worker-src 'self'");
    }
  });

  it('allows unsafe-eval only in development', () => {
    const csp = buildCsp({
      nonce: 'abc',
      isDev: true,
      supabaseOrigin: null,
      tier: 'marketing',
    });
    expect(csp).toContain('unsafe-eval');
  });
});

describe('securityHeaders + grade', () => {
  it('grades production vault headers as A against the local checklist', () => {
    const headers = securityHeaders({
      pathname: '/vault',
      nonce: 'n',
      isDev: false,
      isProd: true,
      supabaseOrigin: 'https://abcd.supabase.co',
    });
    expect(headers['Referrer-Policy']).toBe('no-referrer');
    expect(headers['Cache-Control']).toContain('no-store');
    expect(headers['Strict-Transport-Security']).toContain('max-age=63072000');
    expect(gradeHeaders(headers, { requireHsts: true }).grade).toBe('A');
  });

  // Cross-origin isolation on the routes that hold keys. Removing it used to leave every test
  // green; next.config.ts has to send the same header on /_next/static or the Argon2id worker
  // cannot start.
  it('sends COEP require-corp on strict routes in production only', () => {
    const prodStrict = securityHeaders({
      pathname: '/signup',
      nonce: 'n',
      isDev: false,
      isProd: true,
      supabaseOrigin: null,
    });
    expect(prodStrict['Cross-Origin-Embedder-Policy']).toBe('require-corp');
    for (const pathname of ['/vault', '/shares', '/audit', '/account', '/login', '/s/token']) {
      expect(
        securityHeaders({ pathname, nonce: 'n', isDev: false, isProd: true, supabaseOrigin: null })[
          'Cross-Origin-Embedder-Policy'
        ],
        pathname,
      ).toBe('require-corp');
    }
    expect(
      securityHeaders({
        pathname: '/',
        nonce: 'n',
        isDev: false,
        isProd: true,
        supabaseOrigin: null,
      })['Cross-Origin-Embedder-Policy'],
    ).toBeUndefined();
    expect(
      securityHeaders({
        pathname: '/signup',
        nonce: 'n',
        isDev: true,
        isProd: false,
        supabaseOrigin: null,
      })['Cross-Origin-Embedder-Policy'],
    ).toBeUndefined();
  });

  it('omits HSTS on localhost so local HTTPS is not forced', () => {
    const headers = securityHeaders({
      pathname: '/',
      nonce: 'n',
      isDev: true,
      isProd: false,
      supabaseOrigin: null,
    });
    expect(headers['Strict-Transport-Security']).toBeUndefined();
    expect(gradeHeaders(headers, { requireHsts: false }).grade).toBe('A');
  });
});
