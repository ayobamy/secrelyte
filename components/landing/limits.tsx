import { LIMITS } from '@/lib/brand/landing-content';
import { SectionHeading } from '@/components/landing/section-heading';
import { StatusTag } from '@/components/landing/status-tag';

/** The threat model's limits, every one of them, as one clean three-column list. */
export function Limits() {
  return (
    <section id="limits" aria-labelledby="limits-title" className="wrap section">
      <SectionHeading id="limits-title" title={LIMITS.title} continuation={LIMITS.continuation} />
      <ol data-reveal className="mt-12 grid grid-cols-1 gap-x-10 sm:grid-cols-2 lg:grid-cols-3">
        {LIMITS.items.map((item) => (
          <li key={item.n} className="border-t border-line pt-5 pb-8">
            <p className="flex h-6 items-center gap-3 font-mono text-xs text-muted">
              {item.n}.{item.status ? <StatusTag status={item.status} /> : null}
            </p>
            <h3 className="mt-2 text-[1rem] font-semibold tracking-[-0.01em] text-balance text-ink">
              {item.title}
            </h3>
            <p className="mt-1.5 text-sm leading-6 text-muted">{item.body}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
