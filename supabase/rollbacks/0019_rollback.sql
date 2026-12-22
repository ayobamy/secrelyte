-- 0019_rollback.sql
DROP FUNCTION IF EXISTS public.mark_engagement_item_rotated(uuid);
DROP FUNCTION IF EXISTS public.end_engagement(uuid);
DROP FUNCTION IF EXISTS public.list_own_engagements();
DROP FUNCTION IF EXISTS public.attach_engagement_item(uuid, text, uuid, text, text);
DROP FUNCTION IF EXISTS public.create_engagement(uuid, text, text);
DROP TABLE IF EXISTS public.engagement_items;
DROP TABLE IF EXISTS public.engagements;
