-- 0018_rollback.sql
DROP FUNCTION IF EXISTS public.revoke_secret_request(uuid);
DROP FUNCTION IF EXISTS public.accept_secret_request(uuid);
DROP FUNCTION IF EXISTS public.submit_secret_request(bytea, bytea);
DROP FUNCTION IF EXISTS public.resolve_secret_request_by_token_hash(bytea);
DROP FUNCTION IF EXISTS public.list_own_secret_requests();
DROP FUNCTION IF EXISTS public.create_secret_request(uuid, uuid, bytea, text, bytea, bytea, int);
DROP TABLE IF EXISTS public.secret_requests;
