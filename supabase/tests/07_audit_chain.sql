-- supabase/tests/07_audit_chain.sql
-- Verifies 0017 RPC grants, serialized hash-chain linking, SHA-256 preimage hash parity,
-- cross-tenant isolation in list_own_audit_chain, and append-only audit_log triggers.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;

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

CREATE TEMPORARY TABLE pg_temp.captured_rows (
  tag            text,
  id             bigint,
  prev_hash      bytea,
  entry_hash     bytea,
  created_at_iso text
);
GRANT INSERT, SELECT ON pg_temp.captured_rows TO service_role;

SELECT plan(15);

SELECT pg_temp.mint_user('a1000000-0000-4000-8000-000000000001', 'audit-owner@example.com');
SELECT pg_temp.mint_user('b2000000-0000-4000-8000-000000000002', 'audit-other@example.com');

-- 1-2. anon cannot invoke either audit RPC
SET ROLE anon;
SELECT throws_ok(
  $$SELECT id FROM public.append_audit_event(
    'a1000000-0000-4000-8000-000000000001', 'auth.signup', 'account', NULL, '{}', '{}'
  )$$,
  '42501', NULL, 'anon cannot invoke append_audit_event'
);
SELECT throws_ok(
  $$SELECT id FROM public.list_own_audit_chain(50)$$,
  '42501', NULL, 'anon cannot invoke list_own_audit_chain'
);
RESET ROLE;

-- 3. authenticated cannot append directly
SELECT pg_temp.set_jwt('a1000000-0000-4000-8000-000000000001', 'authenticated');
SET ROLE authenticated;
SELECT throws_ok(
  $$SELECT id FROM public.append_audit_event(
    'a1000000-0000-4000-8000-000000000001', 'auth.signup', 'account', NULL, '{}', '{}'
  )$$,
  '42501', NULL, 'authenticated cannot invoke append_audit_event'
);
RESET ROLE;

-- 4. service_role cannot invoke authenticated list_own_audit_chain
SET ROLE service_role;
SELECT throws_ok(
  $$SELECT id FROM public.list_own_audit_chain(50)$$,
  '42501', NULL, 'service_role cannot invoke list_own_audit_chain'
);

-- 5-9. service_role appends chained entries for User A and independent chain for User B
INSERT INTO pg_temp.captured_rows (tag, id, prev_hash, entry_hash, created_at_iso)
SELECT 'a1', id, prev_hash, entry_hash, created_at_iso
  FROM public.append_audit_event(
    'a1000000-0000-4000-8000-000000000001',
    'auth.signup',
    'account',
    'a1000000-0000-4000-8000-000000000001',
    '{"type":"user"}',
    '{"method":"password"}'
  );

INSERT INTO pg_temp.captured_rows (tag, id, prev_hash, entry_hash, created_at_iso)
SELECT 'a2', id, prev_hash, entry_hash, created_at_iso
  FROM public.append_audit_event(
    'a1000000-0000-4000-8000-000000000001',
    'share.created',
    'share',
    'c1000000-0000-4000-8000-000000000001',
    '{"type":"user"}',
    '{"itemCount":1,"maxViews":3}'
  );

INSERT INTO pg_temp.captured_rows (tag, id, prev_hash, entry_hash, created_at_iso)
SELECT 'a3', id, prev_hash, entry_hash, created_at_iso
  FROM public.append_audit_event(
    'a1000000-0000-4000-8000-000000000001',
    'share.revoked',
    'share',
    'c1000000-0000-4000-8000-000000000001',
    '{"type":"user"}',
    '{"reason":"owner_revoked"}'
  );

INSERT INTO pg_temp.captured_rows (tag, id, prev_hash, entry_hash, created_at_iso)
SELECT 'b1', id, prev_hash, entry_hash, created_at_iso
  FROM public.append_audit_event(
    'b2000000-0000-4000-8000-000000000002',
    'auth.signup',
    'account',
    'b2000000-0000-4000-8000-000000000002',
    '{"type":"user"}',
    '{"method":"password"}'
  );
RESET ROLE;

SELECT is(
  (SELECT prev_hash FROM pg_temp.captured_rows WHERE tag = 'a1'),
  decode(repeat('00', 32), 'hex'),
  'first audit entry uses 32-byte zero genesis prev_hash'
);

SELECT is(
  (SELECT prev_hash FROM pg_temp.captured_rows WHERE tag = 'a2'),
  (SELECT entry_hash FROM pg_temp.captured_rows WHERE tag = 'a1'),
  'second entry prev_hash links to first entry entry_hash'
);

SELECT is(
  (SELECT prev_hash FROM pg_temp.captured_rows WHERE tag = 'a3'),
  (SELECT entry_hash FROM pg_temp.captured_rows WHERE tag = 'a2'),
  'third entry prev_hash links to second entry entry_hash'
);

SELECT is(
  (SELECT entry_hash FROM pg_temp.captured_rows WHERE tag = 'a1'),
  extensions.digest(
    decode(repeat('00', 32), 'hex') || convert_to(
      'auth.signup|account|a1000000-0000-4000-8000-000000000001|{"type":"user"}|{"method":"password"}|' ||
      (SELECT created_at_iso FROM pg_temp.captured_rows WHERE tag = 'a1'),
      'UTF8'
    ),
    'sha256'
  ),
  'entry_hash matches exact SHA-256 preimage commitment'
);

SELECT is(
  (SELECT prev_hash FROM pg_temp.captured_rows WHERE tag = 'b1'),
  decode(repeat('00', 32), 'hex'),
  'second user chain starts independently at zero genesis'
);

-- 10-13. Owner reads own audit chain in order; other user isolated
SELECT pg_temp.set_jwt('a1000000-0000-4000-8000-000000000001', 'authenticated');
SET ROLE authenticated;
SELECT is(
  (SELECT count(*)::int FROM public.list_own_audit_chain(50)),
  3,
  'owner sees only their three chained audit entries'
);

SELECT is(
  (SELECT array_agg(event_type ORDER BY id ASC) FROM public.list_own_audit_chain(50)),
  ARRAY['auth.signup', 'share.created', 'share.revoked'],
  'list_own_audit_chain returns entries in ascending sequence order'
);

SELECT matches(
  (SELECT created_at_iso FROM public.list_own_audit_chain(50) LIMIT 1),
  '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}\.[0-9]{6}Z$',
  'created_at_iso renders canonical UTC microsecond format'
);
RESET ROLE;

SELECT pg_temp.set_jwt('b2000000-0000-4000-8000-000000000002', 'authenticated');
SET ROLE authenticated;
SELECT is(
  (SELECT count(*)::int FROM public.list_own_audit_chain(50)),
  1,
  'other user sees only their own single entry'
);
RESET ROLE;

-- 14-15. audit_log append-only trigger holds on UPDATE and DELETE
SELECT throws_ok(
  $$UPDATE public.audit_log SET event_type = 'tamper'$$,
  'P0001', NULL, 'audit_log UPDATE remains blocked'
);
SELECT throws_ok(
  $$DELETE FROM public.audit_log$$,
  'P0001', NULL, 'audit_log DELETE remains blocked'
);

SELECT * FROM finish();
ROLLBACK;
