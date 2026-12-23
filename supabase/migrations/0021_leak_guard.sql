-- 0021_leak_guard.sql
-- Zero-knowledge exact-match leak guard metadata: guarded project configurations and
-- zero-plaintext leak interception events (key name + 8..16 hex match ID prefix only).
-- The local HMAC-SHA-256 guard key and hash index never leave the user's device.

CREATE TABLE public.guard_projects (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id             uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  product_slug        text NOT NULL CHECK (product_slug ~ '^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$'),
  keys_indexed        int NOT NULL DEFAULT 0 CHECK (keys_indexed >= 0 AND keys_indexed <= 50000),
  git_hook_active     boolean NOT NULL DEFAULT true,
  claude_hook_active  boolean NOT NULL DEFAULT true,
  codex_hook_active   boolean NOT NULL DEFAULT true,
  clipboard_opt_in    boolean NOT NULL DEFAULT false,
  last_synced_at      timestamptz NOT NULL DEFAULT now(),
  created_at          timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, product_slug)
);

CREATE TABLE public.guard_events (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  project_slug      text NOT NULL CHECK (project_slug ~ '^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$'),
  source_surface    text NOT NULL CHECK (char_length(source_surface) BETWEEN 1 AND 120),
  matched_key_name  text NOT NULL CHECK (char_length(matched_key_name) BETWEEN 1 AND 120),
  match_hash_prefix text NOT NULL CHECK (match_hash_prefix ~ '^[0-9a-f]{8,16}$'),
  action_taken      text NOT NULL CHECK (action_taken IN ('blocked_commit', 'redacted_locally', 'blocked_paste')),
  detected_at       timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX guard_projects_user_idx ON public.guard_projects (user_id, last_synced_at DESC);
CREATE INDEX guard_events_user_detected_idx ON public.guard_events (user_id, detected_at DESC);

ALTER TABLE public.guard_projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.guard_projects FORCE ROW LEVEL SECURITY;
ALTER TABLE public.guard_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.guard_events FORCE ROW LEVEL SECURITY;

REVOKE ALL ON public.guard_projects FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.guard_events FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.upsert_guard_project(
  p_product_slug       text,
  p_keys_indexed       int,
  p_git_hook_active    boolean DEFAULT true,
  p_claude_hook_active boolean DEFAULT true,
  p_codex_hook_active  boolean DEFAULT true,
  p_clipboard_opt_in   boolean DEFAULT false
)
RETURNS public.guard_projects
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid           uuid := auth.uid();
  v_plan          text := 'free';
  v_exists        boolean := false;
  v_project_count int := 0;
  v_row           public.guard_projects;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'AUTH_REQUIRED' USING ERRCODE = 'P0001';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('guard_projects:' || v_uid::text));

  SELECT up.plan INTO v_plan
    FROM public.user_plans up
   WHERE up.user_id = v_uid;
  v_plan := COALESCE(v_plan, 'free');

  SELECT EXISTS (
    SELECT 1 FROM public.guard_projects gp
     WHERE gp.user_id = v_uid AND gp.product_slug = p_product_slug
  ) INTO v_exists;

  IF NOT v_exists AND v_plan = 'free' THEN
    SELECT count(*)::int INTO v_project_count
      FROM public.guard_projects gp
     WHERE gp.user_id = v_uid;

    IF v_project_count >= 1 THEN
      RAISE EXCEPTION 'GUARD_PROJECT_CAP_REACHED' USING ERRCODE = 'P0001';
    END IF;
  END IF;

  INSERT INTO public.guard_projects (
    user_id,
    product_slug,
    keys_indexed,
    git_hook_active,
    claude_hook_active,
    codex_hook_active,
    clipboard_opt_in,
    last_synced_at
  )
  VALUES (
    v_uid,
    p_product_slug,
    p_keys_indexed,
    p_git_hook_active,
    p_claude_hook_active,
    p_codex_hook_active,
    p_clipboard_opt_in,
    now()
  )
  ON CONFLICT (user_id, product_slug) DO UPDATE SET
    keys_indexed = EXCLUDED.keys_indexed,
    git_hook_active = EXCLUDED.git_hook_active,
    claude_hook_active = EXCLUDED.claude_hook_active,
    codex_hook_active = EXCLUDED.codex_hook_active,
    clipboard_opt_in = EXCLUDED.clipboard_opt_in,
    last_synced_at = now()
  RETURNING * INTO v_row;

  RETURN v_row;
END $$;

REVOKE ALL ON FUNCTION public.upsert_guard_project(text, int, boolean, boolean, boolean, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.upsert_guard_project(text, int, boolean, boolean, boolean, boolean) TO authenticated;

CREATE OR REPLACE FUNCTION public.list_own_guard_projects()
RETURNS TABLE (
  id                  uuid,
  product_slug        text,
  keys_indexed        int,
  git_hook_active     boolean,
  claude_hook_active  boolean,
  codex_hook_active   boolean,
  clipboard_opt_in    boolean,
  last_synced_at      timestamptz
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
    gp.id,
    gp.product_slug,
    gp.keys_indexed,
    gp.git_hook_active,
    gp.claude_hook_active,
    gp.codex_hook_active,
    gp.clipboard_opt_in,
    gp.last_synced_at
  FROM public.guard_projects gp
  WHERE gp.user_id = v_uid
  ORDER BY gp.last_synced_at DESC;
END $$;

REVOKE ALL ON FUNCTION public.list_own_guard_projects() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.list_own_guard_projects() TO authenticated;

CREATE OR REPLACE FUNCTION public.record_guard_event(
  p_project_slug      text,
  p_source_surface    text,
  p_matched_key_name  text,
  p_match_hash_prefix text,
  p_action_taken      text
)
RETURNS public.guard_events
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_row public.guard_events;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'AUTH_REQUIRED' USING ERRCODE = 'P0001';
  END IF;

  INSERT INTO public.guard_events (
    user_id,
    project_slug,
    source_surface,
    matched_key_name,
    match_hash_prefix,
    action_taken
  )
  VALUES (
    v_uid,
    p_project_slug,
    p_source_surface,
    p_matched_key_name,
    p_match_hash_prefix,
    p_action_taken
  )
  RETURNING * INTO v_row;

  RETURN v_row;
END $$;

REVOKE ALL ON FUNCTION public.record_guard_event(text, text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_guard_event(text, text, text, text, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.list_own_guard_events(p_limit int DEFAULT 50)
RETURNS TABLE (
  id                uuid,
  project_slug      text,
  source_surface    text,
  matched_key_name  text,
  match_hash_prefix text,
  action_taken      text,
  detected_at       timestamptz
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
    ge.id,
    ge.project_slug,
    ge.source_surface,
    ge.matched_key_name,
    ge.match_hash_prefix,
    ge.action_taken,
    ge.detected_at
  FROM public.guard_events ge
  WHERE ge.user_id = v_uid
  ORDER BY ge.detected_at DESC
  LIMIT GREATEST(1, LEAST(COALESCE(p_limit, 50), 200));
END $$;

REVOKE ALL ON FUNCTION public.list_own_guard_events(int) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.list_own_guard_events(int) TO authenticated;
