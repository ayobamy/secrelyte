-- 0019_engagements.sql
-- Client engagements and one-click offboarding: group share links and secret requests under a
-- client or contractor engagement, revoke all active links atomically in one action, and track
-- provider rotation completion without ever touching plaintext secret values.

CREATE TABLE public.engagements (
  id           uuid PRIMARY KEY,
  user_id      uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name         text NOT NULL CHECK (char_length(trim(name)) BETWEEN 1 AND 120),
  client_label text NOT NULL CHECK (char_length(trim(client_label)) BETWEEN 1 AND 120),
  status       text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'ended')),
  ended_at     timestamptz,
  created_at   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.engagement_items (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  engagement_id  uuid NOT NULL REFERENCES public.engagements(id) ON DELETE CASCADE,
  user_id        uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  item_type      text NOT NULL CHECK (item_type IN ('share', 'request')),
  item_id        uuid NOT NULL,
  key_label      text NOT NULL CHECK (char_length(trim(key_label)) BETWEEN 1 AND 120),
  provider_label text NOT NULL DEFAULT 'Other' CHECK (char_length(trim(provider_label)) BETWEEN 1 AND 60),
  rotated_at     timestamptz,
  created_at     timestamptz NOT NULL DEFAULT now(),
  UNIQUE (engagement_id, item_type, item_id)
);

ALTER TABLE public.engagements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.engagements FORCE ROW LEVEL SECURITY;
ALTER TABLE public.engagement_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.engagement_items FORCE ROW LEVEL SECURITY;

REVOKE ALL ON public.engagements FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.engagement_items FROM PUBLIC, anon, authenticated;

CREATE INDEX idx_engagements_user ON public.engagements (user_id, created_at DESC);
CREATE INDEX idx_engagement_items_eng ON public.engagement_items (engagement_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.create_engagement(
  p_id           uuid,
  p_name         text,
  p_client_label text
)
RETURNS timestamptz
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid        uuid := auth.uid();
  v_created_at timestamptz;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'AUTH_REQUIRED' USING ERRCODE = 'P0001';
  END IF;

  IF p_name IS NULL OR char_length(trim(p_name)) < 1 OR char_length(trim(p_name)) > 120 THEN
    RAISE EXCEPTION 'INVALID_ENGAGEMENT' USING ERRCODE = 'P0001';
  END IF;

  IF p_client_label IS NULL OR char_length(trim(p_client_label)) < 1 OR char_length(trim(p_client_label)) > 120 THEN
    RAISE EXCEPTION 'INVALID_ENGAGEMENT' USING ERRCODE = 'P0001';
  END IF;

  INSERT INTO public.engagements (id, user_id, name, client_label)
  VALUES (p_id, v_uid, trim(p_name), trim(p_client_label))
  RETURNING created_at INTO v_created_at;

  RETURN v_created_at;
END $$;

REVOKE ALL ON FUNCTION public.create_engagement(uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_engagement(uuid, text, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.attach_engagement_item(
  p_engagement_id  uuid,
  p_item_type      text,
  p_item_id        uuid,
  p_key_label      text,
  p_provider_label text DEFAULT 'Other'
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_row_id uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'AUTH_REQUIRED' USING ERRCODE = 'P0001';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.engagements
     WHERE id = p_engagement_id AND user_id = v_uid AND status = 'active'
  ) THEN
    RAISE EXCEPTION 'NOT_FOUND' USING ERRCODE = 'P0001';
  END IF;

  IF p_item_type = 'share' THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.shared_links
       WHERE id = p_item_id AND owner_id = v_uid
    ) THEN
      RAISE EXCEPTION 'NOT_FOUND' USING ERRCODE = 'P0001';
    END IF;
  ELSIF p_item_type = 'request' THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.secret_requests
       WHERE id = p_item_id AND user_id = v_uid
    ) THEN
      RAISE EXCEPTION 'NOT_FOUND' USING ERRCODE = 'P0001';
    END IF;
  ELSE
    RAISE EXCEPTION 'INVALID_ITEM_TYPE' USING ERRCODE = 'P0001';
  END IF;

  INSERT INTO public.engagement_items (
    engagement_id, user_id, item_type, item_id, key_label, provider_label
  ) VALUES (
    p_engagement_id, v_uid, p_item_type, p_item_id, trim(p_key_label),
    COALESCE(NULLIF(trim(p_provider_label), ''), 'Other')
  )
  ON CONFLICT (engagement_id, item_type, item_id) DO UPDATE
    SET key_label = EXCLUDED.key_label,
        provider_label = EXCLUDED.provider_label
  RETURNING id INTO v_row_id;

  RETURN v_row_id;
END $$;

REVOKE ALL ON FUNCTION public.attach_engagement_item(uuid, text, uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.attach_engagement_item(uuid, text, uuid, text, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.list_own_engagements()
RETURNS TABLE (
  id           uuid,
  name         text,
  client_label text,
  status       text,
  ended_at     timestamptz,
  created_at   timestamptz,
  items        jsonb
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
    SELECT e.id,
           e.name,
           e.client_label,
           e.status,
           e.ended_at,
           e.created_at,
           COALESCE(
             (
               SELECT jsonb_agg(
                 jsonb_build_object(
                   'id', ei.id,
                   'itemType', ei.item_type,
                   'itemId', ei.item_id,
                   'keyLabel', ei.key_label,
                   'providerLabel', ei.provider_label,
                   'rotatedAt', ei.rotated_at,
                   'createdAt', ei.created_at,
                   'viewCount', CASE
                     WHEN ei.item_type = 'share' THEN COALESCE(sl.view_count, 0)
                     ELSE CASE WHEN sr.submitted_at IS NOT NULL THEN 1 ELSE 0 END
                   END,
                   'revokedAt', CASE
                     WHEN ei.item_type = 'share' THEN sl.revoked_at
                     ELSE sr.revoked_at
                   END,
                   'expiresAt', CASE
                     WHEN ei.item_type = 'share' THEN sl.expires_at
                     ELSE sr.expires_at
                   END
                 )
                 ORDER BY ei.created_at DESC
               )
               FROM public.engagement_items ei
               LEFT JOIN public.shared_links sl
                 ON ei.item_type = 'share' AND sl.id = ei.item_id
               LEFT JOIN public.secret_requests sr
                 ON ei.item_type = 'request' AND sr.id = ei.item_id
               WHERE ei.engagement_id = e.id
             ),
             '[]'::jsonb
           ) AS items
      FROM public.engagements e
     WHERE e.user_id = v_uid
     ORDER BY e.created_at DESC
     LIMIT 50;
END $$;

REVOKE ALL ON FUNCTION public.list_own_engagements() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.list_own_engagements() TO authenticated;

CREATE OR REPLACE FUNCTION public.end_engagement(p_engagement_id uuid)
RETURNS TABLE (
  revoked_shares   int,
  revoked_requests int,
  ended_at         timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid              uuid := auth.uid();
  v_now              timestamptz := now();
  v_revoked_shares   int := 0;
  v_revoked_requests int := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'AUTH_REQUIRED' USING ERRCODE = 'P0001';
  END IF;

  UPDATE public.engagements
     SET status = 'ended',
         ended_at = v_now
   WHERE id = p_engagement_id
     AND user_id = v_uid
     AND status = 'active';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'NOT_FOUND' USING ERRCODE = 'P0001';
  END IF;

  -- Revoke all active attached share links and purge active sessions/verifications.
  WITH target_shares AS (
    SELECT ei.item_id
      FROM public.engagement_items ei
     WHERE ei.engagement_id = p_engagement_id
       AND ei.user_id = v_uid
       AND ei.item_type = 'share'
  ),
  revoked AS (
    UPDATE public.shared_links s
       SET revoked_at = v_now
      FROM target_shares t
     WHERE s.id = t.item_id
       AND s.owner_id = v_uid
       AND s.revoked_at IS NULL
    RETURNING s.id
  )
  SELECT count(*)::int INTO v_revoked_shares FROM revoked;

  DELETE FROM public.share_sessions ss
   USING public.engagement_items ei
   WHERE ei.engagement_id = p_engagement_id
     AND ei.user_id = v_uid
     AND ei.item_type = 'share'
     AND ss.share_link_id = ei.item_id;

  DELETE FROM public.share_verifications sv
   USING public.engagement_items ei
   WHERE ei.engagement_id = p_engagement_id
     AND ei.user_id = v_uid
     AND ei.item_type = 'share'
     AND sv.share_link_id = ei.item_id;

  -- Revoke all open attached secret requests and wipe any pending sealed_value.
  WITH target_reqs AS (
    SELECT ei.item_id
      FROM public.engagement_items ei
     WHERE ei.engagement_id = p_engagement_id
       AND ei.user_id = v_uid
       AND ei.item_type = 'request'
  ),
  revoked_r AS (
    UPDATE public.secret_requests r
       SET revoked_at = v_now,
           sealed_value = NULL
      FROM target_reqs t
     WHERE r.id = t.item_id
       AND r.user_id = v_uid
       AND r.accepted_at IS NULL
       AND r.revoked_at IS NULL
    RETURNING r.id
  )
  SELECT count(*)::int INTO v_revoked_requests FROM revoked_r;

  RETURN QUERY SELECT v_revoked_shares, v_revoked_requests, v_now;
END $$;

REVOKE ALL ON FUNCTION public.end_engagement(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.end_engagement(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.mark_engagement_item_rotated(p_item_id uuid)
RETURNS timestamptz
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_now timestamptz := now();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'AUTH_REQUIRED' USING ERRCODE = 'P0001';
  END IF;

  UPDATE public.engagement_items
     SET rotated_at = v_now
   WHERE id = p_item_id
     AND user_id = v_uid;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'NOT_FOUND' USING ERRCODE = 'P0001';
  END IF;

  RETURN v_now;
END $$;

REVOKE ALL ON FUNCTION public.mark_engagement_item_rotated(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.mark_engagement_item_rotated(uuid) TO authenticated;
