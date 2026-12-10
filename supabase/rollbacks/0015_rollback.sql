-- 0015_rollback.sql
-- Drops create_share and restores 0005's constraints. Direct INSERT and UPDATE on shared_links
-- stay revoked on purpose: granting them back would reopen the hole 0015 closed (any signed-in
-- user writing shares past every cap, or resetting view counts, lockouts and revocations).
-- With no create_share and no grants, sharing fails closed until a fixed migration lands.
DROP FUNCTION IF EXISTS public.create_share(
  uuid, bytea, bytea, bytea, bytea, bytea, bytea, bytea, uuid[], int, int
);
DROP INDEX IF EXISTS public.idx_shares_owner_created;
ALTER TABLE public.shared_links DROP CONSTRAINT IF EXISTS chk_payload_floor;
ALTER TABLE public.shared_links DROP CONSTRAINT IF EXISTS chk_recipient_ct;
ALTER TABLE public.shared_links DROP CONSTRAINT chk_horizon;
ALTER TABLE public.shared_links
  ADD CONSTRAINT chk_horizon CHECK (expires_at <= created_at + interval '30 days');
ALTER TABLE public.shared_links DROP CONSTRAINT chk_size;
ALTER TABLE public.shared_links
  ADD CONSTRAINT chk_size CHECK (octet_length(payload_ciphertext) <= 262144);
NOTIFY pgrst, 'reload schema';
