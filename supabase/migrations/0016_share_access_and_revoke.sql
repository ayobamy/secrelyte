-- 0016_share_access_and_revoke.sql
-- Share recipient verification, scoped 15-minute sessions, atomic view consumption on
-- OTP success, immediate revocation clearing sessions/OTPs, and owner share listing.

CREATE TABLE public.share_sessions (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  share_link_id uuid NOT NULL REFERENCES public.shared_links(id) ON DELETE CASCADE,
  token_hash    bytea NOT NULL UNIQUE CHECK (octet_length(token_hash) = 32),
  expires_at    timestamptz NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.share_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.share_sessions FORCE ROW LEVEL SECURITY;
-- Zero grants to anon or authenticated. service_role accesses only via SECURITY DEFINER RPCs.

CREATE INDEX idx_share_sessions_link ON public.share_sessions (share_link_id);
CREATE INDEX idx_share_sessions_exp ON public.share_sessions (expires_at);

SELECT cron.schedule('purge-share-sessions', '30 3 * * *', $$
  DELETE FROM public.share_sessions WHERE expires_at < now() - interval '1 day';
$$);

CREATE OR REPLACE FUNCTION public.resolve_share_by_token_hash(p_token_hash bytea)
RETURNS TABLE (
  id                    uuid,
  owner_id              uuid,
  owner_email           text,
  item_count            int,
  expires_at            timestamptz,
  max_views             int,
  view_count            int,
  revoked_at            timestamptz,
  locked_at             timestamptz,
  has_passphrase        boolean,
  recipient_blind_index bytea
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
    SELECT s.id,
           s.owner_id,
           u.email::text,
           s.item_count,
           s.expires_at,
           s.max_views,
           s.view_count,
           s.revoked_at,
           s.locked_at,
           (s.passphrase_salt IS NOT NULL),
           s.recipient_blind_index
      FROM public.shared_links s
      JOIN auth.users u ON u.id = s.owner_id
     WHERE s.token_hash = p_token_hash;
END $$;

REVOKE ALL ON FUNCTION public.resolve_share_by_token_hash(bytea)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.resolve_share_by_token_hash(bytea)
  TO service_role;

CREATE OR REPLACE FUNCTION public.resolve_share_by_id(p_share_id uuid)
RETURNS TABLE (
  id                    uuid,
  owner_id              uuid,
  owner_email           text,
  item_count            int,
  expires_at            timestamptz,
  max_views             int,
  view_count            int,
  revoked_at            timestamptz,
  locked_at             timestamptz,
  has_passphrase        boolean,
  recipient_blind_index bytea
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF p_share_id IS NULL THEN
    RETURN;
  END IF;

  RETURN QUERY
    SELECT s.id,
           s.owner_id,
           u.email::text,
           s.item_count,
           s.expires_at,
           s.max_views,
           s.view_count,
           s.revoked_at,
           s.locked_at,
           (s.passphrase_salt IS NOT NULL),
           s.recipient_blind_index
      FROM public.shared_links s
      JOIN auth.users u ON u.id = s.owner_id
     WHERE s.id = p_share_id;
END $$;

REVOKE ALL ON FUNCTION public.resolve_share_by_id(uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.resolve_share_by_id(uuid)
  TO service_role;

CREATE OR REPLACE FUNCTION public.issue_share_otp(
  p_share_id    uuid,
  p_code_hash   bytea,
  p_ttl_seconds int DEFAULT 600
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_link public.shared_links%ROWTYPE;
BEGIN
  IF p_share_id IS NULL
     OR octet_length(p_code_hash) IS DISTINCT FROM 32
     OR p_ttl_seconds IS NULL
     OR p_ttl_seconds NOT BETWEEN 60 AND 900 THEN
    RETURN false;
  END IF;

  SELECT * INTO v_link
    FROM public.shared_links
   WHERE id = p_share_id
   FOR UPDATE;

  IF NOT FOUND
     OR v_link.revoked_at IS NOT NULL
     OR v_link.locked_at IS NOT NULL
     OR v_link.expires_at <= now()
     OR v_link.view_count >= v_link.max_views THEN
    RETURN false;
  END IF;

  DELETE FROM public.share_verifications
   WHERE share_link_id = p_share_id;

  INSERT INTO public.share_verifications (
    share_link_id, code_hash, attempts, expires_at
  ) VALUES (
    p_share_id, p_code_hash, 0, now() + make_interval(secs => p_ttl_seconds)
  );

  RETURN true;
END $$;

REVOKE ALL ON FUNCTION public.issue_share_otp(uuid, bytea, int)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.issue_share_otp(uuid, bytea, int)
  TO service_role;

CREATE OR REPLACE FUNCTION public.verify_share_otp(
  p_share_id           uuid,
  p_code_hash          bytea,
  p_session_token_hash bytea,
  p_session_ttl_seconds int DEFAULT 900
)
RETURNS TABLE (
  status             text,
  remaining_attempts int,
  locked_now         boolean,
  payload_ciphertext bytea,
  payload_nonce      bytea,
  wrapped_sdek       bytea,
  passphrase_salt    bytea,
  view_count         int,
  max_views          int,
  expires_at         timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_link         public.shared_links%ROWTYPE;
  v_verif        public.share_verifications%ROWTYPE;
  v_next_attempt int;
BEGIN
  IF p_share_id IS NULL
     OR octet_length(p_code_hash) IS DISTINCT FROM 32
     OR octet_length(p_session_token_hash) IS DISTINCT FROM 32
     OR p_session_ttl_seconds IS NULL
     OR p_session_ttl_seconds NOT BETWEEN 60 AND 3600 THEN
    RETURN QUERY SELECT 'unavailable'::text, 0, false,
      NULL::bytea, NULL::bytea, NULL::bytea, NULL::bytea,
      NULL::int, NULL::int, NULL::timestamptz;
    RETURN;
  END IF;

  SELECT * INTO v_link
    FROM public.shared_links
   WHERE id = p_share_id
   FOR UPDATE;

  IF NOT FOUND
     OR v_link.revoked_at IS NOT NULL
     OR v_link.expires_at <= now()
     OR v_link.view_count >= v_link.max_views THEN
    RETURN QUERY SELECT 'unavailable'::text, 0, false,
      NULL::bytea, NULL::bytea, NULL::bytea, NULL::bytea,
      NULL::int, NULL::int, NULL::timestamptz;
    RETURN;
  END IF;

  IF v_link.locked_at IS NOT NULL THEN
    RETURN QUERY SELECT 'locked'::text, 0, false,
      NULL::bytea, NULL::bytea, NULL::bytea, NULL::bytea,
      NULL::int, NULL::int, NULL::timestamptz;
    RETURN;
  END IF;

  SELECT * INTO v_verif
    FROM public.share_verifications sv
   WHERE sv.share_link_id = p_share_id
     AND sv.expires_at > now()
   ORDER BY sv.created_at DESC
   LIMIT 1
   FOR UPDATE;

  IF NOT FOUND THEN
    RETURN QUERY SELECT 'invalid_code'::text, 0, false,
      NULL::bytea, NULL::bytea, NULL::bytea, NULL::bytea,
      NULL::int, NULL::int, NULL::timestamptz;
    RETURN;
  END IF;

  IF v_verif.code_hash IS DISTINCT FROM p_code_hash THEN
    v_next_attempt := v_verif.attempts + 1;
    IF v_next_attempt >= 5 THEN
      UPDATE public.shared_links
         SET locked_at = now()
       WHERE id = p_share_id;

      DELETE FROM public.share_verifications
       WHERE share_link_id = p_share_id;

      RETURN QUERY SELECT 'locked'::text, 0, true,
        NULL::bytea, NULL::bytea, NULL::bytea, NULL::bytea,
        NULL::int, NULL::int, NULL::timestamptz;
      RETURN;
    END IF;

    UPDATE public.share_verifications
       SET attempts = v_next_attempt
     WHERE id = v_verif.id;

    RETURN QUERY SELECT 'invalid_code'::text, (5 - v_next_attempt), false,
      NULL::bytea, NULL::bytea, NULL::bytea, NULL::bytea,
      NULL::int, NULL::int, NULL::timestamptz;
    RETURN;
  END IF;

  -- Single-use OTP: deleted on success so replay is impossible.
  DELETE FROM public.share_verifications WHERE id = v_verif.id;

  UPDATE public.shared_links
     SET view_count = public.shared_links.view_count + 1
   WHERE id = p_share_id
     AND public.shared_links.revoked_at IS NULL
     AND public.shared_links.locked_at IS NULL
     AND public.shared_links.expires_at > now()
     AND public.shared_links.view_count < public.shared_links.max_views
  RETURNING * INTO v_link;

  IF NOT FOUND THEN
    RETURN QUERY SELECT 'unavailable'::text, 0, false,
      NULL::bytea, NULL::bytea, NULL::bytea, NULL::bytea,
      NULL::int, NULL::int, NULL::timestamptz;
    RETURN;
  END IF;

  INSERT INTO public.share_sessions (
    share_link_id, token_hash, expires_at
  ) VALUES (
    p_share_id, p_session_token_hash, now() + make_interval(secs => p_session_ttl_seconds)
  );

  RETURN QUERY SELECT 'ok'::text, 0, false,
    v_link.payload_ciphertext, v_link.payload_nonce, v_link.wrapped_sdek, v_link.passphrase_salt,
    v_link.view_count, v_link.max_views, v_link.expires_at;
END $$;

REVOKE ALL ON FUNCTION public.verify_share_otp(uuid, bytea, bytea, int)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.verify_share_otp(uuid, bytea, bytea, int)
  TO service_role;

CREATE OR REPLACE FUNCTION public.read_share_with_session(
  p_share_id           uuid,
  p_session_token_hash bytea
)
RETURNS TABLE (
  payload_ciphertext bytea,
  payload_nonce      bytea,
  wrapped_sdek       bytea,
  passphrase_salt    bytea,
  view_count         int,
  max_views          int,
  expires_at         timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF p_share_id IS NULL OR octet_length(p_session_token_hash) IS DISTINCT FROM 32 THEN
    RETURN;
  END IF;

  RETURN QUERY
    SELECT s.payload_ciphertext,
           s.payload_nonce,
           s.wrapped_sdek,
           s.passphrase_salt,
           s.view_count,
           s.max_views,
           s.expires_at
      FROM public.share_sessions ss
      JOIN public.shared_links s ON s.id = ss.share_link_id
     WHERE ss.share_link_id = p_share_id
       AND ss.token_hash = p_session_token_hash
       AND ss.expires_at > now()
       AND s.revoked_at IS NULL
       AND s.locked_at IS NULL
       AND s.expires_at > now();
END $$;

REVOKE ALL ON FUNCTION public.read_share_with_session(uuid, bytea)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.read_share_with_session(uuid, bytea)
  TO service_role;

CREATE OR REPLACE FUNCTION public.revoke_share(p_share_id uuid)
RETURNS timestamptz
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_owner   uuid := auth.uid();
  v_revoked timestamptz;
BEGIN
  IF v_owner IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'AUTH_REQUIRED';
  END IF;

  IF p_share_id IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'NOT_FOUND';
  END IF;

  UPDATE public.shared_links
     SET revoked_at = coalesce(revoked_at, now())
   WHERE id = p_share_id
     AND owner_id = v_owner
  RETURNING revoked_at INTO v_revoked;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'NOT_FOUND';
  END IF;

  DELETE FROM public.share_sessions WHERE share_link_id = p_share_id;
  DELETE FROM public.share_verifications WHERE share_link_id = p_share_id;

  RETURN v_revoked;
END $$;

REVOKE ALL ON FUNCTION public.revoke_share(uuid)
  FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.revoke_share(uuid)
  TO authenticated;

CREATE OR REPLACE FUNCTION public.list_own_shares()
RETURNS TABLE (
  id                   uuid,
  recipient_ciphertext bytea,
  item_count           int,
  expires_at           timestamptz,
  max_views            int,
  view_count           int,
  revoked_at           timestamptz,
  locked_at            timestamptz,
  created_at           timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_owner uuid := auth.uid();
BEGIN
  IF v_owner IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'AUTH_REQUIRED';
  END IF;

  RETURN QUERY
    SELECT s.id,
           s.recipient_ciphertext,
           s.item_count,
           s.expires_at,
           s.max_views,
           s.view_count,
           s.revoked_at,
           s.locked_at,
           s.created_at
      FROM public.shared_links s
     WHERE s.owner_id = v_owner
     ORDER BY s.created_at DESC;
END $$;

REVOKE ALL ON FUNCTION public.list_own_shares()
  FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.list_own_shares()
  TO authenticated;

NOTIFY pgrst, 'reload schema';
