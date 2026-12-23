# Self-Hosting Secrelyte (AGPL-3.0 Community)

Secrelyte core is open source under `AGPL-3.0-only` and can be self-hosted with
Docker and Supabase (local or self-hosted Postgres + GoTrue Auth + RLS).

Self-hosting is community-supported. Commercial `ee/` features are stripped
automatically when `SECRELYTE_EDITION=community` (the default in `Dockerfile`
and `docker-compose.yml`).

## Prerequisites

- Docker Engine 24+ and Docker Compose v2
- Node.js 20.9+ and `pnpm` 10+ (for applying Supabase SQL migrations)
- A Supabase backend: either local (`pnpm exec supabase start`) or
  [self-hosted Supabase](https://supabase.com/docs/guides/self-hosting/docker)

## 1. Start Supabase and apply migrations

```bash
pnpm install --frozen-lockfile --ignore-scripts
pnpm exec supabase start
pnpm exec supabase db reset
```

Note the `API URL`, `Publishable key`, and `Secret key` printed by
`supabase status`.

## 2. Configure environment variables

Copy `.env.example` to `.env.local` and fill in your Supabase keys and two
random 32-byte hex secrets (`openssl rand -hex 32`):

```bash
cp .env.example .env.local
```

Required variables:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- `NEXT_PUBLIC_APP_URL` (e.g. `http://localhost:3000`)
- `SUPABASE_SECRET_KEY` (server-only; never prefix with `NEXT_PUBLIC_`)
- `SHARE_SESSION_SECRET` (64 lowercase hex chars)
- `EMAIL_BLIND_INDEX_PEPPER` (64 lowercase hex chars)

## 3. Build and start the container stack

```bash
docker compose --env-file .env.local up -d --build
```

This starts:

- `web` on `http://localhost:3000` (pure AGPL-3.0 community build)
- `mailpit` on `http://127.0.0.1:8025` (local SMTP test inbox on port `1025`)

## 4. Verify health

```bash
curl -fsS http://127.0.0.1:3000/api/health
```

Expected response:

```json
{ "ok": true, "edition": "community" }
```

Open `http://localhost:3000/signup` to create your first zero-knowledge vault.
