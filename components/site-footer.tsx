import Link from 'next/link';
import { Mark } from '@/components/mark';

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

/** The public footer (landing and /security): a hairline, the brand and its one hard line, three columns. */
export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-line">
      <div className="wrap grid grid-cols-1 gap-10 py-14 lg:grid-cols-12">
        <div className="lg:col-span-6">
          <p className="flex items-center gap-2.5 text-ink">
            <Mark size={22} weight={2.7} title="" />
            <span className="text-[1rem] font-semibold tracking-[-0.02em]">Secrelyte</span>
          </p>
          <p className="mt-4 max-w-md text-sm leading-6 text-faint">
            We cannot read your secrets. If you lose the password and the recovery kit, the data is
            gone. That is the product, not a disclaimer.
          </p>
        </div>
        <nav aria-label="Footer" className="grid grid-cols-2 gap-8 sm:grid-cols-3 lg:col-span-6">
          {COLUMNS.map((column) => (
            <div key={column.title}>
              <p className="text-sm font-medium text-ink">{column.title}</p>
              <ul className="mt-4 space-y-2.5 text-sm">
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
