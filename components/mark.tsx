type MarkProps = {
  size?: number;
  title?: string;
  /** Stroke weight in viewBox units. The landing header draws it heavier, to hold on dark. */
  weight?: number;
};

/**
 * The mark: one amber stem that splits into three. The branches take the surrounding text
 * colour (ink on the light screens, white on the landing page); the stem and node read the
 * amber token, so the mark carries no literal colour of its own.
 */
export function Mark({ size = 28, title = 'Secrelyte', weight = 2.2 }: MarkProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden={title ? undefined : true}
      role={title ? 'img' : undefined}
    >
      {title ? <title>{title}</title> : null}
      <path d="M16 4 L16 12" className="stroke-signal" strokeWidth={weight} strokeLinecap="round" />
      <path d="M16 12 L7 22" stroke="currentColor" strokeWidth={weight} strokeLinecap="round" />
      <path d="M16 12 L16 24" stroke="currentColor" strokeWidth={weight} strokeLinecap="round" />
      <path d="M16 12 L25 22" stroke="currentColor" strokeWidth={weight} strokeLinecap="round" />
      <circle cx="16" cy="12" r={weight} className="fill-signal" />
    </svg>
  );
}
