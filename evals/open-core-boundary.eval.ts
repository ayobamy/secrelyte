import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { getEditionEntitlements, isEeAvailable } from '../lib/ee';

function collectSourceFiles(dir: string): string[] {
  if (!existsSync(dir)) return [];
  const results: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) {
      results.push(...collectSourceFiles(full));
    } else if (/\.(ts|tsx|mjs|cjs)$/.test(name)) {
      results.push(full);
    }
  }
  return results;
}

describe('open-core boundary eval', () => {
  it('ships AGPL-3.0 LICENSE at root and declares AGPL-3.0-only in package.json', () => {
    const rootLicense = readFileSync('LICENSE', 'utf8');
    expect(rootLicense).toContain('GNU AFFERO GENERAL PUBLIC LICENSE');
    expect(rootLicense).toContain('Version 3, 19 November 2007');

    const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as { license?: string };
    expect(pkg.license).toBe('AGPL-3.0-only');
  });

  it('ships proprietary source-visible license in ee/LICENSE when ee/ is present', () => {
    if (!existsSync('ee')) return;
    const eeLicense = readFileSync('ee/LICENSE', 'utf8');
    expect(eeLicense).toContain('Secrelyte Commercial Enterprise License');
    expect(eeLicense).toContain('AGPL-3.0-only');
  });

  it('documents DCO and contributor license grant in CONTRIBUTING.md', () => {
    const contributing = readFileSync('CONTRIBUTING.md', 'utf8');
    expect(contributing).toContain('Signed-off-by');
    expect(contributing).toContain('Developer Certificate of Origin');
    expect(contributing).toContain('commercial cloud');
  });

  it('documents open-core licensing and trademark ownership in README.md', () => {
    const readme = readFileSync('README.md', 'utf8');
    expect(readme).toContain('AGPL-3.0-only');
    expect(readme).toContain('ee/LICENSE');
    expect(readme).toContain('Trademark');
  });

  it('prevents core directories from statically importing ee/', () => {
    const coreDirs = ['services', 'contracts', 'lib', 'app', 'components'];
    const eeImportPattern = /(?:from\s+['"]|import\s*\(\s*['"])(?:@\/ee\/|\.\.?\/(?:.*\/)?ee\/)/;

    const violations: string[] = [];
    for (const dir of coreDirs) {
      for (const file of collectSourceFiles(dir)) {
        const text = readFileSync(file, 'utf8');
        if (eeImportPattern.test(text)) {
          violations.push(file);
        }
      }
    }
    expect(violations).toEqual([]);
  });

  it('falls back cleanly to community defaults when ee/ is absent or disabled', () => {
    expect(isEeAvailable(process.cwd(), { SECRELYTE_EDITION: 'community' })).toBe(false);
    expect(isEeAvailable('/nonexistent-secrelyte-dir', {})).toBe(false);

    const community = getEditionEntitlements('studio', {
      env: { SECRELYTE_EDITION: 'community' },
    });
    expect(community).toEqual({
      edition: 'community',
      unlimitedShares: false,
      unlimitedRequests: false,
      engagements: false,
      auditExport: false,
      maxSeats: 1,
    });

    if (existsSync('ee/LICENSE') && existsSync('ee/entitlements.ts')) {
      expect(isEeAvailable(process.cwd(), {})).toBe(true);
      expect(getEditionEntitlements('studio', { env: {} })).toEqual({
        edition: 'ee',
        unlimitedShares: true,
        unlimitedRequests: true,
        engagements: true,
        auditExport: true,
        maxSeats: 5,
      });
    }
  });
});
