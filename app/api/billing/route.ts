import { NextResponse } from 'next/server';
import type { BillingStatusDto, PlanId } from '@/contracts/billing';
import { refuseShareJson } from '@/lib/share-http';
import { readErrorBits, sessionRefusalStatus } from '@/lib/signup-errors';
import { createServerSupabase } from '@/lib/supabase/server';

export const runtime = 'nodejs';

function checkoutConfigured(): boolean {
  return Boolean(
    process.env.BILLING_CHECKOUT_PRO_URL ||
    process.env.BILLING_CHECKOUT_STUDIO_URL ||
    process.env.BILLING_CHECKOUT_FOUNDING_URL,
  );
}

export async function GET() {
  try {
    const supabase = await createServerSupabase();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();
    if (!user) {
      const status = sessionRefusalStatus(authError);
      return refuseShareJson(status, status === 503 ? 'AUTH_UNAVAILABLE' : 'AUTH_REQUIRED');
    }

    const { data, error } = await supabase.rpc('get_own_plan_usage');
    if (error) throw error;
    const row = Array.isArray(data) ? data[0] : data;

    const payload: BillingStatusDto = {
      plan: (row?.plan ?? 'free') as PlanId,
      status: (row?.status ?? 'active') as BillingStatusDto['status'],
      billingInterval: (row?.billing_interval ?? 'monthly') as BillingStatusDto['billingInterval'],
      currentPeriodEnd: row?.current_period_end
        ? new Date(String(row.current_period_end)).toISOString()
        : null,
      cancelAtPeriodEnd: Boolean(row?.cancel_at_period_end),
      sharesUsedMonth: Number(row?.shares_used_month ?? 0),
      sharesLimit:
        row?.shares_limit === null || row?.shares_limit === undefined
          ? null
          : Number(row.shares_limit),
      requestsUsedMonth: Number(row?.requests_used_month ?? 0),
      requestsLimit:
        row?.requests_limit === null || row?.requests_limit === undefined
          ? null
          : Number(row.requests_limit),
      periodResetsAt: row?.period_resets_at
        ? new Date(String(row.period_resets_at)).toISOString()
        : new Date().toISOString(),
      checkoutConfigured: checkoutConfigured(),
      portalUrl: process.env.BILLING_PORTAL_URL ?? null,
    };

    return NextResponse.json(payload, {
      status: 200,
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (err) {
    const bits = readErrorBits(err);
    console.error('billing: status failed', bits.code || 'no-code', bits.status);
    return refuseShareJson(500, 'BILLING_STATUS_FAILED');
  }
}
