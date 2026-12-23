import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildGuardIndex, generateGuardKey } from '../services/leak-guard';

describe('secrelyte-guard CLI', () => {
  it('blocks staged diffs containing exact vault matches and redacts in --redact mode', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'secrelyte-guard-'));
    try {
      const key = generateGuardKey();
      const secretVal = 'cli_test_secret_value_55129';
      const index = await buildGuardIndex(key, [
        { keyName: 'STRIPE_SECRET_KEY', product: 'acme-api', value: secretVal },
      ]);

      const keyPath = path.join(dir, 'guard.key');
      const indexPath = path.join(dir, 'guard-hashes.json');
      const leakFile = path.join(dir, 'staged.diff');
      const cleanFile = path.join(dir, 'clean.diff');

      writeFileSync(keyPath, key, 'utf8');
      writeFileSync(indexPath, JSON.stringify(index), 'utf8');
      writeFileSync(leakFile, `+STRIPE_SECRET_KEY="${secretVal}"\n`, 'utf8');
      writeFileSync(cleanFile, '+STRIPE_SECRET_KEY="not_a_real_secret"\n', 'utf8');

      const statusOut = execFileSync(
        process.execPath,
        ['scripts/secrelyte-guard.mjs', 'status', '--index', indexPath],
        { encoding: 'utf8' },
      );
      expect(JSON.parse(statusOut).keyCount).toBe(1);

      const cleanOut = execFileSync(
        process.execPath,
        [
          'scripts/secrelyte-guard.mjs',
          'scan',
          '--index',
          indexPath,
          '--key',
          keyPath,
          '--file',
          cleanFile,
        ],
        { encoding: 'utf8' },
      );
      expect(cleanOut).toContain('OK: zero vault secret matches found.');

      let blockedStatus = 0;
      let blockedStderr = '';
      try {
        execFileSync(
          process.execPath,
          [
            'scripts/secrelyte-guard.mjs',
            'scan',
            '--index',
            indexPath,
            '--key',
            keyPath,
            '--file',
            leakFile,
          ],
          { encoding: 'utf8', stdio: 'pipe' },
        );
      } catch (err: unknown) {
        const e = err as { status?: number; stderr?: string };
        blockedStatus = e.status ?? 0;
        blockedStderr = String(e.stderr ?? '');
      }
      expect(blockedStatus).toBe(1);
      expect(blockedStderr).toContain('STRIPE_SECRET_KEY');
      expect(blockedStderr).not.toContain(secretVal);

      const redacted = execFileSync(
        process.execPath,
        [
          'scripts/secrelyte-guard.mjs',
          'scan',
          '--index',
          indexPath,
          '--key',
          keyPath,
          '--file',
          leakFile,
          '--redact',
        ],
        { encoding: 'utf8' },
      );
      expect(redacted).toContain('[REDACTED:STRIPE_SECRET_KEY]');
      expect(redacted).not.toContain(secretVal);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
