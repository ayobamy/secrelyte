import { CLAUDE } from '@/lib/brand/landing-content';
import { ConfirmCard } from '@/components/landing/confirm-card';
import { SectionHeading } from '@/components/landing/section-heading';

/** A key inside the object: starts two characters in, wraps four characters in. */
const JSON_KEY_LINE = 'block pl-[4ch] -indent-[2ch]';

function ReceivedByAssistant() {
  return (
    <div className="chip-card min-w-0 p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <p className="text-[13px] font-medium text-ink">{CLAUDE.receives}</p>
        <p className="flex items-center gap-1.5 font-mono text-[12px] whitespace-nowrap text-sealed-ink">
          <span aria-hidden className="sealed-dot" />
          no values
        </p>
      </div>
      {/* One block per JSON line with a hanging indent: on a narrow screen a long line wraps
          under its own key instead of starting again at the left edge. */}
      <pre className="code-plain mt-4 border-t border-line pt-4 whitespace-pre-wrap text-muted">
        <code>
          <span className="block pl-[2ch] -indent-[2ch]">
            {'{ "request": "'}
            <span className="text-ink">{CLAUDE.request}</span>
            {'",'}
          </span>
          <span className={JSON_KEY_LINE}>
            {'"product": "'}
            <span className="text-ink">Stripe</span>
            {'",'}
          </span>
          <span className={JSON_KEY_LINE}>
            {'"keys": ['}
            <span className="text-ink">{CLAUDE.keys.map((key) => `"${key}"`).join(', ')}</span>
            {'],'}
          </span>
          <span className={JSON_KEY_LINE}>
            {'"values": '}
            <span className="text-sealed-ink">never included</span>
            {' }'}
          </span>
        </code>
      </pre>
      <p className="mt-4 border-t border-line pt-4 text-sm leading-6 text-muted">
        {CLAUDE.footnote}
      </p>
    </div>
  );
}

/**
 * Plain-language requests through an AI assistant. Next, and it says so first: in the heading
 * label and the lead. A centred statement over the two halves of the interlock: what you see
 * (the request and the card you confirm) and what the assistant receives (names only).
 */
export function AssistantSection() {
  return (
    <section id="assistant" aria-labelledby="assistant-title" className="wrap section">
      <SectionHeading
        id="assistant-title"
        title={CLAUDE.title}
        continuation={CLAUDE.continuation}
        status={CLAUDE.status}
        align="center"
      >
        {CLAUDE.lead}
      </SectionHeading>

      <div
        data-reveal
        className="mx-auto mt-14 grid max-w-[64rem] grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]"
      >
        <div className="min-w-0 space-y-4">
          <div className="flex justify-end">
            <p className="w-full rounded-[var(--radius)] rounded-br-[4px] bg-raised px-4 py-2.5 text-sm leading-6 text-ink ring-1 ring-line sm:w-auto sm:max-w-sm">
              {CLAUDE.request}
            </p>
          </div>
          <p className="text-sm text-muted">
            <span className="font-medium text-ink">{CLAUDE.sender}</span> {CLAUDE.proposes}
          </p>
          <ConfirmCard />
        </div>
        <ReceivedByAssistant />
      </div>
    </section>
  );
}
