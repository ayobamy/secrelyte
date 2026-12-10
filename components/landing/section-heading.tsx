import type { Status } from '@/lib/brand/landing-content';
import { StatusTag } from '@/components/landing/status-tag';

type SectionHeadingProps = {
  id: string;
  title: string;
  continuation: string;
  status?: Status;
  size?: 'section' | 'display';
  className?: string;
};

/**
 * One heading shape for every section: a two-tone h2, left-aligned. The ink title says the
 * point; the muted continuation finishes the sentence. No eyebrow, no stacked subheading.
 * Inside the dark band the muted tone is remapped by .dark-band, and ink by its text colour.
 */
export function SectionHeading({
  id,
  title,
  continuation,
  status,
  size = 'section',
  className = '',
}: SectionHeadingProps) {
  const scale =
    size === 'display'
      ? 'max-w-[46rem] text-[2.5rem] leading-[1.06] tracking-[-0.035em] sm:text-[3.5rem]'
      : 'max-w-[50rem] text-[1.75rem] leading-[1.2] tracking-[-0.025em] sm:text-[2rem]';
  return (
    <h2 id={id} data-reveal className={`${scale} font-semibold text-balance ${className}`}>
      <span>{title}</span> <span className="text-muted">{continuation}</span>
      {status ? <StatusTag status={status} className="ml-3 -translate-y-1 align-middle" /> : null}
    </h2>
  );
}
