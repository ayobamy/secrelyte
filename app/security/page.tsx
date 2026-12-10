import type { Metadata } from 'next';
import '../landing.css';
import { Closing } from '@/components/landing/closing';
import { FaqList } from '@/components/landing/faq-list';
import { LimitList } from '@/components/landing/limit-list';
import { RevealOnScroll } from '@/components/landing/reveal-on-scroll';
import { SectionHeading } from '@/components/landing/section-heading';
import { StatusTag } from '@/components/landing/status-tag';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { EVIDENCE, FAQ, LIMITS, SECURITY_PAGE } from '@/lib/brand/landing-content';

export const metadata: Metadata = {
  title: 'Security · Secrelyte',
  description: SECURITY_PAGE.lead,
};

const JUMPS = [
  { href: '#evidence', label: 'Evidence' },
  { href: '#limits', label: 'Limits' },
  { href: '#faq', label: 'Questions' },
] as const;

/**
 * The full record behind the landing page, on the same dark palette: the four tested checks,
 * each with how a visitor can check it (or why a browser cannot), all six limits, and all nine
 * answers. Every capability keeps its Live or Next label here too.
 */
export default function SecurityPage() {
  return (
    <div className="landing relative flex min-h-full flex-col bg-base text-ink">
      <SiteHeader />
      <main id="content" className="flex-1">
        <section aria-labelledby="security-title" className="wrap pt-16 sm:pt-24 lg:pt-28">
          <h1
            id="security-title"
            className="settle text-[2.625rem] leading-[1.04] font-semibold tracking-[-0.045em] text-ink sm:text-[4rem]"
          >
            {SECURITY_PAGE.title}
          </h1>
          <p className="settle settle-delay-1 mt-6 max-w-[36rem] text-[1.0625rem] leading-7 text-muted sm:text-[1.125rem]">
            {SECURITY_PAGE.lead}
          </p>
          <nav aria-label="On this page" className="settle settle-delay-2 mt-9">
            <ul className="flex flex-wrap gap-2">
              {JUMPS.map((jump) => (
                <li key={jump.href}>
                  <a
                    href={jump.href}
                    className="inline-flex h-9 items-center rounded-full px-4 text-sm text-ink no-underline ring-1 ring-line-strong transition-colors duration-200 hover:bg-raised"
                  >
                    {jump.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </section>

        <section id="evidence" aria-labelledby="evidence-title" className="wrap section">
          <SectionHeading
            id="evidence-title"
            title={EVIDENCE.title}
            continuation={EVIDENCE.continuation}
          />
          <ol data-reveal className="mt-12 border-t border-line">
            {EVIDENCE.cards.map((card) => (
              <li
                key={card.title}
                className="grid grid-cols-1 gap-x-12 gap-y-4 border-b border-line py-8 lg:grid-cols-12"
              >
                <div className="lg:col-span-6">
                  <StatusTag status="live" />
                  <h3 className="mt-4 text-[1.125rem] leading-7 font-semibold tracking-[-0.015em] text-ink">
                    {card.title}
                  </h3>
                  <p className="mt-1.5 text-[0.9375rem] leading-6 text-muted">{card.body}</p>
                </div>
                <div className="lg:col-span-6 lg:pt-10">
                  <p className="font-mono text-[12px] text-faint">{SECURITY_PAGE.checkLabel}</p>
                  <p className="mt-1.5 text-[0.9375rem] leading-6 text-ink">{card.check}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section id="limits" aria-labelledby="limits-title" className="wrap section">
          <SectionHeading
            id="limits-title"
            title={LIMITS.title}
            continuation={LIMITS.continuation}
          />
          <div className="mt-12">
            <LimitList items={LIMITS.items} columns={2} />
          </div>
        </section>

        <section id="faq" aria-labelledby="faq-title" className="wrap section">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-12">
            <div className="lg:col-span-5">
              <SectionHeading
                id="faq-title"
                title={FAQ.title}
                continuation={SECURITY_PAGE.faqContinuation}
              />
            </div>
            <div className="lg:col-span-7">
              <FaqList items={FAQ.items} />
            </div>
          </div>
          <Closing />
        </section>
      </main>
      <SiteFooter />
      <RevealOnScroll />
    </div>
  );
}
