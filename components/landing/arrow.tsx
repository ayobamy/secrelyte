/**
 * The short right arrow the frames draw in Geist. Geist's latin subset from next/font has no
 * U+2192, so a text arrow falls back to another font and renders long; this draws it instead.
 */
export function Arrow({ className = '' }: { className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 12 12"
      width="0.8em"
      height="0.8em"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.25"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`inline-block shrink-0 align-[-0.05em] ${className}`}
    >
      <path d="M1.5 6h9M7 2.5 10.5 6 7 9.5" />
    </svg>
  );
}
