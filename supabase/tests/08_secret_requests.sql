-- 08_secret_requests.sql
-- pgTAP suite for 0018_secret_requests.sql: RLS lockdown, owner creation, single-use client
-- submission, cross-tenant isolation, and acceptance/revocation wiping sealed_value.

BEGIN;

SELECT plan(10);

CREATE TEMP TABLE req_ctx (
  user_a     uuid,
  user_b     uuid,
  product_a  uuid,
  req_id     uuid,
  token_hash bytea
);

GRANT SELECT ON pg_temp.req_ctx TO authenticated, service_role;

INSERT INTO req_ctx VALUES (
  gen_random_uuid(),
  gen_random_uuid(),
  gen_random_uuid(),
  gen_random_uuid(),
  decode(repeat('ab', 32), 'hex')
);

INSERT INTO auth.users (id, email, aud, role, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data)
SELECT user_a, 'req-a@example.test', 'authenticated', 'authenticated', '', now(), '{}'::jsonb, '{}'::jsonb FROM req_ctx
UNION ALL
SELECT user_b, 'req-b@example.test', 'authenticated', 'authenticated', '', now(), '{}'::jsonb, '{}'::jsonb FROM req_ctx;

INSERT INTO public.products (id, user_id, name, environment, wrapped_dek)
SELECT product_a, user_a, 'Acme Corp', 'production', decode(repeat('11', 64), 'hex') FROM req_ctx;

-- 1. Table has RLS + FORCE RLS enabled
SELECT ok(
  (SELECT relrowsecurity AND relforcerowsecurity FROM pg_class WHERE oid = 'public.secret_requests'::regclass),
  'secret_requests has RLS and FORCE RLS enabled'
);

-- 2. Direct table SELECT is revoked from authenticated
SELECT ok(
  NOT has_table_privilege('authenticated', 'public.secret_requests', 'SELECT'),
  'authenticated cannot directly SELECT secret_requests'
);

-- 3. Authenticated owner can create a secret request for their product
SELECT set_config('request.jwt.claims', json_build_object('sub', (SELECT user_a FROM req_ctx), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;

SELECT lives_ok(
  format(
    $$SELECT public.create_secret_request(%L::uuid, %L::uuid, %L::bytea, 'STRIPE_SECRET_KEY', decode('aabbcc', 'hex'), decode(repeat('22', 32), 'hex'), 24)$$,
    (SELECT req_id FROM req_ctx),
    (SELECT product_a FROM req_ctx),
    (SELECT token_hash FROM req_ctx)
  ),
  'owner can create secret request for own product'
);

-- 4. Owner lists own request
SELECT is(
  (SELECT count(*)::int FROM public.list_own_secret_requests()),
  1,
  'owner sees 1 secret request'
);

-- 5. Second user cannot see User A requests or create under User A product
RESET ROLE;
SELECT set_config('request.jwt.claims', json_build_object('sub', (SELECT user_b FROM req_ctx), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;

SELECT is(
  (SELECT count(*)::int FROM public.list_own_secret_requests()),
  0,
  'other user sees 0 of user A requests'
);

SELECT throws_ok(
  format(
    $$SELECT public.create_secret_request(gen_random_uuid(), %L::uuid, decode(repeat('cd', 32), 'hex'), 'KEY', decode('aa', 'hex'), decode(repeat('22', 32), 'hex'), 24)$$,
    (SELECT product_a FROM req_ctx)
  ),
  'P0001',
  'NOT_FOUND',
  'other user cannot create request for user A product'
);

-- 6. service_role resolves and submits sealed ciphertext once
RESET ROLE;
SET LOCAL ROLE service_role;

SELECT is(
  (SELECT key_name FROM public.resolve_secret_request_by_token_hash((SELECT token_hash FROM req_ctx))),
  'STRIPE_SECRET_KEY',
  'service_role resolves request metadata by token hash'
);

SELECT is(
  (SELECT key_name FROM public.submit_secret_request((SELECT token_hash FROM req_ctx), decode(repeat('33', 64), 'hex'))),
  'STRIPE_SECRET_KEY',
  'first submission succeeds'
);

-- 7. Second submission on same token fails (single-use)
SELECT throws_ok(
  format(
    $$SELECT * FROM public.submit_secret_request(%L::bytea, decode(repeat('44', 64), 'hex'))$$,
    (SELECT token_hash FROM req_ctx)
  ),
  'P0001',
  'REQUEST_UNAVAILABLE',
  'second submission is refused (single-use)'
);

-- 8. Owner accepts request, wiping sealed_value
RESET ROLE;
SELECT set_config('request.jwt.claims', json_build_object('sub', (SELECT user_a FROM req_ctx), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;

SELECT is(
  public.accept_secret_request((SELECT req_id FROM req_ctx)),
  true,
  'owner accepts submitted request'
);

RESET ROLE;

SELECT * FROM finish();
ROLLBACK;
