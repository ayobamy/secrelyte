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
  align?: 'start' | 'center';
  className?: string;
};

/**
 * One heading type for every section: a two-line h2, the white title saying the point and the
 * muted continuation finishing it on its own line at every width (a colour change mid-line
 * reads as a mistake), then at most two lines of body. No eyebrow.
 */
export function SectionHeading({
  id,
  title,
  continuation,
  status,
  children,
  align = 'start',
  className = '',
}: SectionHeadingProps) {
  const centre = align === 'center' ? 'mx-auto text-center' : '';
  return (
    <div data-reveal className={className}>
      <h2
        id={id}
        className={`max-w-[52rem] text-[1.875rem] leading-[1.12] font-semibold tracking-[-0.03em] text-balance text-ink sm:text-[2.5rem] ${centre}`}
      >
        <span className="block">{title}</span>{' '}
        <span className="block text-muted">
          {continuation}
          {status ? (
            <StatusTag status={status} className="ml-3 -translate-y-1.5 align-middle" />
          ) : null}
        </span>
      </h2>
      {children ? (
        <p className={`mt-5 max-w-[34rem] text-[1rem] leading-7 text-pretty text-muted ${centre}`}>
          {children}
        </p>
      ) : null}
    </div>
  );
}
