import { FAQ, LANDING_FAQ, SECURITY_PAGE } from '@/lib/brand/landing-content';
import { Closing } from '@/components/landing/closing';
import { FaqList } from '@/components/landing/faq-list';
import { SectionHeading } from '@/components/landing/section-heading';
import { TextLink } from '@/components/landing/text-link';

/**
 * The last section: five questions, split heading-left and answers-right, a link to the other
 * four on /security, then the light closing panel.
 */
export function Faq() {
  return (
    <section id="faq" aria-labelledby="faq-title" className="wrap section">
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-12">
        <div className="lg:col-span-5">
          <SectionHeading id="faq-title" title={FAQ.title} continuation={FAQ.continuation} />
          <p className="mt-8">
            <TextLink href={`${SECURITY_PAGE.href}#faq`}>{SECURITY_PAGE.faqLink}</TextLink>
          </p>
        </div>
        <div className="lg:col-span-7">
          <FaqList items={LANDING_FAQ} />
        </div>
      </div>
      <Closing />
    </section>
  );
}
