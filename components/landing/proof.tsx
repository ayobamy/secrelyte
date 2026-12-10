import { EVIDENCE, LIMITS } from '@/lib/brand/landing-content';
import { SectionHeading } from '@/components/landing/section-heading';
import { StatusTag } from '@/components/landing/status-tag';

/**
 * Proof, then limits, in one section. The four checks behind the guarantee sit in one framed
 * row; every limit from the threat model follows as a compact two-column list.
 */
export function Proof() {
  return (
    <section id="evidence" aria-labelledby="evidence-title" className="wrap section">
      <SectionHeading
        id="evidence-title"
        title={EVIDENCE.title}
        continuation={EVIDENCE.continuation}
      />

      <ul
        data-reveal
        className="frame hairline-grid mt-14 grid grid-cols-1 gap-px overflow-hidden sm:grid-cols-2 lg:grid-cols-4"
      >
        {EVIDENCE.cards.map((card) => (
          <li key={card.tag} className="bg-paper px-5 py-6 sm:px-6">
            <p className="flex items-center justify-between gap-2">
              <span className="truncate font-mono text-[12px] text-faint">{card.tag}</span>
              {/* Each check runs in CI or ships today, so it carries the same label as a feature. */}
              <StatusTag status="live" className="shrink-0" />
            </p>
            <h3 className="mt-6 text-[1rem] leading-6 font-semibold tracking-[-0.01em] text-balance text-ink">
              {card.title}
            </h3>
            <p className="mt-1.5 text-sm leading-6 text-muted">{card.body}</p>
          </li>
        ))}
      </ul>

      <div id="limits" className="mt-24 grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-12">
        <div data-reveal className="lg:col-span-4">
          <h3 className="max-w-[22rem] text-[1.5rem] leading-[1.2] font-semibold tracking-[-0.025em] text-balance text-ink">
            {LIMITS.title} <span className="text-faint">{LIMITS.continuation}</span>
          </h3>
        </div>
        <ol
          data-reveal
          className="grid grid-cols-1 gap-x-12 border-t border-line sm:grid-cols-2 lg:col-span-8"
        >
          {LIMITS.items.map((item) => (
            <li key={item.n} className="flex gap-4 border-b border-line py-5">
              <span className="w-5 shrink-0 pt-px font-mono text-[12px] leading-6 text-faint">
                {item.n}
              </span>
              <div className="min-w-0">
                <p className="text-sm leading-6 font-medium text-ink">
                  {item.title}
                  {item.status ? (
                    <StatusTag status={item.status} className="ml-2 -translate-y-px" />
                  ) : null}
                </p>
                <p className="mt-1 text-sm leading-6 text-muted">{item.body}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
