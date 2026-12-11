import type { Metadata } from 'next';
import '../landing.css';
import { Closing } from '@/components/landing/closing';
import { repoHref } from '@/components/landing/evidence';
import { inter } from '@/components/landing/fonts';
import { LimitList } from '@/components/landing/limit-list';
import { QuietLive } from '@/components/landing/quiet-live';
import { RevealOnScroll } from '@/components/landing/reveal-on-scroll';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { EVIDENCE, FAQ, LIMITS, SECURITY_PAGE } from '@/lib/brand/landing-content';

export const metadata: Metadata = {
  title: 'Security · Secrelyte',
  description: SECURITY_PAGE.lead,
};

/** Hero panel (Figma 24:120): the request a browser sends, and the CI jobs that gate deploys. */
function ProofPanel() {
  return (
    <div className="grid overflow-hidden rounded-[14px] border border-line bg-inset font-inter leading-[normal] lg:h-[212px] lg:grid-cols-[minmax(0,560fr)_minmax(0,600fr)]">
      <div className="flex min-w-0 flex-col gap-2.5 border-b border-line px-5 py-6 text-[12.5px] md:px-7 lg:border-r lg:border-b-0">
        <p className="font-medium text-faint">{SECURITY_PAGE.requestLabel}</p>
        <div className="overflow-x-auto font-mono leading-[21px] text-sealed-ink">
          {SECURITY_PAGE.requestLines.map((line) => (
            <p key={line} className="l-pre">
              {line}
            </p>
          ))}
        </div>
      </div>
      <div className="flex min-w-0 flex-col gap-3 px-5 py-6 md:px-7">
        <p className="text-[12.5px] font-medium text-faint">{SECURITY_PAGE.ciLabel}</p>
        <ul className="flex flex-col gap-3">
          {SECURITY_PAGE.ciJobs.map(([job, detail]) => (
            <li key={job} className="flex items-start gap-3 sm:items-center">
              <span
                aria-hidden
                className="mt-1.5 size-1.5 shrink-0 rounded-full bg-sealed-ink sm:mt-0"
              />
              <span className="w-[84px] shrink-0 font-mono text-[12.5px] font-medium text-ink">
                {job}
              </span>
              <span className="text-[13px] text-muted">{detail}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/**
 * The full record behind the landing page (Figma Desktop Security 1440): the four checks that
 * gate every deploy, each with its file and how to verify it, all six limits, and all nine
 * answers with direct anchors. Every capability keeps its Live or Next label here too.
 */
export default function SecurityPage() {
  return (
    <div className={`landing ${inter.variable} relative flex min-h-full flex-col bg-base text-ink`}>
      <SiteHeader current="security" />
      <main id="content" className="flex-1">
        <section
          aria-labelledby="security-title"
          className="wrap flex flex-col gap-6 pt-14 pb-6 md:pt-[88px]"
        >
          <h1
            id="security-title"
            className="settle max-w-[780px] text-[36px] leading-10 font-semibold tracking-[-0.035em] text-ink md:text-[60px] md:leading-16 md:tracking-[-0.04em]"
          >
            {SECURITY_PAGE.title}
          </h1>
          <p className="settle settle-delay-1 max-w-[640px] text-[15px] leading-[23px] text-muted md:text-[18px] md:leading-[27px]">
            {SECURITY_PAGE.lead}
          </p>
          <div className="settle settle-delay-2">
            <ProofPanel />
          </div>
        </section>

        <section
          id="evidence"
          aria-labelledby="evidence-title"
          className="wrap flex flex-col gap-6 pt-14 md:pt-[72px]"
        >
          <h2 id="evidence-title" className="l-subhead">
            {SECURITY_PAGE.checksTitle}
          </h2>
          <ol
            data-reveal
            className="overflow-hidden rounded-[14px] border border-line bg-l-raised font-inter leading-[normal]"
          >
            {EVIDENCE.cards.map((card) => (
              <li
                key={card.title}
                className="grid grid-cols-1 gap-4 border-b border-line px-5 py-[22px] md:px-7 lg:grid-cols-[520px_minmax(0,1fr)] lg:gap-9"
              >
                <div className="flex min-w-0 flex-col gap-2">
                  <p className="flex flex-wrap items-center gap-2.5">
                    <QuietLive />
                    <a
                      href={repoHref(card.file)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-mono text-[12px] text-sealed-ink no-underline hover:underline"
                    >
                      {card.file} <span aria-hidden>↗</span>
                    </a>
                  </p>
                  <h3 className="text-[16px] font-semibold text-ink">{card.title}</h3>
                  <p className="text-[14px] leading-[21px] text-muted">{card.securityBody}</p>
                </div>
                <div className="flex min-w-0 flex-col gap-1.5">
                  <p className="text-[12px] font-medium text-faint">{SECURITY_PAGE.checkLabel}</p>
                  <p className="text-[14px] leading-[22px] text-ink">{card.check}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section
          id="limits"
          aria-labelledby="limits-title"
          className="wrap flex flex-col gap-7 pt-16 md:pt-[84px]"
        >
          <h2 id="limits-title" className="l-subhead">
            {SECURITY_PAGE.limitsTitle}
          </h2>
          <LimitList items={LIMITS.items} variant="security" />
        </section>

        <section
          id="faq"
          aria-labelledby="faq-title"
          className="wrap flex flex-col gap-7 pt-16 pb-16 md:pt-[84px] md:pb-20"
        >
          <h2 id="faq-title" className="l-subhead">
            {SECURITY_PAGE.faqTitle}
          </h2>
          <ol data-reveal className="border-t border-line">
            {FAQ.items.map((item) => (
              <li
                key={item.anchor}
                id={item.anchor}
                className="grid grid-cols-1 gap-2 border-b border-line py-[18px] md:grid-cols-[minmax(0,440fr)_minmax(0,684fr)] md:gap-9"
              >
                <div className="flex flex-col gap-1 leading-[normal]">
                  <a
                    href={`#${item.anchor}`}
                    className="w-fit font-mono text-[12px] text-faint no-underline hover:text-ink"
                  >
                    #{item.anchor}
                  </a>
                  <h3 className="text-[15px] font-semibold text-ink">{item.q}</h3>
                </div>
                <p className="text-[14px] leading-[22px] text-muted">{item.security}</p>
              </li>
            ))}
          </ol>
          <Closing size="security" />
        </section>
      </main>
      <SiteFooter />
      <RevealOnScroll />
    </div>
  );
}
