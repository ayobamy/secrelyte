import Link from 'next/link';
import { Closing } from '@/components/landing/closing';
import { FaqList } from '@/components/landing/faq-list';
import { V53_LANDING_FAQ } from '@/lib/brand/landing-content';

/**
 * Promoted v5.3 Chapter 6 & Closing CTA (`166:3125` + `166:3150`):
 * three hairline accordion questions above the contrasting `#E9EAEE` closing conversion block.
 */
export function Faq() {
  return (
    <section
      id="faq"
      aria-labelledby="faq-title"
      className="border-t border-line py-12 md:py-16 xl:py-24"
    >
      <div className="wrap flex flex-col gap-12 xl:gap-20">
        <div className="flex flex-col gap-6">
          <div className="flex flex-col justify-between gap-3 md:flex-row md:items-end">
            <h2 id="faq-title" className="l-chapter">
              Questions, answered plainly.
            </h2>
            <Link
              prefetch
              href="/security#faq"
              className="shrink-0 text-[13.5px] font-medium text-signal-ink no-underline hover:underline"
            >
              All 9 answers on /security <span aria-hidden>→</span>
            </Link>
          </div>

          <FaqList items={V53_LANDING_FAQ} />
        </div>

        <Closing />
      </div>
    </section>
  );
}
