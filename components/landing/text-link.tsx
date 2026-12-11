import { Arrow } from '@/components/landing/arrow';
import Link from 'next/link';

/** A quiet arrow link that ends a block and leads to the page with the rest of it. */
export function TextLink({
  href,
  children,
  className = '',
}: {
  href: string;
  children: string;
  className?: string;
}) {
  return (
    <Link
      prefetch
      href={href}
      className={`group inline-flex items-center gap-1 text-[14px] font-medium whitespace-nowrap text-ink no-underline ${className}`}
    >
      <span className="decoration-line-strong underline-offset-4 group-hover:underline">
        {children}
      </span>
      <Arrow className="transition-transform duration-200 group-hover:translate-x-0.5" />
    </Link>
  );
}
