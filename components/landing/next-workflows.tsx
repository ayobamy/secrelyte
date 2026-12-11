import { StatusTag } from '@/components/landing/status-tag';
import { V53_NEXT_WORKFLOWS } from '@/lib/brand/landing-content';

/**
 * Promoted v5.3 Chapter 4 (`166:3011` desktop, `167:2531` tablet, `167:2707` mobile):
 * editorial 2x2 hairline grid separating planned Next workflows cleanly from live today capabilities.
 */
export function NextWorkflows() {
  return (
    <section
      id="next"
      aria-labelledby="next-workflows-title"
      className="border-t border-line py-14 md:py-[72px] xl:py-[104px]"
    >
      <div className="wrap flex flex-col gap-10 xl:gap-12">
        <div className="flex max-w-[680px] flex-col gap-3.5">
          <h2 id="next-workflows-title" className="l-chapter">
            {V53_NEXT_WORKFLOWS.title}
          </h2>
          <p className="text-[15px] leading-[23px] text-muted md:text-[16px] md:leading-[25px]">
            {V53_NEXT_WORKFLOWS.lead}
          </p>
        </div>

        <div className="grid grid-cols-1 gap-x-10 gap-y-8 md:grid-cols-2 xl:gap-x-12 xl:gap-y-10">
          {V53_NEXT_WORKFLOWS.items.map((item) => (
            <div key={item.title} className="flex flex-col gap-2.5 border-t border-line pt-6">
              <div className="flex items-start justify-between gap-3">
                <h3 className="font-display text-[18px] leading-[24px] font-medium tracking-[-0.01em] text-ink md:text-[20px] md:leading-[26px]">
                  {item.title}
                </h3>
                <StatusTag status={item.status} />
              </div>
              <p className="text-[14px] leading-[22px] text-muted md:text-[14.5px] md:leading-[23px]">
                {item.desc}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
