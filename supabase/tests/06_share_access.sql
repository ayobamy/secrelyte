-- supabase/tests/06_share_access.sql
-- Verifies 0016 RPCs: share_sessions RLS lockdown, single-use OTP + 5-strike lock,
-- share-scoped session read, owner-only revocation, and owner share listing isolation.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;

CREATE OR REPLACE FUNCTION pg_temp.bytes(p_len int, p_fill text DEFAULT 'ab')
RETURNS bytea LANGUAGE sql IMMUTABLE AS $$
  SELECT decode(repeat(p_fill, p_len), 'hex');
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

SELECT plan(17);

SELECT pg_temp.mint_user('10000000-0000-4000-8000-000000000001', 'owner@example.com');
SELECT pg_temp.mint_user('20000000-0000-4000-8000-000000000002', 'other@example.com');

INSERT INTO public.shared_links (
  id, owner_id, token_hash, payload_ciphertext, payload_nonce, wrapped_sdek,
  recipient_blind_index, recipient_ciphertext, item_count, expires_at, max_views
) VALUES
  (
    'c1000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000001',
    pg_temp.bytes(32, '11'),
    pg_temp.bytes(64, '22'),
    pg_temp.bytes(24, '33'),
    pg_temp.bytes(72, '44'),
    pg_temp.bytes(32, '55'),
    pg_temp.bytes(60, '66'),
    1,
    now() + interval '24 hours',
    3
  ),
  (
    'c2000000-0000-4000-8000-000000000002',
    '20000000-0000-4000-8000-000000000002',
    pg_temp.bytes(32, 'a1'),
    pg_temp.bytes(64, 'a2'),
    pg_temp.bytes(24, 'a3'),
    pg_temp.bytes(72, 'a4'),
    pg_temp.bytes(32, 'a5'),
    pg_temp.bytes(60, 'a6'),
    1,
    now() + interval '24 hours',
    3
  );

-- 1-2. anon and authenticated have zero access to share_sessions and service RPCs
SET ROLE anon;
SELECT throws_ok(
  $$SELECT id FROM public.share_sessions$$,
  '42501', NULL, 'anon SELECT on share_sessions is denied'
);
RESET ROLE;

SELECT pg_temp.set_jwt('10000000-0000-4000-8000-000000000001', 'authenticated');
SET ROLE authenticated;
SELECT throws_ok(
  $$SELECT id FROM public.share_sessions$$,
  '42501', NULL, 'authenticated SELECT on share_sessions is denied'
);
SELECT throws_ok(
  $$SELECT public.issue_share_otp('c1000000-0000-4000-8000-000000000001', decode(repeat('01', 32), 'hex'), 600)$$,
  '42501', NULL, 'authenticated cannot invoke issue_share_otp'
);

-- 4. list_own_shares only returns caller rows
SELECT is(
  (SELECT count(*)::int FROM public.list_own_shares()),
  1,
  'list_own_shares returns only caller own shares'
);

-- 5. cross-tenant revoke_share raises NOT_FOUND
SELECT throws_ok(
  $$SELECT public.revoke_share('c2000000-0000-4000-8000-000000000002')$$,
  'P0001', 'NOT_FOUND', 'other user cannot revoke owner share'
);
RESET ROLE;

-- 6-14. service_role OTP flow, single use, session scoping, 5-strike lockout
SET ROLE service_role;
SELECT is(
  (SELECT owner_email FROM public.resolve_share_by_token_hash(pg_temp.bytes(32, '11'))),
  'owner@example.com',
  'resolve_share_by_token_hash resolves share metadata and owner email'
);

SELECT ok(
  public.issue_share_otp('c1000000-0000-4000-8000-000000000001', pg_temp.bytes(32, 'aa'), 600),
  'issue_share_otp succeeds for active link'
);

SELECT is(
  (SELECT status || ':' || remaining_attempts::text
     FROM public.verify_share_otp(
       'c1000000-0000-4000-8000-000000000001',
       pg_temp.bytes(32, '00'),
       pg_temp.bytes(32, 'bb'),
       900
     )),
  'invalid_code:4',
  'wrong OTP decrements remaining attempts'
);

SELECT is(
  (SELECT status || ':' || view_count::text
     FROM public.verify_share_otp(
       'c1000000-0000-4000-8000-000000000001',
       pg_temp.bytes(32, 'aa'),
       pg_temp.bytes(32, 'cc'),
       900
     )),
  'ok:1',
  'correct OTP succeeds and increments view_count atomically'
);

-- Replay of used OTP is rejected
SELECT is(
  (SELECT status
     FROM public.verify_share_otp(
       'c1000000-0000-4000-8000-000000000001',
       pg_temp.bytes(32, 'aa'),
       pg_temp.bytes(32, 'dd'),
       900
     )),
  'invalid_code',
  'replaying a single-use OTP fails'
);

-- Session cookie scoped to link c1 reads c1 and fails on link c2
SELECT is(
  (SELECT count(*)::int FROM public.read_share_with_session(
    'c1000000-0000-4000-8000-000000000001', pg_temp.bytes(32, 'cc')
  )),
  1,
  'session cookie reads its own link payload'
);
SELECT is(
  (SELECT count(*)::int FROM public.read_share_with_session(
    'c2000000-0000-4000-8000-000000000002', pg_temp.bytes(32, 'cc')
  )),
  0,
  'session cookie for link A cannot read link B'
);

-- 5 wrong strikes on link c2 lock it
SELECT ok(
  public.issue_share_otp('c2000000-0000-4000-8000-000000000002', pg_temp.bytes(32, 'ee'), 600),
  'issue_share_otp succeeds for link B'
);
SELECT is(
  (SELECT count(*)::int FROM generate_series(1, 4) i
   WHERE (SELECT status FROM public.verify_share_otp(
     'c2000000-0000-4000-8000-000000000002',
     pg_temp.bytes(32, '01'),
     pg_temp.bytes(32, 'f' || i::text),
     900
   )) = 'invalid_code'),
  4,
  'first four wrong OTP guesses return invalid_code'
);
SELECT is(
  (SELECT status || ':' || locked_now::text
     FROM public.verify_share_otp(
       'c2000000-0000-4000-8000-000000000002',
       pg_temp.bytes(32, '01'),
       pg_temp.bytes(32, 'ff'),
       900
     )),
  'locked:true',
  'fifth wrong OTP guess locks the link'
);
SELECT is(
  public.issue_share_otp('c2000000-0000-4000-8000-000000000002', pg_temp.bytes(32, '12'), 600),
  false,
  'locked link refuses new OTP issuance'
);
RESET ROLE;

-- 16-17. Owner revokes c1 -> session cleared immediately
SELECT pg_temp.set_jwt('10000000-0000-4000-8000-000000000001', 'authenticated');
SET ROLE authenticated;
SELECT ok(
  public.revoke_share('c1000000-0000-4000-8000-000000000001') IS NOT NULL,
  'owner revoke_share succeeds'
);
RESET ROLE;

SET ROLE service_role;
SELECT is(
  (SELECT count(*)::int FROM public.read_share_with_session(
    'c1000000-0000-4000-8000-000000000001', pg_temp.bytes(32, 'cc')
  )),
  0,
  'revoked share immediately invalidates existing share session'
);
RESET ROLE;

SELECT * FROM finish();
ROLLBACK;
