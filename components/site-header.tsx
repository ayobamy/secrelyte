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
  current?:
    | 'vault'
    | 'share'
    | 'shares'
    | 'requests'
    | 'engagements'
    | 'agents'
    | 'leak-guard'
    | 'audit'
    | 'account'
    | 'security'
    | 'pricing'
    | 'legal';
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
    ? 'inline-flex items-center justify-center rounded-[8px] border border-line-strong bg-l-raised-2 px-2 py-1.5 font-medium whitespace-nowrap text-ink no-underline lg:px-3'
    : `inline-flex items-center justify-center rounded-[8px] px-2 py-1.5 whitespace-nowrap text-muted no-underline transition-colors ${ease} hover:text-ink lg:px-3`;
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

function AppNav({
  current,
  mobile = false,
}: {
  current?: SiteHeaderProps['current'];
  mobile?: boolean;
}) {
  return (
    <nav
      aria-label={mobile ? 'Mobile primary' : 'Primary'}
      className={
        mobile
          ? 'grid grid-cols-4 gap-1 text-[12px]'
          : 'hidden min-w-0 items-center gap-1 text-sm lg:flex'
      }
    >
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
        href="/shares"
        aria-current={current === 'shares' || current === 'share' ? 'page' : undefined}
        className={navClass(current === 'shares' || current === 'share')}
      >
        Shares
      </Link>
      <Link
        prefetch
        href="/requests"
        aria-current={current === 'requests' ? 'page' : undefined}
        className={navClass(current === 'requests')}
      >
        Requests
      </Link>
      <Link
        prefetch
        href="/engagements"
        aria-current={current === 'engagements' ? 'page' : undefined}
        className={navClass(current === 'engagements')}
      >
        <span className="lg:hidden">Clients</span>
        <span className="hidden lg:inline">Engagements</span>
      </Link>
      <Link
        prefetch
        href="/agents"
        aria-current={current === 'agents' ? 'page' : undefined}
        className={navClass(current === 'agents')}
      >
        Agents
      </Link>
      <Link
        prefetch
        href="/leak-guard"
        aria-current={current === 'leak-guard' ? 'page' : undefined}
        className={navClass(current === 'leak-guard')}
      >
        <span className="lg:hidden">Guard</span>
        <span className="hidden lg:inline">Leak guard</span>
      </Link>
      <Link
        prefetch
        href="/audit"
        aria-current={current === 'audit' ? 'page' : undefined}
        className={navClass(current === 'audit')}
      >
        Audit
      </Link>
      <Link
        prefetch
        href="/account"
        aria-current={current === 'account' ? 'page' : undefined}
        className={navClass(current === 'account')}
      >
        Account
      </Link>
    </nav>
  );
}

function AuthNav({ link }: { link: NonNullable<SiteHeaderProps['authLink']> }) {
  return (
    <nav aria-label="Primary" className="flex items-center gap-3 text-[13px]">
      <span className="hidden text-muted sm:inline">
        {link.href === '/login' ? 'Have a vault?' : 'New here?'}
      </span>
      <Link
        prefetch
        href={link.href}
        className={`rounded-[8px] border border-line-strong bg-l-raised-2 px-3.5 py-1.5 font-medium text-ink no-underline transition-colors ${ease} hover:bg-l-raised`}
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
    <header
      className={`${sticky ? 'sticky top-0' : 'relative'} z-20 border-b border-line bg-base font-inter`}
    >
      <a
        href="#content"
        className="sr-only focus:not-sr-only focus:absolute focus:top-4 focus:left-6 focus:z-30 focus:rounded-md focus:bg-l-raised-2 focus:px-3 focus:py-2 focus:text-sm focus:text-ink"
      >
        Skip to content
      </a>
      <div className="mx-auto flex h-14 max-w-[1360px] items-center justify-between gap-3 px-4 sm:h-16 sm:px-6">
        {bare ? (
          <span className="flex shrink-0 items-center gap-2 text-ink">{brand}</span>
        ) : (
          <Link
            prefetch
            href="/"
            className="flex shrink-0 items-center gap-2 text-ink no-underline"
          >
            {brand}
          </Link>
        )}
        {bare ? null : (
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <HeaderNav variant={variant} current={current} authLink={authLink} />
            {action ? (
              <>
                <span aria-hidden className="hidden h-4 w-px bg-line lg:block" />
                {action}
              </>
            ) : null}
          </div>
        )}
      </div>
      {variant === 'app' && !bare ? (
        <div className="border-t border-line/60 px-3 py-2 lg:hidden">
          <AppNav current={current} mobile />
        </div>
      ) : null}
    </header>
  );
}
