import Link from 'next/link';
import { ProductPreview } from '@/components/product-preview';
import { PrimaryLink, SecondaryLink } from '@/components/landing/cta';
import { StatusTag } from '@/components/landing/status-tag';
import { LIVE_STRIP } from '@/lib/brand/landing-content';
import { HERO_BODY, HERO_HEADLINE } from '@/lib/brand/hero-copy';

/**
 * Stacked: the guarantee, one paragraph and two actions, then the product in a wide frame
 * whose top edge sits inside the first viewport. What ships today closes the frame.
 */
export function Hero() {
  return (
    <section aria-labelledby="hero-title" className="wrap pt-14 sm:pt-20 lg:pt-24">
      <h1
        id="hero-title"
        className="settle max-w-[46rem] text-[2.5rem] leading-[1.06] font-semibold tracking-[-0.035em] text-balance text-ink sm:text-[3.5rem]"
      >
        {HERO_HEADLINE}
      </h1>
      <p className="settle settle-delay-1 mt-5 max-w-[44rem] text-xl leading-8 text-pretty text-muted">
        {HERO_BODY}
      </p>
      <div className="settle settle-delay-2 mt-8 flex flex-wrap items-center gap-x-3 gap-y-4">
        <PrimaryLink href="/signup">Create a vault</PrimaryLink>
        <SecondaryLink href="#how">See how it works</SecondaryLink>
        <p className="w-full text-sm text-muted sm:ml-3 sm:w-auto">
          Already have a vault?{' '}
          <Link
            prefetch
            href="/login"
            className="font-medium text-ink underline decoration-line decoration-1 underline-offset-4 hover:decoration-ink"
          >
            Unlock
          </Link>
        </p>
      </div>

      <div className="settle settle-delay-3 frame mt-12 overflow-hidden sm:mt-14">
        <ProductPreview />
        <div className="flex flex-col gap-3 border-t border-line bg-base px-4 py-3.5 sm:px-6 lg:flex-row lg:items-center lg:gap-6">
          <p className="flex shrink-0 items-center gap-2 text-sm text-ink">
            <StatusTag status="live" />
            today
          </p>
          <ul
            aria-label="Live today"
            className="grid grid-cols-1 gap-x-6 gap-y-1.5 text-sm text-ink min-[480px]:grid-cols-2 lg:flex lg:flex-1 lg:justify-between lg:gap-0"
          >
            {LIVE_STRIP.map((item) => (
              <li key={item} className="lg:border-l lg:border-line lg:px-6 lg:last:pr-0">
                {item}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
