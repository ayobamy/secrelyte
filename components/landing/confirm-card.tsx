'use client';

import { useEffect, useRef, useState } from 'react';
import { CLAUDE } from '@/lib/brand/landing-content';

type Outcome = 'pending' | 'cancelled' | 'sent';

const RESULT: Record<Exclude<Outcome, 'pending'>, string> = {
  cancelled: CLAUDE.cancelled,
  sent: CLAUDE.confirmed,
};

/**
 * The safety interlock, as a demo (Figma 41:394): the assistant proposes, the card states
 * every parameter in full, and only a click acts. Both buttons work so the demo is operable by
 * keyboard, and neither one sends anything, because this capability is Next.
 */
export function ConfirmCard() {
  const [outcome, setOutcome] = useState<Outcome>('pending');
  const resetRef = useRef<HTMLButtonElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const moved = useRef(false);

  useEffect(() => {
    if (!moved.current) {
      return;
    }
    if (outcome === 'pending') {
      cancelRef.current?.focus();
    } else {
      resetRef.current?.focus();
    }
  }, [outcome]);

  function choose(next: Outcome) {
    moved.current = true;
    setOutcome(next);
  }

  return (
    <div className="flex w-full flex-col gap-4 rounded-[12px] border border-line-strong bg-l-raised px-6 pt-[22px] pb-5">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <p className="text-[15px] font-semibold text-ink">{CLAUDE.cardTitle}</p>
        <p className="text-[12.5px] text-faint">{CLAUDE.awaiting}</p>
      </div>
      <dl className="flex flex-col gap-3 border-y border-line py-[14px]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <dt className="text-[13px] text-faint">{CLAUDE.rows.secrets}</dt>
          <dd className="flex flex-wrap justify-end gap-1.5">
            {CLAUDE.keys.map((key) => (
              <span key={key} className="code-chip">
                {key}
              </span>
            ))}
          </dd>
        </div>
        <div className="flex items-center justify-between gap-3">
          <dt className="text-[13px] text-faint">{CLAUDE.rows.recipient}</dt>
          <dd className="text-[13.5px] font-medium text-ink">{CLAUDE.recipient}</dd>
        </div>
        <div className="flex items-center justify-between gap-3">
          <dt className="text-[13px] text-faint">{CLAUDE.rows.access}</dt>
          <dd className="text-[13.5px] font-medium text-ink">{CLAUDE.rows.accessValue}</dd>
        </div>
      </dl>

      <p className="sr-only" aria-live="polite">
        {outcome === 'pending' ? '' : RESULT[outcome]}
      </p>

      {outcome === 'pending' ? (
        <div className="flex items-center justify-end gap-2.5">
          <button
            ref={cancelRef}
            type="button"
            onClick={() => choose('cancelled')}
            className="rounded-full border border-line-strong px-4 py-2 text-[13px] text-muted transition-colors duration-200 hover:text-ink"
          >
            {CLAUDE.cancel}
          </button>
          <button
            type="button"
            onClick={() => choose('sent')}
            className="rounded-full bg-ink px-[18px] py-2 text-[13px] font-medium text-canvas transition-opacity duration-200 hover:opacity-90"
          >
            {CLAUDE.confirm}
          </button>
        </div>
      ) : (
        <div className="confirm-status flex flex-wrap items-center justify-between gap-3">
          <p className="text-[13px] text-ink" aria-hidden>
            {RESULT[outcome]}
          </p>
          <button
            ref={resetRef}
            type="button"
            onClick={() => choose('pending')}
            className="text-[13px] font-medium text-ink underline decoration-line-strong underline-offset-4 hover:decoration-ink"
          >
            {CLAUDE.again}
          </button>
        </div>
      )}
    </div>
  );
}
