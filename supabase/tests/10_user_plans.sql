-- 10_user_plans.sql
-- pgTAP suite for 0020_user_plans.sql: RLS lockdown, default Free quotas, service_role webhook
-- updates, and authenticated privilege denial on webhook RPC.

BEGIN;

SELECT plan(7);

CREATE TEMP TABLE plan_ctx (
  user_a uuid
);

GRANT SELECT ON pg_temp.plan_ctx TO authenticated, service_role;

INSERT INTO plan_ctx VALUES (gen_random_uuid());

INSERT INTO auth.users (id, email, aud, role, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data)
SELECT user_a, 'plan-a@example.test', 'authenticated', 'authenticated', '', now(), '{}'::jsonb, '{}'::jsonb FROM plan_ctx;

-- 1. RLS + FORCE RLS enabled
SELECT ok(
  (SELECT relrowsecurity AND relforcerowsecurity FROM pg_class WHERE oid = 'public.user_plans'::regclass),
  'user_plans has RLS and FORCE RLS enabled'
);

-- 2. Direct table SELECT/UPDATE revoked from authenticated
SELECT ok(
  NOT has_table_privilege('authenticated', 'public.user_plans', 'SELECT')
  AND NOT has_table_privilege('authenticated', 'public.user_plans', 'UPDATE'),
  'authenticated cannot directly read or mutate user_plans'
);

-- 3. Default Free plan returns 5 shares / 2 requests limits
SELECT set_config('request.jwt.claims', json_build_object('sub', (SELECT user_a FROM plan_ctx), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;

SELECT is(
  (SELECT plan FROM public.get_own_plan_usage()),
  'free',
  'new user defaults to free plan'
);

SELECT is(
  (SELECT shares_limit FROM public.get_own_plan_usage()),
  5,
  'free plan enforces 5 monthly shares cap'
);

-- 4. Authenticated user cannot call webhook RPC
SELECT ok(
  NOT has_function_privilege('authenticated', 'public.set_user_plan_from_webhook(uuid, text, text, text, text, text, text, timestamptz, boolean)', 'EXECUTE'),
  'authenticated cannot execute set_user_plan_from_webhook'
);

-- 5. service_role upgrades user to pro (unlimited shares)
RESET ROLE;
SET LOCAL ROLE service_role;

SELECT lives_ok(
  format(
    $$SELECT public.set_user_plan_from_webhook(%L::uuid, 'pro', 'active', 'monthly', 'polar', 'cus_123', 'sub_123', now() + interval '30 days', false)$$,
    (SELECT user_a FROM plan_ctx)
  ),
  'service_role updates user plan from webhook'
);

RESET ROLE;
SELECT set_config('request.jwt.claims', json_build_object('sub', (SELECT user_a FROM plan_ctx), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;

SELECT is(
  (SELECT plan FROM public.get_own_plan_usage()),
  'pro',
  'upgraded user sees pro plan'
);

RESET ROLE;

SELECT * FROM finish();
ROLLBACK;
