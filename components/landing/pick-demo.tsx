'use client';

import { useState } from 'react';
import { PICK_DEMO } from '@/lib/brand/landing-content';

type Filter = typeof PICK_DEMO.all | (typeof PICK_DEMO.products)[number]['name'];

const FILTERS: readonly Filter[] = [PICK_DEMO.all, ...PICK_DEMO.products.map((p) => p.name)];

function keysFor(filter: Filter): readonly string[] {
  if (filter === PICK_DEMO.all) {
    return PICK_DEMO.products.flatMap((p) => p.keys);
  }
  return PICK_DEMO.products.find((p) => p.name === filter)?.keys ?? [];
}

/**
 * Pick (Figma 41:301): filter by product, then the key by its readable name. The filter works;
 * the first key of the list is the one picked, and every value stays sealed.
 */
export function PickDemo() {
  const [filter, setFilter] = useState<Filter>('Stripe');
  const keys = keysFor(filter);
  return (
    <div className="flex h-full flex-col">
      <div
        role="group"
        aria-label={PICK_DEMO.filterLabel}
        className="flex flex-wrap gap-2 border-b border-line bg-inset px-5 py-[14px]"
      >
        {FILTERS.map((name) => {
          const on = name === filter;
          return (
            <button
              key={name}
              type="button"
              aria-pressed={on}
              onClick={() => setFilter(name)}
              className={`rounded-full px-3 py-[5px] text-[12.5px] transition-colors duration-200 ${on ? 'bg-ink font-medium text-canvas' : 'text-faint hover:text-ink'}`}
            >
              {name}
            </button>
          );
        })}
      </div>
      <ul aria-label={`Keys in ${filter}`} aria-live="polite">
        {keys.map((key, i) => (
          <li
            key={key}
            className={`pick-row flex items-center justify-between gap-4 border-b border-line px-[22px] py-4 ${i === 0 ? 'bg-l-raised-2' : ''}`}
          >
            <span
              className={`min-w-0 truncate font-mono text-[13px] ${i === 0 ? 'text-ink' : 'text-muted'}`}
            >
              {key}
            </span>
            {i === 0 ? (
              <span className="cipher-chip">{PICK_DEMO.picked}</span>
            ) : (
              <span className="text-[12.5px] text-faint">{PICK_DEMO.sealed}</span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
