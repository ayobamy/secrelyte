import { CLAUDE } from '@/lib/brand/landing-content';
import { ConfirmCard } from '@/components/landing/confirm-card';
import { SectionHeading } from '@/components/landing/section-heading';

/** A key inside the object: starts two characters in, wraps four characters in. */
const JSON_KEY_LINE = 'block pl-[4ch] -indent-[2ch]';

function ReceivedByClaude() {
  return (
    <div className="flex min-w-0 flex-col border-t border-line bg-inset px-5 py-7 sm:px-8 lg:border-t-0 lg:border-l">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <p className="text-[13px] font-medium text-ink">What Claude will receive</p>
        <p className="flex items-center gap-1.5 font-mono text-[12px] whitespace-nowrap text-sealed-ink">
          <span aria-hidden className="sealed-dot" />
          no values
        </p>
      </div>
      {/* One block per JSON line with a hanging indent: on a narrow screen a long line wraps
          under its own key instead of starting again at the left edge. */}
      <pre className="code-plain mt-5 border-t border-line pt-5 whitespace-pre-wrap text-muted">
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
      <p className="mt-auto border-t border-line pt-5 text-sm leading-6 text-muted max-lg:mt-6">
        Names are enough to route the request. The values stay sealed in your vault.
      </p>
    </div>
  );
}

/** The Claude interface is Next, and says so first: in the heading tag and the lead. */
export function ClaudeSection() {
  return (
    <section id="claude" aria-labelledby="claude-title" className="wrap section">
      <SectionHeading
        id="claude-title"
        title={CLAUDE.title}
        continuation={CLAUDE.continuation}
        status={CLAUDE.status}
      >
        {CLAUDE.lead}
      </SectionHeading>

      <div
        data-reveal
        className="frame mt-14 grid grid-cols-1 overflow-hidden lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]"
      >
        <div className="min-w-0 space-y-5 px-5 py-7 sm:px-8 sm:py-8">
          <div className="flex justify-end">
            <p className="w-full rounded-[var(--radius)] rounded-br-[4px] sm:w-auto sm:max-w-sm bg-raised px-4 py-2.5 text-sm leading-6 text-ink ring-1 ring-line">
              {CLAUDE.request}
            </p>
          </div>
          <p className="text-sm text-muted">
            <span className="font-medium text-ink">Claude</span> will propose. Nothing runs until
            you choose.
          </p>
          <ConfirmCard />
        </div>
        <ReceivedByClaude />
      </div>
    </section>
  );
}
