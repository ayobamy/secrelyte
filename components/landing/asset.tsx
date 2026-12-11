/**
 * A static SVG exported from the Figma file, served from public/landing at its own size.
 * A plain <img>: next/image would add a style attribute, which the CSP blocks. Decorative
 * by default; pass alt for one that carries meaning.
 */
export function Asset({
  name,
  width,
  height,
  alt = '',
  className = '',
}: {
  name: 'ambient-glow' | 'countdown-ring' | 'external-link' | 'plus' | 'minus';
  width: number;
  height: number;
  alt?: string;
  className?: string;
}) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- see the comment above
    <img
      src={`/landing/${name}.svg`}
      width={width}
      height={height}
      alt={alt}
      aria-hidden={alt ? undefined : true}
      className={`shrink-0 ${className}`}
      decoding="async"
    />
  );
}
