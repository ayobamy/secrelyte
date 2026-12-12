import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { AAD, KDF } from '@/services/crypto';
import {
  SHARES_PER_HOUR,
  SHARE_MAX_EXPIRY_HOURS,
  SHARE_MAX_PAYLOAD_BYTES,
  SHARE_MAX_VIEWS,
} from '@/services/sharing';

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return sources(full);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [full] : [];
  });
}

describe('sharing invariants eval', () => {
  // Sharing protocol section 6 and the shared_links table checks agree on these.
  it('keeps the share caps of the protocol', () => {
    expect(SHARE_MAX_EXPIRY_HOURS).toBe(30 * 24);
    expect(SHARE_MAX_VIEWS).toBe(20);
    expect(SHARE_MAX_PAYLOAD_BYTES).toBe(64 * 1024);
    expect(SHARES_PER_HOUR).toBe(20);
  });

  // Cryptography spec section 4: these strings are part of every stored share.
  it('keeps the share key-derivation and AAD strings', () => {
    expect(KDF.shareWrapInfo).toBe('secrelyte:sharewrap:v1');
    expect(KDF.shareWrapPassphraseInfo).toBe('secrelyte:sharewrap:v2');
    expect(AAD.share('s')).toBe('share:v1|s');
    expect(AAD.shareWrap('s')).toBe('share:wrap|s');
    expect(AAD.shareRecipient('s')).toBe('share:recipient|s');
  });

  // The service key would switch row-level security and auth.uid() off; create_share needs both.
  it('creates shares as the signed-in user, through create_share only', () => {
    const route = readFileSync('app/api/shares/route.ts', 'utf8');
    expect(route).toContain('createServerSupabase');
    expect(route).toContain("rpc('create_share'");
    expect(route).not.toMatch(/createAdminSupabase|SUPABASE_SECRET_KEY|service_role/);
    expect(route).not.toMatch(/from\(['"]shared_links['"]\)/);
  });

  // The body holds the recipient address and ciphertext; logs get fixed text and error codes.
  // An allow-list, not a deny-list: any other argument (a renamed variable included) fails.
  it('logs nothing from share requests across all share endpoints', () => {
    const routeFiles = [
      'app/api/shares/route.ts',
      'app/api/shares/[id]/otp/route.ts',
      'app/api/shares/[id]/verify/route.ts',
      'app/api/shares/[id]/payload/route.ts',
      'app/api/shares/[id]/revoke/route.ts',
    ];
    const allowed = /^(?:'[^']*'|bits\.code \|\| 'no-code'|bits\.status)$/;
    for (const file of routeFiles) {
      const route = readFileSync(file, 'utf8');
      const calls = [...route.matchAll(/console\.\w+\(([^;]*)\);/g)].map((m) => m[1] ?? '');
      expect(calls.length, file).toBeGreaterThan(0);
      for (const call of calls) {
        for (const arg of call.split(',').map((a) => a.trim())) {
          expect(arg, `${file}: ${call}`).toMatch(allowed);
        }
      }
    }
    for (const file of sources('services/sharing')) {
      expect(readFileSync(file, 'utf8'), file).not.toMatch(/console\./);
    }
  });

  // Missing peppers or session secrets must fail closed (: null), never fall back to a constant.
  it('passes pepper and share session secret through with no fallback', () => {
    const route = readFileSync('app/api/shares/route.ts', 'utf8');
    expect(route).toContain('sessionDeps(supabase, getBlindIndexPepper())');
    expect(route).not.toMatch(/getBlindIndexPepper\(\)\s*(\?\?|\|\||\?)/);
    const env = readFileSync('lib/env.server.ts', 'utf8');
    for (const fn of ['getBlindIndexPepper', 'getShareSessionSecret']) {
      const reader = env.slice(env.indexOf(`export function ${fn}`));
      expect(reader.slice(0, reader.indexOf('\n}\n')), fn).toContain(': null');
    }
    const serverBarrel = readFileSync('services/sharing/server.ts', 'utf8');
    expect(serverBarrel.startsWith("import 'server-only';")).toBe(true);
    expect(readFileSync('services/sharing/index.ts', 'utf8')).not.toContain('server');
  });

  // Lookups go by hash; the check after one must not exit early and leak where bytes differ.
  it('compares share tokens without an early exit', () => {
    const src = readFileSync('services/sharing/src/token.ts', 'utf8');
    const start = src.indexOf('export function timingSafeEqual');
    const body = src.slice(start, src.indexOf('\n}\n', start));
    const loop = body.slice(body.indexOf('for ('), body.lastIndexOf('return'));
    expect(loop).toContain('diff |=');
    expect(loop).not.toMatch(/\breturn\b|\bbreak\b/);
    expect(body.match(/\breturn\b/g)).toHaveLength(2);
  });

  // The address is indexed and sealed, never stored as text.
  it('never writes a plain recipient address or token column', () => {
    for (const file of [...sources('app'), ...sources('services'), ...sources('lib')]) {
      const src = readFileSync(file, 'utf8');
      expect(src, file).not.toMatch(/recipient_email|['"]token['"]\s*:/);
    }
  });
});
