import { FAQ, LANDING_FAQ, SECURITY_PAGE } from '@/lib/brand/landing-content';
import { Closing } from '@/components/landing/closing';
import { FaqList } from '@/components/landing/faq-list';
import { TextLink } from '@/components/landing/text-link';

/**
 * Chapter 8 (Figma 13:173, mobile 14:209): five questions, heading left and answers right,
 * a link to all nine on /security, then the light closing panel.
 */
export function Faq() {
  return (
    <section
      id="faq"
      aria-labelledby="faq-title"
      className="wrap flex flex-col gap-6 pt-[68px] pb-11 md:gap-24 md:pt-32 md:pb-24 lg:gap-32 lg:pt-[168px] lg:pb-[120px]"
    >
      <div className="flex flex-col gap-6 lg:flex-row lg:gap-16">
        <div data-reveal className="flex flex-col gap-4 lg:w-[380px] lg:shrink-0">
          <h2
            id="faq-title"
            className="text-[28px] leading-[33px] font-semibold tracking-[-0.025em] text-ink md:text-[40px] md:leading-[44px] md:tracking-[-0.03em] lg:max-w-[380px]"
          >
            {/* The frame breaks after the comma on desktop. */}
            <span className="lg:block">{FAQ.title.split(' ')[0]}</span>{' '}
            {FAQ.title.split(' ').slice(1).join(' ')}
          </h2>
          <p className="hidden max-w-[340px] text-[16px] leading-6 text-muted md:block">
            {FAQ.lead}
          </p>
          <p className="hidden md:block">
            <TextLink href={`${SECURITY_PAGE.href}#faq`}>{SECURITY_PAGE.faqLink}</TextLink>
          </p>
        </div>
        <div className="min-w-0 flex-1 lg:max-w-[716px]">
          <FaqList items={LANDING_FAQ} />
        </div>
      </div>
      <Closing />
    </section>
  );
}
