type Question = { q: string; a: string };

/** Native details/summary: keyboard and screen-reader behaviour for free, no client JS. */
export function FaqList({ items }: { items: readonly Question[] }) {
  return (
    <ol data-reveal className="border-t border-line">
      {items.map((item, i) => (
        <li key={item.q} className="border-b border-line">
          <details className="faq-item">
            <summary className="flex items-center gap-4 py-4">
              <span className="w-7 shrink-0 font-mono text-[12px] text-faint">
                {String(i + 1).padStart(2, '0')}.
              </span>
              <span className="flex-1 text-[1rem] font-medium tracking-[-0.01em] text-ink">
                {item.q}
              </span>
              <span
                aria-hidden
                className="faq-icon grid h-6 w-6 shrink-0 place-items-center text-lg text-faint"
              >
                +
              </span>
            </summary>
            <div className="faq-body pb-5 pl-11 sm:pr-12">
              <p className="max-w-2xl text-[0.9375rem] leading-6 text-muted">{item.a}</p>
            </div>
          </details>
        </li>
      ))}
    </ol>
  );
}
