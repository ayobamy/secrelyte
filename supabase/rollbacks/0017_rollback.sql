-- Rollback for 0017_audit_append_and_verify.sql
-- Leaves 0007_audit_log append-only guarantees intact without granting new access.

DROP FUNCTION IF EXISTS public.list_own_audit_chain(int);
DROP FUNCTION IF EXISTS public.append_audit_event(uuid, text, text, uuid, text, text);
DROP INDEX IF EXISTS public.idx_audit_user_id_seq;

NOTIFY pgrst, 'reload schema';
