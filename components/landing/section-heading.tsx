import type { ReactNode } from 'react';
import type { Status } from '@/lib/brand/landing-content';
import { StatusTag } from '@/components/landing/status-tag';

type SectionHeadingProps = {
  id: string;
  title: string;
  continuation: string;
  status?: Status;
  /** At most two lines of body under the heading. */
  children?: ReactNode;
  size?: 'section' | 'display';
  className?: string;
};

/**
 * One heading shape for every section: a two-tone h2, the white title saying the point and
 * the muted continuation finishing it, then at most two lines of body. No eyebrow.
 */
export function SectionHeading({
  id,
  title,
  continuation,
  status,
  children,
  size = 'section',
  className = '',
}: SectionHeadingProps) {
  const scale =
    size === 'display'
      ? 'max-w-[44rem] text-[2.5rem] leading-[1.05] tracking-[-0.04em] sm:text-[3.5rem]'
      : 'max-w-[52rem] text-[1.875rem] leading-[1.12] tracking-[-0.03em] sm:text-[2.5rem]';
  return (
    <div data-reveal className={className}>
      <h2 id={id} className={`${scale} font-semibold text-balance text-ink`}>
        <span>{title}</span>{' '}
        <span className="text-faint sm:block">
          {continuation}
          {status ? (
            <StatusTag status={status} className="ml-3 -translate-y-1.5 align-middle" />
          ) : null}
        </span>
      </h2>
      {children ? (
        <p className="mt-5 max-w-[34rem] text-[1rem] leading-7 text-pretty text-muted">
          {children}
        </p>
      ) : null}
    </div>
  );
}
