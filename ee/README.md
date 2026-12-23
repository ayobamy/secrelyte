# Secrelyte Commercial (`ee/`)

Files in this directory are governed by the proprietary, source-visible
[Secrelyte Commercial Enterprise License](./LICENSE), not the root AGPL-3.0
license.

## Open-core boundary

- **Core (AGPL-3.0-only):** Vault, zero-knowledge cryptography
  (`services/crypto`), one-time share links, reverse secret requests,
  hash-chained audit log, and self-hosted runtime.
- **Commercial (`ee/`):** Paid plan entitlements (`ee/entitlements.ts`) and
  Studio/Team commercial modules (client engagements, team vaults, SSO, and
  hosted billing controls).

## Running pure AGPL-3.0 core

Secrelyte core has zero static imports into `ee/`. Deleting this directory
produces a clean AGPL-3.0 community build:

```bash
rm -rf ee
pnpm typecheck && pnpm test && pnpm build
```

When `ee/` is absent or `SECRELYTE_EDITION=community` is set, `lib/ee.ts`
automatically falls back to community defaults without runtime errors.
