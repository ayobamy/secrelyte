import { FAQ } from '@/lib/brand/landing-content';
import { SectionHeading } from '@/components/landing/section-heading';

/** Native details/summary: keyboard and screen-reader behaviour for free, no client JS. */
export function Faq() {
  return (
    <section id="faq" aria-labelledby="faq-title" className="wrap section">
      <div className="grid grid-cols-1 gap-12 lg:grid-cols-12 lg:gap-12">
        <div className="lg:col-span-5">
          <SectionHeading
            id="faq-title"
            title={FAQ.title}
            continuation={FAQ.continuation}
            className="lg:sticky lg:top-24"
          />
        </div>
        <ol data-reveal className="border-t border-line lg:col-span-7">
          {FAQ.items.map((item, i) => (
            <li key={item.q} className="border-b border-line">
              <details className="faq-item">
                <summary className="flex items-center gap-4 py-4">
                  <span className="w-7 shrink-0 font-mono text-xs text-muted">
                    {String(i + 1).padStart(2, '0')}.
                  </span>
                  <span className="flex-1 text-[1rem] font-medium tracking-[-0.01em] text-ink">
                    {item.q}
                  </span>
                  <span
                    aria-hidden
                    className="faq-icon w-5 shrink-0 text-center text-xl text-muted"
                  >
                    +
                  </span>
                </summary>
                <div className="faq-body pb-5 pl-11 sm:pr-12">
                  <p className="max-w-2xl text-sm leading-6 text-muted">{item.a}</p>
                </div>
              </details>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
