-- 0020_rollback.sql
DROP FUNCTION IF EXISTS public.set_user_plan_from_webhook(uuid, text, text, text, text, text, text, timestamptz, boolean);
DROP FUNCTION IF EXISTS public.get_own_plan_usage();
DROP TABLE IF EXISTS public.user_plans;
