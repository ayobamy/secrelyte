import { Asset } from '@/components/landing/asset';
import type { Question } from '@/lib/brand/landing-content';

/**
 * The landing's questions as native details/summary: keyboard and screen-reader behaviour for
 * free, no client JS. The first one starts open, as the frame shows it (Figma 13:180).
 */
export function FaqList({ items }: { items: readonly Question[] }) {
  return (
    <ol data-reveal className="flex flex-col gap-6 md:gap-0 md:border-t md:border-line">
      {items.map((item, i) => (
        <li key={item.q} className="border-b border-line">
          <details className="faq-item" open={i === 0}>
            <summary className="flex items-center justify-between gap-4 py-4 md:py-6">
              <span className="text-[14px] leading-[normal] font-medium text-ink md:text-[17px]">
                {item.mobileQ ? (
                  <>
                    <span className="md:hidden">{item.mobileQ}</span>
                    <span className="hidden md:inline">{item.q}</span>
                  </>
                ) : (
                  item.q
                )}
              </span>
              <Asset name="plus" width={16} height={16} className="faq-plus" />
              <Asset name="minus" width={16} height={16} className="faq-minus" />
            </summary>
            <div className="faq-body -mt-1 pb-4 md:-mt-3 md:pb-6">
              <p className="max-w-[660px] text-[14px] leading-[22px] text-muted md:text-[15px] md:leading-[25px]">
                {item.a}
              </p>
            </div>
          </details>
        </li>
      ))}
    </ol>
  );
}
