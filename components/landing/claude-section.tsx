import { CLAUDE } from '@/lib/brand/landing-content';
import { ConfirmCard } from '@/components/landing/confirm-card';
import { SectionHeading } from '@/components/landing/section-heading';

function ReceivedByClaude() {
  return (
    <div className="border-t border-line bg-base px-5 py-5 sm:px-8">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <p className="text-xs text-muted">What Claude will receive</p>
        <p className="flex items-center gap-1.5 font-mono text-[11px] whitespace-nowrap text-sealed-ink">
          <span aria-hidden className="sealed-dot" />
          no values
        </p>
      </div>
      <pre className="code-plain mt-3 overflow-x-auto whitespace-pre-wrap text-ink">
        <code>
          {'{ "request": "'}
          {CLAUDE.request}
          {'",\n'}
          {'  "product": "Stripe",\n'}
          {'  "keys": ['}
          {CLAUDE.keys.map((key) => `"${key}"`).join(', ')}
          {'],\n'}
          {'  "values": '}
          <span className="text-sealed-ink">never included</span>
          {' }'}
        </code>
      </pre>
    </div>
  );
}

/** The Claude interface is Next, and says so first: in the heading tag and the lead. */
export function ClaudeSection() {
  return (
    <section id="claude" aria-labelledby="claude-title" className="wrap section">
      <div className="grid grid-cols-1 gap-12 lg:grid-cols-12 lg:gap-12">
        <div className="min-w-0 lg:col-span-5">
          <SectionHeading
            id="claude-title"
            title={CLAUDE.title}
            continuation={CLAUDE.continuation}
            status={CLAUDE.status}
          />
          <p data-reveal className="mt-6 text-base leading-7 text-muted">
            {CLAUDE.lead}
          </p>
          <ol data-reveal className="mt-8 border-t border-line">
            {CLAUDE.principles.map((principle, i) => (
              <li key={principle.title} className="border-b border-line py-4">
                <p className="flex items-baseline gap-3">
                  <span className="font-mono text-xs text-muted">
                    {String(i + 1).padStart(2, '0')}
                  </span>
                  <span className="text-base font-semibold tracking-[-0.01em] text-ink">
                    {principle.title}
                  </span>
                </p>
                <p className="mt-1 pl-8 text-sm leading-6 text-muted">{principle.body}</p>
              </li>
            ))}
          </ol>
        </div>

        <div data-reveal className="frame min-w-0 self-start overflow-hidden lg:col-span-7">
          <div className="space-y-4 px-5 py-6 sm:px-8 sm:py-8">
            <div className="flex justify-end">
              <p className="max-w-sm rounded-[var(--radius)] rounded-br-sm bg-ink px-4 py-2.5 text-sm leading-6 text-paper">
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
      </div>
    </section>
  );
}
