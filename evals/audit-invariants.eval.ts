import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return sources(full);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [full] : [];
  });
}

describe('audit invariants eval', () => {
  it('keeps server-only guard on services/audit/server.ts and out of client index', () => {
    const serverBarrel = readFileSync('services/audit/server.ts', 'utf8');
    expect(serverBarrel.startsWith("import 'server-only';")).toBe(true);
    expect(readFileSync('services/audit/index.ts', 'utf8')).not.toContain('server');
  });

  it('keeps console calls out of services/audit/src', () => {
    for (const file of sources('services/audit/src')) {
      expect(readFileSync(file, 'utf8'), file).not.toMatch(/console\./);
    }
  });

  it('reads user audit routes only through createServerSupabase without service_role', () => {
    const routes = [
      'app/api/audit/route.ts',
      'app/api/audit/verify/route.ts',
      'app/api/audit/export/route.ts',
    ];
    const allowedLog = /^(?:'[^']*'|bits\.code \|\| 'no-code'|bits\.status)$/;
    for (const file of routes) {
      const src = readFileSync(file, 'utf8');
      expect(src, file).toContain('createServerSupabase');
      expect(src, file).not.toMatch(/createAdminSupabase|SUPABASE_SECRET_KEY|service_role/);
      const calls = [...src.matchAll(/console\.\w+\(([^;]*)\);/g)].map((m) => m[1] ?? '');
      expect(calls.length, file).toBeGreaterThan(0);
      for (const call of calls) {
        for (const arg of call.split(',').map((a) => a.trim())) {
          expect(arg, `${file}: ${call}`).toMatch(allowedLog);
        }
      }
    }
  });
});
