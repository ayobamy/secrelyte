# Secrelyte

Zero-knowledge secrets manager. The server stores ciphertext. The model never sees plaintext.

## Status

Built: foundation, crypto core (`services/crypto` at 100% branch coverage), data layer with forced
RLS, vault (signup, recovery kit, unlock, store, reveal, password change), one-time share links
with email OTP and revocation, hash-chained audit timeline, reverse secret requests (`/requests`,
`/r/[token]`), client engagements with one-click offboarding, and billing/plan limits (`/billing`).

```bash
pnpm install --frozen-lockfile
cp .env.example .env.local
pnpm build && pnpm start
```

Gates: `pnpm verify:phase0`, then `pnpm build && pnpm check:bundle && pnpm test:e2e`.

The vault specs (signup, no plaintext egress, reveal and clipboard timing) need a backend and
skip without one. Run them against local Supabase, which needs Docker:

```bash
pnpm exec supabase start
pnpm test:e2e:vault   # resets the local database, builds, runs the full e2e suite
```

Do not put `SUPABASE_SECRET_KEY` in a `NEXT_PUBLIC_` variable. That key bypasses RLS.

## Licensing (Open Core)

Secrelyte uses an open-core model:

- **Core (`AGPL-3.0-only`):** Everything outside `ee/` is licensed under the GNU Affero General
  Public License v3.0. See [LICENSE](./LICENSE).
- **Commercial (`ee/`):** Files inside `ee/` are proprietary and source-visible under
  [ee/LICENSE](./ee/LICENSE). Commercial or production use of `ee/` requires a paid Secrelyte
  subscription or enterprise license.
- **Community builds:** Core has zero static imports into `ee/`. Deleting `ee/` (or setting
  `SECRELYTE_EDITION=community`) yields a pure AGPL-3.0 build.

See [CONTRIBUTING.md](./CONTRIBUTING.md) for DCO and contributor license terms.

## Self-Hosting (Docker)

Run a pure AGPL-3.0 community build with Docker Compose and Supabase (community-supported):

```bash
cp .env.example .env.local
docker compose --env-file .env.local up -d --build
```

Full setup steps and environment requirements live in [SELF_HOSTING.md](./SELF_HOSTING.md).

## Trademark

The source code in this repository is open-core as described above, but the **Secrelyte** name,
wordmark, and logo are trademarks of Secrelyte and are not granted under the AGPL-3.0 license.
Forks and self-hosted distributions must not imply official endorsement by Secrelyte.
