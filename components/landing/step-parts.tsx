import type { ReactNode } from 'react';
import type { HowStep } from '@/lib/brand/landing-content';

/** "01  Pick": the step's number and name, as the frames set them, with a Next tag if due. */
export function StepLabel({ step, showNext = false }: { step: HowStep; showNext?: boolean }) {
  return (
    <p className="flex items-center gap-2.5 font-inter text-[12.5px] leading-[normal] font-medium text-faint">
      <span className="l-pre">{`${step.n}  ${step.name}`}</span>
      {showNext && step.status === 'next' ? <span className="step-next">Next</span> : null}
    </p>
  );
}

/**
 * Desktop feature: a 320px stage holding the product mock, its lower edge fading into the
 * canvas, then the step's label and its point in one paragraph.
 */
export function StepFeature({ step, children }: { step: HowStep; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col">
      <div className="stage font-inter leading-[normal]">
        <div className="stage-card">{children}</div>
        <div aria-hidden className="stage-fade" />
      </div>
      <div className="flex flex-col gap-2 pt-[22px]">
        <StepLabel step={step} showNext />
        <p className="max-w-[540px] text-[16px] leading-[25px] text-muted">
          <span className="font-semibold text-ink">{step.title}</span> {step.body}
        </p>
      </div>
    </div>
  );
}

/** Phone feature: one card with the label, a one-line product moment and the step's point. */
export function StepCard({
  step,
  children,
  gap = 'gap-3',
}: {
  step: HowStep;
  children: ReactNode;
  /** The phone frames space Pick and Reveal at 12px (14:139) and Send and Watch at 10px (14:159). */
  gap?: 'gap-3' | 'gap-2.5';
}) {
  return (
    <div
      className={`flex flex-col ${gap} rounded-[12px] border border-line bg-l-raised p-4 font-inter leading-[normal]`}
    >
      <StepLabel step={step} />
      {children}
      <p className="text-[16px] font-semibold text-ink">{step.title}</p>
      {step.mobileBody ? (
        <p className="text-[14px] leading-[21px] text-muted">{step.mobileBody}</p>
      ) : null}
    </div>
  );
}

export function stepById(steps: readonly HowStep[], id: HowStep['id']): HowStep {
  const found = steps.find((step) => step.id === id);
  if (!found) {
    throw new Error(`Missing how-it-works step: ${id}`);
  }
  return found;
}
