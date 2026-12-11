import { LANDING_LIMITS, LIMITS, SECURITY_PAGE } from '@/lib/brand/landing-content';
import { LimitList } from '@/components/landing/limit-list';
import { SectionHeading } from '@/components/landing/section-heading';
import { TextLink } from '@/components/landing/text-link';

/** Chapter 7 (Figma 13:154, mobile 14:197): the three sharpest limits, and the way to all six. */
export function Limits() {
  const href = `${SECURITY_PAGE.href}#limits`;
  return (
    <section
      id="limits"
      aria-labelledby="limits-title"
      className="wrap flex flex-col gap-4 pt-16 md:gap-12 md:pt-32 lg:pt-[168px]"
    >
      <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
        <SectionHeading
          id="limits-title"
          title={LIMITS.title}
          titleBreak={LIMITS.titleLines}
          lead={LIMITS.lead}
          mobileLead={null}
          titleWidth="md:max-w-[640px]"
        />
        <p className="hidden shrink-0 md:block">
          <TextLink href={href}>{SECURITY_PAGE.limitsLink}</TextLink>
        </p>
      </div>
      <LimitList items={LANDING_LIMITS} variant="landing" />
      <p className="md:hidden">
        <TextLink href={href}>{SECURITY_PAGE.mobileLimitsLink}</TextLink>
      </p>
    </section>
  );
}
