import { EVIDENCE, LANDING_LIMITS, LIMITS, SECURITY_PAGE } from '@/lib/brand/landing-content';
import { LimitList } from '@/components/landing/limit-list';
import { SectionHeading } from '@/components/landing/section-heading';
import { StatusTag } from '@/components/landing/status-tag';
import { TextLink } from '@/components/landing/text-link';

/**
 * Proof, then limits, with no card frame: four checks as open columns on hairlines, each
 * carrying its own Live label (it labels the capability, not the heading), then the three
 * sharpest limits. Each block ends in a link to /security, where a visitor can see how to
 * check every claim and read all six limits.
 */
export function Proof() {
  return (
    <section id="evidence" aria-labelledby="evidence-title" className="wrap section">
      <SectionHeading
        id="evidence-title"
        title={EVIDENCE.title}
        continuation={EVIDENCE.continuation}
      />

      <ul data-reveal className="mt-14 grid grid-cols-1 gap-x-10 sm:grid-cols-2 lg:grid-cols-4">
        {EVIDENCE.cards.map((card) => (
          <li key={card.title} className="border-t border-line-strong pt-6 pb-8">
            <StatusTag status="live" />
            <h3 className="mt-5 text-[1rem] leading-6 font-semibold tracking-[-0.01em] text-balance text-ink">
              {card.title}
            </h3>
            <p className="mt-2 text-[0.9375rem] leading-6 text-muted">{card.body}</p>
          </li>
        ))}
      </ul>
      <p className="mt-2">
        <TextLink href={`${SECURITY_PAGE.href}#evidence`}>{SECURITY_PAGE.evidenceLink}</TextLink>
      </p>

      <div id="limits" className="mt-28 lg:mt-36">
        <SectionHeading id="limits-title" title={LIMITS.title} continuation={LIMITS.continuation} />
        <div className="mt-12">
          <LimitList items={LANDING_LIMITS} columns={3} />
        </div>
        <p className="mt-8">
          <TextLink href={`${SECURITY_PAGE.href}#limits`}>{SECURITY_PAGE.limitsLink}</TextLink>
        </p>
      </div>
    </section>
  );
}
