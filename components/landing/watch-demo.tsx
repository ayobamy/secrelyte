'use client';

import { useState } from 'react';
import { DEMO_RECIPIENT, WATCH_DEMO } from '@/lib/brand/landing-content';

/**
 * Watch (Figma 41:361): who opened the link and when, with Revoke. Revoke is a real button
 * and says plainly that nothing happened, because revocation is Next.
 */
export function WatchDemo() {
  const [pressed, setPressed] = useState(false);
  return (
    <div className="flex flex-col gap-4 px-6 pt-[22px] pb-6">
      <div className="flex items-center justify-between gap-3">
        <p className="min-w-0 truncate text-[14.5px] font-semibold text-ink">{DEMO_RECIPIENT}</p>
        <button
          type="button"
          onClick={() => setPressed(true)}
          className="shrink-0 rounded-full border border-exposed-ink px-3 py-[5px] text-[12.5px] font-medium text-exposed-ink transition-colors duration-200 hover:bg-exposed-ink/10"
        >
          {WATCH_DEMO.revoke}
        </button>
      </div>
      <p className="sr-only" aria-live="polite">
        {pressed ? WATCH_DEMO.revoked : ''}
      </p>
      <ol>
        {pressed ? (
          <li
            aria-hidden
            className="confirm-status border-t border-line py-[14px] text-[13px] text-ink"
          >
            {WATCH_DEMO.revoked}
          </li>
        ) : null}
        {WATCH_DEMO.events.map((event) => (
          <li
            key={event.title}
            className="flex items-center justify-between gap-3 border-t border-line py-[14px]"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <span
                aria-hidden
                className={`size-1.5 shrink-0 rounded-full ${event.latest ? 'bg-sealed-ink' : 'bg-faint'}`}
              />
              <div className="flex min-w-0 flex-col gap-0.5 whitespace-nowrap">
                <p
                  className={`text-[13.5px] ${event.latest ? 'font-medium text-ink' : 'text-muted'}`}
                >
                  {event.title}
                </p>
                <p className="text-[12.5px] text-faint">{event.detail}</p>
              </div>
            </div>
            <p className="shrink-0 text-[12.5px] text-faint">{event.when}</p>
          </li>
        ))}
      </ol>
    </div>
  );
}
