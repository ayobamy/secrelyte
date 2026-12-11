import type { ReactNode } from 'react';
import type { Status } from '@/lib/brand/landing-content';
import { StatusTag } from '@/components/landing/status-tag';

type SectionHeadingProps = {
  id: string;
  title: string;
  /** Where the frame breaks the title on desktop: the title split in two. */
  titleBreak?: [string, string];
  /** The muted second line. White on a phone, as the mobile frame sets it. */
  continuation?: string;
  /** A status badge above the heading, for a chapter that is Next. */
  status?: Status;
  lead?: ReactNode;
  /** The phone's wording of the lead. Pass null to drop the lead on a phone. */
  mobileLead?: ReactNode | null;
  align?: 'start' | 'center';
  /** 54px heading lines and 27px lead lines, as the guarantee and assistant frames set them. */
  airy?: boolean;
  /** Max width of the heading at desktop, from the frame's text box. */
  titleWidth?: string;
  leadWidth?: string;
  className?: string;
};

/**
 * One heading type for every chapter: an optional status badge, a two-tone h2 and at most two
 * lines of lead. 28/33 on a phone, 48/52 from lg.
 */
export function SectionHeading({
  id,
  title,
  continuation,
  status,
  titleBreak,
  lead,
  mobileLead,
  align = 'start',
  airy = false,
  titleWidth = 'md:max-w-[760px]',
  leadWidth = 'md:max-w-[640px]',
  className = '',
}: SectionHeadingProps) {
  const centre = align === 'center';
  const leadClass = `l-lead ${airy ? 'l-lead-airy' : ''} ${centre ? 'md:mx-auto md:text-center' : ''} ${leadWidth}`;
  return (
    <div
      data-reveal
      className={`flex flex-col items-start ${centre ? 'md:items-center' : ''} ${status ? 'gap-4' : 'gap-[18px] md:gap-[14px]'} ${className}`}
    >
      {status ? <StatusTag status={status} /> : null}
      <h2
        id={id}
        className={`l-chapter ${airy && continuation ? 'l-chapter-airy' : ''} ${titleWidth} ${centre ? 'md:text-center' : ''}`}
      >
        {titleBreak ? (
          <span className="block">
            <span className="md:block">{titleBreak[0]}</span> {titleBreak[1]}
          </span>
        ) : (
          <span className="block">{title}</span>
        )}
        {continuation ? (
          <>
            {' '}
            <span className="l-continuation">{continuation}</span>
          </>
        ) : null}
      </h2>
      {lead ? (
        mobileLead === undefined ? (
          <p className={leadClass}>{lead}</p>
        ) : (
          <>
            {mobileLead === null ? null : <p className="l-lead md:hidden">{mobileLead}</p>}
            <p className={`hidden md:block ${leadClass}`}>{lead}</p>
          </>
        )
      ) : null}
    </div>
  );
}
