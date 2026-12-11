import type { Limit } from '@/lib/brand/landing-content';
import { StatusTag } from '@/components/landing/status-tag';

/**
 * Security limits list: 3x2 card grid on `/security` matching Figma `88:744` with an honest
 * `Live` or `Next` status badge on all six documented limits.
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
          : 'grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3'
      }
    >
      {items.map((item) => (
        <li
          key={item.n}
          className={
            landing
              ? 'flex flex-col gap-1.5 border-t border-line pt-[14px] md:gap-[14px] md:border-line-strong md:pt-7'
              : 'flex flex-col justify-between gap-3 rounded-[12px] border border-line bg-l-raised p-5'
          }
        >
          <div className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2 font-jmono text-[12px] leading-[normal] text-faint">
              <span>{item.n}</span>
              {!landing ? <StatusTag status={item.status ?? 'live'} /> : null}
            </div>
            <h3
              className={
                landing
                  ? 'text-[15px] leading-[22px] font-medium text-ink md:text-[18px] md:leading-[25px] md:font-semibold'
                  : 'text-[15px] leading-[22px] font-semibold text-ink'
              }
            >
              {item.title}
            </h3>
            <p
              className={
                landing
                  ? 'hidden text-[15px] leading-6 text-muted md:block'
                  : 'text-[13.5px] leading-[21px] text-muted'
              }
            >
              {landing ? item.body : (item.securityBody ?? item.body)}
            </p>
          </div>
        </li>
      ))}
    </ol>
  );
}
