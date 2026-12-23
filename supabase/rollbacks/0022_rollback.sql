-- 0022_rollback.sql
DROP FUNCTION IF EXISTS public.revoke_all_active_agent_grants();
DROP FUNCTION IF EXISTS public.revoke_agent_grant(uuid);
DROP FUNCTION IF EXISTS public.deny_agent_grant(uuid);
DROP FUNCTION IF EXISTS public.approve_agent_grant(uuid, text);
DROP FUNCTION IF EXISTS public.list_own_agent_grants(int);
DROP FUNCTION IF EXISTS public.create_agent_grant(text, text, text[], int);
DROP TABLE IF EXISTS public.agent_grants;
