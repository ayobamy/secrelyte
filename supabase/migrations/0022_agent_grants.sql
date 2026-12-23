-- 0022_agent_grants.sql
-- Scoped, expiring agent credential grants (handles & metadata only, zero plaintext).
-- Two distinct expiries:
--   1. approval_expires_at (5 minutes): pending request window closes cleanly.
--   2. lease_expires_at (5..60 minutes, default 15m): approved session auto-revokes.

CREATE TABLE public.agent_grants (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id             uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  agent_name          text NOT NULL CHECK (char_length(agent_name) BETWEEN 1 AND 64),
  project_slug        text NOT NULL CHECK (project_slug ~ '^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$'),
  key_names           text[] NOT NULL CHECK (cardinality(key_names) BETWEEN 1 AND 20),
  status              text NOT NULL DEFAULT 'pending'
                      CHECK (status IN ('pending', 'approved', 'denied', 'revoked', 'expired')),
  lease_minutes       int NOT NULL DEFAULT 15 CHECK (lease_minutes BETWEEN 5 AND 60),
  approval_expires_at timestamptz NOT NULL DEFAULT (now() + interval '5 minutes'),
  approved_at         timestamptz,
  lease_expires_at    timestamptz,
  revoked_at          timestamptz,
  approval_source     text CHECK (approval_source IS NULL OR approval_source IN ('web', 'mobile_pwa', 'cli')),
  created_at          timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX agent_grants_user_created_idx ON public.agent_grants (user_id, created_at DESC);

ALTER TABLE public.agent_grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agent_grants FORCE ROW LEVEL SECURITY;

REVOKE ALL ON public.agent_grants FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.create_agent_grant(
  p_agent_name    text,
  p_project_slug  text,
  p_key_names     text[],
  p_lease_minutes int DEFAULT 15
)
RETURNS public.agent_grants
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_row public.agent_grants;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'AUTH_REQUIRED' USING ERRCODE = 'P0001';
  END IF;

  INSERT INTO public.agent_grants (
    user_id,
    agent_name,
    project_slug,
    key_names,
    status,
    lease_minutes,
    approval_expires_at
  )
  VALUES (
    v_uid,
    p_agent_name,
    p_project_slug,
    p_key_names,
    'pending',
    GREATEST(5, LEAST(COALESCE(p_lease_minutes, 15), 60)),
    now() + interval '5 minutes'
  )
  RETURNING * INTO v_row;

  RETURN v_row;
END $$;

REVOKE ALL ON FUNCTION public.create_agent_grant(text, text, text[], int) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_agent_grant(text, text, text[], int) TO authenticated;

CREATE OR REPLACE FUNCTION public.list_own_agent_grants(p_limit int DEFAULT 50)
RETURNS TABLE (
  id                  uuid,
  agent_name          text,
  project_slug        text,
  key_names           text[],
  status              text,
  lease_minutes       int,
  approval_expires_at timestamptz,
  approved_at         timestamptz,
  lease_expires_at    timestamptz,
  revoked_at          timestamptz,
  approval_source     text,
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
  SELECT
    g.id,
    g.agent_name,
    g.project_slug,
    g.key_names,
    CASE
      WHEN g.status = 'pending' AND g.approval_expires_at <= now() THEN 'expired'
      WHEN g.status = 'approved' AND g.lease_expires_at IS NOT NULL AND g.lease_expires_at <= now() THEN 'expired'
      ELSE g.status
    END AS status,
    g.lease_minutes,
    g.approval_expires_at,
    g.approved_at,
    g.lease_expires_at,
    g.revoked_at,
    g.approval_source,
    g.created_at
  FROM public.agent_grants g
  WHERE g.user_id = v_uid
  ORDER BY g.created_at DESC
  LIMIT GREATEST(1, LEAST(COALESCE(p_limit, 50), 200));
END $$;

REVOKE ALL ON FUNCTION public.list_own_agent_grants(int) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.list_own_agent_grants(int) TO authenticated;

CREATE OR REPLACE FUNCTION public.approve_agent_grant(
  p_grant_id        uuid,
  p_approval_source text DEFAULT 'web'
)
RETURNS public.agent_grants
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_row public.agent_grants;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'AUTH_REQUIRED' USING ERRCODE = 'P0001';
  END IF;

  SELECT * INTO v_row
    FROM public.agent_grants
   WHERE id = p_grant_id AND user_id = v_uid
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'GRANT_NOT_FOUND' USING ERRCODE = 'P0001';
  END IF;

  IF v_row.status <> 'pending' THEN
    RAISE EXCEPTION 'GRANT_NOT_PENDING' USING ERRCODE = 'P0001';
  END IF;

  IF v_row.approval_expires_at <= now() THEN
    UPDATE public.agent_grants
       SET status = 'expired'
     WHERE id = p_grant_id;
    RAISE EXCEPTION 'GRANT_APPROVAL_EXPIRED' USING ERRCODE = 'P0001';
  END IF;

  UPDATE public.agent_grants
     SET status = 'approved',
         approved_at = now(),
         lease_expires_at = now() + make_interval(mins => v_row.lease_minutes),
         approval_source = COALESCE(p_approval_source, 'web')
   WHERE id = p_grant_id
   RETURNING * INTO v_row;

  RETURN v_row;
END $$;

REVOKE ALL ON FUNCTION public.approve_agent_grant(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.approve_agent_grant(uuid, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.deny_agent_grant(p_grant_id uuid)
RETURNS public.agent_grants
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_row public.agent_grants;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'AUTH_REQUIRED' USING ERRCODE = 'P0001';
  END IF;

  UPDATE public.agent_grants
     SET status = 'denied',
         revoked_at = now()
   WHERE id = p_grant_id
     AND user_id = v_uid
     AND status = 'pending'
     AND approval_expires_at > now()
   RETURNING * INTO v_row;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'GRANT_NOT_PENDING' USING ERRCODE = 'P0001';
  END IF;

  RETURN v_row;
END $$;

REVOKE ALL ON FUNCTION public.deny_agent_grant(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.deny_agent_grant(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.revoke_agent_grant(p_grant_id uuid)
RETURNS public.agent_grants
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_row public.agent_grants;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'AUTH_REQUIRED' USING ERRCODE = 'P0001';
  END IF;

  UPDATE public.agent_grants
     SET status = 'revoked',
         revoked_at = now()
   WHERE id = p_grant_id
     AND user_id = v_uid
     AND status IN ('pending', 'approved')
   RETURNING * INTO v_row;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'GRANT_NOT_ACTIVE' USING ERRCODE = 'P0001';
  END IF;

  RETURN v_row;
END $$;

REVOKE ALL ON FUNCTION public.revoke_agent_grant(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.revoke_agent_grant(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.revoke_all_active_agent_grants()
RETURNS int
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid   uuid := auth.uid();
  v_count int := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'AUTH_REQUIRED' USING ERRCODE = 'P0001';
  END IF;

  UPDATE public.agent_grants
     SET status = 'revoked',
         revoked_at = now()
   WHERE user_id = v_uid
     AND status IN ('pending', 'approved');

  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END $$;

REVOKE ALL ON FUNCTION public.revoke_all_active_agent_grants() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.revoke_all_active_agent_grants() TO authenticated;
