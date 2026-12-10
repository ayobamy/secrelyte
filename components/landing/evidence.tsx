import { EVIDENCE } from '@/lib/brand/landing-content';
import { SectionHeading } from '@/components/landing/section-heading';
import { StatusTag } from '@/components/landing/status-tag';

/** Four checks behind the guarantee, as one clean list with hairline columns. */
export function Evidence() {
  return (
    <section id="evidence" aria-labelledby="evidence-title" className="wrap section">
      <SectionHeading
        id="evidence-title"
        title={EVIDENCE.title}
        continuation={EVIDENCE.continuation}
      />
      <ul data-reveal className="mt-12 grid grid-cols-1 gap-x-10 sm:grid-cols-2 lg:grid-cols-4">
        {EVIDENCE.cards.map((card) => (
          <li key={card.tag} className="border-t border-line pt-5 pb-6">
            <p className="flex items-center gap-2 font-mono text-xs text-muted">
              <span aria-hidden className="text-sealed-ink">
                ✓
              </span>
              {card.tag}
              {/* Each check runs in CI or ships today, so it carries the same label as a feature. */}
              <StatusTag status="live" className="ml-auto" />
            </p>
            <h3 className="mt-3 text-[1rem] font-semibold tracking-[-0.01em] text-balance text-ink">
              {card.title}
            </h3>
            <p className="mt-1.5 text-sm leading-6 text-muted">{card.body}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
