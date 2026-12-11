import type { Metadata } from 'next';
import Link from 'next/link';
import '../landing.css';
import { Closing } from '@/components/landing/closing';
import { inter, jetbrainsMono } from '@/components/landing/fonts';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { LEGAL_PAGE } from '@/lib/brand/landing-content';

export const metadata: Metadata = {
  title: 'Legal, EU DPA & zero-knowledge terms · Secrelyte',
  description: LEGAL_PAGE.zkClauseBody,
};

/**
 * Promoted `/legal` route matching Figma `Legal Hub / Desktop (1440)` (`88:876`) and `Legal Hub /
 * Mobile (390)` (`88:945`) under `Marketing Website - Production (v5.3)` (`188:2498`).
 */
export default function LegalPage() {
  return (
    <div
      className={`landing ${inter.variable} ${jetbrainsMono.variable} relative flex min-h-full flex-col bg-base text-ink`}
    >
      <SiteHeader current="legal" />
      <main id="content" className="flex-1">
        <section
          aria-labelledby="legal-title"
          className="wrap flex flex-col gap-6 pt-12 pb-16 md:pt-16 md:pb-20"
        >
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
            <div className="flex flex-col gap-1.5">
              <h1
                id="legal-title"
                className="font-display text-[28px] leading-[34px] font-medium tracking-[-0.02em] text-ink md:text-[36px] md:leading-[42px]"
              >
                {LEGAL_PAGE.title}
              </h1>
              <p className="text-[13.5px] leading-[20px] text-muted">{LEGAL_PAGE.subtitle}</p>
            </div>
            <Link
              prefetch
              href="/security"
              className="inline-flex h-10 shrink-0 items-center justify-center rounded-[8px] border border-line-strong bg-l-raised-2 px-4 text-[13px] font-medium whitespace-nowrap text-ink no-underline transition-colors duration-200 hover:bg-l-raised"
            >
              {LEGAL_PAGE.downloadCta}
            </Link>
          </div>

          <nav aria-label="Legal sections" className="flex flex-wrap gap-2.5">
            {LEGAL_PAGE.pills.map((pill, idx) => (
              <Link
                key={pill.id}
                prefetch
                href={`#${pill.id}`}
                className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-[12px] font-medium no-underline transition-colors duration-150 ${
                  idx === 0
                    ? 'border-l-signal-line bg-inset text-signal-ink'
                    : 'border-line-strong bg-l-raised-2 text-muted hover:text-ink'
                }`}
              >
                {idx === 0 ? (
                  <span aria-hidden className="size-1.5 rounded-full bg-signal" />
                ) : null}
                {pill.label}
              </Link>
            ))}
          </nav>

          {/* Zero-Knowledge Data-Loss Clause */}
          <div
            id="zk-clause"
            className="flex flex-col gap-2.5 rounded-[12px] border border-l-signal-line bg-inset p-6"
          >
            <h2 className="font-display text-[18px] font-medium text-signal-ink">
              {LEGAL_PAGE.zkClauseTitle}
            </h2>
            <p className="text-[15px] leading-[23px] text-ink">{LEGAL_PAGE.zkClauseBody}</p>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <article
              id="terms"
              className="flex flex-col gap-3 rounded-[12px] border border-line bg-l-raised p-6"
            >
              <h2 className="font-display text-[16px] font-medium text-ink">
                {LEGAL_PAGE.termsTitle}
              </h2>
              <div className="flex flex-col gap-2 text-[13px] leading-[21px] text-muted">
                {LEGAL_PAGE.termsItems.map((line) => (
                  <p key={line}>{line}</p>
                ))}
              </div>
            </article>

            <article
              id="dpa"
              className="flex flex-col gap-3 rounded-[12px] border border-line bg-l-raised p-6"
            >
              <h2 className="font-display text-[16px] font-medium text-ink">
                {LEGAL_PAGE.subprocessorsTitle}
              </h2>
              <p className="text-[13px] leading-[19px] text-muted">
                {LEGAL_PAGE.subprocessorsLead}
              </p>
              <div className="overflow-hidden rounded-[12px] border border-line bg-inset">
                {LEGAL_PAGE.subprocessors.map((row, idx) => (
                  <div
                    key={row.name}
                    className={`flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 ${
                      idx > 0 ? 'border-t border-line' : ''
                    }`}
                  >
                    <span className="text-[12.5px] font-medium text-ink">{row.name}</span>
                    <span className="text-[12px] text-muted">{row.detail}</span>
                  </div>
                ))}
              </div>
            </article>
          </div>

          <article
            id="privacy"
            className="flex flex-col gap-3 rounded-[12px] border border-line bg-l-raised p-6"
          >
            <h2 className="font-display text-[16px] font-medium text-ink">
              {LEGAL_PAGE.privacyTitle}
            </h2>
            <ul className="flex flex-col gap-2 text-[13px] leading-[21px] text-muted">
              {LEGAL_PAGE.privacyItems.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </article>

          <div className="pt-4">
            <Closing size="security" />
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
