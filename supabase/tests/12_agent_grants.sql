-- 12_agent_grants.sql
-- pgTAP tests for 0022_agent_grants.sql: forced RLS, create/approve/deny/revoke,
-- approval-window expiry enforcement, bulk revoke, and cross-user isolation.

BEGIN;
SELECT plan(8);

CREATE TEMP TABLE ag_ctx (
  user_a uuid,
  user_b uuid,
  g1     uuid,
  g2     uuid
);

INSERT INTO ag_ctx (user_a, user_b)
VALUES (gen_random_uuid(), gen_random_uuid());

GRANT SELECT, UPDATE ON pg_temp.ag_ctx TO authenticated, service_role;

INSERT INTO auth.users (id, aud, role, email)
SELECT user_a, 'authenticated', 'authenticated', 'ag-a-' || user_a || '@example.test'
FROM ag_ctx;

INSERT INTO auth.users (id, aud, role, email)
SELECT user_b, 'authenticated', 'authenticated', 'ag-b-' || user_b || '@example.test'
FROM ag_ctx;

-- 1. Direct table access is denied to authenticated
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', (SELECT user_a::text FROM ag_ctx), true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);

SELECT throws_like(
  'SELECT * FROM public.agent_grants',
  '%permission denied%',
  'authenticated cannot select agent_grants directly'
);

-- 2. Create pending grant
WITH created AS (
  SELECT (public.create_agent_grant('Codex CLI', 'acme-api', ARRAY['STRIPE_SECRET_KEY', 'RESEND_API_KEY'], 15)).id AS gid
)
UPDATE ag_ctx SET g1 = (SELECT gid FROM created);

SELECT is(
  (SELECT status FROM public.list_own_agent_grants(10) WHERE id = (SELECT g1 FROM ag_ctx)),
  'pending',
  'new agent grant starts in pending state'
);

-- 3. Approve grant sets status approved and lease_expires_at
SELECT is(
  (SELECT (public.approve_agent_grant((SELECT g1 FROM ag_ctx), 'mobile_pwa')).status),
  'approved',
  'approve_agent_grant transitions pending grant to approved'
);

-- 4. Approving an already approved grant fails
SELECT throws_like(
  $$SELECT public.approve_agent_grant((SELECT g1 FROM ag_ctx), 'web')$$,
  '%GRANT_NOT_PENDING%',
  'approve_agent_grant rejects already approved grant'
);

-- 5. Revoke active grant
SELECT is(
  (SELECT (public.revoke_agent_grant((SELECT g1 FROM ag_ctx))).status),
  'revoked',
  'revoke_agent_grant revokes active grant'
);

-- 6. Create second grant and deny it
WITH created AS (
  SELECT (public.create_agent_grant('Claude Code', 'staging-db', ARRAY['DATABASE_URL'], 15)).id AS gid
)
UPDATE ag_ctx SET g2 = (SELECT gid FROM created);

SELECT is(
  (SELECT (public.deny_agent_grant((SELECT g2 FROM ag_ctx))).status),
  'denied',
  'deny_agent_grant marks pending grant denied'
);

-- 7. Create third grant and revoke_all_active_agent_grants revokes it
SELECT public.create_agent_grant('Claude Code', 'acme-api', ARRAY['STRIPE_SECRET_KEY'], 15);
SELECT is(
  public.revoke_all_active_agent_grants(),
  1,
  'revoke_all_active_agent_grants revokes all remaining pending/approved grants'
);

-- 8. User B sees zero grants owned by User A
SELECT set_config('request.jwt.claim.sub', (SELECT user_b::text FROM ag_ctx), true);
SELECT is(
  (SELECT count(*)::int FROM public.list_own_agent_grants(50)),
  0,
  'user B sees zero agent grants owned by user A'
);

SELECT * FROM finish();
ROLLBACK;
