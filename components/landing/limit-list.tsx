import type { Limit } from '@/lib/brand/landing-content';
import { StatusTag } from '@/components/landing/status-tag';

/**
 * Limits as open columns on a strong hairline. The landing shows three across (Figma 13:160);
 * /security shows all six in two columns (24:191), with its shorter wording. A phone shows
 * the landing's titles alone (14:197).
 */
export function LimitList({
  items,
  variant,
}: {
  items: readonly Limit[];
  variant: 'landing' | 'security';
}) {
  const landing = variant === 'landing';
  return (
    <ol
      data-reveal
      className={
        landing
          ? 'grid grid-cols-1 gap-4 md:grid-cols-3 md:gap-8'
          : 'grid grid-cols-1 gap-x-8 gap-y-7 md:grid-cols-2'
      }
    >
      {items.map((item) => (
        <li
          key={item.n}
          className={
            landing
              ? 'flex flex-col gap-1.5 border-t border-line pt-[14px] md:gap-[14px] md:border-line-strong md:pt-7'
              : 'flex flex-col gap-2.5 border-t border-line-strong pt-5'
          }
        >
          <p className="flex items-center gap-2.5 font-mono text-[12px] leading-[normal] text-faint">
            {item.n}
            {!landing && item.status ? <StatusTag status={item.status} /> : null}
          </p>
          <h3
            className={
              landing
                ? 'text-[15px] leading-[22px] font-medium text-ink md:text-[18px] md:leading-[25px] md:font-semibold'
                : 'text-[17px] leading-[23px] font-semibold text-ink'
            }
          >
            {item.title}
          </h3>
          <p
            className={
              landing
                ? 'hidden text-[15px] leading-6 text-muted md:block'
                : 'text-[14px] leading-[22px] text-muted'
            }
          >
            {landing ? item.body : (item.securityBody ?? item.body)}
          </p>
        </li>
      ))}
    </ol>
  );
}
