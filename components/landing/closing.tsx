import { CLOSING } from '@/lib/brand/landing-content';
import { PrimaryLink, SecondaryLink } from '@/components/landing/cta';

/**
 * The closing, literally: a light panel set into the dark page (Figma 13:211, 24:274 and
 * 14:236). Your secrets, in the light; our server, in the dark around it.
 */
export function Closing({ size = 'landing' }: { size?: 'landing' | 'security' }) {
  const landing = size === 'landing';
  return (
    <div
      data-reveal
      className={`light-panel flex flex-col items-start gap-4 rounded-[14px] border border-light-line-strong bg-closing px-6 py-9 md:flex-row md:items-end md:justify-between md:gap-10 ${landing ? 'md:p-12 lg:p-[72px]' : 'md:px-12 md:py-12 lg:px-16 lg:py-14'}`}
    >
      <div className={`flex flex-col ${landing ? 'gap-4 md:gap-[18px]' : 'gap-4 md:gap-3'}`}>
        <h2
          id="closing-title"
          className={`max-w-[640px] text-[30px] leading-[34px] font-semibold tracking-[-0.03em] text-light-ink md:tracking-[-0.035em] ${landing ? 'md:text-[44px] md:leading-[48px] lg:text-[52px] lg:leading-[56px]' : 'md:text-[44px] md:leading-[48px]'}`}
        >
          <span className="block">{CLOSING.title}</span>{' '}
          <span className="block text-light-muted">{CLOSING.continuation}</span>
        </h2>
        <p
          className={`max-w-[490px] text-[14px] leading-[22px] text-light-muted ${landing ? 'md:text-[16px] md:leading-[26px]' : 'md:max-w-[480px] md:text-[15px] md:leading-6'}`}
        >
          {CLOSING.lead}
        </p>
      </div>
      <div className="flex shrink-0 flex-wrap gap-2.5 min-[380px]:flex-nowrap md:gap-3">
        <PrimaryLink href="/signup">Create a vault</PrimaryLink>
        <SecondaryLink href="/login" tone="light">
          Unlock your vault
        </SecondaryLink>
      </div>
    </div>
  );
}
