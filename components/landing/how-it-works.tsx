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

function StepPanel({ step }: { step: HowStep }) {
  const Fragment = FRAGMENTS[step.id];
  return (
    <div className="flex h-full min-w-0 flex-col">
      <div className="flex flex-1 items-center justify-center bg-base px-5 py-8 sm:px-10">
        <div className="w-full max-w-md min-w-0">
          <Fragment />
        </div>
      </div>
      <div className="border-t border-line px-5 py-6 sm:px-8">
        <p className="flex items-center gap-3">
          <span className="font-mono text-xs text-muted">{step.n}.</span>
          <StatusTag status={step.status} />
        </p>
        <h3 className="mt-3 text-xl font-semibold tracking-[-0.02em] text-balance text-ink">
          {step.title}
        </h3>
        <p className="mt-1.5 max-w-xl text-sm leading-6 text-muted">{step.body}</p>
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
