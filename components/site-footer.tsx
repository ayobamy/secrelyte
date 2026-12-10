import Link from 'next/link';
import { Mark } from '@/components/mark';

const COLUMNS = [
  {
    title: 'Product',
    links: [
      { href: '/#how', label: 'How it works' },
      { href: '/#guarantee', label: 'Security' },
      { href: '/#evidence', label: 'Evidence' },
      { href: '/#faq', label: 'FAQ' },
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

/** Flat, one hairline above it. The brand line itself is said once, in the closing. */
export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-line">
      <div className="wrap grid grid-cols-1 gap-10 py-12 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <p className="flex items-center gap-2 text-ink">
            <Mark size={20} title="" />
            <span className="text-[1rem] font-semibold tracking-tight">Secrelyte</span>
          </p>
          <p className="mt-4 max-w-md text-sm leading-6 text-muted">
            We cannot read your secrets. If you lose the password and the recovery kit, the data is
            gone. That is the product, not a disclaimer.
          </p>
        </div>
        <nav aria-label="Footer" className="grid grid-cols-2 gap-8 lg:col-span-5">
          {COLUMNS.map((column) => (
            <div key={column.title}>
              <p className="text-sm text-muted">{column.title}</p>
              <ul className="mt-3 space-y-2 text-sm">
                {column.links.map((link) => (
                  <li key={link.href}>
                    <Link
                      prefetch
                      href={link.href}
                      className="text-ink underline-offset-4 hover:underline"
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
