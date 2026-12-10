import type { ReactNode } from 'react';
import { PAIN } from '@/lib/brand/landing-content';
import { SectionHeading } from '@/components/landing/section-heading';

const [retrieval, handoff, links] = PAIN.cards;

function Column({ card, children }: { card: (typeof PAIN.cards)[number]; children: ReactNode }) {
  return (
    <article className="flex min-w-0 flex-col p-6 sm:p-7">
      <p className="font-mono text-xs text-muted">
        {card.n} <span aria-hidden>·</span> {card.tag}
      </p>
      <h3 className="mt-3 text-[1rem] font-semibold tracking-[-0.01em] text-ink">{card.title}</h3>
      <p className="mt-1.5 text-sm leading-6 text-muted">{card.body}</p>
      <div className="mt-6 flex flex-1 flex-col justify-end">{children}</div>
    </article>
  );
}

/** A numbered list, one hairline per row. The last row is where the work finally happens. */
function StepList({
  label,
  items,
  skippedFrom,
}: {
  label: string;
  items: readonly string[];
  skippedFrom?: number;
}) {
  return (
    <ol aria-label={label} className="border-t border-line text-sm">
      {items.map((item, i) => {
        const skipped = skippedFrom !== undefined && i >= skippedFrom;
        const last = skippedFrom === undefined && i === items.length - 1;
        return (
          <li
            key={item}
            className={`flex h-9 items-center gap-3 border-b border-line ${skipped ? 'text-muted' : 'text-ink'} ${last ? 'font-medium' : ''}`}
          >
            <span className="w-5 font-mono text-[11px] text-muted">
              {String(i + 1).padStart(2, '0')}
            </span>
            <span
              className={`min-w-0 flex-1 truncate ${skipped ? 'line-through decoration-muted/50' : ''}`}
            >
              {item}
            </span>
            {skipped ? <span className="text-xs">skipped</span> : null}
            {last ? (
              <span className="font-mono text-[11px] font-normal text-muted">
                {items.length} of {items.length}
              </span>
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}

function LeakedMessage() {
  return (
    <div className="inset p-4">
      <div className="flex items-start gap-3">
        <span
          aria-hidden
          className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-ink text-xs font-semibold text-paper"
        >
          Y
        </span>
        <div className="min-w-0">
          <p className="text-xs text-muted">
            <span className="font-medium text-ink">you</span> · 14:02
          </p>
          <p className="mt-1 text-sm text-ink">prod key for the webhook, keep it safe</p>
          <p className="leak-line mt-1.5 truncate font-mono text-[12px] text-ink" translate="no">
            STRIPE_SECRET_KEY=sk_live_demo_4eQx9mT2…
          </p>
        </div>
      </div>
      <p className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-line pt-3 font-mono text-[11px] text-exposed-ink">
        plaintext <span aria-hidden>·</span> permanent <span aria-hidden>·</span> in a search index
      </p>
      <ul
        aria-label="Where handoffs end up"
        className="mt-2 flex flex-wrap gap-x-2 font-mono text-[11px] text-muted"
      >
        {handoff.channels.map((channel, i) => (
          <li key={channel}>
            {i > 0 ? <span aria-hidden>· </span> : null}
            {channel}
          </li>
        ))}
      </ul>
    </div>
  );
}

function Pattern() {
  return (
    <aside
      aria-label={PAIN.patternLabel}
      className="grid grid-cols-1 gap-8 border-t border-line bg-base p-6 sm:p-7 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] lg:gap-12"
    >
      <p className="text-xl leading-8 font-semibold tracking-[-0.02em] text-balance text-ink">
        {PAIN.statement}
      </p>
      <div>
        <p className="text-xs text-muted">{PAIN.timelineLabel}</p>
        <ol className="mt-3 grid grid-cols-3 gap-3 border-t border-line">
          {PAIN.timeline.map((event) => (
            <li key={event.when} className="pt-3">
              <p className="font-mono text-xs text-muted">{event.when}</p>
              <p
                className={
                  event.tone === 'exposed'
                    ? 'mt-1 text-sm font-medium text-exposed-ink'
                    : 'mt-1 text-sm text-ink'
                }
              >
                {event.what}
              </p>
            </li>
          ))}
        </ol>
      </div>
    </aside>
  );
}

export function Pain() {
  return (
    <section id="problem" aria-labelledby="problem-title" className="wrap section">
      <SectionHeading id="problem-title" title={PAIN.title} continuation={PAIN.continuation} />
      <div data-reveal className="frame mt-12 overflow-hidden">
        <div className="grid grid-cols-1 divide-y divide-line lg:grid-cols-3 lg:divide-x lg:divide-y-0">
          <Column card={retrieval}>
            <StepList label="Five interactions" items={retrieval.steps} />
          </Column>
          <Column card={handoff}>
            <LeakedMessage />
          </Column>
          <Column card={links}>
            <StepList
              label="Steps to send a secure link today"
              items={links.settings}
              skippedFrom={links.settings.length - 2}
            />
          </Column>
        </div>
        <Pattern />
      </div>
    </section>
  );
}
