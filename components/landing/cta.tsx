import Link from 'next/link';

const ease = 'duration-200 ease-[cubic-bezier(0.32,0.72,0,1)]';

/**
 * The primary call to action, solid amber: with focus rings, the only amber on the page
 * outside one accent per section.
 */
export function PrimaryLink({
  href,
  children,
  size = 'md',
}: {
  href: '/signup';
  children: string;
  size?: 'sm' | 'md';
}) {
  const box = size === 'sm' ? 'h-8 px-3.5 text-[13px]' : 'h-10 px-5 text-sm';
  return (
    <Link
      prefetch
      href={href}
      className={`inline-flex items-center justify-center rounded-full bg-signal font-medium whitespace-nowrap text-canvas no-underline transition-[transform,filter] ${ease} hover:brightness-110 active:scale-[0.98] ${box}`}
    >
      {children}
    </Link>
  );
}

export function SecondaryLink({ href, children }: { href: string; children: string }) {
  return (
    <Link
      prefetch
      href={href}
      className={`inline-flex h-10 items-center justify-center gap-2 rounded-full bg-raised px-5 text-sm font-medium whitespace-nowrap text-ink no-underline ring-1 ring-line-strong transition-colors ${ease} hover:bg-line-strong`}
    >
      {children}
    </Link>
  );
}
