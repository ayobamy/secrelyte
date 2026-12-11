import Link from 'next/link';
import { V53_CLOSING } from '@/lib/brand/landing-content';

/**
 * Promoted v5.3 Closing Conversion Section (`166:3150` desktop, `167:2613` tablet, `167:2785`
 * mobile): stepped-down light panel (`#E9EAEE`) with Geist Medium 500 typography.
 */
export function Closing({ size = 'landing' }: { size?: 'landing' | 'security' }) {
  const landing = size === 'landing';
  return (
    <div
      data-reveal
      className={`light-panel flex flex-col items-start justify-between gap-6 rounded-[12px] border border-light-line-strong bg-closing px-5 py-7 md:flex-row md:items-center md:gap-10 ${
        landing ? 'md:px-12 md:py-12 xl:px-14 xl:py-14' : 'md:px-10 md:py-10'
      }`}
    >
      <div className="flex max-w-[600px] flex-col gap-3">
        <h2 id="closing-title" className="l-closing-title">
          <span className="block text-light-ink">{V53_CLOSING.title}</span>
          <span className="block text-light-muted">{V53_CLOSING.continuation}</span>
        </h2>
        <p className="text-[14px] leading-[22px] text-light-muted md:text-[15px] md:leading-[23px]">
          {V53_CLOSING.lead}
        </p>
      </div>

      <div className="flex w-full flex-col gap-2.5 sm:w-auto sm:flex-row sm:items-center md:shrink-0 md:gap-3">
        <Link
          prefetch
          href="/signup"
          className="inline-flex h-11 items-center justify-center rounded-[8px] bg-light-ink px-5 text-[14px] font-semibold whitespace-nowrap text-closing no-underline transition-opacity duration-200 hover:opacity-90"
        >
          {V53_CLOSING.primaryCta}
        </Link>
        <Link
          prefetch
          href="/login"
          className="inline-flex h-11 items-center justify-center rounded-[8px] border border-light-line-strong bg-paper px-5 text-[14px] font-medium whitespace-nowrap text-light-ink no-underline transition-colors duration-200 hover:bg-base"
        >
          Unlock existing vault
        </Link>
      </div>
    </div>
  );
}
