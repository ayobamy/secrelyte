import Link from 'next/link';
import { Mark } from '@/components/mark';
import { FOOTER } from '@/lib/brand/landing-content';

const COLUMNS = [
  {
    title: 'Product',
    links: [
      { href: '/#how', label: 'How it works' },
      { href: '/#guarantee', label: 'The guarantee' },
      { href: '/#faq', label: 'FAQ' },
    ],
  },
  {
    title: 'Security',
    links: [
      { href: '/security#evidence', label: 'Evidence' },
      { href: '/security#limits', label: 'Limits' },
      { href: '/security#faq', label: 'All questions' },
    ],
  },
  {
    title: 'Vault',
    links: [
      { href: '/signup', label: 'Create a vault' },
      { href: '/login', label: 'Unlock' },
    ],
  },
] as const;

/**
 * The public footer (Figma 13:220, mobile 14:244): a hairline, the brand and its one hard
 * line, three columns of links. A phone keeps the brand and a shorter line.
 */
export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-line">
      <div className="wrap flex flex-col gap-10 pt-8 pb-11 md:flex-row md:items-start md:justify-between md:pt-16 md:pb-[72px]">
        <div className="flex flex-col gap-3 md:gap-4">
          <p className="flex items-center gap-2.5 text-ink">
            <span className="hidden md:flex">
              <Mark size={26} weight={2.7} title="" />
            </span>
            <span className="text-[15px] font-semibold md:text-[16px]">Secrelyte</span>
          </p>
          <p className="text-[13px] leading-5 text-faint md:hidden">{FOOTER.mobileLine}</p>
          <p className="hidden max-w-[380px] text-[14px] leading-[23px] text-faint md:block">
            {FOOTER.line}
          </p>
        </div>
        <nav
          aria-label="Footer"
          className="hidden gap-12 text-[14px] leading-[normal] whitespace-nowrap md:flex lg:gap-[72px]"
        >
          {COLUMNS.map((column) => (
            <div key={column.title} className="flex flex-col gap-3">
              <p className="font-medium text-ink">{column.title}</p>
              <ul className="flex flex-col gap-3">
                {column.links.map((link) => (
                  <li key={link.href}>
                    <Link
                      prefetch
                      href={link.href}
                      className="text-faint transition-colors duration-200 hover:text-ink"
                    >
                      {link.label}
                    </Link>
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
