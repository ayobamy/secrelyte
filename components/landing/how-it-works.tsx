import type { ReactNode } from 'react';
import { HOW, type HowStep } from '@/lib/brand/landing-content';
import { SectionHeading } from '@/components/landing/section-heading';
import { StatusTag } from '@/components/landing/status-tag';
import { StepTabs } from '@/components/landing/step-tabs';
import {
  PickFragment,
  RevealFragment,
  SendFragment,
  WatchFragment,
} from '@/components/landing/how-fragments';

const FRAGMENTS: Record<HowStep['id'], () => ReactNode> = {
  pick: PickFragment,
  reveal: RevealFragment,
  send: SendFragment,
  watch: WatchFragment,
};

/** One step: its status and point on the left, the product moment large on the right. */
function StepPanel({ step }: { step: HowStep }) {
  const Fragment = FRAGMENTS[step.id];
  return (
    <div className="grid h-full min-w-0 grid-cols-1 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <div className="flex flex-col px-5 py-7 sm:px-8 lg:py-10">
        <StatusTag status={step.status} className="self-start" />
        <h3 className="mt-5 max-w-[22rem] text-[1.5rem] leading-[1.2] font-semibold tracking-[-0.025em] text-balance text-ink">
          {step.title}
        </h3>
        <p className="mt-3 max-w-[24rem] text-[1rem] leading-7 text-muted">{step.body}</p>
      </div>
      <div className="flex items-center justify-center border-t border-line bg-inset px-5 py-10 sm:px-10 lg:border-t-0 lg:border-l lg:py-12">
        <div className="w-full max-w-[28rem] min-w-0">
          <Fragment />
        </div>
      </div>
    </div>
  );
}

export function HowItWorks() {
  return (
    <section id="how" aria-labelledby="how-title" className="wrap section">
      <SectionHeading id="how-title" title={HOW.title} continuation={HOW.continuation} />
      <StepTabs
        steps={HOW.steps}
        panels={HOW.steps.map((step) => (
          <StepPanel key={step.id} step={step} />
        ))}
      />
    </section>
  );
}
