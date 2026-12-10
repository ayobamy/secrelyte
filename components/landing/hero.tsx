import Link from 'next/link';
import { ProductPreview } from '@/components/product-preview';
import { PrimaryLink, SecondaryLink } from '@/components/landing/cta';
import { StatusTag } from '@/components/landing/status-tag';
import { LIVE_STRIP } from '@/lib/brand/landing-content';
import { HERO_BODY, HERO_HEADLINE } from '@/lib/brand/hero-copy';

/**
 * The guarantee in two lines, one supporting line, two actions, then the product itself in a
 * wide app frame whose top half sits inside the first viewport. What ships today runs under it.
 */
export function Hero() {
  return (
    <section aria-labelledby="hero-title" className="wrap pt-16 sm:pt-24 lg:pt-28">
      <h1
        id="hero-title"
        className="settle max-w-[54rem] text-[2.625rem] leading-[1.04] font-semibold tracking-[-0.045em] text-balance text-ink sm:text-[4rem]"
      >
        {HERO_HEADLINE}
      </h1>
      <p className="settle settle-delay-1 mt-6 max-w-[38rem] text-[1.0625rem] leading-7 text-pretty text-muted sm:text-[1.125rem]">
        {HERO_BODY}
      </p>
      <div className="settle settle-delay-2 mt-9 flex flex-wrap items-center gap-x-3 gap-y-4">
        <PrimaryLink href="/signup">Create a vault</PrimaryLink>
        <SecondaryLink href="#how">See how it works</SecondaryLink>
        <p className="w-full text-sm text-faint sm:ml-3 sm:w-auto">
          Already have a vault?{' '}
          <Link
            prefetch
            href="/login"
            className="font-medium text-ink underline decoration-line-strong decoration-1 underline-offset-4 transition-colors hover:decoration-ink"
          >
            Unlock
          </Link>
        </p>
      </div>

      <div className="settle settle-delay-3 hero-stage mt-14 sm:mt-16">
        <ProductPreview />
      </div>

      <div className="settle settle-delay-4 mt-6 flex flex-col gap-3 lg:flex-row lg:items-center lg:gap-8">
        <p className="flex shrink-0 items-center gap-2 text-sm text-muted">
          <StatusTag status="live" />
          today
        </p>
        <ul
          aria-label="Live today"
          className="grid grid-cols-1 gap-x-6 gap-y-1.5 text-sm text-muted min-[480px]:grid-cols-2 lg:flex lg:flex-1 lg:justify-between lg:gap-0"
        >
          {LIVE_STRIP.map((item) => (
            <li key={item} className="flex items-center gap-2.5">
              <span aria-hidden className="h-1 w-1 shrink-0 rounded-full bg-faint" />
              {item}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
