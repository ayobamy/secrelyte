import Link from 'next/link';

/** A quiet arrow link that ends a block and leads to the page with the rest of it. */
export function TextLink({ href, children }: { href: string; children: string }) {
  return (
    <Link
      prefetch
      href={href}
      className="group inline-flex items-center gap-2 text-[0.9375rem] font-medium text-ink no-underline"
    >
      <span className="underline decoration-line-strong decoration-1 underline-offset-4 transition-colors group-hover:decoration-ink">
        {children}
      </span>
      <span
        aria-hidden
        className="text-muted transition-transform duration-200 group-hover:translate-x-0.5"
      >
        →
      </span>
    </Link>
  );
}
