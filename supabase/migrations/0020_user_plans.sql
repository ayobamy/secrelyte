-- 0020_user_plans.sql
-- User subscription entitlements and monthly usage counters for Free/Pro/Studio/Team plans.
-- Server-side Merchant of Record webhooks update user_plans via service_role RPC only;
-- authenticated users read their own plan and monthly usage via get_own_plan_usage().

CREATE TABLE public.user_plans (
  user_id                  uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  plan                     text NOT NULL DEFAULT 'free'
                           CHECK (plan IN ('free', 'pro', 'studio', 'team', 'founding_pro')),
  status                   text NOT NULL DEFAULT 'active'
                           CHECK (status IN ('active', 'past_due', 'canceled')),
  billing_interval         text NOT NULL DEFAULT 'monthly'
                           CHECK (billing_interval IN ('monthly', 'yearly')),
  provider                 text CHECK (provider IS NULL OR provider IN ('polar', 'paddle', 'lemon_squeezy')),
  provider_customer_id     text,
  provider_subscription_id text,
  current_period_end       timestamptz,
  cancel_at_period_end     boolean NOT NULL DEFAULT false,
  updated_at               timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.user_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_plans FORCE ROW LEVEL SECURITY;

REVOKE ALL ON public.user_plans FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_own_plan_usage()
RETURNS TABLE (
  plan                 text,
  status               text,
  billing_interval     text,
  current_period_end   timestamptz,
  cancel_at_period_end boolean,
  shares_used_month    int,
  shares_limit         int,
  requests_used_month  int,
  requests_limit       int,
  period_resets_at     timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid        uuid := auth.uid();
  v_plan_row   public.user_plans%ROWTYPE;
  v_plan       text := 'free';
  v_status     text := 'active';
  v_interval   text := 'monthly';
  v_period_end timestamptz := NULL;
  v_cancel_end boolean := false;
  v_month_start timestamptz := date_trunc('month', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC';
  v_month_next  timestamptz := (date_trunc('month', now() AT TIME ZONE 'UTC') + interval '1 month') AT TIME ZONE 'UTC';
  v_shares     int := 0;
  v_requests   int := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'AUTH_REQUIRED' USING ERRCODE = 'P0001';
  END IF;

  SELECT * INTO v_plan_row
    FROM public.user_plans
   WHERE user_id = v_uid;

  IF FOUND THEN
    v_plan := v_plan_row.plan;
    v_status := v_plan_row.status;
    v_interval := v_plan_row.billing_interval;
    v_period_end := v_plan_row.current_period_end;
    v_cancel_end := v_plan_row.cancel_at_period_end;
  END IF;

  SELECT count(*)::int INTO v_shares
    FROM public.shared_links
   WHERE owner_id = v_uid
     AND created_at >= v_month_start;

  SELECT count(*)::int INTO v_requests
    FROM public.secret_requests
   WHERE user_id = v_uid
     AND created_at >= v_month_start;

  RETURN QUERY SELECT
    v_plan,
    v_status,
    v_interval,
    v_period_end,
    v_cancel_end,
    v_shares,
    CASE WHEN v_plan = 'free' THEN 5 ELSE NULL END,
    v_requests,
    CASE WHEN v_plan = 'free' THEN 2 ELSE NULL END,
    v_month_next;
END $$;

REVOKE ALL ON FUNCTION public.get_own_plan_usage() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_own_plan_usage() TO authenticated;

CREATE OR REPLACE FUNCTION public.set_user_plan_from_webhook(
  p_user_id                  uuid,
  p_plan                     text,
  p_status                   text,
  p_billing_interval         text,
  p_provider                 text,
  p_provider_customer_id     text,
  p_provider_subscription_id text,
  p_current_period_end       timestamptz,
  p_cancel_at_period_end     boolean
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.user_plans (
    user_id, plan, status, billing_interval, provider,
    provider_customer_id, provider_subscription_id,
    current_period_end, cancel_at_period_end, updated_at
  ) VALUES (
    p_user_id, p_plan, p_status, p_billing_interval, p_provider,
    p_provider_customer_id, p_provider_subscription_id,
    p_current_period_end, COALESCE(p_cancel_at_period_end, false), now()
  )
  ON CONFLICT (user_id) DO UPDATE SET
    plan = EXCLUDED.plan,
    status = EXCLUDED.status,
    billing_interval = EXCLUDED.billing_interval,
    provider = EXCLUDED.provider,
    provider_customer_id = EXCLUDED.provider_customer_id,
    provider_subscription_id = EXCLUDED.provider_subscription_id,
    current_period_end = EXCLUDED.current_period_end,
    cancel_at_period_end = EXCLUDED.cancel_at_period_end,
    updated_at = now();
END $$;

REVOKE ALL ON FUNCTION public.set_user_plan_from_webhook(uuid, text, text, text, text, text, text, timestamptz, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_user_plan_from_webhook(uuid, text, text, text, text, text, text, timestamptz, boolean) TO service_role;
