import { EVIDENCE, LIMITS } from '@/lib/brand/landing-content';
import { SectionHeading } from '@/components/landing/section-heading';
import { StatusTag } from '@/components/landing/status-tag';

function Check() {
  return (
    <svg aria-hidden width="18" height="18" viewBox="0 0 18 18" fill="none">
      <circle cx="9" cy="9" r="8.25" stroke="currentColor" strokeOpacity="0.35" strokeWidth="1.5" />
      <path
        d="M5.5 9.25 7.75 11.5 12.5 6.5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * Proof, then limits, in one section, each with the shared heading. The four checks behind the
 * guarantee sit in one framed row under a single Live label, since every one of them runs in CI
 * or ships today. Every limit from the threat model follows as a two-column list.
 */
export function Proof() {
  return (
    <section id="evidence" aria-labelledby="evidence-title" className="wrap section">
      <SectionHeading
        id="evidence-title"
        title={EVIDENCE.title}
        continuation={EVIDENCE.continuation}
        status="live"
      />

      <ul
        data-reveal
        className="frame hairline-grid mt-14 grid grid-cols-1 gap-px overflow-hidden sm:grid-cols-2 lg:grid-cols-4"
      >
        {EVIDENCE.cards.map((card) => (
          <li key={card.title} className="bg-paper px-5 py-7 sm:px-6">
            <span className="text-sealed-ink">
              <Check />
            </span>
            <h3 className="mt-5 text-[1rem] leading-6 font-semibold tracking-[-0.01em] text-balance text-ink">
              {card.title}
            </h3>
            <p className="mt-2 text-[0.9375rem] leading-6 text-muted">{card.body}</p>
          </li>
        ))}
      </ul>

      <div id="limits" className="mt-28 lg:mt-36">
        <SectionHeading id="limits-title" title={LIMITS.title} continuation={LIMITS.continuation} />
        <ol
          data-reveal
          className="mt-12 grid grid-cols-1 gap-x-12 border-t border-line sm:grid-cols-2"
        >
          {LIMITS.items.map((item) => (
            <li key={item.n} className="flex gap-4 border-b border-line py-5">
              <span className="w-5 shrink-0 pt-px font-mono text-[12px] leading-6 text-faint">
                {item.n}
              </span>
              <div className="min-w-0">
                <p className="text-[0.9375rem] leading-6 font-medium text-ink">
                  {item.title}
                  {item.status ? (
                    <StatusTag status={item.status} className="ml-2 -translate-y-px" />
                  ) : null}
                </p>
                <p className="mt-1 text-[0.9375rem] leading-6 text-muted">{item.body}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
