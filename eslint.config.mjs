import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';

const sodiumMessage =
  'libsodium may only be imported from services/crypto. See docs/implementation/01-repo-structure.md.';

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: 'libsodium-wrappers-sumo',
              message: sodiumMessage,
            },
            {
              name: 'libsodium-wrappers',
              message: sodiumMessage,
            },
          ],
          patterns: [
            {
              group: ['@/services/*/src/*', '@/services/*/src'],
              message: 'Import through the service index or via contracts/.',
            },
            {
              group: ['@/ee/*', '@/ee', '../ee/*', '../../ee/*'],
              message:
                'Core code must not statically import from ee/. Use lib/ee.ts so AGPL core builds without ee/.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['services/crypto/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@/services/*/src/*', '@/services/*/src'],
              message: 'Import through the service index or via contracts/.',
            },
            {
              group: ['@/ee/*', '@/ee', '../ee/*', '../../ee/*'],
              message:
                'Core code must not statically import from ee/. Use lib/ee.ts so AGPL core builds without ee/.',
            },
          ],
        },
      ],
    },
  },
  globalIgnores([
    '.next/**',
    'out/**',
    'build/**',
    'coverage/**',
    'playwright-report/**',
    'test-results/**',
    'next-env.d.ts',
    'docs/**',
    // Claude Code agent worktrees: full copies of the repo, each with its own build output.
    // ESLint does not read .gitignore, so without this `eslint .` lints them too.
    '.claude/worktrees/**',
  ]),
]);

export default eslintConfig;
