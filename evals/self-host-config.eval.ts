import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { GET as healthGet } from '../app/api/health/route';

describe('self-host Docker configuration eval', () => {
  it('ships a hardened multi-stage Dockerfile defaulting to AGPL-3.0 community', () => {
    const dockerfile = readFileSync('Dockerfile', 'utf8');
    expect(dockerfile).toContain('pnpm install --frozen-lockfile --ignore-scripts');
    expect(dockerfile).toContain('ARG SECRELYTE_EDITION=community');
    expect(dockerfile).toContain('rm -rf ee');
    expect(dockerfile).toContain('USER secrelyte');
    expect(dockerfile).toContain('HEALTHCHECK');
    expect(dockerfile).toContain('/api/health');
  });

  it('ships docker-compose.yml with no hardcoded secrets and local mail relay', () => {
    const compose = readFileSync('docker-compose.yml', 'utf8');
    expect(compose).toContain('SECRELYTE_EDITION: ${SECRELYTE_EDITION:-community}');
    expect(compose).toContain('SUPABASE_SECRET_KEY: ${SUPABASE_SECRET_KEY:?');
    expect(compose).toContain('mailpit');
    expect(compose).toContain('/api/health');
    expect(compose).not.toMatch(/sb_secret_[a-zA-Z0-9]{12,}/);
  });

  it('excludes secrets, git history, and private docs in .dockerignore', () => {
    const ignore = readFileSync('.dockerignore', 'utf8');
    expect(ignore).toContain('.env');
    expect(ignore).toContain('.env.*');
    expect(ignore).toContain('.git');
    expect(ignore).toContain('docs');
  });

  it('documents self-hosting in SELF_HOSTING.md and links it from README.md', () => {
    const guide = readFileSync('SELF_HOSTING.md', 'utf8');
    const readme = readFileSync('README.md', 'utf8');
    expect(guide).toContain('docker compose');
    expect(guide).toContain('/api/health');
    expect(guide).toContain('AGPL-3.0-only');
    expect(readme).toContain('SELF_HOSTING.md');
  });

  it('serves GET /api/health with ok: true and no-store cache headers', async () => {
    const res = await healthGet();
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    const body = (await res.json()) as { ok: boolean; edition: string };
    expect(body.ok).toBe(true);
    expect(['ee', 'community']).toContain(body.edition);
  });
});
