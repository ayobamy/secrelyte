import { ProductPreview } from '@/components/product-preview';
import { Asset } from '@/components/landing/asset';
import { PrimaryLink, SecondaryLink } from '@/components/landing/cta';
import { StatusTag } from '@/components/landing/status-tag';
import { LIVE_STRIP, LIVE_STRIP_MOBILE, LIVE_TODAY_LABEL } from '@/lib/brand/landing-content';
import { HERO_BODY, HERO_HEADLINE } from '@/lib/brand/hero-copy';

/**
 * Chapter 1 (Figma 12:116, mobile 14:87): the guarantee in two lines, one supporting line, two
 * actions, then the product itself in an app frame under a soft glow, and what ships today.
 */
export function Hero() {
  return (
    <section
      aria-labelledby="hero-title"
      className="wrap flex flex-col pt-[52px] pb-8 md:pt-24 md:pb-10 lg:pt-28"
    >
      <h1 id="hero-title" className="settle l-display max-w-[980px]">
        {HERO_HEADLINE}
      </h1>
      <p className="settle settle-delay-1 mt-5 max-w-[660px] text-[15px] leading-[23px] text-muted md:mt-[22px] md:text-[21px] md:leading-8">
        {HERO_BODY}
      </p>
      <div className="settle settle-delay-2 mt-5 flex flex-wrap items-center gap-2.5 md:mt-9 md:gap-3">
        <PrimaryLink href="/signup" size="hero">
          Create a vault
        </PrimaryLink>
        <SecondaryLink href="#how" size="hero">
          See how it works
        </SecondaryLink>
      </div>

      <div className="settle settle-delay-3 hero-stage mt-5 md:mt-[72px]">
        <Asset
          name="ambient-glow"
          width={1120}
          height={440}
          className="hero-glow hidden md:block"
        />
        <ProductPreview />
      </div>

      <div className="settle settle-delay-4 mt-5 flex flex-col gap-2 border-y border-line py-4 md:mt-14 md:flex-row md:flex-wrap md:items-center md:justify-between md:gap-x-8 md:gap-y-3 md:py-[22px]">
        <p className="flex shrink-0 items-center gap-2 text-[13px] text-muted md:text-[14px]">
          <StatusTag status="live" />
          {LIVE_TODAY_LABEL}
        </p>
        <p className="font-inter text-[13px] leading-[21px] text-muted md:hidden">
          {LIVE_STRIP_MOBILE.map((line) => (
            <span key={line} className="block">
              {line}
            </span>
          ))}
        </p>
        <ul
          aria-label="Live today"
          className="hidden flex-wrap items-center gap-x-8 gap-y-3 text-[14px] text-muted md:flex lg:flex-1 lg:flex-nowrap lg:justify-between lg:pl-12 xl:pl-[60px]"
        >
          {LIVE_STRIP.map((item) => (
            <li key={item} className="flex items-center gap-2 whitespace-nowrap">
              <span aria-hidden className="size-1 shrink-0 rounded-full bg-faint" />
              {item}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
