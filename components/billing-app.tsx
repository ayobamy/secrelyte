'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import type { BillingStatusDto, PlanId } from '@/contracts/billing';
import { AppFooter, Card, CardBody, CardFactBand } from '@/components/auth-shell';
import { SiteHeader } from '@/components/site-header';
import {
  ArrowDot,
  BusyDot,
  FIELD_INK,
  FIELD_QUIET,
  InlineAlert,
  PRIMARY_BUTTON,
  QUIET_BUTTON,
  SMALL_QUIET,
  StateDot,
} from '@/components/ui';

type LoadState =
  | { kind: 'loading' }
  | { kind: 'unauthenticated' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; data: BillingStatusDto };

const PLAN_LABELS: Record<PlanId, { name: string; price: string }> = {
  free: { name: 'Free', price: '$0 / month' },
  pro: { name: 'Pro', price: '$8 / month' },
  studio: { name: 'Studio', price: '$24 / month' },
  team: { name: 'Team', price: '$7 / user / month' },
  founding_pro: { name: 'Founding Pro', price: '$60 / year' },
};

function meterWidthClass(used: number, limit: number): string {
  if (limit <= 0) return 'w-0';
  const ratio = used / limit;
  if (ratio <= 0) return 'w-0';
  if (ratio <= 0.25) return 'w-1/4';
  if (ratio <= 0.5) return 'w-1/2';
  if (ratio <= 0.75) return 'w-3/4';
  return 'w-full';
}

function formatUtcDate(iso: string): string {
  return iso.slice(0, 10);
}

export function BillingApp() {
  const [state, setState] = useState<LoadState>({ kind: 'loading' });
  const [busyPlan, setBusyPlan] = useState<'pro' | 'studio' | 'founding_pro' | null>(null);
  const [checkoutNotice, setCheckoutNotice] = useState<string | null>(null);

  const fetchBilling = useCallback(async (): Promise<LoadState> => {
    try {
      const res = await fetch('/api/billing', { method: 'GET', cache: 'no-store' });
      if (res.status === 401) return { kind: 'unauthenticated' };
      if (!res.ok) {
        return { kind: 'error', message: 'Could not load billing status right now.' };
      }
      const data = (await res.json()) as BillingStatusDto;
      return { kind: 'ready', data };
    } catch {
      return { kind: 'error', message: 'Could not reach Secrelyte to load billing details.' };
    }
  }, []);

  useEffect(() => {
    let active = true;
    void fetchBilling().then((next) => {
      if (active) setState(next);
    });
    return () => {
      active = false;
    };
  }, [fetchBilling]);

  async function startCheckout(plan: 'pro' | 'studio' | 'founding_pro') {
    setBusyPlan(plan);
    setCheckoutNotice(null);
    try {
      const res = await fetch('/api/billing/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plan }),
      });
      if (res.status === 401) {
        setState({ kind: 'unauthenticated' });
        return;
      }
      if (res.status === 503) {
        setCheckoutNotice(
          'Checkout opens once Merchant of Record billing keys are configured for this environment.',
        );
        return;
      }
      if (!res.ok) {
        setCheckoutNotice('Could not start checkout right now. Try again shortly.');
        return;
      }
      const body = (await res.json()) as { checkoutUrl?: string };
      if (body.checkoutUrl) {
        window.location.assign(body.checkoutUrl);
      }
    } catch {
      setCheckoutNotice('Could not reach checkout right now.');
    } finally {
      setBusyPlan(null);
    }
  }

  return (
    <div className="app-field flex min-h-full flex-1 flex-col">
      <SiteHeader variant="app" current="account" />
      <main
        id="content"
        className="mx-auto w-full max-w-[1160px] flex-1 px-4 py-8 sm:px-6 sm:py-10"
      >
        {state.kind === 'loading' ? (
          <div className="space-y-6">
            <div>
              <h1 className="font-display text-[1.75rem] font-semibold tracking-[-0.025em] text-ink">
                Billing &amp; plan limits
              </h1>
              <p className="mt-1 text-sm text-muted">
                Charge humans, never machines or AI agents. Server enforces caps safely.
              </p>
            </div>
            <Card className="bg-l-raised">
              <CardBody className="space-y-4">
                <div className="h-5 w-44 animate-pulse rounded bg-l-raised-2" />
                <div className="h-8 w-full animate-pulse rounded bg-l-raised-2" />
                <div className="h-8 w-full animate-pulse rounded bg-l-raised-2" />
              </CardBody>
              <CardFactBand tone="neutral">Merchant of Record checkout</CardFactBand>
            </Card>
          </div>
        ) : state.kind === 'unauthenticated' ? (
          <div className="mx-auto max-w-[30rem] py-8">
            <Card className="bg-l-raised">
              <CardBody className="space-y-5">
                <div>
                  <p className="font-jmono text-xs text-signal-ink">Owner session required</p>
                  <h1 className="mt-2 font-display text-[1.5rem] font-semibold tracking-[-0.02em] text-ink">
                    Billing &amp; plan limits
                  </h1>
                  <p className="mt-2 text-sm leading-6 text-muted">
                    Sign in to view your current plan, monthly share and request link usage, and
                    upgrade options.
                  </p>
                </div>
                <div className="flex flex-col gap-3 sm:flex-row">
                  <Link
                    prefetch
                    href="/login"
                    className={`${PRIMARY_BUTTON} whitespace-nowrap sm:flex-1`}
                  >
                    Unlock vault
                    <ArrowDot />
                  </Link>
                  <Link
                    prefetch
                    href="/pricing"
                    className={`${QUIET_BUTTON} shrink-0 whitespace-nowrap`}
                  >
                    View public pricing
                  </Link>
                </div>
              </CardBody>
              <CardFactBand>Zero payment data touches Secrelyte servers</CardFactBand>
            </Card>
          </div>
        ) : state.kind === 'error' ? (
          <div className="mx-auto max-w-[34rem] space-y-5 py-8">
            <h1 className="font-display text-[1.75rem] font-semibold tracking-[-0.025em] text-ink">
              Billing &amp; plan limits
            </h1>
            <InlineAlert>{state.message}</InlineAlert>
            <button
              type="button"
              onClick={() => {
                setState({ kind: 'loading' });
                void fetchBilling().then(setState);
              }}
              className={QUIET_BUTTON}
            >
              Retry
            </button>
          </div>
        ) : (
          <div className="space-y-6">
            <header className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div>
                <h1 className="font-display text-[1.5rem] font-semibold tracking-[-0.025em] text-ink sm:text-[2rem]">
                  {state.data.plan === 'free'
                    ? 'Billing & plan limits'
                    : `${PLAN_LABELS[state.data.plan].name} subscription & billing`}
                </h1>
                <p className="mt-1 text-[13px] text-muted sm:text-sm">
                  {state.data.plan === 'free'
                    ? 'Charge humans, never machines or AI agents. Server enforces caps safely.'
                    : state.data.currentPeriodEnd
                      ? `Next renewal: ${formatUtcDate(state.data.currentPeriodEnd)} (${PLAN_LABELS[state.data.plan].price} via Merchant of Record)`
                      : `${PLAN_LABELS[state.data.plan].price} via Merchant of Record`}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2.5">
                {state.data.portalUrl ? (
                  <a
                    href={state.data.portalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`${SMALL_QUIET} h-9 px-4 whitespace-nowrap no-underline`}
                  >
                    Manage in billing portal
                  </a>
                ) : (
                  <Link
                    prefetch
                    href="/pricing"
                    className={`${SMALL_QUIET} h-9 px-4 whitespace-nowrap no-underline`}
                  >
                    View public pricing
                  </Link>
                )}
              </div>
            </header>

            {checkoutNotice ? (
              <div className="notice px-4 py-3 text-sm text-signal-ink" data-tone="attention">
                {checkoutNotice}
              </div>
            ) : null}

            {state.data.plan === 'free' ? (
              <>
                <Card className="bg-l-raised">
                  <CardBody className="space-y-5">
                    {(() => {
                      const shareCapHit =
                        state.data.sharesLimit !== null &&
                        state.data.sharesUsedMonth >= state.data.sharesLimit;
                      const reqCapHit =
                        state.data.requestsLimit !== null &&
                        state.data.requestsUsedMonth >= state.data.requestsLimit;
                      const capsHit = Number(shareCapHit) + Number(reqCapHit);
                      return (
                        <>
                          <div className="flex flex-col justify-between gap-2.5 lg:flex-row lg:items-center">
                            <div className="flex flex-wrap items-center gap-2.5">
                              <h2 className="text-[15px] font-semibold text-ink">
                                Current plan: Free
                              </h2>
                              <span className="rounded-full border border-line-strong bg-l-raised-2 px-2.5 py-0.5 font-jmono text-xs text-muted">
                                $0 / month
                              </span>
                              {capsHit > 0 ? (
                                <span className="inline-flex items-center gap-1.5 rounded-full border border-l-signal-line bg-inset px-2.5 py-0.5 font-jmono text-xs text-signal-ink">
                                  <StateDot tone="attention" />
                                  {capsHit} monthly {capsHit === 1 ? 'cap' : 'caps'} reached
                                </span>
                              ) : null}
                            </div>
                            <p className="text-xs text-muted">
                              Monthly share and request quotas reset on{' '}
                              <span className="font-jmono whitespace-nowrap text-ink">
                                {formatUtcDate(state.data.periodResetsAt)} (UTC)
                              </span>
                              .
                            </p>
                          </div>

                          <div className="space-y-4">
                            <div className="space-y-1.5">
                              <div className="flex flex-col gap-0.5 text-xs sm:flex-row sm:items-center sm:justify-between sm:gap-3">
                                <span className="text-muted">Share links this month</span>
                                <span
                                  className={`font-jmono whitespace-nowrap ${
                                    shareCapHit ? 'text-signal-ink' : 'text-ink'
                                  }`}
                                >
                                  {state.data.sharesUsedMonth} of {state.data.sharesLimit ?? 5} used
                                  {shareCapHit ? ' (cap reached)' : ''}
                                </span>
                              </div>
                              <div className="h-1.5 w-full overflow-hidden rounded-full bg-l-raised-2">
                                <div
                                  className={`h-full rounded-full ${
                                    shareCapHit ? 'bg-signal' : 'bg-sealed'
                                  } ${meterWidthClass(
                                    state.data.sharesUsedMonth,
                                    state.data.sharesLimit ?? 5,
                                  )}`}
                                />
                              </div>
                            </div>

                            <div className="space-y-1.5">
                              <div className="flex flex-col gap-0.5 text-xs sm:flex-row sm:items-center sm:justify-between sm:gap-3">
                                <span className="text-muted">Request links this month</span>
                                <span
                                  className={`font-jmono whitespace-nowrap ${
                                    reqCapHit ? 'text-signal-ink' : 'text-ink'
                                  }`}
                                >
                                  {state.data.requestsUsedMonth} of {state.data.requestsLimit ?? 2}{' '}
                                  used
                                  {reqCapHit ? ' (cap reached)' : ''}
                                </span>
                              </div>
                              <div className="h-1.5 w-full overflow-hidden rounded-full bg-l-raised-2">
                                <div
                                  className={`h-full rounded-full ${
                                    reqCapHit ? 'bg-signal' : 'bg-sealed'
                                  } ${meterWidthClass(
                                    state.data.requestsUsedMonth,
                                    state.data.requestsLimit ?? 2,
                                  )}`}
                                />
                              </div>
                            </div>
                          </div>
                        </>
                      );
                    })()}
                  </CardBody>
                </Card>

                <div className="grid gap-4 lg:grid-cols-3">
                  <div className="flex flex-col justify-between rounded-[12px] border border-l-signal-line bg-l-raised p-5 sm:p-6">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-[15px] font-semibold text-ink">Pro</h3>
                        <span className="rounded-full border border-l-signal-line bg-inset px-2.5 py-0.5 text-[11px] font-medium text-signal-ink">
                          Recommended
                        </span>
                      </div>
                      <p className="mt-3 font-display text-[1.75rem] font-semibold text-ink">
                        $8 <span className="text-sm font-normal text-muted">/ mo</span>
                      </p>
                      <p className="mt-0.5 text-xs text-muted">or $80 / year</p>
                      <p className="mt-4 text-xs leading-5 text-muted">
                        Unlimited share links and request links today, plus upcoming CLI, agent
                        grants, leak guard, and 1-year audit retention as they ship.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busyPlan !== null}
                      onClick={() => void startCheckout('pro')}
                      className={`${PRIMARY_BUTTON} mt-6`}
                    >
                      {busyPlan === 'pro' ? <BusyDot /> : null}
                      Upgrade to Pro
                    </button>
                  </div>

                  <div className="flex flex-col justify-between rounded-[12px] border border-line bg-l-raised p-5 sm:p-6">
                    <div>
                      <h3 className="text-[15px] font-semibold text-ink">Studio</h3>
                      <p className="mt-3 font-display text-[1.75rem] font-semibold text-ink">
                        $24 <span className="text-sm font-normal text-muted">/ mo</span>
                      </p>
                      <p className="mt-0.5 text-xs text-muted">flat, up to 5 people</p>
                      <p className="mt-4 text-xs leading-5 text-muted">
                        Client engagements, 1-click offboarding proof, and audit export today, plus
                        upcoming client handover and shared vaults.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busyPlan !== null}
                      onClick={() => void startCheckout('studio')}
                      className={`${FIELD_INK} mt-6 w-full justify-center`}
                    >
                      {busyPlan === 'studio' ? <BusyDot /> : null}
                      Upgrade to Studio
                    </button>
                  </div>

                  <div className="flex flex-col justify-between rounded-[12px] border border-line bg-l-raised p-5 sm:p-6">
                    <div>
                      <h3 className="text-[15px] font-semibold text-ink">Founding Pro</h3>
                      <p className="mt-3 font-display text-[1.75rem] font-semibold text-ink">
                        $60 <span className="text-sm font-normal text-muted">/ year</span>
                      </p>
                      <p className="mt-0.5 text-xs text-muted">first year (100 spots)</p>
                      <p className="mt-4 text-xs leading-5 text-muted">
                        Pre-sale funding our third-party cryptography review. Includes 12 months of
                        Pro entitlements as features ship.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busyPlan !== null}
                      onClick={() => void startCheckout('founding_pro')}
                      className={`${FIELD_QUIET} mt-6 w-full justify-center`}
                    >
                      {busyPlan === 'founding_pro' ? <BusyDot /> : null}
                      Claim Founding Pro
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <div className="space-y-5">
                <div
                  className="notice flex flex-col justify-between gap-2 px-5 py-4 sm:flex-row sm:items-center"
                  data-tone="sealed"
                >
                  <p className="text-sm font-medium text-sealed-ink">
                    {PLAN_LABELS[state.data.plan].name} plan is active (unlimited monthly share and
                    request links).
                  </p>
                  <span
                    className="pill h-auto shrink-0 gap-1.5 px-2.5 py-1 font-jmono text-xs"
                    data-tone="sealed"
                  >
                    <StateDot tone="sealed" />
                    {PLAN_LABELS[state.data.plan].name} active
                  </span>
                </div>

                <Card className="bg-l-raised">
                  <CardBody className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                    <div>
                      <h2 className="text-[15px] font-semibold text-ink">Cancel subscription</h2>
                      <p className="mt-1 text-xs leading-5 text-muted">
                        Your encrypted vault stays accessible under Free caps after the billing
                        period ends. No secrets are deleted.
                      </p>
                    </div>
                    {state.data.portalUrl ? (
                      <a
                        href={state.data.portalUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex h-9 shrink-0 items-center justify-center rounded-[8px] border border-l-exposed-border bg-inset px-4 text-xs font-medium whitespace-nowrap text-exposed-ink no-underline"
                      >
                        Cancel in portal
                      </a>
                    ) : (
                      <span className="shrink-0 font-jmono text-xs text-faint">
                        Managed via portal
                      </span>
                    )}
                  </CardBody>
                </Card>
              </div>
            )}

            <div className="rounded-[10px] border border-line bg-l-raised px-5 py-3.5 text-xs text-muted">
              Checkout, receipts, and global VAT/sales tax handled by our Merchant of Record. Zero
              payment data touches Secrelyte.
            </div>
          </div>
        )}
      </main>
      <AppFooter />
    </div>
  );
}
