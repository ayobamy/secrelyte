import { CLOSING, FAQ } from '@/lib/brand/landing-content';
import { PrimaryLink, SecondaryLink } from '@/components/landing/cta';
import { SectionHeading } from '@/components/landing/section-heading';

/**
 * The last section: the FAQ as a native details/summary accordion (keyboard and screen-reader
 * behaviour for free, no client JS), then the closing call to action.
 */
export function Faq() {
  return (
    <section id="faq" aria-labelledby="faq-title" className="wrap section">
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-12">
        <div className="lg:col-span-5">
          <SectionHeading
            id="faq-title"
            title={FAQ.title}
            continuation={FAQ.continuation}
            className="lg:sticky lg:top-28"
          />
        </div>
        <ol data-reveal className="border-t border-line lg:col-span-7">
          {FAQ.items.map((item, i) => (
            <li key={item.q} className="border-b border-line">
              <details className="faq-item">
                <summary className="flex items-center gap-4 py-4">
                  <span className="w-7 shrink-0 font-mono text-[12px] text-faint">
                    {String(i + 1).padStart(2, '0')}.
                  </span>
                  <span className="flex-1 text-[1rem] font-medium tracking-[-0.01em] text-ink">
                    {item.q}
                  </span>
                  <span
                    aria-hidden
                    className="faq-icon grid h-6 w-6 shrink-0 place-items-center text-lg text-faint"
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

      <div
        data-reveal
        className="closing mt-24 flex flex-col items-start gap-8 border-t border-line pt-16 pb-24 lg:mt-32 lg:flex-row lg:items-end lg:justify-between lg:pt-24 lg:pb-28"
      >
        <div>
          <h2
            id="closing-title"
            className="max-w-[44rem] text-[2.5rem] leading-[1.05] font-semibold tracking-[-0.04em] text-balance text-ink sm:text-[3.5rem]"
          >
            {CLOSING.title} <span className="text-faint">{CLOSING.continuation}</span>
          </h2>
          <p className="mt-5 max-w-[34rem] text-[1rem] leading-7 text-muted">{CLOSING.lead}</p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-3">
          <PrimaryLink href="/signup">Create a vault</PrimaryLink>
          <SecondaryLink href="/login">Unlock your vault</SecondaryLink>
        </div>
      </div>
    </section>
  );
}
