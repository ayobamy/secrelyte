-- 0021_rollback.sql
DROP FUNCTION IF EXISTS public.list_own_guard_events(int);
DROP FUNCTION IF EXISTS public.record_guard_event(text, text, text, text, text);
DROP FUNCTION IF EXISTS public.list_own_guard_projects();
DROP FUNCTION IF EXISTS public.upsert_guard_project(text, int, boolean, boolean, boolean, boolean);
DROP TABLE IF EXISTS public.guard_events;
DROP TABLE IF EXISTS public.guard_projects;
