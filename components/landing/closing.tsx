import { CLOSING } from '@/lib/brand/landing-content';
import { PrimaryLink, SecondaryLink } from '@/components/landing/cta';

/**
 * The closing, literally: a light panel set into the dark page. Your secrets, in the light;
 * our server, in the dark around it. The panel takes the light palette back (tokens.css).
 */
export function Closing() {
  return (
    <div className="pt-28 pb-24 lg:pt-36 lg:pb-32">
      <div
        data-reveal
        className="light-panel flex flex-col items-start gap-10 rounded-[var(--radius)] bg-base px-6 py-12 text-ink sm:px-12 sm:py-16 lg:flex-row lg:items-end lg:justify-between lg:px-16 lg:py-20"
      >
        <div>
          <h2
            id="closing-title"
            className="max-w-[44rem] text-[2.25rem] leading-[1.05] font-semibold tracking-[-0.04em] text-balance sm:text-[3.5rem]"
          >
            <span className="block">{CLOSING.title}</span>{' '}
            <span className="block text-muted">{CLOSING.continuation}</span>
          </h2>
          <p className="mt-5 max-w-[32rem] text-[1rem] leading-7 text-muted">{CLOSING.lead}</p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-3">
          <PrimaryLink href="/signup">Create a vault</PrimaryLink>
          <SecondaryLink href="/login">Unlock your vault</SecondaryLink>
        </div>
      </div>
    </div>
  );
}
