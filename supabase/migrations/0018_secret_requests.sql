-- 0018_secret_requests.sql
-- Inbound zero-knowledge "Request a secret" links: a client encrypts a credential directly to the
-- owner's X25519 public key (crypto_box_seal) without a client account. The server stores only
-- ciphertext, the SHA-256 token hash, and non-secret metadata.

CREATE TABLE public.secret_requests (
  id                uuid PRIMARY KEY,
  user_id           uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  product_id        uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  token_hash        bytea NOT NULL UNIQUE CHECK (octet_length(token_hash) = 32),
  key_name          text NOT NULL CHECK (char_length(key_name) BETWEEN 1 AND 120),
  client_ciphertext bytea NOT NULL CHECK (octet_length(client_ciphertext) BETWEEN 1 AND 4096),
  public_key        bytea NOT NULL CHECK (octet_length(public_key) = 32),
  sealed_value      bytea CHECK (sealed_value IS NULL OR octet_length(sealed_value) BETWEEN 48 AND 65536),
  expires_at        timestamptz NOT NULL,
  submitted_at      timestamptz,
  accepted_at       timestamptz,
  revoked_at        timestamptz,
  created_at        timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.secret_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.secret_requests FORCE ROW LEVEL SECURITY;

REVOKE ALL ON public.secret_requests FROM PUBLIC, anon, authenticated;

CREATE INDEX idx_secret_requests_user ON public.secret_requests (user_id, created_at DESC);
CREATE INDEX idx_secret_requests_exp ON public.secret_requests (expires_at);

CREATE OR REPLACE FUNCTION public.create_secret_request(
  p_id                uuid,
  p_product_id        uuid,
  p_token_hash        bytea,
  p_key_name          text,
  p_client_ciphertext bytea,
  p_public_key        bytea,
  p_expires_in_hours  int
)
RETURNS timestamptz
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid        uuid := auth.uid();
  v_expires_at timestamptz;
  v_recent     int;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'AUTH_REQUIRED' USING ERRCODE = 'P0001';
  END IF;

  IF p_expires_in_hours IS NULL OR p_expires_in_hours < 1 OR p_expires_in_hours > 168 THEN
    RAISE EXCEPTION 'INVALID_REQUEST' USING ERRCODE = 'P0001';
  END IF;

  IF p_key_name IS NULL OR char_length(trim(p_key_name)) < 1 OR char_length(trim(p_key_name)) > 120 THEN
    RAISE EXCEPTION 'INVALID_REQUEST' USING ERRCODE = 'P0001';
  END IF;

  IF octet_length(p_token_hash) IS DISTINCT FROM 32 OR octet_length(p_public_key) IS DISTINCT FROM 32 THEN
    RAISE EXCEPTION 'INVALID_REQUEST' USING ERRCODE = 'P0001';
  END IF;

  IF octet_length(p_client_ciphertext) < 1 OR octet_length(p_client_ciphertext) > 4096 THEN
    RAISE EXCEPTION 'INVALID_REQUEST' USING ERRCODE = 'P0001';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.products
     WHERE id = p_product_id AND user_id = v_uid
  ) THEN
    RAISE EXCEPTION 'NOT_FOUND' USING ERRCODE = 'P0001';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('secret_requests:' || v_uid::text));

  SELECT count(*) INTO v_recent
    FROM public.secret_requests
   WHERE user_id = v_uid
     AND created_at > now() - interval '1 hour';

  IF v_recent >= 20 THEN
    RAISE EXCEPTION 'REQUEST_QUOTA' USING ERRCODE = 'P0001';
  END IF;

  v_expires_at := now() + make_interval(hours => p_expires_in_hours);

  INSERT INTO public.secret_requests (
    id, user_id, product_id, token_hash, key_name,
    client_ciphertext, public_key, expires_at
  ) VALUES (
    p_id, v_uid, p_product_id, p_token_hash, trim(p_key_name),
    p_client_ciphertext, p_public_key, v_expires_at
  );

  RETURN v_expires_at;
END $$;

REVOKE ALL ON FUNCTION public.create_secret_request(uuid, uuid, bytea, text, bytea, bytea, int) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_secret_request(uuid, uuid, bytea, text, bytea, bytea, int) TO authenticated;

CREATE OR REPLACE FUNCTION public.list_own_secret_requests()
RETURNS TABLE (
  id                  uuid,
  product_id          uuid,
  product_name        text,
  product_environment text,
  key_name            text,
  client_ciphertext   bytea,
  sealed_value        bytea,
  expires_at          timestamptz,
  submitted_at        timestamptz,
  accepted_at         timestamptz,
  revoked_at          timestamptz,
  created_at          timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'AUTH_REQUIRED' USING ERRCODE = 'P0001';
  END IF;

  RETURN QUERY
    SELECT r.id,
           r.product_id,
           p.name,
           p.environment::text,
           r.key_name,
           r.client_ciphertext,
           r.sealed_value,
           r.expires_at,
           r.submitted_at,
           r.accepted_at,
           r.revoked_at,
           r.created_at
      FROM public.secret_requests r
      JOIN public.products p ON p.id = r.product_id
     WHERE r.user_id = v_uid
     ORDER BY r.created_at DESC
     LIMIT 100;
END $$;

REVOKE ALL ON FUNCTION public.list_own_secret_requests() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.list_own_secret_requests() TO authenticated;

CREATE OR REPLACE FUNCTION public.resolve_secret_request_by_token_hash(p_token_hash bytea)
RETURNS TABLE (
  id           uuid,
  key_name     text,
  product_name text,
  public_key   bytea,
  expires_at   timestamptz,
  submitted_at timestamptz,
  accepted_at  timestamptz,
  revoked_at   timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF octet_length(p_token_hash) IS DISTINCT FROM 32 THEN
    RETURN;
  END IF;

  RETURN QUERY
    SELECT r.id,
           r.key_name,
           p.name,
           r.public_key,
           r.expires_at,
           r.submitted_at,
           r.accepted_at,
           r.revoked_at
      FROM public.secret_requests r
      JOIN public.products p ON p.id = r.product_id
     WHERE r.token_hash = p_token_hash;
END $$;

REVOKE ALL ON FUNCTION public.resolve_secret_request_by_token_hash(bytea) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.resolve_secret_request_by_token_hash(bytea) TO service_role;

CREATE OR REPLACE FUNCTION public.submit_secret_request(
  p_token_hash   bytea,
  p_sealed_value bytea
)
RETURNS TABLE (
  id       uuid,
  user_id  uuid,
  key_name text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_row public.secret_requests%ROWTYPE;
BEGIN
  IF octet_length(p_token_hash) IS DISTINCT FROM 32
     OR p_sealed_value IS NULL
     OR octet_length(p_sealed_value) < 48
     OR octet_length(p_sealed_value) > 65536 THEN
    RAISE EXCEPTION 'INVALID_REQUEST' USING ERRCODE = 'P0001';
  END IF;

  UPDATE public.secret_requests r
     SET sealed_value = p_sealed_value,
         submitted_at = now()
   WHERE r.token_hash = p_token_hash
     AND r.submitted_at IS NULL
     AND r.accepted_at IS NULL
     AND r.revoked_at IS NULL
     AND r.expires_at > now()
   RETURNING * INTO v_row;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'REQUEST_UNAVAILABLE' USING ERRCODE = 'P0001';
  END IF;

  RETURN QUERY SELECT v_row.id, v_row.user_id, v_row.key_name;
END $$;

REVOKE ALL ON FUNCTION public.submit_secret_request(bytea, bytea) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_secret_request(bytea, bytea) TO service_role;

CREATE OR REPLACE FUNCTION public.accept_secret_request(p_request_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'AUTH_REQUIRED' USING ERRCODE = 'P0001';
  END IF;

  UPDATE public.secret_requests
     SET accepted_at = now(),
         sealed_value = NULL
   WHERE id = p_request_id
     AND user_id = v_uid
     AND submitted_at IS NOT NULL
     AND accepted_at IS NULL
     AND revoked_at IS NULL;

  RETURN FOUND;
END $$;

REVOKE ALL ON FUNCTION public.accept_secret_request(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.accept_secret_request(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.revoke_secret_request(p_request_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'AUTH_REQUIRED' USING ERRCODE = 'P0001';
  END IF;

  UPDATE public.secret_requests
     SET revoked_at = now(),
         sealed_value = NULL
   WHERE id = p_request_id
     AND user_id = v_uid
     AND accepted_at IS NULL
     AND revoked_at IS NULL;

  RETURN FOUND;
END $$;

REVOKE ALL ON FUNCTION public.revoke_secret_request(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.revoke_secret_request(uuid) TO authenticated;
