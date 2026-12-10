import type { Limit } from '@/lib/brand/landing-content';
import { StatusTag } from '@/components/landing/status-tag';

/**
 * Limits as a hairline list. Columns are chosen by the caller so no row is left half full:
 * three across for the landing's three, two across for all six.
 */
export function LimitList({ items, columns }: { items: readonly Limit[]; columns: 2 | 3 }) {
  const grid = columns === 3 ? 'md:grid-cols-3' : 'md:grid-cols-2';
  return (
    <ol data-reveal className={`grid grid-cols-1 gap-x-10 border-t border-line ${grid}`}>
      {items.map((item) => (
        <li key={item.n} className="flex gap-4 border-b border-line py-6">
          <span className="w-7 shrink-0 font-mono text-[12px] leading-6 text-faint">{item.n}.</span>
          <div className="min-w-0">
            <p className="text-[0.9375rem] leading-6 font-medium text-ink">
              {item.title}
              {item.status ? (
                <StatusTag status={item.status} className="ml-2 -translate-y-px" />
              ) : null}
            </p>
            <p className="mt-1.5 text-[0.9375rem] leading-6 text-muted">{item.body}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}
