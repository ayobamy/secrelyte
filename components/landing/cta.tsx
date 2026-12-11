import Link from 'next/link';

const ease = 'duration-200 ease-[cubic-bezier(0.32,0.72,0,1)]';

/** Button heights and widths from the Figma library: 46px in the hero, 40px elsewhere. */
const SIZE = {
  hero: 'h-10 min-w-[150px] px-5 text-[14px] md:h-[46px] md:min-w-[166px] md:text-[15px]',
  md: 'h-10 min-w-[150px] px-5 text-[14px]',
} as const;

const SECONDARY_SIZE = {
  hero: 'h-10 min-w-[160px] px-5 text-[14px] md:h-[46px] md:min-w-[176px] md:text-[15px]',
  md: 'h-10 min-w-[160px] px-5 text-[14px]',
} as const;

/** Button / Primary: the amber pill. With focus rings, the page's one amber. */
export function PrimaryLink({
  href,
  children,
  size = 'md',
}: {
  href: '/signup';
  children: string;
  size?: keyof typeof SIZE;
}) {
  return (
    <Link
      prefetch
      href={href}
      className={`inline-flex items-center justify-center rounded-full bg-signal leading-5 font-medium whitespace-nowrap text-canvas no-underline transition-[transform,filter] ${ease} hover:brightness-110 active:scale-[0.98] ${SIZE[size]}`}
    >
      {children}
    </Link>
  );
}

/**
 * Button / Secondary on the dark page, or Button / Secondary Light inside the closing panel.
 */
export function SecondaryLink({
  href,
  children,
  size = 'md',
  tone = 'dark',
}: {
  href: string;
  children: string;
  size?: keyof typeof SECONDARY_SIZE;
  tone?: 'dark' | 'light';
}) {
  const toneClass =
    tone === 'light'
      ? 'border-light-line-strong bg-white/60 text-light-ink hover:bg-white'
      : 'border-line-strong bg-l-raised text-ink hover:bg-l-raised-2';
  return (
    <Link
      prefetch
      href={href}
      className={`inline-flex items-center justify-center rounded-full border leading-5 font-medium whitespace-nowrap no-underline transition-colors ${ease} ${toneClass} ${SECONDARY_SIZE[size]}`}
    >
      {children}
    </Link>
  );
}
