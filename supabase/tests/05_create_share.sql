-- supabase/tests/05_create_share.sql
-- create_share (0015) is the only way to write a share. Every bound it checks is tested here
-- as the signed-in user, because a direct PostgREST call skips the API's own checks.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;

CREATE OR REPLACE FUNCTION pg_temp.bytes(p_len int)
RETURNS bytea LANGUAGE sql IMMUTABLE AS $$
  SELECT decode(repeat('ab', p_len), 'hex');
$$;

CREATE OR REPLACE FUNCTION pg_temp.mint_user(p_id uuid, p_email text)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, email_change, email_change_token_new, recovery_token
  ) VALUES (
    '00000000-0000-0000-0000-000000000000', p_id, 'authenticated', 'authenticated', p_email,
    crypt('test-password-12', gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now(), '', '', '', ''
  ) ON CONFLICT (id) DO NOTHING;
END;
$$;

CREATE OR REPLACE FUNCTION pg_temp.set_jwt(p_id uuid, p_role text)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claim.sub', COALESCE(p_id::text, ''), true);
  PERFORM set_config('request.jwt.claim.role', p_role, true);
  PERFORM set_config(
    'request.jwt.claims', json_build_object('sub', p_id, 'role', p_role)::text, true
  );
END;
$$;

-- A well-formed share; each test changes one argument.
CREATE OR REPLACE FUNCTION pg_temp.share(
  p_id uuid,
  p_ids uuid[],
  p_token int DEFAULT 1,
  p_ct int DEFAULT 40,
  p_wrap int DEFAULT 72,
  p_hours int DEFAULT 24,
  p_views int DEFAULT 3,
  p_recipient int DEFAULT 60,
  p_salt int DEFAULT NULL
)
RETURNS timestamptz LANGUAGE sql AS $$
  SELECT public.create_share(
    p_id, decode(lpad(to_hex(p_token), 64, '0'), 'hex'), pg_temp.bytes(p_ct),
    pg_temp.bytes(24), pg_temp.bytes(p_wrap),
    CASE WHEN p_salt IS NULL THEN NULL ELSE pg_temp.bytes(p_salt) END,
    pg_temp.bytes(32), pg_temp.bytes(p_recipient), p_ids, p_hours, p_views
  );
$$;

SELECT plan(39);

SELECT pg_temp.mint_user('a1111111-1111-4111-8111-111111111111', 'share-a@example.com');
SELECT pg_temp.mint_user('b2222222-2222-4222-8222-222222222222', 'share-b@example.com');
INSERT INTO public.products (id, user_id, name, wrapped_dek) VALUES
  ('aa000000-0000-4000-8000-000000000001', 'a1111111-1111-4111-8111-111111111111', 'A', pg_temp.bytes(48)),
  ('bb000000-0000-4000-8000-000000000001', 'b2222222-2222-4222-8222-222222222222', 'B', pg_temp.bytes(48));
INSERT INTO public.secrets (id, product_id, key_name, ciphertext, nonce) VALUES
  ('a5000000-0000-4000-8000-000000000001', 'aa000000-0000-4000-8000-000000000001', 'a_one', pg_temp.bytes(32), pg_temp.bytes(24)),
  ('a5000000-0000-4000-8000-000000000002', 'aa000000-0000-4000-8000-000000000001', 'a_two', pg_temp.bytes(32), pg_temp.bytes(24)),
  ('b5000000-0000-4000-8000-000000000001', 'bb000000-0000-4000-8000-000000000001', 'b_one', pg_temp.bytes(32), pg_temp.bytes(24));

-- Quota fixture for B: 19 shares in the last hour, and one from 61 minutes ago that does not
-- count. Written as the table owner, the way only migrations and tests can.
INSERT INTO public.shared_links (
  id, owner_id, token_hash, payload_ciphertext, payload_nonce, wrapped_sdek,
  recipient_blind_index, recipient_ciphertext, item_count, created_at, expires_at, max_views
)
SELECT gen_random_uuid(), 'b2222222-2222-4222-8222-222222222222',
       decode(lpad(to_hex(1000 + n), 64, '0'), 'hex'), pg_temp.bytes(40), pg_temp.bytes(24),
       pg_temp.bytes(72), pg_temp.bytes(32), pg_temp.bytes(60), 1,
       now() - CASE WHEN n = 0 THEN interval '61 minutes' ELSE interval '5 minutes' END,
       now() + interval '1 hour', 3
FROM generate_series(0, 19) AS n;

SELECT pg_temp.set_jwt('a1111111-1111-4111-8111-111111111111', 'authenticated');
SET ROLE authenticated;

SELECT is(
  pg_temp.share('a0000000-0000-4000-8000-000000000001',
    ARRAY['a5000000-0000-4000-8000-000000000001', 'a5000000-0000-4000-8000-000000000002']::uuid[]),
  now() + interval '24 hours',
  'the owner shares their own secrets; expiry is set by the database clock'
);
SELECT throws_ok(
  $$SELECT pg_temp.share('a0000000-0000-4000-8000-000000000002',
      ARRAY['b5000000-0000-4000-8000-000000000001']::uuid[], 2)$$,
  'P0001', 'NOT_FOUND', 'another user''s secret is refused'
);
SELECT throws_ok(
  $$SELECT pg_temp.share('a0000000-0000-4000-8000-000000000003',
      ARRAY['f0000000-0000-4000-8000-000000000009']::uuid[], 3)$$,
  'P0001', 'NOT_FOUND', 'a secret that does not exist gets the same answer'
);
SELECT throws_ok(
  $$SELECT pg_temp.share('a0000000-0000-4000-8000-000000000004',
      ARRAY['a5000000-0000-4000-8000-000000000001', 'b5000000-0000-4000-8000-000000000001']::uuid[], 4)$$,
  'P0001', 'NOT_FOUND', 'one stolen secret in a list of owned ones is refused'
);
SELECT throws_ok(
  $$SELECT pg_temp.share('a0000000-0000-4000-8000-000000000005',
      ARRAY['a5000000-0000-4000-8000-000000000001', 'a5000000-0000-4000-8000-000000000001']::uuid[], 5)$$,
  'P0001', 'INVALID_SHARE', 'a repeated secret id is refused'
);
SELECT throws_ok(
  $$SELECT pg_temp.share('a0000000-0000-4000-8000-000000000006',
      ARRAY['a5000000-0000-4000-8000-000000000001']::uuid[], 6, 65553)$$,
  'P0001', 'PAYLOAD_TOO_LARGE', 'one byte over 64 KiB plus the tag is refused'
);
SELECT ok(
  pg_temp.share('a0000000-0000-4000-8000-000000000007',
    ARRAY['a5000000-0000-4000-8000-000000000001']::uuid[], 7, 65552) IS NOT NULL,
  'exactly 64 KiB plus the tag is accepted'
);
SELECT throws_ok(
  $$SELECT pg_temp.share('a0000000-0000-4000-8000-000000000008',
      ARRAY['a5000000-0000-4000-8000-000000000001']::uuid[], 8, 40, 48)$$,
  'P0001', 'INVALID_SHARE', 'a wrapped SDEK that is not 72 bytes is refused'
);
SELECT throws_ok(
  $$SELECT pg_temp.share('a0000000-0000-4000-8000-000000000009',
      ARRAY['a5000000-0000-4000-8000-000000000001']::uuid[], 9, 40, 72, 721)$$,
  'P0001', 'INVALID_SHARE', 'an expiry past 720 hours is refused'
);
SELECT throws_ok(
  $$SELECT pg_temp.share('a0000000-0000-4000-8000-00000000000a',
      ARRAY['a5000000-0000-4000-8000-000000000001']::uuid[], 10, 40, 72, 24, 21)$$,
  'P0001', 'INVALID_SHARE', 'more than 20 views is refused'
);
SELECT throws_ok(
  $$SELECT pg_temp.share('a0000000-0000-4000-8000-00000000000b',
      ARRAY['a5000000-0000-4000-8000-000000000001']::uuid[], 1)$$,
  '23505', NULL, 'a token hash already in use is refused'
);

-- Each bound, one argument at a time (p_token keeps every attempt's hash distinct).
SELECT throws_ok(
  $$SELECT pg_temp.share(gen_random_uuid(), ARRAY['a5000000-0000-4000-8000-000000000001']::uuid[],
      40, 40, 72, 24, 3, 40)$$,
  'P0001', 'INVALID_SHARE', 'a recipient ciphertext under 41 bytes is refused'
);
SELECT throws_ok(
  $$SELECT pg_temp.share(gen_random_uuid(), ARRAY['a5000000-0000-4000-8000-000000000001']::uuid[],
      41, 40, 72, 24, 3, 295)$$,
  'P0001', 'INVALID_SHARE', 'a recipient ciphertext over 294 bytes is refused'
);
SELECT throws_ok(
  $$SELECT pg_temp.share(gen_random_uuid(), ARRAY['a5000000-0000-4000-8000-000000000001']::uuid[],
      42, 16)$$,
  'P0001', 'INVALID_SHARE', 'a payload that is no more than a tag is refused'
);
SELECT throws_ok(
  $$SELECT pg_temp.share(gen_random_uuid(), ARRAY['a5000000-0000-4000-8000-000000000001']::uuid[],
      43, 40, 72, 24, 3, 60, 15)$$,
  'P0001', 'INVALID_SHARE', 'a passphrase salt that is not 16 bytes is refused'
);
SELECT throws_ok(
  $$SELECT pg_temp.share(gen_random_uuid(), ARRAY[]::uuid[], 44)$$,
  'P0001', 'INVALID_SHARE', 'an empty secret list is refused'
);
SELECT throws_ok(
  $$SELECT pg_temp.share(gen_random_uuid(),
      ARRAY['a5000000-0000-4000-8000-000000000001', NULL]::uuid[], 45)$$,
  'P0001', 'INVALID_SHARE', 'a NULL in the secret list is refused'
);
SELECT throws_ok(
  $$SELECT pg_temp.share(gen_random_uuid(),
      ARRAY(SELECT gen_random_uuid() FROM generate_series(1, 51)), 46)$$,
  'P0001', 'INVALID_SHARE', 'more than 50 secrets is refused'
);
SELECT throws_ok(
  $$SELECT pg_temp.share(gen_random_uuid(), ARRAY['a5000000-0000-4000-8000-000000000001']::uuid[],
      47, 40, 72, 0)$$,
  'P0001', 'INVALID_SHARE', 'an expiry of zero hours is refused'
);
SELECT throws_ok(
  $$SELECT pg_temp.share(gen_random_uuid(), ARRAY['a5000000-0000-4000-8000-000000000001']::uuid[],
      48, 40, 72, 24, 0)$$,
  'P0001', 'INVALID_SHARE', 'zero views is refused'
);
SELECT ok(
  pg_temp.share('a0000000-0000-4000-8000-00000000000c',
    ARRAY['a5000000-0000-4000-8000-000000000001']::uuid[], 49, 40, 72, 720, 20, 60, 16)
    = now() + interval '720 hours',
  'exactly 720 hours, 20 views and a 16-byte salt are accepted'
);
RESET ROLE;

-- A token without a subject is not a signed-in user.
SELECT pg_temp.set_jwt(NULL, 'authenticated');
SET ROLE authenticated;
SELECT throws_ok(
  $$SELECT pg_temp.share(gen_random_uuid(), ARRAY['a5000000-0000-4000-8000-000000000001']::uuid[],
      50)$$,
  'P0001', 'AUTH_REQUIRED', 'a session with no user is refused'
);
RESET ROLE;

SELECT is(
  (SELECT owner_id FROM public.shared_links WHERE id = 'a0000000-0000-4000-8000-000000000001'),
  'a1111111-1111-4111-8111-111111111111'::uuid,
  'the owner is the caller from the session'
);
SELECT is(
  (SELECT item_count FROM public.shared_links WHERE id = 'a0000000-0000-4000-8000-000000000001'),
  2,
  'item_count is the number of secrets'
);
SELECT is(
  (SELECT count(*)::int FROM public.shared_links WHERE id = 'a0000000-0000-4000-8000-000000000004'),
  0,
  'a refused share writes nothing'
);

-- B has 19 shares in the last hour: the 20th is allowed, the 21st is not.
SELECT pg_temp.set_jwt('b2222222-2222-4222-8222-222222222222', 'authenticated');
SET ROLE authenticated;
SELECT ok(
  pg_temp.share('b0000000-0000-4000-8000-000000000001',
    ARRAY['b5000000-0000-4000-8000-000000000001']::uuid[], 20) IS NOT NULL,
  'the 20th share in an hour is allowed (older shares do not count)'
);
SELECT throws_ok(
  $$SELECT pg_temp.share('b0000000-0000-4000-8000-000000000002',
      ARRAY['b5000000-0000-4000-8000-000000000001']::uuid[], 21)$$,
  'P0001', 'SHARE_QUOTA', 'the 21st share in an hour is refused'
);
RESET ROLE;

SELECT pg_temp.set_jwt(NULL, 'anon');
SET ROLE anon;
SELECT throws_ok(
  $$SELECT pg_temp.share('c0000000-0000-4000-8000-000000000001',
      ARRAY['a5000000-0000-4000-8000-000000000001']::uuid[], 30)$$,
  '42501', NULL, 'anon cannot execute create_share'
);
RESET ROLE;

SET ROLE service_role;
SELECT throws_ok(
  $$SELECT pg_temp.share('c0000000-0000-4000-8000-000000000002',
      ARRAY['a5000000-0000-4000-8000-000000000001']::uuid[], 31)$$,
  '42501', NULL, 'the service key cannot create shares either'
);
RESET ROLE;

-- The table holds the same bounds, so they survive an edit to the function.
SELECT throws_ok(
  $$INSERT INTO public.shared_links (
      owner_id, token_hash, payload_ciphertext, payload_nonce, wrapped_sdek,
      recipient_blind_index, recipient_ciphertext, item_count, expires_at, max_views
    ) VALUES ('a1111111-1111-4111-8111-111111111111', pg_temp.bytes(32), pg_temp.bytes(40),
      pg_temp.bytes(24), pg_temp.bytes(72), pg_temp.bytes(32), pg_temp.bytes(40), 1,
      now() + interval '1 hour', 3)$$,
  '23514', NULL, 'the table refuses a recipient ciphertext under 41 bytes'
);
SELECT throws_ok(
  $$INSERT INTO public.shared_links (
      owner_id, token_hash, payload_ciphertext, payload_nonce, wrapped_sdek,
      recipient_blind_index, recipient_ciphertext, item_count, expires_at, max_views
    ) VALUES ('a1111111-1111-4111-8111-111111111111', decode(repeat('cd', 32), 'hex'),
      pg_temp.bytes(10), pg_temp.bytes(24), pg_temp.bytes(72), pg_temp.bytes(32),
      pg_temp.bytes(60), 1, now() + interval '1 hour', 3)$$,
  '23514', NULL, 'the table refuses a payload of 1 to 16 bytes (empty is the purged state)'
);

SELECT throws_ok(
  $$INSERT INTO public.shared_links (
      owner_id, token_hash, payload_ciphertext, payload_nonce, wrapped_sdek,
      recipient_blind_index, recipient_ciphertext, item_count, expires_at, max_views
    ) VALUES ('a1111111-1111-4111-8111-111111111111', decode(repeat('ce', 32), 'hex'),
      pg_temp.bytes(65553), pg_temp.bytes(24), pg_temp.bytes(72), pg_temp.bytes(32),
      pg_temp.bytes(60), 1, now() + interval '1 hour', 3)$$,
  '23514', NULL, 'the table refuses a payload over 64 KiB plus the tag'
);
SELECT throws_ok(
  $$INSERT INTO public.shared_links (
      owner_id, token_hash, payload_ciphertext, payload_nonce, wrapped_sdek,
      recipient_blind_index, recipient_ciphertext, item_count, created_at, expires_at, max_views
    ) VALUES ('a1111111-1111-4111-8111-111111111111', decode(repeat('cf', 32), 'hex'),
      pg_temp.bytes(40), pg_temp.bytes(24), pg_temp.bytes(72), pg_temp.bytes(32),
      pg_temp.bytes(60), 1, now(), now() + interval '721 hours', 3)$$,
  '23514', NULL, 'the table refuses an expiry past 720 hours'
);

-- No write path besides create_share: TRUNCATE skips RLS, DELETE would reset the quota.
-- has_any_column_privilege, not has_table_privilege: a later column grant, such as
-- GRANT UPDATE (view_count), would let an owner reset view counts and still pass a table check.
SELECT ok(NOT has_any_column_privilege('authenticated', 'public.shared_links', 'INSERT'),
  'authenticated has no INSERT on shared_links, on any column');
SELECT ok(NOT has_any_column_privilege('authenticated', 'public.shared_links', 'UPDATE'),
  'authenticated has no UPDATE on shared_links, on any column');
SELECT ok(NOT has_table_privilege('authenticated', 'public.shared_links', 'DELETE'),
  'authenticated has no DELETE on shared_links');
SELECT ok(NOT has_table_privilege('authenticated', 'public.shared_links', 'TRUNCATE'),
  'authenticated has no TRUNCATE on shared_links');
SELECT ok(NOT has_table_privilege('authenticated', 'public.shared_links', 'TRIGGER'),
  'authenticated has no TRIGGER on shared_links');
SELECT ok(NOT has_table_privilege('authenticated', 'public.shared_links', 'REFERENCES'),
  'authenticated has no REFERENCES on shared_links');

SELECT * FROM finish();
ROLLBACK;
