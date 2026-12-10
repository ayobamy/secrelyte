import Link from 'next/link';

const ease = 'duration-300 ease-[cubic-bezier(0.32,0.72,0,1)]';

/** The primary call to action. The only place amber appears outside a section's one accent. */
export function PrimaryLink({ href, children }: { href: '/signup'; children: string }) {
  return (
    <Link
      prefetch
      href={href}
      className={`group inline-flex h-11 items-center justify-center gap-2.5 rounded-full bg-ink pr-1.5 pl-5 text-sm font-medium whitespace-nowrap text-paper no-underline transition-[transform,background-color] ${ease} hover:bg-ink/90 active:scale-[0.98]`}
    >
      {children}
      <span
        aria-hidden
        className={`grid h-8 w-8 place-items-center rounded-full bg-signal text-sm font-semibold text-ink transition-transform ${ease} group-hover:translate-x-0.5`}
      >
        →
      </span>
    </Link>
  );
}

export function SecondaryLink({ href, children }: { href: string; children: string }) {
  return (
    <Link
      prefetch
      href={href}
      className={`inline-flex h-11 items-center justify-center rounded-full bg-paper px-5 text-sm whitespace-nowrap text-ink no-underline ring-1 ring-line transition-colors ${ease} hover:bg-base`}
    >
      {children}
    </Link>
  );
}
