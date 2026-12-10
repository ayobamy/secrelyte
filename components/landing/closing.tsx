import { CLOSING } from '@/lib/brand/landing-content';
import { PrimaryLink, SecondaryLink } from '@/components/landing/cta';
import { SectionHeading } from '@/components/landing/section-heading';

export function Closing() {
  return (
    <section aria-labelledby="closing-title" className="wrap section pb-24 lg:pb-32">
      <div className="grid grid-cols-1 items-end gap-10 border-t border-line pt-16 lg:grid-cols-12 lg:pt-24">
        <div className="lg:col-span-8">
          <SectionHeading
            id="closing-title"
            title={CLOSING.title}
            continuation={CLOSING.continuation}
            size="display"
          />
          <p data-reveal className="mt-6 max-w-[38rem] text-[1rem] leading-7 text-muted">
            {CLOSING.lead}
          </p>
        </div>
        <div data-reveal className="flex flex-wrap gap-3 lg:col-span-4 lg:justify-end">
          <PrimaryLink href="/signup">Create a vault</PrimaryLink>
          <SecondaryLink href="/login">Unlock your vault</SecondaryLink>
        </div>
      </div>
    </section>
  );
}
