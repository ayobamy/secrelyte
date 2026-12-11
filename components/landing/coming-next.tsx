import { SectionHeading } from '@/components/landing/section-heading';
import { StepCard, StepFeature, stepById } from '@/components/landing/step-parts';
import { WatchDemo } from '@/components/landing/watch-demo';
import { COMING_NEXT, DEMO_KEY_NAME, HOW, SEND_DEMO } from '@/lib/brand/landing-content';

/** Send (Figma 41:342): the share a link will carry. Designed, not shipped. */
function SendMock() {
  return (
    <div className="flex flex-col gap-4 px-6 pt-[22px] pb-6">
      <div className="flex items-center justify-between gap-3">
        <p className="text-[15px] font-semibold whitespace-nowrap text-ink">{SEND_DEMO.title}</p>
        <span className="code-chip">{DEMO_KEY_NAME}</span>
      </div>
      <dl className="text-[13.5px] whitespace-nowrap">
        {SEND_DEMO.rows.map(([label, value]) => (
          <div
            key={label}
            className="flex items-center justify-between gap-3 border-t border-line py-3"
          >
            <dt className="text-faint">{label}</dt>
            <dd className="min-w-0 truncate font-medium text-ink">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/**
 * Chapter 4 (Figma 12:346, mobile 14:155): the two steps that are Next, labelled at the
 * chapter and again on each step.
 */
export function ComingNext() {
  const send = stepById(HOW.steps, 'send');
  const watch = stepById(HOW.steps, 'watch');
  return (
    <section
      id="next"
      aria-labelledby="next-title"
      className="wrap flex flex-col gap-[18px] pt-[72px] md:gap-11 md:pt-32 lg:pt-40"
    >
      <SectionHeading
        id="next-title"
        title={COMING_NEXT.title}
        continuation={COMING_NEXT.continuation}
        status="next"
        lead={COMING_NEXT.lead}
        mobileLead={null}
        leadWidth="md:max-w-[660px]"
        className="md:gap-[14px]"
      />

      <div data-reveal className="flex flex-col gap-[18px] md:hidden">
        {[send, watch].map((step) => (
          <StepCard key={step.id} step={step} gap="gap-2.5">
            <p className="rounded-[8px] border border-line bg-inset px-3 py-2.5 text-[12.5px] text-muted">
              {step.mobileSummary}
            </p>
          </StepCard>
        ))}
      </div>

      <div data-reveal className="hidden gap-8 md:grid md:grid-cols-2">
        <StepFeature step={send}>
          <SendMock />
        </StepFeature>
        <StepFeature step={watch}>
          <WatchDemo />
        </StepFeature>
      </div>
    </section>
  );
}
