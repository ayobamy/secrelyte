-- 0016_rollback.sql
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'purge-share-sessions') THEN
    PERFORM cron.unschedule('purge-share-sessions');
  END IF;
END $$;

DROP FUNCTION IF EXISTS public.list_own_shares();
DROP FUNCTION IF EXISTS public.revoke_share(uuid);
DROP FUNCTION IF EXISTS public.read_share_with_session(uuid, bytea);
DROP FUNCTION IF EXISTS public.verify_share_otp(uuid, bytea, bytea, int);
DROP FUNCTION IF EXISTS public.issue_share_otp(uuid, bytea, int);
DROP FUNCTION IF EXISTS public.resolve_share_by_id(uuid);
DROP FUNCTION IF EXISTS public.resolve_share_by_token_hash(bytea);
DROP TABLE IF EXISTS public.share_sessions;
NOTIFY pgrst, 'reload schema';
