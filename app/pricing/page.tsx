import type { Metadata } from 'next';
import '../landing.css';
import { Closing } from '@/components/landing/closing';
import { inter, jetbrainsMono } from '@/components/landing/fonts';
import { PricingMatrix } from '@/components/landing/pricing-matrix';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { PRICING_PAGE } from '@/lib/brand/landing-content';

export const metadata: Metadata = {
  title: 'Pricing · Secrelyte',
  description: PRICING_PAGE.lead,
};

/**
 * Promoted `/pricing` route matching Figma `Pricing / Desktop (1440)` (`73:467`) and
 * `Pricing / Mobile (390)` (`73:718`) under `Marketing Website - Production (v5.3)` (`188:2498`).
 */
export default function PricingPage() {
  return (
    <div
      className={`landing ${inter.variable} ${jetbrainsMono.variable} relative flex min-h-full flex-col bg-base text-ink`}
    >
      <SiteHeader current="pricing" />
      <main id="content" className="flex-1">
        <PricingMatrix />

        {/* Billing FAQ */}
        <section
          aria-labelledby="pricing-faq-title"
          className="border-t border-line py-12 md:py-16"
        >
          <div className="wrap grid grid-cols-1 gap-8 lg:grid-cols-12 lg:gap-12">
            <div className="flex flex-col gap-2.5 lg:col-span-4">
              <h2
                id="pricing-faq-title"
                className="font-display text-[26px] leading-[32px] font-medium tracking-[-0.02em] text-ink md:text-[28px]"
              >
                {PRICING_PAGE.faqTitle}
              </h2>
              <p className="text-[14px] leading-[21px] text-muted">{PRICING_PAGE.faqLead}</p>
            </div>
            <ol className="divide-y divide-line border-t border-line lg:col-span-8">
              {PRICING_PAGE.faqs.map((item) => (
                <li key={item.n} className="flex flex-col gap-2 py-4">
                  <div className="flex items-baseline gap-3">
                    <span className="font-jmono text-[12px] text-faint">{item.n}</span>
                    <h3 className="text-[15px] font-medium text-ink">{item.q}</h3>
                  </div>
                  <p className="pl-7 text-[13.5px] leading-[21px] text-muted">{item.a}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section aria-labelledby="closing-title" className="wrap pb-16">
          <Closing />
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
