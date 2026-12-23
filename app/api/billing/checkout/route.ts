import { NextResponse } from 'next/server';
import { CheckoutPlanInput } from '@/contracts/billing';
import { fromThisSite, readBoundedJson, refuseShareJson } from '@/lib/share-http';
import { readErrorBits, sessionRefusalStatus } from '@/lib/signup-errors';
import { createServerSupabase } from '@/lib/supabase/server';

export const runtime = 'nodejs';

function checkoutUrlForPlan(plan: 'pro' | 'studio' | 'founding_pro'): string | null {
  if (plan === 'pro') return process.env.BILLING_CHECKOUT_PRO_URL ?? null;
  if (plan === 'studio') return process.env.BILLING_CHECKOUT_STUDIO_URL ?? null;
  return process.env.BILLING_CHECKOUT_FOUNDING_URL ?? null;
}

export async function POST(req: Request) {
  if (!fromThisSite(req)) return refuseShareJson(403, 'FORBIDDEN');
  const body = await readBoundedJson(req, 1_024);
  if (!body.ok) return refuseShareJson(body.status, body.error);
  const parsed = CheckoutPlanInput.safeParse(body.body);
  if (!parsed.success) return refuseShareJson(400, 'INVALID_BODY');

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

    const baseUrl = checkoutUrlForPlan(parsed.data.plan);
    if (!baseUrl) {
      return refuseShareJson(503, 'BILLING_PROVIDER_NOT_CONFIGURED');
    }

    const target = new URL(baseUrl);
    if (user.email) {
      target.searchParams.set('customer_email', user.email);
    }

    return NextResponse.json(
      { checkoutUrl: target.toString() },
      { status: 200, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (err) {
    const bits = readErrorBits(err);
    console.error('billing: checkout failed', bits.code || 'no-code', bits.status);
    return refuseShareJson(500, 'BILLING_CHECKOUT_FAILED');
  }
}
