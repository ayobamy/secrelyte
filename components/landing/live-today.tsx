import { Asset } from '@/components/landing/asset';
import { PickDemo } from '@/components/landing/pick-demo';
import { SectionHeading } from '@/components/landing/section-heading';
import { StepCard, StepFeature, stepById } from '@/components/landing/step-parts';
import {
  DEMO_KEY_NAME,
  DEMO_SECRET,
  HOW,
  LIVE_TODAY,
  PICK_DEMO,
  REVEAL_DEMO,
} from '@/lib/brand/landing-content';

/** Reveal (Figma 41:325): one value on screen, with its countdown, the rest masked. */
function RevealMock() {
  return (
    <div className="flex flex-col gap-4 px-6 pt-[22px] pb-6">
      <div className="flex items-center justify-between gap-3 font-medium whitespace-nowrap">
        <p className="font-mono text-[13.5px] text-ink">{DEMO_KEY_NAME}</p>
        <p className="text-[12.5px] text-exposed-ink">{REVEAL_DEMO.left}</p>
      </div>
      <div className="reveal-box flex items-center justify-between gap-3 rounded-[10px] border px-4 py-[14px]">
        <p className="min-w-0 truncate font-mono text-[13.5px] text-ink" translate="no">
          {DEMO_SECRET}
        </p>
        <Asset name="countdown-ring" width={20} height={20} />
      </div>
      {REVEAL_DEMO.maskedKeys.map((key) => (
        <div
          key={key}
          className="flex items-center justify-between gap-3 border-t border-line pt-[14px] text-[12.5px] whitespace-nowrap text-faint"
        >
          <p className="min-w-0 truncate font-mono">{key}</p>
          <p>{REVEAL_DEMO.masked}</p>
        </div>
      ))}
    </div>
  );
}

/**
 * Chapter 3 (Figma 12:280, mobile 14:134): the two steps that ship today, side by side. The
 * Pick filter works; the hero frame above is the operable reveal.
 */
export function LiveToday() {
  const pick = stepById(HOW.steps, 'pick');
  const reveal = stepById(HOW.steps, 'reveal');
  return (
    <section
      id="how"
      aria-labelledby="how-title"
      className="wrap flex flex-col gap-[18px] pt-[72px] md:gap-11 md:pt-32 lg:pt-40"
    >
      <SectionHeading
        id="how-title"
        title={LIVE_TODAY.title}
        continuation={LIVE_TODAY.continuation}
        lead={LIVE_TODAY.lead}
        mobileLead={null}
        leadWidth="md:max-w-[600px]"
      />

      <div data-reveal className="flex flex-col gap-[18px] md:hidden">
        <StepCard step={pick}>
          <div className="flex flex-col gap-2 rounded-[8px] border border-line bg-inset px-3 py-2.5 text-[12px] whitespace-nowrap">
            <p className="flex flex-col gap-0.5 font-mono">
              <span className="text-ink">{DEMO_KEY_NAME}</span>
              <span className="text-sealed-ink">{PICK_DEMO.mobilePicked}</span>
            </p>
            <p className="flex flex-col gap-0.5">
              <span className="font-mono text-ink">{PICK_DEMO.products[0].keys[1]}</span>
              <span className="text-sealed-ink">{PICK_DEMO.sealed}</span>
            </p>
          </div>
        </StepCard>
        <StepCard step={reveal}>
          <p className="l-pre overflow-hidden rounded-[8px] border border-exposed-ink bg-inset px-3 py-2.5 font-mono text-[12px] text-exposed-ink">
            {REVEAL_DEMO.mobileLine}
          </p>
        </StepCard>
      </div>

      <div data-reveal className="hidden gap-8 md:grid md:grid-cols-2">
        <StepFeature step={pick}>
          <PickDemo />
        </StepFeature>
        <StepFeature step={reveal}>
          <RevealMock />
        </StepFeature>
      </div>
    </section>
  );
}
