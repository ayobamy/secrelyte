'use client';

import { useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import type { HowStep } from '@/lib/brand/landing-content';
import { StatusTag } from '@/components/landing/status-tag';

type StepTabsProps = {
  steps: readonly HowStep[];
  panels: readonly ReactNode[];
};

/**
 * WAI-ARIA tabs with automatic activation (panels are static and cheap to show), a roving
 * tabindex, and arrow, Home and End keys. The tabs run across the top of one frame; both arrow
 * axes move between them, so the vertical keys a reader may try still work. Panels are
 * rendered on the server and only toggled here, so the content is in the HTML before any JS.
 *
 * All panels share one grid cell (.tab-stack), so the box is always as tall as the tallest
 * panel and switching never moves the page. Inactive panels are visibility:hidden, which also
 * takes them out of the accessibility tree and the tab order, as the hidden attribute would.
 */
export function StepTabs({ steps, panels }: StepTabsProps) {
  const [active, setActive] = useState(0);
  const tabs = useRef<Array<HTMLButtonElement | null>>([]);

  function select(index: number) {
    const next = (index + steps.length) % steps.length;
    setActive(next);
    tabs.current[next]?.focus();
  }

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const keys: Record<string, number> = {
      ArrowDown: index + 1,
      ArrowRight: index + 1,
      ArrowUp: index - 1,
      ArrowLeft: index - 1,
      Home: 0,
      End: steps.length - 1,
    };
    const target = keys[event.key];
    if (target === undefined) {
      return;
    }
    event.preventDefault();
    select(target);
  }

  return (
    <div data-reveal className="frame mt-14 overflow-hidden">
      <div
        role="tablist"
        aria-label="How it works, step by step"
        aria-orientation="horizontal"
        className="hairline-grid grid grid-cols-2 gap-px border-b border-line lg:grid-cols-4"
      >
        {steps.map((step, i) => {
          const selected = i === active;
          return (
            <button
              key={step.id}
              ref={(el) => {
                tabs.current[i] = el;
              }}
              type="button"
              role="tab"
              id={`how-tab-${step.id}`}
              aria-selected={selected}
              aria-controls={`how-panel-${step.id}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => setActive(i)}
              onKeyDown={(event) => onKeyDown(event, i)}
              className="step-tab relative flex min-w-0 items-center gap-2.5 bg-paper px-4 py-4 text-left focus-visible:outline-offset-[-3px] sm:gap-3 sm:px-6"
            >
              <span className="hidden font-mono text-[12px] text-faint min-[420px]:inline">
                {step.n}
              </span>
              <span className="step-name text-[1rem] font-medium tracking-[-0.01em] text-muted">
                {step.name}
              </span>
              <StatusTag status={step.status} className="ml-auto" />
              <span aria-hidden className="step-bar absolute inset-x-0 bottom-0 h-px bg-signal" />
            </button>
          );
        })}
      </div>

      <div className="tab-stack">
        {steps.map((step, i) => (
          <div
            key={step.id}
            role="tabpanel"
            id={`how-panel-${step.id}`}
            aria-labelledby={`how-tab-${step.id}`}
            data-active={i === active}
            tabIndex={0}
            className="focus-visible:outline-offset-[-4px]"
          >
            {panels[i]}
          </div>
        ))}
      </div>

      <div className="flex items-center justify-between gap-3 border-t border-line px-4 py-3 sm:px-6">
        <p className="font-mono text-[12px] text-faint">
          Step {steps[active].n} of {String(steps.length).padStart(2, '0')}
        </p>
        <button
          type="button"
          onClick={() => setActive((active + 1) % steps.length)}
          className="inline-flex h-8 items-center gap-2 rounded-full px-3.5 text-[13px] font-medium text-ink ring-1 ring-line-strong transition-colors duration-200 hover:bg-raised"
        >
          {active === steps.length - 1
            ? `Back to ${steps[0].name}`
            : `Continue to ${steps[active + 1].name}`}
          <span aria-hidden>→</span>
        </button>
      </div>
    </div>
  );
}
