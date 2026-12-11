import Link from 'next/link';
import { Mark } from '@/components/mark';
import { REPO } from '@/lib/brand/landing-content';

const COLUMNS = [
  {
    title: 'PRODUCT',
    links: [
      { href: '/', label: 'Overview', external: false },
      { href: '/security', label: 'Security', external: false },
      { href: '/pricing', label: 'Pricing', external: false },
      { href: '/login', label: 'Unlock', external: false },
    ],
  },
  {
    title: 'OPEN SOURCE',
    links: [
      { href: REPO.href, label: 'GitHub', external: true },
      { href: `${REPO.blob}README.md`, label: 'Self-host README', external: true },
      { href: `${REPO.blob}.github/workflows/ci.yml`, label: 'CI Workflow', external: true },
      { href: '/.well-known/security.txt', label: 'security.txt', external: false },
    ],
  },
  {
    title: 'LEGAL',
    links: [
      { href: '/legal#terms', label: 'Terms', external: false },
      { href: '/legal#privacy', label: 'Privacy', external: false },
      { href: '/legal#dpa', label: 'EU DPA', external: false },
      { href: '/legal#zk-clause', label: 'ZK Clause', external: false },
    ],
  },
] as const;

/**
 * Promoted v5.3 marketing footer matching Figma `Marketing Footer` (`166:3161`, tablet
 * `167:2622`, mobile `167:2795`). Preserves structured link groups across every viewport.
 */
export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-line font-inter">
      <div className="wrap flex flex-col gap-10 py-9 md:flex-row md:items-start md:justify-between md:py-12">
        <div className="flex flex-col gap-2.5">
          <Link prefetch href="/" className="flex items-center gap-2 text-ink no-underline">
            <Mark size={20} weight={2.6} title="" />
            <span className="font-sans text-[16px] font-semibold tracking-[-0.02em]">
              Secrelyte
            </span>
          </Link>
          <p className="font-jmono text-[12px] text-faint">
            Open core (AGPL-3.0) · Commercial team license
          </p>
        </div>

        <nav
          aria-label="Footer"
          className="grid grid-cols-2 gap-x-8 gap-y-8 sm:grid-cols-3 md:flex md:gap-14 lg:gap-20"
        >
          {COLUMNS.map((column) => (
            <div key={column.title} className="flex flex-col gap-2.5">
              <p className="font-jmono text-[12px] font-medium tracking-[0.04em] text-faint">
                {column.title}
              </p>
              <ul className="flex flex-col gap-2 text-[13px]">
                {column.links.map((link) => (
                  <li key={link.label}>
                    {link.external ? (
                      <a
                        href={link.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-muted no-underline transition-colors duration-200 hover:text-ink"
                      >
                        {link.label} <span aria-hidden>↗</span>
                      </a>
                    ) : link.href.endsWith('.txt') ? (
                      <a
                        href={link.href}
                        className="text-muted no-underline transition-colors duration-200 hover:text-ink"
                      >
                        {link.label}
                      </a>
                    ) : (
                      <Link
                        prefetch
                        href={link.href}
                        className="text-muted no-underline transition-colors duration-200 hover:text-ink"
                      >
                        {link.label}
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
      </div>
    </footer>
  );
}
