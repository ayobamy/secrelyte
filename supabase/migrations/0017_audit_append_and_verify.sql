-- 0017_audit_append_and_verify.sql
-- Serialized SHA-256 hash-chained audit append (service_role) and owner-scoped chain
-- read RPC (authenticated) for Phase 6 verifiable timeline and export.

CREATE INDEX IF NOT EXISTS idx_audit_user_id_seq
  ON public.audit_log (user_id, id DESC);

CREATE OR REPLACE FUNCTION public.append_audit_event(
  p_user_id           uuid,
  p_event_type        text,
  p_resource_type     text,
  p_resource_id       uuid,
  p_canonical_actor   text,
  p_canonical_payload text
)
RETURNS TABLE (
  id             bigint,
  prev_hash      bytea,
  entry_hash     bytea,
  created_at_iso text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor      jsonb;
  v_payload    jsonb;
  v_prev_hash  bytea;
  v_created_at timestamptz;
  v_ts_iso     text;
  v_preimage   bytea;
  v_entry_hash bytea;
  v_id         bigint;
BEGIN
  IF p_user_id IS NULL
     OR p_event_type IS NULL
     OR length(p_event_type) NOT BETWEEN 1 AND 64
     OR p_canonical_actor IS NULL
     OR p_canonical_payload IS NULL
     OR octet_length(p_canonical_actor) > 4096
     OR octet_length(p_canonical_payload) > 4096 THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'INVALID_AUDIT_EVENT';
  END IF;

  IF p_resource_type IS NOT NULL AND length(p_resource_type) NOT BETWEEN 1 AND 64 THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'INVALID_AUDIT_EVENT';
  END IF;

  v_actor := p_canonical_actor::jsonb;
  v_payload := p_canonical_payload::jsonb;
  IF jsonb_typeof(v_actor) IS DISTINCT FROM 'object'
     OR jsonb_typeof(v_payload) IS DISTINCT FROM 'object' THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'INVALID_AUDIT_EVENT';
  END IF;

  -- Serialize appends per user so parallel requests form one linear hash chain.
  PERFORM pg_advisory_xact_lock(hashtextextended('audit:' || p_user_id::text, 0));

  SELECT a.entry_hash
    INTO v_prev_hash
    FROM public.audit_log a
   WHERE a.user_id = p_user_id
   ORDER BY a.id DESC
   LIMIT 1;

  IF v_prev_hash IS NULL THEN
    v_prev_hash := decode(repeat('00', 32), 'hex');
  END IF;

  v_created_at := clock_timestamp();
  v_ts_iso := to_char(v_created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"');
  v_preimage := v_prev_hash || convert_to(
    p_event_type || '|' ||
    coalesce(p_resource_type, '') || '|' ||
    coalesce(p_resource_id::text, '') || '|' ||
    p_canonical_actor || '|' ||
    p_canonical_payload || '|' ||
    v_ts_iso,
    'UTF8'
  );
  v_entry_hash := extensions.digest(v_preimage, 'sha256');

  INSERT INTO public.audit_log AS a (
    user_id, event_type, resource_type, resource_id, actor, payload, prev_hash, entry_hash, created_at
  ) VALUES (
    p_user_id, p_event_type, p_resource_type, p_resource_id, v_actor, v_payload, v_prev_hash, v_entry_hash, v_created_at
  )
  RETURNING a.id INTO v_id;

  RETURN QUERY SELECT v_id, v_prev_hash, v_entry_hash, v_ts_iso;
END $$;

REVOKE ALL ON FUNCTION public.append_audit_event(uuid, text, text, uuid, text, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.append_audit_event(uuid, text, text, uuid, text, text)
  TO service_role;

CREATE OR REPLACE FUNCTION public.list_own_audit_chain(p_limit int DEFAULT 5000)
RETURNS TABLE (
  id             bigint,
  event_type     text,
  resource_type  text,
  resource_id    uuid,
  actor          jsonb,
  payload        jsonb,
  prev_hash      bytea,
  entry_hash     bytea,
  created_at_iso text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_owner uuid := auth.uid();
  v_limit int := LEAST(GREATEST(coalesce(p_limit, 5000), 1), 10000);
BEGIN
  IF v_owner IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'AUTH_REQUIRED';
  END IF;

  RETURN QUERY
    SELECT a.id,
           a.event_type,
           a.resource_type,
           a.resource_id,
           a.actor,
           a.payload,
           a.prev_hash,
           a.entry_hash,
           to_char(a.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')
      FROM public.audit_log a
     WHERE a.user_id = v_owner
     ORDER BY a.id ASC
     LIMIT v_limit;
END $$;

REVOKE ALL ON FUNCTION public.list_own_audit_chain(int)
  FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.list_own_audit_chain(int)
  TO authenticated;

NOTIFY pgrst, 'reload schema';
