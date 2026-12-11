'use client';

import Link from 'next/link';
import { useState } from 'react';
import { PRICING_PAGE } from '@/lib/brand/landing-content';

/**
 * Interactive monthly/annual plan switcher, Founding Pro pre-sale banner, and
 * 5-plan comparison grid matching Figma `Pricing / Desktop (1440)` (`73:467`)
 * and `Pricing / Mobile (390)` (`73:718`).
 */
export function PricingMatrix() {
  const [annual, setAnnual] = useState(false);

  return (
    <>
      <section
        aria-labelledby="pricing-page-title"
        className="wrap flex flex-col items-center gap-5 pt-12 pb-10 text-center md:pt-20 md:pb-12"
      >
        <span className="inline-flex items-center gap-2 rounded-full border border-line bg-inset px-3 py-1 text-[12px] font-medium text-sealed-ink">
          <span aria-hidden className="size-1.5 rounded-full bg-sealed-ink" />
          {PRICING_PAGE.badge}
        </span>
        <h1
          id="pricing-page-title"
          className="l-chapter max-w-[780px] text-[32px] leading-[37px] md:text-[48px] md:leading-[54px]"
        >
          {PRICING_PAGE.title}
        </h1>
        <p className="max-w-[640px] text-[15px] leading-[23px] text-muted md:text-[16px] md:leading-[25px]">
          {PRICING_PAGE.lead}
        </p>

        <div
          role="group"
          aria-label="Billing interval"
          className="mt-2 inline-flex shrink-0 items-center gap-1 rounded-full border border-line-strong bg-l-raised p-1 whitespace-nowrap"
        >
          <button
            type="button"
            aria-pressed={!annual}
            onClick={() => setAnnual(false)}
            className={`rounded-full px-4 py-1.5 text-[13px] whitespace-nowrap transition-colors duration-150 ${
              !annual
                ? 'border border-line-strong bg-l-raised-2 font-medium text-ink'
                : 'text-muted hover:text-ink'
            }`}
          >
            Monthly
          </button>
          <button
            type="button"
            aria-pressed={annual}
            onClick={() => setAnnual(true)}
            className={`rounded-full px-4 py-1.5 text-[13px] whitespace-nowrap transition-colors duration-150 ${
              annual
                ? 'border border-line-strong bg-l-raised-2 font-medium text-ink'
                : 'text-muted hover:text-ink'
            }`}
          >
            Annual (Pro -17%)
          </button>
        </div>
      </section>

      {/* Founding Member Pre-Sale */}
      <section aria-label="Founding Pro pre-sale" className="wrap pb-10">
        <div className="flex flex-col items-start justify-between gap-5 rounded-[12px] border border-l-signal-line bg-inset p-5 md:flex-row md:items-center md:px-7 md:py-5">
          <div className="flex flex-col gap-1.5">
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-2 rounded-full bg-canvas px-2.5 py-1 text-[12px] font-medium text-signal-ink">
                <span aria-hidden className="size-1.5 rounded-full bg-signal" />
                {PRICING_PAGE.presaleBadge}
              </span>
              <span className="text-[12.5px] font-medium text-muted">
                {PRICING_PAGE.presaleLimit}
              </span>
            </div>
            <p className="text-[15px] font-semibold text-ink md:text-[16px]">
              {PRICING_PAGE.presaleCopy}
            </p>
          </div>
          <Link
            prefetch
            href="/signup"
            className="inline-flex h-10 shrink-0 items-center justify-center rounded-full bg-signal px-5 text-[13px] font-semibold whitespace-nowrap text-canvas no-underline transition-[filter] duration-200 hover:brightness-110"
          >
            {PRICING_PAGE.presaleCta}
          </Link>
        </div>
      </section>

      {/* 5-Plan Matrix */}
      <section aria-label="Plans" className="wrap pb-14 md:pb-20">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {PRICING_PAGE.plans.map((plan) => {
            const price = annual ? plan.annualPrice : plan.monthlyPrice;
            const unit = annual ? plan.annualUnit : plan.monthlyUnit;
            return (
              <div
                key={plan.id}
                id={plan.id}
                className={`flex flex-col justify-between gap-5 rounded-[12px] border p-5 ${
                  plan.recommended ? 'border-signal bg-l-raised' : 'border-line-strong bg-l-raised'
                }`}
              >
                <div className="flex flex-col gap-4">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-display text-[17px] font-medium text-ink">{plan.name}</h2>
                    {plan.recommended ? (
                      <span className="rounded-full bg-inset px-2.5 py-0.5 text-[12px] font-medium text-signal-ink">
                        Recommended
                      </span>
                    ) : null}
                  </div>

                  <div className="flex flex-col gap-1">
                    <span className="font-display text-[30px] leading-[34px] font-medium text-ink">
                      {price}
                    </span>
                    <span className="text-[12px] text-faint">{unit}</span>
                  </div>

                  {plan.external ? (
                    <a
                      href={plan.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-[8px] border border-line-strong bg-l-raised-2 px-4 text-[12.5px] font-medium text-ink no-underline transition-colors duration-200 hover:bg-canvas"
                    >
                      {plan.cta} <span aria-hidden>↗</span>
                    </a>
                  ) : (
                    <Link
                      prefetch
                      href={plan.href}
                      className={`inline-flex h-9 w-full items-center justify-center rounded-[8px] px-4 text-[12.5px] no-underline transition-[filter,background-color] duration-200 ${
                        plan.recommended
                          ? 'bg-signal font-semibold text-canvas hover:brightness-110'
                          : 'border border-line-strong bg-l-raised-2 font-medium text-ink hover:bg-canvas'
                      }`}
                    >
                      {plan.cta}
                    </Link>
                  )}

                  <ul className="flex flex-col gap-2.5 border-t border-line pt-3">
                    {plan.bullets.map((bullet) => (
                      <li
                        key={bullet.text}
                        className="flex items-start gap-2 text-[12px] leading-[17px]"
                      >
                        <span
                          aria-hidden
                          className={`mt-1.5 size-1.5 shrink-0 rounded-full ${
                            bullet.live ? 'bg-sealed-ink' : 'bg-faint'
                          }`}
                        />
                        <span className={bullet.live ? 'text-ink' : 'text-muted'}>
                          {bullet.text}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </>
  );
}
