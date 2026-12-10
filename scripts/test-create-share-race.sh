#!/usr/bin/env bash
# Two creates racing at the hourly quota. create_share takes a per-owner lock before it counts,
# so the second call waits for the first to commit, sees its row and is refused: the owner ends
# with exactly 20 shares in the hour. Without the lock both count 19 and both insert (21).
set -euo pipefail
DB_URL="${DATABASE_URL:-postgresql://postgres:postgres@127.0.0.1:54322/postgres}"
OWNER="12121212-1212-4212-8212-121212121212"
PRODUCT="13131313-1313-4313-8313-131313131313"
SECRET="14141414-1414-4414-8414-141414141414"

psql "$DB_URL" -q -v ON_ERROR_STOP=1 <<SQL
INSERT INTO auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token
) VALUES (
  '00000000-0000-0000-0000-000000000000', '${OWNER}', 'authenticated', 'authenticated',
  'race-owner@example.com', crypt('test-password-12', gen_salt('bf')), now(),
  '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now(), '', '', '', ''
) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.products (id, user_id, name, wrapped_dek)
VALUES ('${PRODUCT}', '${OWNER}', 'Race', decode(repeat('ab', 48), 'hex'))
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.secrets (id, product_id, key_name, ciphertext, nonce)
VALUES ('${SECRET}', '${PRODUCT}', 'race_key', decode(repeat('ab', 32), 'hex'),
        decode(repeat('ab', 24), 'hex'))
ON CONFLICT (id) DO NOTHING;
DELETE FROM public.shared_links WHERE owner_id = '${OWNER}';
-- 19 shares in the last hour: one more is allowed, two are not.
INSERT INTO public.shared_links (
  owner_id, token_hash, payload_ciphertext, payload_nonce, wrapped_sdek,
  recipient_blind_index, recipient_ciphertext, item_count, created_at, expires_at, max_views
)
SELECT '${OWNER}', extensions.gen_random_bytes(32), decode(repeat('ab', 40), 'hex'),
       decode(repeat('ab', 24), 'hex'), decode(repeat('ab', 72), 'hex'),
       decode(repeat('ab', 32), 'hex'), decode(repeat('ab', 60), 'hex'), 1,
       now() - interval '5 minutes', now() + interval '1 hour', 3
FROM generate_series(1, 19);
SQL

# One create as the owner, holding its transaction open for $2 seconds before committing.
create_as_owner() {
  psql "$DB_URL" -q -v ON_ERROR_STOP=1 <<SQL
BEGIN;
SELECT set_config('request.jwt.claims', '{"sub":"${OWNER}","role":"authenticated"}', true);
SELECT set_config('request.jwt.claim.sub', '${OWNER}', true);
SET LOCAL ROLE authenticated;
SELECT public.create_share(
  gen_random_uuid(), extensions.gen_random_bytes(32), decode(repeat('ab', 40), 'hex'),
  decode(repeat('ab', 24), 'hex'), decode(repeat('ab', 72), 'hex'), NULL,
  decode(repeat('ab', 32), 'hex'), decode(repeat('ab', 60), 'hex'),
  ARRAY['${SECRET}']::uuid[], 24, 3
);
SELECT pg_sleep($1);
COMMIT;
SQL
}

WORKDIR="$(mktemp -d)"
trap 'rm -rf "$WORKDIR"' EXIT

# A creates the 20th share and holds its transaction for 3 seconds. B starts 1 second in.
(create_as_owner 3 >"$WORKDIR/a.out" 2>&1 && echo ok >"$WORKDIR/a.status" ||
  echo fail >"$WORKDIR/a.status") &
sleep 1
(create_as_owner 0 >"$WORKDIR/b.out" 2>&1 && echo ok >"$WORKDIR/b.status" ||
  echo fail >"$WORKDIR/b.status") &
wait

recent=$(psql "$DB_URL" -At -c \
  "SELECT count(*) FROM public.shared_links WHERE owner_id = '${OWNER}' AND created_at > now() - interval '1 hour'")
echo "create_share race: A $(cat "$WORKDIR/a.status"), B $(cat "$WORKDIR/b.status"), $recent shares in the hour"
if [ "$(cat "$WORKDIR/a.status")" != ok ] || [ "$(cat "$WORKDIR/b.status")" != fail ] ||
  ! grep -q SHARE_QUOTA "$WORKDIR/b.out" || [ "$recent" -ne 20 ]; then
  echo "FAIL: expected A to create the 20th share and B to be refused with SHARE_QUOTA"
  cat "$WORKDIR/a.out" "$WORKDIR/b.out"
  exit 1
fi
echo "OK: the second create waited for the first and was refused at the quota"
