import Link from 'next/link';
import type { ReactNode } from 'react';
import { Mark } from '@/components/mark';
import { MobileNav } from '@/components/landing/mobile-nav';
import { REPO } from '@/lib/brand/landing-content';

type SiteHeaderProps = {
  /**
   * marketing: the landing's top bar. app: Vault and Share, for a signed-in session. auth: the
   * sign-in screens, which have one job, so the nav shrinks to the other sign-in route.
   */
  variant?: 'marketing' | 'app' | 'auth';
  current?: 'vault' | 'share' | 'security' | 'pricing' | 'legal';
  /** The auth variant's single link: Unlock on signup, Create a vault on login. */
  authLink?: { href: '/login' | '/signup'; label: string };
  /** Keeps the header in view while the page scrolls. */
  sticky?: boolean;
  /** A control that must stay in reach, after the nav: the open vault's Lock. */
  action?: ReactNode;
  /** An opaque pill for light-surface app and auth screens. */
  solid?: boolean;
  /** The mark alone, unlinked, for recovery kit generation. */
  bare?: boolean;
};

const MARKETING_LINKS = [
  { href: '/security', label: 'Security', key: 'security' },
  { href: '/pricing', label: 'Pricing', key: 'pricing' },
] as const;

const ease = 'duration-200 ease-[cubic-bezier(0.32,0.72,0,1)]';

function navClass(active: boolean) {
  return active
    ? 'rounded-full bg-base px-3 py-1.5 font-medium text-ink'
    : `rounded-full px-3 py-1.5 text-muted transition-colors ${ease} hover:text-ink`;
}

function MarketingNav() {
  return (
    <nav aria-label="Primary" className="flex items-center gap-1 text-sm">
      <ul className="hidden items-center gap-1 md:flex">
        {MARKETING_LINKS.map((item) => (
          <li key={item.href}>
            <Link prefetch href={item.href} className={navClass(false)}>
              {item.label}
            </Link>
          </li>
        ))}
      </ul>
      <span aria-hidden className="mx-1 hidden h-4 w-px bg-line md:block" />
      <Link prefetch href="/login" className={`${navClass(false)} whitespace-nowrap`}>
        Unlock
      </Link>
      <Link
        prefetch
        href="/signup"
        className={`group ml-1 inline-flex items-center gap-2 rounded-full bg-ink py-1.5 pr-1.5 pl-3.5 whitespace-nowrap text-paper no-underline transition-transform ${ease} hover:bg-ink/90 active:scale-[0.98]`}
      >
        Create a vault
        <span
          aria-hidden
          className={`grid h-5 w-5 place-items-center rounded-full bg-signal text-xs font-semibold text-ink transition-transform ${ease} group-hover:translate-x-0.5`}
        >
          →
        </span>
      </Link>
    </nav>
  );
}

function AppNav({ current }: { current?: SiteHeaderProps['current'] }) {
  return (
    <nav aria-label="Primary" className="flex items-center gap-1 text-sm">
      <Link
        prefetch
        href="/vault"
        aria-current={current === 'vault' ? 'page' : undefined}
        className={navClass(current === 'vault')}
      >
        Vault
      </Link>
      <Link
        prefetch
        href="/s/preview"
        aria-current={current === 'share' ? 'page' : undefined}
        className={navClass(current === 'share')}
      >
        Share
      </Link>
    </nav>
  );
}

function AuthNav({ link }: { link: NonNullable<SiteHeaderProps['authLink']> }) {
  return (
    <nav aria-label="Primary" className="flex items-center text-sm">
      <Link
        prefetch
        href={link.href}
        className={`rounded-full px-3.5 py-1.5 font-medium text-ink no-underline ring-1 ring-line transition-colors ${ease} hover:bg-base`}
      >
        {link.label}
      </Link>
    </nav>
  );
}

/**
 * Promoted v5.3 marketing header matching Figma `Marketing Header` (`166:2869`, tablet
 * `167:2451`, mobile `167:2644`). Clean brand left, concise links centered, and restrained
 * action controls right.
 */
function LandingHeader({ current }: { current?: SiteHeaderProps['current'] }) {
  const linkBase = `text-[13.5px] font-medium transition-colors ${ease} hover:text-ink no-underline`;
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-base font-inter">
      <a
        href="#content"
        className="sr-only focus:not-sr-only focus:absolute focus:top-4 focus:left-6 focus:z-40 focus:rounded-md focus:bg-raised focus:px-3 focus:py-2 focus:text-sm"
      >
        Skip to content
      </a>
      <div className="wrap flex h-[65px] items-center justify-between gap-4 md:h-[71px]">
        <Link
          prefetch
          href="/"
          className="flex shrink-0 items-center gap-2.5 text-ink no-underline"
        >
          <Mark size={24} weight={2.6} title="" />
          <span className="font-sans text-[17px] font-semibold tracking-[-0.02em]">Secrelyte</span>
        </Link>

        <nav aria-label="Primary" className="hidden md:block">
          <ul className="flex items-center gap-7 lg:gap-8">
            {MARKETING_LINKS.map((item) => {
              const active = current === item.key;
              return (
                <li key={item.href}>
                  <Link
                    prefetch
                    href={item.href}
                    aria-current={active ? 'page' : undefined}
                    className={`${linkBase} ${active ? 'text-ink' : 'text-muted'}`}
                  >
                    {item.label}
                  </Link>
                </li>
              );
            })}
            <li>
              <a
                href={REPO.href}
                target="_blank"
                rel="noopener noreferrer"
                className={`${linkBase} text-muted`}
              >
                GitHub <span aria-hidden>↗</span>
              </a>
            </li>
          </ul>
        </nav>

        <div className="hidden shrink-0 items-center gap-5 md:flex">
          <Link
            prefetch
            href="/login"
            className="text-[13.5px] font-medium whitespace-nowrap text-muted no-underline transition-colors duration-200 hover:text-ink"
          >
            Unlock
          </Link>
          <Link
            prefetch
            href="/signup"
            className="inline-flex h-[39px] items-center justify-center rounded-[8px] bg-signal px-4 text-[14px] font-semibold whitespace-nowrap text-canvas no-underline transition-[filter] duration-200 hover:brightness-110"
          >
            Create a free vault
          </Link>
        </div>

        <div className="flex shrink-0 items-center gap-2 md:hidden">
          <MobileNav current={current ? `/${current}` : undefined} />
          <Link
            prefetch
            href="/signup"
            className="inline-flex h-9 items-center justify-center rounded-[8px] bg-signal px-3.5 text-[13px] font-semibold whitespace-nowrap text-canvas no-underline transition-[filter] duration-200 hover:brightness-110"
          >
            Create vault
          </Link>
        </div>
      </div>
    </header>
  );
}

function HeaderNav({ variant, current, authLink }: SiteHeaderProps) {
  if (variant === 'app') return <AppNav current={current} />;
  if (variant === 'auth') return authLink ? <AuthNav link={authLink} /> : null;
  return <MarketingNav />;
}

export function SiteHeader({
  variant = 'marketing',
  current,
  authLink,
  sticky = variant === 'marketing',
  action,
  solid = variant !== 'marketing',
  bare = false,
}: SiteHeaderProps) {
  const brand = (
    <>
      <Mark size={22} />
      <span className="text-[1rem] font-semibold tracking-tight">Secrelyte</span>
    </>
  );
  if (variant === 'marketing' && !solid) {
    return <LandingHeader current={current} />;
  }
  return (
    <header className={`${sticky ? 'sticky top-0' : 'relative'} z-20 px-3 pt-3 sm:px-6 sm:pt-4`}>
      <a
        href="#content"
        className="sr-only focus:not-sr-only focus:absolute focus:top-4 focus:left-6 focus:z-30 focus:bg-paper focus:px-3 focus:py-2 focus:text-sm"
      >
        Skip to content
      </a>
      <div
        className={`mx-auto flex max-w-6xl items-center justify-between gap-2 rounded-full border border-line/70 py-2 pr-2 pl-3 shadow-pill sm:pl-4 ${solid ? 'bg-paper' : 'bg-paper/80 backdrop-blur-md'}`}
      >
        {bare ? (
          <span className="flex shrink-0 items-center gap-2 py-1 pr-2 pl-1 text-ink">{brand}</span>
        ) : (
          <Link
            prefetch
            href="/"
            className="flex shrink-0 items-center gap-2 rounded-full py-1 pr-2 pl-1 text-ink no-underline"
          >
            {brand}
          </Link>
        )}
        {bare ? null : (
          <div className="flex items-center gap-1.5 sm:gap-2">
            <HeaderNav variant={variant} current={current} authLink={authLink} />
            {action ? (
              <>
                <span aria-hidden className="h-4 w-px bg-line" />
                {action}
              </>
            ) : null}
          </div>
        )}
      </div>
    </header>
  );
}
