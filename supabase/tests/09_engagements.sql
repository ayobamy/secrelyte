-- 09_engagements.sql
-- pgTAP suite for 0019_engagements.sql: RLS lockdown, owner creation, item attachment,
-- cross-tenant isolation, one-click offboarding revocation, and rotation tracking.

BEGIN;

SELECT plan(10);

CREATE TEMP TABLE eng_ctx (
  user_a    uuid,
  user_b    uuid,
  product_a uuid,
  req_id    uuid,
  eng_id    uuid,
  item_row  uuid
);

GRANT SELECT, UPDATE ON pg_temp.eng_ctx TO authenticated, service_role;

INSERT INTO eng_ctx VALUES (
  gen_random_uuid(),
  gen_random_uuid(),
  gen_random_uuid(),
  gen_random_uuid(),
  gen_random_uuid(),
  NULL
);

INSERT INTO auth.users (id, email, aud, role, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data)
SELECT user_a, 'eng-a@example.test', 'authenticated', 'authenticated', '', now(), '{}'::jsonb, '{}'::jsonb FROM eng_ctx
UNION ALL
SELECT user_b, 'eng-b@example.test', 'authenticated', 'authenticated', '', now(), '{}'::jsonb, '{}'::jsonb FROM eng_ctx;

INSERT INTO public.products (id, user_id, name, environment, wrapped_dek)
SELECT product_a, user_a, 'Acme Corp', 'production', decode(repeat('11', 64), 'hex') FROM eng_ctx;

-- 1. Both tables have RLS + FORCE RLS enabled
SELECT ok(
  (SELECT relrowsecurity AND relforcerowsecurity FROM pg_class WHERE oid = 'public.engagements'::regclass),
  'engagements has RLS and FORCE RLS enabled'
);

SELECT ok(
  (SELECT relrowsecurity AND relforcerowsecurity FROM pg_class WHERE oid = 'public.engagement_items'::regclass),
  'engagement_items has RLS and FORCE RLS enabled'
);

-- 2. Direct table SELECT is revoked from authenticated
SELECT ok(
  NOT has_table_privilege('authenticated', 'public.engagements', 'SELECT'),
  'authenticated cannot directly SELECT engagements'
);

-- 3. Authenticated owner creates engagement and attaches a request item
SELECT set_config('request.jwt.claims', json_build_object('sub', (SELECT user_a FROM eng_ctx), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;

SELECT lives_ok(
  format(
    $$SELECT public.create_engagement(%L::uuid, 'Acme Corp Q4 Launch', 'Acme Corp')$$,
    (SELECT eng_id FROM eng_ctx)
  ),
  'owner creates engagement'
);

SELECT lives_ok(
  format(
    $$SELECT public.create_secret_request(%L::uuid, %L::uuid, decode(repeat('ee', 32), 'hex'), 'STRIPE_SECRET_KEY', decode('aabb', 'hex'), decode(repeat('22', 32), 'hex'), 24)$$,
    (SELECT req_id FROM eng_ctx),
    (SELECT product_a FROM eng_ctx)
  ),
  'owner creates request to attach'
);

UPDATE pg_temp.eng_ctx
   SET item_row = public.attach_engagement_item(
     (SELECT eng_id FROM eng_ctx),
     'request',
     (SELECT req_id FROM eng_ctx),
     'STRIPE_SECRET_KEY',
     'Stripe'
   );

SELECT is(
  (SELECT count(*)::int FROM public.list_own_engagements()),
  1,
  'owner lists 1 engagement'
);

-- 4. Second user cannot see or end user A engagement
RESET ROLE;
SELECT set_config('request.jwt.claims', json_build_object('sub', (SELECT user_b FROM eng_ctx), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;

SELECT is(
  (SELECT count(*)::int FROM public.list_own_engagements()),
  0,
  'other user sees 0 of user A engagements'
);

SELECT throws_ok(
  format(
    $$SELECT * FROM public.end_engagement(%L::uuid)$$,
    (SELECT eng_id FROM eng_ctx)
  ),
  'P0001',
  'NOT_FOUND',
  'other user cannot end user A engagement'
);

-- 5. Owner ends engagement atomically, revoking attached request
RESET ROLE;
SELECT set_config('request.jwt.claims', json_build_object('sub', (SELECT user_a FROM eng_ctx), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;

SELECT is(
  (SELECT revoked_requests FROM public.end_engagement((SELECT eng_id FROM eng_ctx))),
  1,
  'ending engagement revokes attached open request'
);

-- 6. Owner marks item rotated
SELECT lives_ok(
  format(
    $$SELECT public.mark_engagement_item_rotated(%L::uuid)$$,
    (SELECT item_row FROM eng_ctx)
  ),
  'owner marks rotated item'
);

RESET ROLE;

SELECT * FROM finish();
ROLLBACK;
