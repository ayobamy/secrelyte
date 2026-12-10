-- 0015_create_share.sql
-- Shares are created through create_share only. 0005 granted INSERT and UPDATE on every column
-- of shared_links to authenticated, so any signed-in user could write rows through PostgREST
-- and skip every cap the API enforces, or reset view_count, locked_at and revoked_at on their
-- own links. The function below checks everything itself and is the only way in.

REVOKE INSERT, UPDATE ON public.shared_links FROM authenticated;

-- The protocol caps the payload at 64 KiB of plaintext: 65,536 bytes plus the 16-byte tag.
ALTER TABLE public.shared_links DROP CONSTRAINT chk_size;
ALTER TABLE public.shared_links
  ADD CONSTRAINT chk_size CHECK (octet_length(payload_ciphertext) <= 65552);

-- 720 hours, not '30 days': a day interval follows the session time zone across DST, the hour
-- cap the API enforces does not.
ALTER TABLE public.shared_links DROP CONSTRAINT chk_horizon;
ALTER TABLE public.shared_links
  ADD CONSTRAINT chk_horizon CHECK (expires_at <= created_at + interval '720 hours');

-- The bounds create_share checks, held by the table too, so an edit to the function cannot
-- quietly drop one. The recipient ciphertext is a sealed address of 1 to 254 bytes (nonce and
-- tag around it); a payload is either sealed (more than the 16-byte tag) or purged to empty by
-- the expiry job (0010).
ALTER TABLE public.shared_links
  ADD CONSTRAINT chk_recipient_ct CHECK (octet_length(recipient_ciphertext) BETWEEN 41 AND 294);
ALTER TABLE public.shared_links
  ADD CONSTRAINT chk_payload_floor
  CHECK (octet_length(payload_ciphertext) = 0 OR octet_length(payload_ciphertext) > 16);

-- The hourly quota counts an owner's recent shares under a lock; this keeps that count an index
-- range scan (idx_shares_owner is partial on revoked_at IS NULL, which the count cannot use).
CREATE INDEX idx_shares_owner_created ON public.shared_links (owner_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.create_share(
  p_id uuid,
  p_token_hash bytea,
  p_payload_ciphertext bytea,
  p_payload_nonce bytea,
  p_wrapped_sdek bytea,
  p_passphrase_salt bytea,
  p_recipient_blind_index bytea,
  p_recipient_ciphertext bytea,
  p_secret_ids uuid[],
  p_expires_in_hours int,
  p_max_views int
)
RETURNS timestamptz
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_owner uuid := auth.uid();
  v_items int := coalesce(cardinality(p_secret_ids), 0);
  v_expires timestamptz;
BEGIN
  IF v_owner IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'AUTH_REQUIRED';
  END IF;

  IF octet_length(p_payload_ciphertext) > 65552 THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'PAYLOAD_TOO_LARGE';
  END IF;

  IF p_id IS NULL
     OR p_expires_in_hours IS NULL OR p_expires_in_hours NOT BETWEEN 1 AND 720
     OR p_max_views IS NULL OR p_max_views NOT BETWEEN 1 AND 20
     OR v_items NOT BETWEEN 1 AND 50
     OR v_items <> (SELECT count(DISTINCT s) FROM unnest(p_secret_ids) AS s WHERE s IS NOT NULL)
     OR octet_length(p_token_hash) IS DISTINCT FROM 32
     OR octet_length(p_payload_nonce) IS DISTINCT FROM 24
     OR coalesce(octet_length(p_payload_ciphertext), 0) <= 16
     -- a sealed 32-byte SDEK: 24-byte nonce, 32 bytes, 16-byte tag
     OR octet_length(p_wrapped_sdek) IS DISTINCT FROM 72
     OR (p_passphrase_salt IS NOT NULL AND octet_length(p_passphrase_salt) <> 16)
     OR octet_length(p_recipient_blind_index) IS DISTINCT FROM 32
     -- a sealed address of 1 to 254 bytes under the same layout
     OR coalesce(octet_length(p_recipient_ciphertext), 0) NOT BETWEEN 41 AND 294 THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'INVALID_SHARE';
  END IF;

  -- Every secret must be the caller's. One answer for "not yours" and "does not exist".
  IF (
    SELECT count(*)
    FROM public.secrets s
    JOIN public.products p ON p.id = s.product_id
    WHERE s.id = ANY (p_secret_ids) AND p.user_id = v_owner
  ) <> v_items THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'NOT_FOUND';
  END IF;

  -- One create per owner at a time, so parallel requests cannot all pass the count at 19.
  PERFORM pg_advisory_xact_lock(hashtextextended('create_share:' || v_owner::text, 0));
  IF (
    SELECT count(*)
    FROM public.shared_links
    WHERE owner_id = v_owner AND created_at > now() - interval '1 hour'
  ) >= 20 THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'SHARE_QUOTA';
  END IF;

  v_expires := now() + make_interval(hours => p_expires_in_hours);
  INSERT INTO public.shared_links (
    id, owner_id, token_hash, payload_ciphertext, payload_nonce, wrapped_sdek,
    passphrase_salt, recipient_blind_index, recipient_ciphertext, item_count,
    created_at, expires_at, max_views
  ) VALUES (
    p_id, v_owner, p_token_hash, p_payload_ciphertext, p_payload_nonce, p_wrapped_sdek,
    p_passphrase_salt, p_recipient_blind_index, p_recipient_ciphertext, v_items,
    now(), v_expires, p_max_views
  );
  RETURN v_expires;
END $$;

REVOKE ALL ON FUNCTION public.create_share(
  uuid, bytea, bytea, bytea, bytea, bytea, bytea, bytea, uuid[], int, int
) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.create_share(
  uuid, bytea, bytea, bytea, bytea, bytea, bytea, bytea, uuid[], int, int
) TO authenticated;

NOTIFY pgrst, 'reload schema';
