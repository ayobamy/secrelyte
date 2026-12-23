-- 11_leak_guard.sql
-- pgTAP tests for 0021_leak_guard.sql: forced RLS, Free 1-project cap,
-- Pro unlimited projects, zero-plaintext match_hash_prefix constraint, and isolation.

BEGIN;
SELECT plan(8);

CREATE TEMP TABLE guard_ctx (
  user_a uuid,
  user_b uuid
);

INSERT INTO guard_ctx (user_a, user_b)
VALUES (gen_random_uuid(), gen_random_uuid());

GRANT SELECT ON pg_temp.guard_ctx TO authenticated, service_role;

INSERT INTO auth.users (id, aud, role, email)
SELECT user_a, 'authenticated', 'authenticated', 'guard-a-' || user_a || '@example.test'
FROM guard_ctx;

INSERT INTO auth.users (id, aud, role, email)
SELECT user_b, 'authenticated', 'authenticated', 'guard-b-' || user_b || '@example.test'
FROM guard_ctx;

-- 1. Direct table access is denied to authenticated
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', (SELECT user_a::text FROM guard_ctx), true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);

SELECT throws_like(
  'SELECT * FROM public.guard_projects',
  '%permission denied%',
  'authenticated cannot select guard_projects directly'
);

-- 2. Free user can guard first project
SELECT is(
  (SELECT (public.upsert_guard_project('acme-api', 18, true, true, true, false)).product_slug),
  'acme-api',
  'free user can guard first project'
);

-- 3. Free user can re-sync same project without hitting cap
SELECT is(
  (SELECT (public.upsert_guard_project('acme-api', 22, true, true, true, false)).keys_indexed),
  22,
  'free user can update existing guarded project'
);

-- 4. Free user cannot guard a second distinct project
SELECT throws_like(
  $$SELECT public.upsert_guard_project('staging-db', 10, true, true, true, false)$$,
  '%GUARD_PROJECT_CAP_REACHED%',
  'free user hits 1-project guard cap on second project'
);

-- 5. Upgrading to Pro via webhook RPC lifts the 1-project cap
RESET ROLE;
SET LOCAL ROLE service_role;
SELECT public.set_user_plan_from_webhook(
  (SELECT user_a FROM guard_ctx),
  'pro',
  'active',
  'monthly',
  'polar',
  'cus_guard_1',
  'sub_guard_1',
  now() + interval '30 days',
  false
);

RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', (SELECT user_a::text FROM guard_ctx), true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);

SELECT is(
  (SELECT (public.upsert_guard_project('staging-db', 10, true, true, true, false)).product_slug),
  'staging-db',
  'pro user can guard multiple projects'
);

-- 6. record_guard_event rejects non-hex match_hash_prefix (blocks plaintext leakage)
SELECT throws_like(
  $$SELECT public.record_guard_event('acme-api', 'Staged git diff', 'STRIPE_SECRET_KEY', 'sk_live_plain', 'blocked_commit')$$,
  '%guard_events_match_hash_prefix_check%',
  'record_guard_event rejects plaintext in match_hash_prefix'
);

-- 7. record_guard_event succeeds with valid hex prefix and lists back
SELECT is(
  (SELECT (public.record_guard_event('acme-api', 'Staged git diff (.env.bak)', 'STRIPE_SECRET_KEY', '000011112222', 'blocked_commit')).matched_key_name),
  'STRIPE_SECRET_KEY',
  'record_guard_event stores zero-plaintext match metadata'
);

-- 8. User B cannot see User A projects or events
SELECT set_config('request.jwt.claim.sub', (SELECT user_b::text FROM guard_ctx), true);
SELECT is(
  (SELECT count(*)::int FROM public.list_own_guard_projects()) +
  (SELECT count(*)::int FROM public.list_own_guard_events(50)),
  0,
  'user B sees zero projects and zero events owned by user A'
);

SELECT * FROM finish();
ROLLBACK;
