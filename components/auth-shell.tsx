import Link from 'next/link';
import type { ReactNode } from 'react';
import { Beacon, EASE, Eyebrow, StateDot } from '@/components/ui';

type AuthShellProps = {
  /** The page's SiteHeader, chosen by the route: auth, app or marketing. */
  header: ReactNode;
  /** Optional left-hand desktop panel for split auth/recovery flows matching Figma v4.2. */
  aside?: ReactNode;
  eyebrow: ReactNode;
  title: string;
  lead?: ReactNode;
  /** narrow for a form, wide for the recovery kit's three-word row. */
  width?: 'narrow' | 'wide';
  /** Notices that belong above the heading, such as the clipboard status after a lock. */
  notice?: ReactNode;
  busy?: boolean;
  /** The app footer and its links. Off on the recovery kit, which must not be left early. */
  footer?: boolean;
  children: ReactNode;
};

/**
 * Shared dark v4.2 layout shell across signup, login, recovery kit, locked vault, share preview,
 * and 404. Renders a two-column split screen on desktop when `aside` is provided, and a centered
 * focus column for standalone state screens.
 */
export function AuthShell({
  header,
  aside,
  eyebrow,
  title,
  lead,
  width = 'narrow',
  notice,
  busy,
  footer = true,
  children,
}: AuthShellProps) {
  return (
    <div className="app-field flex min-h-full flex-1 flex-col">
      {header}
      {aside ? (
        <main
          id="content"
          aria-busy={busy || undefined}
          className="grid flex-1 grid-cols-1 lg:grid-cols-2"
        >
          <aside className="order-2 flex flex-col justify-between gap-8 border-t border-line bg-inset px-4 py-10 sm:px-8 lg:order-none lg:border-t-0 lg:border-r lg:px-10 lg:py-12 xl:px-16 xl:py-16">
            {aside}
          </aside>
          <div className="order-1 flex flex-col justify-center px-4 py-10 sm:px-8 lg:order-none lg:px-12 xl:px-16">
            <div
              className={`mx-auto w-full ${width === 'wide' ? 'max-w-[34rem]' : 'max-w-[27rem]'}`}
            >
              {notice}
              <div className="settle">
                <Eyebrow>{eyebrow}</Eyebrow>
                <h1 className="mt-3 font-display text-[2rem] leading-[1.1] font-semibold tracking-[-0.03em] text-balance text-ink sm:text-[2.25rem]">
                  {title}
                </h1>
                {lead ? (
                  <p className="mt-3 text-[14.5px] leading-6 text-pretty text-muted sm:text-[15px]">
                    {lead}
                  </p>
                ) : null}
              </div>
              <div className="settle settle-delay-1 mt-6">{children}</div>
            </div>
          </div>
        </main>
      ) : (
        <main
          id="content"
          aria-busy={busy || undefined}
          className="flex flex-1 flex-col justify-center px-4 pt-10 pb-16 sm:px-6 sm:pt-14"
        >
          <div className={`mx-auto w-full ${width === 'wide' ? 'max-w-[32rem]' : 'max-w-[27rem]'}`}>
            {notice}
            <div className="settle text-center">
              <Beacon />
              <div className="mt-5">
                <Eyebrow center>{eyebrow}</Eyebrow>
              </div>
              <h1 className="mt-4 font-display text-[2.25rem] leading-[1.08] font-semibold tracking-[-0.035em] text-balance text-ink sm:text-[2.5rem]">
                {title}
              </h1>
              {lead ? (
                <p className="mx-auto mt-3.5 max-w-[26rem] text-[14.5px] leading-6 text-pretty text-muted sm:text-[15.5px] sm:leading-6">
                  {lead}
                </p>
              ) : null}
            </div>
            <div className="settle settle-delay-1 mt-7">{children}</div>
          </div>
        </main>
      )}
      {footer ? <AppFooter /> : null}
    </div>
  );
}

/** Dark card surface (`#111317`) with hairline border. */
export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className={`bezel ${className}`}>
      <div className="bezel-inner">{children}</div>
    </div>
  );
}

export function CardBody({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  return <div className={`px-5 py-6 sm:px-7 sm:py-7 ${className}`}>{children}</div>;
}

/** The quiet sentence under a form, where the other route lives: "New here? Create a vault". */
export function CardLinkBand({ children }: { children: ReactNode }) {
  return (
    <div className="border-t border-line px-5 py-4 text-center text-sm text-muted sm:px-7">
      {children}
    </div>
  );
}

/**
 * The card's monospace status footer. Green dot for client-side sealed operations, muted dot
 * for neutral state lines.
 */
export function CardFactBand({
  children,
  aside,
  tone = 'sealed',
}: {
  children: ReactNode;
  aside?: ReactNode;
  tone?: 'sealed' | 'neutral';
}) {
  return (
    <div className="card-band flex flex-wrap items-center justify-between gap-x-2 gap-y-1 px-4 py-2.5 font-jmono text-[11px] leading-5 text-faint sm:px-7 sm:text-[12px]">
      <p className="flex min-w-0 items-center gap-2">
        <StateDot tone={tone === 'sealed' ? 'sealed' : undefined} />
        <span>{children}</span>
      </p>
      {aside ? <p className="shrink-0 text-right">{aside}</p> : null}
    </div>
  );
}

const FOOTER_LINKS = [
  { href: '/#how', label: 'How it works' },
  { href: '/security', label: 'Security' },
  { href: '/pricing', label: 'Pricing' },
  { href: '/legal', label: 'Legal' },
] as const;

/** Quiet dark footer strip on standalone/app screens (omitted during Recovery Kit generation). */
export function AppFooter() {
  return (
    <footer className="border-t border-line bg-base px-4 py-5 sm:px-6">
      <div className="mx-auto flex max-w-[1360px] flex-col items-center justify-between gap-3 text-[13px] text-faint sm:flex-row">
        <p>Your secrets, in the light. Our server, in the dark.</p>
        <nav aria-label="Footer">
          <ul className="flex flex-wrap items-center gap-1">
            {FOOTER_LINKS.map((link) => (
              <li key={link.href}>
                <Link
                  prefetch
                  href={link.href}
                  className={`rounded-md px-2.5 py-1.5 text-muted no-underline transition-colors ${EASE} hover:text-ink`}
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </footer>
  );
}
