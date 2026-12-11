import { GUARANTEE } from '@/lib/brand/landing-content';
import { SectionHeading } from '@/components/landing/section-heading';

/** Left half of the instrument: what happens to the password, all of it in the browser. */
function InBrowser() {
  return (
    <div className="flex flex-col justify-between gap-8 border-b border-line px-6 py-7 lg:border-r lg:border-b-0 lg:px-10 lg:py-[34px]">
      <div className="flex flex-col gap-[22px]">
        <div className="flex items-center justify-between gap-3 whitespace-nowrap">
          <p className="text-[14px] font-semibold text-ink">{GUARANTEE.browserTitle}</p>
          <p className="text-[12.5px] text-faint">{GUARANTEE.browserNote}</p>
        </div>
        <ol className="border-t border-line">
          {GUARANTEE.steps.map((step) => (
            <li
              key={step.id}
              className="flex items-center justify-between gap-4 border-b border-line py-[15px]"
            >
              <div className="flex min-w-0 flex-col gap-0.5">
                {/* The cipher's name is set 12.5 regular in the frame, the other steps 14 medium. */}
                <p
                  className={
                    step.id === 'seal'
                      ? 'text-[12.5px] text-ink'
                      : 'text-[14px] font-medium text-ink'
                  }
                >
                  {step.title}
                </p>
                <p className="text-[13px] text-faint">{step.detail}</p>
              </div>
              <span className="shrink-0 rounded-full border border-line bg-l-raised px-2.5 py-[3px] text-[12px] text-muted">
                {step.tag}
              </span>
            </li>
          ))}
        </ol>
      </div>
      <div className="flex items-center justify-between gap-3">
        <p className="text-[13px] text-faint">{GUARANTEE.capabilityLabel}</p>
        <p className="text-right text-[14px] font-semibold text-ink">{GUARANTEE.capability}</p>
      </div>
    </div>
  );
}

/** Right half: the request that leaves the browser, and the policy on the vault response. */
function OnTheWire() {
  return (
    <div className="flex min-w-0 flex-col justify-between gap-10 bg-l-panel px-6 py-7 lg:px-10 lg:py-[34px]">
      <div className="flex flex-col gap-[18px]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <p className="text-[14px] font-semibold whitespace-nowrap text-ink">
              {GUARANTEE.requestTitle}
            </p>
            <span className="code-chip">{GUARANTEE.endpoint}</span>
          </div>
          <p className="flex items-center gap-1.5 text-[12.5px] whitespace-nowrap text-sealed-ink">
            <span aria-hidden className="size-1.5 rounded-full bg-sealed-ink" />
            {GUARANTEE.requestStatus}
          </p>
        </div>
        <dl className="rounded-[10px] border border-line bg-l-raised px-[18px] py-1.5">
          {GUARANTEE.requestRows.map(([label, value], i) => (
            <div
              key={label}
              className="flex items-center justify-between gap-3 border-b border-line py-[11px] last:border-b-0"
            >
              <dt className="text-[13px] text-faint">{label}</dt>
              <dd className="min-w-0 truncate">
                {i === 2 ? (
                  <span className="cipher-chip">{value}</span>
                ) : (
                  <span
                    className={`font-mono text-[12.5px] ${i === 0 ? 'text-ink' : 'text-muted'}`}
                  >
                    {value}
                  </span>
                )}
              </dd>
            </div>
          ))}
        </dl>
      </div>
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3 font-medium whitespace-nowrap">
          <p className="text-[13px] text-muted">{GUARANTEE.policyTitle}</p>
          <p className="text-[12.5px] text-sealed-ink">{GUARANTEE.policyGrade}</p>
        </div>
        <dl className="grid grid-cols-3 gap-2.5 xl:flex">
          {GUARANTEE.policy.map(([label, value]) => (
            <div
              key={label}
              className="flex min-w-0 flex-col gap-[3px] rounded-[9px] border border-line bg-l-raised px-[14px] py-2.5 xl:h-[54px] xl:w-[166px]"
            >
              <dt className="truncate text-[12px] text-faint">{label}</dt>
              <dd className="truncate text-[13px] font-medium text-ink">{value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}

/**
 * Chapter 2 (Figma 12:216, mobile 14:122): the guarantee as one instrument split down the
 * middle. Left, every step that happens in the browser; right, the only thing that leaves it.
 * A phone gets the request alone, as the mobile frame has it.
 */
export function Guarantee() {
  return (
    <section
      id="guarantee"
      aria-labelledby="guarantee-title"
      className="wrap flex flex-col gap-[18px] pt-[68px] md:gap-12 md:pt-32 lg:pt-[156px]"
    >
      <SectionHeading
        id="guarantee-title"
        title={GUARANTEE.title}
        lead={GUARANTEE.lead}
        mobileLead={GUARANTEE.mobileLead}
        titleWidth="md:max-w-[780px]"
        airy
        className="md:gap-4"
      />

      {/* Phone: the outbound request as one card. */}
      <div
        data-reveal
        className="flex flex-col gap-2.5 rounded-[12px] border border-line bg-l-raised p-4 font-inter leading-[normal] md:hidden"
      >
        <div className="flex items-center justify-between gap-3 text-[12px] font-medium whitespace-nowrap">
          <p className="font-mono text-ink">{GUARANTEE.endpoint}</p>
          <p className="text-sealed-ink">{GUARANTEE.requestStatus}</p>
        </div>
        <div className="font-mono text-[12px] leading-5 text-sealed-ink">
          {GUARANTEE.mobileRequestLines.map((line) => (
            <p key={line} className="l-pre">
              {line}
            </p>
          ))}
        </div>
        <p className="text-[12.5px] leading-[19px] text-muted">{GUARANTEE.mobilePolicy}</p>
      </div>

      <figure
        data-reveal
        aria-label="What the browser does with your password, and the request that leaves it"
        className="hidden overflow-hidden rounded-[16px] border border-line bg-inset font-inter leading-[normal] md:grid lg:h-[448px] lg:grid-cols-[minmax(0,560fr)_minmax(0,600fr)]"
      >
        <InBrowser />
        <OnTheWire />
      </figure>
    </section>
  );
}
