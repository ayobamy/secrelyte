'use client';

import Link from 'next/link';
import { useState } from 'react';
import { V53_PRICING } from '@/lib/brand/landing-content';

/**
 * Promoted v5.3 Chapter 5 (`166:3029` monthly, `167:3002` annual 1440, `167:3098` annual 390):
 * interactive Monthly / Annual Pro billing toggle where only Pro receives the 17% annual discount
 * while Studio and Team remain billed monthly.
 */
export function PricingSummary() {
  const [annual, setAnnual] = useState(false);

  return (
    <section
      id="pricing"
      aria-labelledby="pricing-summary-title"
      className="border-t border-line py-14 md:py-[72px] xl:py-[104px]"
    >
      <div className="wrap flex flex-col gap-8 xl:gap-10">
        <div className="flex flex-col justify-between gap-5 md:flex-row md:items-end">
          <div className="flex max-w-[600px] flex-col gap-3">
            <h2 id="pricing-summary-title" className="l-chapter">
              {V53_PRICING.title}
            </h2>
            <p className="text-[15px] leading-[23px] text-muted md:text-[16px] md:leading-[24px]">
              {V53_PRICING.lead}
            </p>
          </div>

          <div
            role="group"
            aria-label="Billing interval"
            className="inline-flex w-fit shrink-0 items-center gap-1 rounded-[10px] border border-line bg-l-raised p-1 whitespace-nowrap"
          >
            <button
              type="button"
              aria-pressed={!annual}
              onClick={() => setAnnual(false)}
              className={`inline-flex h-8 items-center rounded-[7px] px-3.5 text-[13px] whitespace-nowrap transition-colors duration-150 ${
                !annual
                  ? 'border border-line-strong bg-l-raised-2 font-semibold text-ink'
                  : 'text-muted hover:text-ink'
              }`}
            >
              {V53_PRICING.monthlyLabel}
            </button>
            <button
              type="button"
              aria-pressed={annual}
              onClick={() => setAnnual(true)}
              className={`inline-flex h-8 items-center rounded-[7px] px-3.5 text-[13px] whitespace-nowrap transition-colors duration-150 ${
                annual
                  ? 'border border-line-strong bg-l-raised-2 font-semibold text-ink'
                  : 'text-muted hover:text-ink'
              }`}
            >
              {V53_PRICING.annualLabel}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          {V53_PRICING.cards.map((card) => {
            const price = annual ? card.annualPrice : card.monthlyPrice;
            const unit = annual ? card.annualUnit : card.monthlyUnit;
            const subtitle =
              annual && 'annualSubtitle' in card ? card.annualSubtitle : card.subtitle;
            const isAnnualPro = annual && card.recommended;

            return (
              <div
                key={card.id}
                className={`flex flex-col justify-between gap-6 rounded-[12px] border p-5 md:p-6 ${
                  card.recommended ? 'border-signal bg-l-raised' : 'border-line bg-l-raised'
                }`}
              >
                <div className="flex flex-col gap-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3
                      className={`text-[15px] font-semibold ${
                        card.recommended ? 'text-signal-ink' : 'text-ink'
                      }`}
                    >
                      {card.name}
                    </h3>
                    {card.recommended ? (
                      <span className="text-[12px] font-medium text-signal-ink">Recommended</span>
                    ) : null}
                  </div>

                  <div className="flex flex-col gap-1">
                    <div className="flex flex-wrap items-baseline gap-2">
                      <span className="font-display text-[32px] leading-[34px] font-medium tracking-[-0.02em] text-ink">
                        {price}
                      </span>
                      <span
                        className={`text-[12.5px] ${
                          isAnnualPro ? 'font-medium text-sealed-ink' : 'text-faint'
                        }`}
                      >
                        {unit}
                      </span>
                    </div>
                    <p className="text-[13px] leading-[19px] text-muted">{subtitle}</p>
                  </div>

                  <ul className="flex flex-col gap-2.5 border-t border-line pt-4">
                    {card.bullets.map((bullet) => (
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
                        <span className={`min-w-0 ${bullet.live ? 'text-ink' : 'text-muted'}`}>
                          {bullet.text}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                {card.external ? (
                  <a
                    href={card.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-[8px] border border-line-strong bg-l-raised-2 px-4 text-[13.5px] font-medium text-ink no-underline transition-colors duration-200 hover:bg-canvas"
                  >
                    {card.cta} <span aria-hidden>↗</span>
                  </a>
                ) : (
                  <Link
                    prefetch
                    href={card.href}
                    className={`inline-flex h-10 w-full items-center justify-center rounded-[8px] px-4 text-[13.5px] no-underline transition-[filter,background-color] duration-200 ${
                      card.recommended
                        ? 'bg-signal font-semibold text-canvas hover:brightness-110'
                        : 'border border-line-strong bg-l-raised-2 font-medium text-ink hover:bg-canvas'
                    }`}
                  >
                    {card.cta}
                  </Link>
                )}
              </div>
            );
          })}
        </div>

        <div className="flex flex-col items-start justify-between gap-2 md:flex-row md:items-center">
          <p className="text-[12.5px] leading-[19px] text-faint">{V53_PRICING.footnote}</p>
          <Link
            prefetch
            href="/pricing"
            className="shrink-0 text-[13px] font-medium text-signal-ink no-underline hover:underline"
          >
            {V53_PRICING.compareLabel} <span aria-hidden>→</span>
          </Link>
        </div>
      </div>
    </section>
  );
}
